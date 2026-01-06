/**
 * Rate limiting burst limit tests
 * Tests that burst limits are correctly enforced through Load Balancer (full stack)
 * Tests all 3 endpoints with their specific burst limits
 */

import { check, group } from 'k6';

import { ENDPOINTS } from '../config/endpoints.js';
import { getEnvConfig } from '../config/env.js';
import { checkAccepted, checkRejected } from '../utils/checks.js';
import { requestLoadBalancer, resetAllTokenBuckets } from '../utils/helpers.js';
import { generateReports } from '../utils/reports.js';

const env = getEnvConfig();
const baseUrl = env.loadBalancer.url;

export function setup() {
    // Reset all token buckets before test to ensure clean state
    const resetResult = resetAllTokenBuckets();
    if (resetResult.response.status !== 200) {
        console.warn('Failed to reset token buckets:', resetResult.response.status, resetResult.body);
    } else if (!resetResult.verified) {
        console.warn('Token bucket reset verification failed:', resetResult.verificationMessage);
    }
    return {};
}

export const options = {
    vus: 1,
    iterations: 1,
    duration: '30s',
    thresholds: {
        http_req_duration: ['p(95)<1000'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {
    // Test 1: GET /user/:id burst limit (burst: 10)
    group('GET /user/:id Burst Limit', function () {
        const endpoint = 'GET /user/:id';
        const endpointConfig = ENDPOINTS[endpoint];
        const burst = endpointConfig.burst;

        // Make requests up to burst limit
        for (let i = 0; i < burst; i++) {
            const { response, body } = requestLoadBalancer(baseUrl, endpoint);
            checkAccepted(response);

            if (body) {
                check(body, {
                    [`request ${i + 1} accepted`]: () => body.accepted === true,
                    [`remaining tokens is ${burst - i - 1}`]: () => body.remaining === burst - i - 1,
                });
            }
        }

        // Next request should be rejected
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkRejected(response);

        if (body) {
            check(body, {
                'request rejected after burst': () => body.accepted === false,
                'remaining tokens is 0': () => body.remaining === 0,
            });
        }
    });

    // Test 2: PATCH /user/:id burst limit (burst: 10)
    group('PATCH /user/:id Burst Limit', function () {
        const endpoint = 'PATCH /user/:id';
        const endpointConfig = ENDPOINTS[endpoint];
        const burst = endpointConfig.burst;

        // Make requests up to burst limit
        for (let i = 0; i < burst; i++) {
            const { response, body } = requestLoadBalancer(baseUrl, endpoint);
            checkAccepted(response);

            if (body) {
                check(body, {
                    [`request ${i + 1} accepted`]: () => body.accepted === true,
                });
            }
        }

        // Next request should be rejected
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkRejected(response);

        if (body) {
            check(body, {
                'request rejected after burst': () => body.accepted === false,
                'remaining tokens is 0': () => body.remaining === 0,
            });
        }
    });

    // Test 3: POST /userinfo burst limit (burst: 300)
    group('POST /userinfo Burst Limit', function () {
        const endpoint = 'POST /userinfo';
        const endpointConfig = ENDPOINTS[endpoint];
        const burst = endpointConfig.burst;

        // Make first 10 requests (to verify it works, not all 300)
        for (let i = 0; i < 10; i++) {
            const { response, body } = requestLoadBalancer(baseUrl, endpoint);
            checkAccepted(response);

            if (body) {
                check(body, {
                    [`request ${i + 1} accepted`]: () => body.accepted === true,
                    [`remaining tokens decreases`]: () => body.remaining === burst - i - 1,
                });
            }
        }
    });
}

export function handleSummary(data) {
    return generateReports(data, 'rate-limit-burst');
}
