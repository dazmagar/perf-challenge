/**
 * Load tests - Concurrency
 * Tests system behavior under different concurrency levels through Load Balancer
 * Tests all 3 endpoints
 *
 * Usage:
 *   k6 run scenarios/load-concurrency.js
 */

import { check, group } from 'k6';

import { ENDPOINTS } from '../config/endpoints.js';
import { getEnvConfig } from '../config/env.js';
import { checkRateLimitResponse } from '../utils/checks.js';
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
    scenarios: {
        concurrency: {
            executor: 'ramping-vus',
            startVUs: 0,
            stages: [
                { duration: '5s', target: 10 },
                { duration: '10s', target: 50 },
                { duration: '10s', target: 100 },
                { duration: '5s', target: 0 },
            ],
            gracefulRampDown: '5s',
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<1000', 'p(99)<2000'],
        http_req_failed: ['rate<0.05'],
    },
};

export default function () {
    // Test all endpoints under concurrent load
    const endpoints = Object.keys(ENDPOINTS);
    const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];

    group(`Concurrency Test - ${endpoint}`, function () {
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);

        checkRateLimitResponse(response, endpoint);

        if (body) {
            check(body, {
                'response is valid': () => typeof body.accepted === 'boolean',
            });
        }
    });
}

export function handleSummary(data) {
    return generateReports(data, 'load-concurrency');
}
