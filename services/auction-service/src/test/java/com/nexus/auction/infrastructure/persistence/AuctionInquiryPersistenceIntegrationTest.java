package com.nexus.auction.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.auction.application.port.out.AuctionInquiryRepository;
import com.nexus.auction.domain.model.Auction;
import com.nexus.auction.domain.model.AuctionInquiry;
import com.nexus.auction.domain.model.AuctionStatus;
import com.nexus.auction.domain.model.InquiryStatus;
import com.nexus.auction.domain.model.VisibilityType;
import com.nexus.auction.infrastructure.persistence.adapter.AuctionRepositoryAdapter;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

@SpringBootTest(properties = {
        "spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisReactiveAutoConfiguration",
        "management.health.redis.enabled=false"
})
@AutoConfigureMockMvc
@Transactional
class AuctionInquiryPersistenceIntegrationTest {

    private static PostgreSQLContainer<?> postgres;

    @BeforeAll
    static void startContainer() throws Exception {
        if (System.getProperty("api.version") == null && System.getenv("DOCKER_API_VERSION") == null) {
            System.setProperty("api.version", "1.44");
        }
        postgres = new PostgreSQLContainer<>("postgres:16-alpine");
        postgres.start();

        try (Connection conn = DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
             Statement stmt = conn.createStatement()) {
            stmt.execute("CREATE SCHEMA IF NOT EXISTS auction_svc;");
        }
    }

