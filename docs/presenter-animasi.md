# Animasi Presenter dan Latar Berita

Presenter virtual kini bereaksi terhadap isi berita yang sedang dibacakan, bukan hanya membuka-tutup mulut. Semuanya dihitung di browser dari data resmi yang sudah tampil di layar; tidak ada data tambahan yang dikarang.

## Dari data resmi ke adegan

`frontend/src/lib/presenterScene.ts` mengubah data MAGMA/BMKG menjadi adegan:

| Sumber di laporan resmi | Dipakai untuk | Aturan |
| --- | --- | --- |
| Level aktivitas (`ga_status`) | Warna dan teks bilah judul, suasana presenter, kilau kawah | Persis seperti MAGMA; tidak dihitung ulang |
| `visual.deskripsi`, kalimat tentang asap/kolom abu | Tinggi kolom asap di grafik (misalnya "50–200 m dari puncak") | Hanya bila angka tertulis; "tidak teramati" digambar tanpa asap; angka "di atas permukaan laut" diabaikan |
| `klimatologi.deskripsi` | Langit: cerah, berawan, berkabut, hujan | Prioritas hujan, kabut, berawan, cerah |
| `klimatologi.deskripsi`, kalimat "angin ... ke arah X" | Kompas arah angin | Arah pertama yang disebut |
| `gempa.deskripsi` | Seismograf: jumlah gempa vulkanik dan jenis terbanyak | Gempa tektonik dan getaran banjir tidak dihitung |
| Magnitudo, kedalaman, potensi tsunami (kajian gempa) | Adegan gempa: riak episentrum, penanda kedalaman, label tsunami | Label tsunami hanya bila datanya ada |

Suasana presenter: level 1 tenang; level 2 waspada; level 3 serius; level 4 atau level 3 dengan asap teramati prihatin. Untuk gempa: M ≥ 6 atau berpotensi tsunami prihatin, M ≥ 5 serius, M ≥ 4 waspada.

Latar selalu memuat label **ILUSTRASI GRAFIS**. Kolom asap dan seismograf menggambarkan angka dari laporan, bukan citra kamera atau data seismik mentah.

## Gerak presenter

`frontend/src/components/presenter/presenterRig.ts` menggerakkan rig avatar (72 *morph target* dan tulang tubuh) secara prosedural:

- **Bibir**: dari gelombang suara yang sebenarnya diputar (kenyaringan dan titik berat spektrum), bukan gerakan acak. Bunyi bulat memunculkan bentuk O/U, bunyi lebar A, bunyi tipis E/I, dan desis S memunculkan gigi rapat. Bila hanya suara browser yang tersedia, dipakai kurva kenyaringan sederhana.
- **Mata dan alis**: berkedip tidak teratur (kadang dua kali), tatapan bergeser halus dan mendahului kepala, sesekali melirik ke meja seperti membaca catatan, alis naik pada penekanan kata, ekspresi dasar mengikuti suasana berita, dan senyum sedikit lebih hangat di awal siaran untuk berita yang tenang.
- **Kepala dan badan**: setiap frasa (setelah jeda bicara) memilih sikap baru (menoleh, miring, bahu berputar sedikit). Gerak memakai pegas yang teredam penuh sehingga mulus tanpa memantul, dan animasi digambar hingga sekitar 60 gambar per detik saat presenter bicara. Ditambah anggukan pada penekanan, bahu terangkat sedikit, napas, perpindahan berat badan tiap beberapa detik, dan condong ke depan pada berita serius. Kamera juga bergeser sangat halus.
- **Susunan studio**: presenter duduk di balik meja siaran (meja 3D dengan garis tepi biru redup) di sisi kanan bingkai, bilah judul dan grafik di kiri. Meja menutupi tubuh bagian bawah sehingga yang terlihat adalah kepala, dada, lengan, dan tangan, seperti presenter berita TV.
- **Tangan**: kedua tangan bertumpu simetris di dekat meja, saling berdekatan dengan jari melengkung longgar dan telapak menghadap ke dalam. Gestur dibuat jarang (sekitar tiap 8–14 detik) dan kecil: satu tangan terangkat sedikit dengan pergelangan berputar lalu kembali. Tidak ada lengan yang terulur atau masuk ke balik badan. Tangan juga bergerak sangat halus terus-menerus supaya tidak membeku.
- **Keterbacaan lengan**: atasan avatar aslinya hampir hitam dan menyatu dengan latar, sehingga lengan tampak hilang. Atasan diberi nuansa biru (lewat `emissive` pada material `Wolf3D_Outfit_Top`) dan ditambah lampu pinggir serta lampu pengisi supaya siluet lengan terbaca.
- **Aksesibilitas**: bila "kurangi gerakan" aktif, gerak kepala, badan, dan tangan diperkecil dan frekuensi gambar diturunkan.

## Suara

Lihat [panduan-voicestudio.md](panduan-voicestudio.md). Singkatnya: teks dinormalisasi (angka, satuan, tanggal, singkatan dibaca seperti orang bicara), disintesis per kalimat, lalu diolah (potong hening di tepi, *fade*, jeda berdesis halus alih-alih hening digital, penyamaan kenyaringan sekitar −17 dBFS RMS, pembatas lembut).

## Keterbatasan

- Gerak dirancang dan diperiksa lewat tangkapan layar dan pengukuran, tetapi kenyamanan melihatnya dan kealamian suara perlu dinilai langsung oleh manusia.
- Sinkronisasi bibir memakai perkiraan dari spektrum, bukan pengenalan fonem, sehingga tidak sama persis dengan setiap huruf.
- Subtitle berpindah berdasarkan panjang teks, jadi bisa bergeser sedikit pada kalimat berisi banyak angka.
- Model 3D avatar (`frontend/public/models/presenter.glb`) berasal dari Ready Player Me. Sebelum pengumpulan, pastikan hak penggunaan dan redistribusinya jelas, atau ganti dengan avatar yang lisensinya terbuka (lihat catatan di `docs/magma-compliance.md`).
- Gestur tangan berupa pose dasar dan satu variasi (mengangkat dan membuka telapak); jari hanya melengkung atau membuka, belum ada gestur jari khusus seperti menunjuk.
