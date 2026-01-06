#!/bin/bash
export RUN_MODE=${RUN_MODE:-development}
export COUNT_NODE_PORT=${COUNT_NODE_PORT:-3000}
export PROXY_PORT=${PROXY_PORT:-4000}
export LB_PORT=${LB_PORT:-5000}

ACTION=${1:-""}

if [ "$ACTION" = "infra" ]; then
    export RUN_MODE=count_server
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    COUNT_SERVER_PID=$!
    sleep 1

    export RUN_MODE=client_proxy
    export PROXY_PORT=4000
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    PROXY1_PID=$!
    sleep 1

    export RUN_MODE=client_proxy
    export PROXY_PORT=4001
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    PROXY2_PID=$!
    sleep 1

    export RUN_MODE=load_balancer
    export PROXY_ENDPOINTS=localhost:4000,localhost:4001
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    LB_PID=$!

    trap "kill $LB_PID $PROXY2_PID $PROXY1_PID $COUNT_SERVER_PID 2>/dev/null; wait $LB_PID $PROXY2_PID $PROXY1_PID $COUNT_SERVER_PID 2>/dev/null; exit" INT TERM

    wait $LB_PID
    kill $PROXY2_PID $PROXY1_PID $COUNT_SERVER_PID 2>/dev/null
    wait $PROXY2_PID $PROXY1_PID $COUNT_SERVER_PID 2>/dev/null
elif [ "$ACTION" = "test:dev" ]; then
    export RUN_MODE=development
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    SERVER_PID=$!
    sleep 2
    npx mocha ./specs/**/*.dev.test.js
    TEST_EXIT_CODE=$?
    kill $SERVER_PID 2>/dev/null
    wait $SERVER_PID 2>/dev/null
    exit $TEST_EXIT_CODE
elif [ "$ACTION" = "test:count-server" ]; then
    export RUN_MODE=count_server
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    SERVER_PID=$!
    sleep 2
    npx mocha ./specs/count_server.prod.test.js
    TEST_EXIT_CODE=$?
    kill $SERVER_PID 2>/dev/null
    wait $SERVER_PID 2>/dev/null
    exit $TEST_EXIT_CODE
elif [ "$ACTION" = "test:client-proxy" ]; then
    export RUN_MODE=client_proxy
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    SERVER_PID=$!
    sleep 2
    npx mocha ./specs/client_proxy.prod.test.js
    TEST_EXIT_CODE=$?
    kill $SERVER_PID 2>/dev/null
    wait $SERVER_PID 2>/dev/null
    exit $TEST_EXIT_CODE
elif [ "$ACTION" = "test:lb" ]; then
    export RUN_MODE=count_server
    export ENABLE_RESET=true
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    COUNT_SERVER_PID=$!
    sleep 1

    export RUN_MODE=client_proxy
    export PROXY_PORT=4000
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    PROXY1_PID=$!
    sleep 1

    export RUN_MODE=client_proxy
    export PROXY_PORT=4001
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    PROXY2_PID=$!
    sleep 1

    export RUN_MODE=load_balancer
    export PROXY_ENDPOINTS=localhost:4000,localhost:4001
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    LB_PID=$!
    sleep 2

    npx mocha ./specs/load_balancer.test.js
    TEST_EXIT_CODE=$?

    kill $LB_PID 2>/dev/null
    kill $PROXY2_PID 2>/dev/null
    kill $PROXY1_PID 2>/dev/null
    kill $COUNT_SERVER_PID 2>/dev/null
    wait $LB_PID 2>/dev/null
    wait $PROXY2_PID 2>/dev/null
    wait $PROXY1_PID 2>/dev/null
    wait $COUNT_SERVER_PID 2>/dev/null
    exit $TEST_EXIT_CODE
else
    RUN_MODE=development
    export RUN_MODE
    node --stack-size=64000 --trace-uncaught "$(pwd)/src/main.js" &
    SERVER_PID=$!
    sleep 2
    npx mocha ./specs/**/*.dev.test.js
    TEST_EXIT_CODE=$?
    kill $SERVER_PID 2>/dev/null
    wait $SERVER_PID 2>/dev/null
    exit $TEST_EXIT_CODE
fi
