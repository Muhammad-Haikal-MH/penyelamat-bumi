# Model dan sumber data untuk prakiraan waktu letusan, abu, lahar, dan gempa vulkanik

Dokumen riset (diperiksa 13 Des 2026). Semua DOI di bawah sudah dicocokkan ke Crossref (judul, penulis pertama, tahun, jurnal) atau situs penerbitnya. Hal yang tidak bisa diperiksa ditandai **belum terverifikasi**. Tidak ada kutipan yang dikarang; yang tidak terverifikasi dibuang.

> **Catatan penting (AGENTS.md bagian 4).** Semua keluaran di dokumen ini adalah **probabilitas eksperimen**. Status dan tingkat aktivitas resmi hanya dari MAGMA Indonesia, PVMBG. SuaraBumi tidak boleh mengubah, menafsirkan ulang, atau memprakirakan status resmi. Setiap tampilan harus berlabel "eksperimen", memuat waktu data, dan tetap menyatakan bahwa aplikasi bukan kanal peringatan resmi PVMBG.

## a. Model yang direkomendasikan untuk kondisi kita

Data kita: jumlah gempa harian laporan VAR MAGMA 2024-2026 (sekitar 45 gunung api, resolusi harian, bukan sinyal seismik kontinu) dan laporan erupsi VEN MAGMA sebagai label. Letusan per gunung sedikit, sehingga model yang haus data (LSTM untuk "tanggal letusan") tidak didukung.

| Urutan | Model | Cocok untuk | Alasan dan batas jujur |
|---|---|---|---|
| 1 | **Regresi hazard waktu-diskret (logistik teregularisasi / Poisson) per gunung-hari**: label = ada erupsi (VEN) dalam 1-7 hari ke depan; fitur = anomali jumlah gempa terhadap baseline 90 hari, rasio tren 7/30 hari, hari sejak erupsi terakhir, level resmi sebagai kovariat | Probabilitas "erupsi dalam 7 hari" | Sederhana, bisa dikalibrasi, cukup untuk data sedikit bila data semua gunung digabung (pooling) dengan efek gunung teregularisasi. Gagasan pooling mengikuti Ardid dkk. 2025. Batas: kelas sangat tidak seimbang; hasil harus diuji dengan pembagian kronologis, Brier score, kurva reliabilitas, dan PR-AUC, bukan akurasi. Jumlah label VEN yang benar-benar ada belum dihitung dan harus dicek dulu. |
| 2 | **Hazard renewal / Weibull dari selang istirahat (repose)** memakai katalog GVP + VEN | Laju dasar jangka panjang (prior) per gunung | Dasar statistik yang mapan (Bebbington). Tidak memakai pemantauan, jadi hanya menjadi prior untuk model nomor 1. |
| 3 | **Kerangka pohon peristiwa Bayesian (BET_EF)** | Menyusun keluaran: keresahan (unrest) → magmatik → erupsi → ukuran | Kerangka resmi untuk menggabungkan prior dan pemantauan. Parameter idealnya dari elisitasi ahli; kita hanya meniru strukturnya, tidak klaim kalibrasi ahli. |
| 4 | **Failure Forecast Method (FFM), versi Bayesian** | Indikator percepatan pada gunung dengan peningkatan gempa yang jelas (mis. kubah Merapi) | Memberi perkiraan waktu hanya jika laju gejala mempercepat menuju kegagalan. Butuh data resolusi tinggi dan hanya berlaku pada fase tertentu; dengan hitungan harian kita hanya dapat indikator kasar. Banyak alarm palsu bila dipakai buta. |
| 5 | **Pembelajaran mesin berbasis fitur tremor** (random forest, pembelajaran transfer; Dempsey dkk. 2020, Ardid dkk. 2025) | Tidak untuk saat ini | Butuh sinyal seismik kontinu (RSAM/tremor), yang tidak kita punya. Hanya gagasan pooling dan evaluasi probabilistiknya yang dipakai. |
| 6 | **LSTM untuk tanggal letusan** | Tidak direkomendasikan | Tidak ada label waktu letusan yang cukup. LSTM yang ada tetap hanya untuk jumlah gempa harian (eksperimen). |

