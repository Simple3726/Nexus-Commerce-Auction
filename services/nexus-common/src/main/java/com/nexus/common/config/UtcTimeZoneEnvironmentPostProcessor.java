package com.nexus.common.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.ConfigurableEnvironment;

import java.util.TimeZone;

/**
 * Đảm bảo JVM TimeZone luôn được chuẩn hóa về UTC ngay từ bước khởi tạo Environment của Spring Boot,
 * ngăn chặn lỗi PostgreSQL JDBC: FATAL: invalid value for parameter "TimeZone": "Asia/Saigon" trên Windows.
 */
@Order(Ordered.HIGHEST_PRECEDENCE)
public class UtcTimeZoneEnvironmentPostProcessor implements EnvironmentPostProcessor {

    static {
        System.setProperty("user.timezone", "UTC");
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        System.setProperty("user.timezone", "UTC");
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }
}

