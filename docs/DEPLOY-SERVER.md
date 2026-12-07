# Panduan Deploy Si Tanjak ke Server Sendiri (VPS/Dedicated)

> **Si Tanjak** — Sistem Informasi Pemantauan Jejaring Kerja Sama
> Poltekkes Kemenkes Palembang · domain target: **e-sitanjak.poltekkespalembang.ac.id**
>
> Ditujukan untuk admin/IT dengan akses **SSH + root** ke server Linux (contoh: Ubuntu/Debian).

---

## 1. Arsitektur singkat (baca dulu)

Aplikasi ini **dua bagian terpisah**:

| Bagian | Di mana | Perlu di server? |
|---|---|---|
| **Frontend** (HTML/CSS/JS statis) | Hasil `node build.js` → folder `dist/` | **Ya** — inilah yang kita pasang di server |
| **Backend** (data, reminder, WhatsApp/email) | **Google Apps Script** + Google Spreadsheet (cloud Google) | **Tidak** — tetap di Google, diakses via `GAS_URL` |

Artinya: **server kamu hanya menyajikan file statis** (`dist/`). Tidak ada database, Node runtime, atau proses yang berjalan terus di server. Node hanya dipakai **sekali saat build**. Web server yang menyajikannya: **Nginx**.

```
Browser  ──HTTPS──►  Nginx (server kamu, /var/www/sitanjak)  ──serve──►  dist/*.html, assets/*
   │
   └──fetch()──►  Google Apps Script (GAS_URL)  ──►  Google Spreadsheet (data asli)
```

---

## 2. Prasyarat

- [ ] Server Linux dengan akses **root** (via SSH). Panduan ini pakai perintah **Ubuntu/Debian** (`apt`). Untuk RHEL/CentOS/AlmaLinux ganti `apt` → `dnf` dan nama paket menyesuaikan.
- [ ] **Domain** `e-sitanjak.poltekkespalembang.ac.id` bisa kamu arahkan DNS-nya (akses ke pengelola DNS `poltekkespalembang.ac.id`).
- [ ] **IP publik** server (contoh di dokumen ini: `203.0.113.10` — ganti dengan IP aslimu).
- [ ] Nilai **`GAS_URL`** (URL Web App Google Apps Script, bentuk `https://script.google.com/macros/s/.../exec`). Ini **wajib**.
- [ ] Node.js **≥ 18** untuk build (boleh di server, boleh di laptop — lihat Bagian 4).

---

## 3. Variabel environment (penting soal keamanan)

Saat build, `build.js` menyuntik nilai berikut ke dalam file hasil:

| Variabel | Wajib? | Keterangan |
|---|---|---|
| `GAS_URL` | **WAJIB** | URL Web App GAS. Build **gagal** bila kosong. |
| `BUG_URL` | opsional | Link Google Form "Lapor Bug". |
| `RATING_URL` | opsional | Link Google Form "Nilai Aplikasi / Survei". |
| `RATING_OVERRIDE_PASSWORD` | opsional | Sandi tombol "Override" overlay survei. |
| `ADMIN_PASSWORD` | **tidak dipakai frontend** | Sandi admin ada di **backend GAS (Code.gs)**, bukan di sini. Boleh dikosongkan. |

> ⚠️ **Semua nilai di atas ikut tertanam di JavaScript publik** (`dist/assets/app.js`) dan bisa dibaca siapa saja yang membuka situs. Jadi:
> - `GAS_URL`, `BUG_URL`, `RATING_URL` memang publik — tidak masalah.
> - **Jangan** menaruh sandi rahasia sungguhan di `RATING_OVERRIDE_PASSWORD` — anggap itu bukan rahasia.
> - Sandi admin asli **tetap aman** karena hanya tinggal di Google Apps Script (diverifikasi di server Google, tidak dikirim ke browser).

Buat file `deploy.env` (jangan di-commit) yang berisi nilai-nilai ini:

```bash
# deploy.env  — isi dengan nilai aslimu
GAS_URL="https://script.google.com/macros/s/XXXXXXXXXXXX/exec"
BUG_URL=""
RATING_URL=""
RATING_OVERRIDE_PASSWORD=""
```

---

## 4. Pilih cara build

**Opsi A — Build langsung di server** (direkomendasikan bila server punya akses internet & Node).
**Opsi B — Build di laptop lalu kirim `dist/`** (bila tak mau pasang Node di server).

