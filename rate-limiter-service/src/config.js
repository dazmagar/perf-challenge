const fs = require('fs');
const path = require('path');

function loadConfig() {
    try {
        const configPath = path.join(__dirname, '..', 'config.json');
        const configData = fs.readFileSync(configPath, 'utf8');
        const config = JSON.parse(configData);
        return config;
    } catch (error) {
        if (error.code === 'ENOENT') {
            throw new Error('Config file not found: config.json');
        }
        if (error instanceof SyntaxError) {
            throw new Error(`Invalid JSON in config file: ${error.message}`);
        }
        throw error;
    }
}

function validateRateLimitsConfig(config) {
    if (!config.rateLimitsPerEndpoint || !Array.isArray(config.rateLimitsPerEndpoint)) {
        throw new Error('Invalid config: rateLimitsPerEndpoint must be an array');
    }

    config.rateLimitsPerEndpoint.forEach((limit, index) => {
        if (!limit.endpoint || typeof limit.endpoint !== 'string') {
            throw new Error(`Invalid config: endpoint at index ${index} must be a string`);
        }
        if (typeof limit.burst !== 'number' || limit.burst <= 0) {
            throw new Error(`Invalid config: burst at index ${index} must be a positive number`);
        }
        if (typeof limit.sustained !== 'number' || limit.sustained <= 0) {
            throw new Error(`Invalid config: sustained at index ${index} must be a positive number`);
        }
    });
}

function validateCountServerEndpoint(config) {
    if (!config.countServerEndpoint || typeof config.countServerEndpoint !== 'string') {
        throw new Error('Invalid config: countServerEndpoint must be a string');
    }
}

module.exports = {
    loadConfig,
    validateCountServerEndpoint,
    validateRateLimitsConfig,
};
