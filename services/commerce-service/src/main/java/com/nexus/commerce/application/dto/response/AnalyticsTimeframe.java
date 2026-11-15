package com.nexus.commerce.application.dto.response;

import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.exception.BusinessException;

import java.util.Locale;

public enum AnalyticsTimeframe {
    SEVEN_DAYS("7D", "7d", 7, false),
    THIRTY_DAYS("30D", "30d", 30, false),
    NINETY_DAYS("90D", "3m", 90, false),
    ONE_YEAR("1Y", "12m", 365, true);

    private final String code;
    private final String legacyRange;
    private final int days;
    private final boolean groupByMonth;

    AnalyticsTimeframe(String code, String legacyRange, int days, boolean groupByMonth) {
        this.code = code;
        this.legacyRange = legacyRange;
        this.days = days;
        this.groupByMonth = groupByMonth;
    }

    public String getCode() {
        return code;
    }

    public String getLegacyRange() {
        return legacyRange;
    }

    public int getDays() {
        return days;
    }

    public boolean isGroupByMonth() {
        return groupByMonth;
    }

    public static AnalyticsTimeframe fromParams(String timeframe, String range) {
        String raw = (timeframe != null && !timeframe.isBlank()) ? timeframe : range;
        if (raw == null || raw.isBlank()) {
            return SEVEN_DAYS;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "7D" -> SEVEN_DAYS;
            case "30D" -> THIRTY_DAYS;
            case "90D", "3M" -> NINETY_DAYS;
            case "1Y", "12M", "365D" -> ONE_YEAR;
            default -> throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Unsupported timeframe '" + raw + "'. Allowed values: 7D, 30D, 90D, 1Y"
            );
        };
    }
}
