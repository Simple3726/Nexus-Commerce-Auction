package com.nexus.fulfillment.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.nexus.common.exception.BusinessException;
import com.nexus.fulfillment.application.dto.ShippingDtos.Address;
import com.nexus.fulfillment.infrastructure.ghn.GhnClient;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class GhnAddressValidatorTest {

    private final ObjectMapper json = new ObjectMapper();

    @Test
    void rejectsAWardThatDoesNotBelongToTheSelectedProvince() {
        GhnClient client = mock(GhnClient.class);
        when(client.getProvinces()).thenReturn(units(75, "Tỉnh Đồng Nai"));
        when(client.getWardsByProvince(75)).thenReturn(units(26000, "Phường Trấn Biên"));

        GhnAddressValidator validator = new GhnAddressValidator(client);
        Address invalid = new Address("Vũ Văn Chiến", "0967466658", "Hẻm 25 Đường Số 245",
                "Phường Sài Gòn", "Đồng Nai", "Vietnam");

        assertThrows(BusinessException.class, () -> validator.canonicalize(invalid));
    }

    @Test
    void acceptsEquivalentNamesAndUsesTheCanonicalGhnNames() {
        GhnClient client = mock(GhnClient.class);
        when(client.getProvinces()).thenReturn(units(75, "Tỉnh Đồng Nai"));
        when(client.getWardsByProvince(75)).thenReturn(units(26000, "Phường Trấn Biên"));

        Address canonical = new GhnAddressValidator(client).canonicalize(
                new Address("A", "0900000000", "1 Đường A", "Trấn Biên", "Đồng Nai", "Vietnam"));

        assertEquals("Tỉnh Đồng Nai", canonical.city());
        assertEquals("Phường Trấn Biên", canonical.ward());
    }

    private ObjectNode units(long id, String name) {
        ObjectNode root = json.createObjectNode();
        root.putArray("data").addObject().put("_id", id).put("name", name).put("status", 1);
        return root;
    }
}
