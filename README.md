# Performance Challenge

A monorepo containing a rate limiting service implementation and performance tests for the performance challenge.

## Project Structure

```
perf-challenge/
├── .eslintrc.cjs          # ESLint configuration (shared)
├── .prettierrc            # Prettier configuration (shared)
├── .gitignore             # Git ignore patterns (shared)
├── rate-limiter-service/  # Rate limiting service implementation
│   ├── src/               # Source code
│   │   ├── main.js        # Application entry point
│   │   ├── count_server.js # Rate limiting server
│   │   ├── client_proxy.js # Proxy service
│   │   └── config.js      # Configuration utilities
│   ├── specs/             # Test files
│   ├── config.json        # Rate limit configuration
│   └── package.json       # Service dependencies
├── k6-tests/              # Performance tests (k6)
├── docs/                  # Documentation
│   ├── ARCHITECTURE.md   # Architecture documentation
│   ├── CHALLANGE.md      # Original challenge requirements
│   └── K6-TESTS.md       # k6 performance testing documentation
└── package.json          # Root package.json with workspaces
```

## Rate Limiter Service

A rate limiting service implementing the Token Bucket algorithm, designed to provide rate limiting capabilities to other services in a distributed architecture.

## Architecture

The service operates in two distinct run modes:

- **Count_Server**: Single instance handling rate limiting logic and token bucket management
- **Client_Proxy**: Multiple ephemeral instances that proxy requests to the count server
- **Development**: Runs both services concurrently for local development

## Implementation Details

### Token Bucket Algorithm

The implementation uses a hybrid refill strategy combining background and on-demand token refill:

- **Background Timer**: Runs every 100ms to continuously refill all token buckets, ensuring tokens are available immediately after idle periods (meets "as quickly as possible" requirement)
- **On-Demand Refill**: When a request arrives, tokens are recalculated based on elapsed time since last refill, ensuring accuracy
- **Refill Calculation**: `tokensToAdd = Math.floor(elapsedMs / refillInterval)` where `refillInterval = Math.floor(60000 / sustained)` milliseconds per token
- **Token Capping**: Tokens are capped at the `burst` value to prevent accumulation beyond the limit
- **Consumption**: Each request consumes exactly one token if available

### Performance Optimizations

1. **O(1) Token Bucket Lookup**: Uses `Map` data structure for constant-time endpoint lookup
2. **Efficient Refill Calculation**: Simple arithmetic calculation based on elapsed time per request (`tokensToAdd = Math.floor(elapsedMs / refillInterval)`), avoiding complex time-based calculations
3. **Batch Background Refill**: Single timer processes all buckets efficiently (100ms interval)
4. **Minimal Memory Footprint**: In-memory storage with fixed-size bucket objects per endpoint
5. **Native HTTP Module**: Client proxy uses Node.js native `http` module to avoid external dependencies
6. **Request Timeout**: 5-second timeout on proxy requests to prevent hanging requests. This timeout helps ensure test execution completes within the 30-second execution time limit specified in the original challenge requirements (see `docs/CHALLANGE.md`), particularly when submitting tests through the main entry point (`main.sh`/`main.ps1`)

### Performance Optimizations - Detailed Analysis

This section provides a detailed technical analysis of each performance optimization, explaining how they work and why they matter.

#### 1. O(1) Token Bucket Lookup

**Implementation**: Uses JavaScript `Map` data structure for endpoint-to-bucket mapping.

```javascript
const tokenBuckets = new Map();
// ...
const bucket = tokenBuckets.get(endpoint); // O(1) average case
```

**Why it matters**: 
- `Map` provides average O(1) time complexity for both `get()` and `set()` operations
- More efficient than using a plain object for dynamic keys
- Scales well as the number of endpoints grows

**Verification**: The lookup happens in `consumeToken()` function and is called on every request, making it a critical path that benefits from O(1) complexity.

#### 2. Efficient Refill Calculation

**Implementation**: Uses simple arithmetic based on elapsed time rather than complex scheduling or event-based systems.

