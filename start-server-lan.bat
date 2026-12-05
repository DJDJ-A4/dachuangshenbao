@echo off
cd /d "%~dp0"

echo ============================================================
echo   西安理工大学大创申报交流平台
echo   局域网多用户模式
echo   同一 Wi-Fi 下的手机 / 电脑可访问本机地址
echo ============================================================

set "HOST=0.0.0.0"
set "PORT=8000"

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
