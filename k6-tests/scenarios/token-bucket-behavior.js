/**
 * Token bucket algorithm behavior tests
 * Tests token bucket initialization, consumption, refill, and capping
 * Through Load Balancer (full stack)
 * Tests all 3 endpoints
 */

import { check, group, sleep } from 'k6';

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
    duration: '2m',
    thresholds: {
        http_req_duration: ['p(95)<1000'],
        http_req_failed: ['rate<0.01'],
    },
};

export default function () {
    const endpoint = 'GET /user/:id';
    const endpointConfig = ENDPOINTS[endpoint];

    // Test 1: Initial state (bucket = burst)
    group('Initial State', function () {
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkAccepted(response);

        if (body) {
            check(body, {
                'initial remaining equals burst': () => body.remaining === endpointConfig.burst - 1,
            });
        }
    });

    // Test 2: Token consumption
    group('Token Consumption', function () {
        // After Initial State test, we already consumed 1 token
        // So remaining should be burst - 1
        let expectedRemaining = endpointConfig.burst - 1;

        for (let i = 0; i < 5; i++) {
            const { response, body } = requestLoadBalancer(baseUrl, endpoint);
            checkAccepted(response);

            if (body) {
                expectedRemaining--;
                check(body, {
                    [`remaining tokens is ${expectedRemaining}`]: () => body.remaining === expectedRemaining,
                });
            }
        }
    });

    // Test 3: Refill after exhaustion
    group('Refill After Exhaustion', function () {
        // Exhaust all tokens
        for (let i = 0; i < endpointConfig.burst; i++) {
            requestLoadBalancer(baseUrl, endpoint);
        }

        // Verify bucket is empty
        let { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkRejected(response);

        if (body) {
            check(body, {
                'bucket is empty': () => body.remaining === 0 && body.accepted === false,
            });
        }

        // Wait for refill (sustained rate: 6 per minute = 1 per 10 seconds)
        sleep(11); // Wait 11 seconds to ensure refill

        // Should be able to make one request
        ({ response, body } = requestLoadBalancer(baseUrl, endpoint));
        checkAccepted(response);

        if (body) {
            check(body, {
                'token refilled': () => body.accepted === true,
                'remaining is 0 after consuming refilled token': () => body.remaining === 0,
            });
        }
    });

    // Test 4: Capping at burst limit
    group('Capping at Burst Limit', function () {
        // Wait long enough for multiple tokens to refill
        sleep(30); // Wait 30 seconds (should refill ~3 tokens at 6/min)

        // Make one request
        const { response, body } = requestLoadBalancer(baseUrl, endpoint);
        checkAccepted(response);

        if (body) {
            check(body, {
                'remaining does not exceed burst': () => body.remaining < endpointConfig.burst,
            });
        }
    });

    // Test 5: Independence of different endpoints
    group('Endpoint Independence', function () {
        const endpoint1 = 'GET /user/:id';
        const endpoint2 = 'PATCH /user/:id';
        const endpoint3 = 'POST /userinfo';

        // Exhaust endpoint1
        for (let i = 0; i < ENDPOINTS[endpoint1].burst; i++) {
            requestLoadBalancer(baseUrl, endpoint1);
        }

        // Verify endpoint1 is exhausted
        let { response, body } = requestLoadBalancer(baseUrl, endpoint1);
        checkRejected(response);

        // Verify endpoint2 and endpoint3 still work
        ({ response, body } = requestLoadBalancer(baseUrl, endpoint2));
        checkAccepted(response);

        ({ response, body } = requestLoadBalancer(baseUrl, endpoint3));
        checkAccepted(response);

        if (body) {
            check(body, {
                'endpoint2 still has tokens': () => body.accepted === true,
            });
        }
    });
}

export function handleSummary(data) {
    return generateReports(data, 'token-bucket-behavior');
}
