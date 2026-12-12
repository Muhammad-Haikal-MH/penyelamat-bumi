# SuaraBumi — Laporan Data Feasibility

**Pembaruan 13 Desember 2026:** Kesimpulan lama di bawah adalah catatan saat egress USGS belum tersedia. Pengujian lanjutan berhasil mengambil 12 kontur MMI GeoJSON untuk `us7000ir9t`, mencocokkan event lewat waktu/lokasi/magnitudo, serta menghasilkan lintasan adveksi angin historis Semeru dari Open-Meteo. Uji klik dan screenshot Chrome headless kini berhasil setelah server Next.js lokal dipulihkan. Implementasi, batas model, dan hasil uji terbaru ada di [impact-visualization.md](impact-visualization.md).

Pemeriksaan dilakukan 12 Desember 2026 WIB melalui backend lokal. Sampel di bawah hanya memuat field publik; kredensial, bearer token, dan isi rahasia tidak dibaca atau dicatat. Cache, allowlist, dan rate limiter MAGMA tetap digunakan. Status `/api/magma/status` menunjukkan token sudah tersimpan; tidak ada login baru.

## Ringkasan keputusan

- **MAGMA:** data gunung api, VAR, VEN, VONA, dan kajian gempa dapat dibaca melalui backend. Kandidat erupsi Semeru 14 Juli 2026 pukul 20:15 WIB terverifikasi di filter VEN.
- **BMKG:** ketiga feed JSON yang diminta berhasil diakses. Feed gempa terbaru menyediakan nama berkas ShakeMap JPG, bukan GeoJSON kontur. Gambar resmi sekarang ditampilkan pada panel gempa jika URL tersedia.
- **USGS:** kandidat `us7000ir9t` cocok dengan gempa Cianjur 21 November 2022 menurut informasi event publik, tetapi request FDSN dari lingkungan backend gagal tersambung. Isi aktual `properties.products.shakemap.contents` belum terverifikasi; belum ada kontur USGS yang dipasang ke MapLibre.
- **Angin:** arsip Open-Meteo untuk 14 Juli 2026 berhasil memberi data per jam, angin 600/500 hPa, dan geopotential height. Sampel satu titik model mengarah ke timur-tenggara pada tinggi plume, berbeda dari arah timur laut yang diamati MAGMA. Tidak dibuat atau ditampilkan lintasan abu sampai perbedaan dan interpolasi ruang dapat divalidasi.
- **Peta:** marker kejadian MAGMA dan gunung api dipertahankan. Kontur MMI berbentuk lingkaran serta poligon dampak administratif mock sudah dilepas dari MapLibre. Layer titik tidak menyatakan luas dampak.

## Inventory MAGMA

Endpoint dan parameter di bawah cocok dengan Postman Collection resmi lokal `backend/MAGMA - OPEN API v2 (Public).postman_collection.json`. Filter baru ditambahkan ke allowlist dan API internal hanya untuk path serta query yang tercantum di Collection.

