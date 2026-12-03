@echo off
chcp 65001 >nul
cd /d "%~dp0"
title BOT FAC PLUS
where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado. Instale Node.js 22 LTS: https://nodejs.org/
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo [AVISO] Arquivo .env criado. Abra-o e preencha DISCORD_TOKEN e GUILD_ID.
  notepad .env
  pause
  exit /b 1
)
if not exist node_modules\discord.js (
  echo Instalando dependencias pela primeira vez...
  call npm install
  if errorlevel 1 (
    echo [ERRO] Falha ao instalar dependencias.
    pause
    exit /b 1
  )
)
echo Iniciando BOT FAC PLUS...
call npm start
pause
