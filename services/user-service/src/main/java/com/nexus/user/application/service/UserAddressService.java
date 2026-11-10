package com.nexus.user.application.service;

import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;

import java.util.List;
import java.util.UUID;

public interface UserAddressService {

    List<UserAddressResponse> getAddresses(UUID userId);

    UserAddressResponse getAddressById(UUID userId, UUID addressId);

    UserAddressResponse createAddress(UUID userId, UserAddressRequest request);

    UserAddressResponse updateAddress(UUID userId, UUID addressId, UserAddressRequest request);

    UserAddressResponse setDefaultAddress(UUID userId, UUID addressId);

    void deleteAddress(UUID userId, UUID addressId);
}

