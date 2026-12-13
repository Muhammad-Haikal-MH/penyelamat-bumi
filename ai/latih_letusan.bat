@echo off
rem Melatih model peluang letusan/awan panas dan menampilkan prosesnya di CMD.
rem Hasil ke ai\artifacts-kandidat; salin eruption_model.json ke ai\artifacts bila hasilnya baik.
cd /d "%~dp0.."
title SuaraBumi - Pelatihan Peluang Letusan
ai\.venv\Scripts\python.exe -u ai\train_eruption.py --artifacts-dir ai\artifacts-kandidat %*
echo.
pause
