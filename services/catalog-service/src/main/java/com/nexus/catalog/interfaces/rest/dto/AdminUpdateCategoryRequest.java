package com.nexus.catalog.interfaces.rest.dto;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.io.IOException;
import java.util.UUID;
import lombok.Getter;
import lombok.ToString;

/**
 * Request contract for Admin Category PATCH update and move (F29).
 * Strictly distinguishes between omitted, explicit null, and specified value.
 */
@JsonDeserialize(using = AdminUpdateCategoryRequest.Deserializer.class)
@Getter
@ToString
public class AdminUpdateCategoryRequest {

    private final String name;
    private final boolean nameSpecified;
    private final UUID parentId;
    private final boolean parentIdSpecified;

    public AdminUpdateCategoryRequest(String name, boolean nameSpecified, UUID parentId, boolean parentIdSpecified) {
        this.name = name;
        this.nameSpecified = nameSpecified;
        this.parentId = parentId;
        this.parentIdSpecified = parentIdSpecified;
    }

    public static class Deserializer extends JsonDeserializer<AdminUpdateCategoryRequest> {
        @Override
        public AdminUpdateCategoryRequest deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
            JsonNode node = p.getCodec().readTree(p);
            if (node == null || node.isNull() || !node.isObject()) {
                return new AdminUpdateCategoryRequest(null, false, null, false);
            }

            String name = null;
            boolean nameSpecified = node.has("name");
            if (nameSpecified) {
                JsonNode nameNode = node.get("name");
                name = (nameNode == null || nameNode.isNull()) ? null : nameNode.asText();
            }

            UUID parentId = null;
            boolean parentIdSpecified = node.has("parentId");
            if (parentIdSpecified) {
                JsonNode parentNode = node.get("parentId");
                if (parentNode != null && !parentNode.isNull()) {
                    String parentText = parentNode.asText();
                    if (parentText.isBlank()) {
                        parentId = null;
                    } else {
                        try {
                            parentId = UUID.fromString(parentText.trim());
                        } catch (IllegalArgumentException ex) {
                            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                                    "parentId must be a valid UUID or null");
                        }
                    }
                }
            }

            return new AdminUpdateCategoryRequest(name, nameSpecified, parentId, parentIdSpecified);
        }
    }
}