| Kebutuhan | Endpoint MAGMA terverifikasi | Sampel aktual | Field penting dan keterbatasan |
| --- | --- | --- | --- |
| Daftar gunung api | `GET /api/v2/volcano/list` | 69 entri; Semeru `SMR`, lat `-8.108`, lon `112.92`, elevasi `3676 m`, `ga_status=3` | `ga_code`, `ga_nama_gapi`, koordinat, elevasi, `ga_status`, `since`. Status ditampilkan apa adanya. |
| VAR terkini | `GET /api/v2/volcano/var` | 69 laporan; VAR Semeru bertanggal `2026-12-12`, notice `202612121200` | `gunung_api.{code,nama,status,koordinat,elevation}`, `laporan_terakhir.{tanggal,visual,klimatologi,gempa,rekomendasi}`. Uraian visual adalah teks laporan; data tidak mengandung geometri area sebaran. |
| VEN terbaru/paginasi | `GET /api/v2/volcano/ven?page=1` | 15 entri di halaman pertama | Respons berbentuk objek paginasi dengan `data`, `links`, `meta`; item menyediakan `local_datetime`, `iso_datetime`, koordinat, elevasi, status, deskripsi visual/instrumental, dan rekomendasi. Halaman pertama tidak cukup untuk menelusuri semua sejarah. |
| VEN rentang tanggal | `GET /api/v2/volcano/ven/filter?code=SMR&start_date=2026-07-14&end_date=2026-07-14` | 11 entri untuk Semeru pada 14 Juli | Path dan query mengikuti contoh Collection. Tanggal dibatasi maksimal 366 hari di API internal. |
| VONA terbaru/paginasi | `GET /api/v2/volcano/vona?page=1` | 15 entri di halaman pertama | `uuid`, `noticenumber`, `issued`, `issued_utc`, `code_id`, `volcano`, `cu_code`, `vch_summit`, `vch_asl`, `vch_other`, `description`. Nilai dua field `vch_*` tidak konsisten semantiknya dengan uraian untuk sampel; UI sekarang memakai teks VONA dan tidak memberi label tinggi dari angka mentah. |
| VONA rentang tanggal | `GET /api/v2/volcano/vona/filter?code=SMR&start_date=2026-07-14&end_date=2026-07-14` | 5 entri | Dapat dicocokkan dengan VEN menggunakan kode gunung, waktu, tinggi, dan uraian; waktunya tidak selalu sama persis. |
| Kajian gempa | `GET /api/v2/earthquake-tsunami?page=1` | 15 entri pada halaman pertama | `judul`, `local_datetime`, `magnitude`, `kedalaman`, koordinat, `intensitas`, potensi tsunami, rekomendasi. Ini adalah kajian terbitan MAGMA, bukan katalog semua gempa. |
| Kajian gempa filter | `GET /api/v2/earthquake-tsunami/filter?start_date=...&end_date=...&search=...&page=1` | Cianjur 21–22 Nov 2022 dengan `search=Cianjur`: **0 entri** | Tidak ada event MAGMA Cianjur untuk dicocokkan pada filter yang diuji. Parameter mengikuti Collection. |

### Cuplikan respons aktual yang disanitasi

```json
{
  "source": "MAGMA Indonesia, PVMBG",
  "fetched_at": "2026-12-12T13:07:28Z",
  "stale": false,
  "data": {
    "code_ga": "SMR",
    "nama_gunung_api": "Semeru",
    "local_datetime": "2026-07-14 20:15:00",
    "time_zone": "WIB",
    "latitude": -8.108,
    "longitude": 112.92,
    "elevation": 3676.0,
    "tingkat_aktivitas": "Level III (Siaga)",
    "deskripsi": {
      "visual": "... tinggi kolom abu ± 1000 m di atas puncak (± 4676 m dpl) ... tebal ke arah timur laut dan timur.",
      "instrumental": "... amplitudo maksimum 23 mm dan durasi 135 detik."
    }
  }
}
```

VEN pada waktu yang sama mencantumkan rekomendasi resmi; teks itu harus tetap dibedakan dari analisis SuaraBumi. VONA terdekat sebelum event adalah `2026SMR1415` pada 19:48 WIB, 27 menit sebelumnya: `ORANGE`, tinggi `900 m` di atas puncak (`4576 m dpl`), arah timur. VONA `2026SMR1416` memiliki tinggi dan arah timur laut yang mirip dengan VEN, tetapi waktu terbitnya `2026-07-15 04:19 WIB` (`2026-07-14 21:19 UTC`), **8 jam 4 menit sesudah event**. Data itu tidak diasosiasikan otomatis sebagai VONA untuk erupsi pukul 20:15.

## BMKG dan ShakeMap

Backend memanggil tiga URL resmi yang diminta dan meng-cache tiap feed selama 5 menit, dengan stale fallback maksimum 30 menit:

| Feed | Bentuk respons aktual | Field yang tersedia |
| --- | --- | --- |
| `autogempa.json` | Satu objek `Infogempa.gempa` | `Tanggal`, `Jam`, `DateTime` UTC, `Coordinates` urutan lat/lon, `Magnitude`, `Kedalaman`, `Wilayah`, `Potensi`, `Dirasakan`, `Shakemap`. |
| `gempaterkini.json` | Array 15 gempa M≥5 | Field kejadian yang sama; sampel recent tidak menyertakan `Shakemap`. |
| `gempadirasakan.json` | Array 15 gempa dirasakan | Field kejadian yang sama dan teks laporan MMI di `Dirasakan`; beberapa teks berisi baris baru. |

