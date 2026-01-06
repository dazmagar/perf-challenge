const http = require('http');

const express = require('express');

const { loadConfig, validateCountServerEndpoint } = require('./config');

const app = express();
app.use(express.json());

function forwardToCountServer(countServerEndpoint, requestBody, timeout = 5000) {
    return new Promise((resolve, reject) => {
        const normalizedUrl = countServerEndpoint.startsWith('http') ? countServerEndpoint : `http://${countServerEndpoint}`;
        const url = new URL(normalizedUrl);
        const options = {
            hostname: url.hostname,
            port: url.port || 3000,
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
                    resolve({ status: res.statusCode, body: parsed });
                } catch (error) {
                    resolve({ status: res.statusCode, body: { error: 'Invalid JSON response from count server' } });
                }
            });
        });

        req.on('error', error => {
            reject(error);
        });

        req.on('timeout', () => {
            req.destroy();
            const timeoutError = new Error('Request timeout');
            timeoutError.code = 'ETIMEDOUT';
            reject(timeoutError);
        });

        req.write(JSON.stringify(requestBody));
        req.end();
    });
}

let config;
let countServerEndpoint;
try {
    config = loadConfig();
    validateCountServerEndpoint(config);
    countServerEndpoint = config.countServerEndpoint;
} catch (error) {
    console.error(`Failed to initialize client proxy: ${error.message}`);
    process.exit(1);
}

app.get('/', (req, res) => {
    res.send('hello world\n');
});

app.post('/', (req, res) => {
    res.status(200).send(`hello ${req.body.name}\n`);
});

app.post('/take/', async (req, res) => {
    try {
        const { endpoint } = req.body;

        if (!endpoint || typeof endpoint !== 'string' || endpoint.trim() === '') {
            return res.status(400).json({ error: 'Missing or invalid endpoint field' });
        }

        const result = await forwardToCountServer(countServerEndpoint, { endpoint });

        return res.status(result.status).json(result.body);
    } catch (error) {
        if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'ETIMEDOUT') {
            return res.status(503).json({ error: 'Count server unavailable' });
        }
        if (error.code === 'ECONNRESET' || error.code === 'EPIPE') {
            return res.status(503).json({ error: 'Count server connection error' });
        }
        return res.status(500).json({ error: 'Internal server error' });
    }
});

app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
        return res.status(400).json({ error: 'Invalid JSON in request body' });
    }
    next(error);
});

module.exports = app;
