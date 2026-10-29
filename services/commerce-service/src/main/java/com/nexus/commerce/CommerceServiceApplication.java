package com.nexus.commerce;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import java.util.TimeZone;

@SpringBootApplication
public class CommerceServiceApplication {

    static {
        // Fix lỗi timezone "Asia/Saigon" trên Windows bị PostgreSQL từ chối
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(CommerceServiceApplication.class, args);
    }
}
