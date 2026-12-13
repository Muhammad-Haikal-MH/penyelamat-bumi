# Evaluasi Prakiraan LSTM Kegempaan Vulkanik (Eksperimen)

Dokumen ini dibuat otomatis oleh `ai/report_lstm.py` dari `ai/artifacts/metrics.json` (dilatih 2026-12-13 13:13:08 UTC). Prakiraan ini **eksperimen** dan bukan status, tingkat aktivitas, atau peringatan resmi. Status resmi hanya dari MAGMA Indonesia, PVMBG.

## Apa yang diprakirakan

Jumlah kejadian gempa **vulkanik** pada laporan harian 24 jam berikutnya untuk satu gunung api. Gempa tektonik jauh/lokal dan getaran banjir tidak dihitung. Jumlah per jenis diekstrak dari teks `gempa.deskripsi` laporan VAR resmi MAGMA (`backend/seismic.py`). Itu angka observasi yang dihitung tim, bukan angka yang diterbitkan PVMBG sebagai satu nilai.

## Data

- Sumber: laporan VAR harian MAGMA yang diambil lewat backend (`ai/collect_magma_var.py`), tabel PostgreSQL `seismic_daily`.
- Gunung api dalam model (68): AGU, AMB, AWU, BAN, BAT, BOL, BRO, CER, COL, DEM, DIE, DUK, EBU, EGO, GAL, GED, GMK, GML, GUN, HOB, IBU, IJE, IYA, KAB, KAR, KER, KIE, KLD, KLM, KRA, LAM, LER, LEW, LIK, LOK, LWK, LWP, MAH, MAR, MER, PAP, PEU, RAN, RAU, RIE, RIN, ROK, RUA, SAL, SAN, SBG, SEU, SIN, SIR, SLA, SMR, SOP, SOR, SUN, TAL, TAM, TAN, TEL, TGK, TPR, WEL, WER, WUR. Gunung dengan data kurang dari 120 hari tidak diikutkan.
- Hanya laporan 24 jam (akhiran `2400`) yang dipakai. Jumlah empat laporan 6 jam hampir sama dengannya, sehingga menghitung keduanya akan menggandakan angka.
- Jendela: 14 hari terakhir, enam kanal (total vulkanik, erupsi/awan panas/guguran, hembusan, vulkanik dalam/dangkal, hybrid/low-frequency, tremor).
- Pembagian **kronologis** tanpa pengacakan: latih sebelum 2026-08-01, validasi 2026-08-01 sampai 2026-10-01, uji sejak 2026-10-01. Jumlah jendela: latih 41,131, validasi 3,805, uji 4,578.

## Model

LSTM satu lapis (32 unit) dengan keluaran log-laju Poisson. Fungsi rugi: Poisson negative log-likelihood. Laju dasar = log(rata-rata 7 hari + 0,5) ditambahkan sebagai offset, sehingga jaringan hanya mempelajari koreksi terhadap rata-rata mingguan. Penghentian dini berdasarkan Poisson Deviance validasi. Tiga benih acak dilatih dan dipilih yang terbaik pada **validasi** (bukan pada data uji). Bobot diekspor ke `.npz` dan dijalankan di backend dengan NumPy murni (paritas dengan PyTorch terverifikasi, selisih relatif maksimum 2.0e-07).

## Hasil pada data uji

| Metode | MAE | Poisson Deviance |
| --- | ---: | ---: |
| **LSTM** | 4.986 | 3.617 |
| Sama seperti kemarin (persistence) | 5.571 | 4.374 |
| Rata-rata 7 hari | 5.442 | 4.357 |

Angka lebih kecil lebih baik. Pembanding terbaik menurut MAE: **rata-rata 7 hari**; menurut Poisson Deviance: **rata-rata 7 hari**.

| Dibanding | Penurunan MAE | Penurunan Poisson Deviance | Gunung api yang lebih baik (MAE / Deviance) |
| --- | ---: | ---: | ---: |
| Sama seperti kemarin | 10.5% | 17.3% | 60 / 60 dari 67 |
| Rata-rata 7 hari | 8.4% | 17.0% | 43 / 48 dari 67 |

Perbandingan ini berlaku untuk periode uji tersebut. Belum ada uji signifikansi atau validasi prospektif; hasil agregat tidak menjamin model lebih baik untuk setiap gunung api.

**Rentang 80%:** dihitung dari distribusi binomial negatif dengan faktor dispersi 8.8 (diestimasi dari data **validasi**), karena jumlah kejadian jauh lebih bervariasi daripada Poisson murni. Rentang ini mencakup **91.7%** kejadian nyata pada data uji (target 80%); interval Poisson murni hanya mencakup 79.1%.

