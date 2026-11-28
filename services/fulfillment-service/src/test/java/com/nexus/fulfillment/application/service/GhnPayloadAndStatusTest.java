package com.nexus.fulfillment.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.application.dto.ShippingDtos.Item;
import com.nexus.fulfillment.infrastructure.ghn.GhnProperties;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class GhnPayloadAndStatusTest {

    private final GhnProperties props = new GhnProperties(null, "t", 1L, 0, 0, 0, null, null, null, null);
    private final GhnPayloadFactory factory = new GhnPayloadFactory(props);

    private static Address addr() {
        return new Address("Tran Minh Anh", "0987654321", "12 Nguyen Hue", "Phường Sài Gòn", "Hồ Chí Minh", "Vietnam");
    }

    private static Item item(int qty) {
        return new Item(UUID.randomUUID(), UUID.randomUUID(), "Tai nghe", "SKU-1", qty, BigDecimal.valueOf(200000));
    }

    @Test
    void usesTwoLevelAddressWithoutDistrict() {
        Map<String, Object> body = factory.build(addr(), List.of(item(2)), 2, true, "ORD-1", null, null, null);
        assertEquals(true, body.get("is_new_to_address"));
        assertEquals("Phường Sài Gòn", body.get("to_ward_name"));
        assertEquals("Hồ Chí Minh", body.get("to_province_name"));
        assertFalse(body.containsKey("to_district_name"));
        assertFalse(body.containsKey("to_district_id"));
        assertEquals(true, body.get("is_new_from_address"));
        assertEquals(1000, body.get("weight")); // 2 x 500g default
        assertEquals("ORD-1", body.get("client_order_code"));
        assertEquals(GhnPayloadFactory.PAYMENT_TYPE_SELLER, body.get("payment_type_id"));
        assertEquals(0L, body.get("cod_amount"));
    }

    @Test
    void setsSellerPaysShippingAndPassesCodAmountForCodOrders() {
        Map<String, Object> prepaid = factory.build(addr(), List.of(item(1)), 2, true, "ORD-PREPAID", BigDecimal.ZERO, BigDecimal.valueOf(200000), null);
        assertEquals(GhnPayloadFactory.PAYMENT_TYPE_SELLER, prepaid.get("payment_type_id"));
        assertEquals(0L, prepaid.get("cod_amount"));

        Map<String, Object> cod = factory.build(addr(), List.of(item(1)), 2, true, "ORD-COD", BigDecimal.valueOf(238600), BigDecimal.valueOf(200000), null);
        assertEquals(GhnPayloadFactory.PAYMENT_TYPE_SELLER, cod.get("payment_type_id"));
        assertEquals(238600L, cod.get("cod_amount"));
    }

    @Test
    void rejectsMissingWardOrProvince() {
        Address noWard = new Address("A", "0987654321", "x", " ", "Hồ Chí Minh", null);
        assertThrows(BusinessException.class, () -> factory.build(noWard, List.of(item(1)), 2, false, null, null, null, null));
    }

    @Test
    void createRequiresReceiverNameAndPhone() {
        Address noPhone = new Address("A", null, "x", "Phường Sài Gòn", "Hồ Chí Minh", null);
        assertThrows(BusinessException.class, () -> factory.build(noPhone, List.of(item(1)), 2, true, "O", null, null, null));
        // quote (preview) tolerates missing contact data
        assertDoesNotThrow(() -> factory.build(noPhone, List.of(item(1)), 2, false, null, null, null, null));
    }

    @Test
    void picksHeavyServiceFor20kgOrMore() {
        assertEquals(2, factory.serviceTypeFor(List.of(item(1))));
        assertEquals(5, factory.serviceTypeFor(List.of(item(40)))); // 40 x 500g = 20kg
        // Custom weight per item
        Item heavyItem = new Item(UUID.randomUUID(), UUID.randomUUID(), "May tap gym", "GYM-1", 1,
                BigDecimal.valueOf(5000000), 25000, 100, 60, 50);
        assertEquals(5, factory.serviceTypeFor(List.of(heavyItem)));
    }

    @Test
    void calculatesCustomWeightAndDimensions() {
        Item item1 = new Item(UUID.randomUUID(), UUID.randomUUID(), "Laptop", "LAP-1", 1,
                BigDecimal.valueOf(15000000), 1800, 35, 25, 4);
        Item item2 = new Item(UUID.randomUUID(), UUID.randomUUID(), "Chuot", "MOU-1", 2,
                BigDecimal.valueOf(500000), 150, 12, 8, 4);

        Map<String, Object> body = factory.build(addr(), List.of(item1, item2), 2, false, null, null, null, null);
        // Total weight: 1800 * 1 + 150 * 2 = 2100g
        assertEquals(2100, body.get("weight"));
        // Length: max(20, 35, 12) = 35
        assertEquals(35, body.get("length"));
        // Width: max(15, 25, 8) = 25
        assertEquals(25, body.get("width"));
        // Height: max(10, 4*1 + 4*2 = 12) = 12
        assertEquals(12, body.get("height"));
    }

    @Test
    void buildsWardProvinceFallbackWhenStreetConflictsWithWard() {
        Address conflictAddr = new Address(
                "Khánh Văn", "0369164703", "Đường D2B", "Phường Tăng Nhơn Phú", "Thành phố Hồ Chí Minh", "Vietnam");
        Map<String, Object> body = factory.build(
                conflictAddr, List.of(item(1)), 2, true, "ORD-1", null, null, "Giao giờ hành chính");

        Map<String, Object> fallback = factory.withWardProvinceToAddressFallback(
                body, conflictAddr, "Giao giờ hành chính");

        assertEquals("Phường Tăng Nhơn Phú, Hồ Chí Minh", fallback.get("to_address"));
        assertEquals("Phường Tăng Nhơn Phú", fallback.get("to_ward_name"));
        assertEquals("Hồ Chí Minh", fallback.get("to_province_name"));
        assertTrue(String.valueOf(fallback.get("note")).contains("Đường D2B, Phường Tăng Nhơn Phú, Thành phố Hồ Chí Minh"));
        assertTrue(String.valueOf(fallback.get("note")).contains("Giao giờ hành chính"));
        assertTrue(GhnPayloadFactory.isToAddressConflict(new RuntimeException("GHN: To address conflict [TO_ADDRESS_CONFLICT]")));
        assertFalse(GhnPayloadFactory.isToAddressConflict(new RuntimeException("GHN: Other error")));
    }

    @Test
    void mapsGhnStatusesToShipmentAndOrderStatus() {
        assertEquals("PROCESSING", GhnStatusMapper.map("ready_to_pick").orderStatus());
        assertEquals("PICKING", GhnStatusMapper.map("picking").shipmentStatus());
        assertEquals("SHIPPED", GhnStatusMapper.map("transporting").orderStatus());
        assertEquals("OUT_FOR_DELIVERY", GhnStatusMapper.map("delivering").shipmentStatus());
        assertEquals("DELIVERED", GhnStatusMapper.map("delivered").orderStatus());
        assertNull(GhnStatusMapper.map("delivery_fail").orderStatus());
        assertEquals("RETURNING", GhnStatusMapper.map("returning").shipmentStatus());
        assertEquals("CANCELLED", GhnStatusMapper.map("cancel").shipmentStatus());
        assertEquals("EXCEPTION", GhnStatusMapper.map("something_new").shipmentStatus());
    }
}

