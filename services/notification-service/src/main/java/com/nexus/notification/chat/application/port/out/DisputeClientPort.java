package com.nexus.notification.chat.application.port.out;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Outbound port for resolving authoritative dispute ownership and active assigned admins from commerce-service.
 */
public interface DisputeClientPort {

    DisputeSnapshot getDispute(String identifier);

    record AssignedAdminSnapshot(
            UUID adminId,
            String assignmentRole,
            Instant assignedAt,
            UUID assignedBy
    ) {
        private static final Set<String> VALID_ASSIGNMENT_ROLES = Set.of("ADMIN", "MODERATOR");

        public AssignedAdminSnapshot {
            if (adminId == null || assignmentRole == null || assignmentRole.isBlank()) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Thông tin phân công quản trị viên từ dịch vụ đơn hàng không hợp lệ");
            }
            assignmentRole = assignmentRole.trim().toUpperCase();
            if (!VALID_ASSIGNMENT_ROLES.contains(assignmentRole)) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "Vai trò phân công quản trị viên không hợp lệ");
            }
        }
    }

    record DisputeSnapshot(
            UUID disputeId,
            String disputeCode,
            UUID orderId,
            UUID buyerId,
            String buyerName,
            UUID sellerId,
            String sellerName,
            String itemTitle,
            String reasonTitle,
            String status,
            boolean hasVerifiedParticipantUuids,
            List<AssignedAdminSnapshot> activeAssignedAdmins,
            long assignmentVersion
    ) {
        public DisputeSnapshot(
                UUID disputeId,
                String disputeCode,
                UUID orderId,
                UUID buyerId,
                String buyerName,
                UUID sellerId,
                String sellerName,
                String itemTitle,
                String reasonTitle,
                String status,
                boolean hasVerifiedParticipantUuids
        ) {
            this(
                    disputeId,
                    disputeCode,
                    orderId,
                    buyerId,
                    buyerName,
                    sellerId,
                    sellerName,
                    itemTitle,
                    reasonTitle,
                    status,
                    hasVerifiedParticipantUuids,
                    List.of(),
                    0L
            );
        }

        public DisputeSnapshot {
            if (disputeId == null
                    || disputeCode == null
                    || disputeCode.isBlank()
                    || buyerId == null
                    || sellerId == null
                    || buyerId.equals(sellerId)
                    || !hasVerifiedParticipantUuids) {
                throw new BusinessException(ChatErrorCode.CHAT_DISPUTE_LEGACY_PARTICIPANT_UNRESOLVED);
            }
            if (assignmentVersion < 0) {
                throw new BusinessException(ChatErrorCode.CHAT_DOWNSTREAM_UNAVAILABLE,
                        "assignmentVersion không hợp lệ từ dịch vụ đơn hàng");
            }
            disputeCode = disputeCode.trim();
            activeAssignedAdmins = activeAssignedAdmins != null ? List.copyOf(activeAssignedAdmins) : List.of();
        }

        public Optional<AssignedAdminSnapshot> findAssignedAdmin(UUID adminId) {
            if (adminId == null || activeAssignedAdmins.isEmpty()) {
                return Optional.empty();
            }
            return activeAssignedAdmins.stream()
                    .filter(a -> adminId.equals(a.adminId()))
                    .findFirst();
        }

        public boolean isAssignedAdmin(UUID adminId) {
            return findAssignedAdmin(adminId).isPresent();
        }
    }
}
