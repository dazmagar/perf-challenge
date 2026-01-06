/**
 * Metrics utilities for k6 tests
 */

import { Trend, Counter, Rate } from 'k6/metrics';

/**
 * Custom metrics
 */
export const customMetrics = {
    // Latency metrics
    requestLatency: new Trend('request_latency', true),
    acceptedLatency: new Trend('accepted_latency', true),
    rejectedLatency: new Trend('rejected_latency', true),

    // Rate limit metrics
    acceptedRequests: new Counter('accepted_requests'),
    rejectedRequests: new Counter('rejected_requests'),
    acceptanceRate: new Rate('acceptance_rate'),

    // Token metrics
    remainingTokens: new Trend('remaining_tokens', true),
    tokenConsumption: new Counter('token_consumption'),
};

/**
 * Record request metrics
 */
export function recordRequestMetrics(response, body) {
    if (body && typeof body.accepted === 'boolean') {
        customMetrics.requestLatency.add(response.timings.duration);

        if (body.accepted) {
            customMetrics.acceptedRequests.add(1);
            customMetrics.acceptedLatency.add(response.timings.duration);
            customMetrics.acceptanceRate.add(1);
        } else {
            customMetrics.rejectedRequests.add(1);
            customMetrics.rejectedLatency.add(response.timings.duration);
            customMetrics.acceptanceRate.add(0);
        }

        if (typeof body.remaining === 'number') {
            customMetrics.remainingTokens.add(body.remaining);
        }

        if (body.accepted) {
            customMetrics.tokenConsumption.add(1);
        }
    }
}

/**
 * Get metrics summary
 */
export function getMetricsSummary() {
    return {
        requestLatency: customMetrics.requestLatency,
        acceptedLatency: customMetrics.acceptedLatency,
        rejectedLatency: customMetrics.rejectedLatency,
        acceptedRequests: customMetrics.acceptedRequests,
        rejectedRequests: customMetrics.rejectedRequests,
        acceptanceRate: customMetrics.acceptanceRate,
        remainingTokens: customMetrics.remainingTokens,
        tokenConsumption: customMetrics.tokenConsumption,
    };
}

export default {
    customMetrics,
    recordRequestMetrics,
    getMetricsSummary,
};
