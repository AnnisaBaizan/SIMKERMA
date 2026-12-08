# Panduan Deploy Si Tanjak ke Server Sendiri (Auto-deploy via GitHub Actions)

> **Si Tanjak** — Sistem Informasi Pemantauan Jejaring Kerja Sama
> Poltekkes Kemenkes Palembang · domain: **e-sitanjak.poltekkespalembang.ac.id**
>
> Model: **`git push` → otomatis live.** Setup server **sekali saja**, setelah itu tidak perlu buka server lagi.
>
> 📌 Dokumen ini adalah **catatan langkah nyata** yang dipakai saat men-deploy ke server kampus
> (IP `203.31.76.143`, user `deploy`, web root `/var/www/sitanjak`, web server **Apache2**).
> Termasuk kendala yang sempat muncul + cara mengatasinya (lihat §7 & §8).

---

## 1. Arsitektur singkat

| Bagian                                                             | Di mana                                                                     |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| **Frontend** (HTML/CSS/JS statis, hasil `node build.js` → `dist/`) | **Server kampus** (disajikan **Apache2**)                                   |
| **Backend** (data, reminder WA/email)                              | **Google Apps Script** + Spreadsheet (cloud Google), diakses via `GAS_URL`  |

Server hanya menyajikan file statis. Tidak ada Docker, database, atau Node yang berjalan terus — Node hanya dipakai saat build, dan **build terjadi di GitHub**, bukan di server.

```
git push main
     │
     ▼
GitHub Actions (runner GitHub)  ──node build.js──►  dist/
     │
     └──rsync via SSH──►  Server (/var/www/sitanjak)  ──Apache2──►  https://e-sitanjak…
                                                             Browser ──fetch──► Google Apps Script
```

> Catatan: rencana awal memakai Nginx, tetapi server kampus ternyata sudah menjalankan **Apache2** di port 80. Daripada menjalankan dua web server berebut port 80, kita pakai **Apache2** saja (lihat §3-A4). Konfigurasi Nginx tersedia sebagai alternatif di Lampiran.

---

## 2. Variabel environment (soal keamanan)

Saat build, `build.js` menyuntik nilai ini ke file hasil:

| Variabel                                            | Wajib?    | Catatan                                   |
| --------------------------------------------------- | --------- | ----------------------------------------- |
| `GAS_URL`                                           | **WAJIB** | URL Web App GAS. Build gagal bila kosong. |
| `BUG_URL`, `RATING_URL`, `RATING_OVERRIDE_PASSWORD` | opsional  | Fitur Lapor Bug / Survei.                 |

> ⚠️ Semua nilai ini **tertanam di JavaScript publik** (`dist/assets/app.js`) — bisa dibaca siapa saja. Jadi `GAS_URL` dkk. memang publik; **jangan** taruh rahasia sungguhan di `RATING_OVERRIDE_PASSWORD`. Sandi admin asli aman karena hanya ada di Google Apps Script (tidak dikirim ke browser).

---

## 3. SETUP SEKALI — Bagian A: Server

Login SSH ke server sebagai root (asumsi Ubuntu/Debian; untuk RHEL ganti `apt`→`dnf`).

### A1. Web root + user & folder kunci deploy

GitHub Actions akan `rsync` sebagai user non-root khusus deploy:

```bash
mkdir -p /var/www/sitanjak

adduser --disabled-password --gecos "" deploy     # aman diulang; bila sudah ada, abaikan pesannya
chown -R deploy:www-data /var/www/sitanjak
chmod -R 755 /var/www/sitanjak

mkdir -p /home/deploy/.ssh && chmod 700 /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /home/deploy/.ssh
```

> ✔️ Cek: `ls -ld /home/deploy/.ssh` harus `drwx------ deploy deploy`, dan `authorized_keys` → `-rw------- deploy deploy`.
> Kepemilikan **wajib** `deploy` (bukan `root`). Kalau file dibuat sebagai root, sshd menolaknya (StrictModes) → perbaiki dengan `chown -R deploy:deploy /home/deploy/.ssh`.

