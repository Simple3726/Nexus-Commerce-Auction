package com.nexus.user.domain.model;

public enum TrustLevel {
    LEVEL_1,
    LEVEL_2,
    LEVEL_3,
    LEVEL_4,
    LEVEL_5;

    public static TrustLevel fromScore(int score) {
        if (score >= 95) return LEVEL_5;
        if (score >= 85) return LEVEL_4;
        if (score >= 70) return LEVEL_3;
        if (score >= 50) return LEVEL_2;
        return LEVEL_1;
    }
}
