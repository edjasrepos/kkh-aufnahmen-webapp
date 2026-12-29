@echo off
chcp 65001 >nul
title KKH Vergleich
set ANZAHL=1
rem immer nur einer, das Ergebnis sieht Edja zuerst an
set "ORDNER=%~1"
if "%ORDNER%"=="" set "ORDNER=D:\takeout-20261227T205732Z-1-001\Takeout\YouTube und YouTube Music\Videos"
git -C "%~dp0.." pull -q
node "%~dp0..\laptop\block.js" "%ORDNER%" %ANZAHL% vergleich
pause