### A2. Kunci deploy — **buat DI LAPTOP, bukan di server**

```bash
# DI LAPTOP:
ssh-keygen -t ed25519 -f ~/.ssh/sitanjak_deploy -N "" -C "sitanjak-deploy"
cat ~/.ssh/sitanjak_deploy.pub     # ini PUBLIC key (satu baris)
```

- **Public key** (`...sitanjak_deploy.pub`) → dipasang di server (langkah berikut).
- **Private key** (`~/.ssh/sitanjak_deploy`, tanpa `.pub`) → jadi GitHub Secret `SSH_KEY` (Bagian B). **Jangan dibagikan.**

> ⚠️ **Kalau tak sengaja menjalankan `ssh-keygen` di server:** kunci itu tidak dipakai alur ini — hapus saja (`rm -f /root/.ssh/sitanjak_deploy*`) dan tetap pakai kunci yang dibuat di laptop.

Pasang **public key** ke server (satu baris, tempel apa adanya):

```bash
# DI SERVER (sebagai root atau deploy):
echo "ssh-ed25519 AAAA...isi-public-key-laptop... sitanjak-deploy" >> /home/deploy/.ssh/authorized_keys
```

### A3. Pastikan login via kunci (pubkey) AKTIF di sshd ⚠️ (sering jadi penyebab gagal)

Banyak server dikirim dengan pubkey **dimatikan**. Cek nilai efektifnya:

```bash
sshd -T | grep -Ei 'pubkeyauthentication|passwordauthentication'
```

Kalau muncul **`pubkeyauthentication no`**, aktifkan (ada baris eksplisit di `/etc/ssh/sshd_config`):

```bash
sed -i 's/^PubkeyAuthentication no/PubkeyAuthentication yes/' /etc/ssh/sshd_config
sshd -T | grep -i pubkeyauthentication          # harus -> yes
sshd -t && (systemctl reload ssh 2>/dev/null || systemctl reload sshd)
```

> 💡 Biarkan `PasswordAuthentication yes` tetap aktif untuk sementara, supaya kamu tidak terkunci dari server. Boleh dimatikan nanti setelah deploy terbukti jalan.

**Tes dari laptop** (sebelum menyentuh GitHub) — kalau tembus, berarti kunci & sshd sudah benar:

```bash
# DI LAPTOP:
ssh -i ~/.ssh/sitanjak_deploy deploy@203.31.76.143 'whoami; ls -ld /var/www/sitanjak'
```

### A4. Virtual host Apache2 (web server statis)

Server ini memakai **Apache2**. Buat vhost untuk Si Tanjak:

```bash
# DI SERVER (root):
cat > /etc/apache2/sites-available/sitanjak.conf <<'APACHE'
<VirtualHost *:80>
    ServerName e-sitanjak.poltekkespalembang.ac.id
    DocumentRoot /var/www/sitanjak
    DirectoryIndex index.html

    <Directory /var/www/sitanjak>
        Require all granted
        AllowOverride None
    </Directory>

    ErrorLog  ${APACHE_LOG_DIR}/sitanjak-error.log
    CustomLog ${APACHE_LOG_DIR}/sitanjak-access.log combined
</VirtualHost>
APACHE

a2ensite sitanjak
apache2ctl configtest && systemctl reload apache2      # harapannya: Syntax OK
```

> Vhost default ("Apache2 Debian Default Page") boleh dibiarkan. Karena kita memakai `ServerName`, request dengan host `e-sitanjak.poltekkespalembang.ac.id` otomatis diarahkan ke situs kita.

---

## 4. SETUP SEKALI — Bagian B: GitHub Secrets

Di repo GitHub → **Settings → Secrets and variables → Actions → New repository secret**, tambahkan **4 secret**:

