package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyRequest;
import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyListResponse;
import com.nexus.commerce.application.dto.realestate.RemoveFavoritePropertyResponse;

import java.util.UUID;

public interface BuyerFavoritePropertyService {

    FavoritePropertyListResponse getFavorites(UUID buyerId, int page, int limit, String sort, String search);

    AddFavoritePropertyResponse addFavorite(UUID buyerId, AddFavoritePropertyRequest request);

    RemoveFavoritePropertyResponse removeFavorite(UUID buyerId, String propertyId);
}