```javascript
const now = Date.now();
const elapsedMs = now - bucket.lastRefill;
const tokensToAdd = Math.floor(elapsedMs / bucket.refillInterval);
bucket.tokens = Math.min(bucket.maxTokens, bucket.tokens + tokensToAdd);
```

**Why it matters**:
- Single subtraction and division operation per request
- No need for complex scheduling algorithms or priority queues
- Calculation is deterministic and predictable
- Works efficiently with the hybrid refill strategy (background timer + on-demand)

**Hybrid Approach**: The refill calculation happens in two places:
- **On-demand** (in `consumeToken()`): Recalculates tokens when a request arrives, ensuring accuracy
- **Background** (in `refillTokenBuckets()`): Continuously refills all buckets every 100ms, ensuring tokens are available immediately after idle periods

This dual approach meets the "as quickly as possible" requirement while maintaining accuracy.

#### 3. Batch Background Refill

**Implementation**: Single `setInterval` timer processes all token buckets in one pass.

```javascript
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

setInterval(() => {
    refillTokenBuckets();
}, 100);
```

**Why it matters**:
- **Efficiency**: One timer instead of N timers (where N = number of endpoints)
- **Resource usage**: Minimal CPU overhead - single timer callback processes all buckets
- **Scalability**: Performance doesn't degrade as the number of endpoints increases
- **Consistency**: All buckets are refilled at the same time, ensuring consistent behavior

**Trade-off**: The 100ms interval provides a good balance between responsiveness and CPU usage. Tokens refill continuously, but the system doesn't waste resources on excessive timer callbacks.

#### 4. Minimal Memory Footprint

**Implementation**: Each token bucket is a fixed-size object stored in memory.

```javascript
{
    tokens: number,        // Current token count
    maxTokens: number,     // Burst limit (cap)
    sustained: number,     // Sustained rate (tokens per minute)
    refillInterval: number, // Milliseconds per token
    lastRefill: number     // Timestamp of last refill
}
```

**Memory Analysis**:
- Each bucket object: ~40-50 bytes (5 numbers × 8 bytes each + object overhead)
- For 3 endpoints: ~150 bytes total for all buckets
- Map overhead: minimal (just the Map structure itself)
- **Total**: Less than 1KB for typical configurations

**Why it matters**:
- Predictable memory usage regardless of request volume
- No memory leaks from accumulating request history
- Fast garbage collection (small, fixed-size objects)
- Suitable for in-memory storage approach

**Limitation**: State is lost on server restart, but this is acceptable for the MVP/POC scope and single-instance architecture.

#### 5. Native HTTP Module

**Implementation**: Uses Node.js built-in `http` module instead of external libraries.

```javascript
const http = require('http');
// In client_proxy.js and load_balancer.js
const req = http.request(options, res => { /* ... */ });
```

**Why it matters**:
- **No external dependencies**: Reduces bundle size and dependency management overhead
- **Performance**: Native module is optimized and has no abstraction layers
- **Reliability**: Core Node.js module, well-tested and stable
- **Control**: Direct access to low-level HTTP features (timeouts, error handling)

**Trade-off**: 
- More verbose code compared to libraries like `axios` or `node-fetch`
- Manual error handling required
- No automatic retries or connection pooling (but this is acceptable for the use case)

**Note**: Connection pooling is not implemented (see "Known Gaps and Limitations"), but this is a conscious trade-off for simplicity in the MVP.

#### 6. Request Timeout

**Implementation**: 5-second timeout on all proxy requests to prevent hanging.

```javascript
function forwardToCountServer(countServerEndpoint, requestBody, timeout = 5000) {
    const options = {
        // ...
        timeout,  // 5 seconds
    };
    // ...
    req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timeout'));
    });
}
```

**Why it matters**:
- **Prevents hanging**: If the count server is unresponsive, the proxy doesn't wait indefinitely
- **Test execution**: Helps ensure tests complete within the 30-second execution time limit from the original challenge requirements
- **Resource management**: Frees up connection resources quickly
- **User experience**: Fast failure feedback instead of long waits

**Context**: The 30-second constraint comes from the original challenge requirements (see `docs/CHALLANGE.md`), particularly relevant when submitting tests through the main entry point (`main.sh`/`main.ps1`). The 5-second timeout ensures that even with multiple retries or slow responses, the overall test execution stays within bounds.