Sampel `autogempa` saat akses: waktu kejadian `2026-12-12T11:20:37Z`, koordinat `3.00,126.81`, M5.4, kedalaman 10 km, tidak berpotensi tsunami, dan nama gambar `20261212182316.mmi.jpg`. Backend membentuk tautan gambar berdasarkan dokumentasi BMKG dan panel gempa menampilkan gambar/link tanpa menggambar poligon MMI. BMKG menjelaskan feed, key, URL gambar, dan batas 60 request/menit pada [Data Gempa Bumi BMKG](https://www.bmkg.go.id/data/gempa-bumi). Gambar CDN tidak dapat diambil oleh reader lingkungan ini, jadi rendering final di browser perlu dicek saat app dibuka.

ShakeMap BMKG di endpoint tersebut **gambar JPG**. Feed tidak memberikan contours, GeoJSON MMI, grid, atau CoverageJSON. Karena itu produk tersebut cocok untuk panel, bukan layer spasial MapLibre.

## Event matching gempa Cianjur

Kandidat `us7000ir9t` dipublikasikan USGS sebagai gempa M5.6 pada `2022-11-21 06:21:07 UTC` (13:21:07 WIB), kedalaman 10 km, lokasi sekitar 6.836° LS, 106.9968° BT. [BMKG mencatat event Cianjur](https://www.bmkg.go.id/gempabumi/ulasan-guncangan-tanah/ulasan-guncangan-tanah-akibat-gempa-barat-daya-kabupaten-cianjur) pada 13:21:10 WIB, M5.6, kedalaman 10 km, sekitar 6.84° LS, 107.05° BT. Timestamp berbeda 3 detik; magnitudo dan kedalaman sama; perbedaan koordinat beberapa kilometer sesuai perbedaan solusi sumber. Produk [USGS ShakeMap PGA untuk `us7000ir9t`](https://earthquake.usgs.gov/product/shakemap/us7000ir9t/us/1674460100226/download/pga.pdf) tersedia.

Request event GeoJSON yang diminta ke [USGS FDSN Event API](https://earthquake.usgs.gov/fdsnws/event/1/) gagal dengan `ConnectError` dari lingkungan backend. Oleh karena itu `properties.products.shakemap.contents` tidak berhasil dibaca; keberadaan `cont_mi.json`, `cont_mmi.json`, `grid.xml`, `coverage_mmi_high_res.covjson`, dan `intensity.jpg` untuk event ini belum dapat dipastikan. Format-format tersebut memang didokumentasikan untuk produk ShakeMap secara umum ([dokumentasi produk](https://ghsc.code-pages.usgs.gov/hazdev/pdl/userguide-3.5.5/products/known-types/shakemap.html)), tetapi tidak boleh dianggap hadir pada event ini sebelum metadata event terbaca. API internal USGS saat ini mengembalikan 503 dan frontend tidak menggunakannya.

## Angin historis Semeru dan kelayakan lintasan abu

Open-Meteo Historical Forecast berhasil mengembalikan 24 jam data untuk 14 Juli 2026 melalui [Historical Forecast API](https://open-meteo.com/en/docs/historical-forecast-api). Pada waktu VEN `20:15 WIB = 13:15 UTC`, response terpilih berada di grid `-8.119508, 112.94268`, elevasi grid 3564 m. Grid ini berbeda dari koordinat puncak MAGMA (`-8.108, 112.92`). API menyediakan wind speed/direction dan geopotential height untuk 600 dan 500 hPa; tinggi 4676 m berada di antara keduanya.

Interpolasi waktu dalam komponen angin pada 13:15 UTC memberi sampel:

| Level | Tinggi geopotensial | Kecepatan | Arah meteorologis (from) |
| --- | ---: | ---: | ---: |
| 600 hPa | 4443.2 m | 4.19 m/s (15.10 km/jam) | 269.3° |
| 500 hPa | 5908.2 m | 6.85 m/s (24.67 km/jam) | 350.5° |

Interpolasi komponen u/v antarlevel pada 4676 m menghasilkan sekitar `3.85 m/s`, menuju `105.5°` (timur-tenggara). Ini berbeda dari arah timur laut/timur yang diamati MAGMA. Sampel juga hanya satu grid point dan model Best Match tidak dipatok ke provider/model tertentu. Belum ada interpolasi spasial sepanjang jalur partikel. Karena itu data cukup untuk menguji kelayakan profil atmosfer, tetapi **belum cukup untuk menerbitkan lintasan GeoJSON yang layak ditampilkan**. Menggambar trajectory sekarang berisiko memberi arah yang berlawanan dari observasi MAGMA. Tidak ada konsentrasi abu, deposition, radius, atau lintasan fiktif yang dibuat.

Endpoint backend `/api/weather/historical-wind/semeru-2026-07-14` menyimpan dan mengembalikan data historis serta profil u/v yang disanitasi. Endpoint ini bukan forecast terkini dan bukan hasil trajectory. API forecast yang sudah ada tetap untuk cuaca kini; datanya tidak dipakai pada event historis.

## Data internal SuaraBumi dan frontend

Backend internal yang tersedia setelah perubahan:

- MAGMA list/report/VEN/VONA/kajian gempa, termasuk filter tanggal yang dibatasi, melalui `/api/magma/*`.
- BMKG `/api/bmkg/earthquakes/latest`, `/recent`, dan `/felt`.
- Open-Meteo historis untuk kandidat Semeru melalui `/api/weather/historical-wind/semeru-2026-07-14`.
- USGS `/api/usgs/earthquakes/cianjur-2022/shakemap` sebagai probe terkontrol; saat ini 503 karena egress USGS tidak tersedia.

Perubahan frontend yang sudah terhubung:

- Panel gempa memakai feed BMKG backend; event terbaru menampilkan atribut, timestamp, sumber/disclaimer, fokus episentrum, dan gambar ShakeMap resmi bila field tersedia.
- Marker gempa BMKG terbaru pada MapLibre memakai feed yang sama dan hanya tampil saat respons fresh; titiknya dibedakan dari kajian gempa MAGMA.
- Kajian gempa tetap berupa marker MAGMA; status VEN/VAR tetap persis seperti sumber. VONA sekarang menampilkan deskripsi resmi agar angka `vch_*` yang ambigu tidak salah diberi label.
- Marker gunung api dan titik kajian MAGMA dipertahankan. Basemap MapLibre dipertahankan.
- Kontur lingkaran MMI demo, animasi shockwave 3D hardcoded, serta poligon administratif/InaRISK mock dilepas dari map karena batas administrasi/impact aktual belum diverifikasi.
- Grafik/tampilan demo erupsi yang sebelumnya sudah dihapus tidak diganti dengan lintasan palsu. Tidak ada animasi ash baru.

### Riwayat pada sidebar peta

- Klik marker gunung membuka sidebar kanan. Riwayat untuk **kode gunung yang dipilih** mengambil VAR dan VEN melalui filter resmi MAGMA untuk tahun yang dipilih, masing-masing satu request yang dikendalikan cache backend. Tombol tahun sebelumnya/berikutnya memuat satu tahun hanya saat diminta pengguna. VAR berisi ringkasan kegempaan per laporan, bukan gempa individual bermagnitudo; VEN berisi waktu kejadian dan pengamatan. Durasi erupsi tidak tersedia sebagai field terverifikasi pada sampel, sehingga UI tidak menghitungnya dari durasi rekaman seismik.
- Klik marker kajian gempa MAGMA atau marker gempa terbaru BMKG membuka sidebar kanan dengan riwayat kejadian BMKG dalam radius 150 km dari koordinat titik terpilih. Marker BMKG juga menampilkan detail kejadian yang tepat dipilih. Riwayat hanya menyaring masing-masing **15 entri terbaru** dari `gempaterkini` dan `gempadirasakan`; kedekatan tempat tidak menyatakan kejadian berasal dari sesar yang sama. Gambar ShakeMap resmi hanya dibuka untuk entri BMKG yang memang menyertakan URL gambar sendiri.
- Tombol pada erupsi memperlihatkan **arah abu yang teramati** dari VEN, bukan animasi adveksi. Lintasan bergerak, kontur MMI MapLibre, dan cakupan sejarah lengkap tetap terhalang oleh sumber data yang belum terverifikasi.
- Pada pemeriksaan terakhir, backend lokal memiliki token MAGMA tersimpan, tetapi route filter VAR dan VEN mengembalikan 503 internal. Komponen menampilkan kondisi tidak tersedia; rendering riwayat per gunung dari respons live perlu dicek ulang ketika host MAGMA dapat dihubungi. Tidak ada login baru dilakukan dalam pemeriksaan ini.

### Pemeriksaan lanjutan 503 dan cakupan seluruh gunung

- Diagnostic request terkontrol ke `ven/filter` pada 12 Desember 2026 menghasilkan exception `httpx.ConnectError` **sebelum ada respons HTTP dari MAGMA**. FastAPI mengubah kegagalan koneksi tersebut menjadi HTTP 503 internal. Token tetap ada dalam SQLite; tidak ada login ulang. Log transport sekarang hanya mencatat jenis exception dan status HTTP bila memang ada, tanpa URL, header, atau token.
- Collection resmi menunjukkan parameter `page` pada tautan halaman berikutnya di contoh respons VAR dan VEN. VAR memakai `current_page`/`last_page` di root; VEN memakai `meta`. Allowlist dan route backend kini menerima `page` tervalidasi. Sidebar meminta riwayat berdasarkan `ga_code` dari **gunung mana pun dalam Volcano List**, tahun, dan halaman yang dipilih pengguna. Permintaan tidak dilakukan serentak untuk 69 gunung sehingga kuota MAGMA tetap terlindungi.
- Katalog USGS kini tersedia melalui endpoint internal `/api/usgs/earthquakes/history` dengan radius default 100 km, tahun, `minmagnitude=3`, `limit=200`, `offset` untuk navigasi, serta opsi `producttype=shakemap`. Sidebar memakai katalog tersebut sebagai sumber riwayat utama; feed BMKG 15 entri tetap tampil sebagai informasi tambahan. Koneksi USGS dari lingkungan backend sebelumnya gagal, sehingga hasil katalog aktual masih perlu diverifikasi pada host dengan akses ke USGS.
- Rekonstruksi heatmap Cianjur pada peta utama masih membutuhkan `intensity_overlay.png` **dan** `intensity_overlay.pngw` dari versi produk ShakeMap yang sama, atau kontur intensitas resmi. File PNGW diperlukan untuk menghitung empat koordinat sudut ImageSource. Halaman peristiwa USGS bisa dibuka sebagai halaman JavaScript, tetapi berkas produk dan metadata event belum dapat diunduh dari lingkungan ini. Tidak ada batas georeferensi yang diada-adakan.
- Alternatif yang ditemukan adalah layer poligon `mi_usgs` di layanan GIS BNPB `thematic/Shakemap/MapServer/0` dengan extent sekitar Jawa Barat. Metadata publik menunjukkan kelas MMI dan geometri poligon, tetapi belum mencantumkan event ID `us7000ir9t`; koneksi backend ke GIS BNPB juga gagal dengan `ConnectError`. Layer ini belum dipasang sebagai rekonstruksi Cianjur sebelum hubungan peristiwa dapat diverifikasi.

## Batas dan langkah berikutnya

1. Coba lagi satu request USGS FDSN dari host backend yang memiliki egress; baca hanya `properties.products.shakemap.contents` dan cocokkan timestamp, koordinat, magnitude, depth. Jika GeoJSON MMI tersedia, baru pasang sumber/layer MapLibre dengan URL/version produk. Jika hanya gambar, panel dapat menautkan gambar produk yang benar-benar ada.
2. Untuk lintasan historis, pin model arsip, ambil pressure-level dari grid spasial yang meliputi jalur, interpolasikan komponen u/v terhadap waktu, posisi, dan tinggi plume, lalu bandingkan lagi dengan arah VONA. Baru simpan FeatureCollection GeoJSON dengan asumsi dan versi model setelah hasilnya konsisten.
3. Belum ada sumber batas administrasi atau layer wilayah terdampak yang diuji di pekerjaan ini. Jangan gunakan polygon mock sebagai data aktual.
4. “Presentasi/analisis lokasi untuk satu kejadian” belum bisa diklaim konsisten lintas aplikasi: BMKG feed berisi event terkini 2026, demo gempa historis Cianjur tidak ditemukan di MAGMA filter, dan profil angin Semeru masih berbeda arah dari observasi. Jangan gabungkan atau menarasikan mereka sebagai satu kejadian.

**Peringatan pengumpulan:** Postman Collection JSON lokal diabaikan oleh Git, tetapi tetap harus dihapus dari folder paket/ZIP pengumpulan. Jalankan `python backend/check_submission.py --archive <zip>` pada arsip final; jangan sertakan `.env`, SQLite state/token/cache, JSON Collection, atau log.
