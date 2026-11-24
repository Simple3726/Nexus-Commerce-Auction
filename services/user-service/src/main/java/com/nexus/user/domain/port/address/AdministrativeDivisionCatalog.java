package com.nexus.user.domain.port.address;

import com.nexus.user.domain.model.address.AdminCatalogMetadata;
import com.nexus.user.domain.model.address.AdminDivisionMerger;
import com.nexus.user.domain.model.address.AdminProvince;
import com.nexus.user.domain.model.address.AdminWard;

import java.util.List;
import java.util.Optional;

public interface AdministrativeDivisionCatalog {

    AdminCatalogMetadata metadata();

    List<AdminProvince> listProvinces();

    List<AdminWard> listWardsByProvince(String provinceCodeOrName);

    Optional<AdminProvince> findProvince(String codeOrName);

    Optional<AdminWard> findWard(String provinceCode, String wardCodeOrName);

    default List<AdminDivisionMerger> listMergers() {
        return List.of();
    }

    default Optional<AdminDivisionMerger> findMerger(String divisionType, String legacyCodeOrName) {
        return Optional.empty();
    }

    default boolean isAuthoritative() {
        return true;
    }

    default boolean isDegradedFallback() {
        return !isAuthoritative();
    }
}
