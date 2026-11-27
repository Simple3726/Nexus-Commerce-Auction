package com.nexus.catalog.application.policy;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CategorySlugGeneratorTest {

    @Test
    void toBaseSlug_normalizesVietnameseDiacriticsAndSpecialCharacters() {
        assertThat(CategorySlugGenerator.toBaseSlug("Áo sơ mi & Áo polo")).isEqualTo("ao-so-mi-ao-polo");
        assertThat(CategorySlugGenerator.toBaseSlug("Thời trang & Đồ hiệu xa xỉ"))
                .isEqualTo("thoi-trang-do-hieu-xa-xi");
        assertThat(CategorySlugGenerator.toBaseSlug("Đồng hồ lặn chuyên nghiệp 300m+"))
                .isEqualTo("dong-ho-lan-chuyen-nghiep-300m");
        assertThat(CategorySlugGenerator.toBaseSlug("Sony (Alpha / Mirrorless / Ống kính)"))
                .isEqualTo("sony-alpha-mirrorless-ong-kinh");
    }

    @Test
    void generateUniqueSlug_appendsSuffixOnCollisionAndFallsBackForBlankNames() {
        Set<String> existing = Set.of("thoi-trang-nam", "thoi-trang-nam-2");
        assertThat(CategorySlugGenerator.generateUniqueSlug("Thời trang Nam", UUID.randomUUID(), existing::contains))
                .isEqualTo("thoi-trang-nam-3");

        UUID fallbackId = UUID.fromString("11111111-1111-4111-8111-111111111111");
        assertThat(CategorySlugGenerator.generateUniqueSlug("@@@", fallbackId, candidate -> false))
                .isEqualTo(fallbackId.toString());
    }
}
