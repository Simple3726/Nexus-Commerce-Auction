package com.nexus.notification.infrastructure.mail;

import com.nexus.notification.domain.repository.NotificationTemplateRepository;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ThymeleafTemplateRendererTest {

    @Mock
    private NotificationTemplateRepository templateRepository;

    private SpringTemplateEngine engine;
    private ThymeleafTemplateRenderer renderer;

    @BeforeEach
    void setUp() {
        engine = new SpringTemplateEngine();
        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode(TemplateMode.HTML);
        resolver.setCharacterEncoding("UTF-8");
        engine.setTemplateResolver(resolver);

        renderer = new ThymeleafTemplateRenderer(engine, templateRepository, "http://48.198.116.85");
    }

    @Test
    void renderHtml_outbidTemplate_shouldRenderFullLayout() {
        Map<String, Object> vars = Map.of(
                "fullName", "Nguyen Van A",
                "auctionTitle", "Rolex Submariner Date",
                "newAmount", 15000000,
                "auctionId", "123e4567-e89b-12d3-a456-426614174000"
        );

        String html = renderer.renderHtml("outbid", vars, Locale.forLanguageTag("vi"));

        assertNotNull(html);
        assertTrue(html.contains("NEXUS"));
        assertTrue(html.contains("Nguyen Van A"));
        assertTrue(html.contains("Rolex Submariner Date"));
        assertTrue(html.contains("15.000.000"));
    }

    @Test
    void renderHtml_welcomeTemplate_shouldRenderWelcomeMessage() {
        Map<String, Object> vars = Map.of(
                "fullName", "Tran Thi B"
        );

        String html = renderer.renderHtml("welcome", vars, Locale.forLanguageTag("vi"));

        assertNotNull(html);
        assertTrue(html.contains("Tran Thi B"));
        assertTrue(html.contains("Explore Nexus Now"));
    }

    @Test
    void renderHtml_categoryMappingReviewed_approved_shouldRenderApprovedLayout() {
        Map<String, Object> vars = Map.of(
                "fullName", "Seller Store Owner",
                "status", "APPROVED",
                "isApproved", true,
                "storeCategoryName", "Đồng Hồ Cổ Điển",
                "globalCategoryName", "Đồng Hồ & Phụ Kiện",
                "storeCategoryId", "11111111-1111-1111-1111-111111111111",
                "globalCategoryId", "22222222-2222-2222-2222-222222222222"
        );

        String html = renderer.renderHtml("category-mapping-reviewed", vars, Locale.forLanguageTag("vi"));

        assertNotNull(html);
        assertTrue(html.contains("NEXUS"));
        assertTrue(html.contains("SELLER"));
        assertTrue(html.contains("Đã phê duyệt (Approved)"));
        assertTrue(html.contains("Đồng Hồ Cổ Điển"));
        assertTrue(html.contains("Đồng Hồ &amp; Phụ Kiện") || html.contains("Đồng Hồ & Phụ Kiện"));
    }

    @Test
    void renderHtml_categoryMappingReviewed_rejected_shouldRenderRejectedReason() {
        Map<String, Object> vars = Map.of(
                "fullName", "Seller Store Owner",
                "status", "REJECTED",
                "isApproved", false,
                "storeCategoryName", "Danh Mục Sai Lệch",
                "globalCategoryName", "Thời Trang Nam",
                "reviewReason", "Danh mục không phù hợp với phân loại sàn Nexus",
                "storeCategoryId", "11111111-1111-1111-1111-111111111111",
                "globalCategoryId", "22222222-2222-2222-2222-222222222222"
        );

        String html = renderer.renderHtml("category-mapping-reviewed", vars, Locale.forLanguageTag("vi"));

        assertNotNull(html);
        assertTrue(html.contains("Chưa được chấp thuận (Rejected)"));
        assertTrue(html.contains("Danh mục không phù hợp với phân loại sàn Nexus"));
        assertTrue(html.contains("Vào Chỉnh sửa &amp; Gửi lại") || html.contains("Vào Chỉnh sửa & Gửi lại"));
    }

    @Test
    void renderSubject_whenDefault_shouldReturnDefaultSubject() {
        when(templateRepository.findSubject("OUTBID", "EMAIL", "vi")).thenReturn(Optional.empty());

        String subject = renderer.renderSubject("outbid", Map.of(), Locale.forLanguageTag("vi"));
        assertTrue(subject.contains("You have been outbid"));
    }

    @Test
    void renderHtml_allTemplatesWithLinks_shouldUseConfiguredFrontendBaseUrl() {
        String welcomeHtml = renderer.renderHtml("welcome", Map.of("fullName", "Tester"), Locale.forLanguageTag("vi"));
        assertTrue(welcomeHtml.contains("href=\"http://48.198.116.85\""));
        assertFalse(welcomeHtml.contains("localhost:5173"));

        String outbidHtml = renderer.renderHtml("outbid", Map.of(
                "fullName", "Tester",
                "auctionTitle", "MacBook Pro",
                "newAmount", new java.math.BigDecimal("25000000"),
                "auctionId", "auc-1"
        ), Locale.forLanguageTag("vi"));
        assertTrue(outbidHtml.contains("http://48.198.116.85/auctions/auc-1"));
        assertFalse(outbidHtml.contains("localhost:5173"));

        String catApproved = renderer.renderHtml("category-mapping-reviewed", Map.of(
                "fullName", "Seller",
                "status", "APPROVED",
                "isApproved", true,
                "storeCategoryId", "11111111-1111-1111-1111-111111111111",
                "globalCategoryId", "22222222-2222-2222-2222-222222222222"
        ), Locale.forLanguageTag("vi"));
        assertTrue(catApproved.contains("http://48.198.116.85/seller/products/create"));
        assertFalse(catApproved.contains("localhost:5173"));

        String genericHtml = renderer.renderHtml("generic", Map.of(
                "subject", "[Nexus] Gian hàng được duyệt",
                "headline", "Chúc mừng!",
                "content", "<p>Đã duyệt</p>",
                "actionPath", "/seller/dashboard",
                "actionText", "Vào Kênh Bán"
        ), Locale.forLanguageTag("vi"));
        assertTrue(genericHtml.contains("http://48.198.116.85/seller/dashboard"));
        assertTrue(genericHtml.contains("Vào Kênh Bán"));
    }

    @Test
    void renderHtml_orderTemplates_shouldDisplayOrderNumberAndLinkToOrderUuid() {
        String orderUuid = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
        String orderNumber = "ORD-20260401-68796F";

        String paidHtml = renderer.renderHtml("order-paid", Map.of(
                "fullName", "Thai Tan Phu",
                "orderId", orderUuid,
                "orderNumber", orderNumber,
                "totalAmount", "14.200.000"
        ), Locale.forLanguageTag("vi"));
        assertTrue(paidHtml.contains("Thai Tan Phu"));
        assertTrue(paidHtml.contains("#" + orderNumber));
        assertTrue(paidHtml.contains("14.200.000"));
        assertTrue(paidHtml.contains("href=\"http://48.198.116.85/orders/" + orderUuid + "\""));
        assertFalse(paidHtml.contains("/orders/" + orderNumber));

        String cancelledHtml = renderer.renderHtml("order-cancelled", Map.of(
                "fullName", "",
                "orderId", orderUuid,
                "orderNumber", orderNumber,
                "reason", "Quá hạn thanh toán"
        ), Locale.forLanguageTag("vi"));
        assertTrue(cancelledHtml.contains("Quý khách"));
        assertTrue(cancelledHtml.contains("#" + orderNumber));
        assertTrue(cancelledHtml.contains("href=\"http://48.198.116.85/orders/" + orderUuid + "\""));

        String refundHtml = renderer.renderHtml("order-refund", Map.of(
                "orderId", "",
                "orderNumber", orderNumber,
                "refundAmount", "17.750.000",
                "reason", "Hoàn tiền tự động"
        ), Locale.forLanguageTag("vi"));
        assertTrue(refundHtml.contains("Quý khách"));
        assertTrue(refundHtml.contains("#" + orderNumber));
        assertTrue(refundHtml.contains("17.750.000"));
        assertTrue(refundHtml.contains("href=\"http://48.198.116.85/orders\""));
    }

    @Test
    void renderHtml_outbidAndSecurityTemplates_shouldUseVietnameseFallbackAndButtonLabel() {
        String outbidHtml = renderer.renderHtml("outbid", Map.of(
                "auctionTitle", "Rolex Submariner",
                "newAmount", new java.math.BigDecimal("17750000"),
                "auctionId", "auc-999"
        ), Locale.forLanguageTag("vi"));
        assertTrue(outbidHtml.contains("Quý khách"));
        assertTrue(outbidHtml.contains("17.750.000"));
        assertTrue(outbidHtml.contains("Đặt Giá Lại Ngay"));
        assertFalse(outbidHtml.contains("Bid Again Now"));
        assertFalse(outbidHtml.contains("Bidder"));

        String wonHtml = renderer.renderHtml("auction-won", Map.of(
                "auctionTitle", "Patek Philippe",
                "winningAmount", "107.580.000"
        ), Locale.forLanguageTag("vi"));
        assertTrue(wonHtml.contains("Quý khách"));
        assertTrue(wonHtml.contains("107.580.000 VND"));
        assertFalse(wonHtml.contains("Customer"));

        String resetHtml = renderer.renderHtml("password-reset", Map.of(
                "otpCode", "123456"
        ), Locale.forLanguageTag("vi"));
        assertTrue(resetHtml.contains("Quý khách"));
        assertFalse(resetHtml.contains("Customer"));

        String changedHtml = renderer.renderHtml("password-changed", Map.of(
                "fullName", "   "
        ), Locale.forLanguageTag("vi"));
        assertTrue(changedHtml.contains("Quý khách"));
        assertFalse(changedHtml.contains("Customer"));
    }
}
