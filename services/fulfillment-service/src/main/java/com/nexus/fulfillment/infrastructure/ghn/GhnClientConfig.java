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
        return buildGhnClient(props, props.connectTimeoutMs(), props.readTimeoutMs());
    }

    /**
     * Fast-fail RestClient dedicated to checkout shipping quotes & master-data lookups.
     * Ensures GHN latency degrades to the SHADOW fallback well within commerce-service's read timeout.
     */
    @Bean
    public RestClient quoteGhnRestClient(
            GhnProperties props,
            @Value("${ghn.quote-connect-timeout-ms:2000}") int quoteConnectTimeoutMs,
            @Value("${ghn.quote-read-timeout-ms:3500}") int quoteReadTimeoutMs) {
        int connectMs = quoteConnectTimeoutMs > 0 ? Math.min(quoteConnectTimeoutMs, props.connectTimeoutMs()) : 2000;
        int readMs = quoteReadTimeoutMs > 0 ? Math.min(quoteReadTimeoutMs, props.readTimeoutMs()) : 3500;
        return buildGhnClient(props, connectMs, readMs);
    }

    private RestClient buildGhnClient(GhnProperties props, int connectTimeoutMs, int readTimeoutMs) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(connectTimeoutMs);
        factory.setReadTimeout(readTimeoutMs);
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

