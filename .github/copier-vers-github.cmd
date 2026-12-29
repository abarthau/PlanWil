@echo off
rem Copie _github\workflows vers .github\workflows, et _github\dependabot.yml vers .github
setlocal
set "SRC=%~dp0workflows"
set "DST=%~dp0..\.github\workflows"
if not exist "%DST%\" mkdir "%DST%"
copy /Y "%SRC%\*.yml" "%DST%\" >nul
if not errorlevel 1 copy /Y "%~dp0dependabot.yml" "%DST%\..\" >nul
if errorlevel 1 (
  echo ECHEC : la copie n'a pas abouti.
  pause
  exit /b 1
)
echo OK : fichiers en place dans .github\workflows
dir /b "%DST%"
dir /b "%DST%\..\dependabot.yml"
pause
