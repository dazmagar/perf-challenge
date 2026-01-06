const { spawn } = require('child_process');
const path = require('path');

const COUNT_SERVER_PORT = parseInt(process.env.COUNT_SERVER_PORT || '3000', 10);
const PROXY_COUNT = parseInt(process.env.PROXY_COUNT || '3', 10);
const PROXY_START_PORT = parseInt(process.env.PROXY_START_PORT || '4000', 10);
const LB_PORT = parseInt(process.env.LB_PORT || '5000', 10);
const ENABLE_LB = process.env.ENABLE_LB !== 'false';

const servicePath = path.join(__dirname, '..', 'rate-limiter-service');
const mainJsPath = path.join(servicePath, 'src', 'main.js');

const processes = [];

function startCountServer() {
    console.log(`Starting Count Server on port ${COUNT_SERVER_PORT}...`);

    // Use ENABLE_RESET from env if provided, otherwise default to 'true' for tests
    const enableReset = process.env.ENABLE_RESET !== undefined ? process.env.ENABLE_RESET : 'true';

    const env = {
        ...process.env,
        COUNT_NODE_PORT: String(COUNT_SERVER_PORT),
        RUN_MODE: 'count_server',
        ENABLE_RESET: enableReset, // Enable reset endpoint (default: true for tests, can be overridden)
    };

    const proc = spawn('node', ['--stack-size=64000', '--trace-uncaught', mainJsPath], {
        cwd: servicePath,
        env,
        stdio: 'inherit',
    });

    processes.push({ name: 'Count Server', process: proc, port: COUNT_SERVER_PORT });

    proc.on('error', error => {
        console.error(`Failed to start Count Server: ${error.message}`);
        cleanup();
        process.exit(1);
    });

    return new Promise(resolve => {
        setTimeout(resolve, 2000);
    });
}

function startClientProxies() {
    console.log(`Starting ${PROXY_COUNT} Client Proxy instances...`);

    const proxyPorts = [];
    let currentPort = PROXY_START_PORT;

    for (let i = 0; i < PROXY_COUNT; i++) {
        while (currentPort === COUNT_SERVER_PORT || currentPort === LB_PORT) {
            currentPort++;
        }

        const port = currentPort;
        proxyPorts.push(port);
        console.log(`Starting Client Proxy #${i + 1} on port ${port}...`);

        const env = {
            ...process.env,
            PROXY_PORT: String(port),
            COUNT_NODE_PORT: String(COUNT_SERVER_PORT),
            RUN_MODE: 'client_proxy',
        };

        const proc = spawn('node', ['--stack-size=64000', '--trace-uncaught', mainJsPath], {
            cwd: servicePath,
            env,
            stdio: 'inherit',
        });

        processes.push({ name: `Client Proxy #${i + 1}`, process: proc, port });

        proc.on('error', error => {
            console.error(`Failed to start Client Proxy #${i + 1}: ${error.message}`);
        });

        currentPort++;

        if (i < PROXY_COUNT - 1) {
            setTimeout(() => {}, 500);
        }
    }

    return proxyPorts;
}

function startLoadBalancer(proxyPorts) {
    if (!ENABLE_LB || proxyPorts.length === 0) {
        return Promise.resolve();
    }

    console.log(`Starting Load Balancer on port ${LB_PORT}...`);

    const proxyEndpoints = proxyPorts.map(port => `localhost:${port}`).join(',');

    const env = {
        ...process.env,
        LB_PORT: String(LB_PORT),
        PROXY_ENDPOINTS: proxyEndpoints,
        RUN_MODE: 'load_balancer',
    };

    const proc = spawn('node', ['--stack-size=64000', '--trace-uncaught', mainJsPath], {
        cwd: servicePath,
        env,
        stdio: 'inherit',
    });

    processes.push({ name: 'Load Balancer', process: proc, port: LB_PORT });

    proc.on('error', error => {
        console.error(`Failed to start Load Balancer: ${error.message}`);
    });

    return new Promise(resolve => {
        setTimeout(resolve, 1000);
    });
}

function cleanup() {
    console.log('\nStopping all services...');
    processes.forEach(({ name, process: proc }) => {
        if (!proc.killed) {
            proc.kill('SIGTERM');
            console.log(`  Stopped ${name}`);
        }
    });

    setTimeout(() => {
        processes.forEach(({ process: proc }) => {
            if (!proc.killed) {
                proc.kill('SIGKILL');
            }
        });
        process.exit(0);
    }, 2000);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

async function main() {
    console.log('Starting infrastructure for performance testing...');
    console.log(`Count Server: port ${COUNT_SERVER_PORT}`);
    console.log(`Client Proxies: ${PROXY_COUNT} instances starting from port ${PROXY_START_PORT}`);
    if (ENABLE_LB) {
        console.log(`Load Balancer: port ${LB_PORT}`);
    }
    console.log('');

    await startCountServer();
    const proxyPorts = startClientProxies();
    await new Promise(resolve => setTimeout(resolve, 2000));
    await startLoadBalancer(proxyPorts);

    console.log('\nAll services started:');
    processes.forEach(({ name, port, process: proc }) => {
        console.log(`  - ${name} (port ${port}): PID ${proc.pid}`);
    });
    if (ENABLE_LB && proxyPorts.length > 0) {
        console.log(`\nLoad Balancer available at: http://localhost:${LB_PORT}/take/`);
        console.log(`Health check: http://localhost:${LB_PORT}/health`);
    }
    console.log('\nPress Ctrl+C to stop all services...\n');

    processes.forEach(({ process: proc }) => {
        proc.on('exit', (code, signal) => {
            if (code !== 0 && code !== null) {
                console.error(`Process exited with code ${code}, signal ${signal}`);
            }
        });
    });
}

main().catch(error => {
    console.error('Failed to start infrastructure:', error);
    cleanup();
    process.exit(1);
});
