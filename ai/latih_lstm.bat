@echo off
cd /d "%~dp0.."
title SuaraBumi - Pelatihan LSTM
echo === Pelatihan LSTM SuaraBumi (data: seismic_daily, laporan VAR 24 jam MAGMA) ===
ai\.venv\Scripts\python.exe -u ai\train_lstm.py --artifacts-dir ai\artifacts-kandidat %*
echo.
echo Selesai. Metrik: ai\artifacts-kandidat\metrics.json
echo Bandingkan dengan ai\artifacts\metrics.json sebelum menyalin berkas ke ai\artifacts.
pause
