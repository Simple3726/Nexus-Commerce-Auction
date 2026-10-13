package com.nexus.user;

import java.util.TimeZone;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication(scanBasePackages = {"com.nexus.user", "com.nexus.common"})
public class UserServiceApplication {
    public static void main(String[] args) {
        // Fix lỗi timezone "Asia/Saigon" trên Windows bị PostgreSQL từ chối
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(UserServiceApplication.class, args);
    }
}
