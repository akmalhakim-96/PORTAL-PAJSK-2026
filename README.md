# Portal Dokumen PAJSK 2026 — Sekolah Tinta

Parent isi No. IC anak, kemudian semak dan muat turun dokumen PAJSK (PDF).

- **Paparan:** `index.html` di GitHub Pages
- **Enjin:** `apps-script/Code.gs` di Google Apps Script. Ia membaca folder PAJSK di Drive, dan folder itu kekal private.

> ⚠️ Jangan muat naik PDF atau data murid ke repo ini. Repo ini public.

## Langkah setup

### A. Apps Script
1. Buka https://script.google.com, kemudian tekan **New project**.
2. Padam kod contoh, lalu tampal isi `apps-script/Code.gs`.
3. Tukar `TAMPAL_FOLDER_ID_DI_SINI` kepada Folder ID folder induk PAJSK.
4. Pilih fungsi `ujiCarian` dan tekan **Run**. Benarkan akses Drive apabila diminta.
5. Tekan **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Salin **Web app URL** (yang berakhir dengan `/exec`).

### B. GitHub
1. Dalam `index.html`, tukar `TAMPAL_LINK_APPS_SCRIPT_DI_SINI` kepada URL `/exec` tadi.
2. Pergi ke **Settings → Pages → Branch: main / root → Save**.
3. Link portal: `https://pajsk2026.kokurikulum.sekolahtinta.my/`
   (DNS Hostinger: rekod CNAME `pajsk2026.kokurikulum` (domain sekolahtinta.my) → `akmalhakim-96.github.io`)

### Gambar
- `foto-sir-akmal.jpg`: foto dalam kad bantuan
- `logo.png`: logo di bahagian atas
- `hero-bg.webp`: gambar bangunan sekolah sebagai latar bahagian atas

Untuk menukar gambar, ganti fail dengan nama yang sama.

## Nama fail PDF
Nama fail mesti mengandungi No. IC murid (12 digit), dengan atau tanpa sengkang, contohnya `150312101234.pdf`, `150312-10-1234.pdf` atau `150312101234 AHMAD ALI.pdf`. Letak dalam folder kelas, dan nama folder akan dipaparkan sebagai "Kelas".

Enjin menyenaraikan semua PDF sekali dan menyimpan senarai itu dalam cache selama 10 minit, supaya carian pantas. Fail baharu dikesan sendiri dalam masa lebih kurang 1 minit, tanpa perlu deploy semula.

Jalankan `ujiCarian` dari editor Apps Script untuk melihat bilangan PDF bagi setiap kelas, dan senarai PDF yang tiada No. IC pada nama fail.
