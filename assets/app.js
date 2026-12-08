/* ============================================================
   SIMKERMA — Modul bersama (komponen "vanilla", dipakai semua halaman)
   build.js meng-inject URL Google Apps Script ke variabel GAS_URL di bawah.
   Menyediakan: SIMKERMA.{esc,rupiah,api,header,setSub,setActions,
   badge,sisaText,overlay,gate,msg}
   ============================================================ */
(function () {
  var GAS_URL = "__GAS_URL__";
  var BUG_URL = "__BUG_URL__";
  var RATING_URL = "__RATING_URL__";
  var RATING_OVERRIDE_PW = "__RATING_OVERRIDE_PASSWORD__";
  var SURVEY_MONTH = 10;                            // 0-indexed → 10 = November
  // SURVEY_AKTIF diambil dari tab Pengaturan (backend) via getPublicConfig — bisa on/off tanpa redeploy.
  function _cfg(v) { return v && v.indexOf('__') !== 0; } // placeholder belum di-inject?
  var S = window.SIMKERMA = { GAS_URL: GAS_URL };

  // ---- Util ----
  S.esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  S.rupiah = function (n) { return 'Rp ' + (Number(n) || 0).toLocaleString('id-ID'); };
  S.sisaText = function (sisa) {
    if (sisa === '' || sisa == null) return '—';
    return sisa < 0 ? Math.abs(sisa) + ' hr lalu' : sisa + ' hr';
  };
  window.esc = S.esc; // alias praktis

  // ---- API (GAS Web App) ----
  S.api = {
    get: function (action, params) {
      var q = Object.assign({ action: action }, params || {});
      return fetch(GAS_URL + '?' + new URLSearchParams(q).toString()).then(function (r) { return r.json(); });
    },
    post: function (payload) {
      return fetch(GAS_URL, { method: 'POST', body: JSON.stringify(payload) }).then(function (r) { return r.json(); });
    }
  };

  // ---- Konfigurasi publik (cache ~6 jam): { surveyAktif, authRequired } ----
  S.authRequired = false;
  S.pubCfg = function (cb) {
    var TTL = 6 * 60 * 60 * 1000, now = Date.now();
    try { var c = JSON.parse(localStorage.getItem('simkerma_pubcfg') || 'null'); if (c && c.exp > now) { cb(c); return; } } catch (e) { }
    S.api.get('getPublicConfig').then(function (r) {
      var v = { surveyAktif: !!(r && r.surveyAktif), authRequired: !!(r && r.authRequired), exp: now + TTL };
      try { localStorage.setItem('simkerma_pubcfg', JSON.stringify(v)); } catch (e) { }
      cb(v);
    }).catch(function () { cb({ surveyAktif: false, authRequired: false, exp: 0 }); });
  };

  // ---- Header / navigasi (komponen) ----
  var NAV = [
    { k: 'dashboard', label: '<i class="fa-solid fa-gauge-high"></i> Dashboard', href: 'index.html' },
    { k: 'data', label: '<i class="fa-solid fa-table-list"></i> Data', href: 'data.html' },
    { k: 'input', label: '<i class="fa-solid fa-plus"></i> Input', href: 'form.html' },
    { k: 'pengaturan', label: '<i class="fa-solid fa-gear"></i>', href: 'pengaturan.html' }
  ];
  // Lambang (fallback) bernuansa Kemenkes bila logo.png belum dipasang di root proyek.
  S._logoSVG = function () {
    return '<svg viewBox="0 0 48 48" aria-label="Si Tanjak">' +
      '<circle cx="24" cy="24" r="21" fill="#0a7c42"/>' +
      '<path d="M20 9.5h8v10.5h10.5v8H28V38.5h-8V28H9.5v-8H20z" fill="#fff"/>' +
      '<circle cx="24" cy="24" r="3.3" fill="#d9a40a"/></svg>';
  };
  // Siluet tanjak (destar khas Palembang: kerucut + pita) — solid, untuk watermark & overlay kecil.
  S._tanjakSVG = function () {
    return '<svg viewBox="0 0 220 196" fill="currentColor" aria-hidden="true">' +
      '<path d="M110 20 Q 158 68, 176 130 L 44 130 Q 62 68, 110 20 Z"/>' +
      '<rect x="30" y="136" width="160" height="40" rx="12"/></svg>';
  };
  // Tanjak songket "penuh" (kerucut bermotif emas di atas dasar hijau) — semirip tanjak asli, untuk welcome gate.
  S._tanjakArtSVG = function () {
    var cone = 'M136 20 Q 226 64, 246 128 L 26 128 Q 46 64, 136 20 Z';
    return '<svg viewBox="0 0 272 178" fill="none" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="coneGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#0a4529"/><stop offset="1" stop-color="#03170d"/></linearGradient>' +
      '<linearGradient id="bandGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#08351f"/><stop offset="1" stop-color="#02120a"/></linearGradient>' +
      // Ubin songket: bintang-pecah 8 di pusat + belah ketupat di tepi + taburan titik emas
      '<pattern id="skTile" width="40" height="40" patternUnits="userSpaceOnUse">' +
      '<g fill="#e9c044">' +
      '<rect x="11.5" y="11.5" width="17" height="17" rx="1.5"/>' +
      '<rect x="11.5" y="11.5" width="17" height="17" rx="1.5" transform="rotate(45 20 20)"/></g>' +
      '<rect x="16" y="16" width="8" height="8" transform="rotate(45 20 20)" fill="#073420"/>' +
      '<circle cx="20" cy="20" r="1.8" fill="#f6dd7a"/>' +
      '<g fill="#e9c044">' +
      '<rect x="17" y="-3" width="6" height="6" transform="rotate(45 20 0)"/>' +
      '<rect x="17" y="37" width="6" height="6" transform="rotate(45 20 40)"/>' +
      '<rect x="-3" y="17" width="6" height="6" transform="rotate(45 0 20)"/>' +
      '<rect x="37" y="17" width="6" height="6" transform="rotate(45 40 20)"/></g>' +
      '<g fill="#d9a40a">' +
      '<circle cx="0" cy="0" r="1.7"/><circle cx="40" cy="0" r="1.7"/>' +
      '<circle cx="0" cy="40" r="1.7"/><circle cx="40" cy="40" r="1.7"/>' +
      '<circle cx="10" cy="10" r="1"/><circle cx="30" cy="10" r="1"/>' +
      '<circle cx="10" cy="30" r="1"/><circle cx="30" cy="30" r="1"/></g>' +
      '</pattern>' +
      '<clipPath id="skCone"><path d="' + cone + '"/></clipPath>' +
      '<clipPath id="skBand"><rect x="16" y="134" width="240" height="40" rx="12"/></clipPath>' +
      '</defs>' +
      // ---- KERUCUT ----
      '<g clip-path="url(#skCone)">' +
      '<rect width="272" height="178" fill="url(#coneGrad)"/>' +
      '<rect width="272" height="178" fill="url(#skTile)"/>' +
      // deret pucuk rebung dekat alas (melebar)
      '<g fill="#f6dd7a" opacity=".92">' +
      '<path d="M57 128 L66 114 L75 128 Z"/><path d="M92 128 L101 114 L110 128 Z"/>' +
      '<path d="M127 128 L136 114 L145 128 Z"/><path d="M162 128 L171 114 L180 128 Z"/>' +
      '<path d="M197 128 L206 114 L215 128 Z"/></g>' +
      // bintang besar (tampuk manggis) di pusat
      '<g fill="#f6dd7a">' +
      '<rect x="114" y="58" width="44" height="44" rx="3"/>' +
      '<rect x="114" y="58" width="44" height="44" rx="3" transform="rotate(45 136 80)"/></g>' +
      '<rect x="124" y="68" width="24" height="24" transform="rotate(45 136 80)" fill="#073420"/>' +
      '<rect x="128" y="72" width="16" height="16" transform="rotate(45 136 80)" fill="#f6dd7a"/>' +
      '<circle cx="136" cy="80" r="5" fill="#073420"/><circle cx="136" cy="80" r="2.2" fill="#f6dd7a"/>' +
      '</g>' +
      // ---- PITA / BAND ----
      '<g clip-path="url(#skBand)">' +
      '<rect width="272" height="178" fill="url(#bandGrad)"/>' +
      '<rect width="272" height="178" fill="url(#skTile)"/>' +
      // motif pilin/kunci di tengah band
      '<g fill="none" stroke="#f6dd7a" stroke-width="2.4">' +
      '<rect x="126" y="143" width="20" height="20"/><rect x="131" y="148" width="10" height="10"/></g>' +
      '<rect x="133.5" y="150.5" width="5" height="5" fill="#f6dd7a"/>' +
      '</g>' +
      // ---- PIPING EMAS (garis tepi ganda) ----
      '<path d="' + cone + '" stroke="#f6dd7a" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="' + cone + '" stroke="#b8860b" stroke-width="1" stroke-linejoin="round" opacity=".6"/>' +
      '<rect x="16" y="134" width="240" height="40" rx="12" stroke="#f6dd7a" stroke-width="3"/>' +
      '<rect x="20" y="138" width="232" height="32" rx="9" stroke="#b8860b" stroke-width="1" opacity=".55"/>' +
      '</svg>';
  };
  S.header = function (active, opts) {
    opts = opts || {};
    var host = document.getElementById('appbar');
    if (!host) return;
    var links = NAV.map(function (n) {
      return '<a class="navlink' + (n.k === active ? ' active' : '') + '" href="' + n.href + '">' + n.label + '</a>';
    }).join('');
    host.innerHTML =
      '<div class="tanjak-wm" aria-hidden="true">' + S._tanjakSVG() + '</div>' +
      '<div class="wrap bar">' +
      '<div class="brand">' +
      '<span class="logo"><img src="logo.png" alt="Logo Kemenkes" ' +
      'onerror="this.parentNode.innerHTML=SIMKERMA._logoSVG()"></span><div>' +
      '<div class="btitle">' + (opts.title || 'Si Tanjak') + '</div>' +
      '<div class="bsub" id="appsub">' + (opts.subtitle || 'Sistem Informasi Pemantauan Jejaring Kerja Sama') + '</div>' +
      '</div></div>' +
      '<nav class="nav">' + links + '</nav>' +
      '<div class="actions" id="page-actions"></div>' +
      '<button class="btn-logout" id="loginBtn" title="Masuk admin" style="display:none"><i class="fa-solid fa-lock"></i> Masuk Admin</button>' +
      '<button class="btn-logout" id="logoutBtn" title="Keluar admin" style="display:none"><i class="fa-solid fa-right-from-bracket"></i> Keluar</button>' +
      '</div>';
    var lo = document.getElementById('logoutBtn');
    if (lo) lo.onclick = function () { S.gate.clear(); location.reload(); };
    var li = document.getElementById('loginBtn');
    if (li) li.onclick = function () { S.gate.prompt('Masuk sebagai admin untuk mengelola data.', function () { location.reload(); }, {}); };
    S.gate._syncUI();
    S.pubCfg(function (c) { S.authRequired = c.authRequired; S.gate._syncUI(); });
  };
  S.setSub = function (t) { var e = document.getElementById('appsub'); if (e && t) e.textContent = t; };
  S.setActions = function (html) { var e = document.getElementById('page-actions'); if (e) e.innerHTML = html; };

  // ---- Badge status ----
  S.badge = function (status) {
    var c = status === 'Habis' ? 'b-red' : status === 'Segera Berakhir' ? 'b-amber' : status === 'Aktif' ? 'b-green' : 'b-gray';
    return '<span class="badge ' + c + '">' + S.esc(status) + '</span>';
  };

  // ---- Overlay proses (self-inject) ----
  var _ov = null;
  S.overlay = function (on, text) {
    if (!_ov) {
      _ov = document.createElement('div'); _ov.className = 'overlay';
      _ov.innerHTML = '<div class="ov-tanjak">' + S._tanjakSVG() + '</div><div class="spinner-lg"></div><div class="ovtext"></div><div class="ovsub">Mohon tunggu, jangan tutup halaman.</div>';
      document.body.appendChild(_ov);
    }
    if (text) _ov.querySelector('.ovtext').textContent = text;
    _ov.style.display = on ? 'flex' : 'none';
  };

  // ---- Gerbang kata sandi (self-inject modal) ----
  // Sesi login PERSISTEN 1 hari (localStorage) — sekali login, pindah halaman/edit tak perlu login lagi.
  var SESI_MS = 24 * 60 * 60 * 1000;
  function _loadPw() {
    try { var s = JSON.parse(localStorage.getItem('simkerma_auth') || 'null'); if (s && s.exp > Date.now()) return s.pw; } catch (e) { }
    return '';
  }
  S.gate = {
    pw: _loadPw(),
    _m: null, _cb: null, _mandatory: false,
    _ensure: function () {
      if (this._m) return; var self = this;
      var m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = '<div class="box">' +
        '<div class="gload"><div class="spin"></div><div class="gloadtext">Memuat…</div></div>' +
        '<div class="gmain"><div class="glock"><i class="fa-solid fa-lock"></i></div>' +
        '<h3>Masuk Admin</h3><p class="muted gsub">Kata sandi untuk menambah/ubah/hapus data.</p>' +
        '<input type="password" class="gpw" placeholder="Kata sandi" autocomplete="current-password"/>' +
        '<div class="gmsg"></div>' +
        '<div class="grow"><button class="btn outline gcancel" style="flex:1">Batal</button>' +
        '<button class="btn primary gok" style="flex:1">Masuk</button></div></div></div>';
      document.body.appendChild(m); this._m = m;
      var inp = m.querySelector('.gpw'), msg = m.querySelector('.gmsg');
      function submit() {
        var v = inp.value.trim(); if (!v) { msg.textContent = 'Kata sandi belum diisi'; return; }
        self.pw = v; try { localStorage.setItem('simkerma_auth', JSON.stringify({ pw: v, exp: Date.now() + SESI_MS })); } catch (e) { }
        inp.value = ''; self.close(); self._syncUI();
        var cb = self._cb; self._cb = null; if (cb) cb();
      }
      m.querySelector('.gok').onclick = submit;
      m.querySelector('.gcancel').onclick = function () { self.close(); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
    },
    _view: function (loading) {
      this._m.querySelector('.gload').style.display = loading ? '' : 'none';
      this._m.querySelector('.gmain').style.display = loading ? 'none' : '';
    },
    // Tampilkan popup dalam keadaan "loading" (dipakai saat data sedang dimuat)
    loading: function (text) {
      this._ensure(); this._mandatory = true;
      this._m.querySelector('.gloadtext').textContent = text || 'Memuat…';
      this._view(true); this._m.classList.add('on');
    },
    // Tampilkan popup login. opts.mandatory = true → tanpa tombol Batal (wajib login).
    prompt: function (message, cb, opts) {
      opts = opts || {}; this._ensure(); this._cb = cb || null; this._mandatory = !!opts.mandatory;
      this._m.querySelector('.gsub').textContent = opts.sub || 'Masukkan kata sandi untuk melanjutkan.';
      this._m.querySelector('.gmsg').textContent = message || '';
      this._m.querySelector('.gcancel').style.display = this._mandatory ? 'none' : '';
      this._view(false); this._m.classList.add('on');
      var inp = this._m.querySelector('.gpw'); setTimeout(function () { inp.focus(); }, 60);
    },
    close: function () { if (this._m) this._m.classList.remove('on'); },
    clear: function () { this.pw = ''; try { localStorage.removeItem('simkerma_auth'); } catch (e) { } this._syncUI(); },
    // Tampilkan "Keluar" saat login; "Masuk Admin" saat belum login (bila sandi diperlukan).
    _syncUI: function () {
      var lo = document.getElementById('logoutBtn'); if (lo) lo.style.display = this.pw ? '' : 'none';
      var li = document.getElementById('loginBtn'); if (li) li.style.display = (!this.pw && S.authRequired) ? '' : 'none';
    }
  };

  // ---- Pesan inline (butuh elemen #msg) ----
  S.msg = function (type, html) {
    var m = document.getElementById('msg'); if (!m) return;
    m.className = 'msg ' + type; m.innerHTML = html;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---- Searchable select (bungkus <select> native jadi bisa dicari) ----
  // Nilai tetap tersimpan di <select> asli → kode .value & event 'change' tetap jalan.
  S.searchSelect = function (sel) {
    if (!sel) return null;
    if (sel._ss) { sel._ss.refresh(); return sel._ss; }
    sel.style.display = 'none';
    var wrap = document.createElement('div'); wrap.className = 'ss';
    wrap.innerHTML = '<div class="ss-field"><input class="ss-input" type="text" autocomplete="off" spellcheck="false"/>' +
      '<span class="ss-caret"><i class="fa-solid fa-chevron-down"></i></span></div><div class="ss-panel"></div>';
    sel.parentNode.insertBefore(wrap, sel.nextSibling);
    var input = wrap.querySelector('.ss-input'), panel = wrap.querySelector('.ss-panel'), caret = wrap.querySelector('.ss-caret');
    input.placeholder = sel.getAttribute('data-ph') || 'Cari / pilih…';

    var api = {
      items: [], filtered: [], hi: 0, open: false,
      refresh: function () {
        this.items = Array.prototype.map.call(sel.options, function (o) { return { v: o.value, l: o.textContent }; });
        this.sync(); if (this.open) this.render(input.value);
      },
      sync: function () {
        var o = sel.options[sel.selectedIndex];
        input.value = (o && o.value !== '') ? o.textContent : '';
      },
      render: function (q) {
        q = (q || '').toLowerCase();
        this.filtered = this.items.filter(function (it) { return !q || it.l.toLowerCase().indexOf(q) > -1; });
        var idx = -1; for (var i = 0; i < this.filtered.length; i++) { if (this.filtered[i].v === sel.value) { idx = i; break; } }
        this.hi = idx > -1 ? idx : 0;
        this.paint();
      },
      paint: function () {
        var self = this, cur = sel.value;
        panel.innerHTML = this.filtered.length ? this.filtered.map(function (it, i) {
          return '<div class="ss-opt' + (it.v === cur ? ' active' : '') + (i === self.hi ? ' hi' : '') + '" data-v="' + encodeURIComponent(it.v) + '">' + S.esc(it.l) + '</div>';
        }).join('') : '<div class="ss-empty">Tidak ada pilihan</div>';
      },
      move: function (d) {
        if (!this.filtered.length) return;
        this.hi = Math.max(0, Math.min(this.filtered.length - 1, (this.hi || 0) + d));
        this.paint(); var el = panel.querySelector('.ss-opt.hi'); if (el) el.scrollIntoView({ block: 'nearest' });
      },
      openP: function () { this.open = true; wrap.classList.add('open'); this.render(''); setTimeout(function () { input.select(); }, 0); },
      closeP: function () { this.open = false; wrap.classList.remove('open'); this.sync(); },
      pick: function (v) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); this.closeP(); }
    };
    input.addEventListener('focus', function () { api.openP(); });
    input.addEventListener('input', function () { if (!api.open) api.openP(); api.render(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); api.open ? api.move(1) : api.openP(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); api.move(-1); }
      else if (e.key === 'Enter') { if (api.open && api.filtered[api.hi]) { e.preventDefault(); api.pick(api.filtered[api.hi].v); } }
      else if (e.key === 'Escape') { api.closeP(); input.blur(); }
    });
    panel.addEventListener('mousedown', function (e) { var o = e.target.closest('.ss-opt'); if (!o) return; e.preventDefault(); api.pick(decodeURIComponent(o.getAttribute('data-v'))); });
    caret.addEventListener('mousedown', function (e) { e.preventDefault(); if (api.open) { api.closeP(); } else { input.focus(); } });
    document.addEventListener('mousedown', function (e) { if (api.open && !wrap.contains(e.target)) api.closeP(); });

    sel._ss = api; api.refresh();
    return api;
  };
  // Enhance beberapa select sekaligus (by id). Aman dipanggil berulang (auto-refresh).
  S.searchify = function (ids) {
    (ids || []).forEach(function (id) { S.searchSelect(document.getElementById(id)); });
  };

  // ---- Aduan (Lapor Bug + Nilai Aplikasi) & survei tahunan (self-inject, semua halaman) ----
  S.aduan = {
    _key: function () { return 'simkerma_rating_done_' + new Date().getFullYear(); },
    markDone: function () { try { localStorage.setItem(this._key(), '1'); } catch (e) { } },
    _isDone: function () { try { return localStorage.getItem(this._key()) === '1'; } catch (e) { return false; } },
    mount: function () {
      if (document.getElementById('aduanWrap')) return;
      var self = this, bugOk = _cfg(BUG_URL), rateOk = _cfg(RATING_URL);
      var wrap = document.createElement('div'); wrap.id = 'aduanWrap';
      wrap.innerHTML =
        '<div id="aduanMenu">' +
        '<a id="aduanBug" href="' + (bugOk ? BUG_URL : '#') + '" target="_blank" rel="noopener">' +
        '<span class="ad-ic">🐛</span><span class="ad-tx"><b>Lapor Bug</b><small>Laporkan masalah / error</small></span></a>' +
        '<a id="aduanRate" href="' + (rateOk ? RATING_URL : '#') + '" target="_blank" rel="noopener">' +
        '<span class="ad-ic">⭐</span><span class="ad-tx"><b>Nilai Aplikasi</b><small>Beri penilaian &amp; saran</small></span></a>' +
        '</div>' +
        '<button id="btnAduan" type="button" title="Aduan &amp; Penilaian Aplikasi"><i class="fa-solid fa-comment-dots"></i> Aduan</button>';
      document.body.appendChild(wrap);
      wrap.querySelector('#btnAduan').addEventListener('click', function (e) { e.stopPropagation(); wrap.classList.toggle('open'); });
      document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) wrap.classList.remove('open'); });
      wrap.querySelector('#aduanBug').addEventListener('click', function (e) {
        if (!bugOk) { e.preventDefault(); alert('Form Lapor Bug belum dikonfigurasi.\nSet env BUG_URL di Vercel.'); }
      });
      wrap.querySelector('#aduanRate').addEventListener('click', function (e) {
        if (!rateOk) { e.preventDefault(); alert('Form Penilaian belum dikonfigurasi.\nSet env RATING_URL di Vercel.'); return; }
        self.markDone(); wrap.classList.remove('open');
      });
      this._maybeOverlay();
    },
    // Overlay wajib muncul sekali/tahun (mulai November). Toggle SURVEY_AKTIF dibaca
    // dari tab Pengaturan (backend) via getPublicConfig, di-cache ~6 jam di localStorage.
    _maybeOverlay: function () {
      if (!_cfg(RATING_URL)) return;
      if (new Date().getMonth() < SURVEY_MONTH) return;
      if (this._isDone()) return;
      var self = this;
      this._surveyAktif(function (aktif) { if (aktif) self._showOverlay(); });
    },
    _surveyAktif: function (cb) { S.pubCfg(function (c) { cb(!!c.surveyAktif); }); },
    _showOverlay: function () {
      var self = this;
      var ov = document.createElement('div'); ov.id = 'survOverlay';
      ov.innerHTML = '<div class="surv-modal">' +
        '<div class="surv-ic">⭐</div>' +
        '<h2>Penilaian Tahunan Si Tanjak</h2>' +
        '<p>Tahun ini hampir berakhir. Mohon luangkan 5–10 menit untuk menilai aplikasi Si Tanjak — ' +
        'hasilnya menjadi bahan laporan tahunan &amp; arah pengembangan.</p>' +
        '<div class="surv-act">' +
        '<a class="btn primary" id="survGo" href="' + RATING_URL + '" target="_blank" rel="noopener">📝 Isi Survey Sekarang</a>' +
        '<button type="button" class="btn outline" id="survOverride">🔒 Override (Admin)</button>' +
        '</div>' +
        '<small class="muted">Muncul sekali per tahun (mulai November) sebagai bahan laporan tahunan.</small>' +
        '</div>';
      document.body.appendChild(ov);
      ov.querySelector('#survGo').addEventListener('click', function () { self.markDone(); self._hideOverlay(); });
      ov.querySelector('#survOverride').addEventListener('click', function () { self._override(); });
    },
    _hideOverlay: function () { var ov = document.getElementById('survOverlay'); if (ov) ov.remove(); },
    _override: function () {
      if (!_cfg(RATING_OVERRIDE_PW)) { alert('Kata sandi override belum dikonfigurasi.'); return; }
      var pw = prompt('Kata sandi admin untuk melewati survei tahun ini:');
      if (pw === null) return;
      if (pw === RATING_OVERRIDE_PW) { this.markDone(); this._hideOverlay(); }
      else alert('Kata sandi salah.');
    }
  };
  // ---- Footer berbranding Si Tanjak (self-inject, semua halaman) ----
  S.footer = function () {
    if (document.getElementById('sitanjakFoot')) return;
    var f = document.createElement('footer');
    f.id = 'sitanjakFoot';
    f.innerHTML =
      '<div class="foot-brand">' +
      '<span class="foot-logo"><img src="logo.png" alt="Logo Poltekkes Kemenkes Palembang" ' +
      'onerror="this.parentNode.innerHTML=SIMKERMA._logoSVG()"></span>' +
      '<b>Si Tanjak</b> — Sistem Informasi Pemantauan Jejaring Kerja Sama' +
      '</div>' +
      '<div class="foot-sub">Poltekkes Kemenkes Palembang · © ' + new Date().getFullYear() +
      ' · e-sitanjak.poltekkespalembang.ac.id</div>';
    document.body.appendChild(f);
  };
  // ---- Welcome gate (sambutan berbentuk tanjak sebelum masuk Dashboard) ----
  // Muncul sekali per sesi: pengunjung membaca definisi singkat lalu klik "Masuk".
  S.welcome = function (opts) {
    opts = opts || {};
    try { if (!opts.force && sessionStorage.getItem('sitanjak_welcome') === '1') return; } catch (e) { }
    if (document.getElementById('siWelcome')) return;
    var el = document.createElement('div');
    el.id = 'siWelcome';
    el.innerHTML =
      '<div class="sw-tanjak">' + S._tanjakArtSVG() + '</div>' +
      '<h1>Si Tanjak</h1>' +
      '<p class="sw-tag">Sistem Informasi Pemantauan Jejaring Kerja Sama</p>' +
      '<div class="sw-rule"></div>' +
      '<p class="sw-desc">Si Tanjak membantu <b>Poltekkes Kemenkes Palembang</b> memantau seluruh jejaring kerja sama — masa berlaku <b>MoU, PKS, &amp; Addendum</b>, mengingatkan kerja sama yang akan berakhir, serta menyajikan ringkasan kemitraan secara menyeluruh.</p>' +
      '<button class="sw-enter">Masuk Dashboard <i class="fa-solid fa-arrow-right"></i></button>' +
      '<p class="sw-foot">Poltekkes Kemenkes Palembang · e-sitanjak.poltekkespalembang.ac.id</p>';
    document.body.appendChild(el);
    var done = function () {
      try { sessionStorage.setItem('sitanjak_welcome', '1'); } catch (e) { }
      el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.remove(); }, 260);
    };
    el.querySelector('.sw-enter').onclick = done;
  };

  function _boot() { S.aduan.mount(); S.footer(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _boot);
  else _boot();
})();
