package com.nexus.user.domain.model.address;

import java.util.List;

public record AdminWard(
        String code,
        String officialCode,
        String provinceCode,
        String name,
        String shortName,
        String divisionType,
        String codename,
        Long ghnWardId,
        String ghnWardName,
        GhnMappingStatus ghnMappingStatus,
        List<String> aliases
) {
    public AdminWard(
            String code,
            String provinceCode,
            String name,
            String divisionType,
            Long ghnWardId,
            String ghnWardName,
            GhnMappingStatus ghnMappingStatus,
            List<String> aliases
    ) {
        this(
                code,
                extractOfficialCode(code),
                provinceCode,
                name,
                name,
                divisionType,
                null,
                ghnWardId,
                ghnWardName,
                ghnMappingStatus,
                aliases != null ? aliases : List.of()
        );
    }

    private static String extractOfficialCode(String code) {
        if (code != null) {
            int lastDash = code.lastIndexOf('-');
            if (lastDash >= 0 && lastDash + 1 < code.length()) {
                return code.substring(lastDash + 1);
            }
        }
        return code;
    }
}
