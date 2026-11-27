import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

// Strictly guarded: intended for local Docker Nginx + mock upstreams or explicitly authorized isolated tests
const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const ALLOW_REMOTE_RATE_LIMIT = (__ENV.ALLOW_REMOTE_RATE_LIMIT || 'false').toLowerCase() === 'true';
const AUCTION_ID = __ENV.AUCTION_ID || '11111111-1111-1111-1111-111111111111';

function isLocalTarget(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|host\.docker\.internal)(:\d+)?(\/|$)/i.test(url);
}

if (!isLocalTarget(BASE_URL) && !ALLOW_REMOTE_RATE_LIMIT) {
  throw new Error(
    `Rate-limit burst script blocked for non-local target (${BASE_URL}). ` +
    'Never run active burst tests against production without explicit written authorization.'
  );
}

const auth429 = new Counter('auth_429_count');
const bid429 = new Counter('bid_post_429_count');
const bidGet200 = new Counter('bid_get_200_count');

export const options = {
  scenarios: {
    auth_burst_check: {
      executor: 'shared-iterations',
      vus: 1,
      iterations: 20,
      exec: 'burstAuth',
    },
    bid_post_burst_check: {
      executor: 'shared-iterations',
      vus: 1,
      iterations: 12,
      startTime: '2s',
      exec: 'burstBidPost',
    },
    bid_get_unaffected: {
      executor: 'shared-iterations',
      vus: 1,
      iterations: 10,
      startTime: '2s',
      exec: 'readBidHistory',
    },
  },
  thresholds: {
    auth_429_count: ['count>=1'],
    bid_post_429_count: ['count>=1'],
    bid_get_200_count: ['count==10'],
  },
};

export function burstAuth() {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email: 'synthetic@nexus.test', password: 'SyntheticOnlyPassword1!' }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  if (res.status === 429) {
    auth429.add(1);
    check(res, {
      'auth 429 has Retry-After': (r) => Boolean(r.headers['Retry-After']),
      'auth 429 has RATE_LIMIT_EXCEEDED': (r) => String(r.body || '').includes('RATE_LIMIT_EXCEEDED'),
    });
  }
}

export function burstBidPost() {
  const res = http.post(
    `${BASE_URL}/api/v1/auctions/${AUCTION_ID}/bids`,
    JSON.stringify({ amount: 100000 }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  if (res.status === 429) {
    bid429.add(1);
    check(res, {
      'bid 429 has Retry-After': (r) => Boolean(r.headers['Retry-After']),
      'bid 429 has RATE_LIMIT_EXCEEDED': (r) => String(r.body || '').includes('RATE_LIMIT_EXCEEDED'),
    });
  }
}

export function readBidHistory() {
  const res = http.get(`${BASE_URL}/api/v1/auctions/${AUCTION_ID}/bids`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 200) {
    bidGet200.add(1);
  }
  sleep(0.05);
}
