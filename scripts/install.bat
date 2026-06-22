@echo off
echo ============================================
echo   Agent Ollie — Installation Script
echo ============================================
echo.

:: Check Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js not found. Install from https://nodejs.org
    pause
    exit /b 1
)

echo [OK] Node.js found: 
node -v
echo.

:: Install dependencies
echo [1/4] Installing dependencies...
call npm install --production
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install dependencies
    pause
    exit /b 1
)
echo [OK] Dependencies installed
echo.

:: Check PM2
where pm2 >nul 2>&1
if %errorlevel% neq 0 (
    echo [2/4] Installing PM2 globally...
    call npm install -g pm2
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install PM2
        pause
        exit /b 1
    )
) else (
    echo [2/4] PM2 already installed
)
echo [OK] PM2 ready
echo.

:: Start with PM2
echo [3/4] Starting Agent Ollie with PM2...
call pm2 start ecosystem.config.js
if %errorlevel% neq 0 (
    echo [ERROR] Failed to start with PM2
    pause
    exit /b 1
)
echo [OK] Agent Ollie started
echo.

:: Save PM2 process list
echo [4/4] Saving PM2 process list...
call pm2 save
echo [OK] Process list saved
echo.

echo ============================================
echo   Agent Ollie is now running!
echo ============================================
echo.
echo   Status  : pm2 status
echo   Logs    : pm2 logs agent-ollie
echo   Stop    : pm2 stop agent-ollie
echo   Restart : pm2 restart agent-ollie
echo.
echo   For auto-start on boot, run:
echo   pm2-startup install
echo   pm2 save
echo.
pause
