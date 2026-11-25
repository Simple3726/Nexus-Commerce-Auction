package com.nexus.user.interfaces.rest;

import com.nexus.common.api.ApiResponse;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.domain.model.address.AdminCatalogMetadata;
import com.nexus.user.domain.model.address.AdminDivisionMerger;
import com.nexus.user.domain.model.address.AdminProvince;
import com.nexus.user.domain.model.address.AdminWard;
import com.nexus.user.domain.port.address.AddressVerificationService;
import com.nexus.user.domain.port.address.AdministrativeDivisionCatalog;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/users/addresses/admin-divisions")
@RequiredArgsConstructor
@Tag(name = "Administrative Divisions", description = "Unified versioned 2-level Vietnam administrative catalog with carrier mapping")
public class AdminDivisionController {

    private final AdministrativeDivisionCatalog divisionCatalog;
    private final AddressVerificationService addressVerificationService;

    public record CatalogStatusResponse(
            String version,
            String administrativeModel,
            String effectiveFrom,
            int provinceCount,
            int wardCount,
            boolean spatialBoundaryAvailable,
            boolean authoritativeCatalog,
            String sourceName,
            String checksum,
            String rolloutMode,
            boolean rolloutReadyForEnforce,
            String note
    ) {}

    @GetMapping("/metadata")
    @Operation(summary = "Get administrative catalog metadata & verification rollout status")
    public ApiResponse<CatalogStatusResponse> metadata() {
        AdminCatalogMetadata meta = divisionCatalog.metadata();
        return ApiResponse.ok(new CatalogStatusResponse(
                meta.version(),
                meta.administrativeModel(),
                meta.effectiveFrom(),
                meta.provinceCount(),
                meta.wardCount(),
                meta.spatialBoundaryAvailable(),
                divisionCatalog.isAuthoritative(),
                meta.sourceName(),
                meta.checksum(),
                addressVerificationService.currentMode().name(),
                addressVerificationService.isRolloutReadyForEnforce(),
                meta.note()
        ), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/provinces")
    @Operation(summary = "List 2-level provinces / centrally-run cities")
    public ApiResponse<List<AdminProvince>> listProvinces() {
        return ApiResponse.ok(divisionCatalog.listProvinces(), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/wards")
    @Operation(summary = "List wards / communes / special zones by province code or canonical name")
    public ApiResponse<List<AdminWard>> listWards(@RequestParam("provinceCode") String provinceCode) {
        return ApiResponse.ok(divisionCatalog.listWardsByProvince(provinceCode), MDC.get(TraceIdFilter.MDC_KEY));
    }

    @GetMapping("/mergers")
    @Operation(summary = "List historical pre-July-2025 to post-July-2025 province merger mappings")
    public ApiResponse<List<AdminDivisionMerger>> listMergers() {
        return ApiResponse.ok(divisionCatalog.listMergers(), MDC.get(TraceIdFilter.MDC_KEY));
    }
}
