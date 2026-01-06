# k6 Performance Tests

Performance and load tests for the rate limiter service using k6.

## Prerequisites

1. Install [k6](https://k6.io/docs/getting-started/installation/)
2. Start the rate limiter service infrastructure with Load Balancer:

    ```bash
    # From project root
    npm run start:infra:lb
    ```

    **Note**: All tests run through Load Balancer (full stack: Load Balancer → Client Proxy → Count Server).

## Test Structure

```
k6-tests/
├── config/           # Configuration files
│   ├── endpoints.js  # Endpoint and rate limit configuration
│   ├── env.js        # Environment configuration
│   └── test-scenarios.js  # Test scenario configurations
├── utils/            # Utility functions
│   ├── checks.js     # Assertion functions
│   ├── common.js     # Common utilities
│   ├── metrics.js    # Metrics utilities
│   ├── helpers.js    # Test helper functions
│   └── reports.js    # Report generation utilities
├── reports/          # Test reports (auto-generated)
│   ├── json/         # JSON reports (aggregated metrics)
│   │   └── *.json    # JSON report for each test
│   └── html/         # HTML reports (visual)
│       └── *.html    # HTML report for each test
└── scenarios/        # Test scenarios
    ├── load-balancer-basic.js    # Basic functional tests (entry point)
    ├── load-concurrency.js       # Concurrency tests (through Load Balancer, all endpoints)
    ├── load-latency.js           # Latency tests (through Load Balancer, all endpoints)
    ├── load-throughput.js        # Throughput tests (through Load Balancer, all endpoints)
    ├── rate-limit-burst.js       # Burst limit tests
    ├── rate-limit-sustained.js   # Sustained rate tests
    └── token-bucket-behavior.js  # Token bucket algorithm tests (through Load Balancer)
```

## Running Tests

### Basic Functional Tests

```bash
# Load Balancer basic tests (entry point - tests full stack)
k6 run scenarios/load-balancer-basic.js
```

### Rate Limiting Behavior Tests

All rate limiting tests run through Load Balancer (full stack) and test all 3 endpoints:

```bash
# Burst limit tests (through Load Balancer)
k6 run scenarios/rate-limit-burst.js

# Sustained rate tests (through Load Balancer)
k6 run scenarios/rate-limit-sustained.js

# Token bucket behavior tests (through Load Balancer)
k6 run scenarios/token-bucket-behavior.js
```

### Load Tests

Load tests test the **full stack through Load Balancer** (production-like scenario):

- Load Balancer → Client Proxy → Count Server
- Tests all 3 endpoints with their specific rate limits

**Prerequisites:** Start infrastructure with Load Balancer:

```bash
# From project root
npm run start:infra:lb
```

**Throughput Tests:**

```bash
# Tests all 3 endpoints through Load Balancer
k6 run scenarios/load-throughput.js
```

**Latency Tests:**

```bash
# Tests all 3 endpoints through Load Balancer
k6 run scenarios/load-latency.js
```

**Concurrency Tests:**

```bash
# Tests all 3 endpoints through Load Balancer
k6 run scenarios/load-concurrency.js
```

### Using npm Scripts

```bash
cd k6-tests

# Basic functional tests
npm run test:basic                    # Load Balancer basic tests (entry point)

# Rate limiting behavior tests
npm run test:rate-limit:burst         # Burst limit tests
npm run test:rate-limit:sustained     # Sustained rate tests
npm run test:rate-limit:token-bucket  # Token bucket behavior tests

# Load tests - Throughput (tests all 3 endpoints through Load Balancer)
npm run test:load:throughput

# Load tests - Latency (tests all 3 endpoints through Load Balancer)
npm run test:load:latency

# Load tests - Concurrency (tests all 3 endpoints through Load Balancer)
npm run test:load:concurrency
```

## Test Reports

After each test run, a JSON report is **automatically generated** in the `reports/` directory by default.

### Report Files

Each test generates **two report files** (JSON + HTML) in separate directories:

**JSON Reports** (`reports/json/`):
- `reports/json/load-balancer-basic.json` - Basic functional tests
- `reports/json/rate-limit-burst.json` - Burst limit tests
- `reports/json/rate-limit-sustained.json` - Sustained rate tests
- `reports/json/token-bucket-behavior.json` - Token bucket behavior tests
- `reports/json/load-throughput.json` - Throughput tests
- `reports/json/load-latency.json` - Latency tests
- `reports/json/load-concurrency.json` - Concurrency tests

**HTML Reports** (`reports/html/`):
- `reports/html/load-balancer-basic.html` - Basic functional tests
- `reports/html/rate-limit-burst.html` - Burst limit tests
- `reports/html/rate-limit-sustained.html` - Sustained rate tests
- `reports/html/token-bucket-behavior.html` - Token bucket behavior tests
- `reports/html/load-throughput.html` - Throughput tests
- `reports/html/load-latency.html` - Latency tests
- `reports/html/load-concurrency.html` - Concurrency tests

### Report Behavior

- **New test**: If you run a different test, new report files (JSON + HTML) are created
- **Same test**: If you run the same test again, the report files are overwritten with the latest results
- **Formats**:
    - **JSON**: Aggregated metrics (summary) - compact and easy to parse programmatically
    - **HTML**: Visual report with charts, graphs, and detailed statistics - easy to view in browser
- **Default**: Reports are generated automatically using `handleSummary` function (no command-line flags needed)

### Disabling Reports

To disable report generation, set the `DISABLE_REPORTS` environment variable:

```bash
# Disable reports for a single test
DISABLE_REPORTS=true npm run test:basic

# Or on Windows PowerShell
$env:DISABLE_REPORTS="true"; npm run test:basic
```

### Report Structure

**JSON Report** includes aggregated summary data:

- Test execution summary (duration, VUs, iterations)
- Aggregated metrics (HTTP, custom, execution) with statistics (min, max, avg, p50, p90, p95, p99)
- Threshold results (passed/failed)
- Checks results (passed/failed)
- Summary statistics for each metric (not individual data points)

**HTML Report** provides:

- Visual charts and graphs for all metrics
- Interactive tables with detailed statistics
- Threshold status indicators
- Checks results visualization
- Easy-to-read summary dashboard

**Note**: Reports use `handleSummary` function (same approach as reference project) which provides aggregated data instead of all individual data points, making files much smaller and easier to analyze. HTML reports are generated using [k6-reporter](https://github.com/benc-uk/k6-reporter).

### Viewing Reports

**HTML Reports**: Simply open the `.html` file in any web browser for a visual, interactive view of test results with charts and graphs.

**JSON Reports**: Use any JSON viewer or parse them programmatically for analysis. Useful for:

- Automated analysis and comparison
- Integration with CI/CD pipelines
- Programmatic processing

The reports are useful for:

- Comparing test results over time
- Analyzing performance trends
- Debugging test failures
- Sharing results with team members

**Note**: Report files (both JSON and HTML) are automatically ignored by git (see `.gitignore`).

## Configuration

### Environment Variables

- `ENV` - Environment name (default: `local`)
- `BASE_URL` - Base URL for services (default: `http://localhost`)
- `DISABLE_REPORTS` - Disable report generation (set to `true` or `1` to disable)
- `ENABLE_RESET` - Enable reset endpoint on Count Server (default: `true` when starting infrastructure via `start-infrastructure.js`)

**Note:** Load tests always use Load Balancer (full stack). For component-specific tests, use basic functional tests.

### Token Reset Functionality

All tests automatically reset token buckets before execution to ensure a clean state. This is handled by the `setup()` function in each test scenario.

**Helper Functions** (available in `utils/helpers.js`):

- `resetAllTokenBuckets(countServerUrl)` - Resets all endpoint token buckets and verifies the reset was successful
- `resetEndpointTokens(endpoint, countServerUrl)` - Resets a specific endpoint's token bucket and verifies the reset

**How it works**:

1. Before each test, `setup()` calls `resetAllTokenBuckets()`
2. The function sends a reset request to the Count Server's `/reset/` endpoint
3. After reset, it verifies the reset was successful by making a test request and checking the token count
4. If verification fails, a warning is logged but the test continues

**Infrastructure Setup**:

The reset endpoint is automatically enabled when starting infrastructure via `scripts/start-infrastructure.js` (default: `ENABLE_RESET=true`). To disable it:

```bash
cross-env ENABLE_RESET=false PROXY_COUNT=3 ENABLE_LB=true node scripts/start-infrastructure.js
```

**Note**: The reset endpoint is only available when `ENABLE_RESET=true` is set on the Count Server. If reset fails, tests will log a warning but continue execution.

### Endpoints Configuration

Endpoints and rate limits are configured in `config/endpoints.js` based on `rate-limiter-service/config.json`:

- `GET /user/:id`: burst: 10, sustained: 6/min
- `PATCH /user/:id`: burst: 10, sustained: 5/min
- `POST /userinfo`: burst: 300, sustained: 100/min

## Test Scenarios

### Basic Functional Tests

#### load-balancer-basic.js

**Purpose**: Verifies that the Load Balancer (entry point) works correctly and the full stack is functional.

**What it tests**:

- Health check endpoint - verifies Load Balancer reports correct proxy count and proxy list
- Request routing through Load Balancer - ensures requests are properly proxied to Client Proxies
- Round-robin distribution - basic verification that multiple requests are handled
- All configured endpoints - tests that all 3 endpoints (GET /user/:id, PATCH /user/:id, POST /userinfo) work through Load Balancer

**Why it's needed**: This is the entry point test that validates the entire infrastructure is set up correctly before running more complex tests. It ensures the Load Balancer can route requests and the full stack (Load Balancer → Client Proxy → Count Server) is operational.

---

### Rate Limiting Behavior Tests

All rate limiting tests run through Load Balancer (full stack) and test all 3 endpoints to verify rate limiting works correctly in production-like conditions.

#### rate-limit-burst.js

**Purpose**: Verifies that burst limits are correctly enforced for each endpoint.

**What it tests**:

- **GET /user/:id**: Verifies that exactly 10 requests (burst limit) are accepted, and the 11th is rejected
- **PATCH /user/:id**: Verifies that exactly 10 requests (burst limit) are accepted, and the 11th is rejected
- **POST /userinfo**: Verifies that requests are accepted up to burst limit (tests first 10 of 300 to keep test duration reasonable)

**Why it's needed**: Burst limits allow clients to make a burst of requests quickly. This test ensures the system correctly enforces these limits and rejects requests once the burst is exhausted. Critical for preventing abuse while allowing legitimate burst traffic.

#### rate-limit-sustained.js

**Purpose**: Verifies that tokens refill at the correct sustained rate after being exhausted.

**What it tests**:

- **GET /user/:id**: Exhausts all tokens, waits for refill interval (6/min = ~10s per token), verifies one token refills
- **PATCH /user/:id**: Exhausts all tokens, waits for refill interval (5/min = ~12s per token), verifies one token refills
- **POST /userinfo**: Exhausts 10 tokens, waits for refill interval (100/min = ~0.6s per token), verifies one token refills

**Why it's needed**: After burst is exhausted, tokens should refill at the sustained rate. This test validates the token bucket algorithm correctly refills tokens over time, allowing continuous (but limited) access to the API.

#### token-bucket-behavior.js

**Purpose**: Tests the core token bucket algorithm behavior - initialization, consumption, refill, capping, and endpoint independence.

**What it tests**:

1. **Initial State**: Verifies bucket starts with burst tokens (e.g., 10 for GET /user/:id)
2. **Token Consumption**: Verifies tokens decrease correctly with each request
3. **Refill After Exhaustion**: Exhausts tokens, waits for refill, verifies token becomes available
4. **Capping at Burst Limit**: Waits for multiple refills, verifies bucket doesn't exceed burst limit
5. **Endpoint Independence**: Exhausts one endpoint, verifies other endpoints still work independently

**Why it's needed**: This is a comprehensive test of the token bucket algorithm implementation. It ensures the core rate limiting logic works correctly - tokens are consumed, refilled at the right rate, capped at burst limit, and each endpoint has its own independent bucket.

---

### Load Tests

Load tests measure system performance under various load conditions. All tests run through Load Balancer (full stack) and test all 3 endpoints to simulate real-world usage.

#### load-throughput.js

**Purpose**: Measures system throughput (requests per second) under different load levels.

**What it tests**:

- **GET /user/:id**: Tests at burst level (10 req/s) - measures actual throughput after rate limiting kicks in
- **PATCH /user/:id**: Tests at burst level (10 req/s) - measures actual throughput after rate limiting kicks in
- **POST /userinfo**: Tests at sustained rate level (2 req/s) - measures throughput at sustained rate

**Load pattern**: Uses `constant-arrival-rate` executor to maintain steady request rate. Scenarios run sequentially (GET: 0-30s, PATCH: 30-60s, POST: 60-90s).

**Why it's needed**: Throughput tests verify the system can handle the declared load. After burst is exhausted, throughput drops to sustained rate. This test measures actual throughput and ensures it meets expectations. Critical for capacity planning and SLA validation.

#### load-latency.js

**Purpose**: Measures request latency (response time) under moderate load.

**What it tests**:

- Latency for all 3 endpoints under moderate load (5 req/s)
- Measures p50, p95, p99 percentiles
- Tests latency through full stack (Load Balancer → Client Proxy → Count Server)

**Load pattern**: Uses `constant-arrival-rate` executor with 5 req/s for 30 seconds. Randomly selects endpoints to test latency across different rate limit configurations.

**Why it's needed**: Latency is a critical performance metric. This test ensures response times remain acceptable under load. High latency can indicate bottlenecks, resource contention, or inefficient processing. Important for user experience and SLA compliance.

#### load-concurrency.js

**Purpose**: Tests system behavior under increasing concurrent load (multiple simultaneous users).

**What it tests**:

- System behavior with ramping concurrency: 0 → 10 → 50 → 100 VUs
- Verifies system handles concurrent requests correctly
- Measures latency and error rate under high concurrency
- Tests all 3 endpoints under concurrent load

**Load pattern**: Uses `ramping-vus` executor to gradually increase virtual users (VUs) from 0 to 100, then ramp down. Randomly selects endpoints to test concurrency across different rate limits.

**Why it's needed**: Concurrency tests verify the system can handle multiple simultaneous users without blocking or degrading performance. Critical for ensuring async I/O works correctly and the system scales with concurrent load. High concurrency can reveal race conditions, resource leaks, or blocking operations.

## Metrics

Tests collect the following custom metrics:

- `request_latency`: Request latency trend
- `accepted_latency`: Latency for accepted requests
- `rejected_latency`: Latency for rejected requests
- `accepted_requests`: Counter for accepted requests
- `rejected_requests`: Counter for rejected requests
- `acceptance_rate`: Rate of accepted requests
- `remaining_tokens`: Trend of remaining tokens
- `token_consumption`: Counter for token consumption

## Thresholds

Default thresholds are configured for:

- `http_req_duration`: p(95) < 500ms
- `http_req_failed`: rate < 0.01 (1%)

Individual tests may override these thresholds.

## Load Testing Approach

Load tests are designed to test the **full production-like stack**:

- **Architecture**: Load Balancer → Client Proxy → Count Server
- **Endpoints**: All 3 endpoints are tested (GET /user/:id, PATCH /user/:id, POST /userinfo)
- **Rationale**:
    - Tests the complete system as it would be used in production
    - Verifies that Load Balancer distributes load correctly
    - Ensures all components work together under load
    - Tests all endpoints with their unique rate limit behaviors

## Notes

- Tests are designed to run within the 30-second execution time limit
- Memory usage is optimized to stay within 4GB limit
- Tests use tags for metrics grouping by component and endpoint
- Make sure to start the appropriate infrastructure before running tests

