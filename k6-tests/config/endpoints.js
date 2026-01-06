/**
 * Endpoints and rate limits configuration
 * Based on rate-limiter-service/config.json
 */

export const ENDPOINTS = {
    'GET /user/:id': {
        endpoint: 'GET /user/:id',
        burst: 10,
        sustained: 6, // per minute
    },
    'PATCH /user/:id': {
        endpoint: 'PATCH /user/:id',
        burst: 10,
        sustained: 5, // per minute
    },
    'POST /userinfo': {
        endpoint: 'POST /userinfo',
        burst: 300,
        sustained: 100, // per minute
    },
};

/**
 * Get endpoint configuration by endpoint string
 */
export function getEndpointConfig(endpoint) {
    return ENDPOINTS[endpoint];
}

/**
 * Get all endpoint configurations
 */
export function getAllEndpoints() {
    return Object.values(ENDPOINTS);
}

/**
 * Get random endpoint
 */
export function getRandomEndpoint() {
    const endpoints = Object.keys(ENDPOINTS);
    return endpoints[Math.floor(Math.random() * endpoints.length)];
}

export default ENDPOINTS;
