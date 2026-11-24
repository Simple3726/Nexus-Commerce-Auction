package com.nexus.user.infrastructure.persistence;

import com.nexus.user.address.FakeDeterministicAddressSuggestionProvider;
import com.nexus.user.application.dto.UserAddressRequest;
import com.nexus.user.application.dto.UserAddressResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.service.UserAddressServiceImpl;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.model.address.AddressVerificationStatus;
import com.nexus.user.infrastructure.address.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
class V16AddressVerificationMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UserJpaRepository userJpaRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private UserAddressJpaRepository addressRepository;

    @Autowired
    private AddressVerificationAuditLogJpaRepository auditLogRepository;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void flywayV16SchemaConstraintsAndAuditLogWorkEndToEnd() {
        // 1. Insert user + legacy UNVERIFIED address
        UserJpaEntity savedUser = userJpaRepository.save(UserJpaEntity.builder()
                .email("v16-" + UUID.randomUUID() + "@nexus.vn")
                .passwordHash("hashed")
                .fullName("Migration Test User")
                .role("BUYER")
                .status("ACTIVE")
                .active(true)
                .build());

        UserAddressJpaEntity legacyAddr = addressRepository.save(UserAddressJpaEntity.builder()
                .userId(savedUser.getId())
                .label("Legacy")
                .recipientName("Legacy User")
                .phoneNumber("0901234567")
                .province("Thành phố Hồ Chí Minh")
                .ward("Phường Bến Thành")
                .streetAddress("Old Free Text Street")
                .fullAddress("Old Free Text Street, Phường Bến Thành, Thành phố Hồ Chí Minh")
                .country("Vietnam")
                .isDefault(false)
                .build());

        assertEquals("UNVERIFIED", legacyAddr.getVerificationStatus());
        assertEquals("NOT_AVAILABLE", legacyAddr.getSpatialVerificationStatus());
        assertNull(legacyAddr.getVerifiedAt());

        // 2. DB constraint blocks marking VERIFIED without verified_at / place_id / coordinates,
        // and blocks PIN_CONFIRMED without verified_at / coordinates
        assertThrows(DataIntegrityViolationException.class, () ->
                jdbcTemplate.update(
                        "UPDATE user_svc.user_addresses SET verification_status = 'VERIFIED' WHERE id = ?",
                        legacyAddr.getId()
                )
        );
        assertThrows(DataIntegrityViolationException.class, () ->
                jdbcTemplate.update(
                        "UPDATE user_svc.user_addresses SET verification_status = 'PIN_CONFIRMED' WHERE id = ?",
                        legacyAddr.getId()
                )
        );

        // 3. Persist real ENFORCE verified address & audit log via service
        AddressVerificationProperties props = new AddressVerificationProperties();
        props.setMode(AddressVerificationMode.ENFORCE);
        AddressVerificationServiceImpl verifService = new AddressVerificationServiceImpl(
                props,
                new FakeDeterministicAddressSuggestionProvider(),
                new VersionedAdministrativeDivisionCatalog(),
                new UnavailableSpatialBoundaryChecker(),
                auditLogRepository
        );
        UserAddressServiceImpl addrService = new UserAddressServiceImpl(addressRepository, userRepository, verifService);

        UserAddressResponse verified = transactionTemplate.execute(status ->
                addrService.createAddress(savedUser.getId(), new UserAddressRequest(
                        "Home", "Verified User", "0901234567",
                        "Thành phố Hồ Chí Minh", "Phường Bến Thành", "123 Đường Lê Lợi",
                        null, "Vietnam", null, null, null,
                        "fake-hcm-ben-thanh-123", "FAKE_DETERMINISTIC", true,
                        "SHIPPING", "VN-79", "VN-79-26743", "Lầu 4", null, null
                ))
        );

        assertEquals(AddressVerificationStatus.VERIFIED.name(), verified.verificationStatus());
        assertEquals("NOT_AVAILABLE", verified.spatialVerificationStatus());
        assertEquals("Lầu 4", verified.addressDetail());
        assertTrue(auditLogRepository.count() >= 1);
    }
}
