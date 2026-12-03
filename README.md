# AgriMatch

## GitHub Pages

Versi antarmuka statis diterapkan otomatis ke GitHub Pages dari branch `main` melalui GitHub Actions. Setelah deployment aktif, URL publik memakai format:

`https://rivaldosiagian93-code.github.io/Tekno-/`

Website katalog hasil panen lokal dengan antarmuka responsif. Struktur halaman dan styling dibangun oleh JavaScript; tidak ada berkas `.html` di proyek.

## Menjalankan

Gunakan Node.js 22 atau lebih baru dan siapkan database PostgreSQL (misalnya Supabase atau Neon). Atur `DATABASE_URL` ke connection string database tersebut sebelum menjalankan server:

```powershell
npm install
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require"
npm start
```

Buka `http://127.0.0.1:8000`.

Tabel akun, sesi, katalog, pesanan, dan pesan dibuat otomatis saat server dimulai. Jangan masukkan connection string ke Git; gunakan environment variable. Form daftar membuat akun pembeli atau pemasok, dan login menggunakan email serta kata sandi. Kata sandi disimpan sebagai hash scrypt, bukan teks biasa; sesi menggunakan cookie HttpOnly dengan masa berlaku tujuh hari.

## Fitur

- Beranda marketplace responsif dengan kategori, produk unggulan, cara kerja, dan informasi untuk petani.
- Pencarian dan filter pasokan berdasarkan nama, lokasi, dan kategori.
- Detail produk serta formulir permintaan pasokan.
- Pendaftaran dan login akun pembeli/pemasok tersimpan di PostgreSQL.
- Katalog dapat dibuka tanpa akun; halaman pesanan memerlukan login dan dasbor memerlukan akun pemasok.
- Produk, pesanan, dan pesan disimpan di PostgreSQL dan dibagikan antar akun sesuai hak akses.
- Alur pesanan: pembeli membuat permintaan, pemasok mengonfirmasi, lalu pembeli menandai selesai setelah menerima barang.
- Pembayaran dan pengiriman disepakati langsung; website belum memproses pembayaran online.

UI dan interaksi ada di `app.js`; API akun dan server ada di `server.js`; koneksi, skema, dan operasi database ada di `database.js`. Endpoint `/healthz` juga memeriksa koneksi database.

## Deploy ke Render tanpa bergantung pada laptop

`render.yaml` menyiapkan web service Node.js dan database PostgreSQL untuk Blueprint. Hubungkan repository `rivaldosiagian93-code/Tekno-` ke Render, buat Blueprint dari `render.yaml`, lalu tunggu sampai health check `/healthz` berhasil. Render akan memberikan URL `*.onrender.com`; jalankan situs melalui URL tersebut, bukan melalui Cloudflare Quick Tunnel.

Blueprint saat ini menggunakan paket gratis. Situs tidak memerlukan laptop untuk berjalan di cloud, tetapi layanan gratis dapat tidur saat tidak aktif dan database gratis memiliki batas serta tidak menjamin ketersediaan 24/7. Untuk layanan yang selalu aktif, paket hosting/database berbayar diperlukan. Jika Render meminta verifikasi billing, selesaikan langsung di akun Render; jangan kirim data kartu melalui chat.

## Alternatif: GitHub Pages dan Supabase

GitHub Pages menyajikan antarmuka statis, sedangkan Supabase menyediakan PostgreSQL, autentikasi, dan API data. Untuk proyek baru, jalankan berurutan `supabase/migrations/0001_init.sql` dan `supabase/migrations/0002_order_status_workflow.sql` melalui SQL Editor Supabase. Jika proyek sudah menjalankan migrasi `0001_init.sql`, jalankan hanya migrasi `0002_order_status_workflow.sql`.

Di `index.html`, isi `window.__AGRIMATCH_SUPABASE_URL__` dan `window.__AGRIMATCH_SUPABASE_ANON_KEY__` dari Project Settings → API. Publishable/anon key memang digunakan di browser; jangan pernah memasukkan `service_role` key. Kebijakan Row Level Security pada migrasi membatasi akses data pengguna.

Setelah perubahan dipush ke branch `main`, GitHub Actions menerbitkan situs. Jangan masukkan `service_role` key ke `index.html`. Paket gratis Supabase dapat menjeda proyek yang tidak aktif dan tidak menjamin ketersediaan 24/7.