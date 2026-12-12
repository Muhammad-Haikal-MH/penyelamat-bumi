# Audit Fitur SuaraBumi

Audit ini memetakan brief F01–F08 terhadap kode yang ada. Fokus pengerjaan saat ini mengecualikan F04 (LSTM) dan integrasi F05 (Voice Studio/presenter).

| Fitur | Kondisi kode sebelum audit | Kondisi setelah audit | Batas yang harus terlihat di demo |
| --- | --- | --- | --- |
| F01 Disaster Monitoring | Data MAGMA aktual sudah terintegrasi ke backend dan direktori; sebagian feed BMKG serta panel tetap demo | Tetap memakai endpoint backend MAGMA | BMKG belum diintegrasikan; data demo harus tetap diberi label |
| F02 Earthquake Impact Mapping | Marker kajian gempa resmi ada; kontur ShakeMap/MMI berasal dari simulasi mock | Tidak diubah | Belum ada sumber ShakeMap aktual yang terverifikasi; jangan tampilkan kontur simulasi sebagai pengukuran resmi |
| F03 Volcanic Ash Dispersion | Frame lintasan, wilayah terdampak, dan chart lama bersifat mock | Ditambahkan prakiraan angin Open-Meteo per gunung pada permukaan, 850 hPa, dan 700 hPa melalui backend dengan cache dan stale fallback | Ini hanya profil angin prakiraan. Belum menghitung trajektori plume, deposisi abu, paparan permukaan, atau rekomendasi mitigasi; lintasan lama tetap demo |
| F04 Activity Forecasting | Grafik mock, belum ada dataset/model terverifikasi | Dilewati sesuai arahan tim | Jangan sebut hasil prediksi aktual |
| F05 Virtual News Presenter | Avatar/playback tersedia tetapi narasi mock | Integrasi Voice Studio dilewati; avatar dummy Ready Player Me harus dikeluarkan dari arsip jika tak ada bukti redistribusi | Presenter bukan bagian data MAGMA saat ini |
| F06 Personal Impact | GPS/pencarian alamat dan endpoint MAGMA `my-location` sudah tersedia; ringkasan skenario lokal masih mengandung data simulasi | Tidak diubah dalam pekerjaan ini | Pisahkan hasil geohazard MAGMA dari MMI, abu, serta skenario demo; belum ada kalkulasi personal untuk seluruh bahaya |
| F07 Emergency Routing | UI dan endpoint ada, tetapi backend mengembalikan `data_unavailable`: belum ada asosiasi resmi zona aktif ke jaringan jalan terverifikasi | Tidak diubah karena tidak aman menghasilkan rute dengan data mock | Tidak ada rute live saat ini; route yang terlihat pada skenario adalah simulasi dan bukan rute aman |
| F08 Accessibility | Ukuran teks, kontras, keterbacaan, reduced motion, TTS browser dan perintah suara tersedia | Tidak diubah | Suara browser bukan Voice Studio; teks yang dibacakan perlu tetap bersumber dari data aktual yang tersedia |

## Perubahan F03 yang dibuat

- Backend `GET /api/weather/volcanic-wind?lat=…&lng=…` memvalidasi koordinat, memakai endpoint resmi Open-Meteo Forecast API, menyimpan cache bersama SQLite selama 15 menit, dan menyediakan cache lama sampai 1 jam dengan `stale: true`.
- UI direktori Info Terkini memungkinkan pengguna memilih gunung api dari daftar MAGMA dan menampilkan tiga profil angin untuk prakiraan jam pertama.
- Label sumber, waktu pembaruan, status cache, dan disclaimer menerangkan bahwa data cuaca ini bukan model dispersi atau peringatan abu.
- Data Open-Meteo tidak mengurangi kuota MAGMA. Request MAGMA tetap tunduk pada pembatas pusat backend.

## Referensi teknis

- Open-Meteo Forecast API: https://open-meteo.com/en/docs
- Ketinggian tekanan bersifat pendekatan; 850 hPa sekitar 1.500 m dan 700 hPa sekitar 3.000 m dpl. Ini tidak otomatis sama dengan tinggi kolom abu yang dilaporkan MAGMA.
