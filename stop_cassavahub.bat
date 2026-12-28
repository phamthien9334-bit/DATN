@echo off
chcp 65001 >nul
title Cassava Hub - Tat he thong

echo ========================================================
echo   CASSAVA HUB - TAT TOAN BO DICH VU & GIAI PHONG RAM
echo ========================================================

echo [1/4] Tat Cloudflare Tunnel...
taskkill /F /IM cloudflared.exe >nul 2>&1

echo [2/4] Tat Ollama AI (giai phong RAM/VRAM)...
taskkill /F /IM ollama.exe >nul 2>&1
taskkill /F /IM "ollama app.exe" >nul 2>&1

echo [3/4] Tat Backend FastAPI (cong 8000)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8000 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1

echo [4/4] Tat Frontend Vite (cong 5173)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1

echo.
echo [OK] Da tat sach toan bo 4 dich vu!
echo.
pause
