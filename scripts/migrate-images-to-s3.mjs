/**
 * Migrate external image URLs (e.g. Unsplash) and inline base64 data URIs
 * stored in PostgreSQL into S3-compatible object storage (MinIO local or AWS S3 prod),
 * then update the database columns to point to the new object storage URLs.
 *
 * Usage:
 *   cd scripts && npm install
 *   node migrate-images-to-s3.mjs
 *
 * Dry run (no writes to S3 or DB):
 *   DRY_RUN=true node migrate-images-to-s3.mjs    (or in PowerShell: $env:DRY_RUN="true"; node migrate-images-to-s3.mjs)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  S3Client,
  PutObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketPolicyCommand,
} from '@aws-sdk/client-s3';
import pg from 'pg';

const { Pool } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(rootEnvPath);
}

function resolvePgConfig() {
  const jdbcUrl = process.env.CATALOG_DB_URL || process.env.USER_DB_URL || process.env.DB_URL || '';
  let parsed = null;
  if (jdbcUrl) {
    try {
      parsed = new URL(jdbcUrl.replace(/^jdbc:/i, ''));
    } catch {
      parsed = null;
    }
  }

  const host = process.env.PGHOST || parsed?.hostname || process.env.SUPABASE_HOST || process.env.DB_HOST || 'localhost';
  const port = Number(process.env.PGPORT || parsed?.port || process.env.SUPABASE_PORT || 5432);
  const database = process.env.PGDATABASE || (parsed?.pathname ? parsed.pathname.replace(/^\//, '') : '') || process.env.SUPABASE_DB || 'postgres';
  const user = process.env.PGUSER || process.env.CATALOG_DB_USER || process.env.USER_DB_USER || process.env.SUPABASE_USER || process.env.DB_USER || 'postgres';
  const password = process.env.PGPASSWORD || process.env.CATALOG_DB_PASSWORD || process.env.USER_DB_PASSWORD || process.env.SUPABASE_PASSWORD || process.env.DB_PASSWORD || 'postgres';
  const requireSsl = process.env.PGSSL === 'true' || jdbcUrl.includes('sslmode=require') || host.includes('supabase.com');

  return {
    host,
    port,
    database,
    user,
    password,
    ssl: requireSsl ? { rejectUnauthorized: false } : false,
  };
}

// ---------------------------------------------------------------------------
// Configuration (matches infra/docker-compose.local.yml, .env & application.yml)
// ---------------------------------------------------------------------------
const DRY_RUN = String(process.env.DRY_RUN || 'false').toLowerCase() === 'true';

const PG_CONFIG = resolvePgConfig();

const S3_ENDPOINT = (process.env.S3_ENDPOINT ?? 'http://localhost:9000').replace(/\/+$/, '');
const S3_REGION = process.env.S3_REGION || 'ap-southeast-1';
const S3_BUCKET = process.env.S3_BUCKET || 'nexus-product-images';
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY ?? 'minioadmin';
const S3_SECRET_KEY = process.env.S3_SECRET_KEY ?? 'minioadmin';
const S3_PATH_STYLE = String(process.env.S3_PATH_STYLE ?? 'true').toLowerCase() === 'true';
const S3_AUTO_CREATE_BUCKET = String(process.env.S3_AUTO_CREATE_BUCKET ?? 'true').toLowerCase() === 'true';

const S3_PUBLIC_BASE_URL = (() => {
  const explicit = (process.env.S3_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  if (S3_ENDPOINT) return `${S3_ENDPOINT}/${S3_BUCKET}`;
  return `https://${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com`;
})();

const s3Client = new S3Client({
  region: S3_REGION,
  ...(S3_ENDPOINT ? { endpoint: S3_ENDPOINT } : {}),
  forcePathStyle: S3_PATH_STYLE,
  ...(S3_ACCESS_KEY && S3_SECRET_KEY
    ? { credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY } }
    : {}),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function isAlreadyManagedUrl(url) {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  return trimmed.startsWith(S3_PUBLIC_BASE_URL + '/');
}

function isMigratableSource(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || isAlreadyManagedUrl(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed);
}

function inferExtension(contentType, sourceUrl) {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();
  if (ct === 'image/png') return 'png';
  if (ct === 'image/webp') return 'webp';
  if (ct === 'image/gif') return 'gif';
  if (ct === 'image/jpeg' || ct === 'image/jpg') return 'jpg';

  if (sourceUrl && /^https?:\/\//i.test(sourceUrl)) {
    const cleanPath = sourceUrl.split('?')[0].toLowerCase();
    if (cleanPath.endsWith('.png')) return 'png';
    if (cleanPath.endsWith('.webp')) return 'webp';
    if (cleanPath.endsWith('.gif')) return 'gif';
  }
  return 'jpg';
}

function normalizeContentType(contentType, ext) {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();
  if (ct.startsWith('image/')) return ct;
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return 'image/jpeg';
}

function decodeDataUri(dataUri) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(dataUri.trim());
  if (!match) {
    throw new Error('Unsupported data URI format (only base64 image/* supported)');
  }
  const contentType = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  return { buffer, contentType };
}

// Local studio replacement assets for known dead/404 Unsplash URLs (prevents ERR_BLOCKED_BY_ORB)
const BROKEN_IMAGE_LOCAL_REPLACEMENTS = new Map([
  // Ghế công thái học cao cấp Herman Miller Aeron Chair B
  ['80000001-0000-4000-8000-000000000001', path.resolve(__dirname, 'assets', 'herman-miller-aeron-chair-b.jpg')],
  ['photo-1580481077195-c3f25c7e0996', path.resolve(__dirname, 'assets', 'herman-miller-aeron-chair-b.jpg')],
  // Nồi cơm điện cao tần áp suất Cuckoo Twin Pressure 1.8L
  ['80000001-0000-4000-8000-000000000006', path.resolve(__dirname, 'assets', 'cuckoo-twin-pressure-1-8l.jpg')],
  ['photo-1584990347449-a681d4a0e91d', path.resolve(__dirname, 'assets', 'cuckoo-twin-pressure-1-8l.jpg')],
]);

function resolveLocalReplacement(productId, sourceUrl) {
  if (productId && BROKEN_IMAGE_LOCAL_REPLACEMENTS.has(productId)) {
    const p = BROKEN_IMAGE_LOCAL_REPLACEMENTS.get(productId);
    if (fs.existsSync(p)) return p;
  }
  if (typeof sourceUrl === 'string') {
    for (const [token, assetPath] of BROKEN_IMAGE_LOCAL_REPLACEMENTS.entries()) {
      if (token.startsWith('photo-') && sourceUrl.includes(token) && fs.existsSync(assetPath)) {
        return assetPath;
      }
    }
  }
  return null;
}

async function fetchSourceBytes(source, productId = null) {
  const localReplacement = resolveLocalReplacement(productId, source);
  if (localReplacement) {
    const buffer = fs.readFileSync(localReplacement);
    const ext = path.extname(localReplacement).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { buffer, contentType };
  }
  if (/^data:image\//i.test(source)) {
    return decodeDataUri(source);
  }
  const res = await fetch(source, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }
  const contentType = (res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
  if (!contentType.startsWith('image/')) {
    throw new Error(`Non-image response content-type: ${contentType || 'missing'}`);
  }
  const arrayBuf = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  if (buffer.length === 0) {
    throw new Error('Downloaded empty body');
  }
  return { buffer, contentType };
}

async function ensureBucket() {
  if (DRY_RUN) return;
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    if (!S3_AUTO_CREATE_BUCKET || (status !== 404 && err?.name !== 'NotFound' && err?.name !== 'NoSuchBucket')) {
      throw err;
    }
    await s3Client.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'PublicRead',
          Effect: 'Allow',
          Principal: '*',
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${S3_BUCKET}/*`],
        },
      ],
    });
    await s3Client.send(new PutBucketPolicyCommand({ Bucket: S3_BUCKET, Policy: policy }));
    console.log(`[S3] Created bucket "${S3_BUCKET}" with public-read policy.`);
  }
}

function buildObjectKey(prefix, ownerId, ext) {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const safeOwner = ownerId || 'shared';
  return `${prefix}/${safeOwner}/${year}/${month}/${crypto.randomUUID()}.${ext}`;
}

// Cache: `${prefix}:${ownerId}:${sourceUrl}` -> publicUrl
const uploadCache = new Map();

async function mirrorToS3(prefix, ownerId, sourceUrl, productId = null) {
  const cacheKey = `${prefix}:${ownerId || 'shared'}:${productId || ''}:${sourceUrl}`;
  if (uploadCache.has(cacheKey)) {
    return uploadCache.get(cacheKey);
  }

  const { buffer, contentType: rawType } = await fetchSourceBytes(sourceUrl, productId);
  const ext = inferExtension(rawType, sourceUrl);
  const contentType = normalizeContentType(rawType, ext);
  const key = buildObjectKey(prefix, ownerId, ext);
  const publicUrl = `${S3_PUBLIC_BASE_URL}/${key}`;

  if (!DRY_RUN) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );
  }

  uploadCache.set(cacheKey, publicUrl);
  return publicUrl;
}

async function tableColumnExists(pool, schema, table, column) {
  const { rows } = await pool.query(
    `SELECT 1
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
      LIMIT 1`,
    [schema, table, column]
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Table migrators
// ---------------------------------------------------------------------------
async function migrateProductImages(pool, stats) {
  if (!(await tableColumnExists(pool, 'catalog_svc', 'product_images', 'image_url'))) {
    console.log('[skip] catalog_svc.product_images.image_url not found');
    return;
  }

  const { rows } = await pool.query(`
    SELECT pi.id, pi.product_id, pi.image_url, p.seller_id
      FROM catalog_svc.product_images pi
      JOIN catalog_svc.products p ON p.id = pi.product_id
     ORDER BY pi.created_at ASC
  `);

  for (const row of rows) {
    if (!isMigratableSource(row.image_url)) {
      stats.skipped++;
      continue;
    }
    try {
      const newUrl = await mirrorToS3('products', row.seller_id, row.image_url, row.product_id);
      if (!DRY_RUN) {
        await pool.query(
          `UPDATE catalog_svc.product_images SET image_url = $1 WHERE id = $2`,
          [newUrl, row.id]
        );
      }
      stats.migrated++;
      console.log(`[OK][product_images] ${row.id} (product=${row.product_id}) -> ${newUrl}`);
    } catch (err) {
      stats.failed++;
      console.warn(`[FAIL][product_images] ${row.id} (${row.image_url.slice(0, 80)}): ${err.message}`);
    }
  }
}

async function migrateAuctionSnapshots(pool, stats) {
  if (!(await tableColumnExists(pool, 'auction_svc', 'auctions', 'image_url_snapshot'))) {
    console.log('[skip] auction_svc.auctions.image_url_snapshot not found');
    return;
  }

  const { rows } = await pool.query(`
    SELECT id, seller_id, image_url_snapshot
      FROM auction_svc.auctions
     WHERE image_url_snapshot IS NOT NULL
  `);

  for (const row of rows) {
    if (!isMigratableSource(row.image_url_snapshot)) {
      stats.skipped++;
      continue;
    }
    try {
      const newUrl = await mirrorToS3('products', row.seller_id, row.image_url_snapshot);
      if (!DRY_RUN) {
        await pool.query(
          `UPDATE auction_svc.auctions SET image_url_snapshot = $1 WHERE id = $2`,
          [newUrl, row.id]
        );
      }
      stats.migrated++;
      console.log(`[OK][auctions] ${row.id} -> ${newUrl}`);
    } catch (err) {
      stats.failed++;
      console.warn(`[FAIL][auctions] ${row.id} (${row.image_url_snapshot.slice(0, 80)}): ${err.message}`);
    }
  }
}

async function migrateUserAvatars(pool, stats) {
  if (!(await tableColumnExists(pool, 'user_svc', 'users', 'avatar_url'))) {
    console.log('[skip] user_svc.users.avatar_url not found');
    return;
  }

  const { rows } = await pool.query(`
    SELECT id, avatar_url
      FROM user_svc.users
     WHERE avatar_url IS NOT NULL AND avatar_url <> ''
  `);

  for (const row of rows) {
    if (!isMigratableSource(row.avatar_url)) {
      stats.skipped++;
      continue;
    }
    try {
      const newUrl = await mirrorToS3('avatars', row.id, row.avatar_url);
      if (!DRY_RUN) {
        await pool.query(
          `UPDATE user_svc.users SET avatar_url = $1 WHERE id = $2`,
          [newUrl, row.id]
        );
      }
      stats.migrated++;
      console.log(`[OK][users.avatar_url] ${row.id} -> ${newUrl}`);
    } catch (err) {
      stats.failed++;
      console.warn(`[FAIL][users.avatar_url] ${row.id}: ${err.message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log('=== Nexus Image Migration to S3/MinIO ===');
  console.log(`Mode      : ${DRY_RUN ? 'DRY RUN (no changes written)' : 'LIVE'}`);
  console.log(`Postgres  : ${PG_CONFIG.host}:${PG_CONFIG.port}/${PG_CONFIG.database}`);
  console.log(`S3 Bucket : ${S3_BUCKET} (endpoint: ${S3_ENDPOINT || 'AWS S3 default'})`);
  console.log(`Public URL: ${S3_PUBLIC_BASE_URL}\n`);

  const pool = new Pool(PG_CONFIG);
  const stats = { migrated: 0, skipped: 0, failed: 0 };

  try {
    await ensureBucket();
    await migrateProductImages(pool, stats);
    await migrateAuctionSnapshots(pool, stats);
    await migrateUserAvatars(pool, stats);
  } finally {
    await pool.end();
  }

  console.log('\n=== Migration Summary ===');
  console.log(`Migrated : ${stats.migrated}`);
  console.log(`Skipped  : ${stats.skipped} (already on S3/MinIO or empty)`);
  console.log(`Failed   : ${stats.failed}`);
}

main().catch((err) => {
  console.error('Fatal migration error:', err);
  process.exit(1);
});
