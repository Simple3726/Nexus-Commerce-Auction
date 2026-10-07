package com.nexus.user.domain.model;

import java.time.Instant;
import java.util.UUID;

/**
 * Domain model – KHÔNG phụ thuộc vào JPA, Spring, hay bất kỳ framework nào.
 * Mapping sang DB do infrastructure layer đảm nhận.
 */
public class User {

    private UUID id;

    // TODO: add fields

    public UUID getId() { return id; }
}
