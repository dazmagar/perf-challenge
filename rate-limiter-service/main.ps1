try {
    Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope Process -Force -ErrorAction SilentlyContinue
} catch {
    # Ignore if Set-ExecutionPolicy fails
}

if (-not $env:RUN_MODE) { $env:RUN_MODE = "development" }
if (-not $env:COUNT_NODE_PORT) { $env:COUNT_NODE_PORT = "3000" }
if (-not $env:PROXY_PORT) { $env:PROXY_PORT = "4000" }
if (-not $env:LB_PORT) { $env:LB_PORT = "5000" }

$action = $args[0]

if ($action -eq "infra") {
    $env:RUN_MODE = "count_server"
    $countServerProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 1

    $env:RUN_MODE = "client_proxy"
    $env:PROXY_PORT = "4000"
    $proxy1Process = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 1

    $env:RUN_MODE = "client_proxy"
    $env:PROXY_PORT = "4001"
    $proxy2Process = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 1

    $env:RUN_MODE = "load_balancer"
    $env:PROXY_ENDPOINTS = "localhost:4000,localhost:4001"
    $lbProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow

    try {
        Wait-Process -Id $lbProcess.Id -ErrorAction SilentlyContinue
    } catch {
        # Process may have been terminated
    }

    Stop-Process -Id $lbProcess.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $proxy2Process.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $proxy1Process.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $countServerProcess.Id -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $lbProcess.Id -ErrorAction SilentlyContinue
    Wait-Process -Id $proxy2Process.Id -ErrorAction SilentlyContinue
    Wait-Process -Id $proxy1Process.Id -ErrorAction SilentlyContinue
    Wait-Process -Id $countServerProcess.Id -ErrorAction SilentlyContinue
} elseif ($action -eq "test:dev") {
    $env:RUN_MODE = "development"
    $serverProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 2
    & npx mocha ./specs/**/*.dev.test.js
    $testExitCode = if ($LASTEXITCODE -ne $null) { $LASTEXITCODE } elseif ($?) { 0 } else { 1 }
    if ($serverProcess -and -not $serverProcess.HasExited) {
        Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
        Wait-Process -Id $serverProcess.Id -ErrorAction SilentlyContinue
    }
    exit $testExitCode
} elseif ($action -eq "test:count-server") {
    $env:RUN_MODE = "count_server"
    $serverProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 2
    & npx mocha ./specs/count_server.prod.test.js
    $testExitCode = if ($LASTEXITCODE -ne $null) { $LASTEXITCODE } elseif ($?) { 0 } else { 1 }
    if ($serverProcess -and -not $serverProcess.HasExited) {
        Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
        Wait-Process -Id $serverProcess.Id -ErrorAction SilentlyContinue
    }
    exit $testExitCode
} elseif ($action -eq "test:client-proxy") {
    $env:RUN_MODE = "client_proxy"
    $serverProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 2
    & npx mocha ./specs/client_proxy.prod.test.js
    $testExitCode = if ($LASTEXITCODE -ne $null) { $LASTEXITCODE } elseif ($?) { 0 } else { 1 }
    if ($serverProcess -and -not $serverProcess.HasExited) {
        Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
        Wait-Process -Id $serverProcess.Id -ErrorAction SilentlyContinue
    }
    exit $testExitCode
} elseif ($action -eq "test:lb") {
    $env:RUN_MODE = "count_server"
    $env:ENABLE_RESET = "true"
    $countServerProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 1

    $env:RUN_MODE = "client_proxy"
    $env:PROXY_PORT = "4000"
    $proxy1Process = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 1

    $env:RUN_MODE = "client_proxy"
    $env:PROXY_PORT = "4001"
    $proxy2Process = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 1

    $env:RUN_MODE = "load_balancer"
    $env:PROXY_ENDPOINTS = "localhost:4000,localhost:4001"
    $lbProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 2

    & npx mocha ./specs/load_balancer.test.js
    $testExitCode = if ($LASTEXITCODE -ne $null) { $LASTEXITCODE } elseif ($?) { 0 } else { 1 }

    Stop-Process -Id $lbProcess.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $proxy2Process.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $proxy1Process.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $countServerProcess.Id -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $lbProcess.Id -ErrorAction SilentlyContinue
    Wait-Process -Id $proxy2Process.Id -ErrorAction SilentlyContinue
    Wait-Process -Id $proxy1Process.Id -ErrorAction SilentlyContinue
    Wait-Process -Id $countServerProcess.Id -ErrorAction SilentlyContinue
    exit $testExitCode
} else {
    $env:RUN_MODE = "development"
    $serverProcess = Start-Process -FilePath "node" -ArgumentList "--stack-size=64000", "--trace-uncaught", "$PWD/src/main.js" -PassThru -NoNewWindow
    Start-Sleep -Seconds 2
    & npx mocha ./specs/**/*.dev.test.js
    $testExitCode = if ($LASTEXITCODE -ne $null) { $LASTEXITCODE } elseif ($?) { 0 } else { 1 }
    if ($serverProcess -and -not $serverProcess.HasExited) {
        Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
        Wait-Process -Id $serverProcess.Id -ErrorAction SilentlyContinue
    }
    exit $testExitCode
}