**Trade-off**: 
- 5 seconds might be too short for very slow networks
- But for internal network use (as specified in requirements), 5 seconds is more than sufficient
- The timeout is configurable via function parameter if needed

### Workspaces

This project uses npm workspaces to manage multiple packages:

- **rate-limiter-service**: The main rate limiting service implementation
- **k6-tests**: Performance and load tests using k6

### Rate Limiter Service Structure

```
rate-limiter-service/
├── src/                    # Source code
│   ├── main.js            # Application entry point
│   ├── count_server.js    # Rate limiting server
│   ├── client_proxy.js    # Proxy service
│   └── config.js          # Configuration utilities
├── specs/                  # Test files
├── config.json            # Rate limit configuration
└── package.json           # Service dependencies
```

**Note**: Code quality configuration files (`.eslintrc.cjs`, `.prettierrc`, `.gitignore`) are located in the root directory and apply to all workspaces.

## API Endpoints

### Count Server (Port 3000)

- `POST /take/` - Check and consume rate limit tokens
    - Request: `{ "endpoint": "GET /user/:id" }`
    - Response: `{ "accepted": true, "remaining": 9, "endpoint": "GET /user/:id" }`

- `POST /reset/` - Reset token buckets (administrative)
    - Request: `{}` - Reset all buckets
    - Request: `{ "endpoint": "GET /user/:id" }` - Reset specific endpoint

### Client Proxy (Port 4000+)

- `POST /take/` - Proxy request to count server

### Load Balancer (Port 5000)

- `POST /take/` - Forward request to one of the client proxy instances (round-robin)
- `GET /health` - Health check endpoint showing configured proxy endpoints

## Getting Started

### Installation

```bash
# Install all dependencies for all workspaces
npm install

# Or install dependencies for a specific workspace
cd rate-limiter-service && npm install
cd ../k6-tests && npm install
```

### Running the Rate Limiter Service

Navigate to the rate-limiter-service directory:

```bash
cd rate-limiter-service
```

**Start services** (using main scripts directly):

```bash
# Dev Mode (Linux/Mac)
bash main.sh server

# Dev Mode (Windows)
powershell -ExecutionPolicy Bypass -Command "./main.ps1 server"

# Count server only (set RUN_MODE=count_server)
# Client proxy only (set RUN_MODE=client_proxy)
```

**Run tests** (automatically starts server, runs tests, stops server):

```bash
# Dev Mode tests
npm run test:dev:win             # Windows
npm run test:dev:linux           # Linux/Mac

# Count server production tests
npm run test:count-server:win    # Windows
npm run test:count-server:linux  # Linux/Mac

# Client proxy production tests
npm run test:client-proxy:win    # Windows
npm run test:client-proxy:linux  # Linux/Mac

# For CodeSignal (runs server + tests automatically)
bash main.sh                     # Linux/Mac
powershell -ExecutionPolicy Bypass -Command "./main.ps1"  # Windows
```

### Running Performance Tests

**Start Infrastructure** (from project root):

```bash
# Start count server + 5 proxies + load balancer (cross-platform)
npm run start:infra:lb

# Start count server + 5 proxies without load balancer (cross-platform)
npm run start:infra:no-lb

# With full custom configuration (cross-platform)
cross-env PROXY_COUNT=5 PROXY_START_PORT=4000 COUNT_SERVER_PORT=3000 LB_PORT=5000 ENABLE_LB=true node scripts/start-infrastructure.js
```

**Note**: Load balancer is enabled by default and runs on port 5000. It distributes requests across all client proxy instances using round-robin algorithm.

**Run k6 Tests:**

```bash
cd k6-tests

# Basic functional tests
npm run test:basic

# Rate limiting behavior tests
npm run test:rate-limit:burst
npm run test:rate-limit:sustained
npm run test:rate-limit:token-bucket

# Load tests
npm run test:load:throughput
npm run test:load:latency
npm run test:load:concurrency
```

**Test Reports:**

After each test run, reports are automatically generated:
- JSON reports: `k6-tests/reports/json/` (aggregated metrics)
- HTML reports: `k6-tests/reports/html/` (visual charts and graphs)

