# Rate Limiter Exercise

## Instructions

- This exercise is estimated to take **90-180 minutes** for someone comfortable with `nodejs` and `express`.
- We provide 2 basic "Hello World" API boilerplate apps (client proxy, count server) implemented in `nodeJS` and `express` (v16.13.0, supporting ES2015 features). It also includes basic integration tests using `mocha` and `chai`. All tests must be in the `/specs` folder to run.
- The boilerplate is meant to accelerate you, but you **can change it and the project setup as you see fit**. You have access to a full terminal and can install additional `npm` packages or scripts. The pre-installed packages should be sufficient, but you are free to add more.
- This exercise represents an MVP/POC feature that will be **expanded upon further in the following interview stages**.
- There are no hidden tests or code that will automatically score the exercise. It will be **manually reviewed and graded** by the team's engineers, with expectations adjusted based on seniority.
- You should implement your solution as if developing code to be deployed and maintained by your team, considering the limited time frame, sandbox environment limitations, and requirements. You must **document any compromises, gaps, or possible follow-ups in a `README.md` file**.
- You will not have access to the exercise **after submission**, so it's recommended to keep a copy of the code for future interview stages.

## Additional Guidance

- There is a 2-hour session time limit, unless refreshed. It's recommended to **submit code and refresh once an hour** to ensure work is saved and to avoid timeout errors. This limit is not a strict deadline.

## Running

- **Install packages**: `npm install`
- **Run API**: `npm start` (stop with `ctrl + c`)
- **Run tests**: `npm test`
- **Call API using `curl` (examples provided):**
    - `curl http://localhost:4000`
    - `curl -X POST http://localhost:4000/ -H 'content-type: application/json' -d '{"name":"john smith"}'`

## Exercise

Implement a small `load limit service` to provide rate limiting capabilities to other services.

This service will track resource usage and limits, will not be accessible from the public internet, and will not expose customer-facing endpoints.

The service is designed to simulate a more complex architecture by operating in two distinct `run modes`: `Client_Proxy` and `Count_Server`.

Key objectives are `scalability` and `performance`, achieved by leveraging `async calls` to proxy requests to a `shared metric counting server`.

Approaches that might have limited accuracy but significantly improve performance (like `distributed counters` or `caching`) are acceptable, provided the tradeoffs are explained.

### Reference Architecture

```
            Service Clients
              │    │    │
              |    │    |
              ▼    ▼    ▼
        Application Load Balancer
                    │
                    │
                    ▼
┌────────────────────────────────────────────┐     ┌──────────────┐
│            Exercise (Dashed Box)           │     │ RUN_MODE_ENV │
│                                            │     └──────────────┘
│  ┌──────────────────────────────────────┐  │     ┌──────────────┐
│  │  Load Limit Service Instance         │  │     │ Client_Proxy │
│  │  Load Limit Service Instance         │  │     └──────────────┘
│  │  Load Limit Service Instance         │  │     ┌──────────────┐
│  └────────────────┬─────────────────────┘  │     │ Count_Server │
│                   │                        │     └──────────────┘
│                   ▼                        │
│  ┌──────────────────────────────────────┐  │
│  │  Load Limit Service Instance         │  │
│  └──────────────────────────────────────┘  │
│                                            │
└────────────────────────────────────────────┘
```

The service operates in two run modes controlled by the `RUN_MODE` environment variable:

- **Client_Proxy**: Multiple ephemeral instances that proxy requests to the count server
- **Count_Server**: Single instance that handles rate limiting logic and token bucket management

### Token Bucket Algorithm

Rate limiting uses `Burst limit` (higher) and `sustained limit` (lower).

**Example**: For the route template `GET users/:id`, a limit of `100 req burst` and `50 req/min sustained` is defined.

The algorithm allows accumulating "credit" or `tokens` up to a maximum (e.g., 100). Tokens refresh at the sustained rate (e.g., 50 per minute).

Each request deducts one token. If tokens run out, requests are rejected until tokens replenish at the sustained rate.

The `Token Bucket` algorithm is suggested as a suitable approach, but its use is optional as long as the requirements are met.

## Requirements

The service needs to:

1. **Load Configuration:**
    - Load `config.json` every time it starts.
    - This file contains an array named `rateLimitsPerEndpoint`.
    - Each entry in `rateLimitsPerEndpoint` defines a rate limit for a specific route template, including:
        - `endpoint`: The route template being limited (e.g., "GET /user/:id"). This acts as a static key provided by the caller to check and consume request tokens, regardless of the specific ID in the original request (e.g., "/user/12345" would map to "GET /user/:id").
        - `burst`: The maximum number of burst requests allowed.
        - `sustained`: The number of sustained requests allowed per minute.

2. **Expose an Endpoint:**
    - Provide a single endpoint at `/take/`.
    - This endpoint receives the route template from the caller to check its rate limit.

3. **Handle Requests (Rate Limiting Logic):**
    - The service is called by other client-facing services (as part of their middleware pipeline) to decide if a request for a given route template should be accepted or rejected.
    - **If the limit is NOT exceeded:**
        - The endpoint should consume one token.
        - It should return a response indicating the number of remaining tokens and confirming that the request is accepted.
    - **If the limit HAS been met (empty bucket):**
        - The endpoint's response should show 0 remaining tokens.
        - It should inform the consumer that the request is rejected.

4. **Token Bucket Behavior:**
    - The token bucket for each endpoint starts with a number of tokens equal to its `burst` value.
    - Tokens refill at a `sustained` rate per minute.
    - The maximum number of tokens in the bucket is capped at the `burst` value.

5. **Token Refill Rate Calculation:**
    - Token refilling should occur as quickly as possible.
    - A sustained rate of 120 requests per minute implies that 1 token should become available every 0.5 seconds.

## Assumptions

The implementation should consider the following:

- The `config.json` file will always fit in memory.
- The service will run on multiple ephemeral instances when the `RUN_MODE` environment variable is set to 'Client_Proxy'.
- The service will always run as a single instance when the `RUN_MODE` environment variable is set to 'Count_Server'.
- The service can operate in three modes: 'Client_Proxy', 'Count_Server', and 'development', controlled by the `RUN_MODE` environment variable.
- The 'development' run mode is designed to facilitate concurrent execution of both express applications during development.
- Service state can be kept in memory only, meaning it can be lost if the service crashes.
- The service operates within an internal network, with no direct exposure to the internet, and therefore does not require caller identification or authentication.

## Constraints

- Execution time limit: 30 seconds
- Memory limit: 4 gigabytes
