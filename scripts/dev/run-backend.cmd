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
set WORKER_URL=http://localhost:8090
set DB_USERNAME=shadowtools
set RESULT_DIR=%ROOT%\data\results
cd /d "%ROOT%\shadowtools-backend"
mvn spring-boot:run -Dspring-boot.run.profiles=local
