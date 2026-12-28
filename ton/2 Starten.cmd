@echo off
chcp 65001 >nul
title KKH Ton
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ordner.ps1"
pause