| Secret        | Isi                                                                 |
| ------------- | ------------------------------------------------------------------- |
| `GAS_URL`     | `https://script.google.com/macros/s/.../exec`                       |
| `SERVER_HOST` | IP/hostname server (mis. `203.31.76.143`)                           |
| `SERVER_USER` | `deploy`                                                            |
| `SSH_KEY`     | **seluruh isi** private key `~/.ssh/sitanjak_deploy`                |

(`BUG_URL`, `RATING_URL`, `RATING_OVERRIDE_PASSWORD` opsional.)

### ⚠️ Cara paling andal mengisi `SSH_KEY` — pakai `gh`, jangan copy-paste

Private key format OpenSSH sangat sensitif: **paste manual sering menghilangkan newline terakhir**, menyebabkan error build Actions `Load key: error in libcrypto` → `Permission denied`. Set langsung dari file (format dijamin utuh):

```bash
# DI LAPTOP (butuh GitHub CLI 'gh' yang sudah login):
gh secret set SSH_KEY     < ~/.ssh/sitanjak_deploy
printf '%s' "203.31.76.143" | gh secret set SERVER_HOST
printf '%s' "deploy"        | gh secret set SERVER_USER
printf '%s' "https://script.google.com/macros/s/.../exec" | gh secret set GAS_URL

gh secret list      # verifikasi keempatnya ada
```

> Kalau tetap mengisi lewat web UI: buka file private key, salin **termasuk** baris `-----BEGIN OPENSSH PRIVATE KEY-----` sampai `-----END OPENSSH PRIVATE KEY-----`, dan pastikan ada baris kosong/enter di akhir.

Workflow-nya sudah ada di repo: [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml).

---

## 5. DNS + HTTPS

1. **DNS A record** di zona `poltekkespalembang.ac.id` (biasanya diurus admin domain kampus):

   ```
   Type: A   Name: e-sitanjak   Value: 203.31.76.143   TTL: 3600
   ```

   Cek sudah mengarah: `nslookup e-sitanjak.poltekkespalembang.ac.id` → harus menampilkan IP server.

2. **HTTPS** — setelah DNS mengarah ke server, pasang sertifikat Let's Encrypt dengan plugin **Apache**:

   ```bash
   # DI SERVER (root):
   apt install -y certbot python3-certbot-apache
   certbot --apache -d e-sitanjak.poltekkespalembang.ac.id
   ```

   Certbot otomatis membuat vhost HTTPS (`sitanjak-le-ssl.conf`), mengaktifkan redirect `http→https`, dan **memperpanjang sertifikat sendiri** (timer certbot). Isi email saat diminta.

---

## 6. Alur harian (setelah setup)

Cukup ini — tidak perlu buka server lagi:

```bash
# DI LAPTOP, dalam folder proyek:
git add -A && git commit -m "…" && git push
```

→ GitHub Actions otomatis build + kirim ke server. Pantau di tab **Actions** repo. Perubahan yang **hanya** menyentuh `docs/**` atau `*.md` sengaja **tidak** memicu deploy.

Deploy manual (tanpa menunggu push): tab **Actions → Deploy Si Tanjak → Run workflow**, atau dari laptop:

```bash
gh workflow run "Deploy Si Tanjak" --ref main
gh run watch "$(gh run list --workflow=deploy.yml --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status
```

---

## 7. Verifikasi

```bash
# Live (setelah DNS + HTTPS):
curl -sI https://e-sitanjak.poltekkespalembang.ac.id/ | head -1          # HTTP/2 200
curl -s  https://e-sitanjak.poltekkespalembang.ac.id/ | grep -o '<title>[^<]*</title>'

# Sebelum DNS mengarah (uji langsung ke IP pakai Host header):
curl -s -H "Host: e-sitanjak.poltekkespalembang.ac.id" http://203.31.76.143/ | grep -o '<title>[^<]*</title>'
```

Harapannya judul **`Si Tanjak — …`**. Buka di browser — welcome gate berbentuk tanjak + header hijau + logo Poltekkes = sukses.

---

## 8. Troubleshooting (kendala nyata yang kita temui)

