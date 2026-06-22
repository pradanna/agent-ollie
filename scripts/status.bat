@echo off
echo ============================================
echo   Agent Ollie — Status Check
echo ============================================
echo.

:: Check PM2
where pm2 >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] PM2 not found. Run install.bat first.
    pause
    exit /b 1
)

echo --- PM2 Process Status ---
call pm2 status agent-ollie
echo.

echo --- Health Check ---
curl -s http://localhost:4700/health 2>nul
if %errorlevel% neq 0 (
    echo [WARN] Agent Ollie is not responding on port 4700
) else (
    echo.
)
echo.

echo --- Recent Logs (last 20 lines) ---
call pm2 logs agent-ollie --lines 20 --nostream
echo.
pause
