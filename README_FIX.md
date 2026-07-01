# Catatan Perbaikan — Nufa Global Education ERP

## Kenapa sebelumnya "tidak dapat terhubung ke server"?

Server-nya **crash duluan sebelum sempat nyala**, jadi browser gak nemu apa-apa di port-nya. Ini karena `node_modules` (termasuk `better-sqlite3`) ikut di-zip dari komputer lain. Module `better-sqlite3` punya komponen native (`.node` binary) yang di-compile khusus untuk OS & arsitektur komputer tempat dia di-install — begitu dipindah ke komputer/server lain, binary itu jadi tidak valid dan Node menolak memuatnya.

**Solusi:** jangan ikut zip `node_modules`. Install ulang dependency langsung di server/komputer tujuan supaya native binary-nya otomatis ke-compile sesuai environment yang benar.

## Bug lain yang ikut dibenahi

1. **Routing rusak** — file `auth.js`, `settings.js`, dan `export.js` ada di folder root (bukan di `routes/`), padahal isinya pakai `require("../database")` yang cuma valid kalau filenya ada di dalam subfolder. Sudah dipindahkan ke `routes/`.
2. **`server.js` tidak pernah mount routes login, settings, dan export** — padahal frontend (`public/app.js`) sudah memanggil `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`, dan `/api/export/*.xlsx`. Akibatnya: halaman login selalu gagal, tombol Export Excel selalu 404. Sudah ditambahkan `app.use("/api/auth", ...)`, `app.use("/api/settings", ...)`, `app.use("/api/export", ...)`.
3. **`express-session` middleware tidak pernah dipasang** di `server.js`, padahal `auth.js` dan `settings.js` mengandalkan `req.session`. Tanpa ini, fitur login/ganti password akan selalu error meskipun route-nya sudah benar. Sudah ditambahkan dengan cookie 8 jam.
4. File database lama (`nufa_erp.db`, `.db-wal`, `.db-shm`) yang korup/stale sudah dihapus — akan otomatis dibuat ulang + di-seed data demo saat server pertama kali jalan.

## Cara menjalankan

```bash
# 1. Masuk ke folder project
cd mini-erp-fixed

# 2. Install dependency (PENTING: jangan pakai node_modules dari zip lama)
npm install

# 3. (Opsional) buat file .env untuk ganti default admin & secret
cp .env.example .env
# lalu edit ADMIN_USERNAME, ADMIN_PASSWORD, SESSION_SECRET

# 4. Jalankan server
npm start
```

Lalu buka `http://localhost:3000` di browser.

**Login default** (jika tidak set `.env`):
- Username: `admin`
- Password: `admin123`

⚠️ **Ganti password default ini setelah login pertama kali**, terutama kalau servernya nanti di-deploy ke internet.

## Kalau masih error pas `npm install`

Kalau muncul error compile native module (`better-sqlite3`) saat `npm install` di server, biasanya karena:
- Belum ada build tools (`python3`, `make`, `g++`) di server Linux → install dengan `sudo apt-get install -y build-essential python3`
- Atau pakai Node.js versi yang beda jauh dari yang dipakai waktu develop → cek `node -v`, usahakan sama/dekat.
