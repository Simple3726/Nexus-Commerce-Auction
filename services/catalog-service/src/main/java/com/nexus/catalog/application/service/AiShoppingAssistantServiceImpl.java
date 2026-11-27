package com.nexus.catalog.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest.ConversationTurnDto;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest.RequirementStateDto;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse.DetailedRecommendationDto;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse.SuggestedSearchItemDto;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse.ValidatedSearchQueryDto;
import com.nexus.catalog.application.dto.ai.AiUserStateDto;
import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.AiAssistantSessionJpaEntity;
import com.nexus.catalog.infrastructure.persistence.AiAssistantSessionJpaRepository;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
import com.nexus.catalog.infrastructure.persistence.UserInterestProfileJpaEntity;
import com.nexus.catalog.infrastructure.persistence.UserInterestProfileJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class AiShoppingAssistantServiceImpl implements AiShoppingAssistantService {

    public static final String ACTION_ASK_CLARIFICATION = "ASK_CLARIFICATION";
    public static final String ACTION_SEARCH = "SEARCH";
    public static final String ACTION_SEARCH_WITH_RANKING = "SEARCH_WITH_RANKING";

    public static final String PROVIDER_GEMINI = "GEMINI";
    public static final String PROVIDER_FALLBACK = "FALLBACK_RULE_ENGINE";

    private static final int MAX_MESSAGE_LENGTH = 500;
    private static final int RATE_LIMIT_PER_MINUTE = 30;
    private static final int MAX_RATE_LIMIT_BUCKETS = 4096;

    private static final Pattern COMBINING_DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern PROMPT_INJECTION_PATTERN = Pattern.compile(
            "(?i)(ignore\\s+(all\\s+)?previous\\s+instructions|system\\s*prompt|drop\\s+table|union\\s+select|<script)"
    );
    private static final Pattern RANGE_PRICE_PATTERN = Pattern.compile(
            "(?i)(?:tu|từ|khoang|khoảng)?\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:-|–|đến|den|tới|toi)\\s*(\\d+(?:[.,]\\d+)?)\\s*(triệu|trieu|tr|củ|cu|m)\\b"
    );
    private static final Pattern UNDER_PRICE_PATTERN = Pattern.compile(
            "(?i)(?:dưới|duoi|tối đa|toi da|đổ lại|do lai|<|<=|tầm|tam|khoảng|khoang)\\s*(\\d+(?:[.,]\\d+)?)\\s*(triệu|trieu|tr|củ|cu|m)\\b"
    );
    private static final Pattern OVER_PRICE_PATTERN = Pattern.compile(
            "(?i)(?:trên|tren|từ|tu|>|>=)\\s*(\\d+(?:[.,]\\d+)?)\\s*(triệu|trieu|tr|củ|cu|m)\\b"
    );
    private static final Pattern SINGLE_PRICE_PATTERN = Pattern.compile(
            "(?i)\\b(\\d+(?:[.,]\\d+)?)\\s*(triệu|trieu|tr|củ|cu|m)\\b"
    );

    private static final Map<String, String> PRODUCT_TYPE_KEYWORDS = new LinkedHashMap<>();
    static {
        PRODUCT_TYPE_KEYWORDS.put(
                "LAPTOP",
                "laptop|may tinh xach tay|macbook|thinkpad|ultrabook|notebook|vivobook|zenbook|ideapad|legion|loq|rog|tuf|inspiron|xps|latitude|nitro|predator|pavilion|envy|victus"
        );
        PRODUCT_TYPE_KEYWORDS.put(
                "PHONE",
                "dien thoai|smartphone|iphone|ip13|ip14|ip15|ip16|samsung|galaxy|xiaomi|redmi|oppo|vivo|pixel"
        );
        PRODUCT_TYPE_KEYWORDS.put(
                "AUDIO",
                "tai nghe|headphone|headphones|earbud|earbuds|airpods|planar|loa|speaker|amp|dac|audio|audeze|sennheiser|wh-1000xm"
        );
        PRODUCT_TYPE_KEYWORDS.put(
                "WATCH",
                "dong ho|watch|chronograph|chrono|seiko|rolex|omega|tissot|casio|horology|timepiece|orient|bambino|valjoux"
        );
        PRODUCT_TYPE_KEYWORDS.put(
                "KEYBOARD",
                "ban phim|keyboard|keycap|switch|ergosplit|custom board|keychron|nuphy|akko|leopold|filco"
        );
        PRODUCT_TYPE_KEYWORDS.put(
                "CAMERA",
                "may anh|camera|lens|ong kinh|leica|fujifilm|canon|nikon|sony alpha|mirrorless"
        );
    }

    private static final Map<String, String> PRODUCT_TYPE_DEFAULT_QUERY = Map.of(
            "LAPTOP", "Laptop",
            "PHONE", "Điện thoại",
            "AUDIO", "Tai nghe",
            "WATCH", "Đồng hồ",
            "KEYBOARD", "Bàn phím cơ",
            "CAMERA", "Máy ảnh"
    );

    private static final Map<String, String> KNOWN_BRANDS = new LinkedHashMap<>();
    static {
        KNOWN_BRANDS.put("apple", "Apple");
        KNOWN_BRANDS.put("macbook", "Apple");
        KNOWN_BRANDS.put("iphone", "Apple");
        KNOWN_BRANDS.put("asus", "ASUS");
        KNOWN_BRANDS.put("rog", "ASUS");
        KNOWN_BRANDS.put("tuf", "ASUS");
        KNOWN_BRANDS.put("vivobook", "ASUS");
        KNOWN_BRANDS.put("zenbook", "ASUS");
        KNOWN_BRANDS.put("dell", "Dell");
        KNOWN_BRANDS.put("inspiron", "Dell");
        KNOWN_BRANDS.put("xps", "Dell");
        KNOWN_BRANDS.put("lenovo", "Lenovo");
        KNOWN_BRANDS.put("thinkpad", "Lenovo");
        KNOWN_BRANDS.put("ideapad", "Lenovo");
        KNOWN_BRANDS.put("legion", "Lenovo");
        KNOWN_BRANDS.put("loq", "Lenovo");
        KNOWN_BRANDS.put("acer", "Acer");
        KNOWN_BRANDS.put("nitro", "Acer");
        KNOWN_BRANDS.put("msi", "MSI");
        KNOWN_BRANDS.put("hp", "HP");
        KNOWN_BRANDS.put("sony", "Sony");
        KNOWN_BRANDS.put("samsung", "Samsung");
        KNOWN_BRANDS.put("xiaomi", "Xiaomi");
        KNOWN_BRANDS.put("seiko", "Seiko");
        KNOWN_BRANDS.put("rolex", "Rolex");
        KNOWN_BRANDS.put("omega", "Omega");
        KNOWN_BRANDS.put("tissot", "Tissot");
        KNOWN_BRANDS.put("keychron", "Keychron");
        KNOWN_BRANDS.put("leica", "Leica");
    }

    private final SearchService searchService;
    private final CategoryJpaRepository categoryRepository;
    @Autowired(required = false)
    private AiAssistantSessionJpaRepository sessionRepository;
    @Autowired(required = false)
    private UserInterestProfileJpaRepository interestProfileRepository;
    private final ObjectMapper objectMapper;
    private final String geminiApiKey;
    private final String geminiModel;
    private final String geminiBaseUrl;
    private final int geminiTimeoutMs;
    private volatile HttpClient httpClient;
    private final ConcurrentHashMap<String, RateBucket> rateBuckets = new ConcurrentHashMap<>();

    @Autowired
    public AiShoppingAssistantServiceImpl(
            SearchService searchService,
            @Autowired(required = false) CategoryJpaRepository categoryRepository,
            ObjectMapper objectMapper,
            @Value("${nexus.ai.gemini.api-key:${GEMINI_API_KEY:}}") String geminiApiKey,
            @Value("${nexus.ai.gemini.model:${GEMINI_MODEL:gemini-2.5-flash}}") String geminiModel,
            @Value("${nexus.ai.gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String geminiBaseUrl,
            @Value("${nexus.ai.gemini.timeout-ms:6000}") int geminiTimeoutMs
    ) {
        this.searchService = searchService;
        this.categoryRepository = categoryRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.geminiApiKey = geminiApiKey != null ? geminiApiKey.trim() : "";
        this.geminiModel = (geminiModel == null || geminiModel.isBlank()) ? "gemini-2.5-flash" : geminiModel.trim();
        this.geminiBaseUrl = (geminiBaseUrl == null || geminiBaseUrl.isBlank())
                ? "https://generativelanguage.googleapis.com/v1beta"
                : geminiBaseUrl.trim();
        this.geminiTimeoutMs = Math.max(1000, geminiTimeoutMs);
    }

    private HttpClient getOrCreateHttpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            synchronized (this) {
                client = this.httpClient;
                if (client == null) {
                    client = HttpClient.newBuilder()
                            .connectTimeout(Duration.ofMillis(Math.min(3000, this.geminiTimeoutMs)))
                            .build();
                    this.httpClient = client;
                }
            }
        }
        return client;
    }

    @Override
    @Transactional(readOnly = true)
    public AiShoppingAssistantResponse chat(AiShoppingAssistantRequest request, String clientKey) {
        if (request == null || !Boolean.TRUE.equals(request.policyAccepted())) {
            throw new BusinessException(
                    CatalogErrorCode.INVALID_REQUEST,
                    "Vui lòng xác nhận đồng ý Chính sách hệ thống: thông tin hội thoại với Trợ lý A.I sẽ được chia sẻ cho nền tảng NEXUS và đối tác A.I bên thứ 3 trước khi sử dụng"
            );
        }
        if (request.message() == null || request.message().isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Tin nhắn gửi Trợ lý AI không được để trống");
        }
        enforceRateLimit(clientKey);

        String cleanMessage = sanitizeUserMessage(request.message());
        if (cleanMessage.isEmpty()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Nội dung tin nhắn không hợp lệ");
        }

        // 1. Parse and merge requirement state deterministically first (baseline & safety net)
        RequirementStateDto baseState = mergeRequirementState(
                request.requirementState(),
                request.history(),
                cleanMessage
        );

        // 2. Resolve matching GLOBAL category from authoritative PostgreSQL catalog if available
        RequirementStateDto resolvedState = resolveGlobalCategory(baseState);

        // 3. Optionally enrich via Gemini 2.5 Flash if GEMINI_API_KEY is configured, then validate strictly
        String provider = PROVIDER_FALLBACK;
        GeminiDecision geminiDecision = null;
        if (!geminiApiKey.isEmpty()) {
            geminiDecision = tryInvokeGemini(cleanMessage, request.history(), resolvedState);
            if (geminiDecision != null) {
                provider = PROVIDER_GEMINI;
                resolvedState = resolveGlobalCategory(mergeWithValidatedGeminiState(resolvedState, geminiDecision));
            }
        }

        // 4. Multi-step consultative check:
        //    Ask clarifying questions if critical criteria (useCases OR budget) are still missing
        boolean shouldAskClarification = shouldRequestClarification(
                cleanMessage,
                request.requirementState(),
                request.history(),
                resolvedState,
                geminiDecision
        );

        if (shouldAskClarification) {
            String reply = (geminiDecision != null && geminiDecision.reply() != null && !geminiDecision.reply().isBlank()
                    && ACTION_ASK_CLARIFICATION.equalsIgnoreCase(geminiDecision.action()))
                    ? geminiDecision.reply()
                    : buildClarificationPrompt(resolvedState);
            List<String> options = (geminiDecision != null && geminiDecision.clarificationOptions() != null
                    && !geminiDecision.clarificationOptions().isEmpty())
                    ? geminiDecision.clarificationOptions()
                    : buildClarificationOptions(resolvedState);
            return new AiShoppingAssistantResponse(
                    ACTION_ASK_CLARIFICATION,
                    reply,
                    options,
                    resolvedState,
                    toValidatedSearchQuery(resolvedState),
                    List.of(),
                    List.of(),
                    List.of(),
                    List.of(),
                    provider
            );
        }

        // 5. Execute validated search against authoritative SearchService (PostgreSQL)
        //    STRICTLY filtered to the user's product domain — NEVER returning unrelated items like clothes for a laptop query!
        ValidatedSearchQueryDto validatedQuery = toValidatedSearchQuery(resolvedState);
        List<ProductCardResponse> matchedProducts = executeAuthoritativeSearch(validatedQuery, resolvedState);
        List<ProductCardResponse> relatedProducts = fetchRelatedProducts(matchedProducts, resolvedState);

        // 6. Build specific, detailed product model recommendations (with full specs, estimated price, and reasoning)
        List<DetailedRecommendationDto> detailedRecommendations = buildDetailedRecommendations(
                resolvedState,
                matchedProducts,
                geminiDecision
        );

        // 7. Build clickable search queries derived from the detailed models & user criteria (never unrelated products)
        List<SuggestedSearchItemDto> suggestedQueries = buildSuggestedSearches(
                resolvedState,
                detailedRecommendations,
                matchedProducts
        );

        String action = (resolvedState.performanceLevel() != null || (resolvedState.useCases() != null && !resolvedState.useCases().isEmpty()))
                ? ACTION_SEARCH_WITH_RANKING
                : ACTION_SEARCH;

        String reply = (geminiDecision != null && geminiDecision.reply() != null && !geminiDecision.reply().isBlank()
                && !ACTION_ASK_CLARIFICATION.equalsIgnoreCase(geminiDecision.action()))
                ? geminiDecision.reply()
                : buildDetailedConsultativeReply(resolvedState, detailedRecommendations, matchedProducts);

        List<String> followUpChips = buildRefinementOptions(resolvedState);

        return new AiShoppingAssistantResponse(
                action,
                reply,
                followUpChips,
                resolvedState,
                validatedQuery,
                suggestedQueries,
                detailedRecommendations,
                matchedProducts,
                relatedProducts,
                provider
        );
    }

    private void enforceRateLimit(String clientKey) {
        String key = (clientKey == null || clientKey.isBlank()) ? "anonymous" : clientKey.trim();
        long nowMinute = System.currentTimeMillis() / 60_000L;
        if (rateBuckets.size() > MAX_RATE_LIMIT_BUCKETS) {
            rateBuckets.entrySet().removeIf(e -> e.getValue().minuteWindow < nowMinute);
        }
        RateBucket bucket = rateBuckets.compute(key, (k, existing) -> {
            if (existing == null || existing.minuteWindow != nowMinute) {
                return new RateBucket(nowMinute, 1);
            }
            existing.count++;
            return existing;
        });
        if (bucket.count > RATE_LIMIT_PER_MINUTE) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                    "Bạn đã gửi quá nhiều yêu cầu tới Trợ lý AI. Vui lòng thử lại sau ít phút.");
        }
    }

    static String sanitizeUserMessage(String raw) {
        if (raw == null) {
            return "";
        }
        String normalized = Normalizer.normalize(raw, Normalizer.Form.NFC)
                .replaceAll("\\p{Cntrl}", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (normalized.length() > MAX_MESSAGE_LENGTH) {
            normalized = normalized.substring(0, MAX_MESSAGE_LENGTH).trim();
        }
        if (PROMPT_INJECTION_PATTERN.matcher(normalized).find()) {
            normalized = PROMPT_INJECTION_PATTERN.matcher(normalized).replaceAll(" ").replaceAll("\\s+", " ").trim();
        }
        if (normalized.replaceAll("[^\\p{L}\\p{N}]+", "").isEmpty()) {
            return "";
        }
        return normalized;
    }

    static RequirementStateDto mergeRequirementState(
            RequirementStateDto prior,
            List<ConversationTurnDto> history,
            String message
    ) {
        String productType = prior != null ? prior.productType() : null;
        UUID categoryId = prior != null ? prior.categoryId() : null;
        String categoryName = prior != null ? prior.categoryName() : null;
        String keywords = prior != null ? prior.keywords() : null;
        Set<String> useCases = new LinkedHashSet<>(prior != null && prior.useCases() != null ? prior.useCases() : List.of());
        BigDecimal minPrice = prior != null ? prior.minPrice() : null;
        BigDecimal maxPrice = prior != null ? prior.maxPrice() : null;
        String condition = prior != null ? prior.condition() : null;
        String brand = prior != null ? prior.brand() : null;
        Boolean isAuction = prior != null ? prior.isAuction() : null;
        String performanceLevel = prior != null ? prior.performanceLevel() : null;

        if (productType == null && history != null) {
            for (ConversationTurnDto turn : history) {
                if (turn != null && "user".equalsIgnoreCase(turn.role()) && turn.content() != null) {
                    String historicType = detectProductType(turn.content());
                    if (historicType != null) {
                        productType = historicType;
                    }
                }
            }
        }

        String detectedType = detectProductType(message);
        if (detectedType != null && !detectedType.equals(productType)) {
            productType = detectedType;
            categoryId = null;
            categoryName = null;
        }

        List<String> detectedUseCases = detectUseCases(message);
        useCases.addAll(detectedUseCases);

        PriceBounds priceBounds = detectPriceBounds(message);
        if (priceBounds.minPrice() != null || priceBounds.maxPrice() != null) {
            minPrice = priceBounds.minPrice();
            maxPrice = priceBounds.maxPrice();
        }

        String detectedCondition = detectCondition(message);
        if (detectedCondition != null) {
            condition = detectedCondition;
        }

        String detectedBrand = detectBrand(message);
        if (detectedBrand != null) {
            brand = detectedBrand;
        }

        Boolean detectedAuction = detectAuctionPreference(message);
        if (detectedAuction != null) {
            isAuction = detectedAuction;
        }

        String detectedPerf = detectPerformanceLevel(message, useCases);
        if (detectedPerf != null) {
            performanceLevel = detectedPerf;
        }

        String extractedKeyword = buildEffectiveKeyword(message, productType, brand, useCases, keywords);

        return new RequirementStateDto(
                productType,
                categoryId,
                categoryName,
                extractedKeyword,
                List.copyOf(useCases),
                minPrice,
                maxPrice,
                condition,
                brand,
                isAuction,
                performanceLevel
        );
    }

    static String detectProductType(String text) {
        String ascii = toAsciiLower(text);
        for (Map.Entry<String, String> entry : PRODUCT_TYPE_KEYWORDS.entrySet()) {
            if (Pattern.compile("\\b(" + entry.getValue() + ")\\b").matcher(ascii).find()) {
                return entry.getKey();
            }
        }
        return null;
    }

    static List<String> detectUseCases(String text) {
        String ascii = toAsciiLower(text);
        List<String> found = new ArrayList<>();
        if (ascii.matches(".*\\b(game|gaming|choi game|valorant|lol|gta|cs2|pubg|esport|aaa)\\b.*")) {
            found.add("GAMING");
        }
        if (ascii.matches(".*\\b(code|coding|lap trinh|dev|developer|it|ky thuat|docker|may ao)\\b.*")) {
            found.add("CODING");
        }
        if (ascii.matches(".*\\b(van phong|hoc tap|sinh vien|office|word|excel|mong nhe|di chuyen|pin trau|pin lau)\\b.*")) {
            found.add("OFFICE");
        }
        if (ascii.matches(".*\\b(do hoa|thiet ke|render|edit|video|photoshop|premiere|3d|cad|auto cad)\\b.*")) {
            found.add("DESIGN");
        }
        if (ascii.matches(".*\\b(studio|mastering|audiophile|chong on|anc|nghe nhac|hi res|mixing)\\b.*")) {
            found.add("MUSIC_STUDIO");
        }
        if (ascii.matches(".*\\b(suu tam|co dien|vintage|automatic|co|luxury|cao cap|cong so)\\b.*")) {
            found.add("COLLECTION");
        }
        return found;
    }

    static PriceBounds detectPriceBounds(String text) {
        if (text == null || text.isBlank()) {
            return new PriceBounds(null, null);
        }
        String normalized = text.toLowerCase(Locale.ROOT);

        Matcher rangeMatcher = RANGE_PRICE_PATTERN.matcher(normalized);
        if (rangeMatcher.find()) {
            BigDecimal min = parseMillionVnd(rangeMatcher.group(1));
            BigDecimal max = parseMillionVnd(rangeMatcher.group(2));
            if (min != null && max != null && min.compareTo(max) > 0) {
                return new PriceBounds(max, min);
            }
            return new PriceBounds(min, max);
        }

        Matcher underMatcher = UNDER_PRICE_PATTERN.matcher(normalized);
        if (underMatcher.find()) {
            return new PriceBounds(null, parseMillionVnd(underMatcher.group(1)));
        }

        Matcher overMatcher = OVER_PRICE_PATTERN.matcher(normalized);
        if (overMatcher.find()) {
            return new PriceBounds(parseMillionVnd(overMatcher.group(1)), null);
        }

        Matcher singleMatcher = SINGLE_PRICE_PATTERN.matcher(normalized);
        if (singleMatcher.find()) {
            BigDecimal target = parseMillionVnd(singleMatcher.group(1));
            if (target != null) {
                return new PriceBounds(null, target);
            }
        }
        return new PriceBounds(null, null);
    }

    private static BigDecimal parseMillionVnd(String numberPart) {
        if (numberPart == null || numberPart.isBlank()) {
            return null;
        }
        try {
            double val = Double.parseDouble(numberPart.replace(',', '.'));
            if (val <= 0 || val > 10_000) {
                return null;
            }
            long vnd = Math.round(val * 1_000_000L);
            return BigDecimal.valueOf(vnd);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    static String detectCondition(String text) {
        String ascii = toAsciiLower(text);
        if (ascii.matches(".*\\b(like new|nhu moi|99%|luot)\\b.*")) {
            return ProductCondition.LIKE_NEW.name();
        }
        if (ascii.matches(".*\\b(cu|used|2hand|secondhand|da qua su dung)\\b.*")) {
            return ProductCondition.USED.name();
        }
        if (ascii.matches(".*\\b(moi 100%|hang moi|fullbox|new|dap hop)\\b.*")) {
            return ProductCondition.NEW.name();
        }
        return null;
    }

    static String detectBrand(String text) {
        String ascii = toAsciiLower(text);
        for (Map.Entry<String, String> entry : KNOWN_BRANDS.entrySet()) {
            if (Pattern.compile("\\b" + Pattern.quote(entry.getKey()) + "\\b").matcher(ascii).find()) {
                return entry.getValue();
            }
        }
        return null;
    }

    static Boolean detectAuctionPreference(String text) {
        String ascii = toAsciiLower(text);
        if (ascii.matches(".*\\b(dau gia|auction|bid)\\b.*")) {
            return Boolean.TRUE;
        }
        if (ascii.matches(".*\\b(mua ngay|buy now)\\b.*")) {
            return Boolean.FALSE;
        }
        return null;
    }

    static String detectPerformanceLevel(String text, Set<String> useCases) {
        String ascii = toAsciiLower(text);
        if (ascii.matches(".*\\b(manh|cau hinh cao|high end|chien game|nang|pro|ultra)\\b.*")
                || useCases.contains("GAMING")
                || useCases.contains("DESIGN")) {
            return "HIGH";
        }
        if (ascii.matches(".*\\b(co ban|van phong|gia re|tiet kiem|sinh vien|hoc tap|mong nhe)\\b.*")) {
            return "STANDARD";
        }
        return null;
    }

    static String buildEffectiveKeyword(
            String message,
            String productType,
            String brand,
            Set<String> useCases,
            String previousKeyword
    ) {
        String ascii = toAsciiLower(message);
        if (ascii.matches(".*\\bip\\s*13\\b.*")) return "iPhone 13";
        if (ascii.matches(".*\\bip\\s*14\\b.*")) return "iPhone 14";
        if (ascii.matches(".*\\bip\\s*15\\b.*")) return "iPhone 15";
        if (ascii.contains("thinkpad")) return "Laptop ThinkPad";
        if (ascii.contains("vivobook")) return "ASUS Vivobook";
        if (ascii.contains("zenbook")) return "ASUS Zenbook";
        if (ascii.contains("ideapad")) return "Lenovo IdeaPad";
        if (ascii.contains("legion")) return "Lenovo Legion";
        if (ascii.contains("macbook")) return "MacBook";
        if (ascii.contains("planar")) return "Planar Headphones";
        if (ascii.contains("ergosplit")) return "ErgoSplit Mechanical Keyboard";
        if (ascii.contains("chrono") || ascii.contains("valjoux")) return "Chrono Mechanical Watch";

        if (productType != null) {
            String base = PRODUCT_TYPE_DEFAULT_QUERY.getOrDefault(productType, productType);
            List<String> parts = new ArrayList<>();
            parts.add(base);
            if (brand != null && !base.toLowerCase(Locale.ROOT).contains(brand.toLowerCase(Locale.ROOT))) {
                parts.add(brand);
            }
            if ("LAPTOP".equals(productType)) {
                if (useCases.contains("GAMING")) parts.add("Gaming");
                else if (useCases.contains("CODING") && brand == null) parts.add("Lập trình");
                else if (useCases.contains("DESIGN") && brand == null) parts.add("Đồ họa");
                else if (useCases.contains("OFFICE") && brand == null) parts.add("Văn phòng");
            }
            return String.join(" ", parts);
        }

        if (previousKeyword != null && !previousKeyword.isBlank()) {
            return previousKeyword;
        }

        String cleaned = message
                .replaceAll("(?i)\\b(tôi|toi|mình|minh|muốn|muon|cần|can|mua|tìm|tim|tư vấn|tu van|cho|hỏi|hoi|về|ve|tầm|tam|khoảng|khoang|dưới|duoi|trên|tren)\\b", " ")
                .replaceAll("(?i)\\b\\d+(?:[.,]\\d+)?\\s*(triệu|trieu|tr|củ|cu|m)\\b", " ")
                .replaceAll("\\s+", " ")
                .trim();
        return cleaned.isEmpty() ? message.trim() : cleaned;
    }

    private RequirementStateDto resolveGlobalCategory(RequirementStateDto state) {
        if (state == null || categoryRepository == null) {
            return state;
        }
        if (state.categoryId() != null) {
            return state;
        }
        String hint = state.productType() != null
                ? PRODUCT_TYPE_DEFAULT_QUERY.getOrDefault(state.productType(), state.productType())
                : state.keywords();
        if (hint == null || hint.isBlank()) {
            return state;
        }
        String hintAscii = toAsciiLower(hint);
        try {
            List<CategoryJpaEntity> globalCategories = categoryRepository
                    .findAllByScopeAndDeletedAtIsNullOrderByLevelAscNameAsc(CategoryScope.GLOBAL);
            for (CategoryJpaEntity cat : globalCategories) {
                if (!"ACTIVE".equalsIgnoreCase(cat.getStatus()) || cat.getName() == null) {
                    continue;
                }
                String catAscii = toAsciiLower(cat.getName());
                if (catAscii.contains(hintAscii) || hintAscii.contains(catAscii)
                        || matchesProductTypeCategory(state.productType(), catAscii)) {
                    return new RequirementStateDto(
                            state.productType(),
                            cat.getId(),
                            cat.getName(),
                            state.keywords(),
                            state.useCases(),
                            state.minPrice(),
                            state.maxPrice(),
                            state.condition(),
                            state.brand(),
                            state.isAuction(),
                            state.performanceLevel()
                    );
                }
            }
        } catch (Exception ex) {
            log.debug("Could not resolve GLOBAL category for hint '{}': {}", hint, ex.getMessage());
        }
        return state;
    }

    private static boolean matchesProductTypeCategory(String productType, String catAscii) {
        if (productType == null) return false;
        return switch (productType) {
            case "LAPTOP" -> catAscii.contains("laptop") || catAscii.contains("may tinh");
            case "PHONE" -> catAscii.contains("dien thoai") || catAscii.contains("phone");
            case "AUDIO" -> catAscii.contains("audio") || catAscii.contains("headphones") || catAscii.contains("tai nghe") || catAscii.contains("am thanh");
            case "WATCH" -> catAscii.contains("horology") || catAscii.contains("timepieces") || catAscii.contains("dong ho") || catAscii.contains("watch");
            case "KEYBOARD" -> catAscii.contains("keyboard") || catAscii.contains("peripherals") || catAscii.contains("ban phim");
            case "CAMERA" -> catAscii.contains("optics") || catAscii.contains("visual") || catAscii.contains("camera") || catAscii.contains("may anh");
            default -> false;
        };
    }

    /**
     * Multi-step consultative gate:
     * - Turn 1 (Broad query like "Tôi muốn mua laptop"): asks for Use Case + Budget.
     * - Turn 2 (If user only provided Budget e.g. "Dưới 15 triệu" WITHOUT Use Case, OR only provided Use Case e.g. "Để học văn phòng" WITHOUT Budget):
     *   asks the remaining missing criterion (Use Case or Budget + Brand preference) before generating detailed product models!
     */
    static boolean shouldRequestClarification(
            String currentMessage,
            RequirementStateDto priorState,
            List<ConversationTurnDto> history,
            RequirementStateDto mergedState,
            GeminiDecision geminiDecision
    ) {
        String ascii = toAsciiLower(currentMessage);
        // If user explicitly asks for immediate recommendation ("gợi ý ngay", "tất cả", "không kén hãng", "xem luôn")
        if (ascii.matches(".*\\b(goi y ngay|xem luon|khong ken|bat ky|tu van luon|chot)\\b.*")) {
            return false;
        }

        // Pure greeting or ultra-vague message without product type
        if (mergedState.productType() == null
                && ascii.matches("^(xin chao|chao|hi|hello|tu van|giup minh|toi muon mua hang|mua do)$")) {
            return true;
        }

        // Count how many assistant turns have already occurred in this session
        long assistantTurns = history == null ? 0
                : history.stream().filter(t -> t != null && "assistant".equalsIgnoreCase(t.role())).count();

        boolean hasBudget = mergedState.maxPrice() != null || mergedState.minPrice() != null;
        boolean hasUseCase = mergedState.useCases() != null && !mergedState.useCases().isEmpty();
        boolean hasBrandOrModel = mergedState.brand() != null
                || ascii.matches(".*\\b(thinkpad|macbook|vivobook|zenbook|ideapad|legion|rog|tuf|nitro|inspiron|xps|ip13|ip14|ip15|planar|ergosplit|valjoux|rolex|seiko)\\b.*");

        if (mergedState.productType() != null) {
            // Case A: User hasn't provided ANY criterion yet (neither useCase nor budget nor specific model)
            if (!hasBudget && !hasUseCase && !hasBrandOrModel) {
                return true;
            }
            // Case B: User only provided budget (e.g. "Tầm 15 triệu") OR only provided useCase (e.g. "Mình dùng văn phòng")
            // and we haven't asked a second follow-up question yet -> ask the missing criterion so recommendations are truly detailed!
            if (assistantTurns <= 1 && ((!hasBudget && !hasBrandOrModel) || (!hasUseCase && !hasBrandOrModel))) {
                return true;
            }
        }

        return false;
    }

    static String buildClarificationPrompt(RequirementStateDto state) {
        String type = state != null ? state.productType() : null;
        boolean hasBudget = state != null && (state.maxPrice() != null || state.minPrice() != null);
        boolean hasUseCase = state != null && state.useCases() != null && !state.useCases().isEmpty();
        String budgetText = state != null ? formatBudgetBadge(state.minPrice(), state.maxPrice()) : null;

        if ("LAPTOP".equals(type)) {
            if (hasBudget && !hasUseCase) {
                return "Với ngân sách **" + budgetText + "**, bạn dự định dùng Laptop cho **mục đích chính** nào và có ưu tiên **thương hiệu/đặc điểm** nào dưới đây không để mình chọn ra 3–4 mẫu máy chi tiết tốt nhất?";
            }
            if (hasUseCase && !hasBudget) {
                return "Mình đã ghi nhận nhu cầu **" + formatUseCasesVi(state.useCases()) + "** của bạn! Bạn dự định đầu tư **tầm ngân sách** khoảng bao nhiêu và có thích hãng nào (ASUS, Lenovo, Dell, MacBook) không?";
            }
            return "Mình rất sẵn lòng tư vấn mẫu **Laptop** chi tiết cho bạn! Để mình lọc ra đúng model, cấu hình (CPU/RAM/Màn hình) chuẩn nhất, bạn cho mình biết thêm 2 tiêu chí nhé:\n"
                    + "1. **Mục đích sử dụng chính**: Học tập/Văn phòng mỏng nhẹ, Lập trình (Code/Đa nhiệm), Thiết kế đồ họa hay Chơi game?\n"
                    + "2. **Tầm ngân sách dự kiến**: Dưới 15 triệu, 15 – 25 triệu, hay trên 25 triệu?";
        }
        if ("PHONE".equals(type)) {
            if (hasBudget && !hasUseCase) {
                return "Trong tầm giá **" + budgetText + "**, bạn ưu tiên Điện thoại mạnh về **Chụp ảnh/Quay video, Chơi game cấu hình cao, hay Pin trâu & Màn đẹp** (iPhone / Samsung / Xiaomi)?";
            }
            if (hasUseCase && !hasBudget) {
                return "Để phục vụ nhu cầu **" + formatUseCasesVi(state.useCases()) + "**, bạn dự kiến ngân sách khoảng bao nhiêu (Dưới 10 triệu, 10 – 20 triệu, hay Flagship trên 20 triệu)?";
            }
            return "Bạn đang tìm **Điện thoại** theo tiêu chí nào?\n"
                    + "1. **Ưu tiên sử dụng**: Chụp ảnh đẹp, Chơi game mượt, hay Pin trâu công việc?\n"
                    + "2. **Ngân sách dự kiến**: Dưới 10 triệu, 10 – 20 triệu hay trên 20 triệu?";
        }
        if ("AUDIO".equals(type)) {
            return "Để mình đề xuất mẫu **Tai nghe / Thiết bị âm thanh** chi tiết nhất, bạn cho mình biết:\n"
                    + "1. **Kiểu tai nghe & Nhu cầu**: Chụp tai chống ồn ANC đi làm, Tai nghe kiểm âm Studio/Planar, hay True Wireless nhỏ gọn?\n"
                    + "2. **Tầm ngân sách**: Dưới 3 triệu, 3 – 8 triệu hay cao cấp trên 8 triệu?";
        }
        if ("WATCH".equals(type)) {
            return "Để mình chọn mẫu **Đồng hồ** chi tiết cho bạn, bạn ưu tiên:\n"
                    + "1. **Phong cách & Máy**: Đồng hồ cơ Automatic lộ cơ, Chronograph thể thao, hay Dress Watch lịch lãm công sở?\n"
                    + "2. **Tầm ngân sách**: Dưới 5 triệu, 5 – 15 triệu hay dòng sưu tầm cao cấp?";
        }
        if ("KEYBOARD".equals(type)) {
            return "Để mình gợi ý đúng mẫu **Bàn phím cơ** chi tiết (layout, loại switch, kết nối), bạn cho mình biết:\n"
                    + "1. **Nhu cầu chính**: Gõ code/văn phòng êm ái (Switch Silent/Tactile), Công thái học ErgoSplit, hay Chơi game tốc độ cao?\n"
                    + "2. **Ngân sách**: Dưới 2 triệu, 2 – 4 triệu hay Custom cao cấp?";
        }
        return "Chào bạn! Mình là **Trợ lý Tư vấn Mua sắm AI của NEXUS**. Bạn đang muốn tìm mua sản phẩm gì (VD: *Laptop, Điện thoại, Tai nghe, Đồng hồ cơ, Bàn phím cơ...*)? Hãy chia sẻ nhu cầu sử dụng và ngân sách để mình đề xuất các mẫu sản phẩm chi tiết nhất nhé!";
    }

    static List<String> buildClarificationOptions(RequirementStateDto state) {
        String type = state != null ? state.productType() : null;
        boolean hasBudget = state != null && (state.maxPrice() != null || state.minPrice() != null);
        boolean hasUseCase = state != null && state.useCases() != null && !state.useCases().isEmpty();

        if ("LAPTOP".equals(type)) {
            if (hasBudget && !hasUseCase) {
                return List.of(
                        "Văn phòng / Học tập mỏng nhẹ, pin lâu",
                        "Lập trình / Đa nhiệm cần RAM 16GB",
                        "Chơi game / Đồ họa có card rời",
                        "Ưu tiên MacBook / Màn hình đẹp"
                );
            }
            if (hasUseCase && !hasBudget) {
                return List.of(
                        "Ngân sách dưới 15 triệu",
                        "Ngân sách từ 15 - 25 triệu",
                        "Ngân sách từ 25 - 35 triệu",
                        "Cao cấp trên 35 triệu"
                );
            }
            return List.of(
                    "Văn phòng / Học tập dưới 15 triệu",
                    "Lập trình / Đa nhiệm từ 15 - 25 triệu",
                    "Laptop Gaming mạnh tầm 25 triệu",
                    "Đồ họa / Kỹ thuật cao cấp trên 25 triệu"
            );
        }
        if ("PHONE".equals(type)) {
            return List.of(
                    "Điện thoại văn phòng / pin trâu dưới 10 triệu",
                    "iPhone / Flagship chụp ảnh đẹp 10 - 20 triệu",
                    "Điện thoại chơi game cấu hình mạnh tầm 15 triệu"
            );
        }
        if ("AUDIO".equals(type)) {
            return List.of(
                    "Tai nghe chống ồn ANC dưới 5 triệu",
                    "Tai nghe Studio Planar từ 5 - 10 triệu",
                    "Tai nghe Audiophile nghe nhạc Hi-Res cao cấp"
            );
        }
        if ("WATCH".equals(type)) {
            return List.of(
                    "Đồng hồ cơ Automatic công sở dưới 5 triệu",
                    "Đồng hồ cơ Chronograph thể thao 5 - 15 triệu",
                    "Đồng hồ sưu tầm Vintage cao cấp"
            );
        }
        if ("KEYBOARD".equals(type)) {
            return List.of(
                    "Bàn phím cơ ErgoSplit lập trình dưới 4 triệu",
                    "Bàn phím cơ không dây switch êm văn phòng 2 - 4 triệu",
                    "Bàn phím cơ Gaming Rapid Trigger tầm 3 triệu"
            );
        }
        return List.of(
                "Tôi muốn mua Laptop",
                "Tìm Tai nghe Studio / Chống ồn",
                "Tìm Đồng hồ cơ Chronograph",
                "Tìm Bàn phím cơ Custom"
        );
    }

    static List<String> buildRefinementOptions(RequirementStateDto state) {
        String type = state != null ? state.productType() : null;
        if ("LAPTOP".equals(type)) {
            return List.of(
                    "Ưu tiên máy mỏng nhẹ dưới 1.5kg, pin trâu",
                    "Ưu tiên hãng ASUS / Lenovo ThinkPad bền bỉ",
                    "Nâng ngân sách lên 20 - 25 triệu cấu hình cao hơn",
                    "Chỉ xem máy Mới 100% (NEW)"
            );
        }
        String base = type != null ? PRODUCT_TYPE_DEFAULT_QUERY.getOrDefault(type, "Sản phẩm") : "Sản phẩm";
        return List.of(
                base + " giá dưới 15 triệu",
                base + " tình trạng Mới (NEW)",
                base + " thương hiệu cao cấp",
                "Tư vấn thêm tiêu chí khác"
        );
    }

    private ValidatedSearchQueryDto toValidatedSearchQuery(RequirementStateDto state) {
        if (state == null) {
            return new ValidatedSearchQueryDto(null, null, null, null, null, null, null, "relevance");
        }
        BigDecimal min = (state.minPrice() != null && state.minPrice().compareTo(BigDecimal.ZERO) >= 0)
                ? state.minPrice()
                : null;
        BigDecimal max = (state.maxPrice() != null && state.maxPrice().compareTo(BigDecimal.ZERO) >= 0)
                ? state.maxPrice()
                : null;
        if (min != null && max != null && min.compareTo(max) > 0) {
            BigDecimal tmp = min;
            min = max;
            max = tmp;
        }
        String validCondition = null;
        if (state.condition() != null) {
            try {
                validCondition = ProductCondition.valueOf(state.condition().trim().toUpperCase(Locale.ROOT)).name();
            } catch (IllegalArgumentException ignored) {
            }
        }
        String q = state.keywords();
        if (q != null && q.length() > 200) {
            q = q.substring(0, 200).trim();
        }
        return new ValidatedSearchQueryDto(
                q,
                state.categoryId(),
                min,
                max,
                validCondition,
                state.brand(),
                state.isAuction(),
                "relevance"
        );
    }

    /**
     * Executes authoritative search on PostgreSQL AND strictly filters every returned item
     * against the user's product domain so unrelated items (like clothes/t-shirts when searching for a laptop)
     * NEVER leak into the response.
     */
    private List<ProductCardResponse> executeAuthoritativeSearch(
            ValidatedSearchQueryDto validatedQuery,
            RequirementStateDto state
    ) {
        ProductCondition cond = validatedQuery.condition() != null
                ? ProductCondition.valueOf(validatedQuery.condition())
                : null;

        // 1. Primary strict search using validated criteria
        SearchProductQuery primaryQuery = new SearchProductQuery(
                validatedQuery.q(),
                validatedQuery.categoryId(),
                validatedQuery.minPrice(),
                validatedQuery.maxPrice(),
                cond,
                validatedQuery.isAuction(),
                validatedQuery.brand(),
                null,
                "relevance",
                1,
                8
        );
        List<ProductCardResponse> items = filterStrictlyByDomain(safeSearch(primaryQuery), state);
        if (!items.isEmpty()) {
            return items;
        }

        // 2. Relaxed search within the SAME product domain (base productType keyword or brand, keeping budget)
        String domainKeyword = state != null && state.productType() != null
                ? PRODUCT_TYPE_DEFAULT_QUERY.get(state.productType())
                : validatedQuery.q();
        if (domainKeyword != null && !domainKeyword.isBlank()) {
            SearchProductQuery domainWithBudgetQuery = new SearchProductQuery(
                    domainKeyword,
                    validatedQuery.categoryId(),
                    validatedQuery.minPrice(),
                    validatedQuery.maxPrice(),
                    cond,
                    validatedQuery.isAuction(),
                    null,
                    null,
                    "relevance",
                    1,
                    8
            );
            items = filterStrictlyByDomain(safeSearch(domainWithBudgetQuery), state);
            if (!items.isEmpty()) {
                return items;
            }

            // 3. Same product domain without strict budget ceiling (e.g. if all laptops in DB are > 15M, still only show laptops, NEVER clothes!)
            SearchProductQuery domainOnlyQuery = new SearchProductQuery(
                    domainKeyword,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    "relevance",
                    1,
                    6
            );
            items = filterStrictlyByDomain(safeSearch(domainOnlyQuery), state);
        }
        return items;
    }

    static List<ProductCardResponse> filterStrictlyByDomain(
            List<ProductCardResponse> candidates,
            RequirementStateDto state
    ) {
        if (candidates == null || candidates.isEmpty()) {
            return List.of();
        }
        if (state == null || (state.productType() == null && (state.keywords() == null || state.keywords().isBlank()))) {
            return candidates;
        }
        String productType = state.productType();
        String domainRegex = productType != null ? PRODUCT_TYPE_KEYWORDS.get(productType) : null;
        Pattern pattern = domainRegex != null ? Pattern.compile("\\b(" + domainRegex + ")\\b") : null;
        String keywordAscii = toAsciiLower(state.keywords());

        List<ProductCardResponse> filtered = new ArrayList<>();
        for (ProductCardResponse item : candidates) {
            if (item == null) continue;
            String combined = toAsciiLower(
                    (item.name() != null ? item.name() : "") + " "
                    + (item.description() != null ? item.description() : "") + " "
                    + (item.category() != null && item.category().name() != null ? item.category().name() : "")
            );
            if (pattern != null) {
                if (pattern.matcher(combined).find()) {
                    filtered.add(item);
                }
            } else if (!keywordAscii.isEmpty()) {
                String[] tokens = keywordAscii.split("\\s+");
                boolean tokenMatched = false;
                for (String token : tokens) {
                    if (token.length() >= 2 && combined.contains(token)) {
                        tokenMatched = true;
                        break;
                    }
                }
                if (tokenMatched) {
                    filtered.add(item);
                }
            } else {
                filtered.add(item);
            }
        }
        return filtered;
    }

    private List<ProductCardResponse> safeSearch(SearchProductQuery query) {
        try {
            ProductListEnvelope envelope = searchService.searchProducts(query);
            if (envelope != null && envelope.data() != null && envelope.data().items() != null) {
                return envelope.data().items();
            }
        } catch (Exception ex) {
            log.warn("SearchService query execution warning in AI assistant: {}", ex.getMessage());
        }
        return List.of();
    }

    private List<ProductCardResponse> fetchRelatedProducts(
            List<ProductCardResponse> matchedProducts,
            RequirementStateDto state
    ) {
        if (matchedProducts == null || matchedProducts.isEmpty()) {
            return List.of();
        }
        UUID anchorId = matchedProducts.get(0).id();
        if (anchorId == null) {
            return List.of();
        }
        Set<UUID> existingIds = new LinkedHashSet<>();
        matchedProducts.forEach(p -> {
            if (p.id() != null) existingIds.add(p.id());
        });

        List<ProductCardResponse> related = new ArrayList<>();
        try {
            for (ProductCardResponse p : filterStrictlyByDomain(searchService.getSimilarProducts(anchorId, 4), state)) {
                if (p != null && p.id() != null && existingIds.add(p.id())) {
                    related.add(p);
                }
            }
            for (ProductCardResponse p : filterStrictlyByDomain(searchService.getCompatibleProducts(anchorId, 3), state)) {
                if (p != null && p.id() != null && existingIds.add(p.id()) && related.size() < 6) {
                    related.add(p);
                }
            }
        } catch (Exception ex) {
            log.debug("Could not fetch related products for anchor {}: {}", anchorId, ex.getMessage());
        }
        return related;
    }

    /**
     * Builds specific, detailed product model recommendations with technical specs, estimated price,
     * and personalized reasoning matching the user's criteria.
     */
    static List<DetailedRecommendationDto> buildDetailedRecommendations(
            RequirementStateDto state,
            List<ProductCardResponse> matchedProducts,
            GeminiDecision geminiDecision
    ) {
        List<DetailedRecommendationDto> recommendations = new ArrayList<>();
        Set<String> seenModels = new LinkedHashSet<>();
        UUID categoryId = state != null ? state.categoryId() : null;
        BigDecimal minPrice = state != null ? state.minPrice() : null;
        BigDecimal maxPrice = state != null ? state.maxPrice() : null;

        // 1. First, include any domain-verified products actually available on the marketplace
        if (matchedProducts != null) {
            for (ProductCardResponse prod : matchedProducts) {
                if (prod == null || prod.name() == null || prod.name().isBlank()) continue;
                if (recommendations.size() >= 2) break;
                String name = prod.name().trim();
                if (seenModels.add(name.toLowerCase(Locale.ROOT))) {
                    String priceStr = prod.displayPrice() != null
                            ? formatShortVnd(prod.displayPrice())
                            : "Đang mở bán";
                    String specs = (prod.description() != null && !prod.description().isBlank())
                            ? prod.description().trim()
                            : ("Tình trạng: " + (prod.condition() != null ? prod.condition().name() : "NEW")
                                    + (prod.category() != null && prod.category().name() != null ? " • " + prod.category().name() : ""));
                    recommendations.add(new DetailedRecommendationDto(
                            name,
                            name,
                            specs,
                            "Sản phẩm đang có sẵn trực tiếp trên sàn NEXUS, khớp với tiêu chí tìm kiếm của bạn.",
                            priceStr,
                            "Có sẵn trên sàn",
                            prod.category() != null ? prod.category().id() : categoryId,
                            minPrice,
                            maxPrice,
                            prod.id()
                    ));
                }
            }
        }

        // 2. Second, include Gemini 2.5 Flash's tailored detailed model recommendations if available
        if (geminiDecision != null && geminiDecision.detailedRecommendations() != null) {
            for (DetailedRecommendationDto gemRec : geminiDecision.detailedRecommendations()) {
                if (gemRec == null || gemRec.modelName() == null || gemRec.modelName().isBlank()) continue;
                if (recommendations.size() >= 4) break;
                if (seenModels.add(gemRec.modelName().trim().toLowerCase(Locale.ROOT))) {
                    recommendations.add(new DetailedRecommendationDto(
                            gemRec.modelName().trim(),
                            (gemRec.searchKeyword() != null && !gemRec.searchKeyword().isBlank())
                                    ? gemRec.searchKeyword().trim()
                                    : gemRec.modelName().trim(),
                            gemRec.keySpecs(),
                            gemRec.matchReason(),
                            gemRec.estimatedPrice(),
                            gemRec.badge() != null ? gemRec.badge() : "AI Đề xuất chi tiết",
                            categoryId,
                            minPrice,
                            maxPrice,
                            null
                    ));
                }
            }
        }

        // 3. Third, fill with curated expert model recommendations tailored to productType, useCases, and budget tier
        List<DetailedRecommendationDto> curated = buildCuratedDetailedModels(state);
        for (DetailedRecommendationDto rec : curated) {
            if (recommendations.size() >= 4) break;
            if (seenModels.add(rec.modelName().toLowerCase(Locale.ROOT))) {
                recommendations.add(rec);
            }
        }

        return recommendations;
    }

    private static List<DetailedRecommendationDto> buildCuratedDetailedModels(RequirementStateDto state) {
        if (state == null) return List.of();
        String type = state.productType();
        List<String> useCases = state.useCases() != null ? state.useCases() : List.of();
        UUID categoryId = state.categoryId();
        BigDecimal minPrice = state.minPrice();
        BigDecimal maxPrice = state.maxPrice();
        long budgetMillions = maxPrice != null ? maxPrice.longValue() / 1_000_000L : 20L;

        List<DetailedRecommendationDto> list = new ArrayList<>();

        if ("LAPTOP".equals(type)) {
            if (useCases.contains("GAMING") || useCases.contains("DESIGN")) {
                if (budgetMillions <= 18) {
                    list.add(new DetailedRecommendationDto(
                            "ASUS TUF Gaming F15 FX506HF (Core i5-11400H / RTX 2050 4GB / RAM 16GB / 512GB SSD / 144Hz)",
                            "ASUS TUF Gaming F15",
                            "Intel Core i5-11400H • GPU RTX 2050 4GB • RAM 16GB • Màn 15.6\" FHD 144Hz • Tản nhiệt kép",
                            "Mẫu Laptop Gaming có card rời RTX đáng mua nhất tầm giá ~15-17 triệu, chiến mượt Valorant, LOL, CS2, FIFA và chỉnh sửa ảnh/video.",
                            "~15.490.000 ₫",
                            "Top 1 Gaming tầm 15tr",
                            categoryId, minPrice, maxPrice, null
                    ));
                    list.add(new DetailedRecommendationDto(
                            "Acer Nitro 5 Tiger AN515 (Core i5-12450H / RTX 3050 4GB / RAM 16GB / 512GB SSD / 144Hz)",
                            "Acer Nitro 5",
                            "Intel Core i5-12450H (8 nhân) • GPU RTX 3050 • RAM 16GB • Màn 15.6\" 144Hz • NitroSense",
                            "Hiệu năng CPU Gen 12 kết hợp RTX 3050 cực khỏe cho cả chơi game lẫn dựng video Premiere, phần mềm đồ họa.",
                            "~16.990.000 ₫",
                            "Cấu hình/Giá tốt nhất",
                            categoryId, minPrice, maxPrice, null
                    ));
                    list.add(new DetailedRecommendationDto(
                            "Lenovo IdeaPad Gaming 3 15ARH7 (Ryzen 5 7535HS / RTX 2050 / RAM 16GB / 512GB SSD)",
                            "Lenovo IdeaPad Gaming 3",
                            "AMD Ryzen 5 7535HS • GPU RTX 2050 • RAM 16GB DDR5 • Bàn phím hành trình sâu",
                            "Máy chạy mát, bàn phím gõ cực sướng cho bạn vừa chơi game vừa học tập/gõ code.",
                            "~15.290.000 ₫",
                            "Tản nhiệt mát & Bền",
                            categoryId, minPrice, maxPrice, null
                    ));
                } else if (budgetMillions <= 27) {
                    list.add(new DetailedRecommendationDto(
                            "Lenovo LOQ 15IRX9 (Core i5-13450HX / RTX 4050 6GB / RAM 16GB DDR5 / 512GB SSD / 100% sRGB)",
                            "Lenovo LOQ 15",
                            "Core i5-13450HX (10 nhân) • RTX 4050 6GB (TGP 105W) • RAM 16GB DDR5 • Màn 15.6\" 144Hz 100% sRGB",
                            "Vua phân khúc 20–25 triệu: màn hình 100% sRGB chuẩn màu đồ họa, card RTX 4050 hỗ trợ DLSS 3 chiến mượt mọi game AAA.",
                            "~22.990.000 ₫",
                            "Đáng mua nhất 20-25tr",
                            categoryId, minPrice, maxPrice, null
                    ));
                    list.add(new DetailedRecommendationDto(
                            "ASUS ROG Strix G16 G614JU (Core i5-13450HX / RTX 4050 6GB / RAM 16GB / 512GB SSD / 16\" 165Hz)",
                            "ASUS ROG Strix G16",
                            "Core i5-13450HX • RTX 4050 6GB • Tản nhiệt 3 quạt Tri-Fan • Màn 16\" FHD+ 165Hz 100% sRGB",
                            "Dòng ROG cao cấp với hệ thống tản nhiệt 3 quạt cực mát khi chiến game nặng hoặc render 3D liên tục.",
                            "~24.990.000 ₫",
                            "Tản nhiệt 3 quạt cao cấp",
                            categoryId, minPrice, maxPrice, null
                    ));
                    list.add(new DetailedRecommendationDto(
                            "Acer Nitro V ANV15-51 (Core i7-13620H / RTX 4050 6GB / RAM 16GB / 512GB SSD)",
                            "Acer Nitro V",
                            "Intel Core i7-13620H (10 nhân 16 luồng) • RTX 4050 6GB • RAM 16GB DDR5 • 144Hz",
                            "Sở hữu chip Core i7 Gen 13 mạnh mẽ kết hợp RTX 4050 trong tầm giá dưới 25 triệu.",
                            "~23.490.000 ₫",
                            "Chip Core i7 mạnh mẽ",
                            categoryId, minPrice, maxPrice, null
                    ));
                } else {
                    list.add(new DetailedRecommendationDto(
                            "Lenovo Legion Slim 5 16AHP9 (Ryzen 7 8845HS / RTX 4060 8GB / RAM 16GB / 16\" 2.5K 165Hz)",
                            "Lenovo Legion 5",
                            "Ryzen 7 8845HS AI • RTX 4060 8GB (140W) • Màn 16\" WQXGA 2.5K 165Hz 100% sRGB • 512GB SSD",
                            "Chuẩn mực Laptop Gaming & Đồ họa cao cấp: màn 2.5K siêu nét, RTX 4060 8GB VRAM cân mọi tựa game AAA và dựng phim 4K.",
                            "~31.990.000 ₫",
                            "Flagship Gaming & Đồ họa",
                            categoryId, minPrice, maxPrice, null
                    ));
                    list.add(new DetailedRecommendationDto(
                            "ASUS ROG Zephyrus G16 GU603 (Core i7-13620H / RTX 4060 8GB / RAM 16GB / Mỏng nhẹ 2.0kg)",
                            "ASUS ROG Zephyrus G16",
                            "Core i7-13620H • RTX 4060 8GB • Màn 16\" Nebula 165Hz • Vỏ kim loại mỏng nhẹ 2.0kg",
                            "Thiết kế sang trọng, mỏng nhẹ dễ mang đi làm nhưng vẫn mang sức mạnh RTX 4060 8GB.",
                            "~33.490.000 ₫",
                            "Mỏng nhẹ • Hiệu năng đỉnh",
                            categoryId, minPrice, maxPrice, null
                    ));
                }
            } else if (useCases.contains("CODING")) {
                list.add(new DetailedRecommendationDto(
                        "Lenovo ThinkPad T14 Gen 4 (Core i5-1340P / RAM 16GB / SSD 512GB / Màn 14\" WUXGA IPS)",
                        "Laptop ThinkPad T14",
                        "Intel Core i5-1340P (12 nhân) • RAM 16GB (nâng cấp được) • SSD 512GB • Bàn phím ThinkPad huyền thoại • 1.36kg",
                        "Dòng máy chuẩn mực nhất cho Lập trình viên: bàn phím gõ code cả ngày không mỏi, chạy Docker/IDE mượt, tương thích Linux & Windows hoàn hảo.",
                        budgetMillions <= 16 ? "~14.990.000 ₫ (Like New)" : "~21.500.000 ₫",
                        "Top 1 cho Lập trình viên",
                        categoryId, minPrice, maxPrice, null
                ));
                list.add(new DetailedRecommendationDto(
                        "MacBook Air M2 13.6\" (Chip Apple M2 / RAM 16GB / SSD 256GB / Pin 15-18 tiếng)",
                        "MacBook Air M2",
                        "Apple M2 8-Core • RAM 16GB Unified • Màn Liquid Retina • Pin 18 giờ • Nặng 1.24kg",
                        "Lựa chọn hàng đầu cho Web/Mobile Dev (iOS/React/Node.js): máy hoàn toàn không ồn, pin dùng cả ngày không cần sạc.",
                        "~22.490.000 ₫",
                        "Pin cả ngày • Mượt & Êm",
                        categoryId, minPrice, maxPrice, null
                ));
                list.add(new DetailedRecommendationDto(
                        "Dell Inspiron 14 Plus 7430 (Core i7-13620H / RAM 16GB LPDDR5 / SSD 1TB / Màn 2.5K)",
                        "Dell Inspiron 14 Plus",
                        "Core i7-13620H dòng H • RAM 16GB • SSD 1TB rộng rãi • Màn 14\" 2.5K 16:10 hiển thị nhiều dòng code",
                        "Chip dòng H hiệu năng cao giúp build project nhanh, tỷ lệ màn hình 16:10 tối ưu cho VS Code / IntelliJ.",
                        "~19.990.000 ₫",
                        "Màn 2.5K 16:10 • SSD 1TB",
                        categoryId, minPrice, maxPrice, null
                ));
            } else {
                // Default / OFFICE / Student (including <= 15M budget)
                list.add(new DetailedRecommendationDto(
                        "ASUS Vivobook 15 X1504ZA (Intel Core i5-1235U / RAM 16GB / SSD 512GB / Màn 15.6\" FHD)",
                        "ASUS Vivobook 15",
                        "Intel Core i5-1235U (10 nhân) • RAM 16GB đa nhiệm • SSD 512GB NVMe • Bản lề mở 180° • Nặng 1.7kg",
                        "Cấu hình RAM 16GB tốt nhất dưới 15 triệu cho Văn phòng & Sinh viên: mở cùng lúc 30 tab Chrome, Word, Excel nặng hoàn toàn mượt mà.",
                        "~13.890.000 ₫",
                        "Top 1 Văn phòng dưới 15tr",
                        categoryId, minPrice, maxPrice, null
                ));
                list.add(new DetailedRecommendationDto(
                        "Lenovo IdeaPad Slim 5 14IAH8 (Core i5-12450H / RAM 16GB / SSD 512GB / Màn 14\" 100% sRGB)",
                        "Lenovo IdeaPad Slim 5",
                        "Core i5-12450H hiệu năng cao • RAM 16GB LPDDR5 • Vỏ kim loại mỏng nhẹ 1.46kg • Màn 14\" FHD+ 16:10",
                        "Thiết kế vỏ kim loại sang trọng, nhẹ 1.46kg cực tiện bỏ balo đi học/đi làm mỗi ngày, bàn phím Lenovo gõ cực êm.",
                        "~14.490.000 ₫",
                        "Vỏ kim loại • Mỏng nhẹ 1.46kg",
                        categoryId, minPrice, maxPrice, null
                ));
                list.add(new DetailedRecommendationDto(
                        "Dell Inspiron 15 3520 (Core i5-1235U / RAM 16GB / SSD 512GB / Màn 15.6\" 120Hz)",
                        "Dell Inspiron 15 3520",
                        "Core i5-1235U • RAM 16GB • SSD 512GB • Màn hình 15.6\" tần số quét 120Hz • Bàn phím số Fullsize",
                        "Độ bền trứ danh của Dell, màn hình 120Hz cuộn trang cực mượt chống mỏi mắt và có cụm phím số tiện nhập liệu kế toán/Excel.",
                        "~14.290.000 ₫",
                        "Siêu bền • Màn 120Hz mượt",
                        categoryId, minPrice, maxPrice, null
                ));
                list.add(new DetailedRecommendationDto(
                        "MacBook Air M1 13.3\" (Chip Apple M1 / 8GB / 256GB SSD / Màn Retina 2K)",
                        "MacBook Air M1",
                        "Chip Apple M1 • Màn hình Retina 2560x1600 sắc nét • Pin thực tế 12–15 tiếng • Vỏ nhôm nguyên khối 1.29kg",
                        "Nếu bạn ưu tiên gọn nhẹ tuyệt đối (1.29kg), màn hình Retina siêu nét và pin dùng cả ngày không cần mang sạc.",
                        "~14.500.000 ₫",
                        "Pin 15 tiếng • Siêu gọn 1.29kg",
                        categoryId, minPrice, maxPrice, null
                ));
            }
        } else if ("PHONE".equals(type)) {
            list.add(new DetailedRecommendationDto(
                    "iPhone 13 128GB Chính hãng VN/A (Chip A15 Bionic / Màn Super Retina XDR OLED 6.1\")",
                    "iPhone 13",
                    "Apple A15 Bionic • Camera kép 12MP chống rung Sensor-shift • OLED 6.1\" • Kháng nước IP68",
                    "Quay video và chụp ảnh ổn định nhất tầm giá, hiệu năng mượt mà lâu dài 4-5 năm.",
                    "~13.490.000 ₫",
                    "Bán chạy nhất • Quay chụp đẹp",
                    categoryId, minPrice, maxPrice, null
            ));
            list.add(new DetailedRecommendationDto(
                    "Samsung Galaxy S23 FE 5G (8GB / 128GB / Màn Dynamic AMOLED 2X 120Hz / Galaxy AI)",
                    "Samsung Galaxy S23",
                    "Dynamic AMOLED 2X 120Hz • Bộ 3 Camera 50MP Zoom quang 3x • Tích hợp Galaxy AI • Pin 4500mAh",
                    "Màn hình 120Hz rực rỡ, hỗ trợ đầy đủ tính năng Galaxy AI dịch thuật và chỉnh ảnh thông minh.",
                    "~11.990.000 ₫",
                    "Màn 120Hz • Galaxy AI",
                    categoryId, minPrice, maxPrice, null
            ));
            list.add(new DetailedRecommendationDto(
                    "Xiaomi 13T 5G (RAM 12GB / 256GB / Ống kính Leica / Màn AMOLED 144Hz / Sạc 67W)",
                    "Xiaomi 13T",
                    "Dimensity 8200-Ultra • Hệ thống camera Leica • RAM 12GB / 256GB • Sạc nhanh 67W (42 phút đầy 100%)",
                    "Cấu hình vượt trội với 12GB RAM chơi game cực mượt cùng chất ảnh Leica nghệ thuật.",
                    "~10.990.000 ₫",
                    "Cấu hình khủng • Camera Leica",
                    categoryId, minPrice, maxPrice, null
            ));
        } else if ("AUDIO".equals(type)) {
            list.add(new DetailedRecommendationDto(
                    "Sony WH-1000XM5 Wireless Noise Cancelling (8 Micro chống ồn ANC / Pin 30 giờ / Hi-Res LDAC)",
                    "Sony WH-1000XM5",
                    "Chống ồn chủ động ANC đa micro • Driver 30mm Carbon • LDAC Hi-Res • Pin 30 giờ • Đàm thoại AI",
                    "Đỉnh cao chống ồn chủ động cho dân văn phòng & hay di chuyển, đeo êm cả ngày không đau tai.",
                    "~6.490.000 ₫",
                    "Vua chống ồn ANC",
                    categoryId, minPrice, maxPrice, null
            ));
            list.add(new DetailedRecommendationDto(
                    "Audeze MM-500 / Studio Planar Magnetic Headphones (Màng loa từ phẳng Planar 90mm)",
                    "Planar Headphones",
                    "Driver Planar Magnetic 90mm • Nam châm Fluxor Neodymium • Dải tần 5Hz - 50kHz • Chuẩn Mastering Studio",
                    "Âm trường rộng mở và độ chi tiết chuẩn phòng thu chuyên nghiệp cho Audiophile & Producer.",
                    "~8.500.000 ₫",
                    "Chuẩn Studio Planar",
                    categoryId, minPrice, maxPrice, null
            ));
        } else if ("WATCH".equals(type)) {
            list.add(new DetailedRecommendationDto(
                    "Seiko 5 Sports Automatic SRPD51K1 (Máy cơ 4R36 24 chân kính / Trữ cót 41 giờ / Chống nước 100M)",
                    "Seiko 5 Automatic",
                    "Bộ máy Automatic In-house 4R36 • Lên cót tay & Hacking Stop • Kính Hardlex • Lộ đáy xuyên thấu",
                    "Mẫu đồng hồ cơ Nhật Bản bền bỉ, nam tính, dễ phối đồ cả đi làm lẫn đi chơi.",
                    "~4.890.000 ₫",
                    "Đồng hồ cơ quốc dân",
                    categoryId, minPrice, maxPrice, null
            ));
            list.add(new DetailedRecommendationDto(
                    "Chrono 1968 Vintage Valjoux 72 Mechanical Chronograph (Máy cơ lên dây Thụy Sĩ / Vỏ thép 38mm)",
                    "Chrono Mechanical Watch",
                    "Bộ máy cơ Chronograph Valjoux 72 • Mặt số Panda cổ điển • Size 38mm chuẩn cổ tay Á Đông",
                    "Tuyệt phẩm đồng hồ cơ Chronograph phong cách cổ điển dành cho người yêu thích sưu tầm.",
                    "~12.500.000 ₫",
                    "Sưu tầm Vintage",
                    categoryId, minPrice, maxPrice, null
            ));
        } else if ("KEYBOARD".equals(type)) {
            list.add(new DetailedRecommendationDto(
                    "Keychron Q1 Pro QMK/VIA Wireless Custom (Khung nhôm CNC nguyên khối / Gasket Mount / 3 Mode)",
                    "Keychron Q1 Pro",
                    "Full CNC Aluminum • Cấu trúc Gasket Mount êm ái • Hot-swap 5 pin • Bluetooth 5.1 & Type-C • QMK/VIA",
                    "Trải nghiệm gõ đầm tay, âm thanh thocky cao cấp và khả năng keymap tự do qua VIA cho lập trình viên.",
                    "~4.290.000 ₫",
                    "Custom Nhôm CNC đỉnh nhất",
                    categoryId, minPrice, maxPrice, null
            ));
            list.add(new DetailedRecommendationDto(
                    "ErgoSplit Mechanical Pro Hot-Swap (Bàn phím chia đôi công thái học / Kailh Box Silent)",
                    "ErgoSplit Mechanical Keyboard",
                    "Thiết kế tách đôi Ergonomic • Giảm đau cổ tay khi code lâu • Hot-swap • RGB Per-key",
                    "Giải pháp công thái học tối ưu bảo vệ cổ tay và vai gáy khi gõ phím liên tục 8–10 tiếng/ngày.",
                    "~3.490.000 ₫",
                    "Công thái học cho Dev",
                    categoryId, minPrice, maxPrice, null
            ));
        }

        return list;
    }

    static List<SuggestedSearchItemDto> buildSuggestedSearches(
            RequirementStateDto state,
            List<DetailedRecommendationDto> detailedRecommendations,
            List<ProductCardResponse> matchedProducts
    ) {
        List<SuggestedSearchItemDto> suggestions = new ArrayList<>();
        Set<String> seenQueries = new LinkedHashSet<>();

        BigDecimal minPrice = state != null ? state.minPrice() : null;
        BigDecimal maxPrice = state != null ? state.maxPrice() : null;
        String condition = state != null ? state.condition() : null;
        UUID categoryId = state != null ? state.categoryId() : null;
        String budgetBadge = formatBudgetBadge(minPrice, maxPrice);

        // 1. Add specific detailed model keywords first so user can search exact recommended models
        if (detailedRecommendations != null) {
            for (DetailedRecommendationDto rec : detailedRecommendations) {
                if (rec == null || rec.searchKeyword() == null || rec.searchKeyword().isBlank()) continue;
                if (suggestions.size() >= 5) break;
                String q = rec.searchKeyword().trim();
                if (seenQueries.add(q.toLowerCase(Locale.ROOT))) {
                    suggestions.add(new SuggestedSearchItemDto(
                            rec.modelName(),
                            q,
                            categoryId,
                            minPrice,
                            maxPrice,
                            condition,
                            rec.estimatedPrice() != null ? rec.estimatedPrice() : rec.badge()
                    ));
                }
            }
        }

        // 2. Add primary synthesized search query
        if (state != null && state.keywords() != null && !state.keywords().isBlank()) {
            String q = state.keywords().trim();
            if (seenQueries.add(q.toLowerCase(Locale.ROOT)) && suggestions.size() < 6) {
                suggestions.add(new SuggestedSearchItemDto(
                        q + (budgetBadge != null ? " (" + budgetBadge + ")" : ""),
                        q,
                        categoryId,
                        minPrice,
                        maxPrice,
                        condition,
                        budgetBadge != null ? budgetBadge : "Tất cả mẫu phù hợp"
                ));
            }
        }

        // 3. Add strictly domain-verified matched products from DB
        if (matchedProducts != null) {
            for (ProductCardResponse p : matchedProducts) {
                if (p != null && p.name() != null && !p.name().isBlank() && suggestions.size() < 6) {
                    String name = p.name().trim();
                    if (seenQueries.add(name.toLowerCase(Locale.ROOT))) {
                        suggestions.add(new SuggestedSearchItemDto(
                                name,
                                name,
                                p.category() != null ? p.category().id() : categoryId,
                                null,
                                null,
                                p.condition() != null ? p.condition().name() : condition,
                                "Có sẵn trên sàn"
                        ));
                    }
                }
            }
        }

        return suggestions;
    }

    private static String buildDetailedConsultativeReply(
            RequirementStateDto state,
            List<DetailedRecommendationDto> detailedRecommendations,
            List<ProductCardResponse> matchedProducts
    ) {
        String target = (state != null && state.keywords() != null && !state.keywords().isBlank())
                ? state.keywords()
                : "sản phẩm";
        String useCaseVi = state != null ? formatUseCasesVi(state.useCases()) : null;
        String budgetNote = formatBudgetBadge(
                state != null ? state.minPrice() : null,
                state != null ? state.maxPrice() : null
        );

        StringBuilder sb = new StringBuilder();
        sb.append("Dựa trên các tiêu chí bạn đã chọn (**").append(target).append("**");
        if (useCaseVi != null && !useCaseVi.isBlank()) {
            sb.append(" • Nhu cầu: **").append(useCaseVi).append("**");
        }
        if (budgetNote != null) {
            sb.append(" • Ngân sách: **").append(budgetNote).append("**");
        }
        if (state != null && state.brand() != null) {
            sb.append(" • Hãng: **").append(state.brand()).append("**");
        }
        sb.append("), mình đề xuất **").append(detailedRecommendations.size())
                .append(" mẫu máy chi tiết** phù hợp nhất bên dưới:\n\n");

        int idx = 1;
        for (DetailedRecommendationDto rec : detailedRecommendations) {
            sb.append(idx++).append(". **").append(rec.modelName()).append("** (").append(rec.estimatedPrice()).append(")\n")
                    .append("   • *Cấu hình*: ").append(rec.keySpecs()).append("\n")
                    .append("   • *Đánh giá AI*: ").append(rec.matchReason()).append("\n");
        }

        if (matchedProducts != null && !matchedProducts.isEmpty()) {
            sb.append("\n👉 Trên sàn hiện có **").append(matchedProducts.size())
                    .append(" sản phẩm cùng dòng**. Bạn hãy **bấm vào mẫu máy bạn ưng ý nhất bên dưới** để đưa thẳng lên thanh Search nhé!");
        } else {
            sb.append("\n👉 Bạn hãy **bấm vào bất kỳ thẻ mẫu sản phẩm nào bên dưới** để tự động đưa lên **thanh Search** hoặc lọc thêm tiêu chí nhé!");
        }
        return sb.toString();
    }

    private static String formatUseCasesVi(List<String> useCases) {
        if (useCases == null || useCases.isEmpty()) return "";
        List<String> vi = new ArrayList<>();
        for (String uc : useCases) {
            switch (uc) {
                case "GAMING" -> vi.add("Chơi game / GPU rời");
                case "CODING" -> vi.add("Lập trình / Đa nhiệm");
                case "OFFICE" -> vi.add("Văn phòng & Học tập");
                case "DESIGN" -> vi.add("Đồ họa & Dựng phim");
                case "MUSIC_STUDIO" -> vi.add("Âm thanh Studio / Chống ồn");
                case "COLLECTION" -> vi.add("Sưu tầm / Cao cấp");
                default -> vi.add(uc);
            }
        }
        return String.join(", ", vi);
    }

    private static String formatBudgetBadge(BigDecimal minPrice, BigDecimal maxPrice) {
        if (minPrice != null && maxPrice != null) {
            return formatShortVnd(minPrice) + " - " + formatShortVnd(maxPrice);
        }
        if (maxPrice != null) {
            return "Dưới " + formatShortVnd(maxPrice);
        }
        if (minPrice != null) {
            return "Trên " + formatShortVnd(minPrice);
        }
        return null;
    }

    private static String formatShortVnd(BigDecimal amount) {
        long val = amount.longValue();
        if (val >= 1_000_000L) {
            double millions = val / 1_000_000.0;
            if (Math.abs(millions - Math.round(millions)) < 0.05) {
                return Math.round(millions) + " triệu";
            }
            return String.format(Locale.US, "%.1f triệu", millions);
        }
        return String.format(Locale.US, "%,d ₫", val);
    }

    private GeminiDecision tryInvokeGemini(
            String userMessage,
            List<ConversationTurnDto> history,
            RequirementStateDto currentState
    ) {
        try {
            String endpoint = "%s/models/%s:generateContent?key=%s".formatted(
                    geminiBaseUrl, geminiModel, geminiApiKey);

            String systemPrompt = """
                    You are the NEXUS E-Commerce Consultative AI Product Advisor (Vietnamese).
                    YOUR ROLE:
                    1. Act as an expert product consultant, NOT a dumb filter box.
                    2. When the user wants to buy a product (e.g. "Tôi muốn mua laptop") and has NOT specified both their primary use-case AND budget/preferences, set action="ASK_CLARIFICATION", ask 2-3 specific criteria questions (use-case, budget range, preferred brand/screen/portability), and provide 4 specific clickable clarificationOptions in Vietnamese.
                    3. Once the user has provided their criteria (use-case + budget, or specific preferences), set action="SEARCH_WITH_RANKING" and recommend 3 to 4 SPECIFIC, REAL-WORLD PRODUCT MODELS in `detailedRecommendations` with exact model names, CPU/RAM/SSD/Screen specs (`keySpecs`), realistic price in VND (`estimatedPrice`), and why it fits their criteria (`matchReason`).
                    4. NEVER recommend products from a different category (e.g., never mention clothes when user asks for a laptop).
                    5. Respond strictly in JSON with schema:
                       {
                         "action": "ASK_CLARIFICATION" | "SEARCH_WITH_RANKING",
                         "reply": "Detailed consultative Vietnamese response",
                         "clarificationOptions": ["Option 1", "Option 2", "Option 3", "Option 4"],
                         "productType": "LAPTOP" | "PHONE" | "AUDIO" | "WATCH" | "KEYBOARD" | "CAMERA" | null,
                         "keywords": "normalized search keyword",
                         "useCases": ["GAMING", "CODING", "OFFICE", "DESIGN", "MUSIC_STUDIO", "COLLECTION"],
                         "minPrice": number or null,
                         "maxPrice": number or null,
                         "condition": "NEW" | "LIKE_NEW" | "USED" | null,
                         "brand": string or null,
                         "performanceLevel": "STANDARD" | "HIGH" | null,
                         "detailedRecommendations": [
                           {
                             "modelName": "ASUS Vivobook 15 X1504ZA (Core i5-1235U / 16GB / 512GB)",
                             "searchKeyword": "ASUS Vivobook 15",
                             "keySpecs": "Core i5-1235U • RAM 16GB • SSD 512GB • Màn 15.6 inch FHD",
                             "matchReason": "Đáp ứng hoàn hảo nhu cầu văn phòng học tập dưới 15 triệu với RAM 16GB đa nhiệm",
                             "estimatedPrice": "~13.990.000 ₫",
                             "badge": "Top 1 Đáng mua nhất"
                           }
                         ]
                       }
                    """;

            String userPayload = "Current RequirementState: " + objectMapper.writeValueAsString(currentState)
                    + "\nRecent History: " + objectMapper.writeValueAsString(history != null ? history : List.of())
                    + "\nUser Message: " + userMessage;

            Map<String, Object> body = Map.of(
                    "systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))),
                    "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", userPayload)))),
                    "generationConfig", Map.of(
                            "responseMimeType", "application/json",
                            "temperature", 0.25
                    )
            );

            HttpRequest httpRequest = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofMillis(geminiTimeoutMs))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                    .build();

            HttpResponse<String> response = getOrCreateHttpClient().send(httpRequest, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Gemini API returned HTTP {}; falling back to consultative rule engine", response.statusCode());
                return null;
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode textNode = root.at("/candidates/0/content/parts/0/text");
            if (textNode.isMissingNode() || textNode.asText().isBlank()) {
                return null;
            }
            JsonNode parsed = objectMapper.readTree(textNode.asText());

            List<String> options = new ArrayList<>();
            JsonNode optsNode = parsed.get("clarificationOptions");
            if (optsNode != null && optsNode.isArray()) {
                for (JsonNode n : optsNode) {
                    if (n != null && !n.asText("").isBlank() && options.size() < 5) {
                        options.add(n.asText().trim());
                    }
                }
            }

            List<DetailedRecommendationDto> recs = new ArrayList<>();
            JsonNode recsNode = parsed.get("detailedRecommendations");
            if (recsNode != null && recsNode.isArray()) {
                for (JsonNode r : recsNode) {
                    String modelName = textOrNull(r, "modelName");
                    if (modelName != null && recs.size() < 4) {
                        recs.add(new DetailedRecommendationDto(
                                modelName,
                                textOrNull(r, "searchKeyword"),
                                textOrNull(r, "keySpecs"),
                                textOrNull(r, "matchReason"),
                                textOrNull(r, "estimatedPrice"),
                                textOrNull(r, "badge"),
                                currentState != null ? currentState.categoryId() : null,
                                currentState != null ? currentState.minPrice() : null,
                                currentState != null ? currentState.maxPrice() : null,
                                null
                        ));
                    }
                }
            }

            return new GeminiDecision(
                    textOrNull(parsed, "action"),
                    textOrNull(parsed, "reply"),
                    options,
                    textOrNull(parsed, "productType"),
                    textOrNull(parsed, "keywords"),
                    decimalOrNull(parsed, "minPrice"),
                    decimalOrNull(parsed, "maxPrice"),
                    textOrNull(parsed, "condition"),
                    textOrNull(parsed, "brand"),
                    textOrNull(parsed, "performanceLevel"),
                    recs
            );
        } catch (Exception ex) {
            log.warn("Gemini API call failed ({}); falling back to consultative rule engine", ex.getMessage());
            return null;
        }
    }

    private static RequirementStateDto mergeWithValidatedGeminiState(
            RequirementStateDto base,
            GeminiDecision gemini
    ) {
        String productType = base.productType() != null ? base.productType()
                : (gemini.productType() != null && PRODUCT_TYPE_KEYWORDS.containsKey(gemini.productType().toUpperCase(Locale.ROOT))
                        ? gemini.productType().toUpperCase(Locale.ROOT)
                        : null);
        String keywords = (gemini.keywords() != null && !gemini.keywords().isBlank() && gemini.keywords().length() <= 120)
                ? gemini.keywords().trim()
                : base.keywords();
        BigDecimal minPrice = base.minPrice() != null ? base.minPrice() : gemini.minPrice();
        BigDecimal maxPrice = base.maxPrice() != null ? base.maxPrice() : gemini.maxPrice();
        String condition = base.condition() != null ? base.condition() : gemini.condition();
        String brand = base.brand() != null ? base.brand() : gemini.brand();
        String perf = base.performanceLevel() != null ? base.performanceLevel() : gemini.performanceLevel();

        return new RequirementStateDto(
                productType,
                base.categoryId(),
                base.categoryName(),
                keywords,
                base.useCases(),
                minPrice,
                maxPrice,
                condition,
                brand,
                base.isAuction(),
                perf
        );
    }

    private static String textOrNull(JsonNode node, String field) {
        if (node == null) return null;
        JsonNode child = node.get(field);
        if (child == null || child.isNull()) return null;
        String val = child.asText("").trim();
        return val.isEmpty() ? null : val;
    }

    private static BigDecimal decimalOrNull(JsonNode node, String field) {
        if (node == null) return null;
        JsonNode child = node.get(field);
        if (child == null || child.isNull() || !child.isNumber()) return null;
        BigDecimal val = child.decimalValue();
        return (val.compareTo(BigDecimal.ZERO) > 0 && val.compareTo(BigDecimal.valueOf(10_000_000_000L)) <= 0) ? val : null;
    }

    private static String toAsciiLower(String input) {
        if (input == null) return "";
        String replaced = input.replace('đ', 'd').replace('Đ', 'D');
        String nfd = Normalizer.normalize(replaced, Normalizer.Form.NFD);
        return COMBINING_DIACRITICS.matcher(nfd).replaceAll("").toLowerCase(Locale.ROOT).trim();
    }

    private record PriceBounds(BigDecimal minPrice, BigDecimal maxPrice) {
    }

    private record GeminiDecision(
            String action,
            String reply,
            List<String> clarificationOptions,
            String productType,
            String keywords,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String condition,
            String brand,
            String performanceLevel,
            List<DetailedRecommendationDto> detailedRecommendations
    ) {
    }

    private static final class RateBucket {
        final long minuteWindow;
        int count;

        RateBucket(long minuteWindow, int count) {
            this.minuteWindow = minuteWindow;
            this.count = count;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public AiUserStateDto getUserState(UUID userId) {
        if (userId == null) {
            return new AiUserStateDto(false, null, null, null, List.of());
        }
        boolean policyAccepted = false;
        String policyVersion = null;
        java.time.Instant policyAcceptedAt = null;
        AiUserStateDto.UserInterestProfileDto profileDto = null;

        if (interestProfileRepository != null) {
            try {
                var opt = interestProfileRepository.findById(userId);
                if (opt.isPresent()) {
                    UserInterestProfileJpaEntity entity = opt.get();
                    policyAccepted = entity.isPolicyAccepted();
                    policyVersion = entity.getPolicyVersion();
                    policyAcceptedAt = entity.getPolicyAcceptedAt();
                    Map<String, Integer> domainScores = parseJsonIntMap(entity.getDomainScoresJson());
                    Map<String, Integer> keywordCounts = parseJsonIntMap(entity.getKeywordCountsJson());
                    List<String> preferredBrands = parseJsonStringList(entity.getPreferredBrandsJson());
                    profileDto = new AiUserStateDto.UserInterestProfileDto(
                            entity.getTopDomain(),
                            entity.getTopDomainLabel(),
                            entity.getTopQueryKeyword(),
                            domainScores,
                            keywordCounts,
                            preferredBrands,
                            entity.getLastMaxPrice()
                    );
                }
            } catch (Exception ex) {
                log.warn("Failed to read UserInterestProfile from PostgreSQL for user {}: {}", userId, ex.getMessage());
            }
        }

        List<AiUserStateDto.SavedAiSessionDto> sessions = new ArrayList<>();
        if (sessionRepository != null) {
            try {
                List<AiAssistantSessionJpaEntity> rows = sessionRepository.findTop15ByUserIdOrderByUpdatedAtDesc(userId);
                for (AiAssistantSessionJpaEntity row : rows) {
                    Object parsedMessages = parseRawJson(row.getMessagesJson(), List.of());
                    RequirementStateDto parsedState = parseRequirementStateJson(row.getRequirementStateJson());
                    sessions.add(new AiUserStateDto.SavedAiSessionDto(
                            row.getId().toString(),
                            row.getTitle(),
                            row.getPreview(),
                            row.getUpdatedAt(),
                            parsedMessages,
                            parsedState
                    ));
                }
            } catch (Exception ex) {
                log.warn("Failed to read AiAssistantSessions from PostgreSQL for user {}: {}", userId, ex.getMessage());
            }
        }

        return new AiUserStateDto(policyAccepted, policyVersion, policyAcceptedAt, profileDto, sessions);
    }

    @Override
    @Transactional
    public AiUserStateDto syncUserState(UUID userId, AiUserStateDto.SyncAiUserStateRequest request) {
        if (userId == null || request == null) {
            return getUserState(userId);
        }

        // 1. Update UserInterestProfileJpaEntity in PostgreSQL
        if (interestProfileRepository != null) {
            try {
                UserInterestProfileJpaEntity entity = interestProfileRepository.findById(userId)
                        .orElseGet(() -> UserInterestProfileJpaEntity.builder()
                                .userId(userId)
                                .domainScoresJson("{}")
                                .keywordCountsJson("{}")
                                .preferredBrandsJson("[]")
                                .build());

                if (request.policyAccepted() != null) {
                    entity.setPolicyAccepted(request.policyAccepted());
                    entity.setPolicyVersion(request.policyVersion() != null ? request.policyVersion() : "v1.0");
                    entity.setPolicyAcceptedAt(request.policyAccepted() ? java.time.Instant.now() : null);
                }

                Map<String, Integer> domainScores = new LinkedHashMap<>(parseJsonIntMap(entity.getDomainScoresJson()));
                Map<String, Integer> keywordCounts = new LinkedHashMap<>(parseJsonIntMap(entity.getKeywordCountsJson()));
                Set<String> preferredBrands = new LinkedHashSet<>(parseJsonStringList(entity.getPreferredBrandsJson()));

                int weight = request.interestWeight() != null && request.interestWeight() > 0 ? request.interestWeight() : 2;
                String detectedDomain = request.productType() != null && PRODUCT_TYPE_KEYWORDS.containsKey(request.productType())
                        ? request.productType()
                        : (request.searchKeyword() != null ? detectProductType(request.searchKeyword()) : null);

                if (detectedDomain != null) {
                    domainScores.put(detectedDomain, domainScores.getOrDefault(detectedDomain, 0) + weight * 2);
                }

                if (request.searchKeyword() != null && !request.searchKeyword().isBlank()) {
                    String kw = detectedDomain != null
                            ? PRODUCT_TYPE_DEFAULT_QUERY.getOrDefault(detectedDomain, request.searchKeyword().trim())
                            : request.searchKeyword().trim();
                    if (kw.length() <= 80) {
                        keywordCounts.put(kw, keywordCounts.getOrDefault(kw, 0) + weight);
                    }
                }

                if (request.brand() != null && !request.brand().isBlank()) {
                    preferredBrands.add(request.brand().trim());
                }

                if (request.maxPrice() != null && request.maxPrice().compareTo(BigDecimal.ZERO) > 0) {
                    entity.setLastMaxPrice(request.maxPrice());
                }

                String topDomain = null;
                int maxDomScore = 0;
                for (Map.Entry<String, Integer> e : domainScores.entrySet()) {
                    if (e.getValue() > maxDomScore) {
                        maxDomScore = e.getValue();
                        topDomain = e.getKey();
                    }
                }

                String topKeyword = null;
                int maxKwScore = 0;
                for (Map.Entry<String, Integer> e : keywordCounts.entrySet()) {
                    if (e.getValue() > maxKwScore) {
                        maxKwScore = e.getValue();
                        topKeyword = e.getKey();
                    }
                }

                entity.setTopDomain(topDomain);
                entity.setTopDomainLabel(topDomain != null
                        ? PRODUCT_TYPE_DEFAULT_QUERY.getOrDefault(topDomain, topDomain)
                        : topKeyword);
                entity.setTopQueryKeyword(topDomain != null
                        ? PRODUCT_TYPE_DEFAULT_QUERY.getOrDefault(topDomain, topDomain)
                        : topKeyword);
                entity.setDomainScoresJson(objectMapper.writeValueAsString(domainScores));
                entity.setKeywordCountsJson(objectMapper.writeValueAsString(keywordCounts));
                entity.setPreferredBrandsJson(objectMapper.writeValueAsString(new ArrayList<>(preferredBrands)));
                entity.setUpdatedAt(java.time.Instant.now());

                interestProfileRepository.save(entity);
            } catch (Exception ex) {
                log.warn("Failed to persist UserInterestProfile to PostgreSQL for user {}: {}", userId, ex.getMessage());
            }
        }

        // 2. Save or update AI Assistant Chat Session in PostgreSQL
        if (sessionRepository != null && request.sessionToSave() != null) {
            try {
                AiUserStateDto.SavedAiSessionDto sess = request.sessionToSave();
                UUID sessionUuid = com.nexus.catalog.interfaces.rest.SearchController.toDeterministicUuid(sess.id());
                AiAssistantSessionJpaEntity entity = sessionRepository.findByIdAndUserId(sessionUuid, userId)
                        .orElseGet(() -> AiAssistantSessionJpaEntity.builder()
                                .id(sessionUuid)
                                .userId(userId)
                                .createdAt(java.time.Instant.now())
                                .build());

                String title = (sess.title() != null && !sess.title().isBlank()) ? sess.title().trim() : "Tư vấn mua sắm";
                if (title.length() > 200) title = title.substring(0, 200);
                String preview = sess.preview() != null ? sess.preview().trim() : "";
                if (preview.length() > 500) preview = preview.substring(0, 500);

                entity.setTitle(title);
                entity.setPreview(preview);
                entity.setMessagesJson(objectMapper.writeValueAsString(sess.messages() != null ? sess.messages() : List.of()));
                entity.setRequirementStateJson(sess.requirementState() != null
                        ? objectMapper.writeValueAsString(sess.requirementState())
                        : null);
                entity.setUpdatedAt(java.time.Instant.now());

                sessionRepository.save(entity);
            } catch (Exception ex) {
                log.warn("Failed to persist AiAssistantSession to PostgreSQL for user {}: {}", userId, ex.getMessage());
            }
        }

        return getUserState(userId);
    }

    @Override
    @Transactional
    public void deleteUserSession(UUID userId, UUID sessionId) {
        if (userId == null || sessionId == null || sessionRepository == null) {
            return;
        }
        try {
            sessionRepository.deleteByIdAndUserId(sessionId, userId);
        } catch (Exception ex) {
            log.warn("Failed to delete AiAssistantSession {} for user {}: {}", sessionId, userId, ex.getMessage());
        }
    }

    private Map<String, Integer> parseJsonIntMap(String json) {
        Map<String, Integer> result = new LinkedHashMap<>();
        if (json == null || json.isBlank()) return result;
        try {
            JsonNode node = objectMapper.readTree(json);
            if (node != null && node.isObject()) {
                node.fields().forEachRemaining(e -> result.put(e.getKey(), e.getValue().asInt(0)));
            }
        } catch (Exception ignored) {
        }
        return result;
    }

    private List<String> parseJsonStringList(String json) {
        List<String> result = new ArrayList<>();
        if (json == null || json.isBlank()) return result;
        try {
            JsonNode node = objectMapper.readTree(json);
            if (node != null && node.isArray()) {
                for (JsonNode item : node) {
                    if (item != null && !item.asText("").isBlank()) {
                        result.add(item.asText().trim());
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return result;
    }

    private Object parseRawJson(String json, Object fallback) {
        if (json == null || json.isBlank()) return fallback;
        try {
            return objectMapper.readValue(json, Object.class);
        } catch (Exception ex) {
            return fallback;
        }
    }

    private RequirementStateDto parseRequirementStateJson(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, RequirementStateDto.class);
        } catch (Exception ex) {
            return null;
        }
    }
}
