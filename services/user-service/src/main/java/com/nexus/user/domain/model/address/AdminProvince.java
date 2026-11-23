package com.nexus.user.domain.model.address;

import java.util.List;

public record AdminProvince(
        String code,
        String officialCode,
        String name,
        String shortName,
        String divisionType,
        String codename,
        Long ghnProvinceId,
        String ghnProvinceName,
        GhnMappingStatus ghnMappingStatus,
        List<String> aliases
) {
    public AdminProvince(
            String code,
            String name,
            String codename,
            Long ghnProvinceId,
            String ghnProvinceName,
            GhnMappingStatus ghnMappingStatus,
            List<String> aliases
    ) {
        this(
                code,
                extractOfficialCode(code),
                name,
                name,
                inferDivisionType(name),
                codename,
                ghnProvinceId,
                ghnProvinceName,
                ghnMappingStatus,
                aliases != null ? aliases : List.of()
        );
    }

    private static String extractOfficialCode(String code) {
        if (code != null && code.startsWith("VN-") && code.length() > 3) {
            return code.substring(3);
        }
        return code;
    }

    private static String inferDivisionType(String name) {
        if (name == null) {
            return null;
        }
        String lower = name.trim().toLowerCase();
        if (lower.startsWith("thành phố")) {
            return "thành phố";
        }
        if (lower.startsWith("tỉnh")) {
            return "tỉnh";
        }
        return null;
    }
}
