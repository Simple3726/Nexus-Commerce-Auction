package com.nexus.auction;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication(scanBasePackages = {"com.nexus.auction", "com.nexus.common"})
@EnableScheduling // Worker jobs (anti-sniping, settlement, outbox relay) chạy trong service (không dùng RabbitMQ)
public class AuctionServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(AuctionServiceApplication.class, args);
    }
}
