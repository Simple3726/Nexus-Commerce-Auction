package com.nexus.auction.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AuctionCertificateTest {

    @Test
    @DisplayName("Tạo AuctionCertificate thành công và trim các chuỗi")
    void createCertificate_trimsStrings() {
        AuctionCertificate cert = new AuctionCertificate(
                "  NX-CERT-001  ",
                "  Thạc sĩ Kiểm Định  ",
                LocalDate.of(2026, 11, 10),
                "  AUTHENTIC  ",
                "  Đồng hồ chính hãng 100%  ",
                List.of(
                        new AuctionCertificate.FindingItem("  Mặt kính  ", "  Sapphire nguyên bản  "),
                        new AuctionCertificate.FindingItem("  Bộ máy  ", "  Calibre 3135  ")
                )
        );

        assertThat(cert.certificateCode()).isEqualTo("NX-CERT-001");
        assertThat(cert.inspector()).isEqualTo("Thạc sĩ Kiểm Định");
        assertThat(cert.inspectionDate()).isEqualTo(LocalDate.of(2026, 11, 10));
        assertThat(cert.statusBadge()).isEqualTo("AUTHENTIC");
        assertThat(cert.summary()).isEqualTo("Đồng hồ chính hãng 100%");
        assertThat(cert.findings()).hasSize(2);
        assertThat(cert.findings().get(0).label()).isEqualTo("Mặt kính");
        assertThat(cert.findings().get(0).value()).isEqualTo("Sapphire nguyên bản");
        assertThat(cert.isEmpty()).isFalse();
    }

    @Test
    @DisplayName("AuctionCertificate isEmpty trả về true khi mọi trường null hoặc blank")
    void isEmpty_allNullOrBlank_returnsTrue() {
        AuctionCertificate empty1 = new AuctionCertificate(null, null, null, null, null, null);
        AuctionCertificate empty2 = new AuctionCertificate("   ", "", null, " ", "\t", List.of());

        assertThat(empty1.isEmpty()).isTrue();
        assertThat(empty2.isEmpty()).isTrue();
    }

    @Test
    @DisplayName("Partial update merge: giữ nguyên ngày kiểm định và findings khi update không cung cấp")
    void merge_preservesOmittedFields() {
        AuctionCertificate original = new AuctionCertificate(
                "NX-001",
                "Giám định viên A",
                LocalDate.of(2026, 10, 15),
                "PASSED",
                "Bản giám định ban đầu",
                List.of(new AuctionCertificate.FindingItem("Mặt số", "Hoàn hảo"))
        );

        AuctionCertificate update = new AuctionCertificate(
                "NX-001-MODIFIED",
                null,
                null,
                "SUPERIOR",
                "Cập nhật kết luận mới",
                null
        );

        AuctionCertificate merged = original.merge(update);

        assertThat(merged.certificateCode()).isEqualTo("NX-001-MODIFIED");
        assertThat(merged.inspector()).isEqualTo("Giám định viên A"); // Giữ nguyên
        assertThat(merged.inspectionDate()).isEqualTo(LocalDate.of(2026, 10, 15)); // Giữ nguyên
        assertThat(merged.statusBadge()).isEqualTo("SUPERIOR"); // Ghi đè
        assertThat(merged.summary()).isEqualTo("Cập nhật kết luận mới"); // Ghi đè
        assertThat(merged.findings()).hasSize(1); // Giữ nguyên findings
        assertThat(merged.findings().get(0).label()).isEqualTo("Mặt số");
    }

    @Test
    @DisplayName("Vòng đời Auction: certificate được bảo toàn trọn vẹn qua các bước đặt giá, gia hạn, quyết toán")
    void auctionLifecycle_preservesCertificate() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.parse("2026-11-13T10:00:00Z");
        Instant startTime = now.minusSeconds(600);
        Instant endTime = now.plusSeconds(3600);

        AuctionCertificate cert = new AuctionCertificate(
                "NX-CERT-LIFECYCLE",
                "Chuyên gia Rolex",
                LocalDate.of(2026, 11, 1),
                "VERIFIED",
                "Đã kiểm định máy cơ",
                List.of(new AuctionCertificate.FindingItem("Sai số", "+1s/ngày"))
        );

        Auction auction = new Auction(
                auctionId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                sellerId,
                "Rolex Submariner",
                "http://img.jpg",
                new BigDecimal("10000000"),
                new BigDecimal("500000"),
                VisibilityType.PUBLIC,
                new BigDecimal("10000000"),
                null,
                0,
                startTime,
                endTime,
                endTime,
                0,
                2,
                AuctionStatus.ACTIVE,
                null, null, null, null,
                null, null, null, null, null,
                "RES-123",
                0,
                now,
                now,
                List.of(),
                cert
        );

        assertThat(auction.getCertificate()).isNotNull();
        assertThat(auction.getCertificate().certificateCode()).isEqualTo("NX-CERT-LIFECYCLE");

        // 1. Đặt giá kèm anti-sniping trong window 30 giây cuối
        UUID bidder1 = UUID.randomUUID();
        var bidPlaced = auction.placeBid(bidder1, new BigDecimal("11000000"), endTime.minusSeconds(20), true);
        assertThat(bidPlaced.antiSnipingExtended()).isTrue();
        assertThat(auction.getCertificate()).isNotNull();
        assertThat(auction.getCertificate().certificateCode()).isEqualTo("NX-CERT-LIFECYCLE");

        // 2. Settle
        auction.settle(auction.getEndTime().plusSeconds(10));
        assertThat(auction.getStatus()).isEqualTo(AuctionStatus.SETTLED);
        assertThat(auction.getCertificate()).isNotNull();

        // 3. Mark completed
        auction.markCompleted(auction.getEndTime().plusSeconds(20));
        assertThat(auction.getStatus()).isEqualTo(AuctionStatus.COMPLETED);
        assertThat(auction.getCertificate()).isNotNull();
        assertThat(auction.getCertificate().findings()).hasSize(1);
    }
}
