const express = require('express');

const { loadConfig, validateRateLimitsConfig } = require('./config');

const app = express();

app.use(express.json());

const tokenBuckets = new Map();

function initializeTokenBuckets(config) {
    tokenBuckets.clear();

    config.rateLimitsPerEndpoint.forEach(limit => {
        const refillInterval = Math.floor(60000 / limit.sustained);
        const now = Date.now();

        tokenBuckets.set(limit.endpoint, {
            tokens: limit.burst,
            maxTokens: limit.burst,
            sustained: limit.sustained,
            refillInterval,
            lastRefill: now,
        });
    });
}

function consumeToken(endpoint) {
    const bucket = tokenBuckets.get(endpoint);
    if (!bucket) {
        return null;
    }

    const now = Date.now();
    const elapsedMs = now - bucket.lastRefill;
    const tokensToAdd = Math.floor(elapsedMs / bucket.refillInterval);
    bucket.tokens = Math.min(bucket.maxTokens, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;

    if (bucket.tokens > 0) {
        bucket.tokens -= 1;
        return { accepted: true, remaining: bucket.tokens };
    }

    return { accepted: false, remaining: 0 };
}

function resetTokenBuckets() {
    const now = Date.now();
    tokenBuckets.forEach(bucket => {
        bucket.tokens = bucket.maxTokens;
        bucket.lastRefill = now;
    });
}

function resetTokenBucket(endpoint) {
    const bucket = tokenBuckets.get(endpoint);
    if (!bucket) {
        return false;
    }
    bucket.tokens = bucket.maxTokens;
    bucket.lastRefill = Date.now();
    return true;
}

function refillTokenBuckets() {
    const now = Date.now();
    tokenBuckets.forEach(bucket => {
        const elapsedMs = now - bucket.lastRefill;
        const tokensToAdd = Math.floor(elapsedMs / bucket.refillInterval);
        if (tokensToAdd > 0) {
            bucket.tokens = Math.min(bucket.maxTokens, bucket.tokens + tokensToAdd);
            bucket.lastRefill = now;
        }
    });
}

function startTokenRefillTimer() {
    setInterval(() => {
        refillTokenBuckets();
    }, 100);
}

let config;
try {
    config = loadConfig();
    validateRateLimitsConfig(config);
    initializeTokenBuckets(config);
    startTokenRefillTimer();
} catch (error) {
    console.error(`Failed to initialize count server: ${error.message}`);
    process.exit(1);
}

app.get('/', (req, res) => {
    res.send('hello world\n');
});

app.post('/', (req, res) => {
    res.status(200).send(`hello ${req.body.name}\n`);
});

app.post('/take/', (req, res) => {
    const { endpoint } = req.body;

    if (!endpoint || typeof endpoint !== 'string' || endpoint.trim() === '') {
        return res.status(400).json({ error: 'Missing or invalid endpoint field' });
    }

    if (!tokenBuckets.has(endpoint)) {
        return res.status(400).json({ error: `Endpoint not found: ${endpoint}` });
    }

    const result = consumeToken(endpoint);
    if (result === null) {
        return res.status(500).json({ error: 'Internal server error' });
    }

    return res.status(200).json({
        accepted: result.accepted,
        remaining: result.remaining,
        endpoint,
    });
});

app.post('/reset/', (req, res) => {
    const runMode = process.env.RUN_MODE || 'development';
    const enableReset = process.env.ENABLE_RESET === 'true';
    if (runMode !== 'development' && !enableReset) {
        return res.status(403).json({ error: 'Reset endpoint is only available in Dev Mode' });
    }

    const { endpoint } = req.body;

    if ('endpoint' in req.body) {
        if (typeof endpoint !== 'string' || endpoint.trim() === '') {
            return res.status(400).json({ error: 'Invalid endpoint field type' });
        }
        const reset = resetTokenBucket(endpoint);
        if (!reset) {
            return res.status(400).json({ error: `Endpoint not found: ${endpoint}` });
        }
        return res.status(200).json({ message: `Token bucket reset for ${endpoint}` });
    }

    resetTokenBuckets();
    return res.status(200).json({ message: 'All token buckets reset' });
});

app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
        return res.status(400).json({ error: 'Invalid JSON in request body' });
    }
    next(error);
});

module.exports = app;
