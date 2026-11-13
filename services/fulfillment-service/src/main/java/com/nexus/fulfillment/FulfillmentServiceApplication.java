package com.nexus.fulfillment;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.util.TimeZone;

@SpringBootApplication(scanBasePackages = {"com.nexus.fulfillment", "com.nexus.common"})
@EnableScheduling
public class FulfillmentServiceApplication {

    static {
        // Fix lỗi timezone "Asia/Saigon" trên Windows bị PostgreSQL từ chối
        System.setProperty("user.timezone", "UTC");
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    public static void main(String[] args) {
        System.setProperty("user.timezone", "UTC");
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(FulfillmentServiceApplication.class, args);
    }
}
