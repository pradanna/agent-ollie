@echo off
echo Starting Agent Ollie...
cd /d "%~dp0.."
call pm2 start ecosystem.config.js
echo Agent Ollie started. Use "pm2 logs agent-ollie" to view logs.
