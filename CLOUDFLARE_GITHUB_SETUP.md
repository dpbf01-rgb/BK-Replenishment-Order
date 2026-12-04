# Panduan Deployment GitHub & Cloudflare

File `index.html` dipertahankan sesuai berkas sumber, sementara konfigurasi build dan file pendukung diperbarui agar berjalan lancar di **GitHub Actions / GitHub Pages** dan **Cloudflare Workers & Pages**.

## File Pendukung Baru & Diperbarui
* `package.json` — Menyesuaikan versi `vite` (`^6.3.5`) dan `typescript` (`~5.8.3`) agar proses `npm run build` tidak gagal pada bundler Rolldown (`Getter/Setter`).
* `tsconfig.json` — Mengaktifkan `useDefineForClassFields: true` agar kompatibel dengan transpiler modern.
* `wrangler.jsonc` — Konfigurasi deployment Cloudflare (`assets.directory = "./dist"` dan SPA fallback).
* `_headers` & `public/_headers` — Header keamanan dan cache untuk aset statis serta bundle `/assets/*`.
* `.github/workflows/deploy.yml` — Alur build otomatis dan publikasi ke GitHub Pages.

## Pengaturan di Cloudflare Workers & Pages
1. **Build command:** `npm install && npm run build`
2. **Build output directory:** `dist`
3. **Environment variable:** `NODE_VERSION` = `20`
