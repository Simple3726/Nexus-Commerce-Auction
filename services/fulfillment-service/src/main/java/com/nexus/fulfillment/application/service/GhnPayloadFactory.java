package com.nexus.fulfillment.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.application.dto.ShippingDtos.Item;
import com.nexus.fulfillment.infrastructure.exception.FulfillmentErrorCode;
import com.nexus.fulfillment.infrastructure.ghn.GhnProperties;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Builds GHN preview/create request bodies using the 2-level address model
 * (to_province_name + to_ward_name + is_new_to_address=true; no district).
 */
@Component
public class GhnPayloadFactory {

    public static final int HEAVY_THRESHOLD_GRAMS = 20_000;
    public static final int PAYMENT_TYPE_SELLER = 1;
    public static final int PAYMENT_TYPE_BUYER = 2;
    private static final String FALLBACK_NAME = "Nexus Customer";

    private final GhnProperties props;

    public GhnPayloadFactory(GhnProperties props) {
        this.props = props;
    }

    public int totalWeight(List<Item> items, Integer explicitTotalWeight) {
        if (explicitTotalWeight != null && explicitTotalWeight > 0) {
            return explicitTotalWeight;
        }
        if (items == null || items.isEmpty()) {
            return props.parcel().defaultItemWeightGrams();
        }
        int sum = 0;
        for (Item it : items) {
            int w = (it.weightGrams() != null && it.weightGrams() > 0)
                    ? it.weightGrams()
                    : props.parcel().defaultItemWeightGrams();
            sum += w * Math.max(1, it.quantity());
        }
        return Math.max(1, sum);
    }

    public int totalWeight(List<Item> items) {
        return totalWeight(items, null);
    }

    public int serviceTypeFor(List<Item> items, Integer explicitTotalWeight) {
        return totalWeight(items, explicitTotalWeight) >= HEAVY_THRESHOLD_GRAMS ? 5 : 2;
    }

    public int serviceTypeFor(List<Item> items) {
        return serviceTypeFor(items, null);
    }

    public int packageLength(List<Item> items, Integer explicitLength) {
        if (explicitLength != null && explicitLength > 0) return explicitLength;
        int max = props.parcel().lengthCm();
        if (items != null) {
            for (Item it : items) {
                if (it.lengthCm() != null && it.lengthCm() > 0) {
                    max = Math.max(max, it.lengthCm());
                }
            }
        }
        return Math.max(1, max);
    }

    public int packageWidth(List<Item> items, Integer explicitWidth) {
        if (explicitWidth != null && explicitWidth > 0) return explicitWidth;
        int max = props.parcel().widthCm();
        if (items != null) {
            for (Item it : items) {
                if (it.widthCm() != null && it.widthCm() > 0) {
                    max = Math.max(max, it.widthCm());
                }
            }
        }
        return Math.max(1, max);
    }

    public int packageHeight(List<Item> items, Integer explicitHeight) {
        if (explicitHeight != null && explicitHeight > 0) return explicitHeight;
        int defaultH = props.parcel().heightCm();
        if (items == null || items.isEmpty()) return defaultH;
        int sumHeight = 0;
        for (Item it : items) {
            int h = (it.heightCm() != null && it.heightCm() > 0) ? it.heightCm() : defaultH;
            sumHeight += h * Math.max(1, it.quantity());
        }
        return Math.min(150, Math.max(defaultH, sumHeight));
    }

