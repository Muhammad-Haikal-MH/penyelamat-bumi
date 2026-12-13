@echo off
cd /d "%~dp0.."
title SuaraBumi - Pelatihan Peluang Letusan
ai\.venv\Scripts\python.exe -u ai\train_eruption.py --artifacts-dir ai\artifacts-kandidat %*
echo.
pause
