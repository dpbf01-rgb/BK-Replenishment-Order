/**
 * BK Replenishment Order - Google Apps Script Web App
 * Perbaikan & Fitur:
 * 1. Setiap bulan (YYYY-MM) memiliki spreadsheet arsip sendiri di folder Drive
 *    "BK Replenishment Order - Arsip Bulanan", tersimpan dalam map BK_RO_MONTH_FILES_MAP
 *    sehingga pengisian/push data bulan lama tidak menimpa spreadsheet bulan aktif.
 * 2. Data tiap toko disimpan pada sheet terpisah (1 Toko = 1 Sheet) & melakukan append
 *    (meneruskan baris di bawah data sebelumnya tanpa menghapus data lama).
 * 3. Menyimpan rekap gabungan di sheet "Rekap_Semua_Toko" & hash PIN di "Database_PIN".
 * 4. Menyimpan & membaca master data toko di sheet "Master_Store" untuk sinkronisasi
 *    pembaruan admin ke perangkat user.
 * 5. Format tanggal & ID unik terjaga agar tidak bergeser zona waktu saat doGet().
 */

const CONFIG_MAP_KEY = 'BK_RO_MONTH_FILES_MAP';
const ACTIVE_MONTH_KEY = 'BK_RO_ACTIVE_MONTH';
const ARCHIVE_FOLDER_NAME = 'BK Replenishment Order - Arsip Bulanan';

const SHEET_HEADERS = [
  'No. Dokumen', 'Kriteria RO', 'Timestamp', 'Tgl Permintaan', 'Periode Bulan',
  'Nama Staff Toko', 'Kode Toko', 'Nama Toko', 'Wilayah', 'Kode Korner',
  'Group Brg', 'Model', 'Motif', 'Size',
  'Stock Fisik saat ini', 'Brg Akan Diterima Toko', 'QTY Penjualan', 'QTY Return',
  'Est.Stock Akhir', 'Qty Permintaan', 'Note', 'Status'
];

const MASTER_STORE_HEADERS = [
  'Kode Toko', 'Nama Toko', 'Wilayah', 'Grade', 'Strategi',
  'Terakhir Diubah Oleh', 'Waktu Update'
];

function getOrCreateArchiveFolder() {
  const folders = DriveApp.getFoldersByName(ARCHIVE_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(ARCHIVE_FOLDER_NAME);
}

function getMonthKey(dateObj) {
  const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  return Utilities.formatDate(dateObj || new Date(), tz, 'yyyy-MM');
}

function getMonthLabelFromKey(monthKey) {
  const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const parts = String(monthKey || '').split('-');
  if (parts.length === 2) {
    const idx = parseInt(parts[1], 10) - 1;
    return (months[idx] || parts[1]) + ' ' + parts[0];
  }
  const d = new Date();
  return months[d.getMonth()] + ' ' + d.getFullYear();
}

function formatDateCell(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return String(val);
}

function formatTimestampCell(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return val.toISOString();
  }
  return String(val);
}

function setupMonthlyRotationTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(t) {
    if (t.getHandlerFunction() === 'checkAndRotateMonthlySpreadsheet') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('checkAndRotateMonthlySpreadsheet')
    .timeBased()
    .onMonthDay(1)
    .atHour(0)
    .nearMinute(5)
    .create();
}

