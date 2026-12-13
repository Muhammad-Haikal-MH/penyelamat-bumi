# Sumber Data dan Referensi SuaraBumi

Dokumen ini disusun untuk Anda pelajari: daftar sumber data, kode, model, dan literatur yang relevan dengan fitur SuaraBumi, lengkap dengan tautan, lisensi, dan status unduhan. Riset dilakukan pada **13 Desember 2026**.

## Cara membaca status

| Label | Arti |
| --- | --- |
| **TERUNDUH** | Berkas sudah ada di `data/datasets/<folder>/` (hash di [data/datasets/MANIFEST.md](../data/datasets/MANIFEST.md)). |
| **TERVERIFIKASI** | Halaman/API benar-benar saya buka dan isinya cocok (HTTP 200, judul atau metadata terbaca). |
| **SEBAGIAN** | Hanya metadata/judul yang terverifikasi (mis. DOI ada di Crossref, tetapi halaman penerbit menolak akses otomatis, atau halaman memakai JavaScript). Isi/abstrak **belum saya baca**. |
| **TIDAK TERVERIFIKASI** | Situs menolak akses (HTTP 403) atau butuh login. URL ditulis agar Anda buka manual; jangan dianggap sudah dicek. |
| **AKUN** | Unduh membutuhkan akun/API key; saya tidak mengunduhnya. |
| **BERBAYAR** | Akses institusi/langganan. |

Cara verifikasi: Crossref API (DOI dan judul makalah), API publik GitHub, Kaggle, Zenodo, Hugging Face, Docker Hub (metadata dan lisensi), serta permintaan langsung ke halaman lembaga. Tidak ada URL, makalah, atau dataset yang saya karang. Hal yang tidak bisa saya cek ditandai jelas di bawah.

---

## 1. Ringkasan per kebutuhan

### 1. Peramalan kegempaan vulkanik 24 jam (LSTM; MAE dan Poisson Deviance)

