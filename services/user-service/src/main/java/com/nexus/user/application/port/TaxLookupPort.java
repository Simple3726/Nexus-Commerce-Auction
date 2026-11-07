package com.nexus.user.application.port;

import com.nexus.user.application.dto.TaxVerificationResult;

public interface TaxLookupPort {
    TaxVerificationResult verifyTaxCode(String taxCode);
}

