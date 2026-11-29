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

UI dan interaksi ada di `app.js`; API akun dan server ada di `server.js`; koneksi, skema, dan operasi database ada di `database.js`. Endpoint `/healthz` juga memeriksa koneksi database.

## Deploy ke GitHub Pages dan Supabase

GitHub Pages menyajikan antarmuka statis, sedangkan Supabase menyediakan PostgreSQL, autentikasi, dan API data. Buat proyek Supabase Free, lalu jalankan `supabase/migrations/0001_init.sql` satu kali melalui SQL Editor Supabase.

Di `index.html`, isi `window.__AGRIMATCH_SUPABASE_URL__` dan `window.__AGRIMATCH_SUPABASE_ANON_KEY__` dari Project Settings → API. Publishable/anon key memang digunakan di browser; jangan pernah memasukkan `service_role` key. Kebijakan Row Level Security pada migrasi membatasi akses data pengguna.

Setelah perubahan dipush ke branch `main`, GitHub Actions menerbitkan situs. Supabase Free mencakup database 500 MB dan dapat menjeda proyek setelah seminggu tidak aktif; batas ini tidak menjamin ketersediaan 24/7 atau penyimpanan produksi jangka panjang.