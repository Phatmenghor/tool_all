@echo off
set ROOT=%~dp0..\..
cd /d "%ROOT%\learning-mode\frontend"
if not exist node_modules (
  call npm ci
)
call npm run dev
