# Vietnam 2-Level Administrative Catalog — Data Provenance & Licensing

This directory stores the reproducible input snapshot used by `../generate_vn_admin_catalog.mjs` to generate:
- `src/main/resources/address/vn-admin-divisions-v2.json`
- `src/main/resources/db/migration/V17__create_admin_catalog_tables.sql`

## Three-Tier Provenance Distinction

1. **Government Legal Authority (Enacted Law)**
   - **NQ 202/2025/QH15** (effective `2025-07-01`): Consolidation from 63 provinces to 34 provincial units.
   - **Quyết định 19/2025/QĐ-TTg** (issued `2025-06-30`, effective `2025-07-01`): Authoritative 2-level directory & coding standard (`34` provinces, `3,321` communes/wards/special zones).
   - **2026 Amendments Effective by Nov 2026:**
     - `30/2026/QH16` & `237/NQ-UBTVQH16` (effective `2026-04-30`): Thành phố Đồng Nai + 10 communes -> phường.
     - `36/2026/QH16` (effective `2026-09-01`): Thành phố Quảng Ninh.
     - `39/2026/QH16` & `388/NQ-UBTVQH16` (effective `2026-09-20`): Thành phố Bắc Ninh + 12 communes -> phường.

2. **Official Government Portals / Primary Publication**
   - Legal Portal: `https://vanban.chinhphu.vn/?pageid=27160&docid=214409` (official signed image PDF `19ttg.signed.pdf`).
   - NSO Catalog Portal: `https://danhmuchanhchinh.nso.gov.vn/` (Vietnam National Statistics Office / Cục Thống kê).

3. **Third-Party Derived Dataset (Machine-Readable Ingest Snapshot)**
   - **Snapshot file:** `thanglequoc_vn_units_v5.2.0.json`
   - **Upstream repository:** `thanglequoc/vietnamese-provinces-database` (`v5.2.0`, generated `2026-09-20T13:13:17Z`, ingested from NSO DVHCVN SOAP API).
   - **License:** **MIT License** (see `MIT-LICENSE-vietnamese-provinces-database.txt`). This snapshot is a third-party MIT-licensed transformation of government data, **not** an official government-issued JSON file itself.
   - **Independent Cross-Check:** Verified `0` code discrepancies and `0` parent-province mismatches across all `34` provinces and `3,321` wards/communes/special zones against `https://provinces.open-api.vn/api/v2/`. (Note: `provinces.open-api.vn` repo is GPL-3.0-or-later and was used strictly as an independent verification API; zero GPL files or code are redistributed in NEXUS.)
   - **Canonical Catalog Digest (`vn-2level-2026.09`):** `sha256:c9a2cc57a588ad420b8066cc25412f4f33982b356ac115a829c734f3f7d05547`.

## Identifier & Merger Boundaries

- `official_code`: Government NSO 2-digit province code (`01..96`) and 5-digit ward code (`00004..32248`). Never assumed globally immutable across consolidations (e.g., `52` shifted from `Tỉnh Bình Định` to consolidated `Tỉnh Gia Lai` under NQ 202/2025/QH15).
- `nexus_code`: Release-scoped NEXUS identifier (`VN-{official_province}` / `VN-{official_province}-{official_ward}`).
- `admin_division_mergers`: Covers all **36** province-level NQ 202/2025/QH15 transitions (`29` retired old codes + `7` code-reassigned/renamed origin provinces). Commune/ward-level pre-2025 consolidation mappings (~10,035 -> 3,321 including split communes) are **out of B1 scope** and are never auto-converted.
- `admin_carrier_mappings`: All `3,355` GHN rows (`34` provinces + `3,321` wards) are initialized as `UNMAPPED` (`carrier_unit_id = NULL`) until authenticated GHN `/v3/master-data` reconciliation in Phase B2.