**Note**: The Node.js solution automatically skips the Count Server port when assigning proxy ports, preventing port conflicts.

**Full Documentation**: See [docs/K6-TESTS.md](docs/K6-TESTS.md) for complete k6 testing documentation.

### Root-Level Commands

From the root directory, you can run commands across all workspaces:

```bash
# Install all dependencies
npm install

# Run all tests (if available in workspaces)
npm run test:all

# Run linting for all workspaces
npm run lint:all

# Run formatting for all workspaces
npm run format:all

# Check code quality for all workspaces
npm run quality:check

# Fix code quality issues for all workspaces
npm run quality:fix
```

## Compromises and Trade-offs

### 1. In-Memory Storage

**Decision**: Token buckets are stored in memory only.

**Trade-off**:

- ✅ **Pros**: Fast access, simple implementation, no external dependencies
- ❌ **Cons**: State is lost on server restart, not suitable for distributed deployments with multiple count_server instances

**Rationale**: Given the constraints (MVP/POC, internal network, single count_server instance), in-memory storage is acceptable. For production, persistent storage would be required.

### 2. Hybrid Token Refill Strategy

**Decision**: Tokens are refilled using both a background timer (every 100ms) and on-demand calculation when requests arrive.

**Trade-off**:

- ✅ **Pros**: Meets "as quickly as possible" requirement, tokens available immediately after idle periods, accurate refill calculation on request arrival, no token loss during idle periods
- ❌ **Cons**: Background timer consumes minimal CPU resources (runs every 100ms), slight memory overhead for timer reference

**Rationale**: The hybrid approach ensures tokens refill continuously (background timer) while maintaining accuracy (on-demand calculation). This meets the requirement for tokens to refill "as quickly as possible" while providing immediate availability after idle periods. The 100ms interval provides a good balance between responsiveness and resource usage.

### 3. No Distributed State

**Decision**: Each count_server instance maintains its own token bucket state in memory.

**Trade-off**:

- ✅ **Pros**: No coordination overhead, faster performance (no network calls for state), simpler architecture, no external dependencies
- ❌ **Cons**: Multiple count_server instances would have inconsistent state, tokens could be consumed from different instances, state lost on restart

**Rationale**: The requirement states a single count_server instance, so distributed state is not needed. If scaling to multiple instances is required, a shared state solution (Redis, database) would be necessary. The in-memory approach provides optimal performance for the single-instance scenario.

### 4. Administrative Endpoint Without Authentication

**Decision**: `/reset/` endpoint is accessible without authentication, but only in Dev Mode (returns 403 in production).

**Trade-off**:

- ✅ **Pros**: Simple implementation, useful for testing and development, protected in prod modes, no additional dependencies
- ❌ **Cons**: Still a security risk if Dev Mode is accidentally used in production, no audit trail for resets

**Rationale**: Given the internal network assumption and MVP nature, authentication was not implemented. The endpoint is restricted to Dev Mode only (returns 403 in prod modes), providing basic protection while maintaining simplicity. For production use, authentication and authorization should be added.

## Known Gaps and Limitations

### 1. No Persistence

- Token bucket state is lost on server restart
- No recovery mechanism for partial state
- **Impact**: Service restart resets all rate limits

### 2. No Hot Reload of Configuration

- Configuration is loaded only at startup
- Changes to `config.json` require server restart
- **Impact**: Cannot update rate limits without downtime

### 3. No Metrics or Monitoring

- No metrics collection (request count, rejection rate, etc.)
- No health check endpoints
- **Impact**: Difficult to monitor service health and performance

### 4. No Logging

- No request logging or error logging
- **Impact**: Difficult to debug issues or audit usage

### 5. Limited Error Handling

- Basic error handling for network issues (ECONNREFUSED, ENOTFOUND, ETIMEDOUT, ECONNRESET, EPIPE)
- No retry logic for proxy requests
- No circuit breaker pattern
- No exponential backoff
- **Impact**: Transient network issues could cause request failures, no automatic recovery

### 6. No Connection Pooling