    @AfterAll
    static void stopContainer() {
        if (postgres != null) {
            postgres.stop();
        }
    }

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> postgres.getJdbcUrl() + "&currentSchema=auction_svc");
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.url", () -> postgres.getJdbcUrl() + "&currentSchema=auction_svc");
        registry.add("spring.flyway.user", postgres::getUsername);
        registry.add("spring.flyway.password", postgres::getPassword);
        registry.add("spring.flyway.schemas", () -> "auction_svc");
        registry.add("spring.flyway.default-schema", () -> "auction_svc");
        registry.add("spring.flyway.enabled", () -> "true");
    }

    @MockBean
    private JwtDecoder jwtDecoder;

    @MockBean
    private com.nexus.auction.application.port.out.HighestBidCache highestBidCache;

    @Autowired
    private AuctionRepositoryAdapter auctionAdapter;

    @Autowired
    private AuctionInquiryRepository inquiryRepository;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PlatformTransactionManager txManager;

    @Autowired
    private jakarta.persistence.EntityManager entityManager;

    private Auction insertTestAuction() {
        UUID auctionId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        Instant now = Instant.now();
        Auction auction = new Auction(
                auctionId,
                auctionId,
                auctionId,
                sellerId,
                "Đồng hồ Patek Philippe Test",
                "https://image.url",
                new BigDecimal("50000000"),
                new BigDecimal("1000000"),
                VisibilityType.PUBLIC,
                new BigDecimal("50000000"),
                null,
                0,
                now.minusSeconds(3600),
                now.plusSeconds(3600),
                now.plusSeconds(3600),
                0,
                2,
                AuctionStatus.ACTIVE,
                null, null, null, null,
                null, null, null, null, null,
                "RES-" + UUID.randomUUID(),
                0,
                now,
                now,
                List.of(),
                null
        );
        return auctionAdapter.save(auction);
    }

    @Test
    @DisplayName("Lưu mới AuctionInquiry PENDING và nạp lại qua PostgreSQL")
    void saveAndFindPendingInquiry() {
        Auction auction = insertTestAuction();
        UUID senderId = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionInquiry inquiry = AuctionInquiry.create(
                UUID.randomUUID(),
                auction.getId(),
                senderId,
                "Đồng hồ này có kèm hộp sổ gốc không?",
                now
        );

        AuctionInquiry saved = inquiryRepository.save(inquiry);
        assertThat(saved.getId()).isEqualTo(inquiry.getId());

        Optional<AuctionInquiry> loaded = inquiryRepository.findByIdAndAuctionId(saved.getId(), auction.getId());
        assertThat(loaded).isPresent();
        AuctionInquiry entity = loaded.get();
        assertThat(entity.getAuctionId()).isEqualTo(auction.getId());
        assertThat(entity.getSenderId()).isEqualTo(senderId);
        assertThat(entity.getQuestion()).isEqualTo("Đồng hồ này có kèm hộp sổ gốc không?");
        assertThat(entity.getStatus()).isEqualTo(InquiryStatus.PENDING);
        assertThat(entity.getAnswer()).isNull();
        assertThat(entity.getAnsweredBy()).isNull();
        assertThat(entity.getAnsweredAt()).isNull();
    }

    @Test
    @DisplayName("Người bán trả lời câu hỏi: cập nhật status=ANSWERED và tuân thủ check constraint state consistency")
    void answerInquiry_updatesStatusAndEnforcesConsistency() {
        Auction auction = insertTestAuction();
        UUID senderId = UUID.randomUUID();
        UUID sellerId = auction.getSellerId();
        Instant now = Instant.now();

        AuctionInquiry inquiry = AuctionInquiry.create(
                UUID.randomUUID(),
                auction.getId(),
                senderId,
                "Có bảo hành chính hãng bao lâu?",
                now
        );
        AuctionInquiry saved = inquiryRepository.save(inquiry);

        Instant answerTime = now.plusSeconds(60);
        saved.answer(sellerId, "Bảo hành quốc tế 5 năm từ hãng.", answerTime);

        AuctionInquiry answered = inquiryRepository.save(saved);
        assertThat(answered.getStatus()).isEqualTo(InquiryStatus.ANSWERED);
        assertThat(answered.getAnswer()).isEqualTo("Bảo hành quốc tế 5 năm từ hãng.");
        assertThat(answered.getAnsweredBy()).isEqualTo(sellerId);
        assertThat(answered.getAnsweredAt()).isNotNull();

        Optional<AuctionInquiry> reloaded = inquiryRepository.findByIdAndAuctionId(saved.getId(), auction.getId());
        assertThat(reloaded).isPresent();
        assertThat(reloaded.get().getStatus()).isEqualTo(InquiryStatus.ANSWERED);
        assertThat(reloaded.get().getAnswer()).isEqualTo("Bảo hành quốc tế 5 năm từ hãng.");
    }

    @Test
    @DisplayName("Seller đính chính câu trả lời: cập nhật nội dung và thời gian updatedAt trong PostgreSQL")
    void sellerEditAnswer_updatesAnswerAndPreservesConsistency() {
        Auction auction = insertTestAuction();
        UUID senderId = UUID.randomUUID();
        UUID sellerId = auction.getSellerId();
        Instant now = Instant.now();

        AuctionInquiry inquiry = AuctionInquiry.create(
                UUID.randomUUID(),
                auction.getId(),
                senderId,
                "Bộ máy sử dụng caliber gì?",
                now
        );
        AuctionInquiry saved = inquiryRepository.save(inquiry);

        Instant firstAnswerTime = now.plusSeconds(30);
        saved.answer(sellerId, "Caliber 324 SC.", firstAnswerTime);
        inquiryRepository.save(saved);

        Instant editTime = now.plusSeconds(120);
        saved.answer(sellerId, "Đính chính: Caliber 26-330 S C đời mới kèm hacking seconds.", editTime);
        AuctionInquiry edited = inquiryRepository.save(saved);

        assertThat(edited.getAnswer()).isEqualTo("Đính chính: Caliber 26-330 S C đời mới kèm hacking seconds.");
        assertThat(edited.getUpdatedAt()).isNotNull();

        Optional<AuctionInquiry> reloaded = inquiryRepository.findByIdAndAuctionId(saved.getId(), auction.getId());
        assertThat(reloaded).isPresent();
        assertThat(reloaded.get().getAnswer()).isEqualTo("Đính chính: Caliber 26-330 S C đời mới kèm hacking seconds.");
    }

    @Test
    @DisplayName("Khóa bi quan Pessimistic Write Lock: findByIdAndAuctionIdForUpdate hoạt động chính xác")
    void findByIdAndAuctionIdForUpdate_locksEntity() {
        Auction auction = insertTestAuction();
        UUID senderId = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionInquiry inquiry = AuctionInquiry.create(
                UUID.randomUUID(),
                auction.getId(),
                senderId,
                "Khóa bi quan test?",
                now
        );
        inquiryRepository.save(inquiry);

        Optional<AuctionInquiry> locked = inquiryRepository.findByIdAndAuctionIdForUpdate(inquiry.getId(), auction.getId());
        assertThat(locked).isPresent();
        assertThat(locked.get().getId()).isEqualTo(inquiry.getId());
    }

    @Test
    @DisplayName("Cô lập câu hỏi giữa các phiên: Inquiry thuộc phiên A không thể truy vấn qua phiên B")
    void crossAuctionIsolation() {
        Auction auctionA = insertTestAuction();
        Auction auctionB = insertTestAuction();
        UUID senderId = UUID.randomUUID();
        Instant now = Instant.now();

        AuctionInquiry inquiryA = AuctionInquiry.create(
                UUID.randomUUID(),
                auctionA.getId(),
                senderId,
                "Câu hỏi cho phiên A?",
                now
        );
        inquiryRepository.save(inquiryA);

        // Truy vấn inquiry của phiên A với auctionId của phiên B -> phải trả về rỗng
        Optional<AuctionInquiry> crossQuery = inquiryRepository.findByIdAndAuctionId(inquiryA.getId(), auctionB.getId());
        assertThat(crossQuery).isEmpty();

        Optional<AuctionInquiry> crossLock = inquiryRepository.findByIdAndAuctionIdForUpdate(inquiryA.getId(), auctionB.getId());
        assertThat(crossLock).isEmpty();
    }

    @Test
    @DisplayName("Phân trang và sắp xếp: findByAuctionId sắp xếp createdAt DESC, id DESC và lọc theo status")
    void findByAuctionId_paginationAndFiltering() {
        Auction auction = insertTestAuction();
        UUID senderId = UUID.randomUUID();
        Instant t1 = Instant.parse("2026-11-13T01:00:00Z");
        Instant t2 = Instant.parse("2026-11-13T02:00:00Z");
        Instant t3 = Instant.parse("2026-11-13T03:00:00Z");

        AuctionInquiry q1 = AuctionInquiry.create(UUID.randomUUID(), auction.getId(), senderId, "Câu hỏi 1", t1);
        AuctionInquiry q2 = AuctionInquiry.create(UUID.randomUUID(), auction.getId(), senderId, "Câu hỏi 2", t2);
        q2.answer(auction.getSellerId(), "Trả lời 2", t2.plusSeconds(30));
        AuctionInquiry q3 = AuctionInquiry.create(UUID.randomUUID(), auction.getId(), senderId, "Câu hỏi 3", t3);

        inquiryRepository.save(q1);
        inquiryRepository.save(q2);
        inquiryRepository.save(q3);

        // 1. Phân trang không lọc status -> sắp xếp createdAt DESC
        PageRequest sortedPage = PageRequest.of(0, 10, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<AuctionInquiry> allPage = inquiryRepository.findByAuctionId(auction.getId(), null, sortedPage);
        assertThat(allPage.getTotalElements()).isEqualTo(3);
        assertThat(allPage.getContent().get(0).getQuestion()).isEqualTo("Câu hỏi 3");
        assertThat(allPage.getContent().get(1).getQuestion()).isEqualTo("Câu hỏi 2");
        assertThat(allPage.getContent().get(2).getQuestion()).isEqualTo("Câu hỏi 1");

        // 2. Lọc status PENDING -> chỉ có 2 câu hỏi (q3, q1)
        Page<AuctionInquiry> pendingPage = inquiryRepository.findByAuctionId(auction.getId(), InquiryStatus.PENDING, sortedPage);
        assertThat(pendingPage.getTotalElements()).isEqualTo(2);
        assertThat(pendingPage.getContent()).extracting(AuctionInquiry::getQuestion).containsExactly("Câu hỏi 3", "Câu hỏi 1");

        // 3. Lọc status ANSWERED -> chỉ có 1 câu hỏi (q2)
        Page<AuctionInquiry> answeredPage = inquiryRepository.findByAuctionId(auction.getId(), InquiryStatus.ANSWERED, sortedPage);
        assertThat(answeredPage.getTotalElements()).isEqualTo(1);
        assertThat(answeredPage.getContent().get(0).getQuestion()).isEqualTo("Câu hỏi 2");

        // 4. Đếm tổng số
        long count = inquiryRepository.countByAuctionId(auction.getId());
        assertThat(count).isEqualTo(3);
    }

    @Test
    @DisplayName("Transaction Rollback: Ngoại lệ trong giao dịch bảo toàn trạng thái cơ sở dữ liệu không bị rác")
    void transactionRollbackOnException() {
        Auction auction = insertTestAuction();
        UUID senderId = UUID.randomUUID();
        UUID inquiryId = UUID.randomUUID();
        TransactionTemplate tx = new TransactionTemplate(txManager);
        tx.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);

        assertThatThrownBy(() -> tx.execute(status -> {
            AuctionInquiry inquiry = AuctionInquiry.create(
                    inquiryId,
                    auction.getId(),
                    senderId,
                    "Câu hỏi sẽ bị rollback",
                    Instant.now()
            );
            inquiryRepository.save(inquiry);
            throw new RuntimeException("Lỗi cố ý để kiểm tra rollback");
        })).isInstanceOf(RuntimeException.class);

        entityManager.clear();

        // Kiểm tra sau rollback: không tồn tại trong database
        Optional<AuctionInquiry> missing = inquiryRepository.findByIdAndAuctionId(inquiryId, auction.getId());
        assertThat(missing).isEmpty();
    }

    @Test
    @DisplayName("E2E Integration Flow qua MockMvc + PostgreSQL: Create Inquiry -> GET -> Seller Answer -> GET updated")
    void fullInquiryFlow_viaMockMvc_andPostgreSqlPersistence() throws Exception {
        Auction auction = insertTestAuction();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = auction.getSellerId();

        // 1. GUEST xem danh sách ban đầu -> rỗng
        mockMvc.perform(get("/api/v1/auctions/{auctionId}/inquiries", auction.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items").isEmpty());

        // 2. BUYER gửi câu hỏi với {"message": "..."}
        String createJson = """
                {
                    "message": "Đồng hồ này có kèm Extract from the Archives từ Geneva không?"
                }
                """;

        MvcResult createResult = mockMvc.perform(post("/api/v1/auctions/{auctionId}/inquiries", auction.getId())
                        .with(jwt().jwt(j -> j.subject(buyerId.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.question").value("Đồng hồ này có kèm Extract from the Archives từ Geneva không?"))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.masked_sender_name").isString())
                .andReturn();

        JsonNode json = objectMapper.readTree(createResult.getResponse().getContentAsString());
        UUID inquiryId = UUID.fromString(json.path("data").path("id").asText());

        // 3. GUEST xem lại danh sách -> thấy 1 câu hỏi PENDING với masked sender
        mockMvc.perform(get("/api/v1/auctions/{auctionId}/inquiries", auction.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].id").value(inquiryId.toString()))
                .andExpect(jsonPath("$.data.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.data.items[0].answer").isEmpty());

        // 4. SELLER sở hữu phiên trả lời câu hỏi qua PATCH
        String answerJson = """
                {
                    "answer": "Có đầy đủ trích lục lưu trữ chính hãng từ Geneva đi kèm hộp da nguyên bản."
                }
                """;

        mockMvc.perform(patch("/api/v1/auctions/{auctionId}/inquiries/{inquiryId}/answer", auction.getId(), inquiryId)
                        .with(jwt().jwt(j -> j.subject(sellerId.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(answerJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("ANSWERED"))
                .andExpect(jsonPath("$.data.answer").value("Có đầy đủ trích lục lưu trữ chính hãng từ Geneva đi kèm hộp da nguyên bản."));

        // 5. GUEST xem lại danh sách -> thấy status ANSWERED và câu trả lời
        mockMvc.perform(get("/api/v1/auctions/{auctionId}/inquiries", auction.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].status").value("ANSWERED"))
                .andExpect(jsonPath("$.data.items[0].answer").value("Có đầy đủ trích lục lưu trữ chính hãng từ Geneva đi kèm hộp da nguyên bản."));

        // 6. Kiểm tra trực tiếp trạng thái cơ sở dữ liệu PostgreSQL
        Optional<AuctionInquiry> persisted = inquiryRepository.findByIdAndAuctionId(inquiryId, auction.getId());
        assertThat(persisted).isPresent();
        AuctionInquiry dbInquiry = persisted.get();
        assertThat(dbInquiry.getStatus()).isEqualTo(InquiryStatus.ANSWERED);
        assertThat(dbInquiry.getAnswer()).isEqualTo("Có đầy đủ trích lục lưu trữ chính hãng từ Geneva đi kèm hộp da nguyên bản.");
        assertThat(dbInquiry.getAnsweredBy()).isEqualTo(sellerId);
        assertThat(dbInquiry.getAnsweredAt()).isNotNull();
    }
}
