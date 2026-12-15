// =========================================================================
// MODUL STANDAR LAPORAN KEUANGAN RITEL MODERN (ISLAM MART)
// Mencakup:
// 1. Laba Rugi Bertingkat (Penjualan & HPP per Kategori, Gaji Karyawan, OpEx, Penyesuaian Persediaan)
// 2. Neraca (Kas, Bank, Persediaan per Kategori, Piutang Karyawan, Aset Tetap, Hutang, Ekuitas)
// 3. Analisa Penjualan, Margin & Persediaan per Kategori
// 4. Buku Pembantu Piutang Karyawan (Kasbon & Potong Gaji)
// 5. Arus Kas & Analisa Umur Hutang Supplier
// 6. Rincian Audit Penyesuaian Persediaan (Stock Opname & Bad Stock)
// =========================================================================

window.lastStandarKeuReport = null;
window.activeStandarKeuView = 'pnl';

const KATEGORI_RITEL_URUT = [
  'Makanan',
  'Minuman',
  'ATK',
  'Pembersih',
  'Pembersih Badan',
  'Seragam dan Pakaian',
  'Kategori Lainnya'
];

function normalizeKategoriRitel(raw) {
  var s = String(raw || '').trim().toLowerCase();
  if (!s) return 'Kategori Lainnya';
  // Cek "pembersih badan" lebih dulu sebelum "pembersih" agar tidak tertukar
  if (s.includes('pembersih badan') || s.includes('sabun mandi') || s.includes('shampo') || s.includes('pasta gigi') || s.includes('toiletries')) {
    return 'Pembersih Badan';
  }
  if (s.includes('pembersih') || s.includes('detergen') || s.includes('sabun cuci') || s.includes('pewangi')) {
    return 'Pembersih';
  }
  if (s.includes('seragam') || s.includes('pakaian') || s.includes('baju') || s.includes('kerudung') || s.includes('jilbab')) {
    return 'Seragam dan Pakaian';
  }
  if (s.includes('minuman')) return 'Minuman';
  if (s.includes('makanan')) return 'Makanan';
  if (s.includes('atk') || s.includes('alat tulis')) return 'ATK';
  return 'Kategori Lainnya';
}

function fmtRpKeu(val) {
  var n = Math.round(Number(val) || 0);
  if (n < 0) return '(Rp ' + Math.abs(n).toLocaleString('id-ID') + ')';
  return 'Rp ' + n.toLocaleString('id-ID');
}

function fmtPctKeu(part, total) {
  if (!total || Number(total) === 0) return '0,00%';
  var pct = (Number(part) / Number(total)) * 100;
  return pct.toFixed(2).replace('.', ',') + '%';
}

// =========================================================================
// 1. INJEKSI UI TAB "4. STANDAR RITEL" DI MENU KEUANGAN
// =========================================================================
function initStandarKeuanganUI() {
  var section = document.getElementById('tab-keuangan-retail');
  if (!section || document.getElementById('btnKeuSubStandar')) return;

  var btnLaba = document.getElementById('btnKeuSubLaba');
  if (btnLaba && btnLaba.parentElement) {
    var navBar = btnLaba.parentElement;
    navBar.className = 'max-w-3xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-sm';

    var btnStd = document.createElement('button');
    btnStd.type = 'button';
    btnStd.id = 'btnKeuSubStandar';
    btnStd.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
    btnStd.innerHTML = '<i class="fa-solid fa-scale-balanced text-emerald-600"></i> <span>4. Standar Ritel</span>';
    btnStd.onclick = function () { switchKeuSubTab('standar'); };
    navBar.appendChild(btnStd);
  }

  var pane = document.createElement('div');
  pane.id = 'keuSubTabStandar';
  pane.style.display = 'none';
  pane.className = 'space-y-4';
  pane.innerHTML = `
    <div class="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
      <!-- HEADER & FILTER -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div>
          <h2 class="text-sm sm:text-base font-black text-slate-800 flex items-center gap-2">
            <i class="fa-solid fa-scale-balanced text-emerald-600"></i> Standar Laporan Keuangan Ritel Islam Mart
          </h2>
          <p class="text-[11px] text-slate-500">COA Terstandar: Penjualan & Persediaan per Kategori, Gaji Karyawan, Piutang Karyawan & Penyesuaian Persediaan.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <input type="month" id="stdKeuBulan" onchange="loadStandarLaporanKeuangan()" class="px-3 py-2 bg-slate-50 border rounded-xl font-bold">
          <select id="stdKeuUnit" onchange="loadStandarLaporanKeuangan()" class="px-3 py-2 bg-slate-50 border rounded-xl font-bold">
            <option value="ALL">Konsolidasi Semua Unit</option>
            <option value="Banin">Toko IM Banin</option>
            <option value="Banat">Toko IM Banat</option>
            <option value="Kantin Daycare">Kantin Daycare</option>
            <option value="Gudang Pusat">Gudang Pusat (DC)</option>
          </select>
          <button type="button" onclick="bukaModalPiutangKaryawan()" class="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-900 rounded-xl font-black flex items-center gap-1.5">
            <i class="fa-solid fa-user-tag"></i> + Piutang Karyawan
          </button>
          <button type="button" onclick="bukaModalSaldoAwalKeu()" class="px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-xl font-black flex items-center gap-1.5">
            <i class="fa-solid fa-sliders"></i> Saldo Awal
          </button>
          <button type="button" onclick="exportExcelStandarRitel()" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black flex items-center gap-1.5 shadow-xs">
            <i class="fa-solid fa-file-excel"></i> Excel 6-Sheet
          </button>
          <button type="button" onclick="cetakPaketKeuanganRitelA4()" class="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black flex items-center gap-1.5 shadow-xs">
            <i class="fa-solid fa-print"></i> Cetak A4
          </button>
        </div>
      </div>

      <!-- KPI RINGKASAN RITEL -->
      <div id="stdKeuKpiBar" class="grid grid-cols-2 lg:grid-cols-6 gap-2.5"></div>

      <!-- NAVIGASI 6 LAPORAN STANDAR -->
      <div class="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
        <button type="button" id="stdViewBtn_pnl" onclick="switchStandarKeuView('pnl')" class="px-3 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white">1. Laba Rugi (P&L)</button>
        <button type="button" id="stdViewBtn_neraca" onclick="switchStandarKeuView('neraca')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">2. Neraca (Posisi Keuangan)</button>
        <button type="button" id="stdViewBtn_kategori" onclick="switchStandarKeuView('kategori')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">3. Penjualan & Stok Kategori</button>
        <button type="button" id="stdViewBtn_piutang" onclick="switchStandarKeuView('piutang')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">4. Piutang Karyawan</button>
        <button type="button" id="stdViewBtn_cashflow" onclick="switchStandarKeuView('cashflow')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">5. Arus Kas & Hutang</button>
        <button type="button" id="stdViewBtn_penyesuaian" onclick="switchStandarKeuView('penyesuaian')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">6. Penyesuaian Persediaan</button>
      </div>

      <!-- AREA KONTEN LAPORAN -->
      <div id="stdKeuContentArea" class="overflow-x-auto"></div>
    </div>

    <!-- MODAL 1: INPUT PIUTANG KARYAWAN (KASBON / BELANJA KREDIT) -->
    <div id="stdKeuPiutangModal" style="display:none;" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] items-center justify-center p-4">
      <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-4 bg-indigo-900 text-white flex items-center justify-between">
          <div>
            <h3 class="font-black text-sm">Catat Piutang Karyawan (Kasbon)</h3>
            <p class="text-[11px] text-indigo-200">Masuk ke Aset Lancar (1-1400) hingga dilunasi / dipotong gaji.</p>
          </div>
          <button type="button" onclick="document.getElementById('stdKeuPiutangModal').style.display='none'" class="w-8 h-8 rounded-full bg-white/15 font-black">✕</button>
        </div>
        <form onsubmit="simpanPiutangKaryawan(event)" class="p-5 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Tanggal *</label>
              <input type="date" id="pkTanggal" required class="w-full p-2.5 bg-slate-50 border rounded-xl font-bold">
            </div>
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Unit Kerja *</label>
              <select id="pkUnitToko" required class="w-full p-2.5 bg-slate-50 border rounded-xl font-bold">
                <option value="Banin">Banin</option>
                <option value="Banat">Banat</option>
                <option value="Gudang Pusat">Gudang Pusat</option>
                <option value="Kantin Daycare">Kantin Daycare</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Nama Karyawan *</label>
            <input type="text" id="pkNamaKaryawan" required placeholder="Ketik nama lengkap karyawan..." class="w-full p-2.5 bg-slate-50 border rounded-xl font-bold">
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Jenis Piutang *</label>
              <select id="pkJenis" required class="w-full p-2.5 bg-slate-50 border rounded-xl font-bold">
                <option value="Kasbon Tunai">Kasbon Tunai</option>
                <option value="Belanja Kredit Toko">Belanja Kredit Toko</option>
                <option value="Pinjaman Darurat">Pinjaman Darurat</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Nominal (Rp) *</label>
              <input type="number" id="pkNominal" min="1" required placeholder="0" class="w-full p-2.5 bg-slate-50 border rounded-xl font-mono font-black text-right">
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Keterangan (Opsional)</label>
            <input type="text" id="pkKeterangan" placeholder="Contoh: Potong gaji akhir bulan..." class="w-full p-2.5 bg-slate-50 border rounded-xl">
          </div>
          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="document.getElementById('stdKeuPiutangModal').style.display='none'" class="px-4 py-2 bg-slate-100 rounded-xl font-bold">Batal</button>
            <button type="submit" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black">Simpan Piutang</button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL 2: ATUR SALDO AWAL KAS, BANK & MODAL YAYASAN -->
    <div id="stdKeuSaldoModal" style="display:none;" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] items-center justify-center p-4">
      <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 class="font-black text-sm">Saldo Awal Kas, Bank & Modal Yayasan</h3>
            <p class="text-[11px] text-slate-300">Basis posisi awal Laporan Neraca & Arus Kas bulan ini.</p>
          </div>
          <button type="button" onclick="document.getElementById('stdKeuSaldoModal').style.display='none'" class="w-8 h-8 rounded-full bg-white/15 font-black">✕</button>
        </div>
        <form onsubmit="simpanSaldoAwalKeu(event)" class="p-5 space-y-3 text-xs">
          <div>
            <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Periode Berlaku</label>
            <input type="month" id="saKeuPeriode" required class="w-full p-2.5 bg-slate-100 border rounded-xl font-bold" readonly>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Saldo Awal Kas Tunai (Rp)</label>
              <input type="number" id="saKeuKasTunai" min="0" value="0" class="w-full p-2.5 bg-slate-50 border rounded-xl font-mono font-bold text-right">
            </div>
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Saldo Awal Bank BRI/BSI (Rp)</label>
              <input type="number" id="saKeuSaldoBank" min="0" value="0" class="w-full p-2.5 bg-slate-50 border rounded-xl font-mono font-bold text-right">
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Modal Awal Yayasan (Rp)</label>
              <input type="number" id="saKeuModalYayasan" min="0" value="0" class="w-full p-2.5 bg-slate-50 border rounded-xl font-mono font-bold text-right">
            </div>
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Laba Ditahan Lalu (Rp)</label>
              <input type="number" id="saKeuLabaDitahan" value="0" class="w-full p-2.5 bg-slate-50 border rounded-xl font-mono font-bold text-right">
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Catatan (Opsional)</label>
            <input type="text" id="saKeuCatatan" placeholder="Contoh: Saldo hasil opname akhir bulan lalu" class="w-full p-2.5 bg-slate-50 border rounded-xl">
          </div>
          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="document.getElementById('stdKeuSaldoModal').style.display='none'" class="px-4 py-2 bg-slate-100 rounded-xl font-bold">Batal</button>
            <button type="submit" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black">Simpan Saldo Awal</button>
          </div>
        </form>
      </div>
    </div>
  `;
  section.appendChild(pane);

  // Hubungkan ke switchKeuSubTab bawaan
  var origSwitchKeu = window.switchKeuSubTab;
  if (typeof origSwitchKeu === 'function' && !origSwitchKeu._stdWrapped) {
    window.switchKeuSubTab = function (sub) {
      var pStd = document.getElementById('keuSubTabStandar');
      var bStd = document.getElementById('btnKeuSubStandar');
      if (pStd) pStd.style.display = 'none';
      if (bStd) bStd.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';

      if (sub === 'standar') {
        ['keuSubTabSetoran', 'keuSubTabBiaya', 'keuSubTabLaba'].forEach(id => {
          var el = document.getElementById(id);
          if (el) el.style.display = 'none';
        });
        ['btnKeuSubSetoran', 'btnKeuSubBiaya', 'btnKeuSubLaba'].forEach(id => {
          var btn = document.getElementById(id);
          if (btn) btn.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
        });

        if (pStd) pStd.style.display = 'block';
        if (bStd) bStd.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 bg-emerald-600 text-white shadow-sm';
        loadStandarLaporanKeuangan();
        return;
      }

      origSwitchKeu.apply(this, arguments);
    };
    window.switchKeuSubTab._stdWrapped = true;
  }
}

