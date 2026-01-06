/**
 * Basic functional tests for Load Balancer
 */

import { check, group } from 'k6';

import { ENDPOINTS } from '../config/endpoints.js';
import { getEnvConfig } from '../config/env.js';
import { checkRateLimitResponse, checkAccepted, checkHealthResponse } from '../utils/checks.js';
import { requestLoadBalancer, checkLoadBalancerHealth, resetAllTokenBuckets } from '../utils/helpers.js';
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
    const endpoint = 'GET /user/:id';

    // Test 1: Health check endpoint
    group('Health Check', function () {
        const { response, body } = checkLoadBalancerHealth(baseUrl);

        checkHealthResponse(response);

        if (body) {
            check(body, {
                'has proxyCount field': () => typeof body.proxyCount === 'number',
                'has proxies field': () => Array.isArray(body.proxies),
                'proxyCount matches proxies array length': () => body.proxyCount === body.proxies.length,
            });
        }
    });

    // Test 2: Request through Load Balancer
    group('Request Through Load Balancer', function () {
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);

        checkRateLimitResponse(response, endpoint);
        checkAccepted(response);

        if (body) {
            check(body, {
                'response has correct structure': () =>
                    typeof body.accepted === 'boolean' && typeof body.remaining === 'number' && body.endpoint === endpoint,
            });
        }
    });

    // Test 3: Multiple requests to verify round-robin (basic check)
    group('Multiple Requests', function () {
        for (let i = 0; i < 5; i++) {
            const { response } = requestLoadBalancer(baseUrl, endpoint);
            checkRateLimitResponse(response, endpoint);
        }
    });

    // Test 4: Test all configured endpoints through Load Balancer
    group('All Endpoints Through Load Balancer', function () {
        Object.keys(ENDPOINTS).forEach(endpoint => {
            const { response } = requestLoadBalancer(baseUrl, endpoint);
            checkRateLimitResponse(response, endpoint);
        });
    });
}

export function handleSummary(data) {
    return generateReports(data, 'load-balancer-basic');
}
