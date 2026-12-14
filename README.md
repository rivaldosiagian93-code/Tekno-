# AgriMatch

AgriMatch adalah marketplace digital hasil bumi Kabupaten Toba yang menghubungkan petani atau pemasok dengan pembeli, rumah makan, katering, dan UMKM kuliner.

## Website Publik

Versi website yang dideploy:

- Vercel: `https://agrimatchtekno.vercel.app/`
- GitHub Pages: `https://rivaldosiagian93-code.github.io/Tekno-/`

Website berbasis Vercel dapat dibuka dari perangkat mana pun tanpa menjalankan laptop pengembang. Semua perubahan yang dipush ke branch deployment Vercel dapat dipublikasikan melalui proses deployment otomatis.

## Pembaruan Terbaru

- Tambahan banner promo pelanggan setia dan kode voucher `LOYAL10`.
- Tambahan pencarian panen pada bagian hero beranda.
- Navigasi diperbarui menjadi **Beranda, Katalog, Pengaduan, dan Tentang Kami**.
- Tambahan tautan **Keranjang** pada header.
- Tambahan halaman **Keranjang** dan **Pengaduan Pelanggan**.
- Kategori diperluas menjadi Sayuran, Buah & Buahan, Bumbu & Rempah, Umbi-umbian, Kacang-kacangan, Biji-bijian, Hasil Olahan, dan Lainnya.
- Bagian cara kerja diperbarui untuk alur daftar, pilih atau keranjang, checkout, serta kuitansi digital.
- Komisi platform ditampilkan sebagai 5% per pesanan selesai.
- Tambahan bagian testimoni petani dan pelaku kuliner Toba.
- Footer diperbarui dengan kontak, kategori, akun, pesanan, dan pengaduan.
- Empat kartu produk unggulan disusun dalam satu baris pada desktop dengan gambar, harga, stok, lokasi, dan tombol pemasok yang lebih jelas.
- Judul dan cache asset diperbarui agar browser memuat tampilan terbaru.

## Fitur

- Beranda responsif dengan promo, pencarian, kategori, produk unggulan, cara kerja, testimoni, dan informasi pemasok.
- Empat produk unggulan pada desktop dan tata letak responsif pada perangkat kecil.
- Pencarian dan filter katalog berdasarkan nama, lokasi, kategori, harga, jumlah, dan tanggal tersedia.
- Detail produk, estimasi total pesanan, tombol hubungi pemasok, dan alur status pesanan.
- Keranjang belanja untuk menyimpan dan melihat produk pilihan.
- Halaman pengaduan dengan subjek, kategori, isi laporan, dan daftar pengaduan lokal.
- Pendaftaran dan login akun pembeli/pemasok.
- Dasbor pemasok untuk menambah atau mengubah produk dan mengelola pesanan.
- Pesan, riwayat pesanan, pembayaran simulasi, konfirmasi pemasok, dan penyelesaian pesanan.
- Peringatan mode demo agar pembayaran nyata atau pengiriman tidak tertukar dengan simulasi browser.
- Area admin baca-saja untuk memantau akun terdaftar, produk, pesanan pembeli/pemasok, dan nilai pesanan selesai.

Produk, pesanan, akun, dan pesan tersimpan dalam PostgreSQL melalui Node.js atau Supabase sesuai konfigurasi. Lingkungan produksi membutuhkan database aktif dan tidak menggunakan penyimpanan browser sebagai sumber data permanen.

## Menjalankan

Gunakan Node.js 22 atau lebih baru dan siapkan database PostgreSQL (misalnya Supabase atau Neon). Atur `DATABASE_URL` ke connection string database tersebut sebelum menjalankan server:

```powershell
npm install
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require"
$env:SUPER_ADMIN_EMAIL = "paldoganz776@gmail.com"
$env:SUPER_ADMIN_INITIAL_PASSWORD = "GANTI_DENGAN_PASSWORD_KUAT"
$env:BETTER_AUTH_SECRET = "GANTI_DENGAN_SECRET_ACAK"
npm start
```

Buka `http://127.0.0.1:8000`.

Untuk membuat akun Super Administrator pada PostgreSQL yang sudah tersedia:

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST:5432/DATABASE"
$env:SUPER_ADMIN_EMAIL = "paldoganz776@gmail.com"
$env:SUPER_ADMIN_INITIAL_PASSWORD = "<password-kuat-rahasia>"
npm run bootstrap:admin
```

Gunakan password tersebut sebagai rahasia environment variable. Jangan menaruh nilai password ke file `.env`, source code, atau commit Git.

Tabel akun, sesi, katalog, pesanan, dan pesan dibuat otomatis saat server dimulai. Jangan masukkan connection string ke Git; gunakan environment variable. Form daftar membuat akun pembeli atau pemasok, dan login menggunakan email serta kata sandi. Kata sandi disimpan sebagai hash scrypt, bukan teks biasa; sesi menggunakan cookie HttpOnly dengan masa berlaku tujuh hari.

UI dan interaksi ada di `app.js`; API akun dan server ada di `server.js`; koneksi, skema, dan operasi database ada di `database.js`. Endpoint `/healthz` juga memeriksa koneksi database.

Untuk menjalankan versi statis demo:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Kemudian buka `http://127.0.0.1:8000/?temporary=1`.