function switchStandarKeuView(viewName) {
  window.activeStandarKeuView = viewName;
  ['pnl', 'neraca', 'kategori', 'piutang', 'cashflow', 'penyesuaian'].forEach(v => {
    var btn = document.getElementById('stdViewBtn_' + v);
    if (btn) {
      btn.className = (v === viewName)
        ? 'px-3 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white shadow-2xs'
        : 'px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white';
    }
  });
  renderStandarKeuView();
}

// =========================================================================
// 2. PENGAMBILAN & KALKULASI DATA AKUNTANSI RITEL
// =========================================================================
async function querySafeMonth(tables, bulan, dateCol) {
  var start = bulan + '-01';
  var parts = bulan.split('-');
  var lastDay = new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  var end = `${bulan}-${String(lastDay).padStart(2, '0')}`;

  for (var t of tables) {
    try {
      const { data, error } = await supaClient
        .from(t)
        .select('*')
        .gte(dateCol, start)
        .lte(dateCol, end)
        .limit(4000);
      if (!error && Array.isArray(data)) return data;
    } catch (e) { /* lanjut kandidat tabel */ }
  }
  return [];
}

async function querySafeAll(tables) {
  for (var t of tables) {
    try {
      const { data, error } = await supaClient.from(t).select('*').limit(4000);
      if (!error && Array.isArray(data)) return data;
    } catch (e) { /* lanjut kandidat tabel */ }
  }
  return [];
}

