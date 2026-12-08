# Panduan Deploy Si Tanjak ke Server Sendiri (Auto-deploy via GitHub Actions)

> **Si Tanjak** — Sistem Informasi Pemantauan Jejaring Kerja Sama
> Poltekkes Kemenkes Palembang · domain: **e-sitanjak.poltekkespalembang.ac.id**
>
> Model: **`git push` → otomatis live.** Setup server **sekali saja**, setelah itu tidak perlu buka server lagi.

---

## 1. Arsitektur singkat

| Bagian | Di mana |
|---|---|
| **Frontend** (HTML/CSS/JS statis, hasil `node build.js` → `dist/`) | **Server kamu** (disajikan Nginx) |
| **Backend** (data, reminder WA/email) | **Google Apps Script** + Spreadsheet (cloud Google), diakses via `GAS_URL` |

Server hanya menyajikan file statis. Tidak ada Docker, database, atau Node yang berjalan terus — Node hanya dipakai saat build, dan **build terjadi di GitHub**, bukan di server.

```
git push main
     │
     ▼
GitHub Actions (runner GitHub)  ──node build.js──►  dist/
     │
     └──rsync via SSH──►  Server (/var/www/sitanjak)  ──Nginx──►  https://e-sitanjak…
                                                             Browser ──fetch──► Google Apps Script
```

---

## 2. Variabel environment (soal keamanan)

Saat build, `build.js` menyuntik nilai ini ke file hasil:

| Variabel | Wajib? | Catatan |
|---|---|---|
| `GAS_URL` | **WAJIB** | URL Web App GAS. Build gagal bila kosong. |
| `BUG_URL`, `RATING_URL`, `RATING_OVERRIDE_PASSWORD` | opsional | Fitur Lapor Bug / Survei. |

> ⚠️ Semua nilai ini **tertanam di JavaScript publik** (`dist/assets/app.js`) — bisa dibaca siapa saja. Jadi `GAS_URL` dkk. memang publik; **jangan** taruh rahasia sungguhan di `RATING_OVERRIDE_PASSWORD`. Sandi admin asli aman karena hanya ada di Google Apps Script (tidak dikirim ke browser).

---

## 3. SETUP SEKALI — Bagian A: Server

Login SSH ke server (asumsi Ubuntu/Debian; untuk RHEL ganti `apt`→`dnf`).

### A1. Web root
```bash
mkdir -p /var/www/sitanjak
```

### A2. User & kunci deploy
GitHub Actions akan `rsync` sebagai user ini. Pakai user non-root khusus deploy:
```bash
adduser --disabled-password --gecos "" deploy   # lewati bila user sudah ada
chown -R deploy:www-data /var/www/sitanjak
chmod -R 755 /var/www/sitanjak
mkdir -p /home/deploy/.ssh && chmod 700 /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /home/deploy/.ssh
```

Buat sepasang kunci deploy **di laptop** (bukan di server):
```bash
ssh-keygen -t ed25519 -f ~/.ssh/sitanjak_deploy -N "" -C "sitanjak-deploy"
cat ~/.ssh/sitanjak_deploy.pub     # ini PUBLIC key
```
Salin isi `.pub` tadi ke server:
```bash
# di server, tempel public key ke baris baru:
echo "ssh-ed25519 AAAA...isi-public-key... sitanjak-deploy" >> /home/deploy/.ssh/authorized_keys
```
> Isi **private key** (`~/.ssh/sitanjak_deploy`, tanpa `.pub`) nanti dipasang sebagai GitHub Secret `SSH_KEY` (Bagian B).

### A3. Nginx (statis) + HTTPS
Buat `/etc/nginx/sites-available/sitanjak`:
```nginx
server {
    listen 80;
    listen [::]:80;
    server_name e-sitanjak.poltekkespalembang.ac.id;
    root /var/www/sitanjak;
    index index.html;
    location / { try_files $uri $uri/ =404; }
    location ~* \.(?:css|js|png|jpg|jpeg|gif|svg|ico|webp|woff2?)$ {
        expires 7d; add_header Cache-Control "public, max-age=604800"; try_files $uri =404;
    }
    gzip on; gzip_types text/css application/javascript image/svg+xml application/json; gzip_min_length 1024;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
}
```
Aktifkan:
```bash
ln -sf /etc/nginx/sites-available/sitanjak /etc/nginx/sites-enabled/sitanjak
nginx -t && systemctl reload nginx
```
Arahkan **DNS A record** `e-sitanjak` → IP server, cek `dig +short e-sitanjak.poltekkespalembang.ac.id`. Setelah DNS benar, pasang HTTPS (ganti `<EMAIL_ADMIN>` dengan email kontakmu):
```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d e-sitanjak.poltekkespalembang.ac.id --redirect \
  -m <EMAIL_ADMIN> --agree-tos --no-eff-email
```

