package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.PaymentSessionResult;
import com.nexus.commerce.application.port.DocumentStorageService;
import com.nexus.commerce.application.dto.realestate.CounterOfferRequest;
import com.nexus.commerce.application.dto.realestate.CounterOfferResponse;
import com.nexus.commerce.application.dto.realestate.CreateDepositRequest;
import com.nexus.commerce.application.dto.realestate.CreateDepositResponse;
import com.nexus.commerce.application.dto.realestate.CreatePropertyOfferRequest;
import com.nexus.commerce.application.dto.realestate.CreatePropertyOfferResponse;
import com.nexus.commerce.application.dto.realestate.DepositPaymentOrderResponse;
import com.nexus.commerce.application.dto.realestate.PropertyDepositDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyDepositListItemResponse;
import com.nexus.commerce.application.dto.realestate.PropertyOfferDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyOfferListItemResponse;
import com.nexus.commerce.application.dto.realestate.PropertyTransactionDetailResponse;
import com.nexus.commerce.application.dto.realestate.PropertyTransactionListItemResponse;
import com.nexus.commerce.application.dto.realestate.RespondOfferRequest;
import com.nexus.commerce.application.dto.realestate.RespondOfferResponse;
import com.nexus.commerce.application.dto.realestate.SignDocumentRequest;
import com.nexus.commerce.application.dto.realestate.SignDocumentResponse;
import com.nexus.commerce.application.dto.realestate.TransactionDocumentResponse;
import com.nexus.commerce.application.dto.realestate.VerifyDepositPaymentRequest;
import com.nexus.commerce.application.dto.realestate.VerifyDepositPaymentResponse;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.domain.model.Payment;
import com.nexus.commerce.domain.model.PaymentProvider;
import com.nexus.commerce.domain.model.PaymentStatus;
import com.nexus.commerce.infrastructure.gateway.vnpay.VnPayGatewayAdapter;
import com.nexus.commerce.infrastructure.persistence.entity.ReOfferNegotiationLogJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyDepositJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyOfferJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyTransactionJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.ReTransactionDocumentJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.ReOfferNegotiationLogSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyDepositSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyOfferSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyTransactionSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.ReTransactionDocumentSpringDataRepository;
import com.nexus.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

@Slf4j
@Service
@RequiredArgsConstructor
public class BuyerRealEstateServiceImpl implements BuyerRealEstateService {

    private static final UUID DEFAULT_BUYER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID DEFAULT_SELLER_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
    private static final List<String> TRANSACTION_STAGES = List.of(
            "OFFER_ACCEPTED", "DEPOSIT_PAID", "LEGAL_REVIEW", "CONTRACT_SIGNING", "COMPLETED"
    );

    private final RePropertyOfferSpringDataRepository offerRepository;
    private final ReOfferNegotiationLogSpringDataRepository negotiationLogRepository;
    private final RePropertyDepositSpringDataRepository depositRepository;
    private final RePropertyTransactionSpringDataRepository transactionRepository;
    private final ReTransactionDocumentSpringDataRepository documentRepository;
    private final VnPayGatewayAdapter vnPayGatewayAdapter;
    private final DocumentStorageService documentStorageService;

