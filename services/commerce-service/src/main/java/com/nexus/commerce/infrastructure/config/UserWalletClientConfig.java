package com.nexus.commerce.infrastructure.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class UserWalletClientConfig {

    @Bean
    public RestClient userRestClient(
            @Value("${nexus.services.user.url:http://localhost:8081}") String userBaseUrl,
            @Value("${nexus.services.user.connect-timeout-ms:3000}") int connectTimeoutMs,
            @Value("${nexus.services.user.read-timeout-ms:5000}") int readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(connectTimeoutMs);
        requestFactory.setReadTimeout(readTimeoutMs);
        return RestClient.builder()
                .baseUrl(userBaseUrl)
                .requestFactory(requestFactory)
                .build();
    }
}
