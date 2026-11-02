package com.nexus.commerce.infrastructure.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class CatalogClientConfig {

    @Bean
    public RestClient catalogRestClient(
            @Value("${nexus.catalog-service.base-url:http://localhost:8082}") String catalogServiceBaseUrl,
            @Value("${nexus.catalog-service.connect-timeout-ms:3000}") int connectTimeoutMs,
            @Value("${nexus.catalog-service.read-timeout-ms:5000}") int readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(connectTimeoutMs);
        requestFactory.setReadTimeout(readTimeoutMs);
        return RestClient.builder()
                .baseUrl(catalogServiceBaseUrl)
                .requestFactory(requestFactory)
                .build();
    }
}
