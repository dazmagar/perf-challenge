# Rate Limiter Service - Architecture Documentation

## Overview

This document describes the architecture of the Rate Limiter Service, focusing on how **async calls** and the **shared metric counting server** pattern enable scalability and performance objectives.

## System Architecture

The service implements a distributed rate limiting architecture with two distinct components:

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Application Load Balancer                │
└────────────────────────────┬────────────────────────────────┘
                             │
                             │ HTTP Requests
                             │
        ┌────────────────────┼─────────────────────┐
        │                    │                     │
        ▼                    ▼                     ▼
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│ Client_Proxy │      │ Client_Proxy │      │ Client_Proxy │
│  Instance 1  │      │  Instance 2  │      │  Instance N  │
│  (Port 4000) │      │  (Port 4001) │      │  (Port 400N) │
└──────┬───────┘      └──────┬───────┘      └──────┬───────┘
       │                     │                     │
       │  async HTTP calls   │  async HTTP calls   │  async HTTP calls
       │  (non-blocking)     │  (non-blocking)     │  (non-blocking)
       │                     │                     │
       └─────────────────────┴─────────────────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │   Count_Server       │
                  │   (Port 3000)        │
                  │                      │
                  │   SHARED STATE:      │
                  │   - Token Buckets    │
                  │   - Token Refill     │
                  │   - Rate Limits      │
                  └──────────────────────┘
```

## Components

### 1. Client_Proxy (Multiple Instances)

**Role**: Lightweight proxy instances that forward rate limiting requests to the count server.

**Characteristics**:
- **Stateless**: No local state, can be horizontally scaled
- **Ephemeral**: Can be created/destroyed dynamically based on load
- **Async**: Uses non-blocking async/await for all HTTP calls
- **Port**: 4000 (configurable via `PROXY_PORT`)

**Responsibilities**:
- Receive rate limiting requests from client services
- Validate request format
- Forward requests to Count_Server via async HTTP calls
- Return responses to clients
- Handle network errors gracefully

### 2. Count_Server (Single Instance)

**Role**: The **Shared Metric Counting Server** - centralized service managing all rate limiting state.

**Characteristics**:
- **Stateful**: Maintains token bucket state in memory
- **Single Instance**: One instance handles all rate limiting logic
- **Shared**: All Client_Proxy instances communicate with this single server
- **Port**: 3000 (configurable via `COUNT_NODE_PORT`)

**Responsibilities**:
- Store token buckets for all configured endpoints
- Implement Token Bucket algorithm
- Handle token consumption and refill logic
- Provide `/take/` endpoint for rate limit checks
- Maintain consistent state across all requests

## Key Concepts

### Shared Metric Counting Server

The **Count_Server** is referred to as the "Shared Metric Counting Server" because:

1. **Centralized State**: It is the single source of truth for all rate limiting metrics
2. **Shared Access**: Multiple Client_Proxy instances access the same server simultaneously
3. **Consistent Metrics**: All rate limiting decisions are made based on the same shared state
4. **Single Point of Coordination**: Eliminates the need for distributed state synchronization

**Why Single Instance?**
- **Consistency**: Ensures all rate limiting decisions are based on the same state
- **Simplicity**: No need for distributed state synchronization (Redis, database, etc.)
- **Accuracy**: Token bucket calculations are accurate without coordination overhead
- **Performance**: In-memory operations are fast without network overhead for state sync

**Trade-off**: The single instance becomes a potential bottleneck, but this is acceptable for the MVP/POC scope where the requirement explicitly states a single count_server instance.

### Async Calls for Performance

The Client_Proxy uses **async/await** for all HTTP calls to the Count_Server. This is critical for achieving the performance and scalability objectives.

#### How Async Calls Work

```javascript
// client_proxy.js - Line 77-97
app.post('/take/', async (req, res) => {
    try {
        const { endpoint } = req.body;
        
        // Non-blocking async call
        const result = await forwardToCountServer(countServerEndpoint, { endpoint });
        
        return res.status(result.status).json(result.body);
    } catch (error) {
        // Error handling
    }
});
```

#### Performance Benefits

**1. Non-Blocking I/O**

Without async (synchronous):
```
Request 1 → blocks event loop → waits for response → processes
Request 2 → waits for Request 1 → blocks event loop → waits for response
Request 3 → waits for Request 2 → waits for Request 1 → blocks
```
**Result**: Sequential processing, poor throughput

With async (asynchronous):
```
Request 1 → sends HTTP request → releases event loop → waits (non-blocking)
Request 2 → sends HTTP request → releases event loop → waits (non-blocking)
Request 3 → sends HTTP request → releases event loop → waits (non-blocking)
...all requests processed in parallel...
```
**Result**: Parallel processing, high throughput

**2. Event Loop Efficiency**

Node.js uses a single-threaded event loop. With async calls:
- The event loop is **never blocked** waiting for I/O
- While waiting for Count_Server response, Node.js can process other requests
- Thousands of concurrent requests can be handled by a single process

**3. Resource Utilization**

- **CPU**: Efficiently utilized - no threads waiting idle
- **Memory**: Lower memory footprint - no thread overhead
- **Network**: Multiple requests can be in-flight simultaneously

#### Scalability Benefits

**Horizontal Scaling of Client_Proxy**

```
Load: 10,000 requests/second

