package com.nexus.commerce.application.dto.response;

public record OrderReceiverDto(
        String fullName,
        String phone,
        String address,
        String ward,
        String district,
        String city,
        String country
) {}

