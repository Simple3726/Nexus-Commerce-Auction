package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class KycMediaUrlValidatorTest {

    @Test
    @DisplayName("Allows null or blank optional URLs")
    void validateOptional_blankReturnsNull() {
        KycMediaUrlValidator validator = new KycMediaUrlValidator("https://nexuscommerce.online/nexus-product-images");
        assertThat(validator.validateOptional(null, "tax_document_url")).isNull();
        assertThat(validator.validateOptional("   ", "tax_document_url")).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "blob:http://localhost:5173/d0626fc2-06b1-4e57-8e18-ad9fa084412e",
            "BLOB:https://nexuscommerce.online/278e5d27-a8e6-48a6-b54b-24390c276351",
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
            "file:///C:/Users/test/cccd.jpg",
            "javascript:alert(1)",
            "http://localhost:5173/cccd.jpg",
            "http://localhost:9000/nexus-product-images/kyc/1.jpg",
            "http://127.0.0.1:9000/nexus-product-images/kyc/1.jpg",
            "http://[::1]:9000/nexus-product-images/kyc/1.jpg",
            "not-a-valid-url"
    })
    @DisplayName("Rejects blob:, data:, file:, localhost, and malformed URLs")
    void validateOptional_rejectsForbiddenUrls(String badUrl) {
        KycMediaUrlValidator validator = new KycMediaUrlValidator("");
        assertThatThrownBy(() -> validator.validateOptional(badUrl, "cccd_front_url"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_VALIDATION_FAILED));
    }

    @Test
    @DisplayName("Accepts valid Object Storage URL matching configured public base URL")
    void validateOptional_acceptsMatchingObjectStorageUrl() {
        KycMediaUrlValidator validator = new KycMediaUrlValidator("https://nexuscommerce.online/nexus-product-images/");
        String valid = "https://nexuscommerce.online/nexus-product-images/kyc/u1/2026/11/abc.jpg";
        assertThat(validator.validateOptional(" " + valid + " ", "cccd_front_url")).isEqualTo(valid);
    }

    @Test
    @DisplayName("Rejects external URL outside configured Object Storage public base URL")
    void validateOptional_rejectsExternalUrlWhenBaseConfigured() {
        KycMediaUrlValidator validator = new KycMediaUrlValidator("https://nexuscommerce.online/nexus-product-images");
        assertThatThrownBy(() -> validator.validateOptional("https://evil.example.com/fake.jpg", "cccd_front_url"))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(UserErrorCode.USR_VALIDATION_FAILED));
    }

    @Test
    @DisplayName("Allows localhost MinIO URL when allowLocalStorage=true and publicBaseUrl is empty, while still rejecting blob/data or mismatched base")
    void validateOptional_allowsLocalStorageOnlyWhenExplicitlyEnabledAndNoPublicBase() {
        KycMediaUrlValidator localDevValidator = new KycMediaUrlValidator("", true);
        String localMinioUrl = "http://localhost:9000/nexus-product-images/kyc/u1/front.jpg";
        assertThat(localDevValidator.validateOptional(localMinioUrl, "cccd_front_url"))
                .isEqualTo(localMinioUrl);

        assertThatThrownBy(() -> localDevValidator.validateOptional("blob:http://localhost:5173/abc", "cccd_front_url"))
                .isInstanceOf(BusinessException.class);

        KycMediaUrlValidator prodValidator = new KycMediaUrlValidator("https://nexuscommerce.online/nexus-product-images", true);
        assertThatThrownBy(() -> prodValidator.validateOptional(localMinioUrl, "cccd_front_url"))
                .isInstanceOf(BusinessException.class);
    }
}
