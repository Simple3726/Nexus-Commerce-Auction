import http from 'k6/http';
import ws from 'k6/ws';
import { check, group, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

// Environment guard: defaults strictly to local Gateway; remote targets require explicit opt-in
const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const WS_BASE_URL = (__ENV.WS_BASE_URL || BASE_URL.replace(/^http/, 'ws')).replace(/\/+$/, '');
const ALLOW_REMOTE_TARGET = (__ENV.ALLOW_REMOTE_TARGET || 'false').toLowerCase() === 'true';
const AUCTION_ID = __ENV.AUCTION_ID || '11111111-1111-1111-1111-111111111111';
const IMAGE_PATH = __ENV.IMAGE_PATH || '/nexus-product-images/sample-product.jpg';
const VUS = Number(__ENV.VUS || '30');
const STEADY_DURATION = __ENV.STEADY_DURATION || '180s';
const RAMP_UP = __ENV.RAMP_UP || '20s';
const RAMP_DOWN = __ENV.RAMP_DOWN || '10s';
const WS_HOLD_MS = Number(__ENV.WS_HOLD_MS || '4000');

function isLocalTarget(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|host\.docker\.internal)(:\d+)?(\/|$)/i.test(url);
}

if (!isLocalTarget(BASE_URL) && !ALLOW_REMOTE_TARGET) {
  throw new Error(
    `Safety guard blocked non-local target (${BASE_URL}). ` +
    'Set ALLOW_REMOTE_TARGET=true ONLY during an authorized test window with active monitoring.'
  );
}

// Dedicated metrics (separate HTTP 5xx and unexpected HTTP 429 from general http_req_failed)
const http5xxCount = new Counter('nexus_http_5xx_count');
const http5xxRate = new Rate('nexus_http_5xx_rate');
const unexpected429Count = new Counter('nexus_unexpected_429_count');
const wsConnectSuccess = new Rate('nexus_ws_connect_success');
const wsStompSubscribed = new Rate('nexus_ws_stomp_subscribed');
const wsUnexpectedDisconnect = new Counter('nexus_ws_unexpected_disconnect');
const compressedPayloadBytes = new Trend('nexus_json_response_bytes');

export const options = {
  scenarios: {
    normal_browsing_and_auction_room: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: RAMP_UP, target: VUS },
        { duration: STEADY_DURATION, target: VUS },
        { duration: RAMP_DOWN, target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    nexus_http_5xx_rate: ['rate==0'],
    nexus_unexpected_429_count: ['count==0'],
    nexus_ws_connect_success: ['rate>=0.99'],
  },
};

function recordHttpStatus(res) {
  const is5xx = res.status >= 500 && res.status <= 599;
  http5xxRate.add(is5xx);
  if (is5xx) {
    http5xxCount.add(1);
  }
  if (res.status === 429) {
    unexpected429Count.add(1);
  }
}

export default function () {
  const commonHeaders = {
    Accept: 'application/json',
    'Accept-Encoding': 'gzip, deflate',
  };

  group('01_homepage_public_apis', () => {
    const productsRes = http.get(`${BASE_URL}/api/v1/products?page=1&limit=12`, {
      headers: commonHeaders,
      tags: { endpoint: 'GET /api/v1/products' },
    });
    recordHttpStatus(productsRes);
    compressedPayloadBytes.add(productsRes.body ? productsRes.body.length : 0);
    check(productsRes, {
      'products status 200': (r) => r.status === 200,
    });

    const categoriesRes = http.get(`${BASE_URL}/api/v1/categories`, {
      headers: commonHeaders,
      tags: { endpoint: 'GET /api/v1/categories' },
    });
    recordHttpStatus(categoriesRes);
    check(categoriesRes, {
      'categories status 200': (r) => r.status === 200,
    });

    const imageRes = http.get(`${BASE_URL}${IMAGE_PATH}`, {
      headers: { Accept: 'image/*' },
      tags: { endpoint: 'GET /nexus-product-images/*' },
    });
    recordHttpStatus(imageRes);
    check(imageRes, {
      'public image status 200 or 304': (r) => r.status === 200 || r.status === 304,
      'public image cache-control': (r) =>
        String(r.headers['Cache-Control'] || '').includes('public') &&
        String(r.headers['Cache-Control'] || '').includes('max-age=86400'),
    });
  });

  sleep(0.5 + Math.random() * 0.5);

  group('02_auction_listing_and_room', () => {
    const auctionsRes = http.get(`${BASE_URL}/api/v1/auctions?page=1&limit=10`, {
      headers: commonHeaders,
      tags: { endpoint: 'GET /api/v1/auctions' },
    });
    recordHttpStatus(auctionsRes);
    check(auctionsRes, {
      'auctions list status 200': (r) => r.status === 200,
    });

    const roomRes = http.get(`${BASE_URL}/api/v1/auctions/${AUCTION_ID}`, {
      headers: commonHeaders,
      tags: { endpoint: 'GET /api/v1/auctions/{id}' },
    });
    recordHttpStatus(roomRes);
    check(roomRes, {
      'auction room status 200': (r) => r.status === 200,
    });

    const bidHistoryRes = http.get(`${BASE_URL}/api/v1/auctions/${AUCTION_ID}/bids`, {
      headers: commonHeaders,
      tags: { endpoint: 'GET /api/v1/auctions/{id}/bids' },
    });
    recordHttpStatus(bidHistoryRes);
    check(bidHistoryRes, {
      'bid history status 200 (not rate-limited)': (r) => r.status === 200,
    });
  });

  group('03_auction_websocket_stomp', () => {
    let connected = false;
    let subscribed = false;
    let cleanClose = false;

    const wsUrl = `${WS_BASE_URL}/ws/auctions`;
    const res = ws.connect(wsUrl, { tags: { endpoint: 'WS /ws/auctions' } }, (socket) => {
      socket.on('open', () => {
        connected = true;
        // STOMP 1.2 CONNECT frame
        socket.send('CONNECT\naccept-version:1.2,1.1\nheart-beat:10000,10000\n\n\0');
      });

      socket.on('message', (data) => {
        if (typeof data === 'string' && data.startsWith('CONNECTED')) {
          socket.send(`SUBSCRIBE\nid:sub-0\ndestination:/topic/auctions/${AUCTION_ID}\n\n\0`);
          subscribed = true;
        }
      });

      socket.on('error', () => {
        if (!cleanClose) {
          wsUnexpectedDisconnect.add(1);
        }
      });

      socket.setTimeout(() => {
        cleanClose = true;
        socket.send('DISCONNECT\nreceipt:rcpt-0\n\n\0');
        socket.close();
      }, WS_HOLD_MS);
    });

    wsConnectSuccess.add(connected && res && res.status === 101);
    wsStompSubscribed.add(subscribed);
  });

  // Realistic think time between user iterations
  sleep(1 + Math.random() * 1.5);
}
