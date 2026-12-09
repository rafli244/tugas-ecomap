# EcoMap Pekanbaru

WebGIS rekomendasi wilayah prioritas penambahan TPS berdasarkan konsentrasi titik sampah, jarak TPS eksisting, dan kedekatan dengan jalan utama. Project SIG mahasiswa semester 5, presentasi 6 Januari 2027.

## Menjalankan di Windows / VS Code

1. Ekstrak ZIP, lalu buka folder `EcoMap-Pekanbaru` di VS Code atau Codex.
2. Pastikan Node.js (20 atau lebih baru) dan npm sudah tersedia.
3. Jalankan terminal pada folder yang memiliki `package.json`:

```sh
npm ci
npm run dev
```

4. Buka alamat yang ditampilkan Vite (biasanya http://127.0.0.1:5173).
   Jangan membuka `index.html` dengan klik ganda. Sumber data dibaca melalui server lokal.

Perintah lain:

```sh
npm test          # pengujian modul analisis
npm run analyze   # ekspor CSV, GeoJSON, ringkasan hasil awal ke docs/
npm run build     # produksi ke dist/
npm run preview   # uji hasil build secara lokal
```

Browser membutuhkan akses internet untuk peta dasar OpenStreetMap; data survei, jalan, buffer, dan perhitungan tersimpan lokal. Jika tile OSM tidak tersedia, layer vektor tetap dapat terlihat pada latar kosong.

## Dataset

- `public/data/survey(1).json`: file survei EsriJSON asli, EPSG:4326, 28 titik. 5 TPS, 6 TPS-IL, 16 Sampah, 1 belum terklasifikasi.
- `public/data/export.geojson`: file asli Overpass Turbo/OpenStreetMap, 679 LineString: 62 trunk, 418 primary, 199 secondary. Timestamp export: 2026-11-18T06:44:05Z. © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright).
- Identitas unik survei adalah OID; nama yang sama tidak dihapus. Kategori TPS-IL dan Sampah dianggap titik permasalahan sampah untuk skenario ini; status ilegal dan legal harus dikonfirmasi. Titik belum terklasifikasi tetap tersedia di peta, tidak masuk analisis.
- Inventaris TPS terbatas pada survei ini; hasil tidak mewakili seluruh TPS Kota Pekanbaru.

## Analisis

1. Density count: jumlah titik TPS-IL dan Sampah (22) dalam radius 1.000 m dari tiap titik acuan, termasuk dirinya. Tinggi >= 5, sedang 3–4, rendah 1–2 pada parameter default. Ini bukan raster KDE.
2. TPS proximity: jarak Haversine ke TPS eksisting terdekat. Buffer 1.000 m (di luar jika > 1.000 m). Poligon visual menggunakan Turf.js.
3. Road proximity: proyeksi equirectangular lokal dalam meter, lalu jarak titik ke setiap segmen LineString terdekat. Area studi dekat ekuator, pendekatan lokal memadai untuk skenario awal. Buffer jalan 300 m; segmen yang berbeda tetap disimpan. Kedekatan geometri bukan pengukuran perjalanan melalui jaringan.
4. Overlay berbasis titik: gabungkan ketiga hasil dengan uji boolean. Prioritas tinggi jika semua 3 terpenuhi, sedang jika 2, rendah jika 0–1. Simbol lingkar menunjukkan titik acuan kajian, bukan lokasi yang sudah layak dibangun. Beberapa titik dapat merujuk wilayah yang sama. Tidak mengasumsikan TPS harus didirikan di badan jalan.

Parameter dapat diubah pada halaman Analisis; semua statistik, kategori, layer kepadatan/hasil, buffer, dan tabel mengikuti hasil perhitungan terbaru. File hasil ekspor lewat `npm run analyze` menggunakan parameter default; CSV dari website menggunakan parameter aktif.

## Hasil default

| Indikator | Jumlah |
|---|---:|
| Titik yang dianalisis | 22 |
| Prioritas tinggi | 8 |
| Prioritas sedang | 11 |
| Prioritas rendah | 3 |
| Dalam jangkauan TPS | 2 |
| Di luar jangkauan TPS | 20 |
| Dekat jalan utama | 21 |
| Kepadatan tinggi | 8 |

OID prioritas tinggi: 18, 20, 21, 22, 23, 24, 25, 26. Lihat `docs/hasil-analisis.csv` dan `docs/hasil-analisis.geojson` untuk rincian.

## Struktur

- `src/data.js`: validasi, klasifikasi, konversi EsriJSON.
- `src/analysis.js`: jarak, kepadatan, buffer, klasifikasi.
- `src/map.js`: OpenLayers, layer vektor, popup, pencarian, filter.
- `src/main.js`: navigasi, dashboard, parameter, rekomendasi, ekspor CSV.
- `src/style.css`: UI responsif.
- `tests/analysis.test.js`: pengujian otomatis modul.
- `scripts/export-results.js`: ekspor hasil default untuk laporan.
- `docs/`: hasil analisis, draft laporan dan prompt lanjutan Codex.

## Ketentuan dosen

| Ketentuan | Implementasi |
|---|---|
| OpenLayers | Peta interaktif + basemap OSM |
| Filter kategori | Checkbox sembilan layer, filter kelas jalan dan prioritas |
| Home | Profil dan tujuan, peta terpisah |
| Visualisasi | Warna, ukuran titik density, lingkar prioritas, buffer |
| Minimal 3 layer | 9 layer vektor |
| Analisis spasial | Density count, buffer, proximity, overlay |
| Database | Opsional; belum diterapkan agar versi utama mudah dijalankan |
| Laporan BAB I–IV | Draft di docs/LAPORAN_DRAFT.md; lengkapi tangkapan layar hasil pengujian di komputer |

## Status pengujian

Pengujian ulang 20 November 2026: 11 unit/regression test lulus, build produksi dan ekspor analisis berhasil. Home, Dashboard, Peta, Analisis dan Rekomendasi telah diuji di browser, termasuk sembilan checkbox layer, buffer 679 jalan, kontrol basemap, filter kelas jalan/prioritas, popup, pencarian OID, zoom, fit extent, fullscreen, transparansi, empat parameter, reset dan CSV skenario aktif. Responsif diuji pada lebar 390 px. Lihat `docs/PENGUJIAN.md` dan screenshot aktual di `outputs/screenshots/`.

Filter kelas jalan berlaku pada garis dan buffer tampilan; analisis tetap memakai seluruh jalan utama. Popup ditutup saat filter/hasil berubah. Kontrol basemap tersedia di luar sembilan layer vektor. Build masih memiliki peringatan ukuran bundle, tetapi berhasil dan telah dibuka melalui preview produksi.
