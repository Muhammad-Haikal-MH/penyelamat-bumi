# Titik acuan administrasi Indonesia

`id_regency_centroids.json` diturunkan dari 514 poligon kabupaten/kota di [Indonesia-GeoJSON](https://github.com/AlfianAliM/Indonesia-GeoJSON) (sumber Laravel Nusa / Peta Nusa, lisensi MIT, referensi Kepmendagri 300.2.2-2138 Tahun 2025). Titik dihitung dari centroid cincin luar terbesar; bila centroid berada di luar poligon, titik pada cincin digunakan. Ini titik acuan untuk label wilayah, bukan batas atau sebaran intensitas gempa. Nama wilayah ambigu tidak diberi koordinat.

Sumber intensitas MMI tetap teks `Dirasakan` dari BMKG. Kecocokan nama kabupaten/kota dan sumber koordinat ditampilkan terpisah di UI.
