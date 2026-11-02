package com.nexus.commerce;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import java.util.TimeZone;

@SpringBootApplication(scanBasePackages = {"com.nexus.commerce", "com.nexus.common"})
public class CommerceServiceApplication {

    static {
        // Fix lỗi timezone "Asia/Saigon" trên Windows bị PostgreSQL từ chối
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    @PostConstruct
    public void init() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(CommerceServiceApplication.class, args);
    }
}
