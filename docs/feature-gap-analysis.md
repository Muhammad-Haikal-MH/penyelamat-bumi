# Audit Fitur SuaraBumi

Diperbarui 13 Desember 2026. Memetakan brief F01–F08 ke kondisi kode saat ini.

| Fitur | Kondisi sekarang | Batas yang harus terlihat di demo |
| --- | --- | --- |
| F01 Disaster Monitoring | Data resmi MAGMA (gunung api, laporan, erupsi, VONA, gempa, CAP) lewat backend; BMKG gempa terbaru, terkini, dan dirasakan terintegrasi | Tampilkan sumber, waktu, dan status `stale`. Bukan kanal peringatan resmi |
| F02 Earthquake Impact Mapping | ShakeMap USGS (kontur MMI) dan kajian gempa resmi MAGMA | Kontur berasal dari USGS untuk gempa historis; jangan disebut pengukuran PVMBG |
| F03 Volcanic Ash Dispersion | Profil angin Open-Meteo dan estimasi adveksi partikel pada satu ketinggian selama empat jam | Bukan simulasi dispersi/deposisi, konsentrasi abu, atau penetapan wilayah terpapar di seluruh Indonesia |
| F04 Activity Forecasting | LSTM Poisson nyata dari laporan VAR harian MAGMA; metrik MAE dan Poisson Deviance di [evaluasi-lstm.md](evaluasi-lstm.md) | Berlabel eksperimen; tampilkan pembanding dan akurasinya; bukan status resmi |
| F05 Virtual News Presenter | Avatar, subtitle, dan sinkronisasi bibir ada. Piper lokal sudah diuji dengan adaptor TTS ([panduan-voicestudio.md](panduan-voicestudio.md)); suara browser menjadi cadangan | Jangan menyebut VoiceStudio asli tim sudah diuji; perlu konfigurasi sesuai kontraknya |
| F06 Personal Impact | GPS/alamat dan endpoint MAGMA `my-location`; saran kesiapsiagaan berbasis aturan berdasarkan kategori kerawanan yang tercantum | Tidak menetapkan bahaya terkini, status aman, atau instruksi/rute evakuasi dari data KRB atau hasil LSTM |
| F07 Emergency Routing | Rute pascagempa berbasis risiko (simulasi) dengan Dijkstra di PostGIS, dibanding Shortest Path ([evaluasi-routing.md](evaluasi-routing.md)); rute zona resmi tetap fail-closed | Berlabel SIMULASI; area baru hanya Cianjur (gempa 2022). Rute live resmi belum ada karena paket poligon zona resmi belum tersedia |
| F08 Accessibility | Ukuran teks, kontras, reduced motion, TTS browser, perintah suara | Fitur tersedia; pemahaman pengguna dan efektivitas aksesibilitas belum divalidasi lewat studi pengguna |

Angka dampak Anak Krakatau September 2026 dalam brief (kecamatan, bandara, penerbangan, dan penumpang) belum diverifikasi. Jangan cantumkan sebagai fakta tanpa laporan sumber yang mendukung setiap angka. Pengujian aplikasi tidak membuktikan manfaat audiovisual terhadap pemahaman pengguna; itu perlu studi terpisah.
