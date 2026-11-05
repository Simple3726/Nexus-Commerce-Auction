package com.nexus.commerce.application.dto.realestate;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class TransactionDocumentResponse {

    private String docId;
    private String title;
    private String docType;
    private String fileUrl;
    private String verificationStatus;
    private Boolean isSignedByBuyer;
    private Boolean isSignedBySeller;
    private String certificateId;
    private Instant signedAt;
    private Instant uploadedAt;
}

