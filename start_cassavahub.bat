@echo off
chcp 65001 >nul
title Cassava Hub - Khoi dong he thong
set "ROOT=%~dp0"
set "OLLAMA=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"
set "CLOUDFLARED=C:\Program Files (x86)\cloudflared\cloudflared.exe"

echo ========================================================
echo   CASSAVA HUB - KHOI DONG HE THONG (https://cassavahub.vn)
echo ========================================================

echo [1/4] Kiem tra va khoi dong Ollama AI (cassava-brain)...
netstat -ano | findstr ":11434 " | findstr "LISTENING" >nul
if errorlevel 1 (
    if exist "%OLLAMA%" (
        start "Cassava Hub - Ollama AI" /min "%OLLAMA%" serve
    ) else (
        start "Cassava Hub - Ollama AI" /min ollama serve
    )
) else (
    echo       Ollama da chay san tren cong 11434.
)

echo [2/4] Khoi dong Backend FastAPI (cong 8000)...
start "Cassava Hub - Backend API" /min cmd /k "cd /d "%ROOT%backend" && python -m uvicorn main:app --host 127.0.0.1 --port 8000"

echo [3/4] Khoi dong Frontend Vite (cong 5173)...
start "Cassava Hub - Frontend" /min cmd /k "cd /d "%ROOT%frontend" && npm run dev -- --host 127.0.0.1 --port 5173"

echo [4/4] Khoi dong Cloudflare Tunnel (cassavahub.vn)...
if exist "%CLOUDFLARED%" (
    start "Cassava Hub - Cloudflare Tunnel" /min "%CLOUDFLARED%" tunnel run cassava-hub-live
) else (
    start "Cassava Hub - Cloudflare Tunnel" /min cloudflared tunnel run cassava-hub-live
)

echo.
echo Dang cho cac dich vu san sang...
timeout /t 4 /nobreak >nul
start "" "https://cassavahub.vn"
echo.
echo [OK] Tat ca 4 dich vu da duoc khoi dong!
echo      Truy cap: https://cassavahub.vn
echo      De tat toan bo (giai phong RAM/VRAM), bam dup file stop_cassavahub.bat
echo.
pause
