package com.nexus.fulfillment;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import java.util.TimeZone;

@SpringBootApplication
public class FulfillmentServiceApplication {

    static {
        // Fix lỗi timezone "Asia/Saigon" trên Windows bị PostgreSQL từ chối
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(FulfillmentServiceApplication.class, args);
    }
}
