// =========================================================================
// MODUL KONSOLIDASI EKSTRA & BACKUP DATABASE ISLAM MART:
// 1. Integrasi Omzet & HPP Bazar, Kantin Daycare & Order Wali Santri (SNT)
//    ke Laporan Keuangan Standar Ritel (Laba Rugi, Neraca & Arus Kas)
// 2. Backup Full Database 1-Klik (Format JSON & Excel Multi-Sheet)
// =========================================================================

const DAFTAR_TABEL_BACKUP = [
  'users',
  'master_barang',
  'master_santri',
  'master_aset',
  'pembelian_faktur',
  'pembelian_items',
  'pos_transaksi',
  'transaksi_pos',
  'pos_shifts',
  'pos_retur',
  'mutasi_stok',
  'request_order_dc',
  'retur_cabang_dc',
  'retur_supplier_dc',
  'retur_badstock',
  'kartu_stok',
  'stock_opname',
  'promo_jsm',
  'biaya_operasional',
  'keuangan_saldo_awal',
  'keuangan_piutang_karyawan',
  'keuangan_mutasi_kas_bank',
  'keuangan_tutup_buku',
  'bazar_barang',
  'bazar_transaksi',
  'orders',
  'purchase_orders',
  'stok_permak',
  'produksi_permak'
];

