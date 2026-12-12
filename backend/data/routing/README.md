# Katalog zona bahaya untuk rute keluar

Belum ada paket zona resmi yang diaktifkan. Direktori ini sengaja hanya berisi dokumentasi. `load_hazard_zone` mengembalikan `None` sampai paket GeoJSON resmi lolos pemeriksaan manual dan ditempatkan di sini. Fixture sintetis hanya ada di `backend/tests/` dan bukan sumber rute live.

## Graf jalan kaki OSM

Graf wilayah disimpan sebagai JSON lokal di `backend/.state/routing/<area-id>.network.json` dan tidak disertakan ke Git. Gunakan `routing.build_network.build_and_save()` pada berkas XML OSM yang diperoleh dan ditinjau secara terpisah. Batas bbox maksimum bawaan adalah 0,25 derajat; berkas input maksimum 100 MB, dan graf yang lebih besar dari batas loader ditolak. Endpoint rute tidak mengunduh data OSM. Simpan versi extract dan tanggalnya sebagai metadata graf. Untuk cakupan live, bbox graf harus memuat keseluruhan zona serta jalan keluar yang relevan dan perlu diperiksa terhadap peta.

## Format paket

Satu zona memakai dua berkas dengan nama dasar yang sama: `<zone-id>.geojson` dan `<zone-id>.metadata.json`. ID hanya boleh huruf kecil ASCII, angka, `_`, dan `-` (maksimal 64 karakter). GeoJSON harus berupa satu `Feature` atau geometri `Polygon`/`MultiPolygon` dalam koordinat WGS84 `[bujur, lintang]`; lubang poligon dan bagian terpisah dipertahankan. GeometryCollection, titik, garis, geometri rusak, dan koordinat di luar rentang ditolak.

Metadata JSON wajib berisi:

| Field | Arti |
| --- | --- |
| `id`, `version` | ID zona dan versi paket yang dapat diaudit |
| `kind` | `eruption` atau `tsunami` |
| `hazard_class` | Kelas bahaya persis seperti tertulis pada dokumen resmi, misalnya kelas KRB yang relevan; jangan ditafsirkan ulang |
| `boundary_type` | `official_polygon` untuk batas poligon resmi; tipe radius belum diterima oleh loader ini |
| `volcano_code` / `incident_id` | Kode gunung untuk erupsi atau ID kejadian untuk tsunami; hanya salah satu yang terisi |
| `source`, `source_url` | `MAGMA Indonesia, PVMBG` dengan URL HTTPS domain `esdm.go.id` untuk erupsi; `BMKG` dengan URL HTTPS domain `bmkg.go.id` untuk tsunami |
| `license` | Lisensi atau ketentuan penggunaan data resmi yang diperiksa reviewer |
| `provenance` | Harus `official_geometry`; data demo tidak diterima |
| `reviewed_by`, `reviewed_at` | Reviewer dan waktu pemeriksaan (ISO 8601 dengan zona waktu) |
| `official_information_at` | Waktu informasi batas bahaya diterbitkan atau terakhir diperbarui oleh sumber resmi (ISO 8601 dengan zona waktu), terpisah dari waktu review internal dan awal masa berlaku |
| `valid_from`, `valid_until` | Awal inklusif dan akhir eksklusif masa berlaku (ISO 8601 dengan zona waktu) |
| `clearance_m` | Jarak tambahan yang didukung sumber resmi; pakai `0` bila tidak dinyatakan |

Loader mengembalikan `None` untuk metadata/geometri yang kosong atau tidak sah, paket yang belum berlaku, serta paket kedaluwarsa. `hazard_status` hanya menilai masa berlaku paket; status ini **tidak** membuktikan ancaman atau rekomendasi evakuasi sedang aktif. Pemanggil rute live tetap wajib memeriksa laporan/rekomendasi resmi yang cocok dengan `volcano_code` atau `incident_id` dan gagal tertutup bila tidak aktif.

## Gerbang pemeriksaan sebelum menambah wilayah percontohan

1. Temukan dokumen atau unduhan geometri batas bahaya resmi terbaru. Catat URL dokumen asli, lembaga, tanggal terbit, waktu akses, kelas bahaya, cakupan wilayah, dan aturan pemakaiannya. Lapisan titik gunung api, ShakeMap, estimasi abu, dan radius dari interpretasi gambar tidak memenuhi syarat.
2. Periksa koordinat, sistem referensi, orientasi poligon, lubang, MultiPolygon, kelas bahaya, serta cakupan terhadap sumber asli. Catat versi/identitas dokumen di metadata dan catatan review data wilayah tersebut.
3. Untuk radius, hanya gunakan angka larangan yang **dinyatakan eksplisit** dalam rekomendasi resmi yang berlaku. Proses konversi radius menjadi Polygon harus diverifikasi terpisah; loader ini belum melakukan konversi radius atau menerima geometri Point.
4. Periksa lisensi dan izin penggunaan data untuk aplikasi open source. Isi `license`, nama reviewer, waktu pemeriksaan, dan masa berlaku yang dapat dipertanggungjawabkan. Bila sumber tidak memberi akhir masa berlaku, tetapkan batas review konservatif yang terdokumentasi sebelum publikasi.
5. Cocokkan zona dengan laporan ancaman MAGMA/BMKG yang masih aktif, graf jalan OSM terbaru untuk wilayah yang sama, dan hasil pemeriksaan rute oleh reviewer domain. Hanya setelah semua gerbang ini lolos, wilayah boleh dihubungkan ke endpoint rute live.

Tampilan apa pun yang memakai paket ini wajib mencantumkan sumber, waktu terbit/pembaruan, status data lama jika berlaku, dan keterangan bahwa SuaraBumi bukan kanal peringatan resmi PVMBG. Tujuan rute diberi label **Titik keluar zona terpetakan**, bukan lokasi yang dijamin aman.