**Abu fulkanik.** Waktu emisi abu tidak diprakirakan terpisah: abu diperlakukan sebagai bagian dari peluang erupsi (model 1) dan laporan VEN yang sudah terjadi. Penyebaran abu dihitung dari angin dan tinggi kolom (trajektori yang sudah ada). Model penyebaran rinci (FALL3D, Tephra2) adalah acuan, bukan sesuatu yang kita jalankan.

**Lahar.** Pendekatan rule-based: peringatan "potensi lahar" bila (a) endapan erupsi masih tersedia (ada erupsi baru menurut VEN) **dan** (b) hujan melampaui ambang dari literatur. Angka ambang harus diambil dari makalah dan dikalibrasi per gunung. Angka belum dicantumkan di sini karena belum diverifikasi dari teksnya. Data hujan: Open-Meteo, NASA POWER, atau CHIRPS/GPM.

**Gempa vulkanik.** Jenis VA/VB (vulkano-tektonik) dan hibrid dipakai sebagai fitur; hubungan dengan intrusi dan perkiraan volume dibahas White & McCausland (2016) dan Roman & Cashman (2006). Itu **fitur**, bukan bukti sendiri bahwa erupsi akan terjadi.

**Evaluasi.** Gunakan Brier score (Brier 1950), kurva reliabilitas, PR-AUC, dan waktu tunggu (lead time), dengan pembagian kronologis per gunung. Laporkan juga model dasar sederhana (laju dasar) sebagai pembanding. Bila tidak lebih baik dari laju dasar, jangan ditampilkan.

## b. Literatur terverifikasi