// =========================================================================
// 1. INTEGRASI OMZET BAZAR, KANTIN DAYCARE & ORDER SANTRI KE STANDAR RITEL
// =========================================================================
function parseItemsAman(rawItems) {
  if (Array.isArray(rawItems)) return rawItems;
  if (typeof rawItems === 'string' && rawItems.trim()) {
    try {
      var parsed = JSON.parse(rawItems);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  return [];
}

async function fetchBazarBulanIni(bulan) {
  var start = bulan + '-01';
  var parts = bulan.split('-');
  var lastDay = new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  var end = `${bulan}-${String(lastDay).padStart(2, '0')}`;

  for (var tbl of ['bazar_transaksi', 'transaksi_bazar']) {
    try {
      const { data, error } = await supaClient
        .from(tbl)
        .select('*')
        .gte('tanggal', start)
        .lte('tanggal', end)
        .limit(3000);
      if (!error && Array.isArray(data)) return data;
    } catch (e) { /* lanjut kandidat tabel */ }
  }
  return [];
}

async function fetchOrderSantriBulanIni(bulan) {
  var start = bulan + '-01';
  var parts = bulan.split('-');
  var lastDay = new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  var end = `${bulan}-${String(lastDay).padStart(2, '0')}`;

  for (var tbl of ['orders', 'purchase_orders', 'order_barang']) {
    try {
      const { data, error } = await supaClient
        .from(tbl)
        .select('*')
        .gte('tanggal', start)
        .lte('tanggal', end)
        .limit(3000);
      if (!error && Array.isArray(data)) return data;
    } catch (e) { /* lanjut kandidat tabel */ }
  }
  return [];
}

async function integrasikanBazarDanOrderSantriKeStandar() {
  var d = window.lastStandarKeuReport;
  if (!d) return;

  // Simpan baseline POS Toko murni sebelum digabung
  d.omzetPosToko = d.penjualanBersih;
  d.hppPosToko = d.totalHpp;
  d.omzetBazarDaycare = 0;
  d.hppBazarDaycare = 0;
  d.omzetOrderSantri = 0;
  d.hppOrderSantri = 0;
  d.orderSantriBelumSelesai = 0;

  // Jika periode sudah ditutup permanen (snapshot), jangan ubah angka terkunci
  if (d.isClosedSnapshot) {
    renderBannerSumberOmzet();
    return;
  }

  var unitFilter = d.unitFilter;
  var matchUnit = (uVal) => {
    if (unitFilter === 'ALL') return true;
    return String(uVal || '').trim().toLowerCase() === unitFilter.toLowerCase();
  };

  try {
    const [bazarRows, orderRows, masterRes] = await Promise.all([
      fetchBazarBulanIni(d.bulan),
      fetchOrderSantriBulanIni(d.bulan),
      supaClient.from('master_barang').select('barcode, nama, harga_beli, kategori')
    ]);

    var masterByBc = {};
    var masterByNm = {};
    (masterRes.data || []).forEach(m => {
      var info = {
        harga_beli: Number(m.harga_beli) || 0,
        kategori: typeof normalizeKategoriRitel === 'function' ? normalizeKategoriRitel(m.kategori) : 'Kategori Lainnya'
      };
      if (m.barcode) masterByBc[String(m.barcode).trim()] = info;
      if (m.nama) masterByNm[String(m.nama).trim().toLowerCase()] = info;
    });

    // A. Hitung Omzet & HPP Bazar / Kantin Daycare (Jenis = PENJUALAN)
    var bazarTunai = 0;
    var bazarBank = 0;

    bazarRows
      .filter(b => String(b.jenis || '').toUpperCase() === 'PENJUALAN' && matchUnit(b.im || b.unit || b.unit_toko))
      .forEach(b => {
        var omzetRow = Number(b.total_nominal || b.total || b.nominal || 0);
        var qtyRow = Number(b.qty) || 1;
        var hbRow = Number(b.harga_beli || b.modal || 0);
        var hppRow = Number(b.total_modal) || (hbRow > 0 ? qtyRow * hbRow : Math.max(0, omzetRow - (Number(b.untung_rugi || b.untung || 0))));
        var metode = String(b.metode_bayar || b.metode || 'Cash').toLowerCase();

        d.omzetBazarDaycare += omzetRow;
        d.hppBazarDaycare += hppRow;

        if (metode.includes('cash') || metode.includes('tunai')) bazarTunai += omzetRow;
        else bazarBank += omzetRow;

        if (d.katStats && d.katStats['Kategori Lainnya']) {
          d.katStats['Kategori Lainnya'].omzet += omzetRow;
          d.katStats['Kategori Lainnya'].hpp += hppRow;
          d.katStats['Kategori Lainnya'].qtyTerjual += qtyRow;
        }
      });

    // B. Hitung Omzet & HPP Pesanan Online Wali Santri (Kode SNT-* & Status Selesai)
    var santriBank = 0;

    orderRows
      .filter(o => {
        var kode = String(o.no_po || o.kode_po || o.kode_order || '').toUpperCase();
        var isSantri = kode.startsWith('SNT') || String(o.tipe || '').toLowerCase().includes('santri');
        return isSantri && matchUnit(o.im || o.unit_toko);
      })
      .forEach(o => {
        var status = String(o.status || '').trim().toLowerCase();
        var totalOrd = Number(o.total_estimasi || o.total_nominal || o.total || 0);

        if (status !== 'selesai') {
          if (status !== 'batal' && status !== 'dibatalkan') {
            d.orderSantriBelumSelesai += totalOrd;
          }
          return;
        }

        var items = parseItemsAman(o.items);
        var hppOrd = 0;
        var sumSubItems = 0;

        items.forEach(it => {
          var q = Number(it.qty) || 0;
          var hJual = Number(it.harga_jual || it.harga || 0);
          var sub = Number(it.subtotal) || (q * hJual);
          var mRef = masterByBc[String(it.barcode || '').trim()] || masterByNm[String(it.nama || it.nama_barang || '').trim().toLowerCase()] || null;
          var hb = Number(it.harga_beli) || (mRef ? mRef.harga_beli : 0);
          var kat = it.kategori
            ? (typeof normalizeKategoriRitel === 'function' ? normalizeKategoriRitel(it.kategori) : 'Kategori Lainnya')
            : (mRef ? mRef.kategori : 'Kategori Lainnya');

          sumSubItems += sub;
          hppOrd += q * hb;

          if (d.katStats && d.katStats[kat]) {
            d.katStats[kat].omzet += sub;
            d.katStats[kat].hpp += q * hb;
            d.katStats[kat].qtyTerjual += q;
          }
        });

        var omzetFinalOrd = totalOrd > 0 ? totalOrd : sumSubItems;
        var selisihKodeUnik = omzetFinalOrd - sumSubItems;
        if (Math.abs(selisihKodeUnik) >= 1 && d.katStats && d.katStats['Kategori Lainnya']) {
          d.katStats['Kategori Lainnya'].omzet += selisihKodeUnik;
        }

        d.omzetOrderSantri += omzetFinalOrd;
        d.hppOrderSantri += hppOrd;
        santriBank += omzetFinalOrd; // Pembayaran wali santri masuk melalui transfer/QRIS ke rekening bank
      });

    // C. Gabungkan ke Komponen Laba Rugi, Neraca & Arus Kas
    d.penjualanTunai += bazarTunai;
    d.penjualanNonTunai += (bazarBank + santriBank);
    d.penjualanBersih = d.penjualanTunai + d.penjualanNonTunai;
    d.totalHpp += (d.hppBazarDaycare + d.hppOrderSantri);
    d.labaKotor = d.penjualanBersih - d.totalHpp;
    d.labaBersih = d.labaKotor - d.totalSeluruhBebanOps + d.penyesuaianPersediaanNet + d.selisihKasShift;

    d.kasTunaiAkhir += bazarTunai;
    d.saldoBankAkhir += (bazarBank + santriBank);
    d.totalAset = d.kasTunaiAkhir + d.saldoBankAkhir + d.persediaanAkhirTotal + d.totalPiutangKaryawanAktif + d.nilaiAsetTetap;
    d.penyesuaianEkuitas = d.totalAset - d.totalHutangDagang - (d.modalYayasan + d.labaDitahan + d.labaBersih);
    d.totalEkuitas = d.modalYayasan + d.labaDitahan + d.labaBersih + d.penyesuaianEkuitas;

    if (typeof renderStandarKeuKpi === 'function') renderStandarKeuKpi();
    if (window.activeStandarKeuView === 'kasbank' && typeof renderBukuKasBankView === 'function') {
      renderBukuKasBankView();
    } else if (typeof renderStandarKeuView === 'function') {
      renderStandarKeuView();
    }
    renderBannerSumberOmzet();
  } catch (err) {
    console.warn('Integrasi omzet bazar/santri:', err.message);
  }
}

function renderBannerSumberOmzet() {
  var d = window.lastStandarKeuReport;
  var area = document.getElementById('stdKeuContentArea');
  if (!d || !area) return;

  var existing = document.getElementById('stdKeuKanalOmzetBox');
  if (existing) existing.remove();

  if (window.activeStandarKeuView !== 'pnl' && window.activeStandarKeuView !== 'cashflow') return;

  var box = document.createElement('div');
  box.id = 'stdKeuKanalOmzetBox';
  box.className = 'mb-3 p-3 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs';
  box.innerHTML = `
    <div>
      <span class="text-[10px] font-bold uppercase text-slate-400 block">1. Kasir POS Toko</span>
      <b class="font-mono text-slate-800">${fmtRpKeu(d.omzetPosToko || 0)}</b>
    </div>
    <div>
      <span class="text-[10px] font-bold uppercase text-slate-400 block">2. Bazar & Kantin Daycare</span>
      <b class="font-mono text-amber-800">${fmtRpKeu(d.omzetBazarDaycare || 0)}</b>
    </div>
    <div>
      <span class="text-[10px] font-bold uppercase text-slate-400 block">3. Portal Wali Santri (Selesai)</span>
      <b class="font-mono text-teal-800">${fmtRpKeu(d.omzetOrderSantri || 0)}</b>
    </div>
    <div>
      <span class="text-[10px] font-bold uppercase text-slate-400 block">Order Santri Belum Selesai</span>
      <b class="font-mono text-slate-500">${fmtRpKeu(d.orderSantriBelumSelesai || 0)}</b>
    </div>
  `;
  area.prepend(box);
}

// =========================================================================
// 2. BACKUP DATABASE 1-KLIK (JSON FULL BACKUP & EXCEL MULTI-SHEET)
// =========================================================================
function injectTombolBackupDatabase() {
  // 1. Pasang tombol Backup di halaman Kelola Karyawan (Admin)
  var btnTambahUser = document.querySelector('#tab-user-management button[onclick*="openUserFormModal"]');
  if (btnTambahUser && btnTambahUser.parentElement && !document.getElementById('btnAdminBackupDb')) {
    var wrap = document.createElement('div');
    wrap.className = 'flex flex-wrap items-center gap-2';
    btnTambahUser.parentElement.insertBefore(wrap, btnTambahUser);

    var btnBackup = document.createElement('button');
    btnBackup.type = 'button';
    btnBackup.id = 'btnAdminBackupDb';
    btnBackup.className = 'px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow active:scale-95 transition';
    btnBackup.innerHTML = '<i class="fa-solid fa-database text-amber-400"></i> <span>Backup Database</span>';
    btnBackup.onclick = bukaModalBackupDatabase;

    wrap.appendChild(btnBackup);
    wrap.appendChild(btnTambahUser);
  }

  // 2. Pasang juga di halaman Log Aktivitas (CCTV Sistem)
  var btnRefreshLog = document.querySelector('#tab-system-logs button[onclick*="loadSystemLogs"]');
  if (btnRefreshLog && btnRefreshLog.parentElement && !document.getElementById('btnLogBackupDb')) {
    var btnBackupLog = document.createElement('button');
    btnBackupLog.type = 'button';
    btnBackupLog.id = 'btnLogBackupDb';
    btnBackupLog.className = 'px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition';
    btnBackupLog.innerHTML = '<i class="fa-solid fa-database text-amber-400"></i> <span>Backup DB</span>';
    btnBackupLog.onclick = bukaModalBackupDatabase;
    btnRefreshLog.parentElement.insertBefore(btnBackupLog, btnRefreshLog);
  }

  // 3. Buat Modal Backup Database
  if (!document.getElementById('backupDatabaseModal')) {
    var modal = document.createElement('div');
    modal.id = 'backupDatabaseModal';
    modal.style.display = 'none';
    modal.className = 'fixed inset-0 bg-slate-900/75 backdrop-blur-xs z-[90] items-center justify-center p-4';
    modal.innerHTML = `
      <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center text-base">
              <i class="fa-solid fa-database"></i>
            </div>
            <div>
              <h3 class="font-black text-sm">Backup Database Islam Mart</h3>
              <p class="text-[11px] text-slate-300">Unduh salinan cadangan seluruh tabel operasional & keuangan.</p>
            </div>
          </div>
          <button type="button" onclick="document.getElementById('backupDatabaseModal').style.display='none'" class="w-8 h-8 rounded-full bg-white/15 font-black">✕</button>
        </div>

        <div class="p-5 space-y-3 text-xs">
          <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 leading-relaxed">
            <b>Disarankan backup rutin setiap pekan</b> atau sebelum melakukan penghapusan massal / reset data stock opname.
          </div>

          <button type="button" onclick="eksekusiBackupDatabase('JSON')"
            class="w-full p-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-left flex items-center justify-between gap-3 shadow-sm transition active:scale-98">
            <div>
              <div class="font-black text-sm flex items-center gap-2">
                <i class="fa-solid fa-file-code text-amber-400"></i> 1. Download Full Backup (.JSON)
              </div>
              <div class="text-[11px] text-slate-300 mt-0.5">Cadangan utuh 100% seluruh tabel untuk pemulihan teknis.</div>
            </div>
            <i class="fa-solid fa-download text-amber-400"></i>
          </button>

          <button type="button" onclick="eksekusiBackupDatabase('EXCEL')"
            class="w-full p-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-left flex items-center justify-between gap-3 shadow-sm transition active:scale-98">
            <div>
              <div class="font-black text-sm flex items-center gap-2">
                <i class="fa-solid fa-file-excel"></i> 2. Download Arsip Excel Multi-Sheet (.XLSX)
              </div>
              <div class="text-[11px] text-emerald-100 mt-0.5">Setiap tabel database tersusun rapi dalam sheet terpisah.</div>
            </div>
            <i class="fa-solid fa-download"></i>
          </button>

          <div id="backupStatusLog" class="text-[11px] text-slate-500 font-semibold text-center pt-1"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }
}

function bukaModalBackupDatabase() {
  var modal = document.getElementById('backupDatabaseModal');
  var statusEl = document.getElementById('backupStatusLog');
  if (statusEl) statusEl.innerText = '';
  if (modal) modal.style.display = 'flex';
}

async function eksekusiBackupDatabase(formatType) {
  var statusEl = document.getElementById('backupStatusLog');
  showLoading('Mengambil seluruh data tabel dari server...');

  var hasilBackup = {};
  var totalBaris = 0;
  var tabelTerisi = 0;

  try {
    for (var tbl of DAFTAR_TABEL_BACKUP) {
      if (statusEl) statusEl.innerText = `Memindai tabel: ${tbl}...`;
      try {
        const { data, error } = await supaClient.from(tbl).select('*').limit(10000);
        if (!error && Array.isArray(data)) {
          hasilBackup[tbl] = data;
          totalBaris += data.length;
          if (data.length > 0) tabelTerisi++;
        }
      } catch (e) { /* abaikan tabel yang belum dibuat */ }
    }

    var now = new Date();
    var stamp = `${now.toISOString().split('T')[0]}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

    if (formatType === 'JSON') {
      var payload = {
        sistem: 'Islam Mart ERP & Retail Management',
        exported_at: now.toISOString(),
        exported_by: currentUser ? currentUser.nama : 'Admin',
        total_tables: tabelTerisi,
        total_records: totalBaris,
        tables: hasilBackup
      };

      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = `Backup_Full_IslamMart_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } else {
      if (typeof XLSX === 'undefined') {
        hideLoading();
        return showToast('Library Excel belum siap.', 'error');
      }

      var wb = XLSX.utils.book_new();
      Object.entries(hasilBackup).forEach(([tblName, rows]) => {
        if (!rows || rows.length === 0) return;
        var cleanRows = rows.map(r => {
          var obj = {};
          Object.keys(r).forEach(k => {
            var val = r[k];
            if (val !== null && typeof val === 'object') val = JSON.stringify(val);
            if (typeof val === 'string' && val.length > 32000) {
              val = val.slice(0, 32000) + '...[TRUNCATED]';
            }
            obj[k] = val;
          });
          return obj;
        });

        var ws = XLSX.utils.json_to_sheet(cleanRows);
        var sheetName = tblName.slice(0, 31); // Batas maksimal nama sheet Excel = 31 karakter
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      });

      XLSX.writeFile(wb, `Backup_Excel_IslamMart_${stamp}.xlsx`);
    }

    hideLoading();
    if (statusEl) {
      statusEl.innerText = `✔ Selesai! ${tabelTerisi} tabel (${totalBaris.toLocaleString('id-ID')} baris data) berhasil diunduh.`;
    }
    showToast(`Backup ${formatType} (${totalBaris.toLocaleString('id-ID')} data) berhasil diunduh!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal membuat backup: ' + err.message, 'error');
  }
}

// =========================================================================
// INISIALISASI & HOOK KE LAPORAN STANDAR RITEL
// =========================================================================
function initKonsolidasiEkstra() {
  injectTombolBackupDatabase();

  var origLoadPrev = window.loadStandarLaporanKeuangan;
  if (typeof origLoadPrev === 'function' && !origLoadPrev._ekstraWrapped) {
    window.loadStandarLaporanKeuangan = async function () {
      await origLoadPrev.apply(this, arguments);
      await integrasikanBazarDanOrderSantriKeStandar();
    };
    window.loadStandarLaporanKeuangan._ekstraWrapped = true;
  }

  var origSwitchView = window.switchStandarKeuView;
  if (typeof origSwitchView === 'function' && !origSwitchView._ekstraBannerWrapped) {
    window.switchStandarKeuView = function () {
      origSwitchView.apply(this, arguments);
      renderBannerSumberOmzet();
    };
    window.switchStandarKeuView._ekstraBannerWrapped = true;
  }
}

window.addEventListener('DOMContentLoaded', initKonsolidasiEkstra);
window.addEventListener('load', initKonsolidasiEkstra);