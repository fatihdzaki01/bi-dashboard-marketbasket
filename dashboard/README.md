# Market Basket Analysis Dashboard (Online Retail II)

Dashboard Business Intelligence untuk analisis keranjang belanja (*Market Basket Analysis*) pada dataset **Online Retail II** menggunakan **Next.js (App Router) + React + TypeScript + Tailwind CSS + Apache ECharts**, dengan pipeline pemrosesan data Python (`pandas` & `mlxtend`).

## Struktur Halaman
1. **Halaman 1 — Business Overview:** 6 KPI (termasuk pelanggan unik) dengan delta YoY / periode sebelumnya, filter bulan & negara yang berlaku untuk **semua** grafik (tren, heatmap hari × jam, top 10 negara, top 15 produk, distribusi ukuran keranjang), serta ringkasan insight yang dihitung ulang dari filter.
2. **Halaman 2 — Analytics & Insights (MBA):** Slider interaktif `Min Support`, `Min Confidence`, `Min Lift`, scatter plot *Support vs Confidence*, top 12 rules berdasarkan *Lift*, *Network Graph* interaktif & *Lift Matrix Heatmap*, analisis sensitivitas `min_support`, tema kata kunci produk, simulator bundling *"Sering Dibeli Bersama"*, **panel Dampak Bisnis** (estimasi tambahan omzet cross-selling + prioritas tindakan), **panel Perbandingan Segmen** (UK Q4 vs Jan–Sep dan UK vs Non-UK), **panel Validasi Temporal** (rules ditambang dari Des 2009–Des 2010, diuji pada 2011), tabel rules lengkap + ekspor CSV, dan rekomendasi bisnis.
3. **Modal Data Cleaning & Metode:** Ringkasan 6 tahap pembersihan data (`1.067.371 → 1.003.214` baris) serta validasi kesamaan hasil & benchmark waktu **Apriori vs FP-Growth**.

## Cara Menjalankan
```bash
npm install
npm run dev
```
Buka `http://localhost:3000`.

### Memperbarui Data JSON dari CSV
Pastikan `online_retail_II.csv` berada di folder induk (`../online_retail_II.csv`), lalu jalankan:
```bash
npm run data
```
### Build Statis (Siap Deploy ke Vercel / Netlify)
```bash
npm run typecheck
npm run build
```

## Sumber Data
Dataset: [Online Retail II](https://archive.ics.uci.edu/dataset/502/online+retail+ii) (UCI Machine Learning Repository). File mentah (`online_retail_II.csv`, ±90 MB) tidak disertakan di repo ini; hasil olahan yang dipakai dashboard sudah ada di `public/data/*.json`. Untuk membangun ulang, letakkan CSV di folder induk dashboard lalu jalankan `npm run data`.
