# AgriMatch

## GitHub Pages

Antarmuka statis diterapkan otomatis ke GitHub Pages dari branch `main` melalui GitHub Actions. URL publik:

`https://rivaldosiagian93-code.github.io/Tekno-/`

GitHub Pages menyajikan situs tanpa bergantung pada laptop. Fitur akun, katalog pemasok, pesan, dan pesanan memerlukan konfigurasi database Supabase seperti dijelaskan di bawah; tanpa konfigurasi, hanya antarmuka katalog statis yang tersedia.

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

## Hosting gratis: GitHub Pages dan Supabase

Ini jalur yang disarankan jika Render meminta verifikasi kartu. GitHub Pages meng-host antarmuka dan Supabase menyediakan database PostgreSQL, autentikasi, serta API. Paket Free Supabase berbiaya $0 dalam batas kuotanya; proyek dapat dijeda setelah satu minggu tidak aktif, jadi ini bukan jaminan server selalu aktif.

1. Buat proyek Supabase pada paket Free.
2. Buka **SQL Editor** dan jalankan berurutan `supabase/migrations/0001_init.sql` lalu `supabase/migrations/0002_order_status_workflow.sql`. Jika proyek sudah menjalankan migrasi pertama, jalankan hanya migrasi kedua.
3. Dari **Project Settings → API**, salin Project URL dan publishable/anon key.
4. Di GitHub, buka **Settings → Secrets and variables → Actions**, lalu buat repository secrets `AGRIMATCH_SUPABASE_URL` dan `AGRIMATCH_SUPABASE_ANON_KEY`.
5. Jalankan workflow **Deploy AgriMatch to GitHub Pages** dari **Actions** (atau push commit baru). Setelah berhasil, akun dan pesanan tersedia di URL GitHub Pages di atas.

Key yang dipakai browser adalah publishable/anon key dan memang akan terlihat oleh pengunjung situs. Kebijakan Row Level Security membatasi akses. Jangan pernah memakai atau mengunggah `service_role` key. Jangan kirim password atau key privat lewat chat.

Alur transaksi: pembeli membuat pesanan, pemasok mengonfirmasi (stok dikurangi), lalu pembeli menandai selesai setelah menerima barang. Pembayaran dan pengiriman disepakati langsung dengan pemasok; tidak ada pemrosesan pembayaran online. Produk demo tidak dapat dipesan—pemasok perlu membuat akun dan menerbitkan produk terlebih dahulu.

## Alternatif: Render Blueprint

`render.yaml` menyiapkan web service Node.js dan database PostgreSQL untuk Blueprint. Hubungkan repository `rivaldosiagian93-code/Tekno-` ke Render, buat Blueprint dari `render.yaml`, lalu tunggu sampai health check `/healthz` berhasil. Render akan memberikan URL `*.onrender.com`.

Blueprint menggunakan paket gratis, tetapi dashboard Render meminta verifikasi identitas dengan kartu sebelum membuat layanan. Jika memilih Render, selesaikan verifikasi sendiri di akun Render; jangan kirim data kartu melalui chat. Layanan gratis dapat tidur saat tidak aktif dan database gratis memiliki batas, jadi paket ini juga tidak menjamin ketersediaan 24/7.
