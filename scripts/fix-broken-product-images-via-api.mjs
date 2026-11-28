/**
 * Upload replacement studio images for the 2 products with dead Unsplash URLs
 * (ERR_BLOCKED_BY_ORB) via POST /api/v1/media/images -> MinIO (nexus-product-images),
 * then update each product via PATCH /api/v1/products/{id} and verify HTTP 200 OK.
 *
 * Targets:
 *  - 80000001-0000-4000-8000-000000000001: Ghế công thái học cao cấp Herman Miller Aeron Chair B
 *  - 80000001-0000-4000-8000-000000000006: Nồi cơm điện cao tần áp suất Cuckoo Twin Pressure 1.8L
 *
 * Usage (Node 20+):
 *   API_BASE_URL=https://nexuscommerce.online \
 *   NEXUS_EMAIL=<seller-or-admin-email> \
 *   NEXUS_PASSWORD=<password> \
 *   node scripts/fix-broken-product-images-via-api.mjs
 *
 * Or pass an existing SELLER/ADMIN bearer token directly:
 *   API_BASE_URL=https://nexuscommerce.online NEXUS_JWT=<token> node scripts/fix-broken-product-images-via-api.mjs
 *
 * Dry run (validates local image assets & target config without writing):
 *   DRY_RUN=true node scripts/fix-broken-product-images-via-api.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_BASE_URL = (process.env.API_BASE_URL || 'https://nexuscommerce.online').replace(/\/+$/, '');
const DRY_RUN = String(process.env.DRY_RUN || 'false').toLowerCase() === 'true' || process.argv.includes('--dry-run');

const TARGET_PRODUCTS = [
  {
    productId: '80000001-0000-4000-8000-000000000001',
    name: 'Ghế công thái học cao cấp Herman Miller Aeron Chair B',
    assetPath: path.resolve(__dirname, 'assets', 'herman-miller-aeron-chair-b.jpg'),
    fileName: 'herman-miller-aeron-chair-b.jpg',
    contentType: 'image/jpeg',
  },
  {
    productId: '80000001-0000-4000-8000-000000000006',
    name: 'Nồi cơm điện cao tần áp suất Cuckoo Twin Pressure 1.8L',
    assetPath: path.resolve(__dirname, 'assets', 'cuckoo-twin-pressure-1-8l.jpg'),
    fileName: 'cuckoo-twin-pressure-1-8l.jpg',
    contentType: 'image/jpeg',
  },
];

function assertValidLocalJpeg(assetPath) {
  if (!fs.existsSync(assetPath)) {
    throw new Error(`Missing local asset: ${assetPath}`);
  }
  const bytes = fs.readFileSync(assetPath);
  if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024) {
    throw new Error(`Invalid file size (${bytes.length} bytes) for ${assetPath}; must be 1B..5MB`);
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new Error(`File does not have valid JPEG magic bytes: ${assetPath}`);
  }
  return bytes;
}

async function resolveAccessToken() {
  if (process.env.NEXUS_JWT && process.env.NEXUS_JWT.trim()) {
    return process.env.NEXUS_JWT.trim();
  }
  const email = (process.env.NEXUS_EMAIL || '').trim();
  const password = process.env.NEXUS_PASSWORD || '';
  if (!email || !password) {
    throw new Error('Provide either NEXUS_JWT or both NEXUS_EMAIL and NEXUS_PASSWORD (owning SELLER or ADMIN)');
  }

  const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(15000),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Login failed (${res.status}): ${JSON.stringify(payload)}`);
  }
  const token =
    payload?.data?.accessToken ||
    payload?.data?.access_token ||
    payload?.accessToken ||
    payload?.access_token;
  if (!token) {
    throw new Error('Login succeeded but access token was missing from response');
  }
  return token;
}

async function uploadToMediaApi(token, bytes, fileName, contentType) {
  const form = new FormData();
  form.append('files', new Blob([bytes], { type: contentType }), fileName);

  const res = await fetch(`${API_BASE_URL}/api/v1/media/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    signal: AbortSignal.timeout(20000),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`POST /api/v1/media/images failed (${res.status}): ${JSON.stringify(payload)}`);
  }
  const uploaded = Array.isArray(payload?.data) ? payload.data[0] : null;
  if (!uploaded?.url) {
    throw new Error(`Upload succeeded but returned no URL: ${JSON.stringify(payload)}`);
  }
  return uploaded.url;
}

async function patchProductPrimaryImage(token, productId, imageUrl) {
  const res = await fetch(`${API_BASE_URL}/api/v1/products/${productId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      images: [
        {
          imageUrl,
          isPrimary: true,
          sortOrder: 0,
        },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`PATCH /api/v1/products/${productId} failed (${res.status}): ${JSON.stringify(payload)}`);
  }
  return payload;
}

async function verifyMinioPublicUrl(url) {
  const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok || !contentType.startsWith('image/')) {
    throw new Error(`Verification failed for ${url}: HTTP ${res.status}, content-type=${contentType}`);
  }
}

async function main() {
  console.log('=== Fix 2 Broken Product Images via POST /api/v1/media/images ===');
  console.log(`Target API: ${API_BASE_URL}`);
  console.log(`Mode      : ${DRY_RUN ? 'DRY RUN (asset check only)' : 'LIVE'}\n`);

  const prepared = TARGET_PRODUCTS.map((target) => {
    const bytes = assertValidLocalJpeg(target.assetPath);
    console.log(`[ASSET OK] ${target.productId} -> ${target.fileName} (${bytes.length} bytes, JPEG)`);
    return { ...target, bytes };
  });

  if (DRY_RUN) {
    console.log('\nDry run passed. Re-run without DRY_RUN and with NEXUS_JWT or NEXUS_EMAIL/NEXUS_PASSWORD to upload.');
    return;
  }

  const token = await resolveAccessToken();
  for (const item of prepared) {
    const uploadedUrl = await uploadToMediaApi(token, item.bytes, item.fileName, item.contentType);
    console.log(`[UPLOADED] ${item.productId} -> ${uploadedUrl}`);
    await patchProductPrimaryImage(token, item.productId, uploadedUrl);
    console.log(`[PATCHED ] ${item.productId} (${item.name})`);
    await verifyMinioPublicUrl(uploadedUrl);
    console.log(`[VERIFIED] HTTP 200 OK image/* -> ${uploadedUrl}\n`);
  }

  console.log('All 2 products migrated to MinIO nexus-product-images successfully.');
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
