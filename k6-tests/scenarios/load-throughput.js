/**
 * Load tests - Throughput
 * Tests system throughput through Load Balancer (full stack)
 * Tests all 3 endpoints with their specific rate limits
 *
 * Usage:
 *   k6 run scenarios/load-throughput.js
 */

import { check, group } from 'k6';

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

// Helper function to test specific endpoint
function testEndpoint(endpoint) {
    group(`Throughput Test - ${endpoint}`, function () {
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkRateLimitResponse(response, endpoint);
        if (body) {
            check(body, {
                'response is valid': () => typeof body.accepted === 'boolean',
            });
        }
    });
}

export const options = {
    scenarios: {
        // Test GET /user/:id at burst level (10 req/s)
        getEndpointBurst: {
            executor: 'constant-arrival-rate',
            rate: 10, // 10 requests per second (at burst limit)
            timeUnit: '1s',
            duration: '30s',
            preAllocatedVUs: 5,
            maxVUs: 20,
            tags: { endpoint: 'GET /user/:id', test: 'burst' },
            exec: 'testGetEndpoint', // Use specific function for this scenario
        },
        // Test PATCH /user/:id at burst level (10 req/s)
        patchEndpointBurst: {
            executor: 'constant-arrival-rate',
            rate: 10, // 10 requests per second (at burst limit)
            timeUnit: '1s',
            duration: '30s',
            preAllocatedVUs: 5,
            maxVUs: 20,
            startTime: '30s', // Start after GET endpoint test
            tags: { endpoint: 'PATCH /user/:id', test: 'burst' },
            exec: 'testPatchEndpoint', // Use specific function for this scenario
        },
        // Test POST /userinfo at sustained rate (100 req/min = ~1.67 req/s)
        postEndpointSustained: {
            executor: 'constant-arrival-rate',
            rate: 2, // ~2 requests per second (below sustained rate of 100/min)
            timeUnit: '1s',
            duration: '30s',
            preAllocatedVUs: 3,
            maxVUs: 5,
            startTime: '60s', // Start after PATCH endpoint test
            tags: { endpoint: 'POST /userinfo', test: 'sustained' },
            exec: 'testPostEndpoint', // Use specific function for this scenario
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<500', 'p(99)<1000'],
        http_req_failed: ['rate<0.05'],
        // Adjusted thresholds based on rate limits:
        // GET: burst=10, sustained=6/min - after burst exhausted, rate drops significantly
        // PATCH: burst=10, sustained=5/min - after burst exhausted, rate drops significantly
        // POST: burst=300, sustained=100/min - can maintain higher rate
        // Note: Rates are calculated over total test duration, not just scenario duration
        'http_reqs{endpoint:GET /user/:id}': ['rate>2'], // Realistic after rate limiting
        'http_reqs{endpoint:PATCH /user/:id}': ['rate>2'], // Realistic after rate limiting
        'http_reqs{endpoint:POST /userinfo}': ['rate>0.5'], // Realistic: 61 reqs over 90s total = ~0.68/s
    },
};

// Default function (fallback)
export default function () {
    testEndpoint('GET /user/:id');
}

// Specific functions for each scenario
export function testGetEndpoint() {
    testEndpoint('GET /user/:id');
}

export function testPatchEndpoint() {
    testEndpoint('PATCH /user/:id');
}

export function testPostEndpoint() {
    testEndpoint('POST /userinfo');
}

export function handleSummary(data) {
    return generateReports(data, 'load-throughput');
}