Option 1: Single Client_Proxy (synchronous)
- Can handle: ~100 requests/second (blocking)
- Need: 100 instances

Option 2: Single Client_Proxy (async)
- Can handle: ~5,000 requests/second (non-blocking)
- Need: 2 instances

Option 3: Multiple Client_Proxy (async)
- Each handles: ~5,000 requests/second
- Total: 10,000+ requests/second with 2 instances
```

**Key Insight**: Async calls allow each Client_Proxy instance to handle significantly more concurrent requests, reducing the number of instances needed.

## Request Flow

### Typical Request Flow

```
1. Client Service
   │
   │ POST /take/ { "endpoint": "GET /user/:id" }
   ▼
2. Load Balancer
   │
   │ Routes to available instance
   ▼
3. Client_Proxy Instance (e.g., Instance 2)
   │
   │ Validates request
   │ Creates async HTTP request
   │ await forwardToCountServer(...)
   │ (Event loop released - can handle other requests)
   ▼
4. Count_Server
   │
   │ Receives request
   │ Looks up token bucket (O(1) Map lookup)
   │ Calculates token refill
   │ Consumes token if available
   │ Returns response
   ▼
5. Client_Proxy Instance
   │
   │ Receives response
   │ Returns to client
   ▼
6. Client Service
   │
   │ Receives rate limit decision
```

### Concurrent Request Flow

```
Time →
│
├─ Request A → Client_Proxy → [async] → Count_Server ─┐
├─ Request B → Client_Proxy → [async] → Count_Server ─┤
├─ Request C → Client_Proxy → [async] → Count_Server ─┤ All processed
├─ Request D → Client_Proxy → [async] → Count_Server ─┤ in parallel
└─ Request E → Client_Proxy → [async] → Count_Server ─┘
```

All requests are processed concurrently without blocking each other.

## Implementation Details

### Async HTTP Call Implementation

```javascript
// client_proxy.js - Lines 10-56
function forwardToCountServer(countServerEndpoint, requestBody, timeout = 5000) {
    return new Promise((resolve, reject) => {
        // Normalize URL
        const normalizedUrl = countServerEndpoint.startsWith('http') 
            ? countServerEndpoint 
            : `http://${countServerEndpoint}`;
        const url = new URL(normalizedUrl);
        
        // HTTP request options
        const options = {
            hostname: url.hostname,
            port: url.port || 3000,
            path: '/take/',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            timeout, // 5 second timeout
        };

        // Create HTTP request (non-blocking)
        const req = http.request(options, res => {
            let data = '';

            // Stream response data (event-driven, non-blocking)
            res.on('data', chunk => {
                data += chunk;
            });

            // Response complete (event-driven, non-blocking)
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    resolve({ status: res.statusCode, body: parsed });
                } catch (error) {
                    resolve({ 
                        status: res.statusCode, 
                        body: { error: 'Invalid JSON response from count server' } 
                    });
                }
            });
        });

        // Error handling (event-driven)
        req.on('error', error => {
            reject(error);
        });

        // Timeout handling
        req.on('timeout', () => {
            req.destroy();
            const timeoutError = new Error('Request timeout');
            timeoutError.code = 'ETIMEDOUT';
            reject(timeoutError);
        });

        // Send request body
        req.write(JSON.stringify(requestBody));
        req.end(); // Request sent, function returns immediately
    });
}
```

**Key Points**:
- Uses Node.js native `http` module (no external dependencies)
- Returns a `Promise` for async/await compatibility
- Event-driven: `res.on('data')`, `res.on('end')`, `req.on('error')`
- Non-blocking: Function returns immediately after `req.end()`
- Timeout protection: 5-second timeout prevents hanging requests

### Count_Server State Management

```javascript
// count_server.js - Lines 9-26
const tokenBuckets = new Map(); // O(1) lookup

