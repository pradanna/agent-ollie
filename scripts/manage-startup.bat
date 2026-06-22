@echo off
chcp 65001 >nul
title Agent Ollie - Startup Manager
color 0B

:MENU
cls
echo ===================================================================
echo               AGENT OLLIE — WINDOWS STARTUP MANAGER
echo ===================================================================
echo.
echo   Pilih aksi yang ingin dilakukan:
echo.
echo   [1] Daftarkan Agent Ollie ke Windows Startup (Auto-Start)
echo   [2] Hapus Agent Ollie dari Windows Startup
echo   [3] Test Jalankan File Executable (agent-ollie.exe)
echo   [4] Keluar
echo.
echo ===================================================================
set /p choice="Pilihan Anda (1-4): "

if "%choice%"=="1" goto REGISTER
if "%choice%"=="2" goto UNREGISTER
if "%choice%"=="3" goto TEST_EXE
if "%choice%"=="4" goto EXIT

goto MENU

:REGISTER
cls
echo ===================================================================
echo             MENDAFTARKAN AGENT OLLIE KE STARTUP
echo ===================================================================
set "TARGET_EXE=c:\PROJECT\WEBSITE\agent-ollie\agent-ollie.exe"
set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT_PATH=%STARTUP_FOLDER%\Agent Ollie AutoStart.lnk"

if not exist "%TARGET_EXE%" (
    echo.
    echo [ERROR] File executable "%TARGET_EXE%" belum ditemukan.
    echo Harap setujui dan jalankan perintah kompilasi .exe di terminal terlebih dahulu.
    echo.
    pause
    goto MENU
)

echo.
echo [INFO] Membuat shortcut startup di folder Windows...
powershell -NoProfile -Command "$WshShell = New-Object -comObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut('%SHORTCUT_PATH%'); $Shortcut.TargetPath = '%TARGET_EXE%'; $Shortcut.WorkingDirectory = 'c:\PROJECT\WEBSITE\agent-ollie'; $Shortcut.Description = 'Agent Ollie AutoStart Launcher'; $Shortcut.Save()"

if exist "%SHORTCUT_PATH%" (
    echo.
    echo [SUKSES] Agent Ollie berhasil didaftarkan ke Windows Startup!
    echo File shortcut: "%SHORTCUT_PATH%"
    echo Bot akan otomatis terbuka di Command Prompt setiap kali PC dinyalakan.
) else (
    echo.
    echo [GAGAL] Terjadi kesalahan saat membuat shortcut.
)
echo.
pause
goto MENU

:UNREGISTER
cls
echo ===================================================================
echo             MENGHAPUS AGENT OLLIE DARI STARTUP
echo ===================================================================
set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT_PATH=%STARTUP_FOLDER%\Agent Ollie AutoStart.lnk"

if exist "%SHORTCUT_PATH%" (
    del "%SHORTCUT_PATH%"
    echo.
    echo [SUKSES] Shortcut startup berhasil dihapus dari Windows Startup.
    echo Agent Ollie tidak akan lagi otomatis berjalan saat booting.
) else (
    echo.
    echo [INFO] Shortcut startup tidak ditemukan. Agent Ollie memang belum terdaftar.
)
echo.
pause
goto MENU

:TEST_EXE
cls
echo ===================================================================
echo                  TEST LAUNCHER AGENT OLLIE
echo ===================================================================
set "TARGET_EXE=c:\PROJECT\WEBSITE\agent-ollie\agent-ollie.exe"

if exist "%TARGET_EXE%" (
    echo.
    echo [INFO] Menjalankan "%TARGET_EXE%"...
    start "" "%TARGET_EXE%"
) else (
    echo.
    echo [ERROR] File executable belum ada. Kompilasi .exe terlebih dahulu.
)
echo.
pause
goto MENU

:EXIT
exit
