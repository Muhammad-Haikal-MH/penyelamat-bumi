---
name: SuaraBumi — Civic Seismic Bulletin
description: Kokpit geospasial 3D mitigasi bencana geologi Indonesia dengan presenter berita virtual dan aksesibilitas suara
colors:
  shell-basalt: "#141920"
  shell-elevated: "#1e2530"
  shell-border: "#2b3544"
  surface-mineral: "#f4f6f8"
  card-white: "#ffffff"
  navbar-pill: "#fafaf9"
  border-card: "#cbd5e1"
  text-primary: "#141920"
  text-secondary: "#334155"
  accent-action: "#c2410c"
  accent-a11y: "#1d4ed8"
  status-normal: "#15803d"
  status-waspada: "#ca8a04"
  status-siaga: "#c2410c"
  status-awas: "#dc2626"
typography:
  headline:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.35
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 800
    lineHeight: 1.35
  body:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  mono-tabular:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.2
rounded:
  sm: "6px"
  md: "12px"
  lg: "16px"
  pill: "9999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.accent-action}"
    textColor: "{colors.card-white}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  button-secondary:
    backgroundColor: "{colors.card-white}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  navbar-pill:
    backgroundColor: "{colors.navbar-pill}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.pill}"
    padding: "8px 20px"
  unified-panel:
    backgroundColor: "{colors.surface-mineral}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "14px"
  studio-card:
    backgroundColor: "{colors.shell-basalt}"
    textColor: "{colors.surface-mineral}"
    rounded: "{rounded.md}"
    padding: "12px"
---

# Design System: SuaraBumi — Civic Seismic Bulletin

## Overview

**Creative North Star: "The Civic Seismic Bulletin"**

SuaraBumi menempatkan peta 3D kota, bangunan (`OpenFreeMap Liberty`), dan medan geologi (`AWS Terrarium DEM`) sebagai ruang utama yang lapang (>85% layar bersih di awal), dibingkai oleh navbar pill mengambang di atas dan pita buletin siaran di bawah. Informasi terstruktur tampil dalam satu **Panel Samping Terpadu** (dan *Bottom Sheet* di mobile) sehingga bagian tengah peta tidak pernah tertutup panel bertumpuk.

**Key Characteristics:**
- Navbar pill mengambang minimalis dengan 4 fokus inti (*Erupsi*, *Gempa Bumi*, *Sebaran Abu*, *Rute Evakuasi*), pencarian alamat, dan deteksi GPS
- Ikon gunung api SVG animasi khusus per level MAGMA (Level I–IV) tanpa emoji
- Rute evakuasi bergaya navigasi peta jalan (panah arah, ETA mengambang, dan *turn-by-turn*)
- Aksesibilitas inklusif sticky di pojok kiri bawah lengkap dengan pembaca suara dan perintah suara `id-ID`

## Colors

Semua pasangan teks dan latar menjaga kontras minimal WCAG AA (`>= 4.5:1`), menggunakan `#c2410c` (burnt orange) dan `#15803d` (forest green) untuk tombol/lencana berteks putih.

### Primary
- **Volcanic Action Burnt Orange** (`#c2410c`): Tombol aksi primer, tombol GPS, dan status Level III Siaga (kontras 5.1:1 terhadap `#ffffff`).

### Secondary
- **Civic Accessibility Blue** (`#1d4ed8`): Tombol sticky Aksesibilitas & Suara di kiri bawah serta fokus keyboard.

### Neutral
- **Volcanic Basalt** (`#141920`): Pita buletin bawah dan studio Presenter Berita 3D.
- **Floating Pill Surface** (`#fafaf9`): Latar navbar pill mengambang atas.
- **Mineral Alabaster** (`#f4f6f8`): Latar Panel Samping Terpadu.
- **Pure Sheet White** (`#ffffff`): Header panel, kontrol peta 360°, dan daftar item dengan pembatas garis tipis (`#e2e8f0`).

### Semantic Hazard States (MAGMA Indonesia)
- **Level I Normal** (`#15803d`): Gunung normal dan rute aman Dijkstra.
- **Level II Waspada** (`#ca8a04`): Peningkatan aktivitas vulkanik dan kontur MMI III–IV.
- **Level III Siaga** (`#c2410c`): Aktivitas intensif, kontur V–VI MMI, dan sebaran abu.
- **Level IV Awas** (`#dc2626`): Darurat tertinggi, kontur VII MMI, dan jalur berisiko tinggi.

## Typography

**Display & Body Font:** Public Sans (`system-ui, sans-serif` fallback)
**Label/Mono Font:** JetBrains Mono (`ui-monospace, monospace` fallback)

Semua teks fungsional dan isi menggunakan ukuran minimal `12px` (`0.75rem`–`0.875rem`) dengan angka tabular (`tabular-nums`) untuk jarak, magnitudo, dan metrik LSTM.

## Layout

Tata letak *full-viewport* (`100vw × 100vh`) dengan peta 3D penuh sebagai kanvas dasar, navbar pill mengambang di atas, tombol Aksesibilitas & Suara sticky di kiri bawah, kontrol orbit 360°/2D-3D di kanan, serta satu Panel Samping Terpadu di sisi kanan (`416px` desktop) yang otomatis beradaptasi menjadi *Bottom Sheet* pada layar ponsel (`<768px`).

## Elevation & Depth

Menggunakan bayangan netral terarah (`0 10px 30px rgba(15, 23, 42, 0.2)`) untuk elemen mengambang di atas peta tanpa *colored glow*, dan pembatas daftar datar `1px` di dalam panel tanpa *nested cards* bertumpuk.

## Shapes

Navbar dan tombol aksi chip memakai kapsul penuh (`9999px`), panel utama memakai sudut membulat `16px`, dan kontrol/kartu dalam panel memakai `12px`.

## Components

### Floating Pill Navbar
- Kapsul mengambang `#fafaf9/95` dengan 4 tab utama, kolom alamat, tombol GPS, dan sakelar *Warga / Analis*.

### Unified Side Panel & Virtual Presenter 3D
- Urutan prioritas: Status + ringkasan baca cepat di paling atas -> Studio Presenter 3D + subtitle -> Detail kontekstual (Mitigasi, MAGMA + LSTM 24j, Gempa, Dampak, atau Rute GMap *Turn-by-Turn*).

### Sticky Bottom-Left Accessibility & Voice Pill
- Selalu terjangkau di kiri bawah dengan tombol **Bacakan Info** (`speechSynthesis id-ID`) dan **Perintah Suara** (`SpeechRecognition id-ID`).

## Do's and Don'ts

### Do:
- **Do** jaga minimal 85% area peta tetap terbuka saat tampilan awal sebelum pengguna memilih objek/tab.
- **Do** pertahankan rasio kontras minimal `4.5:1` dan ukuran teks minimal `12px` pada seluruh tombol dan kartu.

### Don't:
- **Don't** jalankan `map.triggerRepaint()` di 60fps tanpa jeda saat peta diam; gunakan throttling agar rotasi 360° tetap mulus.
- **Don't** gunakan emoji sebagai pengganti ikon vektor atau menempatkan *colored glow* di belakang tombol gelap.
