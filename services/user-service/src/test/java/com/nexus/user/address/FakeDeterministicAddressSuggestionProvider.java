package com.nexus.user.address;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.domain.model.address.*;
import com.nexus.user.domain.port.address.AddressSuggestionProvider;
import com.nexus.user.infrastructure.exception.UserErrorCode;

import java.math.BigDecimal;
import java.util.*;

/**
 * Deterministic in-memory fake provider strictly for Phase A contract & enforcement tests.
 * Never used in runtime production code; simulates Google Places Autocomplete & Place Details responses.
 */
public class FakeDeterministicAddressSuggestionProvider implements AddressSuggestionProvider {

    private final Map<String, PlaceDetailResult> places = new LinkedHashMap<>();
    private boolean available = true;
    private boolean authoritative = true;

    public FakeDeterministicAddressSuggestionProvider() {
        registerDefaultFixtures();
    }

    public void setAvailable(boolean available) {
        this.available = available;
    }

    public void setAuthoritative(boolean authoritative) {
        this.authoritative = authoritative;
    }

    public void registerPlace(PlaceDetailResult place) {
        places.put(place.placeId(), place);
    }

    private void registerDefaultFixtures() {
        // 1. Exact ROOFTOP match in Phuong Ben Thanh, TP.HCM (Official QĐ 19 code VN-79-26743)
        registerPlace(new PlaceDetailResult(
                "fake-hcm-ben-thanh-123",
                "123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh, Vietnam",
                "123 Đường Lê Lợi",
                "VN-79-26743",
                "Phường Bến Thành",
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7725100"),
                new BigDecimal("106.6980200"),
                AddressPrecision.ROOFTOP,
                "FAKE_DETERMINISTIC",
                true,
                "fake:123-le-loi"
        ));

        // 2. Exact ROOFTOP match in Phuong Sai Gon, TP.HCM (wrong ward if user picked Ben Thanh; official QĐ 19 code VN-79-26740)
        registerPlace(new PlaceDetailResult(
                "fake-hcm-ben-nghe-68",
                "68 Đường Nguyễn Huệ, Phường Sài Gòn, Thành phố Hồ Chí Minh, Vietnam",
                "68 Đường Nguyễn Huệ",
                "VN-79-26740",
                "Phường Sài Gòn",
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7743800"),
                new BigDecimal("106.7034900"),
                AddressPrecision.ROOFTOP,
                "FAKE_DETERMINISTIC",
                true,
                "fake:68-nguyen-hue"
        ));

        // 3. Exact ROOFTOP match in Hanoi (wrong province if user picked HCMC; official QĐ 19 code VN-01-00082)
        registerPlace(new PlaceDetailResult(
                "fake-hn-trang-tien-15",
                "15 Phố Tràng Tiền, Phường Cửa Nam, Thành phố Hà Nội, Vietnam",
                "15 Phố Tràng Tiền",
                "VN-01-00082",
                "Phường Cửa Nam",
                "VN-01",
                "Thành phố Hà Nội",
                "Vietnam",
                new BigDecimal("21.0245000"),
                new BigDecimal("105.8572000"),
                AddressPrecision.ROOFTOP,
                "FAKE_DETERMINISTIC",
                true,
                "fake:15-trang-tien"
        ));

        // 4. Low-precision (WARD_CENTROID / STREET) match
        registerPlace(new PlaceDetailResult(
                "fake-low-precision-street",
                "Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh, Vietnam",
                "Đường Lê Lợi",
                "VN-79-26743",
                "Phường Bến Thành",
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7720000"),
                new BigDecimal("106.6970000"),
                AddressPrecision.STREET,
                "FAKE_DETERMINISTIC",
                true,
                "fake:low-precision"
        ));

        // 5. Non-authoritative curated/fallback simulation (must never pass verification)
        registerPlace(new PlaceDetailResult(
                "fake-non-authoritative",
                "123 Đường Lê Lợi, Phường Bến Thành, Thành phố Hồ Chí Minh",
                "123 Đường Lê Lợi",
                "VN-79-26743",
                "Phường Bến Thành",
                "VN-79",
                "Thành phố Hồ Chí Minh",
                "Vietnam",
                new BigDecimal("10.7725100"),
                new BigDecimal("106.6980200"),
                AddressPrecision.ROOFTOP,
                "CURATED_FALLBACK",
                false,
                "curated:0"
        ));

        // 6. Real-world Thành phố Huế division (Official QĐ 19 code VN-46-19753)
        registerPlace(new PlaceDetailResult(
                "fake-hue-vinh-ninh-10",
                "10 Đường Lê Lợi, Phường Phú Xuân, Thành phố Huế, Vietnam",
                "10 Đường Lê Lợi",
                "VN-46-19753",
                "Phường Phú Xuân",
                "VN-46",
                "Thành phố Huế",
                "Vietnam",
                new BigDecimal("16.4619000"),
                new BigDecimal("107.5888000"),
                AddressPrecision.ROOFTOP,
                "FAKE_DETERMINISTIC",
                true,
                "fake:hue-10"
        ));
    }

    @Override
    public String providerName() {
        return "FAKE_DETERMINISTIC";
    }

    @Override
    public boolean isAuthoritative() {
        return authoritative;
    }

    @Override
    public boolean isAvailable() {
        return available;
    }

    @Override
    public List<AddressSuggestion> suggest(AddressSuggestionQuery query) {
        if (!available) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE);
        }
        String needle = query.query() != null ? query.query().trim().toLowerCase(Locale.ROOT) : "";
        return places.values().stream()
                .filter(p -> needle.isEmpty() || p.formattedAddress().toLowerCase(Locale.ROOT).contains(needle))
                .limit(Math.max(1, query.limit()))
                .map(p -> new AddressSuggestion(
                        p.placeId(),
                        p.formattedAddress(),
                        p.streetAddress(),
                        p.wardName() + ", " + p.provinceName(),
                        p.streetAddress(),
                        p.wardCode(),
                        p.wardName(),
                        p.provinceCode(),
                        p.provinceName(),
                        p.latitude(),
                        p.longitude(),
                        p.precision(),
                        p.provider(),
                        p.authoritative()
                ))
                .toList();
    }

    @Override
    public Optional<PlaceDetailResult> getPlaceDetail(String placeId, String expectedProvinceCode, String expectedWardCode) {
        if (!available) {
            throw new BusinessException(UserErrorCode.USR_ADDRESS_PROVIDER_UNAVAILABLE);
        }
        return Optional.ofNullable(places.get(placeId));
    }
}