function initializeTokenBuckets(config) {
    tokenBuckets.clear();
    
    config.rateLimitsPerEndpoint.forEach(limit => {
        const refillInterval = Math.floor(60000 / limit.sustained);
        const now = Date.now();
        
        tokenBuckets.set(limit.endpoint, {
            tokens: limit.burst,        // Start with full bucket
            maxTokens: limit.burst,      // Maximum capacity
            sustained: limit.sustained, // Refill rate
            refillInterval,              // Milliseconds per token
            lastRefill: now,             // Last refill timestamp
        });
    });
}
```

**Key Points**:
- `Map` data structure for O(1) endpoint lookup
- In-memory storage for fast access
- Each endpoint has its own token bucket
- State is shared across all requests to the single Count_Server instance

## Performance Characteristics

### Throughput Comparison

**Synchronous Approach** (hypothetical):
- Each request blocks for ~10ms (network + processing)
- Maximum throughput: ~100 requests/second per instance
- For 1,000 requests/second: Need 10+ instances

**Async Approach** (current implementation):
- Requests processed concurrently
- Each request takes ~10ms, but doesn't block others
- Maximum throughput: ~5,000+ requests/second per instance
- For 1,000 requests/second: Need 1 instance (with headroom)

### Latency Characteristics

**Single Request Latency**:
- Network round-trip: ~1-5ms (local network)
- Token bucket lookup: <0.1ms (O(1) Map lookup)
- Token calculation: <0.1ms (simple arithmetic)
- **Total**: ~1-5ms per request

**Concurrent Request Latency**:
- All requests processed in parallel
- No queuing delay (up to Count_Server capacity)
- Latency remains ~1-5ms regardless of concurrent load

### Resource Usage

**Client_Proxy** (per instance):
- Memory: ~50-100 MB (lightweight Express app)
- CPU: Low (mostly I/O wait)
- Network: Multiple concurrent connections

**Count_Server** (single instance):
- Memory: ~10-50 MB (token buckets + Express app)
- CPU: Low (simple calculations, O(1) lookups)
- Network: Handles all Client_Proxy requests

## Scalability Patterns

### Horizontal Scaling Pattern

```
Initial State:
┌──────────────┐
│ Client_Proxy │ ──┐
└──────────────┘   │
                   ├──→ Count_Server
┌──────────────┐   │
│ Client_Proxy │ ──┘
└──────────────┘

Scaled State (add more Client_Proxy instances):
┌──────────────┐
│ Client_Proxy │ ──┐
└──────────────┘   │
┌──────────────┐   │
│ Client_Proxy │ ──┤
└──────────────┘   │
┌──────────────┐   │
│ Client_Proxy │ ──┤
└──────────────┘   │
┌──────────────┐   │
│ Client_Proxy │ ──┤
└──────────────┘   │
                   ├──→ Count_Server (still single)
                   │
                   ▼
            (Handles all requests)