async function loadStandarLaporanKeuangan() {
  var inpBulan = document.getElementById('stdKeuBulan');
  if (inpBulan && !inpBulan.value) {
    inpBulan.value = new Date().toISOString().slice(0, 7);
  }
  var bulan = inpBulan?.value || new Date().toISOString().slice(0, 7);
  var unitFilter = document.getElementById('stdKeuUnit')?.value || 'ALL';

  var area = document.getElementById('stdKeuContentArea');
  if (area) area.innerHTML = '<div class="py-10 text-center text-slate-400 font-bold">Menyusun laporan keuangan standar ritel...</div>';

  try {
    const [
      posRows,
      fakturBulan,
      allFakturTempo,
      biayaRows,
      allBarang,
      allAset,
      soRows,
      badStockRows,
      shiftRows,
      piutangKaryawanAll,
      saldoAwalRes
    ] = await Promise.all([
      querySafeMonth(['pos_transaksi', 'transaksi_pos'], bulan, 'tanggal'),
      querySafeMonth(['pembelian_faktur'], bulan, 'tanggal'),
      supaClient.from('pembelian_faktur').select('*').eq('status_bayar', 'Tempo').gt('total_nominal', 0),
      querySafeMonth(['biaya_operasional', 'keuangan_biaya'], bulan, 'tanggal'),
      querySafeAll(['master_barang']),
      querySafeAll(['master_aset']),
      querySafeAll(['stock_opname']),
      querySafeMonth(['retur_badstock', 'retur_barang'], bulan, 'tanggal'),
      querySafeAll(['pos_shifts', 'pos_shift']),
      querySafeAll(['keuangan_piutang_karyawan']),
      supaClient.from('keuangan_saldo_awal').select('*').eq('periode', bulan).maybeSingle()
    ]);

    var matchUnit = (uVal) => {
      if (unitFilter === 'ALL') return true;
      return String(uVal || '').trim().toLowerCase() === unitFilter.toLowerCase();
    };

    // Siapkan peta Master Barang (HPP & Kategori) serta Struktur Kategori Ritel
    var masterByBarcode = {};
    var masterByNama = {};
    var katStats = {};
    KATEGORI_RITEL_URUT.forEach(k => {
      katStats[k] = {
        kategori: k,
        omzet: 0,
        hpp: 0,
        qtyTerjual: 0,
        stokPcs: 0,
        stokSku: 0,
        valuasiModal: 0,
        valuasiJual: 0
      };
    });

    allBarang.forEach(b => {
      var kNorm = normalizeKategoriRitel(b.kategori);
      var info = {
        harga_beli: Number(b.harga_beli) || 0,
        kategori: kNorm
      };
      if (b.barcode) masterByBarcode[String(b.barcode).trim()] = info;
      if (b.nama) masterByNama[String(b.nama).trim().toLowerCase()] = info;

      if (matchUnit(b.im)) {
        var q = Math.max(0, Number(b.qty) || 0);
        katStats[kNorm].stokSku += 1;
        katStats[kNorm].stokPcs += q;
        katStats[kNorm].valuasiModal += q * (Number(b.harga_beli) || 0);
        katStats[kNorm].valuasiJual += q * (Number(b.harga_jual) || 0);
      }
    });

    // A. PENJUALAN & HPP TOTAL + PER KATEGORI
    var penjualanTunai = 0;
    var penjualanNonTunai = 0;
    var totalHpp = 0;

    posRows.filter(r => matchUnit(r.unit_toko || r.im)).forEach(t => {
      var net = Number(t.total_belanja || t.total_nominal || t.total || 0);
      var metode = String(t.metode_bayar || 'Tunai').toLowerCase();
      if (metode.includes('tunai') || metode.includes('cash')) penjualanTunai += net;
      else penjualanNonTunai += net;

      var items = Array.isArray(t.items) ? t.items : [];
      if (items.length > 0) {
        var sumItemOmzet = 0;
        var sumItemHpp = 0;
        items.forEach(it => {
          var qty = Number(it.qty) || 0;
          var hrgJual = Number(it.harga_jual || it.harga || 0);
          var subJual = Number(it.subtotal) || (qty * hrgJual);
          var mRef = masterByBarcode[String(it.barcode || '').trim()] || masterByNama[String(it.nama || it.nama_barang || '').trim().toLowerCase()] || null;
          var hb = Number(it.harga_beli) || (mRef ? mRef.harga_beli : 0);
          var kItem = it.kategori ? normalizeKategoriRitel(it.kategori) : (mRef ? mRef.kategori : 'Kategori Lainnya');

          katStats[kItem].omzet += subJual;
          katStats[kItem].hpp += qty * hb;
          katStats[kItem].qtyTerjual += qty;

          sumItemOmzet += subJual;
          sumItemHpp += qty * hb;
        });

        // Selisih pembulatan/diskon nota dialokasikan ke Kategori Lainnya agar total klop 100%
        var selisihNota = net - sumItemOmzet;
        if (Math.abs(selisihNota) >= 1) katStats['Kategori Lainnya'].omzet += selisihNota;

        var hppRow = Number(t.total_hpp || t.total_modal || 0);
        totalHpp += hppRow > 0 ? hppRow : sumItemHpp;
      } else {
        // Fallback jika transaksi POS lama tidak menyimpan rincian items
        var hppFallback = Number(t.total_hpp || t.total_modal || 0);
        katStats['Kategori Lainnya'].omzet += net;
        katStats['Kategori Lainnya'].hpp += hppFallback;
        totalHpp += hppFallback;
      }
    });

    var penjualanBersih = penjualanTunai + penjualanNonTunai;
    var labaKotor = penjualanBersih - totalHpp;

    // B. BEBAN GAJI KARYAWAN (6-1100) & BEBAN OPERASIONAL TOKO (6-1200..6-1900)
    var totalGajiKaryawan = 0;
    var biayaOpsByKat = {
      'Plastik & Kemasan': 0,
      'Listrik & Air': 0,
      'ATK & Struk': 0,
      'Transport & Belanja': 0,
      'Perawatan & Lainnya': 0
    };

    biayaRows.filter(r => matchUnit(r.unit_toko || r.im)).forEach(b => {
      var kat = String(b.kategori || 'Perawatan & Lainnya').trim();
      var nom = Number(b.nominal) || 0;
      if (kat.toLowerCase().includes('gaji') || kat.toLowerCase().includes('upah') || kat.toLowerCase().includes('tunjangan')) {
        totalGajiKaryawan += nom;
      } else {
        if (biayaOpsByKat[kat] === undefined) biayaOpsByKat[kat] = 0;
        biayaOpsByKat[kat] += nom;
      }
    });
    var totalBebanOpsToko = Object.values(biayaOpsByKat).reduce((s, v) => s + v, 0);
    var totalSeluruhBebanOps = totalGajiKaryawan + totalBebanOpsToko;

    // C. PENYESUAIAN PERSEDIAAN (7-1100 SO & 7-1200 BAD STOCK) + SELISIH KAS (7-1300)
    var logPenyesuaianPersediaan = [];
    var rugiSO = 0;
    var lebihSO = 0;

    soRows.filter(s => matchUnit(s.unit_toko || s.im) && String(s.created_at || s.tanggal || '').startsWith(bulan)).forEach(s => {
      var selisihQty = (Number(s.stok_fisik) || 0) - (Number(s.stok_komputer) || 0);
      if (selisihQty === 0) return;
      var hb = Number(s.harga_beli) || 0;
      var nilaiDampak = selisihQty * hb;
      if (selisihQty < 0) rugiSO += Math.abs(nilaiDampak);
      else lebihSO += nilaiDampak;

      logPenyesuaianPersediaan.push({
        tanggal: String(s.created_at || s.tanggal || '').slice(0, 10),
        sumber: selisihQty < 0 ? 'Penyesuaian SO (Kurang)' : 'Penyesuaian SO (Lebih)',
        unit: s.unit_toko || s.im || '-',
        barang: s.nama_barang || s.nama || '-',
        qty: selisihQty,
        nilai: nilaiDampak,
        keterangan: `Komputer: ${s.stok_komputer} → Fisik: ${s.stok_fisik}`
      });
    });

    var rugiBadStock = 0;
    badStockRows.filter(r => matchUnit(r.unit_toko || r.im) && String(r.jenis || 'BAD_STOCK') === 'BAD_STOCK').forEach(r => {
      var nom = Number(r.total_nominal || ((Number(r.qty) || 0) * (Number(r.harga_beli) || 0))) || 0;
      rugiBadStock += nom;
      logPenyesuaianPersediaan.push({
        tanggal: r.tanggal || '-',
        sumber: 'Bad Stock / Expired (Afkir)',
        unit: r.unit_toko || r.im || '-',
        barang: r.nama_barang || r.nama || '-',
        qty: -(Number(r.qty) || 0),
        nilai: -nom,
        keterangan: r.alasan || '-'
      });
    });

    var selisihKasShift = 0;
    shiftRows.filter(sh => matchUnit(sh.unit_toko || sh.im) && String(sh.waktu_tutup || sh.created_at || '').startsWith(bulan)).forEach(sh => {
      selisihKasShift += Number(sh.selisih || 0);
    });

    var penyesuaianPersediaanNet = (lebihSO - rugiSO) - rugiBadStock; // negatif = rugi susut persediaan
    var labaBersih = labaKotor - totalSeluruhBebanOps + penyesuaianPersediaanNet + selisihKasShift;

    // D. PIUTANG KARYAWAN (1-1400)
    var piutangUnitList = piutangKaryawanAll.filter(p => matchUnit(p.unit_toko));
    var totalPiutangKaryawanAktif = piutangUnitList
      .filter(p => p.status === 'Belum Lunas')
      .reduce((s, p) => s + (Number(p.nominal) || 0), 0);

    var piutangBaruBulanIni = piutangUnitList
      .filter(p => String(p.tanggal || '').startsWith(bulan))
      .reduce((s, p) => s + (Number(p.nominal) || 0), 0);

    var piutangLunasTunaiBulanIni = piutangUnitList
      .filter(p => p.status === 'Lunas Tunai' && String(p.bulan_potong || '').startsWith(bulan))
      .reduce((s, p) => s + (Number(p.nominal) || 0), 0);

    // E. POSISI NERACA (ASET, KEWAJIBAN, EKUITAS)
    var persediaanAkhirTotal = KATEGORI_RITEL_URUT.reduce((s, k) => s + katStats[k].valuasiModal, 0);

    var nilaiAsetTetap = 0;
    if (unitFilter === 'ALL') {
      allAset.forEach(a => {
        var qtyA = Number(a.stock || a.qty || 1);
        var hrgA = Number(a.harga_satuan || a.harga || 0);
        nilaiAsetTetap += Number(a.jumlah) || (qtyA * hrgA);
      });
    }

    var sa = saldoAwalRes?.data || { kas_tunai: 0, saldo_bank: 0, modal_yayasan: 0, laba_ditahan: 0 };
    var kasAwal = Number(sa.kas_tunai) || 0;
    var bankAwal = Number(sa.saldo_bank) || 0;
    var modalYayasan = Number(sa.modal_yayasan) || 0;
    var labaDitahan = Number(sa.laba_ditahan) || 0;

    var belanjaTunai = 0;
    fakturBulan.filter(f => matchUnit(f.unit_toko)).forEach(f => {
      if (String(f.status_bayar) !== 'Tempo') belanjaTunai += Number(f.total_nominal) || 0;
    });

    var kasTunaiAkhir = kasAwal + penjualanTunai + piutangLunasTunaiBulanIni - belanjaTunai - totalSeluruhBebanOps - piutangBaruBulanIni;
    var saldoBankAkhir = bankAwal + penjualanNonTunai;
    var totalAset = kasTunaiAkhir + saldoBankAkhir + persediaanAkhirTotal + totalPiutangKaryawanAktif + nilaiAsetTetap;

    // F. UMUR HUTANG SUPPLIER (2-1100)
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var agingList = (allFakturTempo?.data || [])
      .filter(f => matchUnit(f.unit_toko))
      .map(f => {
        var jt = f.jatuh_tempo ? new Date(f.jatuh_tempo + 'T00:00:00') : null;
        var lewatHari = jt ? Math.floor((today - jt) / (1000 * 60 * 60 * 24)) : 0;
        var bucket = 'Belum Jatuh Tempo';
        if (jt && lewatHari > 30) bucket = 'Lewat > 30 Hari';
        else if (jt && lewatHari > 15) bucket = 'Lewat 16 - 30 Hari';
        else if (jt && lewatHari > 0) bucket = 'Lewat 1 - 15 Hari';
        return { ...f, lewatHari, bucket };
      });

    var totalHutangDagang = agingList.reduce((s, f) => s + (Number(f.total_nominal) || 0), 0);
    var penyesuaianEkuitas = totalAset - totalHutangDagang - (modalYayasan + labaDitahan + labaBersih);
    var totalEkuitas = modalYayasan + labaDitahan + labaBersih + penyesuaianEkuitas;

    window.lastStandarKeuReport = {
      bulan,
      unitFilter,
      katStats,
      penjualanTunai,
      penjualanNonTunai,
      penjualanBersih,
      totalHpp,
      labaKotor,
      totalGajiKaryawan,
      biayaOpsByKat,
      totalBebanOpsToko,
      totalSeluruhBebanOps,
      rugiSO,
      lebihSO,
      rugiBadStock,
      penyesuaianPersediaanNet,
      selisihKasShift,
      labaBersih,
      logPenyesuaianPersediaan,
      piutangUnitList,
      totalPiutangKaryawanAktif,
      piutangBaruBulanIni,
      piutangLunasTunaiBulanIni,
      kasAwal,
      bankAwal,
      kasTunaiAkhir,
      saldoBankAkhir,
      persediaanAkhirTotal,
      nilaiAsetTetap,
      totalAset,
      totalHutangDagang,
      modalYayasan,
      labaDitahan,
      penyesuaianEkuitas,
      totalEkuitas,
      belanjaTunai,
      agingList
    };

    renderStandarKeuKpi();
    renderStandarKeuView();
  } catch (err) {
    if (area) area.innerHTML = `<div class="py-8 text-center text-rose-600 font-bold">Gagal menyusun laporan: ${err.message}</div>`;
  }
}

