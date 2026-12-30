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
set DB_HOST=localhost
set REDIS_HOST=localhost
set DB_USERNAME=shadowtools
cd /d "%ROOT%\learning-mode\backend"
mvn spring-boot:run -Dspring-boot.run.profiles=local
