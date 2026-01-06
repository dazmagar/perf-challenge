/**
 * Test scenario configurations for k6
 */

export const SCENARIOS = {
    // Basic functional test scenarios
    basic: {
        executor: 'shared-iterations',
        vus: 1,
        iterations: 10,
        maxDuration: '30s',
    },

    // Load test scenarios
    loadThroughput: {
        executor: 'constant-arrival-rate',
        rate: 10, // 10 requests per second
        timeUnit: '1s',
        duration: '30s',
        preAllocatedVUs: 5,
        maxVUs: 20,
    },

    loadLatency: {
        executor: 'constant-arrival-rate',
        rate: 5, // 5 requests per second
        timeUnit: '1s',
        duration: '30s',
        preAllocatedVUs: 3,
        maxVUs: 10,
    },

    loadConcurrency: {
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

    // Stress test scenarios
    stressSpike: {
        executor: 'ramping-vus',
        startVUs: 0,
        stages: [
            { duration: '2s', target: 100 },
            { duration: '5s', target: 100 },
            { duration: '2s', target: 500 },
            { duration: '5s', target: 500 },
            { duration: '5s', target: 0 },
        ],
        gracefulRampDown: '5s',
    },

    stressOverLimit: {
        executor: 'constant-arrival-rate',
        rate: 20, // Exceed burst limit of 10
        timeUnit: '1s',
        duration: '10s',
        preAllocatedVUs: 10,
        maxVUs: 30,
    },

    // Endurance test scenarios
    enduranceLong: {
        executor: 'constant-arrival-rate',
        rate: 5,
        timeUnit: '1s',
        duration: '5m',
        preAllocatedVUs: 5,
        maxVUs: 10,
    },

    enduranceSustained: {
        executor: 'constant-arrival-rate',
        rate: 1, // 1 request per second = 60 per minute (sustained rate for GET /user/:id is 6/min)
        timeUnit: '1s',
        duration: '2m',
        preAllocatedVUs: 2,
        maxVUs: 5,
    },
};

/**
 * Get scenario configuration by name
 */
export function getScenario(name) {
    return SCENARIOS[name];
}

export default SCENARIOS;
