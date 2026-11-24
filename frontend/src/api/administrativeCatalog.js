import { request } from './client';

let provincesCache = null;
const wardsCache = new Map();
let metadataCache = null;

function normalizeAdminText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/^tp\.?\s+/i, 'thanh pho ')
    .replace(/^(thanh pho|tinh|phuong|xa|thi tran|dac khu)\s+/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export async function fetchAdminCatalogMetadata({ useCache = true } = {}) {
  if (useCache && metadataCache) return metadataCache;
  const res = await request('/users/addresses/admin-divisions/metadata', {
    method: 'GET',
    skipAuthRedirect: true,
  });
  const data = res?.data || res;
  if (data) metadataCache = data;
  return data;
}

/**
 * Fetch authoritative versioned 2-level provinces (NO legacy 63-province fallback).
 */
export async function fetchAdminProvinces({ useCache = true } = {}) {
  if (useCache && Array.isArray(provincesCache) && provincesCache.length > 0) {
    return provincesCache;
  }
  const res = await request('/users/addresses/admin-divisions/provinces', {
    method: 'GET',
    skipAuthRedirect: true,
  });
  const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
  if (list.length > 0) {
    provincesCache = list;
  }
  return list;
}

/**
 * Fetch 2-level wards / communes by unified provinceCode (or canonical name).
 */
export async function fetchAdminWards(provinceCode, { useCache = true } = {}) {
  if (!provinceCode) return [];
  const key = String(provinceCode).trim();
  if (useCache && wardsCache.has(key)) {
    return wardsCache.get(key);
  }
  const res = await request(
    `/users/addresses/admin-divisions/wards?provinceCode=${encodeURIComponent(key)}`,
    {
      method: 'GET',
      skipAuthRedirect: true,
    }
  );
  const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
  wardsCache.set(key, list);
  return list;
}

export function findCatalogProvince(provinces, codeOrName) {
  if (!Array.isArray(provinces) || !codeOrName) return null;
  const raw = String(codeOrName).trim();
  const norm = normalizeAdminText(raw);
  return (
    provinces.find((p) => {
      if (String(p.code).toLowerCase() === raw.toLowerCase()) return true;
      if (p.ghnProvinceId !== undefined && p.ghnProvinceId !== null && String(p.ghnProvinceId) === raw) return true;
      if (normalizeAdminText(p.name) === norm) return true;
      if (p.ghnProvinceName && normalizeAdminText(p.ghnProvinceName) === norm) return true;
      if (Array.isArray(p.aliases)) {
        return p.aliases.some((a) => normalizeAdminText(a) === norm);
      }
      return false;
    }) || null
  );
}

export function findCatalogWard(wards, codeOrName) {
  if (!Array.isArray(wards) || !codeOrName) return null;
  const raw = String(codeOrName).trim();
  const norm = normalizeAdminText(raw);
  return (
    wards.find((w) => {
      if (String(w.code).toLowerCase() === raw.toLowerCase()) return true;
      if (w.ghnWardId !== undefined && w.ghnWardId !== null && String(w.ghnWardId) === raw) return true;
      if (normalizeAdminText(w.name) === norm) return true;
      if (Array.isArray(w.aliases)) {
        return w.aliases.some((a) => normalizeAdminText(a) === norm);
      }
      return false;
    }) || null
  );
}

export function clearAdminCatalogCache() {
  provincesCache = null;
  wardsCache.clear();
  metadataCache = null;
}
