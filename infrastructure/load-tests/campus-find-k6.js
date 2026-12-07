import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * CAMPUS FIND Load Test (k6)
 * Targets:
 * - Pilot stage: 100 concurrent virtual users
 * - Production stage: 500 concurrent virtual users
 * Run: k6 run -e BASE_URL=https://staging-api.college.edu infrastructure/load-tests/campus-find-k6.js
 */
export const options = {
  stages: [
    { duration: '1m', target: 100 }, // Pilot ramp-up
    { duration: '2m', target: 100 }, // Pilot steady state
    { duration: '1m', target: 500 }, // Production ramp-up
    { duration: '2m', target: 500 }, // Production steady state
    { duration: '1m', target: 0 },   // Cool-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000/api/v1';

export default function () {
  const healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, {
    'health is 200': (r) => r.status === 200,
  });

  const catRes = http.get(`${BASE_URL}/taxonomy/categories`);
  check(catRes, {
    'categories status 200': (r) => r.status === 200,
  });

  const itemsRes = http.get(`${BASE_URL}/items?page=1&limit=18`);
  check(itemsRes, {
    'catalogue search status 200': (r) => r.status === 200,
  });

  sleep(1);
}