function renderStandarKeuKpi() {
  var d = window.lastStandarKeuReport;
  var bar = document.getElementById('stdKeuKpiBar');
  if (!d || !bar) return;

  bar.innerHTML = `
    <div class="p-3 rounded-2xl bg-slate-900 text-white">
      <div class="text-[10px] font-bold uppercase text-slate-400">Penjualan Bersih</div>
      <div class="text-sm font-black font-mono mt-0.5">${fmtRpKeu(d.penjualanBersih)}</div>
      <div class="text-[10px] text-emerald-400 font-bold">Margin Kotor: ${fmtPctKeu(d.labaKotor, d.penjualanBersih)}</div>
    </div>
    <div class="p-3 rounded-2xl bg-indigo-50 border border-indigo-200">
      <div class="text-[10px] font-bold uppercase text-indigo-700">Persediaan Akhir</div>
      <div class="text-sm font-black font-mono text-indigo-950 mt-0.5">${fmtRpKeu(d.persediaanAkhirTotal)}</div>
      <div class="text-[10px] text-indigo-700 font-bold">7 Kategori Produk</div>
    </div>
    <div class="p-3 rounded-2xl bg-purple-50 border border-purple-200">
      <div class="text-[10px] font-bold uppercase text-purple-700">Piutang Karyawan</div>
      <div class="text-sm font-black font-mono text-purple-950 mt-0.5">${fmtRpKeu(d.totalPiutangKaryawanAktif)}</div>
      <div class="text-[10px] text-purple-700 font-bold">Kasbon Belum Lunas</div>
    </div>
    <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200">
      <div class="text-[10px] font-bold uppercase text-amber-700">Beban Gaji Karyawan</div>
      <div class="text-sm font-black font-mono text-amber-950 mt-0.5">${fmtRpKeu(d.totalGajiKaryawan)}</div>
      <div class="text-[10px] text-amber-700 font-bold">${fmtPctKeu(d.totalGajiKaryawan, d.penjualanBersih)} Omzet</div>
    </div>
    <div class="p-3 rounded-2xl bg-rose-50 border border-rose-200">
      <div class="text-[10px] font-bold uppercase text-rose-700">Penyesuaian Persediaan</div>
      <div class="text-sm font-black font-mono text-rose-800 mt-0.5">${fmtRpKeu(d.penyesuaianPersediaanNet)}</div>
      <div class="text-[10px] text-rose-700 font-bold">SO & Bad Stock</div>
    </div>
    <div class="p-3 rounded-2xl bg-emerald-600 text-white">
      <div class="text-[10px] font-bold uppercase text-emerald-100">Laba Bersih Usaha</div>
      <div class="text-sm font-black font-mono mt-0.5">${fmtRpKeu(d.labaBersih)}</div>
      <div class="text-[10px] text-emerald-100 font-black">Net: ${fmtPctKeu(d.labaBersih, d.penjualanBersih)}</div>
    </div>
  `;
}

