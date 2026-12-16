# Market Basket Analysis: Online Retail II

Proyek Akhir **Business Intelligence 2026** (Proyek 2: Analisis Data & Dashboard BI).
Topik: **Market Basket Analysis**, yaitu menemukan produk yang sering dibeli bersama untuk strategi bundling, cross-selling, dan penataan katalog.

- **Dashboard:** _(isi dengan tautan Vercel/Netlify setelah deploy)_
- **Notebook analisis:** [`market_basket_analysis.ipynb`](market_basket_analysis.ipynb)
- **Kode dashboard:** [`dashboard/`](dashboard/)

## Dataset

| | |
|---|---|
| Sumber | [Online Retail II, UCI Machine Learning Repository](https://archive.ics.uci.edu/dataset/502/online+retail+ii) |
| Isi | Transaksi toko online ritel di Inggris (banyak pelanggan grosir), 1 Des 2009 – 9 Des 2011 |
| Ukuran mentah | 1.067.371 baris × 8 kolom |
| Variabel penting | `Invoice`, `StockCode`, `Description`, `Quantity`, `InvoiceDate`, `Price`, `Customer ID`, `Country` |
| Setelah dibersihkan | 1.003.214 baris, 39.516 invoice, 5.852 pelanggan teridentifikasi, 43 negara |

Data mentah (`online_retail_II.csv`, ±90 MB) **tidak disimpan di repo ini**. Unduh dari tautan UCI di atas lalu letakkan di folder yang sama dengan README ini. Versi hasil pembersihan tersedia di [`online_retail_II_clean.csv`](online_retail_II_clean.csv).

### Pembersihan data (6 tahap)
1. Hapus baris duplikat persis
2. Hapus invoice pembatalan (awalan `C`) dan non-numerik
3. Hapus `Quantity <= 0` dan `Price <= 0`
4. Hapus `Description` kosong
5. Hapus `StockCode` non-produk (ongkir, biaya bank, penyesuaian manual, dll.)
6. Standarisasi nama produk berdasarkan `StockCode`

`Customer ID` yang kosong (±7,4% invoice) dipertahankan karena analisis keranjang bekerja per invoice.

## Metode

- **Algoritma:** FP-Growth (hasilnya divalidasi identik dengan Apriori dan lebih cepat).
- **Cakupan utama:** United Kingdom (±91,6% invoice), dengan opsi Semua Negara.
- **Unit analisis:** invoice dengan minimal 2 produk berbeda.
- **Metrik:** support, confidence, lift, leverage, conviction.
- **Ambang default:** support ≥ 1,5%, confidence ≥ 50%, lift ≥ 1,2.
- **Analisis tambahan:** sensitivitas `min_support`, perbandingan segmen (Q4 vs Jan–Sep dan UK vs Non-UK), validasi temporal (rules ditambang dari Des 2009–Des 2010, diuji pada 2011).

## Dashboard

Dibangun dengan Next.js, React, TypeScript, Tailwind CSS, dan Apache ECharts. Seluruh data dibaca dari file JSON statis di `dashboard/public/data/`, tanpa server database.

**Halaman 1: Business Overview.** Kondisi bisnis secara umum.
- 6 KPI (pendapatan, transaksi, pelanggan unik, AOV, isi keranjang, unit) dengan pembanding YoY atau periode sebelumnya
- Filter rentang bulan dan negara yang berlaku untuk semua grafik
- Tren bulanan, heatmap hari × jam, 10 negara teratas, 15 produk teratas, distribusi ukuran keranjang

**Halaman 2: Analytics & Insights.** Pola yang ditemukan dan keputusan yang diambil.
- Slider interaktif min support, confidence, dan lift, plus tabel rules lengkap dengan ekspor CSV
- Peta rules, 12 rules lift tertinggi, network graph, heatmap lift
- Simulator bundling "Sering Dibeli Bersama"
- Estimasi dampak bisnis cross-selling beserta prioritas tindakan
- Perbandingan segmen dan validasi temporal
- Rekomendasi bisnis

### Menjalankan dashboard

Butuh Node.js 18.18 atau lebih baru (disyaratkan Next.js 15).

```bash
cd dashboard
npm install
npm run dev
```

Buka http://localhost:3000.

### Membangun ulang data JSON dari CSV

Pipeline Python membaca `online_retail_II.csv` dan menulis ulang `online_retail_II_clean.csv`, `association_rules_uk.csv`, serta semua file di `dashboard/public/data/`.

```bash
# dari folder market basket/ (folder ini)
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install pandas numpy mlxtend

cd dashboard
npm run data
```

Skrip `npm run data` memakai `../.venv/bin/python`. Di Windows, jalankan `python pipeline/build_mba_data.py` langsung dari folder `dashboard`.

### Build statis dan deploy

```bash
cd dashboard
npm run typecheck
npm run build
```

Hasilnya ada di `dashboard/out/` (situs statis). Saat deploy ke Vercel atau Netlify, set **Root Directory** ke `dashboard`.

## Struktur folder

```
market basket/
├── README.md
├── market_basket_analysis.ipynb      # analisis lengkap (EDA, cleaning, FP-Growth, interpretasi)
├── online_retail_II_clean.csv        # dataset hasil pengolahan
├── association_rules_uk.csv          # rules UK dengan ambang default
└── dashboard/
    ├── pipeline/build_mba_data.py    # cleaning + mining + ekspor JSON
    ├── public/data/*.json            # data yang dibaca dashboard
    └── src/
        ├── app/                      # entry Next.js
        ├── components/               # halaman, panel, dan grafik
        └── lib/                      # tipe data, format, agregasi
```

## Referensi

- Chen, D. (2019). *Online Retail II* [Dataset]. UCI Machine Learning Repository.
- Agrawal, R. & Srikant, R. (1994). Fast Algorithms for Mining Association Rules. *VLDB*.
- Han, J., Pei, J. & Yin, Y. (2000). Mining Frequent Patterns without Candidate Generation. *SIGMOD*.
- Raschka, S. (2018). MLxtend: Providing machine learning and data science utilities and extensions to Python's scientific computing stack. *JOSS*.
