package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Cart;
import com.nexus.commerce.domain.model.CartItem;
import com.nexus.commerce.domain.model.CartStatus;
import com.nexus.commerce.infrastructure.persistence.entity.CartItemJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.CartJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartItemRepository;
import com.nexus.commerce.infrastructure.persistence.repository.SpringDataCartRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CartRepositoryAdapterTest {

    @Mock
    private SpringDataCartRepository cartRepository;

    @Mock
    private SpringDataCartItemRepository cartItemRepository;

    @InjectMocks
    private CartRepositoryAdapter adapter;

    private UUID userId;
    private UUID cartId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        cartId = UUID.randomUUID();
    }

    @Test
    @DisplayName("findActiveByUserId converts JPA entity to Domain Cart")
    void findActiveByUserId_shouldConvertCorrectly() {
        CartJpaEntity entity = new CartJpaEntity();
        entity.setCartId(cartId);
        entity.setUserId(userId);
        entity.setStatus(CartStatus.ACTIVE);
        entity.setCurrency("VND");
        entity.setSubtotal(BigDecimal.valueOf(100000));
        entity.setTotalAmount(BigDecimal.valueOf(100000));
        entity.setCreatedAt(Instant.now());
        entity.setUpdatedAt(Instant.now());

        CartItemJpaEntity itemEntity = new CartItemJpaEntity();
        itemEntity.setCartItemId(UUID.randomUUID());
        itemEntity.setCart(entity);
        itemEntity.setProductId(UUID.randomUUID());
        itemEntity.setSkuId(UUID.randomUUID());
        itemEntity.setSellerId(UUID.randomUUID());
        itemEntity.setQuantity(1);
        itemEntity.setUnitPrice(BigDecimal.valueOf(100000));
        itemEntity.setSubtotal(BigDecimal.valueOf(100000));
        itemEntity.setCreatedAt(Instant.now());
        itemEntity.setUpdatedAt(Instant.now());
        entity.getItems().add(itemEntity);

        when(cartRepository.findActiveByUserId(userId)).thenReturn(Optional.of(entity));

        Optional<Cart> result = adapter.findActiveByUserId(userId);

        assertThat(result).isPresent();
        Cart cart = result.get();
        assertThat(cart.getCartId()).isEqualTo(cartId);
        assertThat(cart.getUserId()).isEqualTo(userId);
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getCartItemId()).isEqualTo(itemEntity.getCartItemId());
    }

    @Test
    @DisplayName("save converts domain Cart to entity and persists")
    void save_shouldPersistDomainCart() {
        Cart domainCart = Cart.createNewActive(userId);
        domainCart.addItem(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 2, BigDecimal.valueOf(50000));

        when(cartRepository.findById(domainCart.getCartId())).thenReturn(Optional.empty());
        when(cartRepository.save(any(CartJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        Cart saved = adapter.save(domainCart);

        assertThat(saved).isNotNull();
        assertThat(saved.getCartId()).isEqualTo(domainCart.getCartId());
        assertThat(saved.getItems()).hasSize(1);
        assertThat(saved.getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(100000));
        verify(cartRepository).save(any(CartJpaEntity.class));
    }

    @Test
    @DisplayName("deleteCartItem calls repository deleteById")
    void deleteCartItem_shouldCallDelete() {
        UUID cartItemId = UUID.randomUUID();
        adapter.deleteCartItem(cartItemId);
        verify(cartItemRepository).deleteById(cartItemId);
    }
}
