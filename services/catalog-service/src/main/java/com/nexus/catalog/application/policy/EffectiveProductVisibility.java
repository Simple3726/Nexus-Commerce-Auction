package com.nexus.catalog.application.policy;

/** Result of effective public-visibility evaluation for one Product. */
public record EffectiveProductVisibility(
        boolean publiclyVisible,
        EffectiveProductVisibilityReason reason
) {
    public static EffectiveProductVisibility hidden(EffectiveProductVisibilityReason reason) {
        return new EffectiveProductVisibility(false, reason);
    }

    public static EffectiveProductVisibility visible() {
        return new EffectiveProductVisibility(true, EffectiveProductVisibilityReason.VISIBLE);
    }
}
