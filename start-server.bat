@echo off
cd /d "%~dp0"

echo ============================================================
echo   西安理工大学大创申报交流平台
echo   正在启动后端服务...
echo ============================================================

set "BUNDLED=C:\Users\ASUS\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
if exist "%BUNDLED%" (
  "%BUNDLED%" server.py
  goto :done
)

where py >nul 2>nul
if not errorlevel 1 (
  py -3 server.py
  goto :done
)

python server.py

:done
echo.
echo 服务已停止。按任意键关闭窗口。
pause >nul
