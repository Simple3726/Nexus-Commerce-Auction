package com.nexus.commerce.infrastructure.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "re_transaction_document", schema = "commerce_svc")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReTransactionDocumentJpaEntity {

    @Id
    @Column(name = "doc_id", length = 50)
    private String docId;

    @Column(name = "transaction_id", nullable = false, length = 50)
    private String transactionId;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "doc_type", nullable = false, length = 50)
    private String docType;

    @Column(name = "file_url", columnDefinition = "TEXT")
    private String fileUrl;

    @Column(name = "verification_status", nullable = false, length = 30)
    private String verificationStatus;

    @Column(name = "is_signed_by_buyer", nullable = false)
    private Boolean isSignedByBuyer;

    @Column(name = "is_signed_by_seller", nullable = false)
    private Boolean isSignedBySeller;

    @Column(name = "signature_hash", length = 255)
    private String signatureHash;

    @Column(name = "certificate_id", length = 100)
    private String certificateId;

    @Column(name = "signed_at")
    private Instant signedAt;

    @Column(name = "uploaded_at", nullable = false, updatable = false)
    private Instant uploadedAt;

    @PrePersist
    protected void onCreate() {
        if (this.uploadedAt == null) this.uploadedAt = Instant.now();
        if (this.verificationStatus == null) this.verificationStatus = "PENDING_REVIEW";
        if (this.isSignedByBuyer == null) this.isSignedByBuyer = false;
        if (this.isSignedBySeller == null) this.isSignedBySeller = false;
    }
}

