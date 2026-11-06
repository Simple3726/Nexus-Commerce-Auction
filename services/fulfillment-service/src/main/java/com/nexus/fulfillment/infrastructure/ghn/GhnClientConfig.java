package com.nexus.fulfillment.infrastructure.ghn;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(GhnProperties.class)
public class GhnClientConfig {

    @Bean
    public RestClient ghnRestClient(GhnProperties props) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(props.connectTimeoutMs());
        factory.setReadTimeout(props.readTimeoutMs());
        return RestClient.builder()
                .baseUrl(props.baseUrl())
                .requestFactory(factory)
                .defaultHeader("Token", props.token() == null ? "" : props.token())
                .defaultHeader("ShopId", String.valueOf(props.shopId()))
                .build();
    }

    @Bean
    public RestClient commerceRestClient(
            @Value("${nexus.services.commerce.url:http://localhost:8083}") String commerceUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);
        return RestClient.builder().baseUrl(commerceUrl).requestFactory(factory).build();
    }
}

