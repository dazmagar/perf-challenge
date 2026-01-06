/**
 * Load tests - Latency
 * Tests latency through Load Balancer (full stack)
 * Tests all 3 endpoints
 *
 * Usage:
 *   k6 run scenarios/load-latency.js
 */

import { group } from 'k6';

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
        // Test all endpoints with moderate load
        latency: {
            executor: 'constant-arrival-rate',
            rate: 5, // 5 requests per second
            timeUnit: '1s',
            duration: '30s',
            preAllocatedVUs: 3,
            maxVUs: 10,
        },
    },
    thresholds: {
        http_req_duration: ['p(50)<150', 'p(95)<400', 'p(99)<700'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {
    // Test all endpoints to measure latency across different rate limits
    const endpoints = Object.keys(ENDPOINTS);
    const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];

    group(`Latency Test - ${endpoint}`, function () {
        const { response } = requestLoadBalancer(baseUrl, endpoint);
        checkRateLimitResponse(response, endpoint);
    });
}

export function handleSummary(data) {
    return generateReports(data, 'load-latency');
}
