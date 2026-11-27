package com.nexus.catalog.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest.ConversationTurnDto;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantRequest.RequirementStateDto;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse.SuggestedSearchItemDto;
import com.nexus.catalog.application.dto.ai.AiShoppingAssistantResponse.ValidatedSearchQueryDto;
import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.domain.model.CategoryScope;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaEntity;
import com.nexus.catalog.infrastructure.persistence.CategoryJpaRepository;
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
import java.util.Objects;
import java.util.Optional;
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
        PRODUCT_TYPE_KEYWORDS.put("LAPTOP", "laptop|may tinh xach tay|macbook|thinkpad|ultrabook|notebook");
        PRODUCT_TYPE_KEYWORDS.put("PHONE", "dien thoai|smartphone|iphone|ip13|ip14|ip15|ip16|samsung|galaxy|xiaomi");
        PRODUCT_TYPE_KEYWORDS.put("AUDIO", "tai nghe|headphone|earbud|airpods|planar|loa|speaker|amp|dac|audio");
        PRODUCT_TYPE_KEYWORDS.put("WATCH", "dong ho|watch|chronograph|seiko|rolex|omega|tissot|casio|horology");
        PRODUCT_TYPE_KEYWORDS.put("KEYBOARD", "ban phim|keyboard|keycap|switch|ergosplit|custom board");
        PRODUCT_TYPE_KEYWORDS.put("CAMERA", "may anh|camera|lens|ong kinh|leica|fujifilm|canon|nikon");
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
        KNOWN_BRANDS.put("dell", "Dell");
        KNOWN_BRANDS.put("lenovo", "Lenovo");
        KNOWN_BRANDS.put("thinkpad", "Lenovo");
        KNOWN_BRANDS.put("acer", "Acer");
        KNOWN_BRANDS.put("msi", "MSI");
        KNOWN_BRANDS.put("hp", "HP");
        KNOWN_BRANDS.put("sony", "Sony");
        KNOWN_BRANDS.put("samsung", "Samsung");
        KNOWN_BRANDS.put("seiko", "Seiko");
        KNOWN_BRANDS.put("rolex", "Rolex");
        KNOWN_BRANDS.put("omega", "Omega");
        KNOWN_BRANDS.put("leica", "Leica");
    }

    private final SearchService searchService;
    private final CategoryJpaRepository categoryRepository;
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

        // 2. Optionally enrich via Gemini if GEMINI_API_KEY is configured, then validate strictly
        String provider = PROVIDER_FALLBACK;
        GeminiDecision geminiDecision = null;
        if (!geminiApiKey.isEmpty()) {
            geminiDecision = tryInvokeGemini(cleanMessage, request.history(), baseState);
            if (geminiDecision != null) {
                provider = PROVIDER_GEMINI;
                baseState = mergeWithValidatedGeminiState(baseState, geminiDecision);
            }
        }

        // 3. Resolve matching GLOBAL category from authoritative PostgreSQL catalog if available
        RequirementStateDto resolvedState = resolveGlobalCategory(baseState);

        // 4. Decide whether to ask a concise clarification question or execute authoritative search
        boolean shouldAskClarification = shouldRequestClarification(
                cleanMessage,
                request.requirementState(),
                request.history(),
                resolvedState,
                geminiDecision
        );

        if (shouldAskClarification) {
            String reply = (geminiDecision != null && geminiDecision.reply() != null && !geminiDecision.reply().isBlank())
                    ? geminiDecision.reply()
                    : buildClarificationPrompt(resolvedState);
            List<String> options = buildClarificationOptions(resolvedState);
            List<SuggestedSearchItemDto> previewSuggestions = buildSuggestedSearches(resolvedState, List.of());
            return new AiShoppingAssistantResponse(
                    ACTION_ASK_CLARIFICATION,
                    reply,
                    options,
                    resolvedState,
                    toValidatedSearchQuery(resolvedState),
                    previewSuggestions,
                    List.of(),
                    List.of(),
                    provider
            );
        }

        // 5. Execute validated search against authoritative SearchService (PostgreSQL)
        ValidatedSearchQueryDto validatedQuery = toValidatedSearchQuery(resolvedState);
        List<ProductCardResponse> matchedProducts = executeAuthoritativeSearch(validatedQuery, resolvedState);
        List<ProductCardResponse> relatedProducts = fetchRelatedProducts(matchedProducts);
        List<SuggestedSearchItemDto> suggestedQueries = buildSuggestedSearches(resolvedState, matchedProducts);

        String action = (resolvedState.performanceLevel() != null || (resolvedState.useCases() != null && !resolvedState.useCases().isEmpty()))
                ? ACTION_SEARCH_WITH_RANKING
                : ACTION_SEARCH;

        String reply = (geminiDecision != null && geminiDecision.reply() != null && !geminiDecision.reply().isBlank()
                && !ACTION_ASK_CLARIFICATION.equalsIgnoreCase(geminiDecision.action()))
                ? geminiDecision.reply()
                : buildSearchSummaryReply(resolvedState, matchedProducts, suggestedQueries);

        List<String> followUpChips = buildRefinementOptions(resolvedState);

        return new AiShoppingAssistantResponse(
                action,
                reply,
                followUpChips,
                resolvedState,
                validatedQuery,
                suggestedQueries,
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

        // Also recover productType from conversation history if client didn't echo requirementState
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
        if (priceBounds.minPrice() != null) {
            minPrice = priceBounds.minPrice();
        }
        if (priceBounds.maxPrice() != null) {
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
        if (ascii.matches(".*\\b(game|gaming|choi game|valorant|lol|gta|cs2|pubg|esport)\\b.*")) {
            found.add("GAMING");
        }
        if (ascii.matches(".*\\b(code|coding|lap trinh|dev|developer|it|ky thuat)\\b.*")) {
            found.add("CODING");
        }
        if (ascii.matches(".*\\b(van phong|hoc tap|sinh vien|office|word|excel|mong nhe|di chuyen)\\b.*")) {
            found.add("OFFICE");
        }
        if (ascii.matches(".*\\b(do hoa|thiet ke|render|edit|video|photoshop|premiere|3d)\\b.*")) {
            found.add("DESIGN");
        }
        if (ascii.matches(".*\\b(studio|mastering|audiophile|chong on|anc|nghe nhac|hi res)\\b.*")) {
            found.add("MUSIC_STUDIO");
        }
        if (ascii.matches(".*\\b(suu tam|co dien|vintage|automatic|co|luxury|cao cap)\\b.*")) {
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
                // Treat "25 triệu" as maxPrice budget ceiling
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
        if (ascii.matches(".*\\b(moi 100%|hang moi|fullbox|new|ập hộp|dap hop)\\b.*")) {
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
        if (ascii.matches(".*\\b(co ban|van phong|gia re|tiet kiem|sinh vien)\\b.*")) {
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
        // Normalize common shorthand
        if (ascii.matches(".*\\bip\\s*13\\b.*")) return "iPhone 13";
        if (ascii.matches(".*\\bip\\s*14\\b.*")) return "iPhone 14";
        if (ascii.matches(".*\\bip\\s*15\\b.*")) return "iPhone 15";
        if (ascii.contains("thinkpad")) return "Laptop ThinkPad";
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
                else if (useCases.contains("CODING")) parts.add("Lập trình");
                else if (useCases.contains("OFFICE")) parts.add("Văn phòng");
                else if (useCases.contains("DESIGN")) parts.add("Đồ họa");
            }
            return String.join(" ", parts).trim();
        }

        if (previousKeyword != null && !previousKeyword.isBlank()) {
            return previousKeyword;
        }

        // Strip conversational filler phrases to extract clean product query
        String cleaned = message
                .replaceAll("(?i)^(tôi|mình|em|anh|chị)?\\s*(đang|muốn|cần|tìm|mua|kiếm|hỏi|tư vấn|cho|xem)\\s+(mua|tìm|về|món|sản phẩm|chiếc|cái)?\\s*", "")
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

    static boolean shouldRequestClarification(
            String currentMessage,
            RequirementStateDto priorState,
            List<ConversationTurnDto> history,
            RequirementStateDto mergedState,
            GeminiDecision geminiDecision
    ) {
        // If user already answered at least one previous turn or had a prior state, do not block them in endless questions!
        boolean isFirstTurn = (priorState == null || (priorState.productType() == null && priorState.keywords() == null))
                && (history == null || history.stream().filter(t -> t != null && "assistant".equalsIgnoreCase(t.role())).findAny().isEmpty());

        if (!isFirstTurn) {
            return false;
        }

        if (geminiDecision != null && ACTION_ASK_CLARIFICATION.equalsIgnoreCase(geminiDecision.action())) {
            return true;
        }

        boolean hasSpecificConstraints = mergedState.maxPrice() != null
                || mergedState.minPrice() != null
                || (mergedState.useCases() != null && !mergedState.useCases().isEmpty())
                || mergedState.brand() != null
                || mergedState.condition() != null;

        // If user asks broadly e.g. "Tôi muốn mua laptop", "tìm điện thoại", "mua đồng hồ", "tư vấn tai nghe"
        // without specifying use-case, budget, or brand -> ask clarification first!
        if (mergedState.productType() != null && !hasSpecificConstraints) {
            String ascii = toAsciiLower(currentMessage);
            boolean hasSpecificModelToken = ascii.matches(".*\\b(thinkpad|macbook|ip13|ip14|ip15|planar|ergosplit|valjoux|rolex|seiko)\\b.*");
            return !hasSpecificModelToken;
        }

        // Also ask clarification if message is a pure greeting or ultra-vague ("tư vấn giúp mình", "tôi muốn mua đồ")
        String ascii = toAsciiLower(currentMessage);
        if (ascii.matches("^(xin chao|chao|hi|hello|tu van|giup minh|toi muon mua hang|mua do)$")) {
            return true;
        }

        return false;
    }

    static String buildClarificationPrompt(RequirementStateDto state) {
        String type = state != null ? state.productType() : null;
        if ("LAPTOP".equals(type)) {
            return "Mình rất sẵn lòng tư vấn Laptop cho bạn! Để gợi ý đúng dòng máy phù hợp nhất, bạn cho mình biết thêm nhé:\n"
                    + "1. Bạn dùng Laptop cho **nhu cầu chính** nào (Học tập/Văn phòng, Lập trình, Đồ họa hay Chơi game)?\n"
                    + "2. **Ngân sách** dự kiến của bạn khoảng bao nhiêu (VD: dưới 15 triệu, 15 – 25 triệu, hay trên 25 triệu)?";
        }
        if ("PHONE".equals(type)) {
            return "Bạn đang tìm Điện thoại trong tầm **ngân sách** khoảng bao nhiêu và ưu tiên **nhu cầu** nào (Chụp ảnh/Quay phim, Chơi game cấu hình cao, Pin trâu hay máy mỏng nhẹ)?";
        }
        if ("AUDIO".equals(type)) {
            return "Bạn muốn tìm Tai nghe / Thiết bị âm thanh theo kiểu nào (Tai nghe chụp tai Studio/Planar, Earbuds chống ồn ANC không dây) và trong **tầm giá** khoảng bao nhiêu?";
        }
        if ("WATCH".equals(type)) {
            return "Bạn quan tâm tới dòng Đồng hồ nào (Đồng hồ cơ Chronograph cổ điển, Đồng hồ sưu tầm/Đấu giá hay đeo hàng ngày) và **ngân sách** dự kiến khoảng bao nhiêu?";
        }
        if ("KEYBOARD".equals(type)) {
            return "Bạn đang tìm Bàn phím cơ theo layout/nhu cầu nào (Bàn phím công thái học ErgoSplit, Custom 75% gõ văn phòng/code hay chơi game) và **ngân sách** khoảng bao nhiêu?";
        }
        return "Chào bạn! Mình là Trợ lý Mua sắm AI của NEXUS. Bạn đang muốn tìm sản phẩm thuộc nhóm nào (VD: Laptop, Tai nghe, Đồng hồ cơ, Bàn phím cơ...) cùng nhu cầu sử dụng và tầm ngân sách dự kiến để mình lọc danh sách chuẩn nhất cho bạn nhé!";
    }

    static List<String> buildClarificationOptions(RequirementStateDto state) {
        String type = state != null ? state.productType() : null;
        if ("LAPTOP".equals(type)) {
            return List.of(
                    "Văn phòng / Học tập dưới 15 triệu",
                    "Lập trình / Đa nhiệm từ 15 - 25 triệu",
                    "Laptop Gaming mạnh tầm 25 triệu",
                    "Đồ họa / Kỹ thuật cao cấp trên 25 triệu"
            );
        }
        if ("PHONE".equals(type)) {
            return List.of(
                    "Điện thoại dưới 10 triệu",
                    "iPhone / Flagship từ 10 - 20 triệu",
                    "Chơi game cấu hình mạnh tầm 15 triệu"
            );
        }
        if ("AUDIO".equals(type)) {
            return List.of(
                    "Tai nghe chống ồn ANC dưới 5 triệu",
                    "Tai nghe Studio Planar từ 5 - 10 triệu",
                    "Tai nghe Audiophile cao cấp"
            );
        }
        if ("WATCH".equals(type)) {
            return List.of(
                    "Đồng hồ cơ Chronograph dưới 5 triệu",
                    "Đồng hồ sưu tầm Vintage",
                    "Đồng hồ đang mở Đấu giá"
            );
        }
        if ("KEYBOARD".equals(type)) {
            return List.of(
                    "Bàn phím cơ ErgoSplit lập trình dưới 4 triệu",
                    "Bàn phím cơ Custom switch silent",
                    "Bàn phím cơ Gaming tốc độ cao"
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
        String base = state != null && state.productType() != null
                ? PRODUCT_TYPE_DEFAULT_QUERY.getOrDefault(state.productType(), "Sản phẩm")
                : "Sản phẩm";
        return List.of(
                base + " giá dưới 15 triệu",
                base + " tình trạng Mới (NEW)",
                base + " đang có Đấu giá",
                "Xem thêm phụ kiện liên quan"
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
                6
        );
        List<ProductCardResponse> items = safeSearch(primaryQuery);
        if (!items.isEmpty()) {
            return items;
        }

        // 2. Relaxed search: try base productType keyword or brand without strict category/useCase suffix
        String fallbackKeyword = state.brand() != null
                ? state.brand()
                : (state.productType() != null ? PRODUCT_TYPE_DEFAULT_QUERY.get(state.productType()) : validatedQuery.q());
        if (fallbackKeyword != null && !fallbackKeyword.equals(validatedQuery.q())) {
            SearchProductQuery fallbackQuery = new SearchProductQuery(
                    fallbackKeyword,
                    null,
                    validatedQuery.minPrice(),
                    validatedQuery.maxPrice(),
                    cond,
                    validatedQuery.isAuction(),
                    null,
                    null,
                    "relevance",
                    1,
                    6
            );
            items = safeSearch(fallbackQuery);
            if (!items.isEmpty()) {
                return items;
            }
        }

        // 3. Price-only / popular catalog items within budget so user always sees real available items
        if (validatedQuery.maxPrice() != null || validatedQuery.minPrice() != null) {
            SearchProductQuery budgetQuery = new SearchProductQuery(
                    null,
                    null,
                    validatedQuery.minPrice(),
                    validatedQuery.maxPrice(),
                    cond,
                    validatedQuery.isAuction(),
                    null,
                    null,
                    "popular",
                    1,
                    6
            );
            items = safeSearch(budgetQuery);
        }
        return items;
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

    private List<ProductCardResponse> fetchRelatedProducts(List<ProductCardResponse> matchedProducts) {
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
            for (ProductCardResponse p : searchService.getSimilarProducts(anchorId, 4)) {
                if (p != null && p.id() != null && existingIds.add(p.id())) {
                    related.add(p);
                }
            }
            for (ProductCardResponse p : searchService.getCompatibleProducts(anchorId, 3)) {
                if (p != null && p.id() != null && existingIds.add(p.id()) && related.size() < 6) {
                    related.add(p);
                }
            }
        } catch (Exception ex) {
            log.debug("Could not fetch related products for anchor {}: {}", anchorId, ex.getMessage());
        }
        return related;
    }

    static List<SuggestedSearchItemDto> buildSuggestedSearches(
            RequirementStateDto state,
            List<ProductCardResponse> matchedProducts
    ) {
        List<SuggestedSearchItemDto> suggestions = new ArrayList<>();
        Set<String> seenQueries = new LinkedHashSet<>();

        BigDecimal minPrice = state != null ? state.minPrice() : null;
        BigDecimal maxPrice = state != null ? state.maxPrice() : null;
        String condition = state != null ? state.condition() : null;
        UUID categoryId = state != null ? state.categoryId() : null;
        String budgetBadge = formatBudgetBadge(minPrice, maxPrice);

        // 1. Add primary synthesized search query
        if (state != null && state.keywords() != null && !state.keywords().isBlank()) {
            String q = state.keywords().trim();
            if (seenQueries.add(q.toLowerCase(Locale.ROOT))) {
                suggestions.add(new SuggestedSearchItemDto(
                        q + (budgetBadge != null ? " (" + budgetBadge + ")" : ""),
                        q,
                        categoryId,
                        minPrice,
                        maxPrice,
                        condition,
                        budgetBadge != null ? budgetBadge : "Đề xuất chính"
                ));
            }
        }

        // 2. Add curated domain-specific model/line suggestions based on productType & useCases
        if (state != null && "LAPTOP".equals(state.productType())) {
            List<String> useCases = state.useCases() != null ? state.useCases() : List.of();
            if (useCases.contains("GAMING")) {
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop Gaming ASUS ROG / TUF", "Laptop Gaming ASUS", categoryId, minPrice, maxPrice, condition, "Gaming");
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop Gaming Lenovo Legion / LOQ", "Laptop Gaming Lenovo", categoryId, minPrice, maxPrice, condition, "Tản nhiệt tốt");
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop Gaming Acer Nitro / MSI", "Laptop Gaming RTX", categoryId, minPrice, maxPrice, condition, "Hiệu năng cao");
            } else if (useCases.contains("CODING")) {
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop Lenovo ThinkPad Lập trình", "Laptop ThinkPad", categoryId, minPrice, maxPrice, condition, "Bền bỉ & Chuẩn dev");
                addSuggestionIfAbsent(suggestions, seenQueries, "MacBook Pro / Air Lập trình", "MacBook", categoryId, minPrice, maxPrice, condition, "Pin lâu & Mượt");
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop Dell XPS / Inspiron RAM 16GB", "Laptop Dell", categoryId, minPrice, maxPrice, condition, "Đa nhiệm");
            } else if (useCases.contains("OFFICE")) {
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop Văn phòng Mỏng nhẹ (Asus Vivobook / HP)", "Laptop Văn phòng", categoryId, minPrice, maxPrice, condition, "Mỏng nhẹ");
                addSuggestionIfAbsent(suggestions, seenQueries, "MacBook Air Học tập & Văn phòng", "MacBook Air", categoryId, minPrice, maxPrice, condition, "Pin cả ngày");
            } else {
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop Gaming Hiệu năng cao", "Laptop Gaming", categoryId, minPrice, maxPrice, condition, "Gaming");
                addSuggestionIfAbsent(suggestions, seenQueries, "Laptop ThinkPad / Ultrabook Lập trình", "Laptop ThinkPad", categoryId, minPrice, maxPrice, condition, "Lập trình & Văn phòng");
                addSuggestionIfAbsent(suggestions, seenQueries, "MacBook Chính hãng", "MacBook", categoryId, minPrice, maxPrice, condition, "Cao cấp");
            }
        }

        // 3. Add exact names of matched products from PostgreSQL so clicking any of them searches that exact product + related products!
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

    private static void addSuggestionIfAbsent(
            List<SuggestedSearchItemDto> list,
            Set<String> seen,
            String label,
            String query,
            UUID categoryId,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String condition,
            String badge
    ) {
        if (list.size() >= 6) return;
        if (seen.add(query.toLowerCase(Locale.ROOT))) {
            list.add(new SuggestedSearchItemDto(label, query, categoryId, minPrice, maxPrice, condition, badge));
        }
    }

    private static String buildSearchSummaryReply(
            RequirementStateDto state,
            List<ProductCardResponse> matchedProducts,
            List<SuggestedSearchItemDto> suggestedQueries
    ) {
        String target = (state != null && state.keywords() != null && !state.keywords().isBlank())
                ? state.keywords()
                : "sản phẩm bạn cần";
        String budgetNote = formatBudgetBadge(
                state != null ? state.minPrice() : null,
                state != null ? state.maxPrice() : null
        );
        String criteriaDesc = target + (budgetNote != null ? " (" + budgetNote + ")" : "");

        if (matchedProducts != null && !matchedProducts.isEmpty()) {
            return "Mình đã tổng hợp danh sách **" + criteriaDesc + "** phù hợp nhất theo nhu cầu của bạn ("
                    + matchedProducts.size() + " sản phẩm khớp trên hệ thống).\n"
                    + "👉 Bạn hãy **bấm vào bất kỳ dòng gợi ý hoặc sản phẩm nào bên dưới** — hệ thống sẽ tự động đưa lên **thanh Search** và hiển thị chi tiết sản phẩm đó cùng các sản phẩm liên quan!";
        }
        return "Dựa trên nhu cầu **" + criteriaDesc + "** của bạn, mình đã tạo sẵn danh sách các dòng máy & từ khóa tối ưu nhất bên dưới.\n"
                + "👉 Bạn chỉ cần **bấm vào 1 mục trong danh sách**, hệ thống sẽ tự động điền lên **thanh Search** và tìm ngay sản phẩm đó cùng các lựa chọn liên quan!";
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
                    You are the NEXUS Marketplace AI Shopping Assistant (Vietnamese).
                    RULES:
                    1. Never invent products, prices, or hardware specifications not stated by the user.
                    2. If the user asks broadly (e.g. "Tôi muốn mua laptop") without use-case or budget on the first turn, set action="ASK_CLARIFICATION" and write a concise Vietnamese reply asking for their primary use case and budget.
                    3. Once the user provides use-case, budget, or specific criteria, set action="SEARCH_WITH_RANKING" or "SEARCH" and summarize the recommendation in Vietnamese.
                    4. Respond strictly in JSON with fields:
                       {
                         "action": "ASK_CLARIFICATION" | "SEARCH" | "SEARCH_WITH_RANKING",
                         "reply": "Vietnamese message",
                         "productType": "LAPTOP" | "PHONE" | "AUDIO" | "WATCH" | "KEYBOARD" | "CAMERA" | null,
                         "keywords": "normalized search keyword",
                         "useCases": ["GAMING", "CODING", "OFFICE", "DESIGN", "MUSIC_STUDIO", "COLLECTION"],
                         "minPrice": number or null,
                         "maxPrice": number or null,
                         "condition": "NEW" | "LIKE_NEW" | "USED" | null,
                         "brand": string or null,
                         "performanceLevel": "STANDARD" | "HIGH" | null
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
                            "temperature", 0.2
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
                log.warn("Gemini API returned HTTP {}; falling back to rule engine", response.statusCode());
                return null;
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode textNode = root.at("/candidates/0/content/parts/0/text");
            if (textNode.isMissingNode() || textNode.asText().isBlank()) {
                return null;
            }
            JsonNode parsed = objectMapper.readTree(textNode.asText());
            return new GeminiDecision(
                    textOrNull(parsed, "action"),
                    textOrNull(parsed, "reply"),
                    textOrNull(parsed, "productType"),
                    textOrNull(parsed, "keywords"),
                    decimalOrNull(parsed, "minPrice"),
                    decimalOrNull(parsed, "maxPrice"),
                    textOrNull(parsed, "condition"),
                    textOrNull(parsed, "brand"),
                    textOrNull(parsed, "performanceLevel")
            );
        } catch (Exception ex) {
            log.warn("Gemini API call failed ({}); falling back to deterministic rule engine", ex.getMessage());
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
        JsonNode child = node.get(field);
        if (child == null || child.isNull()) return null;
        String val = child.asText("").trim();
        return val.isEmpty() ? null : val;
    }

    private static BigDecimal decimalOrNull(JsonNode node, String field) {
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
            String productType,
            String keywords,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String condition,
            String brand,
            String performanceLevel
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
}
