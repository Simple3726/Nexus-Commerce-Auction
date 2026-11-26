package com.nexus.user.infrastructure.config;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import org.springframework.boot.jackson.JsonComponent;
import org.springframework.data.domain.Page;
import org.springframework.data.web.config.EnableSpringDataWebSupport;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.springframework.data.web.config.EnableSpringDataWebSupport.PageSerializationMode.VIA_DTO;

@JsonComponent
@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)
public class PageJsonConfig {

    /**
     * Custom Jackson serializer for Spring Data {@link Page} that eliminates
     * {@code Serializing PageImpl instances as-is is not supported} warnings while preserving
     * top-level pagination fields ({@code content}, {@code totalElements}, {@code totalPages},
     * {@code number}, {@code size}, {@code numberOfElements}, {@code first}, {@code last}, {@code empty})
     * expected by existing frontend clients, alongside the nested {@code page} metadata object.
     */
    @SuppressWarnings("rawtypes")
    public static class PageSerializer extends JsonSerializer<Page> {

        @Override
        public void serialize(Page page, JsonGenerator gen, SerializerProvider serializers) throws IOException {
            if (page == null) {
                gen.writeNull();
                return;
            }

            gen.writeStartObject();
            gen.writeObjectField("content", page.getContent());
            gen.writeNumberField("number", page.getNumber());
            gen.writeNumberField("size", page.getSize());
            gen.writeNumberField("totalElements", page.getTotalElements());
            gen.writeNumberField("totalPages", page.getTotalPages());
            gen.writeNumberField("numberOfElements", page.getNumberOfElements());
            gen.writeBooleanField("first", page.isFirst());
            gen.writeBooleanField("last", page.isLast());
            gen.writeBooleanField("empty", page.isEmpty());

            Map<String, Object> pageMeta = new LinkedHashMap<>();
            pageMeta.put("size", page.getSize());
            pageMeta.put("number", page.getNumber());
            pageMeta.put("totalElements", page.getTotalElements());
            pageMeta.put("totalPages", page.getTotalPages());
            gen.writeObjectField("page", pageMeta);
            gen.writeEndObject();
        }
    }
}

