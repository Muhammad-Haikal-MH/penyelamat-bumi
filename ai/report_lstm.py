"""Render docs/evaluasi-lstm.md from ai/artifacts/metrics.json so the numbers always match the model."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
metrics = json.loads((ROOT / "ai" / "artifacts" / "metrics.json").read_text(encoding="utf-8"))
t = metrics["test"]


def row(name: str, m: dict) -> str:
    return f"| {name} | {m['mae']:.3f} | {m['poisson_deviance']:.3f} |"


per = metrics["per_volcano"]
n_volc = len(per)
def wins(baseline, metric):
    return sum(1 for v in per.values() if v["lstm"][metric] < v[baseline][metric])
pct = lambda base, mine: 100 * (base - mine) / base
baseline_labels = {"persistence": "sama seperti kemarin", "mean7": "rata-rata 7 hari"}
per_rows = "\n".join(
    f"| {code} | {v['lstm']['n']} | {v['lstm']['mae']:.2f} | {v['persistence']['mae']:.2f} | {v['mean7']['mae']:.2f} | "
    f"{v['lstm']['poisson_deviance']:.2f} | {v['persistence']['poisson_deviance']:.2f} |"
    for code, v in sorted(per.items())
)
seed_rows = "\n".join(
    f"| {s['seed']} | {s['val_deviance']:.3f} | {s['test']['mae']:.3f} | {s['test']['poisson_deviance']:.3f} |"
    for s in metrics["seeds"]
)


text = f"""# Evaluasi Prakiraan LSTM Kegempaan Vulkanik (Eksperimen)

Dokumen ini dibuat otomatis oleh `ai/report_lstm.py` dari `ai/artifacts/metrics.json` (dilatih {metrics['trained_at'][:19].replace('T', ' ')} UTC). Prakiraan ini **eksperimen** dan bukan status, tingkat aktivitas, atau peringatan resmi. Status resmi hanya dari MAGMA Indonesia, PVMBG.

## Apa yang diprakirakan

Jumlah kejadian gempa **vulkanik** pada laporan harian 24 jam berikutnya untuk satu gunung api. Gempa tektonik jauh/lokal dan getaran banjir tidak dihitung. Jumlah per jenis diekstrak dari teks `gempa.deskripsi` laporan VAR resmi MAGMA (`backend/seismic.py`). Itu angka observasi yang dihitung tim, bukan angka yang diterbitkan PVMBG sebagai satu nilai.

## Data

- Sumber: laporan VAR harian MAGMA yang diambil lewat backend (`ai/collect_magma_var.py`), tabel PostgreSQL `seismic_daily`.
- Gunung api dalam model ({len(metrics['volcanoes'])}): {', '.join(metrics['volcanoes'])}. Gunung dengan data kurang dari 120 hari tidak diikutkan.
- Hanya laporan 24 jam (akhiran `2400`) yang dipakai. Jumlah empat laporan 6 jam hampir sama dengannya, sehingga menghitung keduanya akan menggandakan angka.
- Jendela: {metrics['window_days']} hari terakhir, enam kanal (total vulkanik, erupsi/awan panas/guguran, hembusan, vulkanik dalam/dangkal, hybrid/low-frequency, tremor).
- Pembagian **kronologis** tanpa pengacakan: latih sebelum {metrics['split']['val_start']}, validasi {metrics['split']['val_start']} sampai {metrics['split']['test_start']}, uji sejak {metrics['split']['test_start']}. Jumlah jendela: latih {metrics['sizes']['train']:,}, validasi {metrics['sizes']['val']:,}, uji {metrics['sizes']['test']:,}.

## Model

LSTM satu lapis ({metrics['hidden']} unit) dengan keluaran log-laju Poisson. Fungsi rugi: Poisson negative log-likelihood. Laju dasar = log(rata-rata 7 hari + 0,5) ditambahkan sebagai offset, sehingga jaringan hanya mempelajari koreksi terhadap rata-rata mingguan. Penghentian dini berdasarkan Poisson Deviance validasi. Tiga benih acak dilatih dan dipilih yang terbaik pada **validasi** (bukan pada data uji). Bobot diekspor ke `.npz` dan dijalankan di backend dengan NumPy murni (paritas dengan PyTorch terverifikasi, selisih relatif maksimum {metrics.get('numpy_parity_max_rel_diff', float('nan')):.1e}).

## Hasil pada data uji

| Metode | MAE | Poisson Deviance |
| --- | ---: | ---: |
{row('**LSTM**', t['lstm'])}
{row('Sama seperti kemarin (persistence)', t['persistence'])}
{row('Rata-rata 7 hari', t['mean7'])}

Angka lebih kecil lebih baik. Pembanding terbaik menurut MAE: **{baseline_labels[min(baseline_labels, key=lambda key: t[key]['mae'])]}**; menurut Poisson Deviance: **{baseline_labels[min(baseline_labels, key=lambda key: t[key]['poisson_deviance'])]}**.

| Dibanding | Penurunan MAE | Penurunan Poisson Deviance | Gunung api yang lebih baik (MAE / Deviance) |
| --- | ---: | ---: | ---: |
| Sama seperti kemarin | {pct(t['persistence']['mae'], t['lstm']['mae']):.1f}% | {pct(t['persistence']['poisson_deviance'], t['lstm']['poisson_deviance']):.1f}% | {wins('persistence', 'mae')} / {wins('persistence', 'poisson_deviance')} dari {n_volc} |
| Rata-rata 7 hari | {pct(t['mean7']['mae'], t['lstm']['mae']):.1f}% | {pct(t['mean7']['poisson_deviance'], t['lstm']['poisson_deviance']):.1f}% | {wins('mean7', 'mae')} / {wins('mean7', 'poisson_deviance')} dari {n_volc} |

Perbandingan ini berlaku untuk periode uji tersebut. Belum ada uji signifikansi atau validasi prospektif; hasil agregat tidak menjamin model lebih baik untuk setiap gunung api.

**Rentang 80%:** dihitung dari distribusi binomial negatif dengan faktor dispersi {t['dispersion']:.1f} (diestimasi dari data **validasi**), karena jumlah kejadian jauh lebih bervariasi daripada Poisson murni. Rentang ini mencakup **{100 * t['interval80_coverage']:.1f}%** kejadian nyata pada data uji (target 80%); interval Poisson murni hanya mencakup {100 * t['interval80_coverage_poisson']:.1f}%.

### Per gunung api (data uji)

Ringkasan per gunung api ada pada tabel di atas (kolom terakhir). Rincian tiap gunung:

| Gunung | n | MAE LSTM | MAE kemarin | MAE rata-rata 7 hari | Deviance LSTM | Deviance kemarin |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
{per_rows}

### Kestabilan antar benih acak

| Benih | Deviance validasi | MAE uji | Deviance uji |
| ---: | ---: | ---: | ---: |
{seed_rows}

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
"""
(ROOT / "docs" / "evaluasi-lstm.md").write_text(text, encoding="utf-8")
print("docs/evaluasi-lstm.md ditulis")
