# BK Replenishment Order

Aplikasi web **BK Replenishment Order** untuk pengelolaan permintaan barang 77 gerai Batik Keris dengan sinkronisasi Excel bulanan dan Google Sheets.

## Struktur Proyek
- `src/` — Kode sumber React + TypeScript + Tailwind CSS (master data toko & produk, kriptografi SHA-256, utilitas Excel SheetJS).
- `public/Code.gs` — Skrip **Google Apps Script Web App** untuk arsip Google Sheets bulanan otomatis setiap tanggal 1 (1 Toko = 1 Sheet + Rekap Gabungan + Database PIN).
- `public/_headers` — Header keamanan & caching aset statis untuk **Cloudflare Pages**.
- `.github/workflows/deploy.yml` — Workflow GitHub Actions untuk build dan deploy otomatis ke **GitHub Pages**.
- `.nvmrc` — Versi Node.js (`20`) untuk build di Cloudflare Pages & GitHub Actions.

## Cara Menjalankan di Lokal
```bash
npm install
npm run dev
```

## Setup GitHub & GitHub Pages
1. Buat repository baru di GitHub (misalnya `bk-replenishment-order`).
2. Ekstrak file ZIP proyek lalu push ke branch `main`:
   ```bash
   git init
   git add .
   git commit -m "Initial commit BK Replenishment Order"
   git branch -M main
   git remote add origin https://github.com/<username-github>/bk-replenishment-order.git
   git push -u origin main
   ```
3. Buka **Settings → Pages** di repository GitHub Anda, ubah **Source** menjadi **GitHub Actions**.
4. Workflow `.github/workflows/deploy.yml` otomatis menjalankan `npm run build` dan memublikasikan folder `dist/` ke URL GitHub Pages.

## Setup Cloudflare Pages (Alternatif / Rekomendasi Custom Domain)
1. Login ke **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Pilih repository GitHub `bk-replenishment-order`.
3. Isi konfigurasi build:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Klik **Save and Deploy**. Setiap kali Anda `git push` ke GitHub, Cloudflare Pages akan otomatis membangun ulang dan mengaktifkan SSL HTTPS serta CDN global.

## Setup Cloudflare DNS di Depan GitHub Pages (Jika Pakai Domain Sendiri)
1. Di Cloudflare **DNS → Records**, tambahkan `CNAME` (misal `ro` atau `@`) mengarah ke `<username-github>.github.io` dengan **Proxy status: Proxied**.
2. Di menu **SSL/TLS → Overview**, pilih mode **Full (strict)**.
3. Masukkan domain tersebut pada **GitHub Repository → Settings → Pages → Custom domain**.

## Mengaktifkan Integrasi Google Sheets (`Code.gs`)
1. Buka Google Drive → **New → More → Google Apps Script**.
2. Salin seluruh isi `public/Code.gs` ke editor Apps Script.
3. Jalankan fungsi `setupMonthlyRotationTrigger` satu kali untuk mengaktifkan rotasi arsip bulanan otomatis setiap tanggal 1 pukul 00:05.
4. Klik **Deploy → New deployment → Web app** (**Execute as: Me**, **Who has access: Anyone**).
5. Salin URL Web App (`/exec`) dan simpan di aplikasi pada **Login Admin → Integrasi Google Sheets**.
