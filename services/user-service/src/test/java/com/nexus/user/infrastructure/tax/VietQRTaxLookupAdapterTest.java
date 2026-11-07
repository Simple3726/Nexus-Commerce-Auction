package com.nexus.user.infrastructure.tax;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.user.application.dto.TaxVerificationResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VietQRTaxLookupAdapterTest {

    @Mock
    private RestTemplate restTemplate;

    @Mock
    private StringRedisTemplate redisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private VietQRTaxLookupAdapter adapter;

    @BeforeEach
    void setUp() {
        adapter = new VietQRTaxLookupAdapter(restTemplate, objectMapper, redisTemplate);
        ReflectionTestUtils.setField(adapter, "vietqrBaseUrl", "https://api.vietqr.io/v2/business");
        ReflectionTestUtils.setField(adapter, "cacheTtlSeconds", 86400L);
    }

    @Test
    @DisplayName("Verify tax code: returns cached result if found in Redis without calling VietQR")
    void verifyTaxCode_cachedInRedis() throws Exception {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        TaxVerificationResult cached = new TaxVerificationResult(
                "0101248141",
                "CONG TY CO PHAN CONG NGHE NEXUS",
                null,
                "Ha Noi",
                true,
                "Tax code verified successfully"
        );
        String json = objectMapper.writeValueAsString(cached);
        when(valueOperations.get("tax:lookup:0101248141")).thenReturn(json);

        TaxVerificationResult result = adapter.verifyTaxCode("0101248141");

        assertThat(result.isValid()).isTrue();
        assertThat(result.businessName()).isEqualTo("CONG TY CO PHAN CONG NGHE NEXUS");
        verify(restTemplate, never()).getForEntity(anyString(), any());
    }

    @Test
    @DisplayName("Verify tax code: calls VietQR API, returns valid info, and caches in Redis for 24h")
    void verifyTaxCode_vietqrSuccess() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("tax:lookup:0101248141")).thenReturn(null);

        String jsonResponse = """
                {
                  "code": "00",
                  "desc": "success",
                  "data": {
                    "id": "0101248141",
                    "name": "CONG TY CP CONG NGHE NEXUS",
                    "internationalName": "NEXUS TECH JSC",
                    "address": "So 1 Tran Phu, Ha Dong, Ha Noi"
                  }
                }
                """;
        when(restTemplate.getForEntity("https://api.vietqr.io/v2/business/0101248141", String.class))
                .thenReturn(new ResponseEntity<>(jsonResponse, HttpStatus.OK));

        TaxVerificationResult result = adapter.verifyTaxCode("0101248141");

        assertThat(result.isValid()).isTrue();
        assertThat(result.businessName()).isEqualTo("CONG TY CP CONG NGHE NEXUS");
        assertThat(result.internationalName()).isEqualTo("NEXUS TECH JSC");
        assertThat(result.address()).isEqualTo("So 1 Tran Phu, Ha Dong, Ha Noi");

        verify(valueOperations).set(eq("tax:lookup:0101248141"), anyString(), eq(Duration.ofSeconds(86400L)));
    }

    @Test
    @DisplayName("Verify tax code: soft fallback on HTTP 429 rate limit exceeded")
    void verifyTaxCode_rateLimit429() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get("tax:lookup:0101248141")).thenReturn(null);

        when(restTemplate.getForEntity("https://api.vietqr.io/v2/business/0101248141", String.class))
                .thenThrow(new HttpClientErrorException(HttpStatus.TOO_MANY_REQUESTS, "Rate limit exceeded"));

        TaxVerificationResult result = adapter.verifyTaxCode("0101248141");

        assertThat(result.isValid()).isFalse();
        assertThat(result.statusMessage()).contains("429");
    }
}
