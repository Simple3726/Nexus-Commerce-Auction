package com.nexus.catalog.interfaces.rest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.service.CategoryNavigationService;
import com.nexus.catalog.application.service.CategoryManagementService;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.logging.TraceIdFilter;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.security.oauth2.resource.servlet.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = CategoryController.class, excludeAutoConfiguration = {
        SecurityAutoConfiguration.class, OAuth2ResourceServerAutoConfiguration.class
})
@Import({GlobalExceptionHandler.class, TraceIdFilter.class})
class CategoryControllerExceptionHandlingTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CategoryNavigationService categoryNavigationService;

    @MockBean
    private CategoryManagementService categoryManagementService;

    @MockBean
    private CategoryManagementActorResolver actorResolver;

    @Test
    void storeScopeRequiresSellerId() throws Exception {
        mockMvc.perform(get("/api/v1/categories").param("scope", "STORE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }

    @Test
    void globalScopeRejectsSellerId() throws Exception {
        mockMvc.perform(get("/api/v1/categories")
                        .param("scope", "GLOBAL")
                        .param("sellerId", UUID.randomUUID().toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }

    @Test
    void pageAndLimitAreValidated() throws Exception {
        mockMvc.perform(get("/api/v1/categories")
                        .param("scope", "GLOBAL")
                        .param("page", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
        mockMvc.perform(get("/api/v1/categories")
                        .param("scope", "GLOBAL")
                        .param("limit", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }

    @Test
    void categoryProductFiltersAreValidated() throws Exception {
        UUID categoryId = UUID.randomUUID();

        mockMvc.perform(get("/api/v1/categories/{id}/products", categoryId)
                        .param("scope", "GLOBAL")
                        .param("condition", "LIKE_NEW"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
        mockMvc.perform(get("/api/v1/categories/{id}/products", categoryId)
                        .param("scope", "GLOBAL")
                        .param("sort", "name"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
        mockMvc.perform(get("/api/v1/categories/{id}/products", categoryId)
                        .param("scope", "GLOBAL")
                        .param("minPrice", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
        mockMvc.perform(get("/api/v1/categories/{id}/products", categoryId)
                        .param("scope", "GLOBAL")
                        .param("minPrice", "20")
                        .param("maxPrice", "10"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }
}
