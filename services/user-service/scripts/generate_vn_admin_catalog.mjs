#!/usr/bin/env node
/**
 * Reproducible generator for NEXUS authoritative 2-level Vietnam administrative catalog.
 *
 * Primary dataset: thanglequoc/vietnamese-provinces-database v5.2.0 (MIT License)
 *   - Source: Vietnam NSO / GSO DVHCVN SOAP API
 *   - Legal basis: Quyết định 19/2025/QĐ-TTg (effective 2025-07-01),
 *                  Nghị quyết 202/2025/QH15 (province consolidation),
 *                  Nghị quyết 30/2026/QH16 & 237/NQ-UBTVQH16 (2026-04-30),
 *                  Nghị quyết 36/2026/QH16 (2026-09-01),
 *                  Nghị quyết 39/2026/QH16 & 388/NQ-UBTVQH16 (2026-09-20).
 *
 * Cross-validated against provinces.open-api.vn/api/v2/ (34 provinces, 3,321 wards).
 * GHN carrier mappings default strictly to UNMAPPED (no synthetic/guessed carrier IDs).
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceRoot = path.resolve(__dirname, '..');

const inputPath = process.argv.includes('--input')
  ? process.argv[process.argv.indexOf('--input') + 1]
  : path.resolve(__dirname, 'source/thanglequoc_vn_units_v5.2.0.json');

const outJsonPath = path.resolve(serviceRoot, 'src/main/resources/address/vn-admin-divisions-v2.json');
const outSqlPath = path.resolve(serviceRoot, 'src/main/resources/db/migration/V17__create_admin_catalog_tables.sql');

const CATALOG_VERSION = 'vn-2level-2026.09';
const EFFECTIVE_FROM = '2026-09-20';
const SOURCE_NAME = 'Vietnam NSO/DVHCVN via thanglequoc/vietnamese-provinces-database v5.2.0 (MIT)';
const LEGAL_BASIS = 'QĐ 19/2025/QĐ-TTg; NQ 202/2025/QH15; NQ 30/2026/QH16; NQ 237/NQ-UBTVQH16; NQ 36/2026/QH16; NQ 39/2026/QH16; NQ 388/NQ-UBTVQH16';

// Historical single-province level upgrades (same official code & territory, title upgraded in 2025/2026)
const HISTORICAL_PROVINCE_NAME_ALIASES = {
  '22': ['Tỉnh Quảng Ninh'],
  '24': ['Tỉnh Bắc Ninh'],
  '46': ['Tỉnh Thừa Thiên Huế', 'Thừa Thiên Huế'],
  '75': ['Tỉnh Đồng Nai'],
};

// Explicit pre-July-2025 -> post-July-2025 province consolidation map (NQ 202/2025/QH15)
// Stored strictly in admin_division_mergers; NEVER treated as silent province aliases.
const NQ_202_PROVINCE_MERGERS = [
  { oldCode: '02', oldName: 'Tỉnh Hà Giang', newCode: '08', newName: 'Tỉnh Tuyên Quang', note: 'Merged Hà Giang + Tuyên Quang' },
  { oldCode: '06', oldName: 'Tỉnh Bắc Kạn', newCode: '19', newName: 'Tỉnh Thái Nguyên', note: 'Merged Bắc Kạn + Thái Nguyên' },
  { oldCode: '10', oldName: 'Tỉnh Lào Cai', newCode: '15', newName: 'Tỉnh Lào Cai', note: 'Merged Lào Cai + Yên Bái; consolidated official code 15' },
  { oldCode: '15', oldName: 'Tỉnh Yên Bái', newCode: '15', newName: 'Tỉnh Lào Cai', note: 'Yên Bái consolidated with Lào Cai into Tỉnh Lào Cai (code 15)' },
  { oldCode: '17', oldName: 'Tỉnh Hoà Bình', newCode: '25', newName: 'Tỉnh Phú Thọ', note: 'Merged Hoà Bình + Vĩnh Phúc + Phú Thọ' },
  { oldCode: '24', oldName: 'Tỉnh Bắc Giang', newCode: '24', newName: 'Thành phố Bắc Ninh', note: 'Merged Bắc Giang + Bắc Ninh; consolidated official code 24; upgraded 2026-09-20' },
  { oldCode: '26', oldName: 'Tỉnh Vĩnh Phúc', newCode: '25', newName: 'Tỉnh Phú Thọ', note: 'Merged Hoà Bình + Vĩnh Phúc + Phú Thọ' },
  { oldCode: '27', oldName: 'Tỉnh Bắc Ninh', newCode: '24', newName: 'Thành phố Bắc Ninh', note: 'Merged Bắc Giang + Bắc Ninh; old code 27 retired, consolidated code 24' },
  { oldCode: '30', oldName: 'Tỉnh Hải Dương', newCode: '31', newName: 'Thành phố Hải Phòng', note: 'Merged Hải Dương + Thành phố Hải Phòng' },
  { oldCode: '34', oldName: 'Tỉnh Thái Bình', newCode: '33', newName: 'Tỉnh Hưng Yên', note: 'Merged Thái Bình + Hưng Yên' },
  { oldCode: '35', oldName: 'Tỉnh Hà Nam', newCode: '37', newName: 'Tỉnh Ninh Bình', note: 'Merged Hà Nam + Nam Định + Ninh Bình' },
  { oldCode: '36', oldName: 'Tỉnh Nam Định', newCode: '37', newName: 'Tỉnh Ninh Bình', note: 'Merged Hà Nam + Nam Định + Ninh Bình' },
  { oldCode: '44', oldName: 'Tỉnh Quảng Bình', newCode: '44', newName: 'Tỉnh Quảng Trị', note: 'Merged Quảng Bình + Quảng Trị; consolidated official code 44' },
  { oldCode: '45', oldName: 'Tỉnh Quảng Trị', newCode: '44', newName: 'Tỉnh Quảng Trị', note: 'Merged Quảng Bình + Quảng Trị; old code 45 retired, consolidated code 44' },
  { oldCode: '49', oldName: 'Tỉnh Quảng Nam', newCode: '48', newName: 'Thành phố Đà Nẵng', note: 'Merged Quảng Nam + Thành phố Đà Nẵng' },
  { oldCode: '52', oldName: 'Tỉnh Bình Định', newCode: '52', newName: 'Tỉnh Gia Lai', note: 'Merged Bình Định + Gia Lai; consolidated official code 52' },
  { oldCode: '54', oldName: 'Tỉnh Phú Yên', newCode: '66', newName: 'Tỉnh Đắk Lắk', note: 'Merged Phú Yên + Đắk Lắk' },
  { oldCode: '58', oldName: 'Tỉnh Ninh Thuận', newCode: '56', newName: 'Tỉnh Khánh Hoà', note: 'Merged Ninh Thuận + Khánh Hoà' },
  { oldCode: '60', oldName: 'Tỉnh Bình Thuận', newCode: '68', newName: 'Tỉnh Lâm Đồng', note: 'Merged Bình Thuận + Đắk Nông + Lâm Đồng' },
  { oldCode: '62', oldName: 'Tỉnh Kon Tum', newCode: '51', newName: 'Tỉnh Quảng Ngãi', note: 'Merged Kon Tum + Quảng Ngãi' },
  { oldCode: '64', oldName: 'Tỉnh Gia Lai', newCode: '52', newName: 'Tỉnh Gia Lai', note: 'Merged Bình Định + Gia Lai; old code 64 retired, consolidated code 52' },
  { oldCode: '67', oldName: 'Tỉnh Đắk Nông', newCode: '68', newName: 'Tỉnh Lâm Đồng', note: 'Merged Bình Thuận + Đắk Nông + Lâm Đồng' },
  { oldCode: '70', oldName: 'Tỉnh Bình Phước', newCode: '75', newName: 'Thành phố Đồng Nai', note: 'Merged Bình Phước + Đồng Nai; upgraded 2026-04-30' },
  { oldCode: '72', oldName: 'Tỉnh Tây Ninh', newCode: '80', newName: 'Tỉnh Tây Ninh', note: 'Merged Long An + Tây Ninh; old code 72 retired, consolidated code 80' },
  { oldCode: '74', oldName: 'Tỉnh Bình Dương', newCode: '79', newName: 'Thành phố Hồ Chí Minh', note: 'Merged Bình Dương + Bà Rịa - Vũng Tàu + Thành phố Hồ Chí Minh' },
  { oldCode: '77', oldName: 'Tỉnh Bà Rịa - Vũng Tàu', newCode: '79', newName: 'Thành phố Hồ Chí Minh', note: 'Merged Bình Dương + Bà Rịa - Vũng Tàu + Thành phố Hồ Chí Minh' },
  { oldCode: '80', oldName: 'Tỉnh Long An', newCode: '80', newName: 'Tỉnh Tây Ninh', note: 'Merged Long An + Tây Ninh; consolidated official code 80' },
  { oldCode: '82', oldName: 'Tỉnh Tiền Giang', newCode: '82', newName: 'Tỉnh Đồng Tháp', note: 'Merged Tiền Giang + Đồng Tháp; consolidated official code 82' },
  { oldCode: '83', oldName: 'Tỉnh Bến Tre', newCode: '86', newName: 'Tỉnh Vĩnh Long', note: 'Merged Bến Tre + Trà Vinh + Vĩnh Long' },
  { oldCode: '84', oldName: 'Tỉnh Trà Vinh', newCode: '86', newName: 'Tỉnh Vĩnh Long', note: 'Merged Bến Tre + Trà Vinh + Vĩnh Long' },
  { oldCode: '87', oldName: 'Tỉnh Đồng Tháp', newCode: '82', newName: 'Tỉnh Đồng Tháp', note: 'Merged Tiền Giang + Đồng Tháp; old code 87 retired, consolidated code 82' },
  { oldCode: '89', oldName: 'Tỉnh An Giang', newCode: '91', newName: 'Tỉnh An Giang', note: 'Merged An Giang + Kiên Giang; old code 89 retired, consolidated code 91' },
  { oldCode: '91', oldName: 'Tỉnh Kiên Giang', newCode: '91', newName: 'Tỉnh An Giang', note: 'Merged An Giang + Kiên Giang; consolidated official code 91' },
  { oldCode: '93', oldName: 'Tỉnh Hậu Giang', newCode: '92', newName: 'Thành phố Cần Thơ', note: 'Merged Hậu Giang + Sóc Trăng + Thành phố Cần Thơ' },
  { oldCode: '94', oldName: 'Tỉnh Sóc Trăng', newCode: '92', newName: 'Thành phố Cần Thơ', note: 'Merged Hậu Giang + Sóc Trăng + Thành phố Cần Thơ' },
  { oldCode: '95', oldName: 'Tỉnh Bạc Liêu', newCode: '96', newName: 'Tỉnh Cà Mau', note: 'Merged Bạc Liêu + Cà Mau' },
];

function swapVietnameseToneStyle(value) {
  return value
    .replace(/oà/g, 'òa').replace(/oá/g, 'óa').replace(/oả/g, 'ỏa').replace(/oã/g, 'õa').replace(/oạ/g, 'ọa')
    .replace(/Oà/g, 'Òa').replace(/Oá/g, 'Óa').replace(/Oả/g, 'Ỏa').replace(/Oã/g, 'Õa').replace(/Oạ/g, 'Ọa')
    .replace(/oè/g, 'òe').replace(/oé/g, 'óe').replace(/oẻ/g, 'ỏe').replace(/oẽ/g, 'õe').replace(/oẹ/g, 'ọe')
    .replace(/uỳ/g, 'ùy').replace(/uý/g, 'úy').replace(/uỷ/g, 'ủy').replace(/uỹ/g, 'ũy').replace(/uỵ/g, 'ụy');
}

function dedupAliases(items, canonicalName) {
  const seen = new Set([canonicalName]);
  const out = [];
  for (const item of items) {
    if (!item) continue;
    const clean = String(item).trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

const rawData = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
if (!Array.isArray(rawData) || rawData.length !== 34) {
  throw new Error(`Expected 34 provinces in input dataset, got ${Array.isArray(rawData) ? rawData.length : typeof rawData}`);
}

const sortedProvinces = [...rawData].sort((a, b) => String(a.Code).localeCompare(String(b.Code)));

const seenProvCodes = new Set();
const seenWardCodes = new Set();

const provinces = sortedProvinces.map((p) => {
  const officialCode = String(p.Code).padStart(2, '0');
  const nexusCode = `VN-${officialCode}`;
  if (seenProvCodes.has(nexusCode)) throw new Error(`Duplicate province code: ${nexusCode}`);
  seenProvCodes.add(nexusCode);

  const canonicalName = p.FullName.normalize('NFC').trim();
  const shortName = p.Name.normalize('NFC').trim();
  const divType = p.AdministrativeUnitShortName.normalize('NFC').trim().toLowerCase();
  const codename = String(p.CodeName || '').trim();
  const toneAlt = swapVietnameseToneStyle(canonicalName);
  const shortToneAlt = swapVietnameseToneStyle(shortName);

  const aliasCandidates = [
    shortName,
    toneAlt !== canonicalName ? toneAlt : null,
    shortToneAlt !== shortName ? shortToneAlt : null,
    divType === 'thành phố' ? `TP. ${shortName}` : null,
    divType === 'thành phố' ? `TP ${shortName}` : null,
    shortName === 'Hồ Chí Minh' ? 'HCM' : null,
    shortName === 'Hồ Chí Minh' ? 'TP.HCM' : null,
    ...(HISTORICAL_PROVINCE_NAME_ALIASES[officialCode] || []),
    officialCode,
    String(Number(officialCode)),
    codename,
    `${divType === 'thành phố' ? 'thanh_pho' : 'tinh'}_${codename}`,
  ];

  const rawWards = [...(p.Wards || [])].sort((a, b) => String(a.Code).localeCompare(String(b.Code)));
  const wards = rawWards.map((w) => {
    const wardOfficialCode = String(w.Code).padStart(5, '0');
    const wardNexusCode = `${nexusCode}-${wardOfficialCode}`;
    if (seenWardCodes.has(wardNexusCode)) throw new Error(`Duplicate ward code: ${wardNexusCode}`);
    seenWardCodes.add(wardNexusCode);

    const wName = w.FullName.normalize('NFC').trim();
    const wShort = w.Name.normalize('NFC').trim();
    const wDivType = w.AdministrativeUnitShortName.normalize('NFC').trim().toLowerCase();
    if (!['phường', 'xã', 'đặc khu'].includes(wDivType)) {
      throw new Error(`Unexpected ward divisionType '${wDivType}' for ${wardNexusCode}`);
    }
    const wCodename = String(w.CodeName || '').trim();
    const wToneAlt = swapVietnameseToneStyle(wName);

    const wAliases = dedupAliases([
      wShort,
      wToneAlt !== wName ? wToneAlt : null,
      wardOfficialCode,
      wCodename,
    ], wName);

    return {
      code: wardNexusCode,
      officialCode: wardOfficialCode,
      name: wName,
      shortName: wShort,
      divisionType: wDivType,
      codename: wCodename,
      ghnWardId: null,
      ghnWardName: null,
      ghnMappingStatus: 'UNMAPPED',
      aliases: wAliases,
    };
  });

  return {
    code: nexusCode,
    officialCode,
    name: canonicalName,
    shortName,
    divisionType: divType,
    codename,
    ghnProvinceId: null,
    ghnProvinceName: null,
    ghnMappingStatus: 'UNMAPPED',
    aliases: dedupAliases(aliasCandidates, canonicalName),
    wards,
  };
});

const totalWards = provinces.reduce((acc, p) => acc + p.wards.length, 0);
if (totalWards !== 3321) {
  throw new Error(`Expected 3321 wards, got ${totalWards}`);
}

const mergers = NQ_202_PROVINCE_MERGERS.map((m) => {
  const newNexus = `VN-${m.newCode}`;
  if (!seenProvCodes.has(newNexus)) {
    throw new Error(`Invalid target merger province code: ${newNexus}`);
  }
  return {
    divisionType: 'PROVINCE',
    oldNexusCode: `VN-${m.oldCode}`,
    oldOfficialCode: m.oldCode,
    oldName: m.oldName,
    newNexusCode: newNexus,
    newOfficialCode: m.newCode,
    newName: m.newName,
    legalBasis: 'NQ 202/2025/QH15',
    effectiveFrom: '2025-07-01',
    notes: m.note,
  };
});

// Compute deterministic SHA-256 over canonical unit payload
const canonicalDigestPayload = JSON.stringify({
  version: CATALOG_VERSION,
  effectiveFrom: EFFECTIVE_FROM,
  provinces: provinces.map((p) => ({
    code: p.code,
    officialCode: p.officialCode,
    name: p.name,
    divisionType: p.divisionType,
    wards: p.wards.map((w) => ({
      code: w.code,
      officialCode: w.officialCode,
      name: w.name,
      divisionType: w.divisionType,
    })),
  })),
});
const checksum = 'sha256:' + crypto.createHash('sha256').update(canonicalDigestPayload, 'utf8').digest('hex');

const catalogJson = {
  version: CATALOG_VERSION,
  administrativeModel: 'TWO_LEVEL',
  effectiveFrom: EFFECTIVE_FROM,
  legalBasis: LEGAL_BASIS,
  sourceName: SOURCE_NAME,
  checksum,
  provinceCount: provinces.length,
  wardCount: totalWards,
  spatialBoundaryAvailable: false,
  note: 'Authoritative 2-level Vietnam administrative catalog (34 provinces/cities, 3,321 wards/communes/special zones). GHN carrier mappings default to UNMAPPED pending live GHN v3 master-data sync; spatial polygons pending Phase B3 PostGIS.',
  provinces,
  mergers,
};

fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
fs.writeFileSync(outJsonPath, JSON.stringify(catalogJson, null, 2) + '\n', 'utf8');

// Generate Flyway V17__create_admin_catalog_tables.sql
const sqlLines = [];
sqlLines.push('-- =====================================================================');
sqlLines.push('-- user_svc :: V17__create_admin_catalog_tables');
sqlLines.push('-- Generated deterministically by scripts/generate_vn_admin_catalog.mjs');
sqlLines.push(`-- Catalog version : ${CATALOG_VERSION} (effective ${EFFECTIVE_FROM})`);
sqlLines.push(`-- Source          : ${SOURCE_NAME}`);
sqlLines.push(`-- Legal basis     : ${LEGAL_BASIS}`);
sqlLines.push(`-- Counts          : ${provinces.length} provinces, ${totalWards} wards/communes/special zones, ${mergers.length} province mergers`);
sqlLines.push(`-- Checksum        : ${checksum}`);
sqlLines.push('-- =====================================================================');
sqlLines.push('SET search_path TO user_svc, public;');
sqlLines.push('');
sqlLines.push(`CREATE TABLE IF NOT EXISTS admin_catalog_releases (
    version                    VARCHAR(40)  PRIMARY KEY,
    effective_from             DATE         NOT NULL,
    is_active                  BOOLEAN      NOT NULL DEFAULT FALSE,
    source_name                VARCHAR(200) NOT NULL,
    legal_basis                VARCHAR(500),
    checksum                   VARCHAR(128) NOT NULL,
    province_count             INTEGER      NOT NULL,
    ward_count                 INTEGER      NOT NULL,
    spatial_boundary_available BOOLEAN      NOT NULL DEFAULT FALSE,
    note                       TEXT,
    created_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_admin_catalog_releases_active
    ON admin_catalog_releases (is_active)
    WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS admin_provinces (
    id              BIGSERIAL    PRIMARY KEY,
    release_version VARCHAR(40)  NOT NULL REFERENCES admin_catalog_releases(version) ON DELETE CASCADE,
    nexus_code      VARCHAR(32)  NOT NULL,
    official_code   VARCHAR(16)  NOT NULL,
    name            VARCHAR(150) NOT NULL,
    short_name      VARCHAR(120) NOT NULL,
    division_type   VARCHAR(40)  NOT NULL,
    codename        VARCHAR(150) NOT NULL,
    aliases_json    JSONB        NOT NULL DEFAULT '[]'::jsonb,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_admin_provinces_release_nexus UNIQUE (release_version, nexus_code),
    CONSTRAINT uq_admin_provinces_release_official UNIQUE (release_version, official_code)
);

CREATE TABLE IF NOT EXISTS admin_wards (
    id                  BIGSERIAL    PRIMARY KEY,
    release_version     VARCHAR(40)  NOT NULL REFERENCES admin_catalog_releases(version) ON DELETE CASCADE,
    province_id         BIGINT       NOT NULL REFERENCES admin_provinces(id) ON DELETE CASCADE,
    province_nexus_code VARCHAR(32)  NOT NULL,
    nexus_code          VARCHAR(32)  NOT NULL,
    official_code       VARCHAR(16)  NOT NULL,
    name                VARCHAR(150) NOT NULL,
    short_name          VARCHAR(120) NOT NULL,
    division_type       VARCHAR(40)  NOT NULL,
    codename            VARCHAR(150) NOT NULL,
    aliases_json        JSONB        NOT NULL DEFAULT '[]'::jsonb,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_admin_wards_division_type CHECK (division_type IN ('phường', 'xã', 'đặc khu')),
    CONSTRAINT uq_admin_wards_release_nexus UNIQUE (release_version, nexus_code),
    CONSTRAINT uq_admin_wards_release_official UNIQUE (release_version, official_code),
    CONSTRAINT fk_admin_wards_province_code FOREIGN KEY (release_version, province_nexus_code)
        REFERENCES admin_provinces(release_version, nexus_code)
);

CREATE INDEX IF NOT EXISTS idx_admin_wards_release_province
    ON admin_wards (release_version, province_nexus_code);

CREATE TABLE IF NOT EXISTS admin_carrier_mappings (
    id                BIGSERIAL    PRIMARY KEY,
    release_version   VARCHAR(40)  NOT NULL REFERENCES admin_catalog_releases(version) ON DELETE CASCADE,
    carrier_code      VARCHAR(30)  NOT NULL,
    division_type     VARCHAR(20)  NOT NULL,
    nexus_code        VARCHAR(32)  NOT NULL,
    carrier_unit_id   BIGINT,
    carrier_unit_name VARCHAR(150),
    mapping_status    VARCHAR(30)  NOT NULL DEFAULT 'UNMAPPED',
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_admin_carrier_div_type CHECK (division_type IN ('PROVINCE', 'WARD')),
    CONSTRAINT chk_admin_carrier_status CHECK (mapping_status IN ('MATCHED', 'UNMAPPED', 'MISMATCH')),
    CONSTRAINT uq_admin_carrier_mapping UNIQUE (release_version, carrier_code, division_type, nexus_code)
);

CREATE INDEX IF NOT EXISTS idx_admin_carrier_mappings_lookup
    ON admin_carrier_mappings (release_version, carrier_code, division_type, mapping_status);

CREATE TABLE IF NOT EXISTS admin_division_mergers (
    id                BIGSERIAL    PRIMARY KEY,
    release_version   VARCHAR(40)  NOT NULL REFERENCES admin_catalog_releases(version) ON DELETE CASCADE,
    division_type     VARCHAR(20)  NOT NULL,
    old_nexus_code    VARCHAR(32)  NOT NULL,
    old_official_code VARCHAR(16),
    old_name          VARCHAR(150) NOT NULL,
    new_nexus_code    VARCHAR(32)  NOT NULL,
    new_official_code VARCHAR(16),
    new_name          VARCHAR(150) NOT NULL,
    legal_basis       VARCHAR(120) NOT NULL,
    effective_from    DATE         NOT NULL,
    notes             VARCHAR(255),
    CONSTRAINT chk_admin_mergers_div_type CHECK (division_type IN ('PROVINCE', 'WARD')),
    CONSTRAINT uq_admin_mergers_entry UNIQUE (release_version, division_type, old_nexus_code, old_name),
    CONSTRAINT fk_admin_mergers_new_province FOREIGN KEY (release_version, new_nexus_code)
        REFERENCES admin_provinces(release_version, nexus_code)
);

-- Seed active release
UPDATE admin_catalog_releases SET is_active = FALSE WHERE is_active = TRUE;

INSERT INTO admin_catalog_releases (
    version, effective_from, is_active, source_name, legal_basis, checksum,
    province_count, ward_count, spatial_boundary_available, note
) VALUES (
    ${sqlLiteral(CATALOG_VERSION)},
    ${sqlLiteral(EFFECTIVE_FROM)},
    TRUE,
    ${sqlLiteral(SOURCE_NAME)},
    ${sqlLiteral(LEGAL_BASIS)},
    ${sqlLiteral(checksum)},
    ${provinces.length},
    ${totalWards},
    FALSE,
    ${sqlLiteral(catalogJson.note)}
);
`);

// Insert 34 provinces in batch
sqlLines.push('-- Seed 34 authoritative 2-level provinces / centrally-run cities');
sqlLines.push('INSERT INTO admin_provinces (release_version, nexus_code, official_code, name, short_name, division_type, codename, aliases_json) VALUES');
sqlLines.push(
  provinces
    .map((p) =>
      `(${sqlLiteral(CATALOG_VERSION)}, ${sqlLiteral(p.code)}, ${sqlLiteral(p.officialCode)}, ${sqlLiteral(p.name)}, ${sqlLiteral(p.shortName)}, ${sqlLiteral(p.divisionType)}, ${sqlLiteral(p.codename)}, ${sqlLiteral(JSON.stringify(p.aliases))}::jsonb)`
    )
    .join(',\n') + ';'
);
sqlLines.push('');

// Insert 3,321 wards in chunked batches of 250 using CTE/subquery province lookup
sqlLines.push('-- Seed 3,321 authoritative communes / wards / special zones');
const allWardsFlat = [];
for (const p of provinces) {
  for (const w of p.wards) {
    allWardsFlat.push({ pCode: p.code, w });
  }
}

const CHUNK = 250;
for (let i = 0; i < allWardsFlat.length; i += CHUNK) {
  const slice = allWardsFlat.slice(i, i + CHUNK);
  sqlLines.push(
    'INSERT INTO admin_wards (release_version, province_id, province_nexus_code, nexus_code, official_code, name, short_name, division_type, codename, aliases_json)'
  );
  sqlLines.push(
    'SELECT v.release_version, p.id, v.province_nexus_code, v.nexus_code, v.official_code, v.name, v.short_name, v.division_type, v.codename, v.aliases_json'
  );
  sqlLines.push('FROM (VALUES');
  sqlLines.push(
    slice
      .map(({ pCode, w }) =>
        `  (${sqlLiteral(CATALOG_VERSION)}, ${sqlLiteral(pCode)}, ${sqlLiteral(w.code)}, ${sqlLiteral(w.officialCode)}, ${sqlLiteral(w.name)}, ${sqlLiteral(w.shortName)}, ${sqlLiteral(w.divisionType)}, ${sqlLiteral(w.codename)}, ${sqlLiteral(JSON.stringify(w.aliases))}::jsonb)`
      )
      .join(',\n')
  );
  sqlLines.push(
    ') AS v(release_version, province_nexus_code, nexus_code, official_code, name, short_name, division_type, codename, aliases_json)'
  );
  sqlLines.push(
    'JOIN admin_provinces p ON p.release_version = v.release_version AND p.nexus_code = v.province_nexus_code;'
  );
  sqlLines.push('');
}

// Seed initial UNMAPPED GHN carrier mapping rows (all provinces & wards, zero invented IDs)
sqlLines.push('-- Initialize explicit UNMAPPED GHN carrier mappings (live GHN v3 IDs pending carrier sync)');
sqlLines.push(`INSERT INTO admin_carrier_mappings (release_version, carrier_code, division_type, nexus_code, carrier_unit_id, carrier_unit_name, mapping_status)
SELECT release_version, 'GHN', 'PROVINCE', nexus_code, NULL, NULL, 'UNMAPPED'
FROM admin_provinces WHERE release_version = ${sqlLiteral(CATALOG_VERSION)};

INSERT INTO admin_carrier_mappings (release_version, carrier_code, division_type, nexus_code, carrier_unit_id, carrier_unit_name, mapping_status)
SELECT release_version, 'GHN', 'WARD', nexus_code, NULL, NULL, 'UNMAPPED'
FROM admin_wards WHERE release_version = ${sqlLiteral(CATALOG_VERSION)};
`);

// Seed province consolidation mergers (NQ 202/2025/QH15)
sqlLines.push('-- Seed explicit pre-July-2025 -> post-July-2025 province merger records (NQ 202/2025/QH15)');
sqlLines.push('INSERT INTO admin_division_mergers (release_version, division_type, old_nexus_code, old_official_code, old_name, new_nexus_code, new_official_code, new_name, legal_basis, effective_from, notes) VALUES');
sqlLines.push(
  mergers
    .map((m) =>
      `(${sqlLiteral(CATALOG_VERSION)}, ${sqlLiteral(m.divisionType)}, ${sqlLiteral(m.oldNexusCode)}, ${sqlLiteral(m.oldOfficialCode)}, ${sqlLiteral(m.oldName)}, ${sqlLiteral(m.newNexusCode)}, ${sqlLiteral(m.newOfficialCode)}, ${sqlLiteral(m.newName)}, ${sqlLiteral(m.legalBasis)}, ${sqlLiteral(m.effectiveFrom)}, ${sqlLiteral(m.notes)})`
    )
    .join(',\n') + ';'
);
sqlLines.push('');

fs.mkdirSync(path.dirname(outSqlPath), { recursive: true });
fs.writeFileSync(outSqlPath, sqlLines.join('\n'), 'utf8');

console.log(`Generated ${outJsonPath}`);
console.log(`Generated ${outSqlPath}`);
console.log(`Provinces: ${provinces.length}, Wards: ${totalWards}, Mergers: ${mergers.length}`);
console.log(`Checksum: ${checksum}`);