Keduanya menghasilkan `dist/` yang sama. Ikuti **salah satu**.

---

## 5. Langkah deploy

### 5.1 Pasang paket yang dibutuhkan (root)

```bash
apt update
apt install -y nginx git curl rsync
```

Pasang Node.js 20 LTS (hanya perlu bila pakai **Opsi A** — build di server):

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
node -v   # pastikan ≥ 18
```

### 5.2 Siapkan kode sumber

**Opsi A (build di server) — ambil kode via Git:**

```bash
mkdir -p /opt
cd /opt
git clone <URL_REPO_GIT_KAMU> sitanjak
cd /opt/sitanjak
```

> Pastikan file **`logo.png`** dan perubahan terbaru sudah ter-*commit & push* ke repo sebelum clone. Bila repo belum berisi versi terbaru, pakai Opsi B.

**Opsi B (build di laptop) — kirim folder proyek ke server:**

Jalankan di **laptop** (di dalam folder proyek):

```bash
# build dulu di laptop
set -a; source deploy.env; set +a
node build.js
# kirim hanya hasil build ke server
rsync -avz --delete dist/ root@203.0.113.10:/var/www/sitanjak/
```

Jika pakai **Opsi B**, lewati 5.3 & 5.4 (build + copy), lanjut ke **5.5 (Nginx)**.

### 5.3 Build di server (khusus Opsi A)

```bash
cd /opt/sitanjak
# buat deploy.env sesuai Bagian 3, lalu:
set -a; source deploy.env; set +a
node build.js
# hasil ada di /opt/sitanjak/dist/
```

Kalau berhasil, akan muncul `✅ index.html → dist/index.html`, dst., diakhiri `Build selesai. Output: dist/`.

### 5.4 Pasang hasil build ke web root (khusus Opsi A)

```bash
mkdir -p /var/www/sitanjak
rsync -av --delete /opt/sitanjak/dist/ /var/www/sitanjak/
chown -R www-data:www-data /var/www/sitanjak
```

> ⚠️ **Run with caution:** `--delete` menghapus file di tujuan yang tak ada di sumber. Pastikan path `/var/www/sitanjak/` benar sebelum menjalankan.

### 5.5 Konfigurasi Nginx

Buat file `/etc/nginx/sites-available/sitanjak`:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name e-sitanjak.poltekkespalembang.ac.id;

    root /var/www/sitanjak;
    index index.html;

    # Halaman multi-file statis
    location / {
        try_files $uri $uri/ =404;
    }

    # Cache aset statis (CSS/JS/gambar)
    location ~* \.(?:css|js|png|jpg|jpeg|gif|svg|ico|webp|woff2?)$ {
        expires 7d;
        add_header Cache-Control "public, max-age=604800";
        try_files $uri =404;
    }

    # Kompresi
    gzip on;
    gzip_types text/css application/javascript image/svg+xml application/json;
    gzip_min_length 1024;

    # Header keamanan dasar
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
}
```

Aktifkan & reload:

```bash
ln -sf /etc/nginx/sites-available/sitanjak /etc/nginx/sites-enabled/sitanjak
nginx -t          # uji konfigurasi
systemctl reload nginx
```

### 5.6 Arahkan DNS

Di pengelola DNS `poltekkespalembang.ac.id`, tambahkan **A record**:

```
e-sitanjak   A   203.0.113.10     (TTL 3600)
```

Cek propagasi (tunggu beberapa menit):

```bash
dig +short e-sitanjak.poltekkespalembang.ac.id
# harus mengembalikan 203.0.113.10
```

### 5.7 Pasang HTTPS (Let's Encrypt)

