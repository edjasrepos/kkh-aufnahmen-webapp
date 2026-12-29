@echo off
chcp 65001 >nul
title KKH Block
set ANZAHL=3
set /p ANZAHL=Wie viele Gottesdienste? (Enter = 3) 
set "ORDNER=%~1"
if "%ORDNER%"=="" set "ORDNER=D:\takeout-20261227T205732Z-1-001\Takeout\YouTube und YouTube Music\Videos"
git -C "%~dp0.." pull -q
node "%~dp0..\laptop\block.js" "%ORDNER%" %ANZAHL%
pause