- Each proxy request creates a new HTTP connection using native `http` module
- No connection reuse or keep-alive
- **Impact**: Higher latency and resource usage under high load, increased TCP handshake overhead

### 7. Synchronous Config Loading

- Config file is read synchronously at startup
- **Impact**: Blocks server startup if file is large or slow to read

## Possible Follow-ups and Improvements

### Short-term (MVP Enhancement)

1. **Add Logging**
    - Request/response logging
    - Error logging with appropriate levels
    - Structured logging format

2. **Add Health Check Endpoint**
    - `GET /health` endpoint
    - Check count server connectivity (for proxy)
    - Return service status

3. **Add Metrics Endpoint**
    - `GET /metrics` endpoint
    - Track request counts, acceptance/rejection rates
    - Token bucket utilization

4. **Improve Error Handling**
    - Retry logic for proxy requests
    - Circuit breaker pattern
    - Better error messages

### Medium-term (Production Readiness)

1. **Persistent Storage**
    - Redis for distributed token buckets
    - Database for configuration and state
    - State recovery on restart

2. **Configuration Management**
    - Hot reload of configuration
    - Dynamic endpoint addition/removal
    - Configuration validation API

3. **Security**
    - Authentication for administrative endpoints
    - Rate limiting on `/reset/` endpoint
    - Request validation and sanitization

4. **Performance Optimization**
    - HTTP connection pooling
    - Request batching
    - Caching strategies

5. **Monitoring and Observability**
    - Integration with monitoring systems (Prometheus, etc.)
    - Distributed tracing
    - Alerting on anomalies

### Long-term (Scalability)

1. **Distributed Rate Limiting**
    - Shared state across multiple count_server instances
    - Distributed counters with eventual consistency
    - Load balancing strategies

2. **Advanced Rate Limiting**
    - Per-user/IP rate limiting
    - Sliding window algorithms
    - Custom rate limit rules

3. **High Availability**
    - Multi-region deployment
    - State replication
    - Automatic failover

## Testing

### Test Structure

Tests are organized by mode:

- **Development tests** (`*.dev.test.js`): Test both services running together
- **Production tests** (`*.prod.test.js`): Test services independently

### Running Tests

Tests automatically start the server in the appropriate mode, run tests, and stop the server:

1. **Development tests**:

    ```bash
    npm run test:dev:win      # Windows
    npm run test:dev:linux     # Linux/Mac
    ```

2. **Count server production tests**:

    ```bash
    npm run test:count-server:win      # Windows
    npm run test:count-server:linux    # Linux/Mac
    ```

3. **Client proxy production tests**:

    ```bash
    npm run test:client-proxy:win      # Windows
    npm run test:client-proxy:linux     # Linux/Mac
    ```

**Alternative:** You can also use the main scripts directly:

```bash
bash main.sh test:dev              # Development tests
bash main.sh test:count-server     # Count server tests
bash main.sh test:client-proxy     # Client proxy tests
bash main.sh server                # Start server only (no tests)
```

### Test Notes

- Development tests use the `/reset/` endpoint to ensure consistent state between test runs
- Production tests verify that `/reset/` endpoint is unavailable (403)
- Client proxy production tests verify correct handling when count server is unavailable (503)

## Configuration

Rate limits are defined in `rate-limiter-service/config.json`:

```json
{
    "rateLimitsPerEndpoint": [
        { "endpoint": "GET /user/:id", "burst": 10, "sustained": 6 },
        { "endpoint": "PATCH /user/:id", "burst": 10, "sustained": 5 },
        { "endpoint": "POST /userinfo", "burst": 300, "sustained": 100 }
    ],
    "countServerEndpoint": "localhost:3000/"
}
```

## Documentation

All documentation is located in the `docs/` directory:

- **ARCHITECTURE.md**: Detailed architecture documentation explaining async calls, shared metric counting server, scalability, and performance
- **CHALLANGE.md**: Original challenge requirements
- **K6-TESTS.md**: Complete k6 performance testing documentation

## Notes

- The service is designed for internal network use only
- No authentication is implemented (as per assumptions)
- State is ephemeral and lost on restart
- The `/reset/` endpoint is primarily for testing but can be useful for administrative purposes
