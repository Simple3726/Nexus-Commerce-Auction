package com.nexus.notification.chat.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.chat.application.service.ComplaintAuthorizationGuard.VerifiedComplaintAccess;
import com.nexus.notification.chat.domain.exception.ChatErrorCode;
import com.nexus.notification.chat.domain.model.ChatChannelType;
import com.nexus.notification.chat.domain.model.ChatParticipantRole;
import com.nexus.notification.chat.domain.model.Conversation;
import com.nexus.notification.chat.domain.model.ConversationParticipant;
import com.nexus.notification.chat.domain.repository.ConversationParticipantRepository;
import com.nexus.notification.chat.domain.repository.ConversationRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Shared boundary guard verifying conversation existence, active participant membership,
 * and live User/Commerce authorization for COMPLAINT staff OUTSIDE any DB transaction.
 */
@Component
public class ChatMembershipVerifier {

    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final ComplaintAuthorizationGuard complaintAuthorizationGuard;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    @Autowired
    public ChatMembershipVerifier(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            TransactionTemplate transactionTemplate
    ) {
        this(conversationRepository, participantRepository, complaintAuthorizationGuard, transactionTemplate, Clock.systemUTC());
    }

    public ChatMembershipVerifier(
            ConversationRepository conversationRepository,
            ConversationParticipantRepository participantRepository,
            ComplaintAuthorizationGuard complaintAuthorizationGuard,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.conversationRepository = conversationRepository;
        this.participantRepository = participantRepository;
        this.complaintAuthorizationGuard = complaintAuthorizationGuard;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public VerifiedMembership verifyActiveMembershipAndLiveAccess(UUID conversationId, UUID callerId) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("verifyActiveMembershipAndLiveAccess must run outside DB transactions");
        }
        MembershipLookup lookup = transactionTemplate.execute(tx -> {
            Conversation conversation = conversationRepository.findById(conversationId)
                    .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_CONVERSATION_NOT_FOUND));
            ConversationParticipant participant = participantRepository.findByConversationIdAndUserId(conversationId, callerId)
                    .filter(ConversationParticipant::isActive)
                    .orElseThrow(() -> new BusinessException(ChatErrorCode.CHAT_FORBIDDEN));
            return new MembershipLookup(conversation, participant);
        });

        Conversation conversation = lookup.conversation();
        ConversationParticipant participant = lookup.participant();

        if (conversation.getChannelType() == ChatChannelType.COMPLAINT
                && participant.getParticipantRole().isStaffParticipant()) {
            try {
                VerifiedComplaintAccess access = complaintAuthorizationGuard.verifyComplaintStaffAccess(
                        conversation, callerId, participant);
                return new VerifiedMembership(conversation, participant, access.resolvedRole());
            } catch (BusinessException ex) {
                if (ex.getErrorCode() == ChatErrorCode.CHAT_COMPLAINT_ACCESS_DENIED) {
                    Instant now = clock.instant();
                    transactionTemplate.executeWithoutResult(tx ->
                            participantRepository.deactivateStaffParticipantsByConversationIdsAndUserId(
                                    List.of(conversationId), callerId, now));
                }
                throw ex;
            }
        }
        return new VerifiedMembership(conversation, participant, participant.getParticipantRole());
    }

    private record MembershipLookup(Conversation conversation, ConversationParticipant participant) {
    }

    public record VerifiedMembership(
            Conversation conversation,
            ConversationParticipant participant,
            ChatParticipantRole resolvedRole
    ) {
    }
}