- **Data yang dipakai model:** laporan VAR per gunung dari API resmi MAGMA, melalui backend dengan cache dan kuota. `ai/collect_magma_var.py` menyimpan hitungan yang diekstrak dari teks laporan ke PostgreSQL (`seismic_daily`). Model aktif (dilatih 13 Desember 2026) memakai 51.778 laporan 24 jam dari 69 gunung api (2024–2026; 2024 baru lengkap untuk 12 gunung, terutama yang punya catatan erupsi), dengan 68 gunung api cukup panjang untuk dilatih. Periode validasi (sejak 1 Agustus 2026) dan uji (sejak 1 Oktober 2026) disisihkan dari pelatihan. Hari tanpa laporan tidak diisi nol. Lihat [hasil evaluasi LSTM](evaluasi-lstm.md).
- **Panjang riwayat latih berbeda dari panjang masukan prakiraan:** pada perbandingan dengan snapshot yang sama, 1.294 jendela validasi dan 1.779 jendela uji mempunyai riwayat 30 hari lengkap. Model 14 hari menghasilkan MAE 10,960 dan Poisson Deviance 6,845, dibandingkan 11,063 dan 6,991 untuk model 30 hari. Perbandingan ini terpisah dari metrik model aktif yang dinilai pada semua jendela uji 14 hari.
- **Perluasan arsip:** dahulukan gunung yang belum tercakup untuk 2025–2026, lalu tambahkan periode lebih lama per tahun. `--start`, `--end`, `--codes`, `--sleep` (minimal 3 detik), dan `--max-requests` mengatur tiap proses. Batas backend tetap berlaku. Mode `--resume` hanya memeriksa tanggal minimum dan maksimum per gunung, bukan kelengkapan semua hari; untuk menambal celah, jalankan rentang yang kurang tanpa `--resume`. Jangan melatih ulang sampai snapshot perluasan siap untuk evaluasi kronologis.
- **[Situs MAGMA](https://magma.esdm.go.id/):** rujukan manual untuk mencocokkan kode gunung, tanggal, dan periodisasi laporan. Utamakan endpoint resmi; jangan menghitung laporan yang sama dari situs dan API sebagai dua observasi.
- **BMKG/USGS:** katalog gempa regional cocok untuk konteks peta dan kandidat fitur tambahan, bukan pengganti hitungan gempa vulkanik pos pengamatan. Feed BMKG dipakai di aplikasi, tetapi tidak dilatih bersama model saat ini.
- **NASA:** jika data historis berlisensi sesuai tersedia, uji anomali termal atau SO₂ yang cocok dengan lokasi gunung dan sudah tersedia saat prakiraan dibuat. Pisahkan kondisi tanpa pengamatan (misalnya tertutup awan) dari nilai nol. DEM adalah konteks spasial, bukan deret jumlah gempa harian.
- **Scopus, GitHub, Kaggle, Roboflow, Zenodo:** gunakan literatur Scopus (bagian K) untuk metodologi dan cari dataset pendamping dari publikasinya; cek lisensi dan asal data untuk repositori GitHub/Kaggle; gunakan citra Roboflow untuk eksperimen visual terpisah. Dua katalog Zenodo yang sudah diunduh dapat menguji parser/evaluasi secara terpisah, tetapi bukan data latih gunung Indonesia.
- **Cara menguji penggabungan:** cocokkan kode gunung, tanggal observasi, satuan, dan waktu data tersedia; deduplikasi salinan VAR; pertahankan target dari MAGMA; bandingkan model MAGMA saja dengan tambahan satu sumber pada pembagian waktu dan periode uji yang sama. Tambahkan sumber hanya jika nilai tambahnya terukur.

### 2. ShakeMap / kontur intensitas dan validasi pemetaan

- Terunduh: `grid.xml`, `cont_mmi.json`, `info.json` ShakeMap gempa **Cianjur 2022** (event `us7000ir9t`, M 5.6, produk ShakeMap USGS diperbarui 2023-01-23).
- Katalog USGS Indonesia 2000-2026 (M≥4) tersedia untuk pencocokan event dan validasi.
- Gagasan validasi: bandingkan kontur MMI USGS dengan laporan dampak BMKG "gempa dirasakan" (endpoint BMKG sudah ada di backend).

### 3. Angin atmosfer dan trajektori abu vulkanik

- **Open-Meteo Historical Forecast API:** punya angin pada level tekanan (termasuk 850 hPa); data mulai sekitar 2022. Backend sudah memakainya.
- **Open-Meteo Archive API** (ERA5, sejak 1940): halaman dokumentasi hanya menampilkan angin permukaan (10 m dan 100 m); ini temuan dari dokumen yang saya baca, periksa lagi sebelum bergantung pada level tekanan di arsip.
- **Rujukan metode:** makalah ensemble dispersi abu Kelud 2014 (HYSPLIT), SO2/tephra Anak Krakatau 2018, repo MIT VOLCASH (alpha).
- **Belum tersedia:** model dispersi sendiri; saat ini hanya profil angin.

### 4. Jaringan jalan OpenStreetMap untuk routing Dijkstra

- Terunduh: jalan area **Kalianda/Lampung Selatan** (bbox -5.95..-5.70, 105.45..105.70; 1.411 way) dan area **Cianjur** (bbox -6.95..-6.70, 107.00..107.25; 19.126 way).
- Alat: OSMnx (MIT) untuk graf, pgRouting (GPL-2.0) bila memakai PostGIS.
- Catatan: loader `backend/routing/` membatasi berkas maks 100 MB dan bbox maks 0,25°. Dua berkas ini memenuhi batas itu.

### 5. TTS dan virtual presenter berbahasa Indonesia (alternatif open source)

- Voice Studio milik tim tetap jalur utama. Kandidat cadangan/lokal: Piper (repo lama MIT, diarsipkan; paket `piper-tts` terbaru GPL-3.0), model Piper Indonesia di Hugging Face (tag lisensi MIT, **tetapi kartu modelnya menyebut data latih CC BY-NC-SA 4.0, non-komersial** — koreksi 13 Des 2026; model ini sudah dipasang, lihat [panduan-voicestudio.md](panduan-voicestudio.md)), MMS-TTS-ind Meta (**CC BY-NC 4.0, non-komersial**), Coqui TTS (MPL-2.0 untuk kode).
- Kualitas suara dan kecocokan dengan lip-sync avatar **belum saya uji**.

### 6. Literatur untuk dipelajari

- Lihat bagian K: DOI terverifikasi di Crossref, string pencarian Scopus siap pakai.

---

## 2. Dataset yang sudah terunduh

Semua berkas di `data/datasets/` (diabaikan Git; hanya `MANIFEST.md` yang dilacak). Isi dianggap tidak tepercaya: baca hanya sebagai data, jangan jalankan apa pun dari dalamnya.

| Folder | Isi | Ukuran | Sumber | Lisensi / syarat | Status |
| --- | --- | --- | --- | --- | --- |
| `usgs-comcat-indonesia/` | 27 CSV (per tahun 2000-2026), 54.775 gempa M≥4, lintang -11..6,5, bujur 94..142 | sekitar 10 MB | [USGS ComCat / FDSN Event API](https://earthquake.usgs.gov/fdsnws/event/1/) ([halaman ComCat](https://earthquake.usgs.gov/data/comcat/)) | Data USGS; baca kebijakan USGS untuk atribusi | TERUNDUH, TERVERIFIKASI |
| `usgs-shakemap-cianjur-2022/` | `grid.xml` (11,1 MB), `cont_mmi.json` (12 kontur), `info.json`, detail event GeoJSON | sekitar 11,4 MB | [USGS ShakeMap](https://earthquake.usgs.gov/data/shakemap/), event `us7000ir9t` | Data USGS | TERUNDUH, TERVERIFIKASI |
| `osm-lampung-selatan/` | Jalan (`highway=*`) bbox Kalianda-Lampung Selatan, 1.411 way | 2,8 MB | [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) | [ODbL 1.0](https://www.openstreetmap.org/copyright), (c) kontributor OpenStreetMap | TERUNDUH, TERVERIFIKASI |
| `osm-cianjur/` | Jalan bbox Cianjur, 19.126 way | 43 MB | Overpass API | ODbL 1.0 | TERUNDUH, TERVERIFIKASI |
| `zenodo-deception-island-vt-catalog/` | Katalog gempa vulkano-tektonik Deception Island (seri 1999 dan 2015; `.ods`, `.csv`) | sekitar 130 KB | [doi:10.5281/zenodo.4634905](https://doi.org/10.5281/zenodo.4634905) | CC BY 4.0 | TERUNDUH, TERVERIFIKASI (API Zenodo) |
| `zenodo-ruapehu-drumbeat-lf-catalogue/` | Katalog drumbeat, low-frequency, tremor Ruapehu 2022 (CSV) | sekitar 13 MB | [doi:10.5281/zenodo.13910455](https://doi.org/10.5281/zenodo.13910455) | CC BY 4.0 | TERUNDUH, TERVERIFIKASI (API Zenodo) |

Pemeriksaan integritas (parsing saja): CSV USGS terbaca semua, XML OSM valid (Lampung Selatan 14.087 node; Cianjur 216.596 node), JSON kontur valid (12 fitur). Rincian dan SHA-256 ada di [MANIFEST.md](../data/datasets/MANIFEST.md).

---

## 3. Dataset dan kode per kategori

### A. Kaggle (semua **AKUN**: unduh butuh akun Kaggle dan token API)

Daftar ini dari API publik Kaggle pada 13 Desember 2026 (judul, ukuran, lisensi sesuai metadata Kaggle). Saya membuka beberapa halamannya (HTTP 200); isi file belum saya periksa.

| Dataset | Ukuran | Lisensi (menurut Kaggle) | Kegunaan |
| --- | --- | --- | --- |
| [kekavigi/earthquakes-in-indonesia](https://www.kaggle.com/datasets/kekavigi/earthquakes-in-indonesia) | 116,9 MB | Open Database License (ODbL) | Katalog gempa Indonesia, kandidat validasi/analisis |
| [danielaijdkx/indonesia-earthquakes-usgs-daily](https://www.kaggle.com/datasets/danielaijdkx/indonesia-earthquakes-usgs-daily) | 4,9 MB | CC BY 4.0 | Gempa Indonesia sejak 1900 (USGS, harian) |
| [saifulwardi/earthquakes-in-indonesia-catalog-v2-by-agapitus](https://www.kaggle.com/datasets/saifulwardi/earthquakes-in-indonesia-catalog-v2-by-agapitus) | 4,3 MB | Tidak disebut ("Unknown") | Katalog v2; lisensi tidak jelas, hati-hati |
| [greegtitan/indonesia-earthquake-data](https://www.kaggle.com/datasets/greegtitan/indonesia-earthquake-data) | 1,3 MB | Data files (c) Original Authors | Kejadian gempa; lisensi terbatas |
| [dianapratiwi/indonesia-volcano-dataset](https://www.kaggle.com/datasets/dianapratiwi/indonesia-volcano-dataset) | 5,8 KB | CC0 | Daftar gunung api Indonesia |
| [luthfimuthathohirin/smithsonian-holocene-volcanoes-eruptions](https://www.kaggle.com/datasets/luthfimuthathohirin/smithsonian-holocene-volcanoes-eruptions) | 1,1 MB | CC0 | Gunung api dan erupsi Holosen (turunan Smithsonian GVP) |
| [kkhandekar/global-volcanism-program](https://www.kaggle.com/datasets/kkhandekar/global-volcanism-program) | 18,5 KB | CC0 | Ringkasan GVP |
| [jessemostipak/volcano-eruptions](https://www.kaggle.com/datasets/jessemostipak/volcano-eruptions) | 682 KB | Tidak disebut | Erupsi global (set TidyTuesday) |
| [liveatlasearth/most-active-volcanoes-since-1900](https://www.kaggle.com/datasets/liveatlasearth/most-active-volcanoes-since-1900) | 21,7 KB | CC BY 4.0 | Gunung api paling aktif |
| [liveatlasearth/significant-earthquakes-since-1900](https://www.kaggle.com/datasets/liveatlasearth/significant-earthquakes-since-1900) | 165 KB | CC BY 4.0 | Gempa signifikan |
| [liveatlasearth/tsunamis-since-1900](https://www.kaggle.com/datasets/liveatlasearth/tsunamis-since-1900) | 59,8 KB | CC BY 4.0 | Tsunami |
| [rajugc/global-earthquakes-1900-2026](https://www.kaggle.com/datasets/rajugc/global-earthquakes-1900-2026) | 38 MB | ODC-By | Katalog global M4.5+ |

Cara unduh manual: buat token di akun Kaggle, simpan sebagai `kaggle.json`, lalu `pip install kaggle` dan
`kaggle datasets download -d kekavigi/earthquakes-in-indonesia -p data/datasets/kaggle-earthquakes-in-indonesia --unzip`.
Catatan: data gempa di Kaggle umumnya turunan USGS/BMKG, jadi nilai tambahnya kecil dibanding katalog USGS yang sudah terunduh. **Tidak ada dataset kegempaan vulkanik harian Indonesia yang saya temukan di Kaggle.** Kompetisi Kaggle terkait erupsi tidak bisa saya verifikasi (API butuh login).

### B. GitHub (kode terbuka)

Metadata dari API GitHub pada 13 Desember 2026. **Selalu baca berkas LICENSE sebelum memakai kode.**

| Repo | Lisensi | Keterangan | Status |
| --- | --- | --- | --- |
| [martanto/eruption-forecast](https://github.com/martanto/eruption-forecast) | **NOASSERTION ("Other")**: lisensi belum jelas | Peramalan erupsi dari data seismik dengan ML; 2 bintang; aktif Okt 2026 | TERVERIFIKASI; baca LICENSE |
| [davidargel1998-cpu/VOLCASH](https://github.com/davidargel1998-cpu/VOLCASH) | MIT | Modul Python dispersi abu vulkanik (alpha, 0 bintang) | TERVERIFIKASI; matang rendah |
| [Kur0N3k0/Puff-UAF](https://github.com/Kur0N3k0/Puff-UAF) | GPL-2.0 | Salinan suite Puff (dispersi abu UAF), terakhir diperbarui 2010 | TERVERIFIKASI; hanya referensi |
| [gboeing/osmnx](https://github.com/gboeing/osmnx) | MIT | Unduh dan olah jaringan jalan OSM menjadi graf NetworkX | TERVERIFIKASI |
| [pgRouting/pgrouting](https://github.com/pgRouting/pgrouting) | GPL-2.0 | Routing (termasuk Dijkstra) di dalam PostgreSQL/PostGIS | TERVERIFIKASI |
| [postgis/postgis](https://github.com/postgis/postgis) | GPL-2.0 | Ekstensi spasial PostgreSQL; image Docker `postgis/postgis` punya tag `17-3.5`, `17-3.6`, `17-3.7` (diverifikasi via Docker Hub API) | TERVERIFIKASI |
| [clarkf19/Disaster-Evacuation](https://github.com/clarkf19/Disaster-Evacuation) | **Tanpa lisensi** | Routing evakuasi sadar-bahaya; jangan disalin | Hanya inspirasi |

Pencarian GitHub "earthquake LSTM forecasting" tidak sempat saya selesaikan (batas laju API). Cari manual dengan kata kunci: `volcano seismic LSTM`, `earthquake count forecasting Poisson`, `volcanic tremor deep learning`.

### C. Zenodo (data penelitian terbuka)

| Dataset | Ukuran | Lisensi | Status |
| --- | --- | --- | --- |
| [Katalog VT Deception Island](https://doi.org/10.5281/zenodo.4634905) | 102 KB | CC BY 4.0 | TERUNDUH |
| [Katalog drumbeat dan LF Ruapehu 2022](https://doi.org/10.5281/zenodo.13910455) | 13,6 MB | CC BY 4.0 | TERUNDUH |
| [Seismic dataset from Ontake volcano](https://doi.org/10.5281/zenodo.14598535) | 426 MB | CC BY 4.0 | Terlalu besar; unduh manual dari tautan DOI |
| [VSR Databases (standarisasi waveform seismik vulkanik)](https://doi.org/10.5281/zenodo.1307437) | 85 MB | CC BY 4.0 | Tidak diunduh (waveform; butuh alat seismologi) |
| [Digital Elevation Models of Anak Krakatau 1919-2023](https://doi.org/10.5281/zenodo.17284993) | 4,1 GB | CC BY 4.0 | Terlalu besar; berguna untuk model dampak Krakatau |
| [Seismic dataset "Long-period Seismic Waves from Seawater Disturbances During the..."](https://doi.org/10.5281/zenodo.17373841) | 74 MB | CC BY 4.0 | Tidak diunduh; judul terpotong di API |

Semua entri TERVERIFIKASI lewat API Zenodo (metadata). Isi ketiga berkas yang tidak diunduh belum saya periksa.

### D. Roboflow Universe

**TIDAK TERVERIFIKASI.** Situs menolak akses otomatis (HTTP 403) dan unduh butuh akun/API key. Saya tidak mencantumkan nama dataset karena tidak bisa memastikan keberadaannya. Cari manual di [universe.roboflow.com](https://universe.roboflow.com/) dengan kata kunci: `volcano`, `ash plume`, `smoke`, `eruption`, `landslide`. Periksa lisensi tiap dataset (sering CC BY 4.0, tetapi harus dicek satu per satu) dan jangan masukkan ke repo publik tanpa izin.

### E. NASA

| Sumber | Dipakai untuk | Status |
| --- | --- | --- |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) | Titik panas aktif (MODIS/VIIRS), indikasi aktivitas termal/api | Halaman terbuka (HTTP 200); detail akses tidak terbaca (halaman dinamis). Biasanya butuh MAP_KEY untuk API: verifikasi di situs. AKUN |
| [GES DISC: OMI/Aura SO2 Level 3 (OMSO2e v003)](https://disc.gsfc.nasa.gov/datasets/OMSO2e_003/summary) | Emisi SO2 gunung api (validasi plume) | Halaman terbuka (HTTP 200, judul "GES DISC"); deskripsi dataset tidak terbaca otomatis. Unduh umumnya butuh Earthdata Login. AKUN |
| [NASADEM HGT v001](https://www.earthdata.nasa.gov/data/catalog/lpcloud-nasadem-hgt-001) | Elevasi (DEM) untuk kerawanan/lereng | Tautan alih dari LP DAAC terverifikasi; unduh umumnya butuh Earthdata Login. AKUN |
| [SRTM GL1 v003](https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003) | DEM 30 m | Sama seperti di atas. AKUN |
| [NASA Earthdata](https://www.earthdata.nasa.gov/) | Portal akun, pencarian, dan unduh | TERVERIFIKASI (HTTP 200) |

Label AKUN pada tabel ini mengikuti praktik umum Earthdata/FIRMS dan **bukan** hasil verifikasi per halaman; cek syarat akses saat Anda mengunduh.

### F. USGS dan seismologi global

| Sumber | Dipakai untuk | Status |
| --- | --- | --- |
| [USGS ComCat](https://earthquake.usgs.gov/data/comcat/) dan [FDSN Event API](https://earthquake.usgs.gov/fdsnws/event/1/) | Katalog gempa; sudah dipakai backend | TERVERIFIKASI, TERUNDUH |
| [USGS ShakeMap](https://earthquake.usgs.gov/data/shakemap/) | Peta intensitas | TERVERIFIKASI, TERUNDUH (Cianjur 2022) |
| [EarthScope](https://www.earthscope.org/) | Arsip seismik global (waveform, metadata stasiun) | Halaman terbuka (HTTP 200); ketersediaan stasiun Indonesia tidak saya periksa |

### G. Smithsonian GVP, BMKG, BNPB, PVMBG/MAGMA

| Sumber | Dipakai untuk | Status |
| --- | --- | --- |
| [Smithsonian Global Volcanism Program](https://volcano.si.edu/) | Basis data gunung api dan erupsi dunia | **TIDAK TERVERIFIKASI** (HTTP 403 ke alat riset). Salinan CC0 turunan ada di Kaggle (bagian A). |
| BMKG ([data.bmkg.go.id](https://data.bmkg.go.id/), dialihkan ke [bmkg.go.id/data](https://www.bmkg.go.id/data)) dan [repogempa.bmkg.go.id](https://repogempa.bmkg.go.id/) | Katalog dan feed gempa | **TIDAK TERVERIFIKASI** (HTTP 403 ke alat riset; pengalihan 301 teramati). Namun feed JSON `.../DataMKG/TEWS/autogempa.json`, `gempaterkini.json`, `gempadirasakan.json` sudah dipakai backend dan membalas 200 saat diuji. |
| [inaRISK BNPB](https://inarisk.bnpb.go.id/) | Peta risiko bencana Indonesia | TERVERIFIKASI (HTTP 200, judul "inaRISK"); syarat pemakaian data/API belum saya baca |
| PVMBG / MAGMA Indonesia | Sumber utama proyek | **Hanya melalui backend dan endpoint resmi Postman Collection.** Saya sengaja tidak membuka atau meng-crawl situs magma.esdm.go.id. |

### H. OpenStreetMap

| Sumber | Dipakai untuk | Status |
| --- | --- | --- |
| [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) | Ekstrak jalan per bbox (sudah terunduh) | TERVERIFIKASI |
| [Geofabrik Sumatra](https://download.geofabrik.de/asia/indonesia/sumatra.html) | Ekstrak seluruh Sumatra: `sumatra-latest.osm.pbf` 270 MB (ODbL 1.0), ada juga ekstrak bertanggal (terbaru 11 Des 2026) | TERVERIFIKASI; tidak diunduh (format `.pbf`, besar; loader routing butuh XML kecil). Untuk Banten (Jawa) buka halaman Jawa di situs yang sama. |
| [Hak cipta dan lisensi OSM](https://www.openstreetmap.org/copyright) | Syarat atribusi ODbL | TERVERIFIKASI |

### I. Cuaca dan atmosfer

| Sumber | Dipakai untuk | Status |
| --- | --- | --- |
| [Open-Meteo Historical Forecast API](https://open-meteo.com/en/docs/historical-forecast-api) | Angin per level tekanan (850 hPa dst.), mulai sekitar 2022; host `historical-forecast-api.open-meteo.com` | TERVERIFIKASI (halaman dibaca) |
| [Open-Meteo Historical Weather (Archive) API](https://open-meteo.com/en/docs/historical-weather-api) | ERA5 sejak 1940, ERA5-Land sejak 1950, host `archive-api.open-meteo.com`; di halaman hanya angin permukaan | TERVERIFIKASI (halaman dibaca) |
| [Open-Meteo: lisensi](https://open-meteo.com/en/license) | Syarat non-komersial, atribusi | Halaman terbuka (HTTP 200), tetapi isi syarat **belum saya baca**. Baca sebelum penggunaan akhir. |
| [Copernicus Climate Data Store](https://cds.climate.copernicus.eu/) | ERA5 resmi (alternatif); butuh akun | Terbuka (HTTP 200); AKUN |
| [NOAA ARL HYSPLIT](https://www.ready.noaa.gov/HYSPLIT.php) | Model trajektori/dispersi acuan | Halaman memakai verifikasi browser; **buka manual** |

### J. TTS Indonesia (open source)

Metadata dari API Hugging Face dan GitHub (13 Desember 2026). Saya **belum mendengarkan** kualitas suaranya.

| Model/Repo | Lisensi | Catatan |
| --- | --- | --- |
| [rhasspy/piper](https://github.com/rhasspy/piper) | MIT | TTS lokal neural cepat; repo **diarsipkan** (terakhir diperbarui 26 Agu 2025) |
| [okasi/piper-indonesian-news-tts-onnx-q8](https://huggingface.co/okasi/piper-indonesian-news-tts-onnx-q8) | MIT (tag HF) | Model Piper bahasa Indonesia bergaya berita; baca model card untuk data latih dan izin |
| [facebook/mms-tts-ind](https://huggingface.co/facebook/mms-tts-ind) | **CC BY-NC 4.0** | Non-komersial; cek apakah sesuai dengan penggunaan Anda |
| [coqui-ai/TTS](https://github.com/coqui-ai/TTS) | MPL-2.0 (kode) | Terakhir diperbarui Agu 2024; lisensi **model** tiap suara harus dicek terpisah |
| [alkhrzmy/qwen3-tts-0.6b-indonesian](https://huggingface.co/alkhrzmy/qwen3-tts-0.6b-indonesian) | Apache-2.0 (tag HF) | Model Indonesia komunitas; kualitas belum dinilai |

### K. Literatur dan string Scopus

Semua DOI di bawah **ada di Crossref** (judul, tahun, penerbit cocok). Halaman penerbit sebagian menolak akses otomatis, sehingga **abstrak belum saya baca** kecuali bila ditandai "dibuka". **Apakah tiap makalah terindeks Scopus belum diverifikasi**: cek lewat akses institusi.

**String pencarian Scopus (BERBAYAR; akses institusi), salin ke "Advanced search":**

1. `TITLE-ABS-KEY ( ( "volcano-tectonic" OR "volcanic seismicity" OR "volcano seismic" ) AND ( LSTM OR "long short-term memory" OR "recurrent neural network" ) AND ( forecast* OR predict* ) )`
2. `TITLE-ABS-KEY ( ( "Poisson deviance" OR "Poisson regression" OR "count time series" ) AND ( LSTM OR "neural network" ) AND forecast* )`
3. `TITLE-ABS-KEY ( "volcanic ash" AND ( dispersion OR trajectory ) AND ( HYSPLIT OR "wind" ) AND ( Indonesia OR Kelud OR Krakatau ) )`
4. `TITLE-ABS-KEY ( evacuation AND routing AND ( Dijkstra OR "shortest path" ) AND ( earthquake OR volcan* OR hazard ) AND ( OpenStreetMap OR "road network" ) )`
5. `TITLE-ABS-KEY ( ShakeMap AND ( "macroseismic intensity" OR MMI ) AND ( validation OR "ground motion" ) )`
6. `TITLE-ABS-KEY ( "Anak Krakatau" AND ( eruption OR tsunami OR ash OR seismic ) )`

**Makalah (DOI terverifikasi di Crossref):**

| Topik | Makalah | DOI |
| --- | --- | --- |
| ML untuk erupsi/seismik | Hybrid Time Series Methods and Machine Learning for Seismic Analysis and Volcano Eruption Prediction, *HighTech and Innovation Journal* (2025). Halaman penerbit dibuka (HTTP 200). | [10.28991/hij-2025-06-01-08](https://doi.org/10.28991/hij-2025-06-01-08) |
| ML untuk erupsi | Machine Learning Eruption Forecasting at Tungurahua Volcano: Towards Effusive-Explosive Seismic Precursor Recognition, EAGE (2026) | [10.3997/2214-4609.202673017](https://doi.org/10.3997/2214-4609.202673017) |
| LSTM seismologi (metode) | Early Peak Ground Acceleration Prediction for On-Site Earthquake Early Warning Using LSTM Neural Network, *Frontiers in Earth Science* (2022). Dibuka. | [10.3389/feart.2022.911947](https://doi.org/10.3389/feart.2022.911947) |
| Gunung api Indonesia | Seismic energy data analysis of Merapi volcano to test the eruption time prediction using the materials failure forecast method (FFM), *AIP Conf. Proc.* (2015) | [10.1063/1.4915045](https://doi.org/10.1063/1.4915045) |
| Gunung api Indonesia | Probabilistic and statistical analysis of historical activity of Merapi volcano, Indonesia, *AIP Conf. Proc.* (2018) | [10.1063/1.5047352](https://doi.org/10.1063/1.5047352) |
| Data cacah / metrik | Poisson QMLE of Count Time Series Models, *J. Time Series Analysis* (2015) | [10.1111/jtsa.12167](https://doi.org/10.1111/jtsa.12167) |
| Data cacah / metrik | Poisson count time series, *J. Time Series Analysis* (2024) | [10.1111/jtsa.12799](https://doi.org/10.1111/jtsa.12799) |
| Evaluasi peramalan | Proper Scoring Rules for Estimation and Forecast Evaluation, *Annual Review of Statistics and Its Application* (2026) | [10.1146/annurev-statistics-042424-050626](https://doi.org/10.1146/annurev-statistics-042424-050626) |
| Anak Krakatau | The 22 December 2018 tsunami from flank collapse of Anak Krakatau volcano during eruption, *Science Advances* (2020) | [10.1126/sciadv.aaz1377](https://doi.org/10.1126/sciadv.aaz1377) |
| Anak Krakatau | Reconstructing the Anak Krakatau flank collapse that caused the December 2018 Indonesian tsunami, *Geology* (2019) | [10.1130/g46517.1](https://doi.org/10.1130/g46517.1) |
| Anak Krakatau | SO2 and tephra emissions during the December 22, 2018 Anak Krakatau eruption, *Volcanica* (2019) | [10.30909/vol.02.02.91103](https://doi.org/10.30909/vol.02.02.91103) |
| Anak Krakatau | Evidence-Calibrated Numerical Model of December 22, 2018, Anak Krakatau Flank Collapse and Tsunami, *Pure and Applied Geophysics* (2020) | [10.1007/s00024-020-02532-x](https://doi.org/10.1007/s00024-020-02532-x) |
| Anak Krakatau | Analysis CID Volcanic Earthquake in The Sunda Strait Due to The Eruption of Anak Gunung Krakatau, *Jurnal Teknik ITS* (2019) | [10.12962/j23373539.v8i2.49701](https://doi.org/10.12962/j23373539.v8i2.49701) |
| Dispersi abu | Ensemble Prediction of the Dispersion of Volcanic Ash from the 13 February 2014 Eruption of Kelut, Indonesia, *J. Applied Meteorology and Climatology* (2016). Dibuka. | [10.1175/jamc-d-15-0079.1](https://doi.org/10.1175/jamc-d-15-0079.1) |
| Dispersi abu | Initializing HYSPLIT with satellite observations of volcanic ash: A case study of the 2008 Kasatochi eruption, *JGR Atmospheres* (2016) | [10.1002/2016jd024779](https://doi.org/10.1002/2016jd024779) |
| Routing evakuasi | Risk-Aware Volcanic Evacuation Routing Using AHP-SMCDA and MobileGIS: Mount Merapi Case Study, *UPGRADE* (2026) | [10.30812/upgrade.v4i1.6418](https://doi.org/10.30812/upgrade.v4i1.6418) |
| Routing evakuasi | GIS-based Evacuation Routing using Capacity Aware Shortest Path Evacuation Routing Algorithm and Analytic Hierarchy Process (2017) | [10.5220/0006327402370243](https://doi.org/10.5220/0006327402370243) |
| ShakeMap / intensitas | New reversible relationships between ground motion parameters and macroseismic intensity in Italy and application to ShakeMap, *Geophysical Journal International* (2022) | [10.1093/gji/ggac245](https://doi.org/10.1093/gji/ggac245) |
| Gempa Cianjur 2022 | Identification of a hidden fault associated with the Mw 5.6 (November 21, 2022) Cianjur Earthquake, West Java, Indonesia, EGU (2023) | [10.5194/egusphere-egu23-1264](https://doi.org/10.5194/egusphere-egu23-1264) |

Kecocokan tiap makalah dengan fitur SuaraBumi adalah penilaian dari judul saja. Baca abstraknya sebelum mengutip.

---

## 4. Langkah unduh manual untuk yang belum terunduh

1. **Kaggle:** `pip install kaggle`, simpan token di `~/.kaggle/kaggle.json`, lalu `kaggle datasets download -d <pemilik>/<nama> -p data/datasets/<folder-baru> --unzip`.
2. **NASA (FIRMS, OMI SO2, NASADEM/SRTM):** buat akun di [Earthdata](https://www.earthdata.nasa.gov/), lalu pakai Earthdata Search atau tautan unduh pada halaman dataset. Untuk FIRMS ikuti petunjuk di situs FIRMS.
3. **Zenodo besar:** buka DOI di bagian C, lalu unduh berkas dari halaman record.
4. **Geofabrik / OSM lain:** unduh `.osm.pbf`, lalu potong dengan bbox kecil memakai alat OSM (mis. `osmium extract`) menjadi XML kurang dari 100 MB sebelum dimasukkan ke pipeline routing.
5. **Roboflow, Scopus, Smithsonian GVP, BMKG:** buka tautan manual; semua butuh akun, akses institusi, atau browser biasa.
6. **Data harian gunung api Indonesia (kebutuhan LSTM):** panen lewat backend dengan endpoint `report_filter` MAGMA, ber-cache dan di bawah kuota (lihat ringkasan 1).

---

## 5. Catatan kepatuhan

- **MAGMA/PVMBG:** sesuai `AGENTS.md`, hanya akses endpoint dalam Postman Collection resmi, lewat backend, dengan cache dan kuota. Tidak ada scraping atau crawl `magma.esdm.go.id`. Dokumen ini tidak memuat data yang diambil dari situs itu.
- **Kredensial:** tidak ada App ID, Secret Key, atau token di dokumen ini maupun di dataset.
- **Atribusi dan disclaimer:** tampilan yang memakai data MAGMA tetap wajib mencantumkan "MAGMA Indonesia, PVMBG", waktu informasi, dan keterangan bahwa aplikasi bukan kanal peringatan resmi.
- **Label demo:** model LSTM yang dilatih dengan data gunung api lain (Deception Island, Ruapehu) hanya untuk prototipe. Hasilnya harus berlabel simulasi/demo dan tidak boleh disajikan sebagai prediksi resmi aktivitas gunung Indonesia (aturan bagian 4 `AGENTS.md`).
- **Lisensi dan redistribusi:**
  - OSM (ODbL): wajib atribusi dan keterbukaan turunan basis data; jangan sembunyikan atribusi di aplikasi.
  - CC BY 4.0 (Zenodo): wajib atribusi.
  - CC BY-NC (mis. MMS-TTS-ind): tidak boleh dipakai untuk tujuan komersial.
  - Repo tanpa lisensi atau NOASSERTION: jangan disalin; tanyakan penulisnya atau tulis ulang sendiri.
  - GPL (pgRouting, PostGIS, Puff-UAF): periksa implikasi bila kode digabungkan; memanggil PostGIS sebagai layanan database umumnya tidak menggabungkan kode.
  - USGS: baca kebijakan atribusi USGS sebelum redistribusi.
- **Komponen pihak ketiga:** tambahkan setiap library atau dataset yang benar-benar dipakai ke daftar komponen di `docs/magma-compliance.md` (nama, versi, sumber, lisensi) sebelum pengumpulan.
- **Aturan arsip:** folder `data/datasets/` diabaikan Git; jangan masukkan ke ZIP pengumpulan kecuali dataset itu memang dibutuhkan dan lisensinya mengizinkan.
- **Batasan penelitian ini:** saya tidak membaca isi penuh makalah, tidak mendengarkan model TTS, dan tidak menjalankan model apa pun.
