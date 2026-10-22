package com.nexus.notification.infrastructure.persistence.adapter;

import com.nexus.notification.domain.model.UserContact;
import com.nexus.notification.domain.repository.UserContactRepository;
import com.nexus.notification.infrastructure.persistence.entity.UserContactJpaEntity;
import com.nexus.notification.infrastructure.persistence.repository.UserContactSpringDataRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class UserContactRepositoryAdapter implements UserContactRepository {

    private final UserContactSpringDataRepository repository;

    public UserContactRepositoryAdapter(UserContactSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public UserContact save(UserContact contact) {
        UserContactJpaEntity entity = UserContactJpaEntity.builder()
                .userId(contact.getUserId())
                .email(contact.getEmail())
                .fullName(contact.getFullName())
                .locale(contact.getLocale() != null ? contact.getLocale() : "vi")
                .emailStatus(contact.getEmailStatus() != null ? contact.getEmailStatus() : "VALID")
                .updatedAt(Instant.now())
                .build();

        UserContactJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<UserContact> findByUserId(UUID userId) {
        return repository.findById(userId).map(this::toDomain);
    }

    private UserContact toDomain(UserContactJpaEntity entity) {
        return UserContact.builder()
                .userId(entity.getUserId())
                .email(entity.getEmail())
                .fullName(entity.getFullName())
                .locale(entity.getLocale())
                .emailStatus(entity.getEmailStatus())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
