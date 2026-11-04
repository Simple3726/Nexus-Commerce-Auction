package com.nexus.commerce.application.service;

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
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

public interface BuyerRealEstateService {

    // 07. PropertyOfferPage (5 APIs)
    List<PropertyOfferListItemResponse> getOffers(UUID buyerId, String status, int page, int limit);

    PropertyOfferDetailResponse getOfferDetail(String offerId, UUID buyerId);

    CreatePropertyOfferResponse createOffer(CreatePropertyOfferRequest request, UUID buyerId);

    CounterOfferResponse submitCounterOffer(String offerId, CounterOfferRequest request, UUID buyerId);

    RespondOfferResponse respondToOffer(String offerId, RespondOfferRequest request, UUID buyerId);

    // 08. PropertyDepositPage (5 APIs - VNPAY Sandbox Payment Order)
    List<PropertyDepositListItemResponse> getDeposits(UUID buyerId, String status);

    PropertyDepositDetailResponse getDepositDetail(String depositId, UUID buyerId);

    CreateDepositResponse createDeposit(CreateDepositRequest request, UUID buyerId);

    DepositPaymentOrderResponse createDepositPaymentOrder(String depositId, UUID buyerId, String clientIp);

    VerifyDepositPaymentResponse verifyDepositPayment(String depositId, VerifyDepositPaymentRequest request, UUID buyerId);

    // 09. PropertyTransactionPage (5 APIs)
    List<PropertyTransactionListItemResponse> getTransactions(UUID buyerId, String stage, int page, int limit);

    PropertyTransactionDetailResponse getTransactionDetail(String transactionId, UUID buyerId);

    List<TransactionDocumentResponse> getTransactionDocuments(String transactionId, UUID buyerId);

    TransactionDocumentResponse uploadTransactionDocument(
            String transactionId, String title, String docType, MultipartFile file, UUID buyerId
    );

    SignDocumentResponse signTransactionDocument(
            String transactionId, String docId, SignDocumentRequest request, UUID buyerId
    );
}

