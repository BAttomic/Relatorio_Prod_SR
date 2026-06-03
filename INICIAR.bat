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

REM ===== 0) Verifica se esta rodando de dentro de um ZIP =====
echo "%~dp0" | findstr /i "\\Temp\\" >nul
if not errorlevel 1 (
  echo  ATENCAO: Voce abriu este programa de dentro de um arquivo compactado!
  echo.
  echo  Isso nao funciona. Siga os passos abaixo:
  echo.
  echo    1. FECHE esta janela.
  echo    2. Clique com o botao direito no arquivo ZIP.
  echo    3. Escolha "Extrair tudo..." ou "Extract Here".
  echo    4. Abra a PASTA extraida e execute o INICIAR.bat de la.
  echo.
  pause
  exit /b 1
)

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
if exist "node_modules\next\dist\bin\next" goto :ja_instalado

echo Instalando componentes ^(apenas na primeira vez, pode demorar^)...
call npm install --no-audit --no-fund
set "_npm_err=%ERRORLEVEL%"
if %_npm_err% neq 0 (
  echo.
  echo  ERRO: O download dos componentes falhou.
  echo  Limpando arquivos parciais, aguarde...
  if exist "node_modules" rmdir /s /q "node_modules" 2>nul
  echo.
  echo  Verifique se voce esta conectado a internet e
  echo  execute o programa de novo.
  echo.
  pause
  exit /b 1
)

:ja_instalado

REM ===== 3) Compila o app (so na 1a vez — BUILD_ID so existe apos build completo) =====
if exist ".next\BUILD_ID" goto :ja_compilado

echo Preparando o aplicativo ^(apenas na primeira vez^)...
if exist ".next" rmdir /s /q ".next" 2>nul
call npm run build
set "_build_err=%ERRORLEVEL%"
if %_build_err% neq 0 (
  if exist ".next" rmdir /s /q ".next" 2>nul
  echo.
  echo  Ocorreu um erro ao preparar o aplicativo.
  echo  Tente executar o programa de novo.
  echo  Se o erro persistir, entre em contato com o suporte.
  echo.
  pause
  exit /b 1
)

:ja_compilado

REM ===== 4) Verifica se o programa ja esta rodando =====
netstat -an 2>nul | findstr /i ":3000 " >nul
if not errorlevel 1 (
  echo.
  echo  O programa ja esta rodando!
  echo  Abrindo o navegador em http://localhost:3000 ...
  echo.
  start "" "http://localhost:3000"
  pause
  exit /b 0
)

REM ===== 5) Abre o navegador e sobe o servidor =====
echo Abrindo o navegador em http://localhost:3000 ...
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 4; Start-Process 'http://localhost:3000'"
echo.
echo Pronto! Mantenha esta janela aberta enquanto usa o programa.
echo.

node "node_modules\next\dist\bin\next" start
