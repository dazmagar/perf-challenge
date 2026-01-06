/**
 * Environment configuration for k6 tests
 */

/* global __ENV */

export function getEnvConfig() {
    const env = __ENV.ENV || 'local';
    const baseUrl = __ENV.BASE_URL || 'http://localhost';

    const config = {
        local: {
            countServer: {
                url: `${baseUrl}:3000`,
                endpoint: '/take/',
            },
            clientProxy: {
                url: `${baseUrl}:4000`,
                endpoint: '/take/',
            },
            loadBalancer: {
                url: `${baseUrl}:5000`,
                endpoint: '/take/',
                health: '/health',
            },
        },
        dev: {
            countServer: {
                url: `${baseUrl}:3000`,
                endpoint: '/take/',
            },
            clientProxy: {
                url: `${baseUrl}:4000`,
                endpoint: '/take/',
            },
            loadBalancer: {
                url: `${baseUrl}:5000`,
                endpoint: '/take/',
                health: '/health',
            },
        },
    };

    return config[env] || config.local;
}

export default getEnvConfig;