## Hosting gratis: GitHub Pages dan Supabase

Ini jalur yang disarankan jika Render meminta verifikasi kartu. GitHub Pages meng-host antarmuka dan Supabase menyediakan database PostgreSQL, autentikasi, serta API. Paket Free Supabase berbiaya $0 dalam batas kuotanya; proyek dapat dijeda setelah satu minggu tidak aktif, jadi ini bukan jaminan server selalu aktif.

1. Buat proyek Supabase pada paket Free.
2. Buka **SQL Editor** dan jalankan berurutan `supabase/migrations/0001_init.sql`, `supabase/migrations/0002_order_status_workflow.sql`, `supabase/migrations/0003_simulated_payment.sql`, `supabase/migrations/0004_admin_monitoring.sql`, dan `supabase/migrations/0005_marketplace_enterprise.sql`. Untuk proyek yang sudah berjalan, jalankan migrasi yang belum diterapkan.
3. Dari **Project Settings → API**, salin Project URL dan publishable/anon key.
4. Di GitHub, buka **Settings → Secrets and variables → Actions**, lalu buat repository secrets `AGRIMATCH_SUPABASE_URL` dan `AGRIMATCH_SUPABASE_ANON_KEY`.
5. Jalankan migrasi `0005_marketplace_enterprise.sql` pada proyek Supabase.
6. Jalankan workflow **Deploy AgriMatch to GitHub Pages** dari **Actions** (atau push commit baru). Setelah berhasil, akun dan pesanan tersimpan di Supabase di URL GitHub Pages di atas.

Key yang dipakai browser adalah publishable/anon key dan memang akan terlihat oleh pengunjung situs. Kebijakan Row Level Security membatasi akses. Jangan pernah memakai atau mengunggah `service_role` key. Jangan kirim password atau key privat lewat chat.

### Mengaktifkan akun administrator

Admin tidak dapat dipilih melalui formulir pendaftaran. Buat akun biasa menggunakan email admin yang Anda kuasai, konfirmasikan email melalui Supabase, lalu jalankan promosi satu kali berikut di **Supabase SQL Editor**. Ganti alamat contoh dengan email admin Anda:

```sql
UPDATE public.profiles AS profile
SET role = 'admin'
FROM auth.users AS auth_user
WHERE profile.id = auth_user.id
  AND lower(profile.email) = lower('admin@contoh.com')
  AND auth_user.email_confirmed_at IS NOT NULL;
```

Pastikan hasil query mengubah tepat satu baris. Setelah itu keluar dan masuk kembali agar sesi memuat peran terbaru. Tautan **Admin** akan muncul di navigasi; panel menampilkan daftar akun beserta perannya, produk, pesanan, pembeli, pemasok, status pembayaran, dan nilai pesanan selesai. Kebijakan Row Level Security membatasi pembacaan data tersebut untuk peran admin. Untuk PostgreSQL Node.js, buat akun biasa lebih dahulu lalu jalankan pada koneksi database tepercaya:

```sql
UPDATE users
SET role = 'admin'
WHERE lower(email) = lower('admin@contoh.com')
  AND role IN ('buyer', 'supplier');
```

Jangan menjadikan akun admin sebagai akun publik bersama. Gunakan email pribadi yang sudah diverifikasi, kata sandi unik, dan akses SQL hanya dari dashboard database tepercaya. Mode sementara browser tidak mendukung akun admin atau pemantauan lintas pengguna.

Alur transaksi backend: pembeli membuat pesanan, menandai pembayaran simulasi, pemasok mengonfirmasi (stok dikurangi), lalu pembeli menandai selesai setelah menerima barang. Pembayaran tidak menagih uang asli dan bukan integrasi Midtrans; pengiriman disepakati langsung dengan pemasok. Produk demo bisa digunakan untuk mencoba alur dalam mode sementara saja; pesanan nyata memerlukan produk dari akun pemasok aktif dan konfigurasi Supabase atau PostgreSQL.

## Alternatif: Render Blueprint

`render.yaml` menyiapkan web service Node.js dan database PostgreSQL untuk Blueprint. Hubungkan repository `rivaldosiagian93-code/Tekno-` ke Render, buat Blueprint dari `render.yaml`, lalu tunggu sampai health check `/healthz` berhasil. Render akan memberikan URL `*.onrender.com`.

Blueprint menggunakan paket gratis, tetapi dashboard Render meminta verifikasi identitas dengan kartu sebelum membuat layanan. Jika memilih Render, selesaikan verifikasi sendiri di akun Render; jangan kirim data kartu melalui chat. Layanan gratis dapat tidur saat tidak aktif dan database gratis memiliki batas, jadi paket ini juga tidak menjamin ketersediaan 24/7.
