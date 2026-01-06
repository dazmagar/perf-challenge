const http = require('http');

const express = require('express');

const app = express();
app.use(express.json());

app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            error: 'Invalid JSON',
        });
    }
    next(err);
});

const PROXY_ENDPOINTS = process.env.PROXY_ENDPOINTS ? process.env.PROXY_ENDPOINTS.split(',').map(endpoint => endpoint.trim()) : [];

let currentProxyIndex = 0;

function getNextProxy() {
    if (PROXY_ENDPOINTS.length === 0) {
        return null;
    }
    const proxy = PROXY_ENDPOINTS[currentProxyIndex];
    currentProxyIndex = (currentProxyIndex + 1) % PROXY_ENDPOINTS.length;
    return proxy;
}

function forwardToProxy(proxyEndpoint, requestBody, timeout = 5000) {
    return new Promise((resolve, reject) => {
        const normalizedUrl = proxyEndpoint.startsWith('http') ? proxyEndpoint : `http://${proxyEndpoint}`;
        const url = new URL(normalizedUrl);

        const options = {
            hostname: url.hostname,
            port: url.port || 4000,
            path: '/take/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            timeout,
        };

        const req = http.request(options, res => {
            let data = '';
            res.on('data', chunk => {
                data += chunk;
            });
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    resolve({
                        statusCode: res.statusCode,
                        body: parsed,
                        headers: res.headers,
                    });
                } catch (error) {
                    resolve({
                        statusCode: res.statusCode,
                        body: data,
                        headers: res.headers,
                    });
                }
            });
        });

        req.on('error', error => {
            reject(error);
        });

        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Request timeout'));
        });

        req.write(JSON.stringify(requestBody));
        req.end();
    });
}

app.post('/take/', async (req, res) => {
    if (PROXY_ENDPOINTS.length === 0) {
        return res.status(503).json({
            error: 'No proxy endpoints configured',
        });
    }

    const maxRetries = PROXY_ENDPOINTS.length;
    let lastError = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        const proxyEndpoint = getNextProxy();
        if (!proxyEndpoint) {
            break;
        }

        try {
            const response = await forwardToProxy(proxyEndpoint, req.body);
            return res.status(response.statusCode).json(response.body);
        } catch (error) {
            lastError = error;
            continue;
        }
    }

    return res.status(503).json({
        error: 'All proxy endpoints unavailable',
        details: lastError ? lastError.message : 'Unknown error',
    });
});

app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        proxyCount: PROXY_ENDPOINTS.length,
        proxies: PROXY_ENDPOINTS,
    });
});

module.exports = app;
