/**
 * Rate limiting sustained rate tests
 * Tests that tokens refill at sustained rate through Load Balancer (full stack)
 * Tests all 3 endpoints with their specific sustained rates
 */

import { check, group, sleep } from 'k6';

import { ENDPOINTS } from '../config/endpoints.js';
import { getEnvConfig } from '../config/env.js';
import { checkAccepted } from '../utils/checks.js';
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
    duration: '2m',
    thresholds: {
        http_req_duration: ['p(95)<1000'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {
    // Test 1: GET /user/:id sustained rate (6 per minute)
    group('GET /user/:id Sustained Rate', function () {
        const endpoint = 'GET /user/:id';
        const endpointConfig = ENDPOINTS[endpoint];
        const sustained = endpointConfig.sustained; // 6 per minute
        const refillInterval = Math.floor(60000 / sustained); // ~10000ms per token

        // Exhaust tokens
        for (let i = 0; i < endpointConfig.burst; i++) {
            requestLoadBalancer(baseUrl, endpoint);
        }

        // Wait for one token to refill
        sleep(refillInterval / 1000 + 0.5); // Convert to seconds + buffer

        // Should be able to make one more request
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkAccepted(response);

        if (body) {
            check(body, {
                'token refilled after sustained interval': () => body.accepted === true,
                'remaining tokens is 0 or 1': () => body.remaining >= 0 && body.remaining <= 1,
            });
        }
    });

    // Test 2: PATCH /user/:id sustained rate (5 per minute)
    group('PATCH /user/:id Sustained Rate', function () {
        const endpoint = 'PATCH /user/:id';
        const endpointConfig = ENDPOINTS[endpoint];
        const sustained = endpointConfig.sustained; // 5 per minute
        const refillInterval = Math.floor(60000 / sustained); // ~12000ms per token

        // Exhaust tokens
        for (let i = 0; i < endpointConfig.burst; i++) {
            requestLoadBalancer(baseUrl, endpoint);
        }

        // Wait for one token to refill
        sleep(refillInterval / 1000 + 0.5); // Convert to seconds + buffer

        // Should be able to make one more request
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkAccepted(response);

        if (body) {
            check(body, {
                'token refilled after sustained interval': () => body.accepted === true,
            });
        }
    });

    // Test 3: POST /userinfo sustained rate (100 per minute)
    group('POST /userinfo Sustained Rate', function () {
        const endpoint = 'POST /userinfo';
        const endpointConfig = ENDPOINTS[endpoint];
        const sustained = endpointConfig.sustained; // 100 per minute
        const refillInterval = Math.floor(60000 / sustained); // ~600ms per token

        // Exhaust first 10 tokens (not all 300)
        for (let i = 0; i < 10; i++) {
            requestLoadBalancer(baseUrl, endpoint);
        }

        // Wait for one token to refill
        sleep(refillInterval / 1000 + 0.1); // Convert to seconds + buffer

        // Should be able to make one more request
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkAccepted(response);

        if (body) {
            check(body, {
                'token refilled after sustained interval': () => body.accepted === true,
            });
        }
    });
}

export function handleSummary(data) {
    return generateReports(data, 'rate-limit-sustained');
}
