package com.nexus.commerce.interfaces.rest;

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
import com.nexus.commerce.application.service.BuyerRealEstateService;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/buyer/real-estate")
@RequiredArgsConstructor
@Tag(name = "Buyer Real Estate", description = "Buyer Real Estate Offers, VNPAY Sandbox Deposits & Transactions APIs")
public class BuyerRealEstateController {

    private final BuyerRealEstateService buyerRealEstateService;

    // =========================================================================
    // 07. PropertyOfferPage (5 APIs)
    // =========================================================================

    @GetMapping("/offers")
    @Operation(summary = "07.1 Get list of buyer property offers")
    public ApiResponse<List<PropertyOfferListItemResponse>> getOffers(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        List<PropertyOfferListItemResponse> data = buyerRealEstateService.getOffers(buyerId, status, page, limit);
        return ApiResponse.ok(data, traceId());
    }

    @GetMapping("/offers/{id}")
    @Operation(summary = "07.2 Get property offer detail and negotiation logs")
    public ApiResponse<PropertyOfferDetailResponse> getOfferDetail(
            @PathVariable("id") String offerId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        PropertyOfferDetailResponse data = buyerRealEstateService.getOfferDetail(offerId, buyerId);
        return ApiResponse.ok(data, traceId());
    }

    @PostMapping("/offers")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "07.3 Submit a new property purchase offer")
    public ApiResponse<CreatePropertyOfferResponse> createOffer(
            @Valid @RequestBody CreatePropertyOfferRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        CreatePropertyOfferResponse data = buyerRealEstateService.createOffer(request, buyerId);
        return ApiResponse.ok("Offer submitted successfully", data, traceId());
    }

    @PostMapping("/offers/{id}/counter")
    @Operation(summary = "07.4 Submit a counter-offer price")
    public ApiResponse<CounterOfferResponse> submitCounterOffer(
            @PathVariable("id") String offerId,
            @Valid @RequestBody CounterOfferRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        CounterOfferResponse data = buyerRealEstateService.submitCounterOffer(offerId, request, buyerId);
        return ApiResponse.ok("Counter-offer sent", data, traceId());
    }

    @PatchMapping("/offers/{id}/respond")
    @Operation(summary = "07.5 Accept or reject seller's counter-offer")
    public ApiResponse<RespondOfferResponse> respondToOffer(
            @PathVariable("id") String offerId,
            @Valid @RequestBody RespondOfferRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        RespondOfferResponse data = buyerRealEstateService.respondToOffer(offerId, request, buyerId);
        String msg = data.isCanProceedToDeposit()
                ? "Offer accepted. Ready for deposit."
                : "Offer rejected.";
        return ApiResponse.ok(msg, data, traceId());
    }

    // =========================================================================
    // 08. PropertyDepositPage (5 APIs - VNPAY Sandbox Payment Order)
    // =========================================================================

    @GetMapping("/deposits")
    @Operation(summary = "08.1 Get list of buyer property deposits")
    public ApiResponse<List<PropertyDepositListItemResponse>> getDeposits(
            @RequestParam(required = false) String status,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        List<PropertyDepositListItemResponse> data = buyerRealEstateService.getDeposits(buyerId, status);
        return ApiResponse.ok(data, traceId());
    }

    @GetMapping("/deposits/{id}")
    @Operation(summary = "08.2 Get property deposit detail and receipt")
    public ApiResponse<PropertyDepositDetailResponse> getDepositDetail(
            @PathVariable("id") String depositId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        PropertyDepositDetailResponse data = buyerRealEstateService.getDepositDetail(depositId, buyerId);
        return ApiResponse.ok(data, traceId());
    }

    @PostMapping("/deposits")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "08.3 Initialize a property deposit request")
    public ApiResponse<CreateDepositResponse> createDeposit(
            @Valid @RequestBody CreateDepositRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        CreateDepositResponse data = buyerRealEstateService.createDeposit(request, buyerId);
        return ApiResponse.ok("Deposit initialized", data, traceId());
    }

    @PostMapping({"/deposits/{id}/generate-qr", "/deposits/{id}/payment-order"})
    @Operation(summary = "08.4 Create VNPAY Sandbox payment order for deposit (Buyer enters Sandbox OTP on gateway)")
    public ApiResponse<DepositPaymentOrderResponse> createDepositPaymentOrder(
            @PathVariable("id") String depositId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth,
            HttpServletRequest httpRequest
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        String clientIp = resolveClientIp(httpRequest);
        DepositPaymentOrderResponse data = buyerRealEstateService.createDepositPaymentOrder(depositId, buyerId, clientIp);
        return ApiResponse.ok(data, traceId());
    }

    @PostMapping("/deposits/{id}/verify-payment")
    @Operation(summary = "08.5 Verify VNPAY Sandbox deposit payment and issue escrow receipt")
    public ApiResponse<VerifyDepositPaymentResponse> verifyDepositPayment(
            @PathVariable("id") String depositId,
            @RequestBody(required = false) VerifyDepositPaymentRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        VerifyDepositPaymentResponse data = buyerRealEstateService.verifyDepositPayment(depositId, request, buyerId);
        return ApiResponse.ok("Deposit payment verified", data, traceId());
    }

    // =========================================================================
    // 09. PropertyTransactionPage (5 APIs)
    // =========================================================================

    @GetMapping("/transactions")
    @Operation(summary = "09.1 Get list of real estate transactions")
    public ApiResponse<List<PropertyTransactionListItemResponse>> getTransactions(
            @RequestParam(required = false) String stage,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        List<PropertyTransactionListItemResponse> data = buyerRealEstateService.getTransactions(buyerId, stage, page, limit);
        return ApiResponse.ok(data, traceId());
    }

    @GetMapping("/transactions/{id}")
    @Operation(summary = "09.2 Get real estate transaction detail and progress stages")
    public ApiResponse<PropertyTransactionDetailResponse> getTransactionDetail(
            @PathVariable("id") String transactionId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        PropertyTransactionDetailResponse data = buyerRealEstateService.getTransactionDetail(transactionId, buyerId);
        return ApiResponse.ok(data, traceId());
    }

    @GetMapping("/transactions/{id}/documents")
    @Operation(summary = "09.3 Get legal documents associated with a transaction")
    public ApiResponse<List<TransactionDocumentResponse>> getTransactionDocuments(
            @PathVariable("id") String transactionId,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        List<TransactionDocumentResponse> data = buyerRealEstateService.getTransactionDocuments(transactionId, buyerId);
        return ApiResponse.ok(data, traceId());
    }

    @PostMapping("/transactions/{id}/documents")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "09.4 Upload buyer personal legal document")
    public ApiResponse<TransactionDocumentResponse> uploadTransactionDocument(
            @PathVariable("id") String transactionId,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "docType", required = false) String docType,
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        TransactionDocumentResponse data = buyerRealEstateService.uploadTransactionDocument(
                transactionId, title, docType, file, buyerId
        );
        return ApiResponse.ok("Document uploaded successfully", data, traceId());
    }

    @PostMapping("/transactions/{id}/documents/{docId}/sign")
    @Operation(summary = "09.5 Digitally sign (eSignature) a legal document or contract")
    public ApiResponse<SignDocumentResponse> signTransactionDocument(
            @PathVariable("id") String transactionId,
            @PathVariable("docId") String docId,
            @Valid @RequestBody SignDocumentRequest request,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            Authentication auth
    ) {
        UUID buyerId = resolveUserId(auth, headerUserId);
        SignDocumentResponse data = buyerRealEstateService.signTransactionDocument(
                transactionId, docId, request, buyerId
        );
        return ApiResponse.ok("Document digitally signed", data, traceId());
    }

    private UUID resolveUserId(Authentication auth, String headerUserId) {
        if (auth != null && auth.getPrincipal() instanceof Jwt) {
            return CurrentUser.id(auth);
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId);
            } catch (IllegalArgumentException ignored) {
            }
        }
        return UUID.fromString("11111111-1111-4111-8111-111111111111");
    }

    private String resolveClientIp(HttpServletRequest request) {
        if (request == null) {
            return "127.0.0.1";
        }
        String ip = request.getHeader("X-Forwarded-For");
        if (ip == null || ip.isBlank() || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getRemoteAddr();
        }
        if (ip != null && ip.contains(",")) {
            ip = ip.split(",")[0].trim();
        }
        return (ip != null && !ip.isBlank()) ? ip : "127.0.0.1";
    }

    private String traceId() {
        String trace = MDC.get(TraceIdFilter.MDC_KEY);
        return trace != null ? trace : UUID.randomUUID().toString();
    }
}

