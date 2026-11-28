/**
 * PORTAL DOKUMEN PAJSK 2026 — SEKOLAH TINTA
 * Enjin Google Apps Script: cari PDF murid ikut No. IC dalam folder PAJSK di Drive
 * dan pulangkan PDF kepada halaman parent (GitHub Pages).
 *
 * Struktur Drive:
 *   PAJSK 2026 (folder induk)  ← ROOT_FOLDER_ID
 *     ├── 5 LEADER (folder kelas)
 *     │     ├── 150312101234.pdf
 *     │     └── ...
 *     └── ...
 *
 * Nama fail yang diterima (IC 12 digit, dengan atau tanpa sengkang, atau No. pasport):
 *   150312101234.pdf · 150312-10-1234.pdf · 150312101234 AHMAD ALI.pdf · B5892633.pdf
 *
 * Supaya pantas: semua PDF disenaraikan sekali (indeks) dan disimpan dalam cache.
 * Fail baharu dikesan sendiri dalam masa ±1 minit, tanpa perlu deploy semula.
 */

// 1) Tampal Folder ID folder induk PAJSK (bahagian selepas /folders/ dalam link).
//    Link penuh folder Drive juga diterima.
const ROOT_FOLDER_ID = 'TAMPAL_FOLDER_ID_DI_SINI';

// Had keselamatan: jika terlalu banyak IC salah dari semua pengguna dalam 10 minit,
// sistem berehat sebentar (elak orang cuba teka IC secara automatik).
const MAX_MISSES_PER_10MIN = 150;

const INDEX_TTL_SEC = 600;     // indeks disimpan dalam cache selama 10 minit
const REFRESH_AFTER_SEC = 60;  // IC tidak dijumpai → bina semula indeks jika umurnya > 60 saat

function doGet(e) {
  const ic = normKey(String((e && e.parameter && e.parameter.ic) || ''));
  if (!ic) return json({ ok: false, error: 'format' });

  const cache = CacheService.getScriptCache();
  const misses = Number(cache.get('misses') || 0);
  if (misses >= MAX_MISSES_PER_10MIN) return json({ ok: false, error: 'busy' });

  const hit = findFile(ic);
  if (!hit) {
    cache.put('misses', String(misses + 1), 600);
    Utilities.sleep(700); // perlahankan cubaan teka
    return json({ ok: false, error: 'notfound' });
  }

  const bytes = hit.file.getBlob().getBytes();
  return json({
    ok: true,
    kelas: hit.kelas,
    saiz: bytes.length,
    kemaskini: Utilities.formatDate(hit.file.getLastUpdated(), 'Asia/Kuala_Lumpur', 'dd/MM/yyyy'),
    data: Utilities.base64Encode(bytes)
  });
}

/** Cari fail ikut IC guna indeks. Pulangkan { file, kelas } atau null. */
function findFile(ic) {
  let idx = getIndex(false);
  let hit = lookup(idx, ic);
  // Tidak jumpa, atau fail sudah dipadam/dibuang → mungkin indeks lama. Bina semula (paling kerap sekali seminit).
  if (!hit && (Date.now() - idx.t) / 1000 > REFRESH_AFTER_SEC) {
    idx = getIndex(true);
    hit = lookup(idx, ic);
  }
  return hit;
}

function lookup(idx, ic) {
  const row = idx.m[ic];
  if (!row) return null;
  try {
    const f = DriveApp.getFileById(row[0]);
    if (f.isTrashed()) return null;
    return { file: f, kelas: idx.k[row[1]] };
  } catch (err) {
    return null; // fail sudah dipadam atau akses ditarik balik
  }
}

/** Ambil indeks dari cache, atau bina baharu. */
function getIndex(forceRebuild) {
  const cache = CacheService.getScriptCache();
  if (!forceRebuild) {
    const cached = cacheGetBig(cache, 'idx');
    if (cached) return JSON.parse(cached);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    // Pengguna lain mungkin baru siap bina indeks semasa kita menunggu.
    const cached = cacheGetBig(cache, 'idx');
    if (cached) {
      const c = JSON.parse(cached);
      if (!forceRebuild || (Date.now() - c.t) / 1000 <= REFRESH_AFTER_SEC) return c;
    }
    const idx = buildIndex();
    cachePutBig(cache, 'idx', JSON.stringify({ t: idx.t, k: idx.k, m: idx.m }), INDEX_TTL_SEC);
    return idx;
  } finally {
    lock.releaseLock();
  }
}

