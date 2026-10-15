package com.nexus.catalog.infrastructure.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class UserServiceClientConfig {

    @Bean
    RestClient userServiceRestClient(
            @Value("${nexus.user-service.base-url:http://localhost:8081}") String userServiceBaseUrl,
            @Value("${nexus.user-service.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${nexus.user-service.read-timeout-ms:3000}") int readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(connectTimeoutMs);
        requestFactory.setReadTimeout(readTimeoutMs);
        return RestClient.builder()
                .baseUrl(userServiceBaseUrl)
                .requestFactory(requestFactory)
                .build();
    }
}
