# Desain rute keluar zona bahaya

Status: rancangan untuk ditinjau sebelum implementasi.

## Maksud dan hasil yang diinginkan

Pengguna SuaraBumi dapat meminta panduan jalan dari lokasinya menuju **titik keluar dari zona bahaya yang terpetakan**, tanpa daftar posko sebagai prasyarat. Jalur mengikuti jaringan jalan yang bisa dilalui pejalan kaki dan menampilkan arah, nama jalan bila tersedia, jarak, sumber zona bahaya, serta waktu pembaruan data. Titik keluar adalah penanda untuk meninggalkan zona, bukan tempat berhenti atau berlindung; produk tidak menjamin keselamatan setelah tiba.

## Cakupan

- Rilis pertama: erupsi dengan batas bahaya resmi yang tersedia sebagai poligon yang dapat diaudit. Cakupan hanya wilayah yang datanya lolos pemeriksaan sumber dan masa berlaku. Konversi radius larangan resmi menjadi poligon menjadi ekstensi setelah sumber dan metode konversinya diperiksa.
- Ekstensi berikutnya: ancaman tsunami pascagempa bila tersedia peringatan aktif dan poligon genangan/evakuasi resmi yang cocok dengan wilayah pengguna. Mesin rute yang sama dipakai dengan zona berbeda.
- Gempa tanpa ancaman lanjutan yang terpetakan: tampilkan panduan tindakan setempat setelah guncangan berhenti. ShakeMap dan jarak dari episentrum tidak menjadi batas zona aman.
- Simulasi F07 yang sudah ada tetap terpisah dan selalu berlabel demo; rute resmi tidak memakai koordinat posko maupun jalur dari `mockGeohazard.ts` atau `buildScenarioFromCoords`.

## Pendekatan yang dipertimbangkan

1. **API rute biasa, lalu nilai beberapa alternatif.** Paling cepat dibuat dan memberi geometri jalan, tetapi alternatif yang dikembalikan bisa melewatkan jalur keluar yang lebih baik. Tidak cukup sebagai dasar klaim rute yang sadar bahaya.
2. **Graf jalan OSM tersimpan di backend, pencarian menuju simpul di luar zona.** Dipilih. Jalur dapat dioptimalkan terhadap panjang ruas yang masih berada dalam zona dan hanya berakhir setelah keluar. Memerlukan proses pembuatan dan pembaruan graf per wilayah serta pemeliharaan data geometri.
3. **Garis lurus/koordinat bergeser seperti demo.** Tidak layak sebagai panduan jalan; hanya boleh muncul dalam simulasi.

## Alur produk

1. Pengguna memilih ancaman resmi yang relevan atau aplikasi menawarkannya berdasarkan lokasi. Tombol berbunyi **Cari jalur keluar zona**.
2. Frontend mengirim koordinat melalui `POST /api/routing/exit` ke backend sendiri. Koordinat tidak disimpan dalam log aplikasi atau cache rute. Backend memeriksa lokasi, status ancaman, geometri zona, sumber, masa berlaku, dan cakupan graf jalan. Respons `data_unavailable` atau `outside_zone` tidak menghasilkan garis rute.
3. Lokasi awal dipetakan ke ruas jalan pejalan kaki yang dapat diakses. Mesin menelusuri graf hingga mencapai simpul di luar zona. Tujuan adalah simpul jalan yang dapat dicapai, diberi label **Titik keluar zona terpetakan**.
4. Pilihan jalur diurutkan dengan prioritas: paling sedikit panjang lintasan di dalam zona, kemudian waktu/jarak tempuh. Jalur tidak boleh masuk kembali ke zona setelah keluar. Jangan menyatakan ruas jalan bebas kerusakan tanpa data penutupan jalan yang terverifikasi.
5. Peta memperlihatkan jalur pada jalan nyata, posisi pengguna, titik keluar, arah per ruas, jarak, dan sumber data. Presenter/TTS membacakan ringkasan serta status keterbatasan data; petunjuk belok detail hanya ditampilkan bila dapat dihasilkan dari graf dan lolos validasi.

## Data dan aturan kepercayaan

- MAGMA yang ada memberi status/laporan resmi dan `my-location`, tetapi endpoint yang aktif belum memberi poligon KRB siap pakai. Integrasi poligon/radius adalah prasyarat data tersendiri, bukan hasil tafsir dari gambar ShakeMap atau sebaran abu demo.
- Setiap paket zona menyimpan identitas ancaman, jenis geometri, kelas bahaya, waktu informasi resmi, sumber resmi, URL referensi, tanggal berlaku/ditinjau, dan aturan kelayakan. Radius boleh ditambahkan kelak hanya jika angkanya dinyatakan eksplisit oleh sumber resmi. Estimasi abu dari angin tidak menjadi batas keselamatan.
- Zona erupsi dibuka sebagai rute live hanya bila laporan/rekomendasi MAGMA yang terkait masih aktif; poligon KRB yang tersimpan sendiri tidak membuktikan ada perintah evakuasi saat ini.
- Graf jalan OSM dibuat di luar jalur permintaan pengguna, disimpan per wilayah dengan waktu pembaruan, dan tidak diunduh ketika warga meminta rute. Data jalan OSM tidak memberi kepastian kondisi jalan setelah bencana.
- Batasi permintaan rute per klien dan waktu komputasi agar pencarian graf tidak mengganggu layanan informasi resmi.
- Jika sumber ancaman tidak aktif, geometri tidak sah/kedaluwarsa, lokasi di luar cakupan, GPS tidak memadai, atau tidak ada jalur yang dapat dihitung, sistem menampilkan alasan dan panduan resmi tanpa garis hijau yang menyesatkan.

## Batas rilis

Fitur rute nyata hanya diaktifkan untuk wilayah percontohan setelah satu paket zona resmi yang dapat dihitung, graf jalan yang cocok, dan pemeriksaan rute lapangan/meja oleh reviewer domain tersedia. Wilayah lain mendapat status **Belum tersedia untuk lokasi ini**. Tidak ada klaim cakupan nasional, jaminan titik aman, kondisi jalan langsung, atau prediksi gempa berikutnya.

## Hal yang tetap menjadi keputusan produk

Wilayah percontohan pertama dipilih dari wilayah yang memiliki poligon resmi terbaru dan graf jalan layak. Produk tidak mengaktifkan rute live hanya berdasarkan peta titik gunung api atau lapisan risiko yang tidak memuat batas bahaya. Mode jalan kaki menjadi awal; mode kendaraan memerlukan penilaian terpisah.

## Rujukan pemeriksaan data

- [ESDM: peta KRB gunung api sebagai acuan kerawanan](https://jdih.esdm.go.id/common/dokumen-external/2025kmesdm435k.pdf#page=6).
- [BMKG: tindakan sesaat setelah gempa dan saat ada potensi tsunami](https://content.bmkg.go.id/wp-content/uploads/Petunjuk-keselamatan-gembabumi-tsunami_171024.pdf#page=5).
- [BNPB: layer bernama KRB Gunungapi ini bergeometri titik, sehingga tidak dapat langsung dipakai sebagai batas keluar zona](https://gis.bnpb.go.id/server/rest/services/thematic/KRB_Gunungapi/MapServer/0).
