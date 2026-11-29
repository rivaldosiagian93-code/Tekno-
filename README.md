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

## Deploy ke Render

`render.yaml` menyiapkan web service dan PostgreSQL gratis, lalu menghubungkan `DATABASE_URL` secara otomatis. Di Render, hubungkan repository `rivaldosiagian93-code/Tekno-` dan buat Blueprint dari `render.yaml`. Setelah deploy berhasil, gunakan URL `*.onrender.com` sebagai situs utama: halaman dan API berada pada origin yang sama, sehingga login dan cookie sesi dapat bekerja.

Paket gratis Render memiliki batasan: web service dapat tidur saat tidak aktif dan PostgreSQL gratis memiliki masa berlaku/batas paket. Ini cocok untuk uji coba, bukan jaminan layanan 24/7 atau penyimpanan permanen. Periksa kebijakan dan masa berlaku yang ditampilkan Render sebelum mengandalkan data produksi. GitHub Pages hanya menerbitkan versi statis; fitur akun dan database tersedia di URL Render.