/** Senaraikan semua PDF dalam folder induk + folder kelas, dan petakan IC → fail. */
function buildIndex() {
  const root = DriveApp.getFolderById(folderId());
  const q = "trashed = false and mimeType = 'application/pdf'";
  const idx = { t: Date.now(), k: [], m: {}, n: 0, kiraan: {}, tanpaIc: [] };
  const seen = {}; // ic → File (untuk banding fail berganda)

  const scan = (folder, kelas) => {
    const k = idx.k.push(kelas) - 1;
    idx.kiraan[kelas] = 0;
    const it = folder.searchFiles(q);
    while (it.hasNext()) {
      const f = it.next();
      idx.n++;
      const ic = keyFromName(f.getName());
      if (!ic) { if (idx.tanpaIc.length < 20) idx.tanpaIc.push(kelas + ' / ' + f.getName()); continue; }
      if (seen[ic]) {
        if (seen[ic].getLastUpdated() >= f.getLastUpdated()) continue; // simpan yang terbaru
      } else {
        idx.kiraan[kelas]++;
      }
      seen[ic] = f;
      idx.m[ic] = [f.getId(), k];
    }
  };

  scan(root, '-');
  const folders = root.getFolders();
  while (folders.hasNext()) {
    const fd = folders.next();
    scan(fd, fd.getName());
  }
  return idx;
}

/** Ambil IC 12 digit daripada nama fail: 150312101234 atau 150312-10-1234 (teks lain dibenarkan). */
function icFromName(name) {
  const m = String(name).match(/(?:^|\D)(\d{6})-?(\d{2})-?(\d{4})(?!\d)/);
  return m ? m[1] + m[2] + m[3] : null;
}

/** No. pasport murid antarabangsa: 1–2 huruf + 6–9 digit, contoh A12345678, EK1234567. */
const PASPORT_RE = /^[A-Z]{1,2}\d{6,9}$/;

/** Kunci carian daripada nama fail: IC dahulu, kemudian No. pasport (contoh: B5892633.pdf, B5892633 JOHN.pdf). */
function keyFromName(name) {
  const ic = icFromName(name);
  if (ic) return ic;
  const base = String(name).replace(/\.pdf$/i, '');
  const tokens = base.split(/[\s_.,()-]+/);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].toUpperCase();
    if (PASPORT_RE.test(t)) return t;
  }
  return null;
}

/** Kunci carian daripada input parent: IC 12 digit atau No. pasport. Pulangkan null jika format salah. */
function normKey(raw) {
  const s = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^\d{12}$/.test(s)) return s;
  if (PASPORT_RE.test(s)) return s;
  return null;
}

/** Terima ID sahaja atau link penuh Drive (…/folders/<ID>?usp=sharing). */
function folderId() {
  const s = String(ROOT_FOLDER_ID).trim();
  const m = s.match(/\/folders\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  return m ? m[1] : s;
}

/* ---- Cache: satu nilai dihadkan 100KB, jadi indeks besar dipecah kepada beberapa bahagian ---- */
function cachePutBig(cache, key, str, ttl) {
  const size = 90000, n = Math.max(1, Math.ceil(str.length / size)), o = {};
  for (let i = 0; i < n; i++) o[key + '_' + i] = str.substr(i * size, size);
  o[key + '_n'] = String(n);
  cache.putAll(o, ttl);
}
function cacheGetBig(cache, key) {
  const n = Number(cache.get(key + '_n') || 0);
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + '_' + i);
  const parts = cache.getAll(keys);
  let s = '';
  for (let i = 0; i < n; i++) { if (parts[keys[i]] == null) return null; s += parts[keys[i]]; }
  return s;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Jalankan dari editor: beri kebenaran Drive, bina indeks, dan semak nama fail.
 * Tukar IC_UJI kepada IC murid yang PDF-nya sudah ada untuk uji carian.
 */
function ujiCarian() {
  const IC_UJI = '150312101234';
  Logger.log('Akaun skrip: ' + Session.getEffectiveUser().getEmail());

  let t0 = Date.now();
  const idx = buildIndex();
  cachePutBig(CacheService.getScriptCache(), 'idx', JSON.stringify({ t: idx.t, k: idx.k, m: idx.m }), INDEX_TTL_SEC);
  Logger.log('Indeks siap dalam ' + ((Date.now() - t0) / 1000).toFixed(1) + ' saat');
  const keys = Object.keys(idx.m), pp = keys.filter(x => !/^\d{12}$/.test(x)).length;
  Logger.log('PDF dijumpai: ' + idx.n + ' · ada No. IC: ' + (keys.length - pp) + ' · ada No. pasport: ' + pp);
  Object.keys(idx.kiraan).forEach(k => { if (k !== '-' || idx.kiraan[k]) Logger.log('  ' + k + ': ' + idx.kiraan[k] + ' murid'); });
  if (idx.tanpaIc.length) {
    Logger.log('⚠ PDF tanpa No. IC / No. pasport pada nama (parent TIDAK boleh jumpa fail ini):');
    idx.tanpaIc.forEach(s => Logger.log('  ' + s));
  }

  t0 = Date.now();
  const hit = findFile(IC_UJI);
  Logger.log((hit ? 'Jumpa: ' + hit.file.getName() + ' dalam ' + hit.kelas : 'Tidak jumpa IC ' + IC_UJI) +
             ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' saat)');
}