function renderStandarKeuView() {
  var d = window.lastStandarKeuReport;
  var area = document.getElementById('stdKeuContentArea');
  if (!d || !area) return;

  var v = window.activeStandarKeuView;

  // 1. LABA RUGI BERTINGKAT (PENJUALAN & HPP PER KATEGORI, GAJI, OPEX, PENYESUAIAN PERSEDIAAN)
  if (v === 'pnl') {
    var salesKatRows = KATEGORI_RITEL_URUT.map((k, idx) => {
      var row = d.katStats[k];
      return `
        <tr>
          <td class="py-1.5 px-3 pl-7 text-slate-700">4-10${idx + 1} • Penjualan ${k}</td>
          <td class="py-1.5 px-3 text-right font-mono">${fmtRpKeu(row.omzet)}</td>
          <td class="py-1.5 px-3 text-right font-mono text-slate-500">${fmtPctKeu(row.omzet, d.penjualanBersih)}</td>
        </tr>
      `;
    }).join('');

    var hppKatRows = KATEGORI_RITEL_URUT.map((k, idx) => {
      var row = d.katStats[k];
      return `
        <tr>
          <td class="py-1.5 px-3 pl-7 text-slate-700">5-10${idx + 1} • HPP ${k}</td>
          <td class="py-1.5 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-row.hpp)}</td>
          <td class="py-1.5 px-3 text-right font-mono text-slate-500">${fmtPctKeu(row.hpp, d.penjualanBersih)}</td>
        </tr>
      `;
    }).join('');

    var opexRows = Object.entries(d.biayaOpsByKat).map(([k, nom]) => `
      <tr>
        <td class="py-1.5 px-3 pl-7 text-slate-600">6-1200 • Beban ${k}</td>
        <td class="py-1.5 px-3 text-right font-mono">${fmtRpKeu(-nom)}</td>
        <td class="py-1.5 px-3 text-right font-mono text-slate-500">${fmtPctKeu(nom, d.penjualanBersih)}</td>
      </tr>
    `).join('');

    area.innerHTML = `
      <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
        <thead class="bg-slate-800 text-white text-[10px] uppercase">
          <tr>
            <th class="py-2.5 px-3">Kode COA & Keterangan Akun</th>
            <th class="py-2.5 px-3 text-right w-44">Nominal (Rp)</th>
            <th class="py-2.5 px-3 text-right w-28">% Omzet</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">4-1000 • PENDAPATAN PENJUALAN PER KATEGORI</td></tr>
          ${salesKatRows}
          <tr class="bg-emerald-50/80 font-black text-emerald-950">
            <td class="py-2.5 px-3">TOTAL PENJUALAN BERSIH (Tunai: ${fmtRpKeu(d.penjualanTunai)} | Non-Tunai: ${fmtRpKeu(d.penjualanNonTunai)})</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.penjualanBersih)}</td>
            <td class="py-2.5 px-3 text-right font-mono">100,00%</td>
          </tr>

          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">5-1000 • HARGA POKOK PENJUALAN (HPP) PER KATEGORI</td></tr>
          ${hppKatRows}
          <tr class="bg-blue-50 font-black text-blue-900">
            <td class="py-2.5 px-3">LABA KOTOR (GROSS PROFIT)</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.labaKotor)}</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.labaKotor, d.penjualanBersih)}</td>
          </tr>

          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">6-1000 • BEBAN SDM (GAJI KARYAWAN) & OPERASIONAL TOKO</td></tr>
          <tr class="font-bold text-amber-950 bg-amber-50/40">
            <td class="py-2 px-3 pl-7">6-1100 • Beban Gaji & Tunjangan Karyawan</td>
            <td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.totalGajiKaryawan)}</td>
            <td class="py-2 px-3 text-right font-mono">${fmtPctKeu(d.totalGajiKaryawan, d.penjualanBersih)}</td>
          </tr>
          ${opexRows}
          <tr class="bg-amber-50 font-black text-amber-900">
            <td class="py-2.5 px-3">TOTAL BEBAN GAJI & OPERASIONAL</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(-d.totalSeluruhBebanOps)}</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.totalSeluruhBebanOps, d.penjualanBersih)}</td>
          </tr>

          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">7-1000 • PENYESUAIAN PERSEDIAAN & SELISIH KAS</td></tr>
          <tr><td class="py-1.5 px-3 pl-7">7-1100 • Penyesuaian Persediaan — Selisih Stock Opname (Kurang)</td><td class="py-1.5 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.rugiSO)}</td><td class="py-1.5 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.rugiSO, d.penjualanBersih)}</td></tr>
          <tr><td class="py-1.5 px-3 pl-7">7-1150 • Penyesuaian Persediaan — Selisih Stock Opname (Lebih)</td><td class="py-1.5 px-3 text-right font-mono text-emerald-700">${fmtRpKeu(d.lebihSO)}</td><td class="py-1.5 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.lebihSO, d.penjualanBersih)}</td></tr>
          <tr><td class="py-1.5 px-3 pl-7">7-1200 • Penyesuaian Persediaan — Bad Stock / Expired (Afkir)</td><td class="py-1.5 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.rugiBadStock)}</td><td class="py-1.5 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.rugiBadStock, d.penjualanBersih)}</td></tr>
          <tr><td class="py-1.5 px-3 pl-7">7-1300 • Selisih Kas Tutup Shift Kasir</td><td class="py-1.5 px-3 text-right font-mono">${fmtRpKeu(d.selisihKasShift)}</td><td class="py-1.5 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.selisihKasShift, d.penjualanBersih)}</td></tr>

          <tr class="bg-emerald-700 text-white font-black text-sm">
            <td class="py-3 px-3">LABA BERSIH USAHA (NET PROFIT)</td>
            <td class="py-3 px-3 text-right font-mono">${fmtRpKeu(d.labaBersih)}</td>
            <td class="py-3 px-3 text-right font-mono">${fmtPctKeu(d.labaBersih, d.penjualanBersih)}</td>
          </tr>
        </tbody>
      </table>
    `;
    return;
  }

  // 2. NERACA (DENGAN RINCIAN PERSEDIAAN PER KATEGORI & PIUTANG KARYAWAN)
  if (v === 'neraca') {
    var invRows = KATEGORI_RITEL_URUT.map((k, idx) => `
      <tr>
        <td class="py-1.5 px-3 pl-9 text-slate-600">1-130${idx + 1} • Persediaan ${k} (${d.katStats[k].stokPcs.toLocaleString('id-ID')} Pcs)</td>
        <td class="py-1.5 px-3 text-right font-mono">${fmtRpKeu(d.katStats[k].valuasiModal)}</td>
      </tr>
    `).join('');

    area.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
          <thead class="bg-blue-900 text-white text-[10px] uppercase">
            <tr><th class="py-2.5 px-3">1-0000 • ASET (HARTA USAHA)</th><th class="py-2.5 px-3 text-right">Saldo (Rp)</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr class="bg-slate-50 font-black"><td colspan="2" class="py-2 px-3">1-1000 • Aset Lancar</td></tr>
            <tr><td class="py-2 px-3 pl-6">1-1100 • Kas Tunai & Laci Kasir</td><td class="py-2 px-3 text-right font-mono font-bold">${fmtRpKeu(d.kasTunaiAkhir)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">1-1200 • Saldo Rekening Bank (BRI / BSI)</td><td class="py-2 px-3 text-right font-mono font-bold">${fmtRpKeu(d.saldoBankAkhir)}</td></tr>
            <tr class="bg-indigo-50/60 font-black text-indigo-950">
              <td class="py-2 px-3 pl-6">1-1300 • Total Persediaan Barang Dagang</td>
              <td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.persediaanAkhirTotal)}</td>
            </tr>
            ${invRows}
            <tr class="bg-purple-50/60 font-bold text-purple-950">
              <td class="py-2 px-3 pl-6">1-1400 • Piutang Karyawan (Kasbon Aktif)</td>
              <td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.totalPiutangKaryawanAktif)}</td>
            </tr>
            <tr class="bg-slate-50 font-black"><td colspan="2" class="py-2 px-3">1-2000 • Aset Tetap & Inventaris</td></tr>
            <tr><td class="py-2 px-3 pl-6">1-2100 • Peralatan Toko, Rak & Inventaris</td><td class="py-2 px-3 text-right font-mono font-bold">${fmtRpKeu(d.nilaiAsetTetap)}</td></tr>
            <tr class="bg-blue-900 text-white font-black text-sm">
              <td class="py-3 px-3">TOTAL ASET</td>
              <td class="py-3 px-3 text-right font-mono">${fmtRpKeu(d.totalAset)}</td>
            </tr>
          </tbody>
        </table>

        <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
          <thead class="bg-slate-800 text-white text-[10px] uppercase">
            <tr><th class="py-2.5 px-3">2-0000 & 3-0000 • KEWAJIBAN & EKUITAS</th><th class="py-2.5 px-3 text-right">Saldo (Rp)</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr class="bg-slate-50 font-black"><td colspan="2" class="py-2 px-3">2-1000 • Kewajiban Lancar</td></tr>
            <tr><td class="py-2 px-3 pl-6">2-1100 • Hutang Usaha Supplier (Faktur Tempo)</td><td class="py-2 px-3 text-right font-mono font-bold text-rose-700">${fmtRpKeu(d.totalHutangDagang)}</td></tr>
            <tr class="bg-slate-50 font-black"><td colspan="2" class="py-2 px-3">3-1000 • Ekuitas & Dana Yayasan</td></tr>
            <tr><td class="py-2 px-3 pl-6">3-1100 • Modal Disetor Yayasan</td><td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.modalYayasan)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">3-1200 • Laba Ditahan Periode Sebelumnya</td><td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.labaDitahan)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">3-1300 • Laba Bersih Bulan Berjalan (${d.bulan})</td><td class="py-2 px-3 text-right font-mono font-bold text-emerald-700">${fmtRpKeu(d.labaBersih)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">3-1900 • Saldo Penyeimbang Awal Stok/Aset</td><td class="py-2 px-3 text-right font-mono text-slate-500">${fmtRpKeu(d.penyesuaianEkuitas)}</td></tr>
            <tr class="bg-slate-800 text-white font-black text-sm">
              <td class="py-3 px-3">TOTAL KEWAJIBAN & EKUITAS</td>
              <td class="py-3 px-3 text-right font-mono">${fmtRpKeu(d.totalHutangDagang + d.totalEkuitas)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  // 3. PENJUALAN, MARGIN & PERSEDIAAN AKHIR PER KATEGORI
  if (v === 'kategori') {
    var rows = KATEGORI_RITEL_URUT.map(k => {
      var r = d.katStats[k];
      var lk = r.omzet - r.hpp;
      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-black text-slate-800">${k}</td>
          <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">${fmtRpKeu(r.omzet)}</td>
          <td class="py-2.5 px-3 text-right font-mono text-slate-600">${fmtRpKeu(r.hpp)}</td>
          <td class="py-2.5 px-3 text-right font-mono font-bold text-blue-700">${fmtRpKeu(lk)}</td>
          <td class="py-2.5 px-3 text-center font-mono font-black">${fmtPctKeu(lk, r.omzet)}</td>
          <td class="py-2.5 px-3 text-center font-bold">${r.stokPcs.toLocaleString('id-ID')} Pcs <span class="text-[10px] text-slate-400">(${r.stokSku} SKU)</span></td>
          <td class="py-2.5 px-3 text-right font-mono font-black text-indigo-800">${fmtRpKeu(r.valuasiModal)}</td>
        </tr>
      `;
    }).join('');

    area.innerHTML = `
      <table class="w-full text-left text-xs border rounded-2xl overflow-hidden min-w-[760px]">
        <thead class="bg-indigo-950 text-white text-[10px] uppercase">
          <tr>
            <th class="py-2.5 px-3">Kategori Barang</th>
            <th class="py-2.5 px-3 text-right">Penjualan (Omzet)</th>
            <th class="py-2.5 px-3 text-right">HPP Terjual</th>
            <th class="py-2.5 px-3 text-right">Laba Kotor</th>
            <th class="py-2.5 px-3 text-center">Margin %</th>
            <th class="py-2.5 px-3 text-center">Stok Akhir Fisik</th>
            <th class="py-2.5 px-3 text-right">Valuasi Persediaan (Modal)</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
        <tfoot class="bg-slate-100 font-black">
          <tr>
            <td class="py-3 px-3">TOTAL KESELURUHAN</td>
            <td class="py-3 px-3 text-right font-mono text-emerald-800">${fmtRpKeu(d.penjualanBersih)}</td>
            <td class="py-3 px-3 text-right font-mono">${fmtRpKeu(d.totalHpp)}</td>
            <td class="py-3 px-3 text-right font-mono text-blue-800">${fmtRpKeu(d.labaKotor)}</td>
            <td class="py-3 px-3 text-center font-mono">${fmtPctKeu(d.labaKotor, d.penjualanBersih)}</td>
            <td class="py-3 px-3 text-center">-</td>
            <td class="py-3 px-3 text-right font-mono text-indigo-900">${fmtRpKeu(d.persediaanAkhirTotal)}</td>
          </tr>
        </tfoot>
      </table>
    `;
    return;
  }

  // 4. BUKU PEMBANTU PIUTANG KARYAWAN
  if (v === 'piutang') {
    var rows = d.piutangUnitList.length === 0
      ? '<tr><td colspan="7" class="py-6 text-center text-slate-400">Belum ada catatan piutang / kasbon karyawan. Klik tombol <b>+ Piutang Karyawan</b> di atas untuk menambah.</td></tr>'
      : d.piutangUnitList.map(p => {
        var isOpen = p.status === 'Belum Lunas';
        var badge = isOpen
          ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">⏳ Belum Lunas</span>'
          : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">✔ ${p.status} (${p.bulan_potong || '-'})</span>`;

        var aksi = isOpen
          ? `<div class="flex items-center justify-center gap-1">
              <button type="button" onclick="lunasiPiutangKaryawan('${p.id}', 'Potong Gaji')" class="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-black">Potong Gaji</button>
              <button type="button" onclick="lunasiPiutangKaryawan('${p.id}', 'Lunas Tunai')" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black">Lunas Tunai</button>
            </div>`
          : `<button type="button" onclick="hapusPiutangKaryawan('${p.id}')" class="text-slate-400 hover:text-rose-600 text-xs"><i class="fa-solid fa-trash-can"></i></button>`;

        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3 font-mono">${p.tanggal}</td>
            <td class="py-2.5 px-3 font-black text-slate-800">${p.nama_karyawan}</td>
            <td class="py-2.5 px-3">${p.unit_toko}</td>
            <td class="py-2.5 px-3">${p.jenis}<div class="text-[10px] text-slate-400">${p.keterangan || ''}</div></td>
            <td class="py-2.5 px-3 text-right font-mono font-black text-purple-800">${fmtRpKeu(p.nominal)}</td>
            <td class="py-2.5 px-3 text-center">${badge}</td>
            <td class="py-2.5 px-3 text-center">${aksi}</td>
          </tr>
        `;
      }).join('');

    area.innerHTML = `
      <table class="w-full text-left text-xs border rounded-2xl overflow-hidden min-w-[700px]">
        <thead class="bg-purple-950 text-white text-[10px] uppercase">
          <tr>
            <th class="py-2.5 px-3">Tanggal</th>
            <th class="py-2.5 px-3">Nama Karyawan</th>
            <th class="py-2.5 px-3">Unit</th>
            <th class="py-2.5 px-3">Jenis & Keterangan</th>
            <th class="py-2.5 px-3 text-right">Nominal</th>
            <th class="py-2.5 px-3 text-center">Status</th>
            <th class="py-2.5 px-3 text-center">Penyelesaian</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
        <tfoot class="bg-purple-50 font-black text-purple-950">
          <tr>
            <td colspan="4" class="py-2.5 px-3 text-right">SALDO PIUTANG KARYAWAN BELUM LUNAS (NERACA 1-1400):</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.totalPiutangKaryawanAktif)}</td>
            <td colspan="2"></td>
          </tr>
        </tfoot>
      </table>
    `;
    return;
  }

  // 5. ARUS KAS & ANALISA UMUR HUTANG SUPPLIER
  if (v === 'cashflow') {
    var arusBersih = (d.penjualanBersih + d.piutangLunasTunaiBulanIni) - (d.belanjaTunai + d.totalSeluruhBebanOps + d.piutangBaruBulanIni);
    var agingRows = d.agingList.length === 0
      ? '<tr><td colspan="5" class="py-5 text-center text-slate-400">Tidak ada hutang supplier Tempo yang belum lunas.</td></tr>'
      : d.agingList.map(f => `
        <tr>
          <td class="py-2 px-3 font-mono font-bold">${f.no_faktur}</td>
          <td class="py-2 px-3 font-bold">${f.supplier} (${f.unit_toko})</td>
          <td class="py-2 px-3 text-center font-mono">${f.jatuh_tempo || '-'}</td>
          <td class="py-2 px-3 text-center"><span class="px-2 py-0.5 rounded-full ${f.lewatHari > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'} text-[10px] font-black">${f.bucket}</span></td>
          <td class="py-2 px-3 text-right font-mono font-black text-rose-700">${fmtRpKeu(f.total_nominal)}</td>
        </tr>
      `).join('');

    area.innerHTML = `
      <div class="space-y-4">
        <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
          <thead class="bg-teal-900 text-white text-[10px] uppercase">
            <tr><th class="py-2.5 px-3">A. Laporan Arus Kas Operasional (${d.bulan})</th><th class="py-2.5 px-3 text-right w-48">Nominal (Rp)</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr><td class="py-2 px-3 pl-6">Kas Masuk — Penjualan POS Tunai</td><td class="py-2 px-3 text-right font-mono text-emerald-700">${fmtRpKeu(d.penjualanTunai)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">Bank Masuk — Penjualan POS QRIS & EDC BRI</td><td class="py-2 px-3 text-right font-mono text-emerald-700">${fmtRpKeu(d.penjualanNonTunai)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">Kas Masuk — Pelunasan Tunai Piutang Karyawan</td><td class="py-2 px-3 text-right font-mono text-emerald-700">${fmtRpKeu(d.piutangLunasTunaiBulanIni)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">Kas Keluar — Pembayaran Kulakan Tunai Supplier</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.belanjaTunai)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">Kas Keluar — Pembayaran Gaji Karyawan</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.totalGajiKaryawan)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">Kas Keluar — Beban Operasional Toko & Gudang</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.totalBebanOpsToko)}</td></tr>
            <tr><td class="py-2 px-3 pl-6">Kas Keluar — Pencairan Kasbon / Piutang Karyawan</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.piutangBaruBulanIni)}</td></tr>
            <tr class="bg-teal-50 font-black text-teal-950">
              <td class="py-2.5 px-3">Arus Kas Bersih Periode Berjalan</td>
              <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(arusBersih)}</td>
            </tr>
            <tr class="bg-teal-900 text-white font-black">
              <td class="py-2.5 px-3">SALDO AKHIR KAS & BANK (Termasuk Saldo Awal ${fmtRpKeu(d.kasAwal + d.bankAwal)})</td>
              <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.kasTunaiAkhir + d.saldoBankAkhir)}</td>
            </tr>
          </tbody>
        </table>

        <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
          <thead class="bg-rose-900 text-white text-[10px] uppercase">
            <tr><th class="py-2.5 px-3">No. Faktur</th><th class="py-2.5 px-3">Supplier & Unit</th><th class="py-2.5 px-3 text-center">Jatuh Tempo</th><th class="py-2.5 px-3 text-center">Status Umur</th><th class="py-2.5 px-3 text-right">Sisa Tagihan</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-100">${agingRows}</tbody>
        </table>
      </div>
    `;
    return;
  }

  // 6. RINCIAN PENYESUAIAN PERSEDIAAN (STOCK OPNAME & BAD STOCK)
  if (v === 'penyesuaian') {
    var logRows = d.logPenyesuaianPersediaan.length === 0
      ? '<tr><td colspan="6" class="py-6 text-center text-slate-400">Tidak ada catatan penyesuaian persediaan (SO / Bad Stock) pada periode ini.</td></tr>'
      : d.logPenyesuaianPersediaan.map(item => `
        <tr class="hover:bg-slate-50">
          <td class="py-2 px-3 font-mono">${item.tanggal}</td>
          <td class="py-2 px-3 font-bold">${item.sumber}</td>
          <td class="py-2 px-3">${item.unit}</td>
          <td class="py-2 px-3 font-black text-slate-800">${item.barang}<div class="text-[10px] font-normal text-slate-400">${item.keterangan}</div></td>
          <td class="py-2 px-3 text-center font-mono font-black ${item.qty < 0 ? 'text-rose-700' : 'text-emerald-700'}">${item.qty > 0 ? '+' + item.qty : item.qty} Pcs</td>
          <td class="py-2 px-3 text-right font-mono font-black ${item.nilai < 0 ? 'text-rose-700' : 'text-emerald-700'}">${fmtRpKeu(item.nilai)}</td>
        </tr>
      `).join('');

    area.innerHTML = `
      <div class="space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div class="p-3 rounded-2xl bg-rose-50 border border-rose-200"><div class="text-[10px] font-bold text-rose-700 uppercase">Selisih SO Kurang</div><div class="font-mono font-black text-rose-800">${fmtRpKeu(-d.rugiSO)}</div></div>
          <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200"><div class="text-[10px] font-bold text-emerald-700 uppercase">Selisih SO Lebih</div><div class="font-mono font-black text-emerald-800">${fmtRpKeu(d.lebihSO)}</div></div>
          <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200"><div class="text-[10px] font-bold text-amber-700 uppercase">Bad Stock / Expired</div><div class="font-mono font-black text-amber-900">${fmtRpKeu(-d.rugiBadStock)}</div></div>
          <div class="p-3 rounded-2xl bg-slate-900 text-white"><div class="text-[10px] font-bold text-slate-400 uppercase">Total Penyesuaian Persediaan</div><div class="font-mono font-black">${fmtRpKeu(d.penyesuaianPersediaanNet)}</div></div>
        </div>

        <table class="w-full text-left text-xs border rounded-2xl overflow-hidden min-w-[680px]">
          <thead class="bg-slate-800 text-white text-[10px] uppercase">
            <tr>
              <th class="py-2.5 px-3">Tanggal</th>
              <th class="py-2.5 px-3">Jenis Penyesuaian</th>
              <th class="py-2.5 px-3">Unit</th>
              <th class="py-2.5 px-3">Nama Barang & Rincian</th>
              <th class="py-2.5 px-3 text-center">Selisih Qty</th>
              <th class="py-2.5 px-3 text-right">Dampak Nilai (Modal)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">${logRows}</tbody>
        </table>
      </div>
    `;
  }
}

// =========================================================================
// 3. AKSI PIUTANG KARYAWAN, SALDO AWAL, CETAK A4 & EXCEL 6-SHEET
// =========================================================================
function bukaModalPiutangKaryawan() {
  document.getElementById('pkTanggal').value = new Date().toISOString().split('T')[0];
  document.getElementById('pkNamaKaryawan').value = '';
  document.getElementById('pkNominal').value = '';
  document.getElementById('pkKeterangan').value = '';
  var modal = document.getElementById('stdKeuPiutangModal');
  if (modal) modal.style.display = 'flex';
}

async function simpanPiutangKaryawan(e) {
  e.preventDefault();
  var payload = {
    tanggal: document.getElementById('pkTanggal').value,
    unit_toko: document.getElementById('pkUnitToko').value,
    nama_karyawan: document.getElementById('pkNamaKaryawan').value.trim(),
    jenis: document.getElementById('pkJenis').value,
    nominal: Number(document.getElementById('pkNominal').value) || 0,
    status: 'Belum Lunas',
    keterangan: document.getElementById('pkKeterangan').value.trim()
  };

  showLoading('Menyimpan piutang karyawan...');
  const { error } = await supaClient.from('keuangan_piutang_karyawan').insert([payload]);
  hideLoading();

  if (error) return showToast('Gagal menyimpan piutang: ' + error.message, 'error');
  document.getElementById('stdKeuPiutangModal').style.display = 'none';
  showToast('Piutang karyawan berhasil dicatat!', 'success');
  loadStandarLaporanKeuangan();
}

async function lunasiPiutangKaryawan(id, metodePenyelesaian) {
  var bulan = document.getElementById('stdKeuBulan')?.value || new Date().toISOString().slice(0, 7);
  if (!confirm(`Tandai piutang karyawan ini selesai melalui "${metodePenyelesaian}" pada periode ${bulan}?`)) return;

  showLoading('Memperbarui status piutang...');
  const { error } = await supaClient
    .from('keuangan_piutang_karyawan')
    .update({ status: metodePenyelesaian, bulan_potong: bulan })
    .eq('id', id);
  hideLoading();

  if (error) return showToast('Gagal memperbarui status: ' + error.message, 'error');
  showToast('Piutang karyawan diperbarui!', 'success');
  loadStandarLaporanKeuangan();
}

async function hapusPiutangKaryawan(id) {
  if (!confirm('Hapus catatan piutang karyawan ini?')) return;
  const { error } = await supaClient.from('keuangan_piutang_karyawan').delete().eq('id', id);
  if (error) return showToast('Gagal menghapus: ' + error.message, 'error');
  loadStandarLaporanKeuangan();
}

async function bukaModalSaldoAwalKeu() {
  var bulan = document.getElementById('stdKeuBulan')?.value || new Date().toISOString().slice(0, 7);
  document.getElementById('saKeuPeriode').value = bulan;
  var modal = document.getElementById('stdKeuSaldoModal');
  if (modal) modal.style.display = 'flex';

  const { data } = await supaClient.from('keuangan_saldo_awal').select('*').eq('periode', bulan).maybeSingle();
  document.getElementById('saKeuKasTunai').value = data ? Number(data.kas_tunai) : 0;
  document.getElementById('saKeuSaldoBank').value = data ? Number(data.saldo_bank) : 0;
  document.getElementById('saKeuModalYayasan').value = data ? Number(data.modal_yayasan) : 0;
  document.getElementById('saKeuLabaDitahan').value = data ? Number(data.laba_ditahan) : 0;
  document.getElementById('saKeuCatatan').value = data?.catatan || '';
}

async function simpanSaldoAwalKeu(e) {
  e.preventDefault();
  var payload = {
    periode: document.getElementById('saKeuPeriode').value,
    kas_tunai: Number(document.getElementById('saKeuKasTunai').value) || 0,
    saldo_bank: Number(document.getElementById('saKeuSaldoBank').value) || 0,
    modal_yayasan: Number(document.getElementById('saKeuModalYayasan').value) || 0,
    laba_ditahan: Number(document.getElementById('saKeuLabaDitahan').value) || 0,
    catatan: document.getElementById('saKeuCatatan').value.trim(),
    updated_at: new Date().toISOString()
  };

  showLoading('Menyimpan saldo awal...');
  const { error } = await supaClient.from('keuangan_saldo_awal').upsert(payload, { onConflict: 'periode' });
  hideLoading();

  if (error) return showToast('Gagal menyimpan saldo awal: ' + error.message, 'error');
  document.getElementById('stdKeuSaldoModal').style.display = 'none';
  showToast('Saldo awal berhasil diperbarui!', 'success');
  loadStandarLaporanKeuangan();
}

function cetakPaketKeuanganRitelA4() {
  var d = window.lastStandarKeuReport;
  if (!d) return showToast('Data laporan belum dimuat.', 'error');

  var katPnlHtml = KATEGORI_RITEL_URUT.map(k => {
    var r = d.katStats[k];
    return `<tr>
      <td>${k}</td>
      <td class="r">${fmtRpKeu(r.omzet)}</td>
      <td class="r">${fmtRpKeu(r.hpp)}</td>
      <td class="r">${fmtRpKeu(r.omzet - r.hpp)}</td>
      <td class="r">${fmtRpKeu(r.valuasiModal)}</td>
    </tr>`;
  }).join('');

  var win = window.open('', '_blank', 'width=960,height=740');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Laporan Keuangan Standar Islam Mart - ${d.bulan}</title>
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10px; color: #0f172a; }
        .hdr { border-bottom: 2px solid #0f172a; padding-bottom: 6px; margin-bottom: 10px; display: flex; justify-content: space-between; }
        h3 { font-size: 11px; margin: 12px 0 5px; text-transform: uppercase; background: #e2e8f0; padding: 4px 8px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
        th, td { border: 1px solid #475569; padding: 4px 6px; }
        th { background: #f1f5f9; font-size: 9px; text-transform: uppercase; }
        .r { text-align: right; font-family: monospace; }
        .b { font-weight: 800; background: #f8fafc; }
        .signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; text-align: center; margin-top: 22px; }
      </style>
    </head>
    <body>
      <div class="hdr">
        <div>
          <div style="font-size:14px;font-weight:900;">LAPORAN KEUANGAN STANDAR RITEL ISLAM MART</div>
          <div>Unit: <b>${d.unitFilter === 'ALL' ? 'Konsolidasi Seluruh Unit' : d.unitFilter}</b></div>
        </div>
        <div style="text-align:right;"><b>Periode: ${d.bulan}</b><br>Dicetak: ${new Date().toLocaleDateString('id-ID')}</div>
      </div>

      <h3>I. Kinerja Penjualan & Persediaan Akhir per Kategori</h3>
      <table>
        <thead><tr><th>Kategori Barang</th><th class="r">Penjualan (Omzet)</th><th class="r">HPP Terjual</th><th class="r">Laba Kotor</th><th class="r">Persediaan Akhir (Modal)</th></tr></thead>
        <tbody>${katPnlHtml}</tbody>
        <tfoot><tr class="b"><td>TOTAL KATEGORI</td><td class="r">${fmtRpKeu(d.penjualanBersih)}</td><td class="r">${fmtRpKeu(d.totalHpp)}</td><td class="r">${fmtRpKeu(d.labaKotor)}</td><td class="r">${fmtRpKeu(d.persediaanAkhirTotal)}</td></tr></tfoot>
      </table>

      <h3>II. Ringkasan Laba Rugi (Income Statement)</h3>
      <table>
        <tbody>
          <tr><td>Penjualan Bersih</td><td class="r">${fmtRpKeu(d.penjualanBersih)}</td><td class="r">100,00%</td></tr>
          <tr><td>Harga Pokok Penjualan (HPP)</td><td class="r">${fmtRpKeu(-d.totalHpp)}</td><td class="r">${fmtPctKeu(d.totalHpp, d.penjualanBersih)}</td></tr>
          <tr class="b"><td>Laba Kotor</td><td class="r">${fmtRpKeu(d.labaKotor)}</td><td class="r">${fmtPctKeu(d.labaKotor, d.penjualanBersih)}</td></tr>
          <tr><td>Beban Gaji & Tunjangan Karyawan (6-1100)</td><td class="r">${fmtRpKeu(-d.totalGajiKaryawan)}</td><td class="r">${fmtPctKeu(d.totalGajiKaryawan, d.penjualanBersih)}</td></tr>
          <tr><td>Beban Operasional Toko & Gudang (6-1200)</td><td class="r">${fmtRpKeu(-d.totalBebanOpsToko)}</td><td class="r">${fmtPctKeu(d.totalBebanOpsToko, d.penjualanBersih)}</td></tr>
          <tr><td>Penyesuaian Persediaan (SO & Bad Stock) & Selisih Kas (7-1000)</td><td class="r">${fmtRpKeu(d.penyesuaianPersediaanNet + d.selisihKasShift)}</td><td class="r">${fmtPctKeu(d.penyesuaianPersediaanNet + d.selisihKasShift, d.penjualanBersih)}</td></tr>
          <tr class="b" style="background:#dcfce7;"><td>LABA BERSIH USAHA</td><td class="r">${fmtRpKeu(d.labaBersih)}</td><td class="r">${fmtPctKeu(d.labaBersih, d.penjualanBersih)}</td></tr>
        </tbody>
      </table>

      <h3>III. Laporan Posisi Keuangan (Neraca)</h3>
      <table>
        <thead><tr><th>Pos Aset</th><th class="r">Saldo (Rp)</th><th>Pos Kewajiban & Ekuitas</th><th class="r">Saldo (Rp)</th></tr></thead>
        <tbody>
          <tr><td>Kas Tunai & Laci (1-1100)</td><td class="r">${fmtRpKeu(d.kasTunaiAkhir)}</td><td>Hutang Usaha Supplier (2-1100)</td><td class="r">${fmtRpKeu(d.totalHutangDagang)}</td></tr>
          <tr><td>Rekening Bank (1-1200)</td><td class="r">${fmtRpKeu(d.saldoBankAkhir)}</td><td>Modal Yayasan (3-1100)</td><td class="r">${fmtRpKeu(d.modalYayasan)}</td></tr>
          <tr><td>Persediaan Barang Dagang (1-1300)</td><td class="r">${fmtRpKeu(d.persediaanAkhirTotal)}</td><td>Laba Ditahan & Penyesuaian</td><td class="r">${fmtRpKeu(d.labaDitahan + d.penyesuaianEkuitas)}</td></tr>
          <tr><td>Piutang Karyawan / Kasbon (1-1400)</td><td class="r">${fmtRpKeu(d.totalPiutangKaryawanAktif)}</td><td>Laba Bulan Berjalan (3-1300)</td><td class="r">${fmtRpKeu(d.labaBersih)}</td></tr>
          <tr><td>Aset Tetap & Inventaris (1-2100)</td><td class="r">${fmtRpKeu(d.nilaiAsetTetap)}</td><td></td><td></td></tr>
          <tr class="b"><td>TOTAL ASET</td><td class="r">${fmtRpKeu(d.totalAset)}</td><td>TOTAL KEWAJIBAN & EKUITAS</td><td class="r">${fmtRpKeu(d.totalHutangDagang + d.totalEkuitas)}</td></tr>
        </tbody>
      </table>

      <div class="signs">
        <div>Disusun Oleh (Bag. Keuangan),<div style="height:44px;"></div><b>( ....................... )</b></div>
        <div>Diperiksa Oleh (Kepala Islam Mart),<div style="height:44px;"></div><b>( ....................... )</b></div>
        <div>Disetujui Oleh (Pimpinan Yayasan),<div style="height:44px;"></div><b>( ....................... )</b></div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}

function exportExcelStandarRitel() {
  var d = window.lastStandarKeuReport;
  if (!d) return showToast('Data laporan belum dimuat.', 'error');
  if (typeof XLSX === 'undefined') return showToast('Library Excel belum siap.', 'error');

  var sPnl = [
    ...KATEGORI_RITEL_URUT.map((k, i) => ({ 'COA': `4-10${i + 1}`, 'Akun': `Penjualan ${k}`, 'Nominal (Rp)': d.katStats[k].omzet, '% Omzet': fmtPctKeu(d.katStats[k].omzet, d.penjualanBersih) })),
    { 'COA': '4-1000', 'Akun': 'TOTAL PENJUALAN BERSIH', 'Nominal (Rp)': d.penjualanBersih, '% Omzet': '100,00%' },
    ...KATEGORI_RITEL_URUT.map((k, i) => ({ 'COA': `5-10${i + 1}`, 'Akun': `HPP ${k}`, 'Nominal (Rp)': -d.katStats[k].hpp, '% Omzet': fmtPctKeu(d.katStats[k].hpp, d.penjualanBersih) })),
    { 'COA': '', 'Akun': 'LABA KOTOR (GROSS PROFIT)', 'Nominal (Rp)': d.labaKotor, '% Omzet': fmtPctKeu(d.labaKotor, d.penjualanBersih) },
    { 'COA': '6-1100', 'Akun': 'Beban Gaji & Tunjangan Karyawan', 'Nominal (Rp)': -d.totalGajiKaryawan, '% Omzet': fmtPctKeu(d.totalGajiKaryawan, d.penjualanBersih) },
    ...Object.entries(d.biayaOpsByKat).map(([k, v]) => ({ 'COA': '6-1200', 'Akun': `Beban ${k}`, 'Nominal (Rp)': -v, '% Omzet': fmtPctKeu(v, d.penjualanBersih) })),
    { 'COA': '7-1100', 'Akun': 'Penyesuaian Persediaan - Selisih SO Kurang', 'Nominal (Rp)': -d.rugiSO, '% Omzet': fmtPctKeu(d.rugiSO, d.penjualanBersih) },
    { 'COA': '7-1150', 'Akun': 'Penyesuaian Persediaan - Selisih SO Lebih', 'Nominal (Rp)': d.lebihSO, '% Omzet': fmtPctKeu(d.lebihSO, d.penjualanBersih) },
    { 'COA': '7-1200', 'Akun': 'Penyesuaian Persediaan - Bad Stock / Expired', 'Nominal (Rp)': -d.rugiBadStock, '% Omzet': fmtPctKeu(d.rugiBadStock, d.penjualanBersih) },
    { 'COA': '7-1300', 'Akun': 'Selisih Kas Shift Kasir', 'Nominal (Rp)': d.selisihKasShift, '% Omzet': fmtPctKeu(d.selisihKasShift, d.penjualanBersih) },
    { 'COA': '', 'Akun': 'LABA BERSIH USAHA', 'Nominal (Rp)': d.labaBersih, '% Omzet': fmtPctKeu(d.labaBersih, d.penjualanBersih) }
  ];

  var sNeraca = [
    { 'Kelompok': 'ASET', 'COA': '1-1100', 'Nama Akun': 'Kas Tunai & Laci Kasir', 'Saldo (Rp)': d.kasTunaiAkhir },
    { 'Kelompok': 'ASET', 'COA': '1-1200', 'Nama Akun': 'Saldo Rekening Bank', 'Saldo (Rp)': d.saldoBankAkhir },
    ...KATEGORI_RITEL_URUT.map((k, i) => ({ 'Kelompok': 'ASET - PERSEDIAAN', 'COA': `1-130${i + 1}`, 'Nama Akun': `Persediaan ${k}`, 'Saldo (Rp)': d.katStats[k].valuasiModal })),
    { 'Kelompok': 'ASET', 'COA': '1-1400', 'Nama Akun': 'Piutang Karyawan (Kasbon Aktif)', 'Saldo (Rp)': d.totalPiutangKaryawanAktif },
    { 'Kelompok': 'ASET', 'COA': '1-2100', 'Nama Akun': 'Aset Tetap & Inventaris', 'Saldo (Rp)': d.nilaiAsetTetap },
    { 'Kelompok': 'TOTAL ASET', 'COA': '', 'Nama Akun': 'TOTAL ASET', 'Saldo (Rp)': d.totalAset },
    { 'Kelompok': 'KEWAJIBAN', 'COA': '2-1100', 'Nama Akun': 'Hutang Usaha Supplier (Tempo)', 'Saldo (Rp)': d.totalHutangDagang },
    { 'Kelompok': 'EKUITAS', 'COA': '3-1100', 'Nama Akun': 'Modal Yayasan', 'Saldo (Rp)': d.modalYayasan },
    { 'Kelompok': 'EKUITAS', 'COA': '3-1200', 'Nama Akun': 'Laba Ditahan', 'Saldo (Rp)': d.labaDitahan },
    { 'Kelompok': 'EKUITAS', 'COA': '3-1300', 'Nama Akun': 'Laba Bersih Bulan Berjalan', 'Saldo (Rp)': d.labaBersih },
    { 'Kelompok': 'EKUITAS', 'COA': '3-1900', 'Nama Akun': 'Saldo Penyeimbang Awal', 'Saldo (Rp)': d.penyesuaianEkuitas },
    { 'Kelompok': 'TOTAL PASIVA', 'COA': '', 'Nama Akun': 'TOTAL KEWAJIBAN & EKUITAS', 'Saldo (Rp)': d.totalHutangDagang + d.totalEkuitas }
  ];

  var sKategori = KATEGORI_RITEL_URUT.map(k => {
    var r = d.katStats[k];
    return {
      'Kategori': k,
      'Penjualan Omzet (Rp)': r.omzet,
      'HPP Terjual (Rp)': r.hpp,
      'Laba Kotor (Rp)': r.omzet - r.hpp,
      'Margin (%)': fmtPctKeu(r.omzet - r.hpp, r.omzet),
      'Qty Terjual (Pcs)': r.qtyTerjual,
      'Stok Akhir (Pcs)': r.stokPcs,
      'Valuasi Persediaan Modal (Rp)': r.valuasiModal,
      'Potensi Jual Stok Akhir (Rp)': r.valuasiJual
    };
  });

  var sPiutang = d.piutangUnitList.map(p => ({
    'Tanggal': p.tanggal,
    'Nama Karyawan': p.nama_karyawan,
    'Unit': p.unit_toko,
    'Jenis': p.jenis,
    'Nominal (Rp)': Number(p.nominal) || 0,
    'Status': p.status,
    'Periode Penyelesaian': p.bulan_potong || '-',
    'Keterangan': p.keterangan || ''
  }));

  var sPenyesuaian = d.logPenyesuaianPersediaan.map(x => ({
    'Tanggal': x.tanggal,
    'Jenis Penyesuaian': x.sumber,
    'Unit': x.unit,
    'Barang': x.barang,
    'Selisih Qty': x.qty,
    'Dampak Nilai Modal (Rp)': x.nilai,
    'Keterangan': x.keterangan
  }));

  var sAging = d.agingList.map(f => ({
    'No Faktur': f.no_faktur,
    'Supplier': f.supplier,
    'Unit': f.unit_toko,
    'Jatuh Tempo': f.jatuh_tempo || '-',
    'Kategori Umur': f.bucket,
    'Sisa Tagihan (Rp)': Number(f.total_nominal) || 0
  }));

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sPnl), '1_Laba_Rugi');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sNeraca), '2_Neraca');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sKategori), '3_Per_Kategori');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sPiutang.length ? sPiutang : [{ Info: 'Belum ada piutang karyawan' }]), '4_Piutang_Karyawan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sPenyesuaian.length ? sPenyesuaian : [{ Info: 'Tidak ada penyesuaian persediaan' }]), '5_Penyesuaian_Stok');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sAging.length ? sAging : [{ Info: 'Tidak ada hutang tempo' }]), '6_Umur_Hutang');
  XLSX.writeFile(wb, `Laporan_Keuangan_Standar_IslamMart_${d.unitFilter}_${d.bulan}.xlsx`);
  showToast('Excel 6-Sheet Standar Ritel berhasil diunduh!', 'success');
}

window.addEventListener('DOMContentLoaded', initStandarKeuanganUI);
window.addEventListener('load', initStandarKeuanganUI);