### Per gunung api (data uji)

Ringkasan per gunung api ada pada tabel di atas (kolom terakhir). Rincian tiap gunung:

| Gunung | n | MAE LSTM | MAE kemarin | MAE rata-rata 7 hari | Deviance LSTM | Deviance kemarin |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| AGU | 72 | 0.44 | 0.65 | 0.53 | 0.87 | 1.18 |
| AMB | 73 | 0.68 | 0.71 | 0.69 | 1.19 | 1.17 |
| AWU | 73 | 15.78 | 19.68 | 21.72 | 25.18 | 22.63 |
| BAN | 67 | 4.25 | 4.66 | 5.49 | 7.84 | 6.98 |
| BAT | 73 | 0.31 | 0.58 | 0.53 | 0.74 | 1.10 |
| BOL | 73 | 0.61 | 0.70 | 0.63 | 1.12 | 1.22 |
| BRO | 60 | 4.17 | 4.95 | 4.61 | 3.25 | 4.58 |
| CER | 73 | 0.91 | 1.01 | 0.96 | 1.05 | 1.30 |
| COL | 45 | 0.85 | 1.03 | 0.95 | 1.49 | 1.75 |
| DEM | 72 | 0.37 | 0.25 | 0.28 | 0.21 | 0.28 |
| DIE | 60 | 0.92 | 1.10 | 0.90 | 1.42 | 1.84 |
| DUK | 73 | 7.16 | 5.06 | 11.83 | 7.04 | 7.22 |
| EBU | 73 | 2.71 | 2.86 | 2.98 | 4.46 | 4.65 |
| EGO | 57 | 1.20 | 1.37 | 1.16 | 1.46 | 2.14 |
| GAL | 73 | 0.18 | 0.51 | 0.50 | 0.38 | 1.01 |
| GED | 58 | 1.36 | 1.48 | 1.53 | 2.22 | 2.22 |
| GMK | 73 | 4.66 | 5.58 | 4.71 | 6.09 | 9.17 |
| GML | 73 | 0.62 | 0.71 | 0.57 | 1.16 | 1.25 |
| GUN | 60 | 0.86 | 0.92 | 0.83 | 1.58 | 1.57 |
| IBU | 60 | 39.51 | 48.97 | 37.74 | 6.43 | 9.24 |
| IJE | 73 | 5.68 | 5.95 | 5.10 | 4.78 | 6.88 |
| IYA | 73 | 1.25 | 1.34 | 1.18 | 1.54 | 1.85 |
| KAB | 73 | 0.61 | 0.80 | 0.70 | 1.30 | 1.47 |
| KAR | 73 | 58.64 | 64.34 | 63.85 | 25.04 | 28.82 |
| KER | 73 | 18.29 | 19.16 | 17.75 | 3.38 | 4.06 |
| KIE | 55 | 0.49 | 0.65 | 0.63 | 1.07 | 1.23 |
| KLD | 73 | 0.14 | 0.52 | 0.50 | 0.32 | 1.02 |
| KLM | 73 | 0.49 | 0.59 | 0.51 | 0.86 | 1.02 |
| KRA | 68 | 16.27 | 16.01 | 21.53 | 21.38 | 21.63 |
| LAM | 73 | 0.09 | 0.50 | 0.50 | 0.19 | 1.00 |
| LER | 73 | 0.09 | 0.50 | 0.50 | 0.19 | 1.00 |
| LEW | 73 | 48.23 | 52.10 | 53.61 | 21.36 | 27.63 |
| LIK | 73 | 0.99 | 1.28 | 1.00 | 1.30 | 1.91 |
| LOK | 72 | 4.86 | 5.90 | 5.09 | 2.40 | 3.32 |
| LWK | 73 | 8.89 | 9.12 | 7.18 | 3.73 | 4.48 |
| LWP | 73 | 0.11 | 0.51 | 0.50 | 0.23 | 1.01 |
| MAH | 73 | 0.28 | 0.56 | 0.51 | 0.65 | 1.05 |
| MAR | 73 | 8.65 | 9.15 | 8.56 | 9.98 | 14.17 |
| MER | 11 | 18.47 | 23.64 | 16.56 | 3.22 | 5.25 |
| PAP | 73 | 3.39 | 4.05 | 3.70 | 3.59 | 5.04 |
| PEU | 73 | 0.13 | 0.51 | 0.50 | 0.28 | 1.01 |
| RAN | 58 | 2.85 | 3.27 | 3.16 | 2.65 | 3.79 |
| RAU | 73 | 2.11 | 1.97 | 1.90 | 2.50 | 3.09 |
| RIE | 73 | 0.65 | 0.91 | 0.72 | 1.49 | 1.73 |
| RIN | 73 | 2.63 | 2.89 | 2.56 | 2.33 | 3.08 |
| ROK | 73 | 2.12 | 2.67 | 2.20 | 1.38 | 2.42 |
| RUA | 60 | 1.03 | 1.26 | 0.95 | 1.66 | 2.22 |
| SAL | 73 | 0.97 | 0.96 | 0.90 | 1.46 | 1.62 |
| SAN | 73 | 3.32 | 4.45 | 3.29 | 2.69 | 4.54 |
| SBG | 73 | 0.14 | 0.52 | 0.50 | 0.32 | 1.02 |
| SEU | 73 | 0.38 | 0.70 | 0.59 | 1.04 | 1.34 |
| SIN | 45 | 6.22 | 6.42 | 7.88 | 9.18 | 8.97 |
| SIR | 73 | 0.80 | 0.98 | 0.92 | 1.32 | 1.89 |
| SLA | 73 | 0.82 | 0.19 | 0.17 | 0.47 | 0.13 |
| SMR | 73 | 13.69 | 15.01 | 13.71 | 2.77 | 3.78 |
| SOP | 73 | 1.25 | 1.51 | 1.20 | 1.53 | 2.11 |
| SOR | 73 | 4.30 | 4.98 | 4.46 | 7.75 | 10.15 |
| SUN | 73 | 1.00 | 1.23 | 0.92 | 1.58 | 2.15 |
| TAL | 73 | 1.20 | 1.25 | 1.03 | 1.59 | 1.97 |
| TAM | 73 | 4.98 | 5.66 | 5.41 | 2.36 | 3.18 |
| TAN | 60 | 0.35 | 0.59 | 0.52 | 0.72 | 1.10 |
| TEL | 73 | 2.05 | 2.25 | 1.98 | 3.07 | 3.25 |
| TGK | 60 | 0.72 | 0.74 | 0.76 | 1.42 | 1.25 |
| TPR | 73 | 3.07 | 2.54 | 3.06 | 3.09 | 3.12 |
| WEL | 60 | 1.21 | 1.36 | 1.16 | 1.81 | 2.28 |
| WER | 60 | 1.24 | 1.47 | 1.33 | 2.87 | 3.35 |
| WUR | 73 | 0.09 | 0.50 | 0.50 | 0.19 | 1.00 |

