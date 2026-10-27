package com.nexus.catalog.interfaces.rest.dto;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.exception.BusinessException;
import java.io.IOException;
import lombok.Getter;
import lombok.ToString;

/**
 * Request contract for Admin Category PATCH update (F29).
 * Category move/reparenting is discontinued in Phase 1; any presence
 * of parentId (even null) is strictly rejected.
 */
@JsonDeserialize(using = AdminUpdateCategoryRequest.Deserializer.class)
@Getter
@ToString
public class AdminUpdateCategoryRequest {

    private final String name;
    private final boolean nameSpecified;

    public AdminUpdateCategoryRequest(String name, boolean nameSpecified) {
        this.name = name;
        this.nameSpecified = nameSpecified;
    }

    public static class Deserializer extends JsonDeserializer<AdminUpdateCategoryRequest> {
        @Override
        public AdminUpdateCategoryRequest deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
            JsonNode node = p.getCodec().readTree(p);
            if (node == null || node.isNull() || !node.isObject()) {
                return new AdminUpdateCategoryRequest(null, false);
            }

            if (node.has("parentId") || node.has("parent_id")) {
                throw new BusinessException(CatalogErrorCode.INVALID_REQUEST,
                        "Category parentId cannot be updated; category move is not supported");
            }

            String name = null;
            boolean nameSpecified = node.has("name");
            if (nameSpecified) {
                JsonNode nameNode = node.get("name");
                name = (nameNode == null || nameNode.isNull()) ? null : nameNode.asText();
            }

            return new AdminUpdateCategoryRequest(name, nameSpecified);
        }
    }
}