---

## 4. SETUP SEKALI — Bagian B: GitHub Secrets

Di repo GitHub → **Settings → Secrets and variables → Actions → New repository secret**, tambahkan:

| Secret | Isi |
|---|---|
| `GAS_URL` | `https://script.google.com/macros/s/.../exec` |
| `SERVER_HOST` | IP/hostname server (mis. `203.0.113.10`) |
| `SERVER_USER` | `deploy` |
| `SSH_KEY` | **seluruh isi** file private key `~/.ssh/sitanjak_deploy` (termasuk baris `-----BEGIN/END-----`) |
| `BUG_URL`, `RATING_URL`, `RATING_OVERRIDE_PASSWORD` | opsional |

Workflow-nya sudah ada di repo: [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml).

---

## 5. Alur harian (setelah setup)

Cukup ini — tidak perlu buka server lagi:
```bash
# di laptop
git add -A && git commit -m "…" && git push
```
→ GitHub Actions otomatis build + kirim ke server. Pantau di tab **Actions** repo. Perubahan yang hanya menyentuh `docs/**` atau `*.md` sengaja **tidak** memicu deploy.

Deploy manual (tanpa menunggu push): tab **Actions → Deploy Si Tanjak → Run workflow**.

---

## 6. Verifikasi

```bash
curl -sI https://e-sitanjak.poltekkespalembang.ac.id/ | head -1
curl -s  https://e-sitanjak.poltekkespalembang.ac.id/ | grep -o '<title>[^<]*</title>'
```
Buka di browser — header hijau + logo Poltekkes + dashboard terisi = sukses.

---

## 7. Troubleshooting

| Gejala | Solusi |
|---|---|
| Actions gagal di step "Kirim ke server" (Permission denied) | Public key belum ada di `/home/deploy/.ssh/authorized_keys`, atau `SSH_KEY`/`SERVER_USER`/`SERVER_HOST` salah. |
| Actions gagal di "Build": `GAS_URL tidak diset` | Secret `GAS_URL` belum ditambahkan di GitHub. |
| `rsync` berhasil tapi situs 403/404 | Hak akses `/var/www/sitanjak` — jalankan `chown -R deploy:www-data /var/www/sitanjak && chmod -R 755 /var/www/sitanjak`. |
| Logo tak muncul | `logo.png` harus ada di root repo (sudah ada). Pastikan build sukses. |
| certbot gagal | DNS belum mengarah ke server / port 80 tertutup (`ufw allow 'Nginx Full'`). |
| SSH timeout dari Actions | Firewall server memblokir SSH dari IP GitHub. Longgarkan port 22, atau pilih metode "runner ke-2 di server". |

---

## 8. Catatan keamanan

- **Data asli aman**: file `*.xlsx`/`*.docx` ada di `.gitignore`, tidak masuk repo/build, tidak pernah tersaji publik.
- **Sandi admin** hanya di Google Apps Script (backend), tidak di frontend.
- **Reminder WA/email** berjalan di Apps Script (trigger terjadwal), bukan di server ini.
- Batasi SSH (key-only, nonaktifkan login root password), aktifkan `ufw`.

---

## Lampiran — Deploy manual (fallback, tanpa GitHub Actions)

Kalau sewaktu-waktu Actions tidak dipakai, build & kirim dari laptop:
```bash
# di laptop, dalam folder proyek
GAS_URL="https://script.google.com/macros/s/.../exec" node build.js
rsync -avz --delete -e "ssh -i ~/.ssh/sitanjak_deploy" \
  dist/ deploy@203.0.113.10:/var/www/sitanjak/
```

---

## Alternatif: tetap pakai Vercel

Aplikasi juga live di `simkerma.vercel.app`. Untuk pakai domain kampus tanpa server sendiri: arahkan DNS `e-sitanjak` (CNAME) ke Vercel + tambah domain di dashboard Vercel. Server sendiri cocok bila ada kebijakan hosting/data harus di infrastruktur kampus.