Lakukan **setelah** DNS mengarah ke server:

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d e-sitanjak.poltekkespalembang.ac.id --redirect -m it@poltekkespalembang.ac.id --agree-tos --no-eff-email
```

Certbot akan mengubah blok Nginx jadi HTTPS (port 443) + redirect otomatis dari HTTP. Perpanjangan otomatis sudah aktif (cek: `systemctl status certbot.timer`).

---

## 6. Verifikasi

```bash
# dari server atau laptop
curl -sI https://e-sitanjak.poltekkespalembang.ac.id/ | head -1          # HTTP/2 200
curl -s  https://e-sitanjak.poltekkespalembang.ac.id/ | grep -o '<title>[^<]*</title>'
curl -sI https://e-sitanjak.poltekkespalembang.ac.id/logo.png | head -1  # 200
```

Lalu buka di browser: **https://e-sitanjak.poltekkespalembang.ac.id** —
pastikan header hijau Kemenkes + logo Poltekkes tampil, dan **angka dashboard terisi** (artinya `GAS_URL` benar).

---

## 7. Update / deploy versi baru (nanti)

Setiap ada perubahan kode:

**Opsi A (di server):**
```bash
cd /opt/sitanjak
git pull
set -a; source deploy.env; set +a
node build.js
rsync -av --delete dist/ /var/www/sitanjak/
chown -R www-data:www-data /var/www/sitanjak
```

**Opsi B (dari laptop):**
```bash
set -a; source deploy.env; set +a
node build.js
rsync -avz --delete dist/ root@203.0.113.10:/var/www/sitanjak/
```

Tidak perlu reload Nginx untuk perubahan konten (file statis langsung terbaca). Reload hanya bila mengubah konfigurasi Nginx.

### Skrip bantu (opsional) — `deploy.sh`

Simpan di root proyek, jalankan dengan `bash deploy.sh` (Opsi B dari laptop):

```bash
#!/usr/bin/env bash
set -euo pipefail
SERVER="root@203.0.113.10"
WEBROOT="/var/www/sitanjak/"

[ -f deploy.env ] || { echo "deploy.env tidak ada"; exit 1; }
set -a; source deploy.env; set +a
: "${GAS_URL:?GAS_URL wajib diisi di deploy.env}"

echo "▶ Build…"
node build.js
echo "▶ Upload ke $SERVER:$WEBROOT…"
rsync -avz --delete dist/ "$SERVER:$WEBROOT"
echo "✅ Selesai: https://e-sitanjak.poltekkespalembang.ac.id"
```

---

## 8. Troubleshooting

| Gejala | Penyebab & solusi |
|---|---|
| `ERROR: GAS_URL tidak diset` saat build | `deploy.env` belum di-`source`, atau `GAS_URL` kosong. Jalankan `set -a; source deploy.env; set +a` dulu. |
| Situs tampil, tapi **dashboard kosong / loading terus** | `GAS_URL` salah, atau Web App GAS belum di-deploy sebagai "Anyone". Cek `curl "$GAS_URL?action=getPublicConfig"` mengembalikan JSON. |
| Logo tidak muncul (lambang hijau yang tampil) | `logo.png` tidak ikut ter-build/ter-upload. Pastikan `logo.png` ada di root proyek sebelum `node build.js`, lalu rebuild + rsync. |
| `curl` 404 untuk semua halaman | `root` Nginx salah, atau `dist/` belum ter-copy ke `/var/www/sitanjak`. Cek `ls /var/www/sitanjak/index.html`. |
| Certbot gagal | DNS belum mengarah ke server. Pastikan `dig +short e-sitanjak…` = IP server, port 80 terbuka di firewall. |
| Firewall memblokir | Buka port: `ufw allow 'Nginx Full'` (bila pakai ufw). |

---

## 9. Catatan keamanan

- **Data asli aman**: file data (`*.xlsx`, `Konteks.docx`, dll.) ada di `.gitignore` dan **tidak** disalin ke `dist/`, jadi tidak pernah tersaji ke publik. Data sungguhan tetap hanya di Google Spreadsheet.
- **Sandi admin** tidak ada di frontend — diverifikasi di Google Apps Script. Mengganti sandi admin dilakukan di `Code.gs` (backend), bukan di server ini.
- **WhatsApp/Email reminder** berjalan di sisi Google Apps Script (trigger terjadwal), **bukan** di server ini — tidak perlu konfigurasi apa pun di server.
- Pertimbangkan membatasi akses SSH (key-only, nonaktifkan login root password), dan aktifkan firewall (`ufw`).

---

## 10. Alternatif: tetap pakai Vercel

Aplikasi ini juga sudah live di Vercel (`simkerma.vercel.app`). Bila ingin memakai domain kampus **tanpa** server sendiri, cukup arahkan DNS `e-sitanjak` (CNAME) ke Vercel dan tambahkan domain di dashboard Vercel — lebih sederhana daripada mengelola server. Server sendiri cocok bila ada kebijakan data/hosting harus di infrastruktur kampus.