function ensureRekapHeader(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(SHEET_HEADERS);
    sheet.getRange(1, 1, 1, SHEET_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#431407')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
}

function ensureMasterStoreHeader(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(MASTER_STORE_HEADERS);
    sheet.getRange(1, 1, 1, MASTER_STORE_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#431407')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
}

function checkAndRotateMonthlySpreadsheet(targetMonthKey) {
  const props = PropertiesService.getScriptProperties();
  const now = new Date();
  const currentMonthKey = targetMonthKey || getMonthKey(now);

  const rawMap = props.getProperty(CONFIG_MAP_KEY);
  const monthMap = rawMap ? JSON.parse(rawMap) : {};

  if (monthMap[currentMonthKey] && monthMap[currentMonthKey].spreadsheetId) {
    try {
      const existing = SpreadsheetApp.openById(monthMap[currentMonthKey].spreadsheetId);
      props.setProperty(ACTIVE_MONTH_KEY, getMonthKey(now));
      return existing;
    } catch (e) {}
  }

  const folder = getOrCreateArchiveFolder();
  const fileTitle = 'BK Replenishment Order - ' + currentMonthKey + ' (' + getMonthLabelFromKey(currentMonthKey) + ')';
  const newSS = SpreadsheetApp.create(fileTitle);
  const newFile = DriveApp.getFileById(newSS.getId());
  newFile.moveTo(folder);

  const defaultSheet = newSS.getSheets()[0];
  defaultSheet.setName('Rekap_Semua_Toko');
  ensureRekapHeader(defaultSheet);

  // Salin Database_PIN dan Master_Store dari bulan terbaru sebelumnya jika ada
  const knownMonths = Object.keys(monthMap).sort().reverse();
  for (let i = 0; i < knownMonths.length; i++) {
    const prevEntry = monthMap[knownMonths[i]];
    if (prevEntry && prevEntry.spreadsheetId) {
      try {
        const oldSS = SpreadsheetApp.openById(prevEntry.spreadsheetId);
        const oldPinSheet = oldSS.getSheetByName('Database_PIN');
        if (oldPinSheet && !newSS.getSheetByName('Database_PIN')) {
          oldPinSheet.copyTo(newSS).setName('Database_PIN');
        }
        const oldMasterSheet = oldSS.getSheetByName('Master_Store');
        if (oldMasterSheet && !newSS.getSheetByName('Master_Store')) {
          oldMasterSheet.copyTo(newSS).setName('Master_Store');
        }
        if (oldPinSheet || oldMasterSheet) break;
      } catch (err) {}
    }
  }

  monthMap[currentMonthKey] = {
    monthKey: currentMonthKey,
    spreadsheetId: newSS.getId(),
    fileTitle: fileTitle,
    rotatedAt: now.toISOString()
  };
  props.setProperty(CONFIG_MAP_KEY, JSON.stringify(monthMap));
  props.setProperty(ACTIVE_MONTH_KEY, getMonthKey(now));
  return newSS;
}

function getOrCreateStoreSheet(ss, kodeToko, namaToko) {
  const safeCode = String(kodeToko || 'TOKO').trim();
  const safeName = String(namaToko || '').trim();
  const rawName = (safeName ? safeCode + ' - ' + safeName : safeCode)
    .replace(/[\\\/\?\*\[\]:]/g, '')
    .substring(0, 95);
  let sheet = ss.getSheetByName(rawName);
  if (!sheet) {
    sheet = ss.insertSheet(rawName);
    ensureRekapHeader(sheet);
  }
  return sheet;
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Empty POST body' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const payload = JSON.parse(e.postData.contents);
    const ss = checkAndRotateMonthlySpreadsheet(payload.monthKey);
    const action = payload.action || 'appendOrders';

    if (action === 'syncPinDatabase') {
      let pinSheet = ss.getSheetByName('Database_PIN');
      if (!pinSheet) pinSheet = ss.insertSheet('Database_PIN');
      pinSheet.clear();
      const pinHeaders = ['Kode Toko', 'Nama Toko', 'Wilayah', 'SHA256_Hash', 'Terakhir Diubah Oleh', 'Waktu Update'];
      pinSheet.appendRow(pinHeaders);
      pinSheet.getRange(1, 1, 1, pinHeaders.length)
        .setFontWeight('bold')
        .setBackground('#431407')
        .setFontColor('#FFFFFF');
      const pinRows = payload.pinRecords || [];
      pinRows.forEach(function(p) {
        pinSheet.appendRow([p.code, p.name, p.region, p.pinHash, p.updatedBy || 'System', p.updatedAt || '']);
      });
      return ContentService.createTextOutput(JSON.stringify({
        status: 'success',
        spreadsheetId: ss.getId(),
        spreadsheetUrl: ss.getUrl()
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'saveStoreMaster') {
      let storeSheet = ss.getSheetByName('Master_Store');
      if (!storeSheet) storeSheet = ss.insertSheet('Master_Store');
      storeSheet.clear();
      ensureMasterStoreHeader(storeSheet);
      const stores = payload.stores || [];
      const nowIso = new Date().toISOString();
      stores.forEach(function(s) {
        storeSheet.appendRow([
          String(s.code || s.storeCode || '').trim(),
          String(s.name || s.storeName || '').trim(),
          String(s.region || s.storeRegion || '').trim(),
          String(s.grade || '').trim(),
          String(s.strategy || '').trim(),
          String(s.updatedBy || payload.updatedBy || 'Admin').trim(),
          String(s.updatedAt || nowIso)
        ]);
      });

      if (payload.pinRecords && Array.isArray(payload.pinRecords)) {
        let pinSheet = ss.getSheetByName('Database_PIN');
        if (!pinSheet) pinSheet = ss.insertSheet('Database_PIN');
        pinSheet.clear();
        const pinHeaders = ['Kode Toko', 'Nama Toko', 'Wilayah', 'SHA256_Hash', 'Terakhir Diubah Oleh', 'Waktu Update'];
        pinSheet.appendRow(pinHeaders);
        pinSheet.getRange(1, 1, 1, pinHeaders.length)
          .setFontWeight('bold')
          .setBackground('#431407')
          .setFontColor('#FFFFFF');
        payload.pinRecords.forEach(function(p) {
          pinSheet.appendRow([p.code, p.name, p.region, p.pinHash, p.updatedBy || 'Admin', p.updatedAt || nowIso]);
        });
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: 'success',
        updated: stores.length,
        spreadsheetId: ss.getId(),
        spreadsheetUrl: ss.getUrl()
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const rows = payload.rows || [];
    let rekapSheet = ss.getSheetByName('Rekap_Semua_Toko');
    if (!rekapSheet) {
      rekapSheet = ss.insertSheet('Rekap_Semua_Toko');
    }
    ensureRekapHeader(rekapSheet);

    rows.forEach(function(r) {
      const storeSheet = getOrCreateStoreSheet(ss, r.storeCode, r.storeName);
      const rowValues = [
        r.docNumber || '-', r.roCriteria || 'RO Monthly', r.timestamp, r.requestDate, r.monthKey,
        r.staffName, r.storeCode, r.storeName, r.storeRegion, r.kornerCode, r.groupName,
        r.model || '', r.motif || r.description || '', r.size || '',
        Number(r.stockAwal) || 0, Number(r.qtyPenerimaan) || 0, Number(r.qtyPenjualan) || 0,
        Number(r.qtyReturn) || 0, Number(r.stockAkhir) || 0, Number(r.qtyPermintaan) || 0,
        r.note || '', r.status || 'Normal'
      ];
      storeSheet.appendRow(rowValues);
      rekapSheet.appendRow(rowValues);
    });

    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      inserted: rows.length,
      spreadsheetId: ss.getId(),
      spreadsheetUrl: ss.getUrl()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    const reqMonthKey = (e && e.parameter && e.parameter.monthKey) ? String(e.parameter.monthKey) : getMonthKey(new Date());
    const mode = (e && e.parameter && (e.parameter.mode || e.parameter.action)) ? String(e.parameter.mode || e.parameter.action) : '';
    const ss = checkAndRotateMonthlySpreadsheet(reqMonthKey);

    if (mode === 'getStoreMaster' || mode === 'storeMaster') {
      const masterSheet = ss.getSheetByName('Master_Store');
      const stores = [];
      if (masterSheet) {
        const masterData = masterSheet.getDataRange().getValues();
        for (let i = 1; i < masterData.length; i++) {
          const code = String(masterData[i][0] || '').trim();
          if (!code) continue;
          stores.push({
            code: code,
            name: String(masterData[i][1] || '').trim(),
            region: String(masterData[i][2] || '').trim(),
            grade: String(masterData[i][3] || '').trim(),
            strategy: String(masterData[i][4] || '').trim(),
            updatedBy: String(masterData[i][5] || '').trim(),
            updatedAt: formatTimestampCell(masterData[i][6])
          });
        }
      }

      const pinSheet = ss.getSheetByName('Database_PIN');
      const pinRecords = [];
      if (pinSheet) {
        const pinData = pinSheet.getDataRange().getValues();
        for (let j = 1; j < pinData.length; j++) {
          const pCode = String(pinData[j][0] || '').trim();
          if (!pCode) continue;
          pinRecords.push({
            code: pCode,
            name: String(pinData[j][1] || '').trim(),
            region: String(pinData[j][2] || '').trim(),
            pinHash: String(pinData[j][3] || '').trim(),
            updatedBy: String(pinData[j][4] || '').trim(),
            updatedAt: formatTimestampCell(pinData[j][5])
          });
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: 'success',
        monthKey: reqMonthKey,
        spreadsheetUrl: ss.getUrl(),
        stores: stores,
        pinRecords: pinRecords
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const rekapSheet = ss.getSheetByName('Rekap_Semua_Toko');
    const data = rekapSheet ? rekapSheet.getDataRange().getValues() : [];
    const records = [];
    const headerRow = data[0] || [];
    const hasCriteriaCol = String(headerRow[1] || '').trim() === 'Kriteria RO';
    const hasQtyPermintaanCol = headerRow.some(function(h) { return String(h || '').trim() === 'Qty Permintaan'; });

    for (let i = 1; i < data.length; i++) {
      const offset = hasCriteriaCol ? 1 : 0;
      if (!data[i][5 + offset] && !data[i][4 + offset]) continue;
      const reqDate = formatDateCell(data[i][2 + offset]);
      const mk = formatDateCell(data[i][3 + offset]) || reqMonthKey;
      records.push({
        id: 'GS-' + reqMonthKey + '-' + i,
        docNumber: String(data[i][0] || '-'),
        roCriteria: hasCriteriaCol ? (String(data[i][1] || 'RO Monthly')) : 'RO Monthly',
        timestamp: formatTimestampCell(data[i][1 + offset]),
        requestDate: reqDate,
        monthKey: /^d{4}-d{2}$/.test(mk) ? mk : reqMonthKey,
        staffName: String(data[i][4 + offset] || ''),
        storeCode: String(data[i][5 + offset] || ''),
        storeName: String(data[i][6 + offset] || ''),
        storeRegion: String(data[i][7 + offset] || ''),
        kornerCode: String(data[i][8 + offset] || ''),
        groupName: String(data[i][9 + offset] || ''),
        model: String(data[i][10 + offset] || ''),
        motif: String(data[i][11 + offset] || ''),
        size: String(data[i][12 + offset] || ''),
        stockAwal: Number(data[i][13 + offset]) || 0,
        qtyPenerimaan: Number(data[i][14 + offset]) || 0,
        qtyPenjualan: Number(data[i][15 + offset]) || 0,
        qtyReturn: Number(data[i][16 + offset]) || 0,
        stockAkhir: Number(data[i][17 + offset]) || 0,
        qtyPermintaan: hasQtyPermintaanCol ? (Number(data[i][18 + offset]) || 0) : 0,
        note: String(data[i][(hasQtyPermintaanCol ? 19 : 18) + offset] || ''),
        status: String(data[i][(hasQtyPermintaanCol ? 20 : 19) + offset] || 'Normal'),
        synced: true
      });
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      monthKey: reqMonthKey,
      spreadsheetUrl: ss.getUrl(),
      records: records
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