    // =========================================================================
    // 07. PropertyOfferPage (5 APIs)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<PropertyOfferListItemResponse> getOffers(UUID buyerId, String status, int page, int limit) {
        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, Math.min(limit, 100));
        Pageable pageable = PageRequest.of(pageIndex, pageSize);

        Page<RePropertyOfferJpaEntity> resultPage;
        boolean hasStatusFilter = status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status);

        if (hasStatusFilter) {
            resultPage = offerRepository.findByStatusIgnoreCaseOrderByUpdatedAtDesc(status.trim(), pageable);
        } else {
            resultPage = offerRepository.findAll(pageable);
        }

        return resultPage.getContent().stream()
                .map(this::toOfferListItem)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PropertyOfferDetailResponse getOfferDetail(String offerId, UUID buyerId) {
        RePropertyOfferJpaEntity offer = offerRepository.findById(offerId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_OFFER_NOT_FOUND));

        List<ReOfferNegotiationLogJpaEntity> logs = negotiationLogRepository.findByOfferIdOrderByCreatedAtAsc(offerId);

        BigDecimal currentPrice = offer.getFinalAgreedPrice() != null
                ? offer.getFinalAgreedPrice()
                : (offer.getLastCounterPrice() != null ? offer.getLastCounterPrice() : offer.getCurrentOfferedPrice());

        return PropertyOfferDetailResponse.builder()
                .offerId(offer.getOfferId())
                .propertyId(offer.getPropertyId())
                .propertyTitle(offer.getPropertyTitle())
                .listedPrice(offer.getListedPrice())
                .currentPrice(currentPrice)
                .status(offer.getStatus())
                .paymentPlan(offer.getPaymentPlan())
                .contingencies(offer.getContingencies())
                .validUntil(offer.getValidUntil() != null ? offer.getValidUntil().toString() : null)
                .negotiationLogs(logs.stream()
                        .map(l -> PropertyOfferDetailResponse.NegotiationLogDto.builder()
                                .actorRole(l.getActorRole())
                                .proposedPrice(l.getProposedPrice())
                                .message(l.getMessage())
                                .createdAt(l.getCreatedAt())
                                .build())
                        .toList())
                .build();
    }

    @Override
    @Transactional
    public CreatePropertyOfferResponse createOffer(CreatePropertyOfferRequest request, UUID buyerId) {
        if (request.getOfferedPrice() == null || request.getOfferedPrice().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "offeredPrice must be greater than 0");
        }

        String offerId = "off-" + (300 + ThreadLocalRandom.current().nextInt(10, 900));
        while (offerRepository.existsById(offerId)) {
            offerId = "off-" + ThreadLocalRandom.current().nextInt(1000, 9999);
        }

        String propTitle = (request.getPropertyTitle() != null && !request.getPropertyTitle().isBlank())
                ? request.getPropertyTitle().trim()
                : resolveDefaultPropertyTitle(request.getPropertyId());

        BigDecimal listedPrice = (request.getListedPrice() != null && request.getListedPrice().compareTo(BigDecimal.ZERO) > 0)
                ? request.getListedPrice()
                : new BigDecimal("4500000000");

        LocalDate validUntil = null;
        if (request.getValidUntil() != null && !request.getValidUntil().isBlank()) {
            try {
                validUntil = LocalDate.parse(request.getValidUntil().trim());
            } catch (Exception ignored) {
                validUntil = LocalDate.now().plusDays(7);
            }
        }

        Instant now = Instant.now();
        RePropertyOfferJpaEntity entity = RePropertyOfferJpaEntity.builder()
                .offerId(offerId)
                .propertyId(request.getPropertyId().trim())
                .propertyTitle(propTitle)
                .listedPrice(listedPrice)
                .buyerId(buyerId != null ? buyerId : DEFAULT_BUYER_ID)
                .sellerId(DEFAULT_SELLER_ID)
                .sellerName("Công ty BĐS Nam Phát")
                .currentOfferedPrice(request.getOfferedPrice())
                .paymentPlan(request.getPaymentPlan() != null ? request.getPaymentPlan() : "INSTALLMENT")
                .contingencies(request.getContingencies())
                .validUntil(validUntil)
                .status("PENDING_SELLER")
                .createdAt(now)
                .updatedAt(now)
                .build();

        RePropertyOfferJpaEntity saved = offerRepository.save(entity);

        negotiationLogRepository.save(ReOfferNegotiationLogJpaEntity.builder()
                .offerId(saved.getOfferId())
                .actorRole("BUYER")
                .proposedPrice(request.getOfferedPrice())
                .message(request.getMessage() != null ? request.getMessage() : "Đề xuất giá mua mới")
                .createdAt(now)
                .build());

        return CreatePropertyOfferResponse.builder()
                .offerId(saved.getOfferId())
                .propertyId(saved.getPropertyId())
                .offeredPrice(saved.getCurrentOfferedPrice())
                .status(saved.getStatus())
                .build();
    }

    @Override
    @Transactional
    public CounterOfferResponse submitCounterOffer(String offerId, CounterOfferRequest request, UUID buyerId) {
        if (request.getCounterPrice() == null || request.getCounterPrice().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "counterPrice must be greater than 0");
        }

        RePropertyOfferJpaEntity offer = offerRepository.findById(offerId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_OFFER_NOT_FOUND));

        Instant now = Instant.now();
        offer.setCurrentOfferedPrice(request.getCounterPrice());
        offer.setStatus("PENDING_SELLER");
        offer.setUpdatedAt(now);
        RePropertyOfferJpaEntity saved = offerRepository.save(offer);

        negotiationLogRepository.save(ReOfferNegotiationLogJpaEntity.builder()
                .offerId(offerId)
                .actorRole("BUYER")
                .proposedPrice(request.getCounterPrice())
                .message(request.getMessage() != null ? request.getMessage() : "Thương lượng lại mức giá")
                .createdAt(now)
                .build());

        return CounterOfferResponse.builder()
                .offerId(saved.getOfferId())
                .currentOfferedPrice(saved.getCurrentOfferedPrice())
                .status(saved.getStatus())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    @Override
    @Transactional
    public RespondOfferResponse respondToOffer(String offerId, RespondOfferRequest request, UUID buyerId) {
        RePropertyOfferJpaEntity offer = offerRepository.findById(offerId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_OFFER_NOT_FOUND));

        String action = request.getAction() != null ? request.getAction().trim().toUpperCase(Locale.ROOT) : "";
        if (!"ACCEPT".equals(action) && !"REJECT".equals(action)) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "action must be ACCEPT or REJECT");
        }

        Instant now = Instant.now();
        boolean accepted = "ACCEPT".equals(action);
        BigDecimal agreedPrice = accepted
                ? (offer.getLastCounterPrice() != null ? offer.getLastCounterPrice() : offer.getCurrentOfferedPrice())
                : null;

        offer.setStatus(accepted ? "ACCEPTED" : "REJECTED");
        offer.setFinalAgreedPrice(agreedPrice);
        offer.setUpdatedAt(now);
        offerRepository.save(offer);

        if (request.getNote() != null && !request.getNote().isBlank()) {
            negotiationLogRepository.save(ReOfferNegotiationLogJpaEntity.builder()
                    .offerId(offerId)
                    .actorRole("BUYER")
                    .proposedPrice(agreedPrice != null ? agreedPrice : offer.getCurrentOfferedPrice())
                    .message(request.getNote())
                    .createdAt(now)
                    .build());
        }

        return RespondOfferResponse.builder()
                .offerId(offer.getOfferId())
                .finalAgreedPrice(agreedPrice)
                .status(offer.getStatus())
                .canProceedToDeposit(accepted)
                .build();
    }

    // =========================================================================
    // 08. PropertyDepositPage (5 APIs - VNPAY Sandbox Payment Order)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<PropertyDepositListItemResponse> getDeposits(UUID buyerId, String status) {
        List<RePropertyDepositJpaEntity> entities;
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            entities = depositRepository.findByStatusIgnoreCaseOrderByCreatedAtDesc(status.trim());
        } else {
            entities = depositRepository.findAllByOrderByCreatedAtDesc();
        }

        return entities.stream()
                .map(d -> PropertyDepositListItemResponse.builder()
                        .depositId(d.getDepositId())
                        .offerId(d.getOfferId())
                        .propertyTitle(d.getPropertyTitle())
                        .agreedPrice(d.getAgreedPrice())
                        .depositAmount(d.getDepositAmount())
                        .paymentMethod(d.getPaymentMethod())
                        .status(d.getStatus())
                        .paidAt(d.getPaidAt())
                        .build())
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PropertyDepositDetailResponse getDepositDetail(String depositId, UUID buyerId) {
        RePropertyDepositJpaEntity deposit = depositRepository.findById(depositId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_DEPOSIT_NOT_FOUND));

        return PropertyDepositDetailResponse.builder()
                .depositId(deposit.getDepositId())
                .offerId(deposit.getOfferId())
                .property(PropertyDepositDetailResponse.PropertyInfoDto.builder()
                        .id(deposit.getPropertyId())
                        .title(deposit.getPropertyTitle())
                        .build())
                .agreedPrice(deposit.getAgreedPrice())
                .depositAmount(deposit.getDepositAmount())
                .paymentMethod(deposit.getPaymentMethod())
                .orderId(deposit.getOrderId())
                .paymentId(deposit.getPaymentId())
                .paymentUrl(deposit.getPaymentUrl())
                .status(deposit.getStatus())
                .receiptQrUrl(deposit.getReceiptQrUrl())
                .transactionRef(deposit.getTransactionRef())
                .transactionId(deposit.getTransactionId())
                .paidAt(deposit.getPaidAt())
                .build();
    }

    @Override
    @Transactional
    public CreateDepositResponse createDeposit(CreateDepositRequest request, UUID buyerId) {
        if (request.getDepositAmount() == null || request.getDepositAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "depositAmount must be greater than 0");
        }
        if (Boolean.FALSE.equals(request.getAgreedTerms())) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Buyer must agree to deposit terms");
        }

        String depositId = "dep-" + (400 + ThreadLocalRandom.current().nextInt(10, 599));
        while (depositRepository.existsById(depositId)) {
            depositId = "dep-" + ThreadLocalRandom.current().nextInt(1000, 9999);
        }

        String propertyTitle = request.getPropertyTitle();
        BigDecimal agreedPrice = request.getAgreedPrice();

        if (request.getOfferId() != null && !request.getOfferId().isBlank()) {
            RePropertyOfferJpaEntity offer = offerRepository.findById(request.getOfferId()).orElse(null);
            if (offer != null) {
                if (propertyTitle == null || propertyTitle.isBlank()) {
                    propertyTitle = offer.getPropertyTitle();
                }
                if (agreedPrice == null) {
                    agreedPrice = offer.getFinalAgreedPrice() != null
                            ? offer.getFinalAgreedPrice()
                            : (offer.getLastCounterPrice() != null ? offer.getLastCounterPrice() : offer.getCurrentOfferedPrice());
                }
            }
        }

        if (propertyTitle == null || propertyTitle.isBlank()) {
            propertyTitle = resolveDefaultPropertyTitle(request.getPropertyId());
        }
        if (agreedPrice == null || agreedPrice.compareTo(BigDecimal.ZERO) <= 0) {
            agreedPrice = new BigDecimal("4420000000");
        }

        String paymentMethod = (request.getPaymentMethod() != null && !request.getPaymentMethod().isBlank())
                ? request.getPaymentMethod().trim()
                : "QR_PAY";

        Instant now = Instant.now();
        RePropertyDepositJpaEntity entity = RePropertyDepositJpaEntity.builder()
                .depositId(depositId)
                .offerId(request.getOfferId())
                .propertyId(request.getPropertyId().trim())
                .propertyTitle(propertyTitle)
                .buyerId(buyerId != null ? buyerId : DEFAULT_BUYER_ID)
                .agreedPrice(agreedPrice)
                .depositAmount(request.getDepositAmount())
                .paymentMethod(paymentMethod)
                .agreedTerms(true)
                .status("AWAITING_PAYMENT")
                .createdAt(now)
                .updatedAt(now)
                .build();

        RePropertyDepositJpaEntity saved = depositRepository.save(entity);

        return CreateDepositResponse.builder()
                .depositId(saved.getDepositId())
                .depositAmount(saved.getDepositAmount())
                .status(saved.getStatus())
                .paymentMethod(saved.getPaymentMethod())
                .build();
    }

    @Override
    @Transactional
    public DepositPaymentOrderResponse createDepositPaymentOrder(String depositId, UUID buyerId, String clientIp) {
        RePropertyDepositJpaEntity deposit = depositRepository.findById(depositId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_DEPOSIT_NOT_FOUND));

        UUID orderId = deposit.getOrderId() != null ? deposit.getOrderId() : UUID.randomUUID();
        UUID paymentId = UUID.randomUUID();
        String cleanCode = depositId.replace("-", "").toUpperCase(Locale.ROOT);
        String transferCode = "NEXUS " + cleanCode;
        String providerRef = "NEXUS_" + cleanCode + "_1";

        Payment payment = Payment.builder()
                .paymentId(paymentId)
                .orderId(orderId)
                .provider(PaymentProvider.VNPAY.name())
                .method("NCB")
                .attemptNo(1)
                .status(PaymentStatus.PENDING)
                .amount(deposit.getDepositAmount())
                .currency("VND")
                .providerRef(providerRef)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        PaymentSessionResult sessionResult = vnPayGatewayAdapter.createPaymentSession(
                payment,
                cleanCode,
                clientIp != null ? clientIp : "127.0.0.1"
        );

        deposit.setOrderId(orderId);
        deposit.setPaymentId(paymentId);
        deposit.setTransferCode(transferCode);
        deposit.setPaymentUrl(sessionResult.getPaymentUrl());
        deposit.setExpiresAt(sessionResult.getExpiresAt());
        deposit.setUpdatedAt(Instant.now());
        depositRepository.save(deposit);

        return DepositPaymentOrderResponse.builder()
                .depositId(deposit.getDepositId())
                .orderId(orderId)
                .paymentId(paymentId)
                .provider(PaymentProvider.VNPAY.name())
                .paymentUrl(sessionResult.getPaymentUrl())
                .qrDataUrl(sessionResult.getPaymentUrl())
                .bankInfo(DepositPaymentOrderResponse.BankInfoDto.builder()
                        .bankName("Vietcombank / NCB (VNPAY Sandbox)")
                        .accountNo("0011223344")
                        .accountName("NEXUS ESCROW JSC")
                        .build())
                .amount(deposit.getDepositAmount())
                .transferCode(transferCode)
                .expiresAt(sessionResult.getExpiresAt())
                .build();
    }

    @Override
    @Transactional
    public VerifyDepositPaymentResponse verifyDepositPayment(
            String depositId, VerifyDepositPaymentRequest request, UUID buyerId
    ) {
        RePropertyDepositJpaEntity deposit = depositRepository.findById(depositId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_DEPOSIT_NOT_FOUND));

        if (request != null && request.getVnpResponseCode() != null
                && !request.getVnpResponseCode().isBlank()
                && !"00".equals(request.getVnpResponseCode().trim())) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "VNPAY Sandbox payment failed with code: " + request.getVnpResponseCode()
            );
        }

        Instant paidAt = Instant.now();
        String txRef = (request != null && request.getVnpTransactionNo() != null && !request.getVnpTransactionNo().isBlank())
                ? "TXN-" + request.getVnpTransactionNo().trim()
                : (deposit.getTransactionRef() != null ? deposit.getTransactionRef() : "TXN-849201");

        String receiptUrl = "https://cdn.nexus.vn/qr/receipt-" + deposit.getDepositId() + ".png";

        // Ensure associated Real Estate Transaction exists
        RePropertyTransactionJpaEntity transaction = transactionRepository.findByDepositId(depositId)
                .orElseGet(() -> createTransactionFromDeposit(deposit, paidAt));

        deposit.setStatus("ESCROW_HELD");
        deposit.setTransactionRef(txRef);
        deposit.setReceiptQrUrl(receiptUrl);
        deposit.setTransactionId(transaction.getTransactionId());
        deposit.setPaidAt(paidAt);
        deposit.setUpdatedAt(paidAt);
        depositRepository.save(deposit);

        return VerifyDepositPaymentResponse.builder()
                .depositId(deposit.getDepositId())
                .status(deposit.getStatus())
                .transactionRef(deposit.getTransactionRef())
                .receiptQrUrl(deposit.getReceiptQrUrl())
                .transactionId(deposit.getTransactionId())
                .paidAt(deposit.getPaidAt())
                .build();
    }

    // =========================================================================
    // 09. PropertyTransactionPage (5 APIs)
    // =========================================================================

    @Override
    @Transactional(readOnly = true)
    public List<PropertyTransactionListItemResponse> getTransactions(UUID buyerId, String stage, int page, int limit) {
        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, Math.min(limit, 100));
        Pageable pageable = PageRequest.of(pageIndex, pageSize);

        Page<RePropertyTransactionJpaEntity> resultPage;
        if (stage != null && !stage.isBlank() && !"ALL".equalsIgnoreCase(stage)) {
            resultPage = transactionRepository.findByCurrentStageIgnoreCaseOrderByUpdatedAtDesc(stage.trim(), pageable);
        } else {
            resultPage = transactionRepository.findAll(pageable);
        }

        return resultPage.getContent().stream()
                .map(tx -> PropertyTransactionListItemResponse.builder()
                        .transactionId(tx.getTransactionId())
                        .propertyTitle(tx.getPropertyTitle())
                        .totalValue(tx.getTotalValue())
                        .depositPaid(tx.getDepositPaid())
                        .currentStage(tx.getCurrentStage())
                        .sellerName(tx.getSellerName())
                        .updatedAt(tx.getUpdatedAt())
                        .build())
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PropertyTransactionDetailResponse getTransactionDetail(String transactionId, UUID buyerId) {
        RePropertyTransactionJpaEntity tx = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_TRANSACTION_NOT_FOUND));

        return PropertyTransactionDetailResponse.builder()
                .transactionId(tx.getTransactionId())
                .currentStage(tx.getCurrentStage())
                .stages(TRANSACTION_STAGES)
                .totalValue(tx.getTotalValue())
                .depositPaid(tx.getDepositPaid())
                .property(PropertyTransactionDetailResponse.PropertyDetailDto.builder()
                        .id(tx.getPropertyId())
                        .title(tx.getPropertyTitle())
                        .legalStatus(tx.getLegalStatus())
                        .build())
                .buyer(PropertyTransactionDetailResponse.PartyDetailDto.builder()
                        .id(tx.getBuyerId() != null ? tx.getBuyerId().toString() : "usr-01")
                        .fullName(tx.getBuyerName())
                        .verified(true)
                        .build())
                .seller(PropertyTransactionDetailResponse.PartyDetailDto.builder()
                        .id(tx.getSellerId() != null ? tx.getSellerId().toString() : "usr-99")
                        .fullName(tx.getSellerName())
                        .verified(true)
                        .build())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<TransactionDocumentResponse> getTransactionDocuments(String transactionId, UUID buyerId) {
        if (!transactionRepository.existsById(transactionId)) {
            throw new BusinessException(CommerceErrorCode.RE_TRANSACTION_NOT_FOUND);
        }

        return documentRepository.findByTransactionIdOrderByUploadedAtAsc(transactionId).stream()
                .map(this::toDocumentResponse)
                .toList();
    }

    @Override
    @Transactional
    public TransactionDocumentResponse uploadTransactionDocument(
            String transactionId, String title, String docType, MultipartFile file, UUID buyerId
    ) {
        if (!transactionRepository.existsById(transactionId)) {
            throw new BusinessException(CommerceErrorCode.RE_TRANSACTION_NOT_FOUND);
        }

        String resolvedTitle = (title != null && !title.isBlank())
                ? title.trim()
                : (file != null && file.getOriginalFilename() != null ? file.getOriginalFilename() : "Hồ sơ pháp lý Buyer");
        String resolvedDocType = (docType != null && !docType.isBlank())
                ? docType.trim().toUpperCase(Locale.ROOT)
                : "IDENTITY_DOC";

        String docId = "doc-" + (703 + ThreadLocalRandom.current().nextInt(0, 290));
        while (documentRepository.existsById(docId)) {
            docId = "doc-" + ThreadLocalRandom.current().nextInt(1000, 9999);
        }

        if (file == null || file.isEmpty()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Document file is required");
        }

        String fileNameSlug = docId + ".pdf";
        if (file.getOriginalFilename() != null && !file.getOriginalFilename().isBlank()) {
            fileNameSlug = docId + "-" + file.getOriginalFilename().replaceAll("[^a-zA-Z0-9._-]", "_");
        }

        String objectKey = "re-docs/" + transactionId + "/" + fileNameSlug;
        String storedFileUrl;
        try (InputStream in = file.getInputStream()) {
            storedFileUrl = documentStorageService.put(objectKey, in, file.getSize(), file.getContentType());
        } catch (IOException ex) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Failed to read uploaded document file");
        }

        Instant now = Instant.now();
        ReTransactionDocumentJpaEntity entity = ReTransactionDocumentJpaEntity.builder()
                .docId(docId)
                .transactionId(transactionId)
                .title(resolvedTitle)
                .docType(resolvedDocType)
                .fileUrl(storedFileUrl)
                .verificationStatus("PENDING_REVIEW")
                .isSignedByBuyer(false)
                .isSignedBySeller(false)
                .uploadedAt(now)
                .build();

        ReTransactionDocumentJpaEntity saved = documentRepository.save(entity);
        return toDocumentResponse(saved);
    }

    @Override
    @Transactional
    public SignDocumentResponse signTransactionDocument(
            String transactionId, String docId, SignDocumentRequest request, UUID buyerId
    ) {
        RePropertyTransactionJpaEntity tx = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_TRANSACTION_NOT_FOUND));

        ReTransactionDocumentJpaEntity doc = documentRepository.findById(docId)
                .orElseThrow(() -> new BusinessException(CommerceErrorCode.RE_DOCUMENT_NOT_FOUND));

        if (!transactionId.equals(doc.getTransactionId())) {
            throw new BusinessException(CommerceErrorCode.RE_DOCUMENT_NOT_FOUND);
        }

        if (request.getOtpCode() == null || request.getOtpCode().trim().length() < 4) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Valid OTP code is required for eSignature");
        }
        if (Boolean.FALSE.equals(request.getAgreedTerms())) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "You must agree to the terms before signing");
        }

        Instant signedAt = Instant.now();
        String certId = "ESIGN-VN-2026-" + ThreadLocalRandom.current().nextInt(1000, 9999);

        doc.setIsSignedByBuyer(true);
        doc.setSignatureHash(request.getSignatureHash() != null
                ? request.getSignatureHash()
                : "sha256-9f86d081884c7d659a2feaa0c55ad015");
        doc.setCertificateId(certId);
        doc.setSignedAt(signedAt);
        documentRepository.save(doc);

        // If SALES_CONTRACT is signed by both parties, advance transaction stage to COMPLETED
        if ("SALES_CONTRACT".equalsIgnoreCase(doc.getDocType()) && Boolean.TRUE.equals(doc.getIsSignedBySeller())) {
            tx.setCurrentStage("COMPLETED");
            tx.setUpdatedAt(signedAt);
            transactionRepository.save(tx);
        }

        return SignDocumentResponse.builder()
                .docId(doc.getDocId())
                .isSignedByBuyer(true)
                .signedAt(signedAt)
                .certificateId(certId)
                .build();
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private PropertyOfferListItemResponse toOfferListItem(RePropertyOfferJpaEntity o) {
        return PropertyOfferListItemResponse.builder()
                .offerId(o.getOfferId())
                .property(PropertyOfferListItemResponse.PropertySummaryDto.builder()
                        .id(o.getPropertyId())
                        .title(o.getPropertyTitle())
                        .listedPrice(o.getListedPrice())
                        .build())
                .currentOfferedPrice(o.getCurrentOfferedPrice())
                .lastCounterPrice(o.getLastCounterPrice())
                .status(o.getStatus())
                .updatedAt(o.getUpdatedAt())
                .build();
    }

    private TransactionDocumentResponse toDocumentResponse(ReTransactionDocumentJpaEntity d) {
        return TransactionDocumentResponse.builder()
                .docId(d.getDocId())
                .title(d.getTitle())
                .docType(d.getDocType())
                .fileUrl(d.getFileUrl())
                .verificationStatus(d.getVerificationStatus())
                .isSignedByBuyer(d.getIsSignedByBuyer())
                .isSignedBySeller(d.getIsSignedBySeller())
                .certificateId(d.getCertificateId())
                .signedAt(d.getSignedAt())
                .uploadedAt(d.getUploadedAt())
                .build();
    }

    private RePropertyTransactionJpaEntity createTransactionFromDeposit(
            RePropertyDepositJpaEntity deposit, Instant now
    ) {
        String txId = deposit.getTransactionId() != null && !deposit.getTransactionId().isBlank()
                ? deposit.getTransactionId()
                : "trx-" + (901 + ThreadLocalRandom.current().nextInt(1, 98));
        while (transactionRepository.existsById(txId)) {
            txId = "trx-" + ThreadLocalRandom.current().nextInt(1000, 9999);
        }

        RePropertyTransactionJpaEntity tx = RePropertyTransactionJpaEntity.builder()
                .transactionId(txId)
                .depositId(deposit.getDepositId())
                .offerId(deposit.getOfferId())
                .propertyId(deposit.getPropertyId())
                .propertyTitle(deposit.getPropertyTitle())
                .legalStatus("Sổ hồng riêng")
                .totalValue(deposit.getAgreedPrice())
                .depositPaid(deposit.getDepositAmount())
                .currentStage("CONTRACT_SIGNING")
                .buyerId(deposit.getBuyerId())
                .buyerName("Nguyễn Văn A")
                .sellerId(DEFAULT_SELLER_ID)
                .sellerName("Công ty BĐS Nam Phát")
                .createdAt(now)
                .updatedAt(now)
                .build();

        RePropertyTransactionJpaEntity savedTx = transactionRepository.save(tx);

        // Seed standard legal contracts for new transaction
        String doc1Id = "doc-" + ThreadLocalRandom.current().nextInt(710, 799);
        String doc2Id = "doc-" + ThreadLocalRandom.current().nextInt(800, 899);

        documentRepository.save(ReTransactionDocumentJpaEntity.builder()
                .docId(doc1Id)
                .transactionId(savedTx.getTransactionId())
                .title("Hợp đồng đặt cọc BĐS")
                .docType("DEPOSIT_AGREEMENT")
                .fileUrl("https://cdn.nexus.vn/docs/hd-coc-" + savedTx.getTransactionId() + ".pdf")
                .verificationStatus("VERIFIED")
                .isSignedByBuyer(true)
                .isSignedBySeller(true)
                .certificateId("ESIGN-VN-2026-9980")
                .signedAt(now)
                .uploadedAt(now)
                .build());

        documentRepository.save(ReTransactionDocumentJpaEntity.builder()
                .docId(doc2Id)
                .transactionId(savedTx.getTransactionId())
                .title("Hợp đồng mua bán chuyển nhượng")
                .docType("SALES_CONTRACT")
                .fileUrl("https://cdn.nexus.vn/docs/hd-mua-ban-" + savedTx.getTransactionId() + ".pdf")
                .verificationStatus("VERIFIED")
                .isSignedByBuyer(false)
                .isSignedBySeller(true)
                .uploadedAt(now)
                .build());

        return savedTx;
    }

    private String resolveDefaultPropertyTitle(String propertyId) {
        if ("prop-101".equalsIgnoreCase(propertyId)) {
            return "Căn hộ 2PN Vinhomes";
        }
        return "Bất động sản #" + propertyId;
    }
}

