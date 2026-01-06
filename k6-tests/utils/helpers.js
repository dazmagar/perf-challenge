/**
 * Helper functions for k6 tests
 */

import http from 'k6/http';

import { ENDPOINTS } from '../config/endpoints.js';
import { getEnvConfig } from '../config/env.js';

import { parseResponse } from './checks.js';
import { recordRequestMetrics } from './metrics.js';

/**
 * Make rate limit request to Count Server
 */
export function requestCountServer(baseUrl, endpoint) {
    const url = `${baseUrl}/take/`;
    const payload = JSON.stringify({ endpoint });
    const params = {
        headers: { 'Content-Type': 'application/json' },
        tags: { component: 'count_server', endpoint },
    };

    const response = http.post(url, payload, params);
    const body = parseResponse(response);
    recordRequestMetrics(response, body);

    return { response, body };
}

/**
 * Make rate limit request to Client Proxy
 */
export function requestClientProxy(baseUrl, endpoint) {
    const url = `${baseUrl}/take/`;
    const payload = JSON.stringify({ endpoint });
    const params = {
        headers: { 'Content-Type': 'application/json' },
        tags: { component: 'client_proxy', endpoint },
    };

    const response = http.post(url, payload, params);
    const body = parseResponse(response);
    recordRequestMetrics(response, body);

    return { response, body };
}

/**
 * Make rate limit request through Load Balancer
 */
export function requestLoadBalancer(baseUrl, endpoint) {
    const url = `${baseUrl}/take/`;
    const payload = JSON.stringify({ endpoint });
    const params = {
        headers: { 'Content-Type': 'application/json' },
        tags: { component: 'load_balancer', endpoint },
    };

    const response = http.post(url, payload, params);
    const body = parseResponse(response);
    recordRequestMetrics(response, body);

    return { response, body };
}

/**
 * Check Load Balancer health
 */
export function checkLoadBalancerHealth(baseUrl) {
    const url = `${baseUrl}/health`;
    const params = {
        tags: { component: 'load_balancer', endpoint: 'health' },
    };

    const response = http.get(url, params);
    return { response, body: parseResponse(response) };
}

/**
 * Reset token buckets (if available in dev mode)
 * Internal function - use resetAllTokenBuckets() or resetEndpointTokens() instead
 */
export function resetTokenBuckets(baseUrl, endpoint = null) {
    const url = `${baseUrl}/reset/`;
    const payload = endpoint ? JSON.stringify({ endpoint }) : JSON.stringify({});
    const params = {
        headers: { 'Content-Type': 'application/json' },
        tags: { component: 'count_server', endpoint: 'reset' },
    };

    const response = http.post(url, payload, params);
    return { response, body: parseResponse(response) };
}

/**
 * Reset all token buckets before test
 * Should be called in setup() function or before test execution
 * Verifies that reset was successful by checking token bucket state
 * @param {string} countServerUrl - Count Server URL (optional, defaults to env config)
 * @returns {object} - Response object with status, message, and verification result
 */
export function resetAllTokenBuckets(countServerUrl = null) {
    const env = getEnvConfig();
    const url = countServerUrl || env.countServer.url;

    // Reset all token buckets
    const resetResponse = resetTokenBuckets(url, null);

    // Verify reset was successful by checking one endpoint
    if (resetResponse.response.status === 200) {
        // Test that tokens are reset by making a request to verify bucket is full
        const testEndpoint = Object.keys(ENDPOINTS)[0]; // Use first endpoint for verification
        const testResponse = requestCountServer(url, testEndpoint);

        if (testResponse.body && testResponse.body.accepted === true) {
            const expectedRemaining = ENDPOINTS[testEndpoint].burst - 1;
            const actualRemaining = testResponse.body.remaining;

            if (actualRemaining === expectedRemaining) {
                // Reset verified successfully
                return {
                    ...resetResponse,
                    verified: true,
                    verificationMessage: `Reset verified: ${testEndpoint} has ${actualRemaining} tokens remaining (expected ${expectedRemaining})`,
                };
            } else {
                // Reset may have failed or tokens were consumed
                return {
                    ...resetResponse,
                    verified: false,
                    verificationMessage: `Reset may have failed: ${testEndpoint} has ${actualRemaining} tokens (expected ${expectedRemaining})`,
                };
            }
        }
    }

    return {
        ...resetResponse,
        verified: false,
        verificationMessage: 'Could not verify reset - reset request failed or verification request failed',
    };
}

/**
 * Reset specific endpoint token bucket
 * Verifies that reset was successful by checking token bucket state
 * @param {string} endpoint - Endpoint to reset (e.g., 'GET /user/:id')
 * @param {string} countServerUrl - Count Server URL (optional, defaults to env config)
 * @returns {object} - Response object with status, message, and verification result
 */
export function resetEndpointTokens(endpoint, countServerUrl = null) {
    const env = getEnvConfig();
    const url = countServerUrl || env.countServer.url;

    // Reset specific endpoint token bucket
    const resetResponse = resetTokenBuckets(url, endpoint);

    // Verify reset was successful
    if (resetResponse.response.status === 200) {
        // Test that tokens are reset by making a request to verify bucket is full
        const testResponse = requestCountServer(url, endpoint);

        if (testResponse.body && testResponse.body.accepted === true) {
            const expectedRemaining = ENDPOINTS[endpoint].burst - 1;
            const actualRemaining = testResponse.body.remaining;

            if (actualRemaining === expectedRemaining) {
                // Reset verified successfully
                return {
                    ...resetResponse,
                    verified: true,
                    verificationMessage: `Reset verified: ${endpoint} has ${actualRemaining} tokens remaining (expected ${expectedRemaining})`,
                };
            } else {
                // Reset may have failed or tokens were consumed
                return {
                    ...resetResponse,
                    verified: false,
                    verificationMessage: `Reset may have failed: ${endpoint} has ${actualRemaining} tokens (expected ${expectedRemaining})`,
                };
            }
        }
    }

    return {
        ...resetResponse,
        verified: false,
        verificationMessage: 'Could not verify reset - reset request failed or verification request failed',
    };
}

/**
 * Get endpoint configuration
 */
export function getEndpointConfig(endpoint) {
    return ENDPOINTS[endpoint];
}

/**
 * Wait for token refill (approximate)
 */
export function waitForTokenRefill(endpoint, currentRemaining, targetRemaining) {
    const config = getEndpointConfig(endpoint);
    if (!config) {
        return;
    }

    // Calculate refill interval: 60000ms / sustained per minute
    const refillInterval = Math.floor(60000 / config.sustained);
    const tokensNeeded = targetRemaining - currentRemaining;

    if (tokensNeeded > 0) {
        // Wait for tokens to refill (with small buffer)
        const waitTime = tokensNeeded * refillInterval + 100; // +100ms buffer
        return new Promise(resolve => setTimeout(resolve, waitTime));
    }
}

export default {
    requestCountServer,
    requestClientProxy,
    requestLoadBalancer,
    checkLoadBalancerHealth,
    resetTokenBuckets,
    resetAllTokenBuckets,
    resetEndpointTokens,
    getEndpointConfig,
    waitForTokenRefill,
};