### Kestabilan antar benih acak

| Benih | Deviance validasi | MAE uji | Deviance uji |
| ---: | ---: | ---: | ---: |
| 0 | 4.660 | 4.986 | 3.617 |
| 1 | 4.724 | 5.126 | 3.679 |
| 2 | 4.673 | 5.039 | 3.641 |

## Keterbatasan

1. **Data hanya sekitar dua tahun (2025–2026)** dan satu periode uji pendek. Keunggulan atas pembanding bisa berubah pada periode lain, terutama saat gunung api memasuki krisis.
2. **Tidak ada data eksternal** (geodesi, gas, SO2, kegempaan tektonik regional) pada model. Hanya riwayat hitungan gempa.
3. **Jumlah kejadian bergantung pada cara pengamat mencatat** dan pada jaringan seismometer tiap pos. Pos dan prosedur yang berbeda membuat perbandingan antargunung tidak setara. Model memakai nilai rata-rata gunung sebagai fitur statis untuk menyerap sebagian perbedaan ini.
4. **Prakiraan jumlah bukan prakiraan erupsi.** Model tidak memprediksi apakah erupsi akan terjadi atau perubahan level status.
5. Ekstraksi angka dari teks bisa salah bila format laporan berubah. Parser diuji pada 69 laporan terakhir tanpa kegagalan, tetapi tidak ada jaminan untuk format baru.
6. Setelah kredensial MAGMA kedaluwarsa (14 Desember 2026, 07.00 WIB), backend tidak dapat mengambil data harian baru. Prakiraan hanya tersedia selama data tersimpan tidak lebih lama dari tiga hari.

## Menjalankan ulang

```bash
backend/.venv/Scripts/python ai/collect_magma_var.py --start 2025-01-01 --resume
ai/.venv/Scripts/python ai/train_lstm.py
ai/.venv/Scripts/python ai/report_lstm.py
```
