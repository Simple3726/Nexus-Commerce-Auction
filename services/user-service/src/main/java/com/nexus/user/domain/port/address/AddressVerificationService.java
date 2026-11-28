package com.nexus.user.domain.port.address;

import com.nexus.user.domain.model.address.AddressVerificationCommand;
import com.nexus.user.domain.model.address.AddressVerificationMode;
import com.nexus.user.domain.model.address.VerificationResult;

public interface AddressVerificationService {

    AddressVerificationMode currentMode();

    boolean isRolloutReadyForEnforce();

    VerificationResult verify(AddressVerificationCommand command);

    default VerificationResult evaluateManualOrPlaceChallenge(AddressVerificationCommand command) {
        return verify(command);
    }

    VerificationResult enforceOrAudit(AddressVerificationCommand command);

    VerificationResult enforceOrAuditAdminReverification(AddressVerificationCommand command);

    void recordProfileAddressAttempt(java.util.UUID userId, String attemptedAddress, String existingAddress);

    void recordAdminUserAddressAttempt(
            java.util.UUID adminId,
            java.util.UUID targetUserId,
            String actionType,
            String attemptedAddress,
            String existingAddress
    );
}
