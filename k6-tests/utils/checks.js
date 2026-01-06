/**
 * Assertion and check functions for k6 tests
 */

import { check } from 'k6';

/**
 * Standard checks for rate limiter response
 */
export function checkRateLimitResponse(response, endpoint) {
    return check(response, {
        'status is 200': r => r.status === 200,
        'response has accepted field': r => {
            try {
                const body = JSON.parse(r.body);
                return typeof body.accepted === 'boolean';
            } catch {
                return false;
            }
        },
        'response has remaining field': r => {
            try {
                const body = JSON.parse(r.body);
                return typeof body.remaining === 'number';
            } catch {
                return false;
            }
        },
        'response has endpoint field': r => {
            try {
                const body = JSON.parse(r.body);
                return body.endpoint === endpoint;
            } catch {
                return false;
            }
        },
        'response time < 500ms': r => r.timings.duration < 500,
    });
}

/**
 * Check if request was accepted
 */
export function checkAccepted(response) {
    return check(response, {
        'request was accepted': r => {
            try {
                const body = JSON.parse(r.body);
                return body.accepted === true;
            } catch {
                return false;
            }
        },
    });
}

/**
 * Check if request was rejected
 */
export function checkRejected(response) {
    return check(response, {
        'request was rejected': r => {
            try {
                const body = JSON.parse(r.body);
                return body.accepted === false && body.remaining === 0;
            } catch {
                return false;
            }
        },
    });
}

/**
 * Check error response (400, 503, etc.)
 */
export function checkErrorResponse(response, expectedStatus) {
    return check(response, {
        [`status is ${expectedStatus}`]: r => r.status === expectedStatus,
        'response has error field': r => {
            try {
                const body = JSON.parse(r.body);
                return typeof body.error === 'string';
            } catch {
                return false;
            }
        },
    });
}

/**
 * Check health check response
 */
export function checkHealthResponse(response) {
    return check(response, {
        'status is 200': r => r.status === 200,
        'response has status field': r => {
            try {
                const body = JSON.parse(r.body);
                return body.status === 'healthy';
            } catch {
                return false;
            }
        },
    });
}

/**
 * Parse response body safely
 */
export function parseResponse(response) {
    try {
        return JSON.parse(response.body);
    } catch {
        return null;
    }
}

export default {
    checkRateLimitResponse,
    checkAccepted,
    checkRejected,
    checkErrorResponse,
    checkHealthResponse,
    parseResponse,
};
