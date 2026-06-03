@echo off
chcp 65001 >nul
title Relatorios de Producao  -  FECHE esta janela para desligar o servidor
cd /d "%~dp0"

echo ============================================================
echo    RELATORIOS DE PRODUCAO
echo.
echo    O programa vai abrir no seu navegador.
echo    Para DESLIGAR: basta FECHAR esta janela preta.
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao foi encontrado.
  echo Instale o Node.js em https://nodejs.org e tente novamente.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando componentes ^(apenas na primeira vez, pode demorar^)...
  call npm install
)
if not exist ".next" (
  echo Preparando o aplicativo ^(apenas na primeira vez^)...
  call npm run build
)

echo Abrindo o navegador em http://localhost:3000 ...
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 4; Start-Process 'http://localhost:3000'"

echo.
echo Servidor iniciado. Mantenha esta janela aberta enquanto usa o programa.
echo.

node "node_modules\next\dist\bin\next" start

echo.
echo Servidor encerrado.