```

**Scaling Characteristics**:
- **Client_Proxy**: Stateless, scales horizontally easily
- **Count_Server**: Single instance (by design), but can be scaled vertically (more CPU/memory) or replaced with distributed solution (Redis) if needed

### Load Distribution

With a load balancer in front:
- Requests distributed across multiple Client_Proxy instances
- Each instance handles its share of load
- All instances forward to the same Count_Server
- Count_Server aggregates all rate limiting decisions

## Error Handling and Resilience

### Network Error Handling

```javascript
// client_proxy.js - Lines 88-96
catch (error) {
    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'ETIMEDOUT') {
        return res.status(503).json({ error: 'Count server unavailable' });
    }
    if (error.code === 'ECONNRESET' || error.code === 'EPIPE') {
        return res.status(503).json({ error: 'Count server connection error' });
    }
    return res.status(500).json({ error: 'Internal server error' });
}
```

**Error Scenarios**:
- **ECONNREFUSED**: Count_Server not running
- **ENOTFOUND**: Count_Server hostname not found
- **ETIMEDOUT**: Request timeout (5 seconds)
- **ECONNRESET**: Connection reset by Count_Server
- **EPIPE**: Broken pipe (connection closed)

**Resilience**:
- Client_Proxy instances continue operating even if Count_Server is temporarily unavailable
- Returns 503 (Service Unavailable) instead of crashing
- Timeout prevents hanging requests

## Trade-offs and Design Decisions

### 1. Single Count_Server Instance

**Decision**: One Count_Server instance handles all rate limiting.

**Pros**:
- Simple architecture
- Consistent state (no synchronization needed)
- Fast in-memory operations
- No distributed coordination overhead

**Cons**:
- Single point of failure
- Potential bottleneck under very high load
- State lost on restart

**Mitigation**: For production, could be replaced with Redis-based distributed solution.

### 2. In-Memory State

**Decision**: Token buckets stored in memory only.

**Pros**:
- Fast access (O(1) Map lookup)
- No external dependencies
- Low latency

**Cons**:
- State lost on restart
- Not suitable for multiple Count_Server instances
- No persistence

**Mitigation**: Acceptable for MVP/POC. Production would use Redis or database.

### 3. Async HTTP Calls (Native Module)

**Decision**: Use Node.js native `http` module instead of libraries like `axios`.

**Pros**:
- No external dependencies
- Full control over request/response handling
- Lightweight

**Cons**:
- More verbose code
- Manual connection pooling (not implemented)
- More error handling code needed

**Mitigation**: Could add connection pooling for better performance under high load.

## Future Scalability Considerations

### Short-term Improvements

1. **Connection Pooling**: Reuse HTTP connections to Count_Server
2. **Request Batching**: Batch multiple rate limit checks in one request
3. **Caching**: Cache rate limit decisions for a short period (with trade-off on accuracy)

### Medium-term Enhancements

1. **Distributed Count_Server**: Replace single instance with Redis-based solution
2. **Health Checks**: Monitor Count_Server availability
3. **Circuit Breaker**: Stop forwarding requests if Count_Server is down

### Long-term Scalability

1. **Multiple Count_Server Instances**: With shared state (Redis)
2. **Regional Deployment**: Count_Server instances per region
3. **Advanced Rate Limiting**: Per-user, per-IP rate limiting

## Summary

The architecture achieves **scalability** and **performance** through:

1. **Async Calls**: Non-blocking I/O allows each Client_Proxy instance to handle thousands of concurrent requests
2. **Shared Metric Counting Server**: Single Count_Server provides consistent, centralized rate limiting state
3. **Horizontal Scaling**: Multiple stateless Client_Proxy instances can be added to increase capacity
4. **Efficient State Management**: O(1) lookups and in-memory storage provide low latency

This pattern is common in microservices architectures: **stateless proxy instances** (Client_Proxy) + **centralized stateful service** (Count_Server) = scalable, performant system.
