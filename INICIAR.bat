@echo off
chcp 65001 >nul
title Sao Romao - Relatorios de Producao  (feche para desligar)
cd /d "%~dp0"

echo.
echo    ####   ####
echo    #      #   #     F E R R A M E N T A S
echo    ####   ####      S A O   R O M A O
echo       #   #  #
echo    ####   #   #     Relatorios de Producao
echo.
echo  ==========================================================
echo    Para DESLIGAR o programa: basta FECHAR esta janela.
echo  ==========================================================
echo.

REM ===== 1) Garante o Node.js =====
set "NEED_PATH="
where node >nul 2>nul
if errorlevel 1 (
  if exist "%ProgramFiles%\nodejs\node.exe" (
    set "NEED_PATH=1"
  ) else (
    echo Node.js nao encontrado. Tentando instalar automaticamente...
    echo.
    where winget >nul 2>nul
    if errorlevel 1 (
      echo Nao foi possivel instalar sozinho. Abrindo a pagina do Node.js...
      start "" https://nodejs.org/pt-br/download/prebuilt-installer
      echo Instale o Node.js LTS e depois abra este programa de novo.
      echo.
      pause
      exit /b 1
    )
    winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
    if exist "%ProgramFiles%\nodejs\node.exe" set "NEED_PATH=1"
  )
)
if defined NEED_PATH set "PATH=%ProgramFiles%\nodejs;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo O Node.js foi instalado. FECHE esta janela e abra o programa de novo.
  echo.
  pause
  exit /b 1
)

REM ===== 2) Instala os componentes do app (so na 1a vez ou se faltar algo) =====
if not exist "node_modules\next\dist\bin\next" (
  echo Instalando componentes ^(apenas na primeira vez, pode demorar^)...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto :erro
)
if not exist ".next" (
  echo Preparando o aplicativo ^(apenas na primeira vez^)...
  call npm run build
  if errorlevel 1 goto :erro
)

REM ===== 3) Abre o navegador e sobe o servidor =====
echo Abrindo o navegador em http://localhost:3000 ...
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 4; Start-Process 'http://localhost:3000'"
echo.
echo Pronto! Mantenha esta janela aberta enquanto usa o programa.
echo.

node "node_modules\next\dist\bin\next" start
goto :fim

:erro
echo.
echo Ocorreu um erro ao preparar o aplicativo. Verifique sua internet.
echo.
pause

:fim
