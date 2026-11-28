/**
 * PORTAL DOKUMEN PAJSK 2026 — SEKOLAH TINTA
 * Enjin Google Apps Script: cari fail <IC>.pdf dalam folder PAJSK di Drive
 * dan pulangkan PDF kepada halaman parent (GitHub Pages).
 *
 * Struktur Drive:
 *   PAJSK 2026 (folder induk)  ← ROOT_FOLDER_ID
 *     ├── 2 Bestari (folder kelas)
 *     │     ├── 150312101234.pdf
 *     │     └── ...
 *     └── ...
 */

// 1) Tampal Folder ID folder induk PAJSK (bahagian selepas /folders/ dalam link).
//    Link penuh folder Drive juga diterima.
const ROOT_FOLDER_ID = 'TAMPAL_FOLDER_ID_DI_SINI';

// Had keselamatan: jika terlalu banyak IC salah dari semua pengguna dalam 10 minit,
// sistem berehat sebentar (elak orang cuba teka IC secara automatik).
const MAX_MISSES_PER_10MIN = 150;

function doGet(e) {
  const ic = String((e && e.parameter && e.parameter.ic) || '').replace(/\D/g, '');
  if (ic.length !== 12) return json({ ok: false, error: 'format' });

  const cache = CacheService.getScriptCache();
  const misses = Number(cache.get('misses') || 0);
  if (misses >= MAX_MISSES_PER_10MIN) return json({ ok: false, error: 'busy' });

  const hit = findFile(ic);
  if (!hit) {
    cache.put('misses', String(misses + 1), 600);
    Utilities.sleep(700); // perlahankan cubaan teka
    return json({ ok: false, error: 'notfound' });
  }

  const blob = hit.file.getBlob();
  const bytes = blob.getBytes();
  return json({
    ok: true,
    kelas: hit.kelas,
    saiz: bytes.length,
    kemaskini: Utilities.formatDate(hit.file.getLastUpdated(), 'Asia/Kuala_Lumpur', 'dd/MM/yyyy'),
    data: Utilities.base64Encode(bytes)
  });
}

/** Cari fail ikut IC, terima nama dengan atau tanpa sengkang. Nama berganda → ambil terbaru. */
function findFile(ic) {
  const dashed = ic.slice(0, 6) + '-' + ic.slice(6, 8) + '-' + ic.slice(8);
  const names = [ic + '.pdf', dashed + '.pdf', ic, dashed, ic + '.PDF', dashed + '.PDF'];
  const root = DriveApp.getFolderById(folderId());
  let best = null;

  const scan = (folder, kelas) => {
    names.forEach(n => {
      const it = folder.getFilesByName(n);
      while (it.hasNext()) {
        const f = it.next();
        if (f.isTrashed()) continue;
        if (!best || f.getLastUpdated() > best.file.getLastUpdated()) best = { file: f, kelas: kelas };
      }
    });
  };

  scan(root, '-');
  const folders = root.getFolders();
  while (folders.hasNext()) {
    const k = folders.next();
    scan(k, k.getName());
  }
  return best;
}

/** Terima ID sahaja atau link penuh Drive (…/folders/<ID>?usp=sharing). */
function folderId() {
  const s = String(ROOT_FOLDER_ID).trim();
  const m = s.match(/\/folders\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  return m ? m[1] : s;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Jalankan sekali dari editor untuk beri kebenaran Drive & uji (tukar IC contoh). */
function ujiCarian() {
  const hit = findFile('150312101234');
  Logger.log(hit ? ('Jumpa: ' + hit.file.getName() + ' dalam ' + hit.kelas) : 'Tidak jumpa');
}