| Judul | Penulis | Tahun | Terbitan | DOI | Yang kita ambil |
|---|---|---|---|---|---|
| A method for prediction of volcanic eruptions | Voight | 1988 | Nature 332 | [10.1038/332125a0](https://doi.org/10.1038/332125a0) | Dasar FFM |
| A Relation to Describe Rate-Dependent Material Failure | Voight | 1989 | Science 243 | [10.1126/science.243.4888.200](https://doi.org/10.1126/science.243.4888.200) | Persamaan hukum laju untuk FFM |
| Real-time eruption forecasting using the material Failure Forecast Method with a Bayesian approach | Boué dkk. | 2015 | J. Geophys. Res. Solid Earth | [10.1002/2014jb011637](https://doi.org/10.1002/2014jb011637) | FFM Bayesian waktu nyata |
| Performance of the 'material Failure Forecast Method' in real-time situations: A Bayesian approach applied on effusive and explosive eruptions | Boué dkk. | 2016 | J. Volcanol. Geotherm. Res. | [10.1016/j.jvolgeores.2016.10.002](https://doi.org/10.1016/j.jvolgeores.2016.10.002) | Batas kinerja FFM |
| Forecasting volcanic eruptions and other material failure phenomena: An evaluation of the failure forecast method | Bell dkk. | 2011 | Geophys. Res. Lett. | [10.1029/2011gl048155](https://doi.org/10.1029/2011gl048155) | Evaluasi FFM |
| Probabilistic Enhancement of the Failure Forecast Method Using a Stochastic Differential Equation... | Bevilacqua dkk. | 2019 | Front. Earth Sci. | [10.3389/feart.2019.00135](https://doi.org/10.3389/feart.2019.00135) | FFM stokastik, ketidakpastian |
| Forecasting Volcanic Eruptions: Beyond the Failure Forecast Method | Kilburn | 2018 | Front. Earth Sci. | [10.3389/feart.2018.00133](https://doi.org/10.3389/feart.2018.00133) | Batas konsep FFM |
| Using a cross correlation technique to refine the accuracy of the Failure Forecast Method: Application to Soufrière Hills volcano | Salvage & Neuberg | 2016 | J. Volcanol. Geotherm. Res. | [10.1016/j.jvolgeores.2016.05.011](https://doi.org/10.1016/j.jvolgeores.2016.05.011) | Peningkatan FFM |
| Seismic energy data analysis of Merapi volcano to test the eruption time prediction using materials failure forecast method | Anggraeni dkk. | 2015 | AIP Conf. Proc. | [10.1063/1.4915045](https://doi.org/10.1063/1.4915045) | Penerapan FFM di Merapi |
| Bayesian event tree for eruption forecasting (BET_EF) at Vesuvius, Italy: a retrospective forward application to the 1631 eruption | Sandri dkk. | 2009 | Bull. Volcanol. | [10.1007/s00445-008-0261-7](https://doi.org/10.1007/s00445-008-0261-7) | Struktur BET_EF |
| Quantifying probabilities of volcanic events: The example of volcanic hazard at Mount Vesuvius | Marzocchi dkk. | 2004 | J. Geophys. Res. Solid Earth | [10.1029/2004jb003155](https://doi.org/10.1029/2004jb003155) | Pohon peristiwa Bayesian awal |
| Integration of stochastic models for long-term eruption forecasting into a Bayesian event tree scheme | Garcia-Aristizabal dkk. | 2013 | Bull. Volcanol. | [10.1007/s00445-013-0689-2](https://doi.org/10.1007/s00445-013-0689-2) | Prior jangka panjang untuk pohon peristiwa |
| Development of a Bayesian event tree for short-term eruption onset forecasting at Taupō volcano | Scott dkk. | 2022 | J. Volcanol. Geotherm. Res. | [10.1016/j.jvolgeores.2022.107687](https://doi.org/10.1016/j.jvolgeores.2022.107687) | Contoh penerapan modern |
| Statistical analysis of New Zealand volcanic occurrence data | Bebbington & Lai | 1996 | J. Volcanol. Geotherm. Res. | [10.1016/s0377-0273(96)00050-9](https://doi.org/10.1016/s0377-0273(96)00050-9) | Model renewal/Weibull selang erupsi |
| Models for Temporal Volcanic Hazard | Bebbington | 2013 | Statistics in Volcanology | [10.5038/2163-338x.1.1](https://doi.org/10.5038/2163-338x.1.1) | Tinjauan model temporal |
| Automatic precursor recognition and real-time forecasting of sudden explosive volcanic eruptions at Whakaari, New Zealand | Dempsey dkk. | 2020 | Nat. Commun. | [10.1038/s41467-020-17375-2](https://doi.org/10.1038/s41467-020-17375-2) | ML berbasis fitur seismik; evaluasi per kejadian |
| Evaluation of short-term probabilistic eruption forecasting at Whakaari, New Zealand | Dempsey dkk. | 2022 | Bull. Volcanol. | [10.1007/s00445-022-01600-5](https://doi.org/10.1007/s00445-022-01600-5) | Praktik evaluasi probabilistik |
| Ergodic seismic precursors and transfer learning for short term eruption forecasting at data scarce volcanoes | Ardid dkk. | 2025 | Nat. Commun. | [10.1038/s41467-025-56689-x](https://doi.org/10.1038/s41467-025-56689-x) | Pooling antar gunung untuk data langka |
| Hybrid Time Series Methods and Machine Learning for Seismic Analysis and Volcano Eruption Prediction | Mandita dkk. | 2025 | HighTech Innov. J. | [10.28991/hij-2025-06-01-08](https://doi.org/10.28991/hij-2025-06-01-08) | Contoh ML deret waktu (dibaca sebagai pembanding, bukan dasar klaim) |
| Machine Learning Eruption Forecasting at Tungurahua Volcano: Towards Effusive-Explosive Seismic Precursor Recognition | Correa dkk. | 2026 | EAGE Workshop | [10.3997/2214-4609.202673017](https://doi.org/10.3997/2214-4609.202673017) | Contoh ML di Tungurahua |
| Volcano-tectonic earthquakes: A new tool for estimating intrusive volumes and forecasting eruptions | White & McCausland | 2016 | J. Volcanol. Geotherm. Res. | [10.1016/j.jvolgeores.2015.10.020](https://doi.org/10.1016/j.jvolgeores.2015.10.020) | Peran gempa VT |
| The origin of volcano-tectonic earthquake swarms | Roman & Cashman | 2006 | Geology | [10.1130/g22269.1](https://doi.org/10.1130/g22269.1) | Asal gempa VT |
| Verification of forecasts expressed in terms of probability | Brier | 1950 | Monthly Weather Review | [10.1175/1520-0493(1950)078<0001:vofeit>2.0.co;2](https://doi.org/10.1175/1520-0493(1950)078%3C0001:vofeit%3E2.0.co;2) | Brier score |
| Lahars at Merapi volcano, Central Java: an overview | Lavigne & Thouret | 2000 | J. Volcanol. Geotherm. Res. | [10.1016/s0377-0273(00)00150-5](https://doi.org/10.1016/s0377-0273(00)00150-5) | Pemicu lahar di Merapi |
| Instrumental lahar monitoring at Merapi Volcano, Central Java, Indonesia | Lavigne dkk. | 2000 | J. Volcanol. Geotherm. Res. | [10.1016/s0377-0273(00)00151-7](https://doi.org/10.1016/s0377-0273(00)00151-7) | Hubungan hujan-lahar teramati |
| Sediment transportation and deposition by rain-triggered lahars at Merapi Volcano | Lavigne & Thouret | 2003 | Geomorphology | [10.1016/s0169-555x(02)00160-5](https://doi.org/10.1016/s0169-555x(02)00160-5) | Lahar akibat hujan |
| Rainfall threshold for triggering debris flow on Merapi volcano area, Yogyakarta, Indonesia | Kusumawardani dkk. | 2017 | AIP Conf. Proc. | [10.1063/1.4976891](https://doi.org/10.1063/1.4976891) | Rujukan ambang hujan Indonesia (angka belum diambil) |
| FALL3D: A computational model for transport and deposition of volcanic ash | Folch dkk. | 2009 | Comput. Geosci. | [10.1016/j.cageo.2008.08.008](https://doi.org/10.1016/j.cageo.2008.08.008) | Acuan model penyebaran abu |
| Plume height, volume, and classification of explosive volcanic eruptions based on the Weibull function | Bonadonna & Costa | 2013 | Bull. Volcanol. | [10.1007/s00445-013-0742-1](https://doi.org/10.1007/s00445-013-0742-1) | Hubungan tinggi kolom dan volume |

Catatan penulis pertama pada tabel diambil dari Crossref; urutan "dkk." tidak diperiksa satu per satu. Penulis kedua pada beberapa entri (mis. Lavigne & Thouret) berasal dari pengetahuan umum dan **belum terverifikasi**; yang dipakai sebagai kunci kutip adalah DOI.

Bahan yang tidak dimasukkan karena tidak terverifikasi: pencarian web tidak mengembalikan hasil sehingga tidak ada klaim tambahan tentang Redoubt, Whitehead & Bergfeld, atau Manley dkk.

## c. Dataset dan sumber pendukung

| Nama | URL | Lisensi | Isi | Status |
|---|---|---|---|---|
| Smithsonian GVP, Volcanoes of the World (VOTW) | [volcano.si.edu](https://volcano.si.edu/), WFS: [webservices.volcano.si.edu/geoserver/GVP-VOTW/wfs](https://webservices.volcano.si.edu/geoserver/GVP-VOTW/wfs?request=GetCapabilities) | CC0 (halaman Terms of Use GVP, "Except otherwise indicated... CC0"); atribusi tidak wajib tetapi diminta | Katalog gunung dan erupsi Holosen (CSV/GeoJSON/Shapefile lewat WFS). Kutipan: Global Volcanism Program, 2026, VOTW v5.4.1, doi:10.5479/si.GVP.VOTW5-2026.5.4 | Belum dipakai; untuk prior renewal |
| WOVOdat | [wovodat.org](https://wovodat.org/) | **Belum terverifikasi** (ada halaman Data Policy, perlu registrasi) | Basis data keresahan gunung api (web service) | Belum dipakai |
| NOAA NCEI Volcanoes | [ncei.noaa.gov](https://www.ncei.noaa.gov/products/natural-hazards/tsunamis-earthquakes-volcanoes/volcanoes) | **Belum terverifikasi** | Basis data gunung api dan erupsi bersejarah | Belum dipakai |
| Zenodo: katalog VT Deception Island | [10.5281/zenodo.4634905](https://doi.org/10.5281/zenodo.4634905) | CC-BY-4.0 (API Zenodo) | Katalog gempa VT | Sudah diunduh (lihat MANIFEST) |
| Zenodo: Deception Island database 2008-2015 | [10.5281/zenodo.6279401](https://doi.org/10.5281/zenodo.6279401) | CC-BY-4.0 | Basis data seismik | Belum dipakai |
| Zenodo: Katalog gempa Okmok 2008 | [10.5281/zenodo.7682936](https://doi.org/10.5281/zenodo.7682936) | CC-BY-4.0 | Katalog gempa erupsi eksplosif | Belum dipakai |
| MAGMA Indonesia (VAR, VEN, CAP) | [magma.esdm.go.id](https://magma.esdm.go.id/) | Syarat Hackathon MAGMA | Jumlah gempa harian dan laporan erupsi, lewat backend | **Dipakai** (data utama) |
| BMKG Data Terbuka | [data.bmkg.go.id](https://data.bmkg.go.id/) | **Belum terverifikasi** | Gempa dan cuaca | Gempa dipakai |
| Open-Meteo (cuaca historis) | [open-meteo.com/en/docs/historical-weather-api](https://open-meteo.com/en/docs/historical-weather-api) | CC-BY 4.0; API gratis hanya nonkomersial, batas 10.000 panggilan/hari (open-meteo.com/en/terms) | Hujan harian historis untuk aturan lahar | Sudah dipakai untuk angin; hujan belum |
| NASA POWER | [power.larc.nasa.gov/docs](https://power.larc.nasa.gov/docs/) | Syarat sitasi: sebut layanan, versi, tanggal akses ([panduan](https://power.larc.nasa.gov/docs/referencing/)); lisensi spesifik **belum terverifikasi** | Hujan harian (parameter PRECTOTCORR **belum terverifikasi** di halaman) | Belum dipakai |
| NASA GPM IMERG | [gpm.nasa.gov/data](https://gpm.nasa.gov/data) | **Belum terverifikasi** (butuh akun Earthdata) | Curah hujan satelit | Belum dipakai |
| CHIRPS | [chc.ucsb.edu/data/chirps](https://www.chc.ucsb.edu/data/chirps) | **Belum terverifikasi** | Hujan 0,05 derajat, 1981-sekarang | Belum dipakai |
| Kaggle (turunan GVP, CC0) | lihat [sumber-data-dan-referensi.md](sumber-data-dan-referensi.md) bagian A | CC0 menurut halaman dataset | Salinan turunan katalog GVP | Belum dipakai (butuh akun) |

Semua URL di atas mengembalikan HTTP 200 pada pemeriksaan 13 Des 2026. Itu hanya menjamin halaman terbuka, bukan bahwa syaratnya sudah dibaca penuh, kecuali pada baris yang menyebut lisensi.

## d. Rencana implementasi singkat (usulan)

1. Hitung jumlah label VEN per gunung; bila terlalu sedikit, model 1 hanya dipakai sebagai indikator relatif, tidak sebagai persentase.
2. Unduh GVP lewat WFS (CC0) untuk prior renewal dan sebagai sumber label cadangan.
3. Latih model hazard dengan pembagian kronologis dan laporkan Brier, reliabilitas, PR-AUC serta pembanding laju dasar.
4. Tampilkan sebagai "Indikator eksperimen: peluang gejala meningkat 7 hari ke depan", **bukan tanggal letusan**, dengan label eksperimen dan disclaimer.
5. Lahar: aturan hujan + erupsi terbaru, ambang diambil dari literatur dan dikalibrasi.

## Status implementasi (13 Desember 2026)

Model yang dibangun: regresi logistik peluang per rentang 1, 3, 7, 14, 30 hari untuk **erupsi** dan **awan panas**, dilatih oleh `ai/train_eruption.py` (jalankan `ai\latih_letusan.bat` untuk melihat prosesnya di CMD), disajikan di `GET /api/forecast/eruption-outlook?code=` dan kartu "Peluang Erupsi Beberapa Hari ke Depan".

- **Data**: laporan VAR harian MAGMA (fitur: rata-rata 3/7/30 hari, anomali terhadap baseline 60 hari, proporsi hari kejadian, jarak sejak kejadian terakhir). Label diambil dari kolom jumlah erupsi/awan panas di laporan VAR yang sama, bukan dari VEN.
- **Evaluasi**: pembagian kronologis (uji mulai 2026-07-01), skor Brier dibanding klimatologi per gunung api, AUC, kurva reliabilitas (`ai/artifacts/eruption_metrics.json`). Pembanding gradient boosting tidak lebih baik secara konsisten.
- **Aturan tampil**: rentang hanya ditampilkan bila pada gunung api yang punya hari kejadian dan non-kejadian di data uji, skor Brier-nya mengungguli klimatologi. Rentang yang tidak lolos (pada pelatihan 13 Desember 2026: awan panas 30 hari) tidak ditampilkan.
- **Cakupan**: hanya gunung api dengan minimal 5 hari kejadian di data latih (erupsi: DEM, DUK, IBU, LEW, LWK, MAR, RAU, SMR; awan panas: LWK, MER, SMR). Gunung lain menampilkan "tidak dihitung".
- **Keterbatasan**: kejadian harian di Semeru/Ibu/Lewotobi hampir selalu ada sehingga peluangnya mendekati 100% secara wajar; hanya 4 gunung api punya data uji bercampur. Hanya data MAGMA 2025-2026 yang dipakai. Hasil adalah peluang statistik, bukan tanggal pasti dan bukan status resmi.
- **Lahar**: aturan kualitatif (ada erupsi/awan panas/guguran dalam 30 hari terakhir) tanpa angka ambang hujan, karena ambang dari literatur belum dapat diverifikasi.

### Pembaruan 13 Desember 2026 (pelatihan ulang dengan arsip 2024)

Arsip ditambah laporan 24 jam tahun 2024 untuk Semeru, Merapi, Ibu, Lewotobi, dan sebagian Lewotolok (sisa antrean tidak muat di kuota harian). Hasil pada data uji kronologis yang sama dengan model sebelumnya (1.827 sampel, 27 gunung): LSTM MAE 10,96 dan Poisson Deviance 6,90 (sebelumnya 11,17 dan 7,14); skill peluang erupsi membaik di semua rentang. Pada Merapi dan Ibu LSTM sedikit lebih buruk daripada model lama (sampel kecil). Merapi sering tidak punya laporan 24 jam pada hari tertentu, sehingga prakiraan LSTM-nya ditunda bila 14 hari terakhir tidak berurutan. Halaman MAGMA yang konsisten mengembalikan HTTP 500 (misalnya Merapi 2024 halaman 13) dicatat di antrean dan dilewati. Model sebelumnya dicadangkan di luar repositori.

### Kartu "Prakiraan 7 Hari ke Depan" (13 Desember 2026)

Saat sebuah gunung diklik, panel menampilkan satu kartu berikon yang merangkum minggu depan dalam bahasa awam. Setiap jenis kejadian punya ikon, satu kata ("Kecil", "Cukup besar", "Biasa terjadi"), meter lima batang, dan satu kalimat penjelasan.

| Jenis | Sumber angka | Catatan evaluasi |
| --- | --- | --- |
| Gempa vulkanik | Gradient boosting Poisson, rata-rata gempa per hari selama 7 hari ke depan | Uji sejak 2026-07-01: MAE 4,54 vs 4,77 dan Deviance 3,43 vs 4,16 (pembanding: rata-rata 7 hari terakhir); lebih baik di 51 dari 66 gunung. Ditampilkan hanya bila lolos ambang (Deviance dan MAE lebih baik, minimal 60% gunung menang). |
| Erupsi, awan panas, guguran, hembusan gas, tremor, lahar (getaran banjir) | Regresi logistik per rentang 1/3/7/14/30 hari, per jenis | Angka hanya ditampilkan untuk rentang yang pada gunung bercampur di data uji unggul atas klimatologi. Jenis tanpa model yang andal hanya menampilkan catatan 30 hari terakhir ("Sedang tercatat"), bukan perkiraan. |
| Lahar tanpa catatan getaran banjir | Aturan umum (ada erupsi atau guguran 30 hari terakhir) | Berlabel "aturan umum", bukan perkiraan waktu. |

Aturan bahasa: gunung yang mencatat suatu kejadian hampir tiap hari ditulis "Biasa terjadi", bukan angka 99,9%; pola yang sedang sering tetapi tidak biasa ditulis "Sedang sering terjadi" disertai ajakan memantau info resmi; angka tidak pernah ditulis 0% atau 100%. Kartu tidak pernah menjanjikan letusan dan selalu berlabel eksperimen serta menyebut bahwa status resmi hanya dari MAGMA Indonesia, PVMBG.

Keterbatasan: gunung yang sering tidak punya laporan 24 jam pada hari tertentu (misalnya Merapi dan Ibu) tidak mendapat prakiraan gempa mingguan; kartu menjelaskan alasannya. Model dilatih dari arsip laporan harian MAGMA 2024–2026 untuk 69 gunung api; jenis kejadian yang sangat jarang tidak dimodelkan.

Berkas: `ai/train_eruption.py` (pelatihan; pohon boosting diekspor ke JSON), `backend/eruption_model.py` dan `backend/eruption_outlook.py` (pelayanan dengan numpy), `frontend/src/lib/weeklyOutlook.ts` dan `forecastExplain.ts` (kata-kata, diuji), `frontend/src/components/panels/WeeklyOutlookCard.tsx`.