    public void validateAddress(Address a) {
        if (a == null || isBlank(a.city()) || isBlank(a.ward())) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS);
        }
    }

    /**
     * @param forCreate when true, receiver name/phone are mandatory (no fallback values).
     */
    public Map<String, Object> build(Address receiver, List<Item> items, int serviceTypeId, boolean forCreate,
                                     String clientOrderCode, BigDecimal codAmount, BigDecimal insuranceValue,
                                     String note) {
        return build(receiver, items, serviceTypeId, forCreate, clientOrderCode, codAmount, insuranceValue, note,
                null, null, null, null);
    }

    public Map<String, Object> build(Address receiver, List<Item> items, int serviceTypeId, boolean forCreate,
                                     String clientOrderCode, BigDecimal codAmount, BigDecimal insuranceValue,
                                     String note, Integer explicitTotalWeight, Integer explicitLength,
                                     Integer explicitWidth, Integer explicitHeight) {
        validateAddress(receiver);
        if (forCreate && (isBlank(receiver.fullName()) || isBlank(receiver.phone()))) {
            throw new BusinessException(FulfillmentErrorCode.INVALID_SHIPPING_ADDRESS,
                    "Receiver name and phone are required to create a shipment");
        }
        GhnProperties.Sender sender = props.sender();
        GhnProperties.Parcel parcel = props.parcel();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("payment_type_id", PAYMENT_TYPE_SELLER); // platform/seller settles shipping fee with GHN; recipient pays only cod_amount
        body.put("required_note", props.requiredNote());
        if (!isBlank(clientOrderCode)) body.put("client_order_code", clientOrderCode);

        body.put("from_name", sender.name());
        body.put("from_phone", sender.phone());
        body.put("from_address", sender.address());
        body.put("from_ward_name", sender.wardName());
        body.put("from_province_name", sender.provinceName());
        body.put("is_new_from_address", true);

        body.put("return_name", sender.name());
        body.put("return_phone", sender.phone());
        body.put("return_address", sender.address());
        body.put("return_ward_name", sender.wardName());
        body.put("return_province_name", sender.provinceName());
        body.put("is_new_return_address", true);

        body.put("to_name", isBlank(receiver.fullName()) ? FALLBACK_NAME : receiver.fullName().trim());
        body.put("to_phone", isBlank(receiver.phone()) ? sender.phone() : receiver.phone().trim());
        body.put("to_address", receiver.fullAddress());
        body.put("to_ward_name", receiver.ward().trim());
        body.put("to_province_name", normalizeProvinceName(receiver.city()));
        body.put("is_new_to_address", true);

        int weight = totalWeight(items, explicitTotalWeight);
        int length = packageLength(items, explicitLength);
        int width = packageWidth(items, explicitWidth);
        int height = packageHeight(items, explicitHeight);

        body.put("weight", weight);
        body.put("length", length);
        body.put("width", width);
        body.put("height", height);
        body.put("service_type_id", serviceTypeId);
        body.put("cod_amount", codAmount == null ? 0 : codAmount.longValue());
        body.put("insurance_value", insuranceValue == null ? 0 : Math.min(insuranceValue.longValue(), 5_000_000L));
        if (!isBlank(note)) body.put("note", note);

        List<Map<String, Object>> ghnItems = new ArrayList<>();
        if (items != null) {
            for (Item it : items) {
                Map<String, Object> m = new LinkedHashMap<>();
                String cleanName = cleanProductName(it.name());
                m.put("name", isBlank(cleanName) ? "San pham" : cleanName);
                // Omit "code" so GHN does not prepend "[SKU-...]" on the waybill printed label
                m.put("quantity", Math.max(1, it.quantity()));
                if (it.price() != null) m.put("price", it.price().longValue());
                int itWeight = (it.weightGrams() != null && it.weightGrams() > 0)
                        ? it.weightGrams() : parcel.defaultItemWeightGrams();
                int itLength = (it.lengthCm() != null && it.lengthCm() > 0)
                        ? it.lengthCm() : parcel.lengthCm();
                int itWidth = (it.widthCm() != null && it.widthCm() > 0)
                        ? it.widthCm() : parcel.widthCm();
                int itHeight = (it.heightCm() != null && it.heightCm() > 0)
                        ? it.heightCm() : parcel.heightCm();
                m.put("weight", itWeight);
                m.put("length", itLength);
                m.put("width", itWidth);
                m.put("height", itHeight);
                ghnItems.add(m);
            }
        }
        if (ghnItems.isEmpty()) {
            body.put("content", "Nexus order");
        } else {
            body.put("items", ghnItems);
        }
        return body;
    }

    /**
     * Checks whether an upstream exception represents GHN's TO_ADDRESS_CONFLICT validation error
     * (street name inside to_address does not match to_ward_name on GHN's map geocoder).
     */
    public static boolean isToAddressConflict(Throwable ex) {
        return ex != null && ex.getMessage() != null && ex.getMessage().contains("TO_ADDRESS_CONFLICT");
    }

    /**
     * Builds a fallback GHN payload using canonical "ward, province" as to_address while preserving
     * the buyer's full street address inside delivery note so waybill creation can still succeed.
     */
    public Map<String, Object> withWardProvinceToAddressFallback(Map<String, Object> body, Address receiver, String note) {
        Map<String, Object> fallbackBody = new LinkedHashMap<>(body);
        String ward = receiver != null && !isBlank(receiver.ward()) ? receiver.ward().trim() : "";
        String province = normalizeProvinceName(receiver != null ? receiver.city() : null);
        fallbackBody.put("to_address", isBlank(ward) ? province : ward + ", " + province);

        String fullAddress = receiver != null ? receiver.fullAddress() : "";
        if (!isBlank(fullAddress)) {
            String streetNote = "Đ/c giao: " + fullAddress.trim();
            String combinedNote = isBlank(note) ? streetNote : streetNote + " | " + note.trim();
            if (combinedNote.length() > 500) {
                combinedNote = combinedNote.substring(0, 500);
            }
            fallbackBody.put("note", combinedNote);
        }
        return fallbackBody;
    }

    public static String normalizeProvinceName(String city) {
        if (city == null || city.isBlank()) return "Hồ Chí Minh";
        String s = city.trim();
        String lower = s.toLowerCase(java.util.Locale.ROOT);
        if (lower.contains("hồ chí minh") || lower.contains("ho chi minh") || lower.contains("hcm") || lower.contains("sài gòn") || lower.contains("sai gon")) {
            return "Hồ Chí Minh";
        }
        if (lower.contains("hà nội") || lower.contains("ha noi") || lower.contains("hn")) {
            return "Hà Nội";
        }
        if (lower.contains("đà nẵng") || lower.contains("da nang")) {
            return "Đà Nẵng";
        }
        if (lower.contains("hải phòng") || lower.contains("hai phong")) {
            return "Hải Phòng";
        }
        if (lower.contains("cần thơ") || lower.contains("can tho")) {
            return "Cần Thơ";
        }
        if (lower.contains("bình dương") || lower.contains("binh duong")) {
            return "Bình Dương";
        }
        if (lower.contains("đồng nai") || lower.contains("dong nai")) {
            return "Đồng Nai";
        }
        return s;
    }

    public static String cleanProductName(String name) {
        if (name == null || name.isBlank()) return "San pham";
        String s = name.trim();
        if (s.startsWith("Product - SKU-") || s.startsWith("Product - ") || s.matches("^[0-9a-fA-F-]{36}$")) {
            return "San pham";
        }
        return s;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}