| Gejala                                                              | Sebab & Solusi                                                                                                                                                              |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tes SSH ditolak `Permission denied (password)`, verbose: `Authentications that can continue: password` | **Pubkey dimatikan di sshd.** Lihat §3-A3: ubah `PubkeyAuthentication no`→`yes` lalu reload sshd.                                                                           |
| SSH ditolak padahal pubkey aktif                                    | Kepemilikan `/home/deploy/.ssh` bukan `deploy`. Jalankan `chown -R deploy:deploy /home/deploy/.ssh && chmod 700 /home/deploy/.ssh && chmod 600 .../authorized_keys`.        |
| Actions gagal di step "Kirim dist/ ke server": `Load key: error in libcrypto` + `Permission denied` | **Isi secret `SSH_KEY` rusak** (newline hilang saat paste). Set ulang dari file: `gh secret set SSH_KEY < ~/.ssh/sitanjak_deploy` (§4).                                      |
| Actions gagal di "Build": `GAS_URL tidak diset`                     | Secret `GAS_URL` belum ditambahkan di GitHub.                                                                                                                              |
| Situs malah menampilkan **"Apache2 Debian Default Page: It works"** | Vhost Si Tanjak belum aktif / `ServerName` tidak cocok. Lihat §3-A4: `a2ensite sitanjak` lalu `systemctl reload apache2`.                                                   |
| `rsync` berhasil tapi situs 403/404                                 | Hak akses web root. `chown -R deploy:www-data /var/www/sitanjak && chmod -R 755 /var/www/sitanjak`.                                                                        |
| Logo tak muncul                                                     | `logo.png` harus ada di root repo (sudah ada). Pastikan build sukses.                                                                                                      |
| certbot gagal                                                       | DNS belum mengarah ke server, atau port 80 tertutup (`ufw allow 'Apache Full'`). Pastikan `nslookup` sudah menampilkan IP server dulu.                                      |
| SSH timeout dari Actions                                            | Firewall server memblokir SSH dari IP GitHub. Longgarkan port 22 (atau whitelist).                                                                                        |

---

## 9. Catatan keamanan

- **Data asli aman**: file `*.xlsx`/`*.docx` ada di `.gitignore`, tidak masuk repo/build, tidak pernah tersaji publik.
- **Sandi admin** hanya di Google Apps Script (backend), tidak di frontend.
- **Reminder WA/email** berjalan di Apps Script (trigger terjadwal), bukan di server ini.
- **Private key** `SSH_KEY` hanya ada di laptop + GitHub Secret (terenkripsi). Jangan commit.
- Setelah deploy stabil, pertimbangkan: nonaktifkan login root via password, dan aktifkan `ufw` (izinkan `OpenSSH` + `Apache Full`).

---

## Lampiran A — Deploy manual (fallback, tanpa GitHub Actions)

Kalau sewaktu-waktu Actions tidak dipakai, build & kirim dari laptop:

```bash
# DI LAPTOP, dalam folder proyek:
GAS_URL="https://script.google.com/macros/s/.../exec" node build.js
rsync -avz --delete -e "ssh -i ~/.ssh/sitanjak_deploy" \
  dist/ deploy@203.31.76.143:/var/www/sitanjak/
```

## Lampiran B — Alternatif Nginx (bila server tidak memakai Apache)

Buat `/etc/nginx/sites-available/sitanjak`, lalu `ln -sf` ke `sites-enabled`, `nginx -t && systemctl reload nginx`, dan HTTPS via `certbot --nginx`:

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

> ⚠️ Apache & Nginx tidak boleh sama-sama mendengarkan port 80. Pilih salah satu.

## Lampiran C — Alternatif: tetap pakai Vercel

Aplikasi juga live di `simkerma.vercel.app`. Untuk pakai domain kampus tanpa server sendiri: arahkan DNS `e-sitanjak` (CNAME) ke Vercel + tambah domain di dashboard Vercel. Server sendiri cocok bila ada kebijakan hosting/data harus di infrastruktur kampus.
