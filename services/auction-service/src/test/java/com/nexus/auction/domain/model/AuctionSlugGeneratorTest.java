package com.nexus.auction.domain.model;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AuctionSlugGeneratorTest {

    @Test
    void toBaseSlug_normalizesVietnameseDiacriticsAndSpecialChars() {
        String title = "Đồng hồ Christopher Ward C60 Trident Pro 300 Anh Quốc [Demo #5 - Sắp mở SCHEDULED]";
        assertEquals(
                "dong-ho-christopher-ward-c60-trident-pro-300-anh-quoc-demo-5-sap-mo-scheduled",
                AuctionSlugGenerator.toBaseSlug(title)
        );
    }

    @Test
    void toBaseSlug_capsLengthAndStripsTrailingHyphens() {
        String veryLong = "Đồng hồ " + "cao-cap ".repeat(30);
        String slug = AuctionSlugGenerator.toBaseSlug(veryLong);
        assertTrue(slug.length() <= AuctionSlugGenerator.MAX_BASE_LENGTH);
        assertFalse(slug.endsWith("-"));
    }

    @Test
    void generateUniqueSlug_appendsSuffixOnCollisionAndHandlesBlank() {
        UUID id = UUID.fromString("a2120000-0000-4000-8000-000000000005");
        Set<String> existing = Set.of("rolex-submariner", "rolex-submariner-2");

        String unique = AuctionSlugGenerator.generateUniqueSlug("Rolex Submariner", id, existing::contains);
        assertEquals("rolex-submariner-3", unique);

        String fallback = AuctionSlugGenerator.generateUniqueSlug("   !!!   ", id, s -> false);
        assertEquals("auction-a2120000", fallback);
    }

    @Test
    void isValidSlug_acceptsCleanSlugsAndRejectsMalformedOnes() {
        assertTrue(AuctionSlugGenerator.isValidSlug("dong-ho-christopher-ward-c60"));
        assertTrue(AuctionSlugGenerator.isValidSlug("a1"));
        assertFalse(AuctionSlugGenerator.isValidSlug(""));
        assertFalse(AuctionSlugGenerator.isValidSlug(null));
        assertFalse(AuctionSlugGenerator.isValidSlug("Invalid-Upper"));
        assertFalse(AuctionSlugGenerator.isValidSlug("bad slug!@#"));
        assertFalse(AuctionSlugGenerator.isValidSlug("-leading-dash"));
    }
}
