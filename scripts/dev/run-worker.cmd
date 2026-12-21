@echo off
setlocal enabledelayedexpansion
set ROOT=%~dp0..\..
if exist "%ROOT%\.env" (
  for /f "usebackq tokens=1,* delims==" %%A in ("%ROOT%\.env") do (
    set "line=%%A"
    if not "!line!"=="" if not "!line:~0,1!"=="#" (
      set "%%A=%%B"
    )
  )
)
cd /d "%ROOT%\shadowtools-worker"
"%ROOT%\shadowtools-worker\.venv\Scripts\python.exe" -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8090
