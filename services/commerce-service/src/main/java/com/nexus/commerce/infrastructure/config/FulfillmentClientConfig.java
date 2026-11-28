package com.nexus.commerce.infrastructure.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class FulfillmentClientConfig {

    @Bean
    public RestClient fulfillmentRestClient(
            @Value("${nexus.services.fulfillment.url:http://localhost:8086}") String fulfillmentServiceBaseUrl,
            @Value("${nexus.services.fulfillment.connect-timeout-ms:3000}") int connectTimeoutMs,
            @Value("${nexus.services.fulfillment.read-timeout-ms:20000}") int readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(connectTimeoutMs);
        requestFactory.setReadTimeout(readTimeoutMs);
        return RestClient.builder()
                .baseUrl(fulfillmentServiceBaseUrl)
                .requestFactory(requestFactory)
                .build();
    }
}

