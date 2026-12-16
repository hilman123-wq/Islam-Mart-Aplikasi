// =========================================================================
// MODUL PUSAT LAPORAN AKUNTANSI STANDAR (ZAHIR ACCOUNTING STYLE)
// 1. Navigasi 5 Kategori (Keuangan, Penjualan/Piutang, Pembelian/Hutang, Barang, Buku Besar)
// 2. Live Preview Dokumen A4 di Panel Kanan + Cetak A4 & Export Excel
// 3. Laba Rugi Standar, Perbandingan 2 Kolom, Perbandingan 4 Unit & Year-to-Date
// 4. Neraca Standar, Neraca Perbandingan 2 Kolom, Neraca Saldo & Buku Besar
// =========================================================================

window.zahirState = {
  kategoriMenu: 'keuangan', // 'keuangan' | 'penjualan' | 'pembelian' | 'barang' | 'bukubesar'
  reportId: 'lr_2kolom',
  bulan1: new Date().toISOString().slice(0, 7),
  bulan2: '',
  unit: 'ALL',
  akunBukuBesar: '1100-00-010',
  lastRenderedHtml: '',
  lastRenderedTitle: 'Laporan Keuangan',
  lastExcelRows: []
};

function getBulanSebelumnya(ym) {
  var [y, m] = ym.split('-').map(Number);
  var d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatNamaBulanInggris(ym) {
  if (!ym) return '-';
  var [y, m] = ym.split('-').map(Number);
  var names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${names[(m - 1) % 12]} ${y}`;
}

function fmtZahirNum(val) {
  var n = Number(val) || 0;
  var absStr = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? '-' + absStr : absStr;
}

// =========================================================================
// 1. DAFTAR KATALOG LAPORAN (5 KATEGORI ALA ZAHIR ACCOUNTING)
// =========================================================================
const ZAHIR_REPORT_CATALOG = {
  keuangan: [
    { id: 'lr_standar', title: 'Laba Rugi Standar', desc: 'Laporan Laba Rugi 1 periode lengkap dengan rasio % terhadap pendapatan.', mode: '1bulan' },
    { id: 'lr_2kolom', title: 'Laba Rugi - Perbandingan 2 Kolom', desc: 'Perbandingan Laba Rugi 2 bulan berdampingan beserta selisih kenaikan/penurunan.', mode: '2bulan' },
    { id: 'lr_4unit', title: 'Laba Rugi - Perbandingan 4 Kolom (Unit)', desc: 'Perbandingan kinerja Banin, Banat, Kantin Daycare & Gudang Pusat.', mode: '1bulan_all' },
    { id: 'lr_ytd', title: 'Laba Rugi - Years to Date (YTD)', desc: 'Akumulasi pendapatan, HPP, dan beban dari Januari hingga bulan terpilih.', mode: '1bulan' },
    { id: 'neraca_standar', title: 'Neraca Standar', desc: 'Laporan Posisi Keuangan (Aset = Kewajiban + Ekuitas) akhir periode.', mode: '1bulan' },
    { id: 'neraca_2kolom', title: 'Neraca - Perbandingan 2 Kolom', desc: 'Perbandingan posisi Aset, Hutang & Modal antara 2 bulan.', mode: '2bulan' },
    { id: 'neraca_saldo', title: 'Neraca Saldo (Trial Balance)', desc: 'Daftar saldo Debit dan Kredit seluruh akun COA 7-digit.', mode: '1bulan' },
    { id: 'aruskas_rangkuman', title: 'Arus Kas - Rangkuman', desc: 'Ringkasan arus kas masuk dan keluar aktivitas operasi serta saldo akhir kas/bank.', mode: '1bulan' },
    { id: 'aruskas_rincian', title: 'Arus Kas - Rincian Mutasi Kas & Bank', desc: 'Rincian kronologis seluruh transaksi kas tunai, transfer bank, dan pelunasan tempo.', mode: '1bulan' }
  ],
  bukubesar: [
    { id: 'bb_akun', title: 'Buku Besar - Rincian per Akun COA', desc: 'Mutasi Debit, Kredit & Saldo Berjalan untuk setiap akun (Kas, Bank, Hutang, Penjualan, Biaya).', mode: 'bukubesar' },
    { id: 'jurnal_umum', title: 'Jurnal Umum Otomatis (General Journal)', desc: 'Rekap penjurnalan otomatis dari transaksi POS, Pembelian, Biaya & Mutasi Kas/Bank.', mode: '1bulan' }
  ],
  penjualan: [
    { id: 'jual_kategori', title: 'Penjualan & Margin per Kategori Produk', desc: 'Analisa omzet, HPP, dan laba kotor (Makanan, Minuman, ATK, Pembersih, Seragam).', mode: '1bulan' },
    { id: 'jual_kanal', title: 'Penjualan per Kanal (POS, Bazar & Wali Santri)', desc: 'Rekap omzet berdasarkan sumber transaksi toko, bazar/daycare, dan portal santri.', mode: '1bulan' },
    { id: 'piutang_karyawan', title: 'Buku Pembantu Piutang Karyawan', desc: 'Daftar saldo kasbon karyawan yang belum lunas dan riwayat potongan gaji.', mode: '1bulan' }
  ],
  pembelian: [
    { id: 'beli_supplier', title: 'Rekap Pembelian per Supplier', desc: 'Total belanja kulakan tunai maupun tempo berdasarkan pemasok.', mode: '1bulan' },
    { id: 'umur_hutang', title: 'Analisa Umur Hutang Usaha (AP Aging)', desc: 'Daftar faktur tempo aktif beserta status jatuh tempo supplier.', mode: '1bulan' }
  ],
  barang: [
    { id: 'persediaan_kategori', title: 'Valuasi Persediaan Akhir per Kategori', desc: 'Nilai aset persediaan modal & potensi jual per kelompok barang.', mode: '1bulan' },
    { id: 'penyesuaian_stok', title: 'Laporan Penyesuaian Persediaan (SO & Bad Stock)', desc: 'Rincian selisih Stock Opname dan barang rusak/expired (afkir).', mode: '1bulan' },
    { id: 'aset_penyusutan', title: 'Daftar Aset Tetap & Penyusutan Bulanan', desc: 'Inventaris peralatan toko/gudang dan beban penyusutan garis lurus (48 bulan).', mode: '1bulan' }
  ]
};

// =========================================================================
// 2. INJEKSI TAB "5. PUSAT LAPORAN (ZAHIR)" KE MENU KEUANGAN
// =========================================================================
function initZahirReportCenterUI() {
  var section = document.getElementById('tab-keuangan-retail');
  if (!section || document.getElementById('btnKeuSubZahir')) return;

  window.zahirState.bulan2 = getBulanSebelumnya(window.zahirState.bulan1);

  var btnStd = document.getElementById('btnKeuSubStandar') || document.getElementById('btnKeuSubLaba');
  if (btnStd && btnStd.parentElement) {
    var navBar = btnStd.parentElement;
    navBar.className = 'max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-sm';

    var btnZ = document.createElement('button');
    btnZ.type = 'button';
    btnZ.id = 'btnKeuSubZahir';
    btnZ.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
    btnZ.innerHTML = '<i class="fa-solid fa-file-invoice-dollar text-sky-600"></i> <span>5. Laporan Akuntansi</span>';
    btnZ.onclick = function () { switchKeuSubTab('zahir'); };
    navBar.appendChild(btnZ);
  }

  var pane = document.createElement('div');
  pane.id = 'keuSubTabZahir';
  pane.style.display = 'none';
  pane.className = 'bg-white rounded-3xl border border-slate-300 shadow-sm overflow-hidden';
  pane.innerHTML = `
    <!-- TOP BAR ALA ZAHIR ACCOUNTING -->
    <div class="bg-[#0d5c8a] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2.5">
        <i class="fa-solid fa-chart-pie text-sky-200 text-base"></i>
        <div>
          <div class="font-black text-sm tracking-wide">PUSAT LAPORAN AKUNTANSI ISLAM MART</div>
          <div class="text-[10px] text-sky-100">Standar Pelaporan Keuangan, Perbandingan Multi-Periode, Neraca Saldo & Buku Besar</div>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" onclick="exportExcelZahirActive()" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-black flex items-center gap-1.5 shadow-xs">
          <i class="fa-solid fa-file-excel"></i> Export Excel
        </button>
        <button type="button" onclick="printZahirPreviewA4()" class="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-black flex items-center gap-1.5 shadow-xs">
          <i class="fa-solid fa-print"></i> Cetak Laporan A4
        </button>
      </div>
    </div>

    <!-- FILTER PARAMETER BAR -->
    <div class="bg-slate-100 border-b border-slate-300 px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs">
      <div class="flex items-center gap-1.5">
        <span class="font-bold text-slate-600">Periode Utama:</span>
        <input type="month" id="zahirBulan1" onchange="onZahirFilterChange()" class="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold">
      </div>
      <div id="zahirWrapBulan2" class="flex items-center gap-1.5">
        <span class="font-bold text-slate-600">Pembanding (Kolom 2):</span>
        <input type="month" id="zahirBulan2" onchange="onZahirFilterChange()" class="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold">
      </div>
      <div id="zahirWrapUnit" class="flex items-center gap-1.5">
        <span class="font-bold text-slate-600">Unit Usaha:</span>
        <select id="zahirUnitSelect" onchange="onZahirFilterChange()" class="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold">
          <option value="ALL">Konsolidasi Semua Unit</option>
          <option value="Banin">Toko IM Banin</option>
          <option value="Banat">Toko IM Banat</option>
          <option value="Kantin Daycare">Kantin Daycare</option>
          <option value="Gudang Pusat">Gudang Pusat (DC)</option>
        </select>
      </div>
      <div id="zahirWrapAkunBB" style="display:none;" class="flex items-center gap-1.5">
        <span class="font-bold text-slate-600">Akun Buku Besar:</span>
        <select id="zahirAkunSelect" onchange="onZahirFilterChange()" class="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold">
          <option value="1100-00-010">1100-00-010 • Kas Tunai & Laci Kasir</option>
          <option value="1100-00-020">1100-00-020 • Rekening Bank (BRI / BSI)</option>
          <option value="1200-00-010">1200-00-010 • Piutang Karyawan (Kasbon)</option>
          <option value="2100-00-010">2100-00-010 • Hutang Usaha Supplier (Tempo)</option>
          <option value="4100-00-010">4100-00-010 • Pendapatan Penjualan</option>
          <option value="6100-00-010">6100-00-010 • Beban Gaji & Operasional</option>
        </select>
      </div>
      <button type="button" onclick="renderZahirReportWorkspace()" class="px-3 py-1.5 bg-[#0d5c8a] text-white rounded-lg font-bold hover:bg-[#09476b]">
        <i class="fa-solid fa-rotate"></i> Muat Ulang
      </button>
    </div>

    <!-- WORKSPACE 3 PANEL (SIDEBAR KIRI + DAFTAR TENGAH + LIVE A4 PREVIEW KANAN) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 min-h-[640px]">
      <!-- PANEL 1: IKON KATEGORI KIRI -->
      <div class="lg:col-span-2 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-300 p-2.5 flex lg:flex-col gap-2 overflow-x-auto">
        <button type="button" id="zCatBtn_keuangan" onclick="selectZahirCategory('keuangan')"
          class="p-2.5 rounded-xl bg-[#009999] text-white text-center flex flex-col items-center justify-center gap-1 shrink-0 shadow-xs">
          <i class="fa-solid fa-file-invoice-dollar text-lg"></i>
          <span class="text-[11px] font-black leading-tight">Laporan Keuangan</span>
        </button>
        <button type="button" id="zCatBtn_bukubesar" onclick="selectZahirCategory('bukubesar')"
          class="p-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-center flex flex-col items-center justify-center gap-1 shrink-0">
          <i class="fa-solid fa-book text-lg text-indigo-600"></i>
          <span class="text-[11px] font-black leading-tight">Buku Besar & Jurnal</span>
        </button>
        <button type="button" id="zCatBtn_penjualan" onclick="selectZahirCategory('penjualan')"
          class="p-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-center flex flex-col items-center justify-center gap-1 shrink-0">
          <i class="fa-solid fa-cash-register text-lg text-blue-600"></i>
          <span class="text-[11px] font-black leading-tight">Penjualan & Piutang</span>
        </button>
        <button type="button" id="zCatBtn_pembelian" onclick="selectZahirCategory('pembelian')"
          class="p-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-center flex flex-col items-center justify-center gap-1 shrink-0">
          <i class="fa-solid fa-truck-ramp-box text-lg text-lime-700"></i>
          <span class="text-[11px] font-black leading-tight">Pembelian & Hutang</span>
        </button>
        <button type="button" id="zCatBtn_barang" onclick="selectZahirCategory('barang')"
          class="p-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-center flex flex-col items-center justify-center gap-1 shrink-0">
          <i class="fa-solid fa-boxes-stacked text-lg text-amber-600"></i>
          <span class="text-[11px] font-black leading-tight">Persediaan & Aset</span>
        </button>
      </div>

      <!-- PANEL 2: DAFTAR NAMA LAPORAN TENGAH -->
      <div class="lg:col-span-3 bg-white border-b lg:border-b-0 lg:border-r border-slate-300 flex flex-col">
        <div id="zahirListHeader" class="px-3 py-2 bg-slate-200 border-b border-slate-300 font-black text-xs text-slate-800">
          Laporan Keuangan
        </div>
        <div id="zahirReportListBox" class="divide-y divide-slate-100 overflow-y-auto max-h-[580px]"></div>
      </div>

      <!-- PANEL 3: LIVE PREVIEW KERTAS A4 KANAN -->
      <div class="lg:col-span-7 bg-slate-200/80 p-3 sm:p-5 overflow-auto flex flex-col items-center">
        <div id="zahirPaperPreview" class="bg-white w-full max-w-[760px] min-h-[560px] border border-slate-400 shadow-lg p-5 sm:p-7 text-[#1e293b]" style="font-family: Arial, Helvetica, sans-serif;">
          <div class="py-16 text-center text-slate-400 text-xs">Memuat pratinjau laporan...</div>
        </div>
        <div id="zahirPreviewCaption" class="mt-2 text-[11px] text-slate-600 font-semibold"></div>
      </div>
    </div>
  `;
  section.appendChild(pane);

  // Hubungkan ke switchKeuSubTab
  var origSwitchKeu = window.switchKeuSubTab;
  if (typeof origSwitchKeu === 'function' && !origSwitchKeu._zahirWrapped) {
    window.switchKeuSubTab = function (sub) {
      var pZ = document.getElementById('keuSubTabZahir');
      var bZ = document.getElementById('btnKeuSubZahir');
      if (pZ) pZ.style.display = 'none';
      if (bZ) bZ.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';

      if (sub === 'zahir') {
        ['keuSubTabSetoran', 'keuSubTabBiaya', 'keuSubTabLaba', 'keuSubTabStandar'].forEach(id => {
          var el = document.getElementById(id);
          if (el) el.style.display = 'none';
        });
        ['btnKeuSubSetoran', 'btnKeuSubBiaya', 'btnKeuSubLaba', 'btnKeuSubStandar'].forEach(id => {
          var btn = document.getElementById(id);
          if (btn) btn.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
        });

        if (pZ) pZ.style.display = 'block';
        if (bZ) bZ.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 bg-[#0d5c8a] text-white shadow-sm';

        document.getElementById('zahirBulan1').value = window.zahirState.bulan1;
        document.getElementById('zahirBulan2').value = window.zahirState.bulan2;
        selectZahirCategory(window.zahirState.kategoriMenu);
        return;
      }

      origSwitchKeu.apply(this, arguments);
    };
    window.switchKeuSubTab._zahirWrapped = true;
  }
}

function selectZahirCategory(catKey) {
  window.zahirState.kategoriMenu = catKey;
  var colors = {
    keuangan: 'bg-[#009999] text-white',
    bukubesar: 'bg-indigo-700 text-white',
    penjualan: 'bg-[#0277bd] text-white',
    pembelian: 'bg-[#689f38] text-white',
    barang: 'bg-[#ef6c00] text-white'
  };
  var titles = {
    keuangan: 'Laporan Keuangan',
    bukubesar: 'Buku Besar & Jurnal',
    penjualan: 'Laporan Penjualan dan Piutang',
    pembelian: 'Laporan Pembelian dan Hutang',
    barang: 'Laporan Persediaan dan Aset'
  };

  Object.keys(ZAHIR_REPORT_CATALOG).forEach(k => {
    var btn = document.getElementById('zCatBtn_' + k);
    if (!btn) return;
    btn.className = (k === catKey)
      ? `p-2.5 rounded-xl ${colors[k]} text-center flex flex-col items-center justify-center gap-1 shrink-0 shadow-xs`
      : 'p-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-center flex flex-col items-center justify-center gap-1 shrink-0';
  });

  var hdr = document.getElementById('zahirListHeader');
  if (hdr) hdr.innerText = titles[catKey] || 'Daftar Laporan';

  var list = ZAHIR_REPORT_CATALOG[catKey] || [];
  if (!list.some(x => x.id === window.zahirState.reportId) && list.length > 0) {
    window.zahirState.reportId = list[0].id;
  }

  renderZahirReportList();
  renderZahirReportWorkspace();
}

function renderZahirReportList() {
  var box = document.getElementById('zahirReportListBox');
  if (!box) return;
  var list = ZAHIR_REPORT_CATALOG[window.zahirState.kategoriMenu] || [];

  box.innerHTML = list.map(item => {
    var active = item.id === window.zahirState.reportId;
    return `
      <button type="button" onclick="selectZahirReport('${item.id}')"
        class="w-full text-left px-3.5 py-2.5 text-xs transition ${active ? 'bg-sky-100 text-[#0d5c8a] font-black border-l-4 border-[#0d5c8a]' : 'text-slate-700 hover:bg-slate-50 font-medium'}">
        ${item.title}
      </button>
    `;
  }).join('');
}

function selectZahirReport(repId) {
  window.zahirState.reportId = repId;
  renderZahirReportList();
  renderZahirReportWorkspace();
}

function onZahirFilterChange() {
  window.zahirState.bulan1 = document.getElementById('zahirBulan1')?.value || new Date().toISOString().slice(0, 7);
  window.zahirState.bulan2 = document.getElementById('zahirBulan2')?.value || getBulanSebelumnya(window.zahirState.bulan1);
  window.zahirState.unit = document.getElementById('zahirUnitSelect')?.value || 'ALL';
  window.zahirState.akunBukuBesar = document.getElementById('zahirAkunSelect')?.value || '1100-00-010';
  renderZahirReportWorkspace();
}

// =========================================================================
// 3. ENGINE KALKULASI AKUNTANSI MULTI-PERIODE & MULTI-UNIT
// =========================================================================
async function fetchMasterDataZahir() {
  const [allBarang, allAset, allTempo, allPiutang] = await Promise.all([
    querySafeAll(['master_barang']),
    querySafeAll(['master_aset']),
    supaClient.from('pembelian_faktur').select('*').eq('status_bayar', 'Tempo').gt('total_nominal', 0),
    querySafeAll(['keuangan_piutang_karyawan'])
  ]);
  return {
    allBarang,
    allAset,
    allTempo: allTempo?.data || [],
    allPiutang
  };
}

async function hitungSnapshotBulanZahir(bulan, unitFilter, masterCache) {
  var start = bulan + '-01';
  var parts = bulan.split('-');
  var lastDay = new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  var end = `${bulan}-${String(lastDay).padStart(2, '0')}`;

  var matchUnit = (uVal) => {
    if (unitFilter === 'ALL') return true;
    return String(uVal || '').trim().toLowerCase() === unitFilter.toLowerCase();
  };

  const [
    posRows,
    bazarRows,
    orderRows,
    fakturRows,
    biayaRows,
    soRows,
    badStockRows,
    shiftRows,
    returPosRes,
    mutasiKbRes,
    saldoAwalRes,
    closingRes
  ] = await Promise.all([
    querySafeMonth(['pos_transaksi', 'transaksi_pos'], bulan, 'tanggal'),
    typeof fetchBazarBulanIni === 'function' ? fetchBazarBulanIni(bulan) : querySafeMonth(['bazar_transaksi'], bulan, 'tanggal'),
    typeof fetchOrderSantriBulanIni === 'function' ? fetchOrderSantriBulanIni(bulan) : querySafeMonth(['orders'], bulan, 'tanggal'),
    querySafeMonth(['pembelian_faktur'], bulan, 'tanggal'),
    querySafeMonth(['biaya_operasional', 'keuangan_biaya'], bulan, 'tanggal'),
    querySafeAll(['stock_opname']),
    querySafeMonth(['retur_badstock', 'retur_barang'], bulan, 'tanggal'),
    querySafeAll(['pos_shifts', 'pos_shift']),
    supaClient.from('pos_retur').select('*').gte('tanggal', start).lte('tanggal', end),
    supaClient.from('keuangan_mutasi_kas_bank').select('*').gte('tanggal', start).lte('tanggal', end),
    supaClient.from('keuangan_saldo_awal').select('*').eq('periode', bulan).maybeSingle(),
    supaClient.from('keuangan_tutup_buku').select('*').eq('periode', bulan).maybeSingle()
  ]);

  var masterByBc = {};
  var masterByNm = {};
  var katMap = {};
  (typeof KATEGORI_RITEL_URUT !== 'undefined' ? KATEGORI_RITEL_URUT : ['Makanan', 'Minuman', 'ATK', 'Pembersih', 'Pembersih Badan', 'Seragam dan Pakaian', 'Kategori Lainnya']).forEach(k => {
    katMap[k] = { kategori: k, omzet: 0, hpp: 0, stokPcs: 0, stokModal: 0, stokJual: 0 };
  });

  masterCache.allBarang.forEach(b => {
    var kNorm = typeof normalizeKategoriRitel === 'function' ? normalizeKategoriRitel(b.kategori) : 'Kategori Lainnya';
    var info = { hb: Number(b.harga_beli) || 0, kat: kNorm };
    if (b.barcode) masterByBc[String(b.barcode).trim()] = info;
    if (b.nama) masterByNm[String(b.nama).trim().toLowerCase()] = info;

    if (matchUnit(b.im)) {
      var q = Math.max(0, Number(b.qty) || 0);
      katMap[kNorm].stokPcs += q;
      katMap[kNorm].stokModal += q * (Number(b.harga_beli) || 0);
      katMap[kNorm].stokJual += q * (Number(b.harga_jual) || 0);
    }
  });

  // 1. Pendapatan & HPP (POS + Bazar + Wali Santri)
  var jualPosTunai = 0;
  var jualPosNonTunai = 0;
  var diskonJual = 0;
  var hppTotal = 0;

  posRows.filter(r => matchUnit(r.unit_toko || r.im)).forEach(t => {
    var net = Number(t.total_belanja || t.total_nominal || t.total || 0);
    diskonJual += Number(t.diskon || t.total_diskon || 0);
    var m = String(t.metode_bayar || 'Tunai').toLowerCase();
    if (m.includes('tunai') || m.includes('cash')) jualPosTunai += net;
    else jualPosNonTunai += net;

    var items = Array.isArray(t.items) ? t.items : [];
    var sumItemJual = 0;
    var sumItemHpp = 0;
    items.forEach(it => {
      var q = Number(it.qty) || 0;
      var sub = Number(it.subtotal) || (q * Number(it.harga_jual || it.harga || 0));
      var ref = masterByBc[String(it.barcode || '').trim()] || masterByNm[String(it.nama || it.nama_barang || '').trim().toLowerCase()] || null;
      var hb = Number(it.harga_beli) || (ref ? ref.hb : 0);
      var k = it.kategori ? normalizeKategoriRitel(it.kategori) : (ref ? ref.kat : 'Kategori Lainnya');
      katMap[k].omzet += sub;
      katMap[k].hpp += q * hb;
      sumItemJual += sub;
      sumItemHpp += q * hb;
    });
    if (items.length === 0) {
      var hppOld = Number(t.total_hpp || t.total_modal || 0);
      katMap['Kategori Lainnya'].omzet += net;
      katMap['Kategori Lainnya'].hpp += hppOld;
      hppTotal += hppOld;
    } else {
      if (Math.abs(net - sumItemJual) >= 1) katMap['Kategori Lainnya'].omzet += (net - sumItemJual);
      var hppRow = Number(t.total_hpp || t.total_modal || 0);
      hppTotal += hppRow > 0 ? hppRow : sumItemHpp;
    }
  });

  var jualBazar = 0;
  var jualBazarTunai = 0;
  var hppBazar = 0;
  bazarRows.filter(b => String(b.jenis || '').toUpperCase() === 'PENJUALAN' && matchUnit(b.im || b.unit || b.unit_toko)).forEach(b => {
    var omz = Number(b.total_nominal || b.total || b.nominal || 0);
    var hpp = Number(b.total_modal) || ((Number(b.qty) || 1) * (Number(b.harga_beli || b.modal || 0)));
    jualBazar += omz;
    hppBazar += hpp;
    if (String(b.metode_bayar || b.metode || 'Cash').toLowerCase().includes('cash')) jualBazarTunai += omz;
    katMap['Kategori Lainnya'].omzet += omz;
    katMap['Kategori Lainnya'].hpp += hpp;
  });

  var jualSantri = 0;
  var hppSantri = 0;
  orderRows.filter(o => {
    var kode = String(o.no_po || o.kode_po || '').toUpperCase();
    return (kode.startsWith('SNT') || String(o.tipe || '').toLowerCase().includes('santri')) &&
      String(o.status || '').toLowerCase() === 'selesai' &&
      matchUnit(o.im || o.unit_toko);
  }).forEach(o => {
    var omz = Number(o.total_estimasi || o.total_nominal || o.total || 0);
    var items = typeof parseItemsAman === 'function' ? parseItemsAman(o.items) : (Array.isArray(o.items) ? o.items : []);
    var hppOrd = 0;
    items.forEach(it => {
      var q = Number(it.qty) || 0;
      var ref = masterByBc[String(it.barcode || '').trim()] || masterByNm[String(it.nama || '').trim().toLowerCase()] || null;
      var hb = Number(it.harga_beli) || (ref ? ref.hb : 0);
      var k = it.kategori ? normalizeKategoriRitel(it.kategori) : (ref ? ref.kat : 'Kategori Lainnya');
      hppOrd += q * hb;
      katMap[k].omzet += Number(it.subtotal) || (q * Number(it.harga_jual || it.harga || 0));
      katMap[k].hpp += q * hb;
    });
    jualSantri += omz;
    hppSantri += hppOrd;
  });

  // Retur POS
  var returPosList = (returPosRes?.data || []).filter(r => matchUnit(r.unit_toko));
  var totalReturPos = returPosList.reduce((s, r) => s + (Number(r.total_refund) || 0), 0);
  var totalHppReturPos = returPosList.reduce((s, r) => s + (Number(r.total_hpp_retur) || 0), 0);

  var totalPendapatanUsaha = (jualPosTunai + jualPosNonTunai + jualBazar + jualSantri) - totalReturPos;
  var totalBiayaProduksiHpp = Math.max(0, (hppTotal + hppBazar + hppSantri) - totalHppReturPos);

  // 2. Biaya Lain atas Pendapatan (SO Kurang, Bad Stock, Selisih Kas)
  var rugiSO = 0;
  var lebihSO = 0;
  soRows.filter(s => matchUnit(s.unit_toko || s.im) && String(s.created_at || s.tanggal || '').startsWith(bulan)).forEach(s => {
    var diff = (Number(s.stok_fisik) || 0) - (Number(s.stok_komputer) || 0);
    var val = diff * (Number(s.harga_beli) || 0);
    if (diff < 0) rugiSO += Math.abs(val);
    else if (diff > 0) lebihSO += val;
  });

  var rugiBadStock = 0;
  badStockRows.filter(r => matchUnit(r.unit_toko || r.im) && String(r.jenis || 'BAD_STOCK') === 'BAD_STOCK').forEach(r => {
    rugiBadStock += Number(r.total_nominal || ((Number(r.qty) || 0) * (Number(r.harga_beli) || 0))) || 0;
  });

  var selisihKas = 0;
  shiftRows.filter(sh => matchUnit(sh.unit_toko || sh.im) && String(sh.waktu_tutup || sh.created_at || '').startsWith(bulan)).forEach(sh => {
    selisihKas += Number(sh.selisih || 0);
  });

  var totalBiayaLainHpp = rugiSO + rugiBadStock + (selisihKas < 0 ? Math.abs(selisihKas) : 0) - lebihSO - (selisihKas > 0 ? selisihKas : 0);
  var totalBiayaAtasPendapatan = totalBiayaProduksiHpp + totalBiayaLainHpp;
  var labaKotor = totalPendapatanUsaha - totalBiayaAtasPendapatan;

  // 3. Pengeluaran Operasional (6100 Biaya Operasional & 6600 Biaya Non Operasional / Penyusutan)
  var gajiKaryawan = 0;
  var biayaListrikAir = 0;
  var biayaPlastikKemasan = 0;
  var biayaAtkStruk = 0;
  var biayaTransportLain = 0;

  biayaRows.filter(r => matchUnit(r.unit_toko || r.im)).forEach(b => {
    var k = String(b.kategori || '').toLowerCase();
    var nom = Number(b.nominal) || 0;
    if (k.includes('gaji') || k.includes('upah')) gajiKaryawan += nom;
    else if (k.includes('listrik') || k.includes('air')) biayaListrikAir += nom;
    else if (k.includes('plastik') || k.includes('kemasan')) biayaPlastikKemasan += nom;
    else if (k.includes('atk') || k.includes('struk')) biayaAtkStruk += nom;
    else biayaTransportLain += nom;
  });

  var totalBiayaOperasional = gajiKaryawan + biayaListrikAir + biayaPlastikKemasan + biayaAtkStruk + biayaTransportLain;

  // Biaya Non Operasional: Penyusutan Aset Tetap (48 bulan / 4 tahun)
  var totalNilaiAset = 0;
  if (unitFilter === 'ALL') {
    masterCache.allAset.forEach(a => {
      totalNilaiAset += Number(a.jumlah) || ((Number(a.stock || a.qty || 1)) * (Number(a.harga_satuan || a.harga || 0)));
    });
  }
  var penyusutanAsetBulanan = Math.round(totalNilaiAset / 48);
  var totalBiayaNonOperasional = penyusutanAsetBulanan;
  var totalPengeluaranOperasional = totalBiayaOperasional + totalBiayaNonOperasional;
  var labaOperasi = labaKotor - totalPengeluaranOperasional;

  // 4. Neraca & Arus Kas
  var persediaanAkhir = Object.values(katMap).reduce((s, x) => s + x.stokModal, 0);
  if (closingRes?.data?.status === 'CLOSED' && unitFilter === 'ALL' && closingRes.data.snapshot_data?.persediaanAkhirTotal) {
    persediaanAkhir = Number(closingRes.data.snapshot_data.persediaanAkhirTotal);
  }

  var sa = saldoAwalRes?.data || { kas_tunai: 0, saldo_bank: 0, modal_yayasan: 0, laba_ditahan: 0 };
  var belanjaTunai = fakturRows.filter(f => matchUnit(f.unit_toko) && String(f.status_bayar) !== 'Tempo').reduce((s, f) => s + (Number(f.total_nominal) || 0), 0);
  var belanjaTempo = fakturRows.filter(f => matchUnit(f.unit_toko) && String(f.status_bayar) === 'Tempo').reduce((s, f) => s + (Number(f.total_nominal) || 0), 0);

  var mutasiKbList = (mutasiKbRes?.data || []).filter(m => unitFilter === 'ALL' || String(m.unit_toko || '').toLowerCase() === unitFilter.toLowerCase() || String(m.unit_toko || '').toLowerCase() === 'all');
  var deltaKas = 0;
  var deltaBank = 0;
  var deltaModal = 0;
  mutasiKbList.forEach(m => {
    var nom = Number(m.nominal) || 0;
    if (m.jenis_mutasi === 'SETOR_BANK') { deltaKas -= nom; deltaBank += nom; }
    else if (m.jenis_mutasi === 'TARIK_BANK') { deltaBank -= nom; deltaKas += nom; }
    else if (m.jenis_mutasi === 'BAYAR_TEMPO_BANK') { deltaBank -= nom; }
    else if (m.jenis_mutasi === 'BAYAR_TEMPO_KAS') { deltaKas -= nom; }
    else if (m.jenis_mutasi === 'KOREKSI_BIAYA_BANK') { deltaKas += nom; deltaBank -= nom; }
    else if (m.jenis_mutasi === 'MODAL_MASUK_BANK') { deltaBank += nom; deltaModal += nom; }
    else if (m.jenis_mutasi === 'SETOR_YAYASAN_BANK') { deltaBank -= nom; deltaModal -= nom; }
  });

  var kasTunaiAkhir = (Number(sa.kas_tunai) || 0) + jualPosTunai + jualBazarTunai - belanjaTunai - totalBiayaOperasional + deltaKas;
  var saldoBankAkhir = (Number(sa.saldo_bank) || 0) + jualPosNonTunai + (jualBazar - jualBazarTunai) + jualSantri + deltaBank;
  var piutangKaryawanAktif = masterCache.allPiutang.filter(p => matchUnit(p.unit_toko) && p.status === 'Belum Lunas').reduce((s, p) => s + (Number(p.nominal) || 0), 0);
  var hutangSupplierAktif = masterCache.allTempo.filter(f => matchUnit(f.unit_toko)).reduce((s, f) => s + (Number(f.total_nominal) || 0), 0);

  var nilaiBukuAset = Math.max(0, totalNilaiAset - penyusutanAsetBulanan);
  var totalAset = kasTunaiAkhir + saldoBankAkhir + persediaanAkhir + piutangKaryawanAktif + nilaiBukuAset;
  var modalYayasan = (Number(sa.modal_yayasan) || 0) + deltaModal;
  var labaDitahan = Number(sa.laba_ditahan) || 0;
  var penyeimbangEkuitas = totalAset - hutangSupplierAktif - (modalYayasan + labaDitahan + labaOperasi);
  var totalEkuitas = modalYayasan + labaDitahan + labaOperasi + penyeimbangEkuitas;

  return {
    bulan,
    unitFilter,
    katMap,
    jualPosTunai,
    jualPosNonTunai,
    jualBazar,
    jualSantri,
    diskonJual,
    totalReturPos,
    totalPendapatanUsaha,
    totalBiayaProduksiHpp,
    rugiSO,
    lebihSO,
    rugiBadStock,
    selisihKas,
    totalBiayaLainHpp,
    totalBiayaAtasPendapatan,
    labaKotor,
    gajiKaryawan,
    biayaListrikAir,
    biayaPlastikKemasan,
    biayaAtkStruk,
    biayaTransportLain,
    totalBiayaOperasional,
    totalNilaiAset,
    penyusutanAsetBulanan,
    totalBiayaNonOperasional,
    totalPengeluaranOperasional,
    labaOperasi,
    kasAwal: Number(sa.kas_tunai) || 0,
    bankAwal: Number(sa.saldo_bank) || 0,
    kasTunaiAkhir,
    saldoBankAkhir,
    persediaanAkhir,
    piutangKaryawanAktif,
    nilaiBukuAset,
    totalAset,
    hutangSupplierAktif,
    modalYayasan,
    labaDitahan,
    penyeimbangEkuitas,
    totalEkuitas,
    belanjaTunai,
    belanjaTempo,
    mutasiKbList,
    fakturRows: fakturRows.filter(f => matchUnit(f.unit_toko)),
    posRows: posRows.filter(r => matchUnit(r.unit_toko || r.im)),
    biayaRows: biayaRows.filter(r => matchUnit(r.unit_toko || r.im))
  };
}

// =========================================================================
// 4. RENDER WORKSPACE PRATINJAU A4 ALA ZAHIR ACCOUNTING
// =========================================================================
async function renderZahirReportWorkspace() {
  var paper = document.getElementById('zahirPaperPreview');
  var caption = document.getElementById('zahirPreviewCaption');
  if (!paper) return;

  var st = window.zahirState;
  var repObj = (ZAHIR_REPORT_CATALOG[st.kategoriMenu] || []).find(x => x.id === st.reportId);
  if (!repObj) return;

  // Atur visibilitas filter atas sesuai jenis laporan
  var wrapB2 = document.getElementById('zahirWrapBulan2');
  var wrapUnit = document.getElementById('zahirWrapUnit');
  var wrapBB = document.getElementById('zahirWrapAkunBB');
  if (wrapB2) wrapB2.style.display = repObj.mode === '2bulan' ? 'flex' : 'none';
  if (wrapUnit) wrapUnit.style.display = repObj.mode === '1bulan_all' ? 'none' : 'flex';
  if (wrapBB) wrapBB.style.display = repObj.mode === 'bukubesar' ? 'flex' : 'none';

  if (caption) caption.innerText = repObj.desc;
  paper.innerHTML = '<div class="py-16 text-center text-slate-400 text-xs font-bold">Menyusun dokumen laporan...</div>';

  try {
    var masterCache = await fetchMasterDataZahir();
    var timestampNow = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ',   ' +
      new Date().toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
    var unitSubtitle = st.unit === 'ALL' ? 'KONSOLIDASI SELURUH UNIT ISLAM MART' : `UNIT USAHA: ${st.unit.toUpperCase()}`;

    var headerHtml = (judul, subJudul) => `
      <div style="font-size:9.5px;color:#475569;margin-bottom:8px;">${timestampNow}</div>
      <div style="text-align:center;margin-bottom:14px;">
        <div style="font-size:10px;font-weight:700;letter-spacing:0.5px;color:#334155;">ISLAM MART • ${unitSubtitle}</div>
        <div style="font-size:17px;font-weight:800;color:#0d5c8a;margin:2px 0;">${judul}</div>
        <div style="font-size:11px;font-weight:700;color:#334155;">${subJudul}</div>
      </div>
    `;

    var footerHtml = `
      <div style="margin-top:20px;padding-top:6px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:9.5px;color:#475569;">
        <span>Page Number : 1</span>
        <span>Dicetak dari Sistem Akuntansi Islam Mart</span>
      </div>
    `;

    var bodyHtml = '';
    var excelExport = [];

    // ---------------------------------------------------------------------
    // A. LABA RUGI - PERBANDINGAN 2 KOLOM (PERSIS SEPERTI GAMBAR ZAHIR)
    // ---------------------------------------------------------------------
    if (st.reportId === 'lr_2kolom' || st.reportId === 'lr_standar') {
      var is2Col = st.reportId === 'lr_2kolom';
      var d1 = await hitungSnapshotBulanZahir(st.bulan1, st.unit, masterCache);
      var d2 = is2Col ? await hitungSnapshotBulanZahir(st.bulan2 || getBulanSebelumnya(st.bulan1), st.unit, masterCache) : null;

      var barisLR = (kode, nama, v1, v2, level) => {
        var pad = level === 1 ? '0px' : (level === 2 ? '14px' : '28px');
        var v1Str = fmtZahirNum(v1);
        var v2Str = is2Col ? fmtZahirNum(v2) : fmtPctKeu(v1, d1.totalPendapatanUsaha);
        var diffStr = is2Col ? fmtZahirNum((Number(v1) || 0) - (Number(v2) || 0)) : '';

        excelExport.push({
          'Kode COA': kode,
          'Keterangan': nama,
          [formatNamaBulanInggris(d1.bulan)]: Number(v1) || 0,
          ...(is2Col ? { [formatNamaBulanInggris(d2.bulan)]: Number(v2) || 0, 'Selisih': (Number(v1) || 0) - (Number(v2) || 0) } : { '% Omzet': v2Str })
        });

        return `
          <tr>
            <td style="padding:2px 4px 2px ${pad};font-size:10.5px;">${kode ? `<span style="font-family:monospace;color:#334155;">${kode}</span> ` : ''}${nama}</td>
            <td style="padding:2px 6px;text-align:right;font-size:10.5px;font-variant-numeric:tabular-nums;">${v1Str}</td>
            <td style="padding:2px 6px;text-align:right;font-size:10.5px;font-variant-numeric:tabular-nums;">${v2Str}</td>
            ${is2Col ? `<td style="padding:2px 6px;text-align:right;font-size:10.5px;font-variant-numeric:tabular-nums;color:#475569;">${diffStr}</td>` : ''}
          </tr>
        `;
      };

      var subTotalLR = (label, v1, v2, colorHex, topBorder) => {
        var v1Str = fmtZahirNum(v1);
        var v2Str = is2Col ? fmtZahirNum(v2) : fmtPctKeu(v1, d1.totalPendapatanUsaha);
        var diffStr = is2Col ? fmtZahirNum((Number(v1) || 0) - (Number(v2) || 0)) : '';
        var bTop = topBorder ? 'border-top:1px solid #64748b;' : '';
        return `
          <tr style="font-weight:800;color:${colorHex};">
            <td style="padding:4px 4px 4px 14px;font-size:10.5px;">${label}</td>
            <td style="padding:4px 6px;text-align:right;font-size:10.5px;${bTop}border-bottom:1px solid #94a3b8;">${v1Str}</td>
            <td style="padding:4px 6px;text-align:right;font-size:10.5px;${bTop}border-bottom:1px solid #94a3b8;">${v2Str}</td>
            ${is2Col ? `<td style="padding:4px 6px;text-align:right;font-size:10.5px;${bTop}border-bottom:1px solid #94a3b8;">${diffStr}</td>` : ''}
          </tr>
        `;
      };

      bodyHtml = `
        ${headerHtml(
          is2Col ? 'Laba Rugi - Perbandingan 2 Kolom' : 'Laba Rugi Standar',
          is2Col ? `${formatNamaBulanInggris(d1.bulan)} vs ${formatNamaBulanInggris(d2.bulan)}` : `Periode: ${formatNamaBulanInggris(d1.bulan)}`
        )}
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:1.5px solid #0d5c8a;">
              <th style="text-align:left;padding:4px;font-size:10.5px;"></th>
              <th style="text-align:right;padding:4px 6px;font-size:10.5px;width:125px;">${formatNamaBulanInggris(d1.bulan)}<br><span style="font-weight:400;font-size:9.5px;">IDR</span></th>
              <th style="text-align:right;padding:4px 6px;font-size:10.5px;width:125px;">${is2Col ? formatNamaBulanInggris(d2.bulan) + '<br><span style="font-weight:400;font-size:9.5px;">IDR</span>' : 'Rasio<br><span style="font-weight:400;font-size:9.5px;">% Omzet</span>'}</th>
              ${is2Col ? '<th style="text-align:right;padding:4px 6px;font-size:10.5px;width:115px;">Selisih<br><span style="font-weight:400;font-size:9.5px;">IDR</span></th>' : ''}
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="4" style="padding:6px 4px 2px;font-weight:800;font-size:11px;">Pendapatan</td></tr>
            <tr><td colspan="4" style="padding:2px 4px 2px 14px;font-weight:800;font-size:10.5px;">Pendapatan Usaha</td></tr>
            ${barisLR('4100-00-010', 'Penjualan Makanan & Minuman', (d1.katMap['Makanan']?.omzet || 0) + (d1.katMap['Minuman']?.omzet || 0), is2Col ? ((d2.katMap['Makanan']?.omzet || 0) + (d2.katMap['Minuman']?.omzet || 0)) : 0, 3)}
            ${barisLR('4100-00-020', 'Penjualan ATK & Perlengkapan', d1.katMap['ATK']?.omzet || 0, is2Col ? (d2.katMap['ATK']?.omzet || 0) : 0, 3)}
            ${barisLR('4100-00-030', 'Penjualan Pembersih & Pembersih Badan', (d1.katMap['Pembersih']?.omzet || 0) + (d1.katMap['Pembersih Badan']?.omzet || 0), is2Col ? ((d2.katMap['Pembersih']?.omzet || 0) + (d2.katMap['Pembersih Badan']?.omzet || 0)) : 0, 3)}
            ${barisLR('4100-00-040', 'Penjualan Seragam dan Pakaian', d1.katMap['Seragam dan Pakaian']?.omzet || 0, is2Col ? (d2.katMap['Seragam dan Pakaian']?.omzet || 0) : 0, 3)}
            ${barisLR('4100-00-050', 'Penjualan Bazar, Daycare & Lainnya', d1.katMap['Kategori Lainnya']?.omzet || 0, is2Col ? (d2.katMap['Kategori Lainnya']?.omzet || 0) : 0, 3)}
            ${barisLR('4100-00-070', 'Retur & Potongan Penjualan', -d1.totalReturPos, is2Col ? -d2.totalReturPos : 0, 3)}
            ${subTotalLR('Total Pendapatan Usaha', d1.totalPendapatanUsaha, is2Col ? d2.totalPendapatanUsaha : 0, '#0d5c8a', true)}
            ${subTotalLR('Total Pendapatan', d1.totalPendapatanUsaha, is2Col ? d2.totalPendapatanUsaha : 0, '#0d5c8a', false)}

            <tr><td colspan="4" style="padding:10px 4px 2px;font-weight:800;font-size:11px;">Biaya atas Pendapatan</td></tr>
            <tr><td colspan="4" style="padding:2px 4px 2px 14px;font-weight:800;font-size:10.5px;">Harga Pokok Penjualan (HPP)</td></tr>
            ${barisLR('5100-00-010', 'HPP Makanan & Minuman', (d1.katMap['Makanan']?.hpp || 0) + (d1.katMap['Minuman']?.hpp || 0), is2Col ? ((d2.katMap['Makanan']?.hpp || 0) + (d2.katMap['Minuman']?.hpp || 0)) : 0, 3)}
            ${barisLR('5100-00-020', 'HPP ATK & Perlengkapan', d1.katMap['ATK']?.hpp || 0, is2Col ? (d2.katMap['ATK']?.hpp || 0) : 0, 3)}
            ${barisLR('5100-00-030', 'HPP Pembersih & Pembersih Badan', (d1.katMap['Pembersih']?.hpp || 0) + (d1.katMap['Pembersih Badan']?.hpp || 0), is2Col ? ((d2.katMap['Pembersih']?.hpp || 0) + (d2.katMap['Pembersih Badan']?.hpp || 0)) : 0, 3)}
            ${barisLR('5100-00-040', 'HPP Seragam dan Pakaian', d1.katMap['Seragam dan Pakaian']?.hpp || 0, is2Col ? (d2.katMap['Seragam dan Pakaian']?.hpp || 0) : 0, 3)}
            ${barisLR('5100-00-050', 'HPP Bazar, Daycare & Lainnya', d1.katMap['Kategori Lainnya']?.hpp || 0, is2Col ? (d2.katMap['Kategori Lainnya']?.hpp || 0) : 0, 3)}
            ${subTotalLR('Total Harga Pokok Penjualan', d1.totalBiayaProduksiHpp, is2Col ? d2.totalBiayaProduksiHpp : 0, '#0d5c8a', true)}

            <tr><td colspan="4" style="padding:6px 4px 2px 14px;font-weight:800;font-size:10.5px;">Biaya Lain & Penyesuaian Persediaan</td></tr>
            ${barisLR('5200-00-010', 'Selisih Stock Opname (Net)', d1.rugiSO - d1.lebihSO, is2Col ? (d2.rugiSO - d2.lebihSO) : 0, 3)}
            ${barisLR('5200-00-020', 'Kerusakan & Barang Expired (Bad Stock)', d1.rugiBadStock, is2Col ? d2.rugiBadStock : 0, 3)}
            ${barisLR('5200-00-030', 'Selisih Kas Shift Kasir', -d1.selisihKas, is2Col ? -d2.selisihKas : 0, 3)}
            ${subTotalLR('Total Biaya Lain', d1.totalBiayaLainHpp, is2Col ? d2.totalBiayaLainHpp : 0, '#0d5c8a', true)}
            ${subTotalLR('Total Biaya atas Pendapatan', d1.totalBiayaAtasPendapatan, is2Col ? d2.totalBiayaAtasPendapatan : 0, '#0d5c8a', false)}
            ${subTotalLR('Laba/Rugi Kotor', d1.labaKotor, is2Col ? d2.labaKotor : 0, '#b91c1c', true)}

            <tr><td colspan="4" style="padding:10px 4px 2px;font-weight:800;font-size:11px;">Pengeluaran Operasional</td></tr>
            <tr><td colspan="4" style="padding:2px 4px 2px 14px;font-weight:800;font-size:10.5px;">Biaya Operasional</td></tr>
            ${barisLR('6100-00-010', 'Gaji Direksi dan Karyawan', d1.gajiKaryawan, is2Col ? d2.gajiKaryawan : 0, 3)}
            ${barisLR('6100-00-030', 'Listrik, Air dan Telepon', d1.biayaListrikAir, is2Col ? d2.biayaListrikAir : 0, 3)}
            ${barisLR('6100-00-050', 'Plastik, Kemasan & Perlengkapan Toko', d1.biayaPlastikKemasan, is2Col ? d2.biayaPlastikKemasan : 0, 3)}
            ${barisLR('6100-00-060', 'ATK, Kertas Struk & Administrasi', d1.biayaAtkStruk, is2Col ? d2.biayaAtkStruk : 0, 3)}
            ${barisLR('6100-00-070', 'Transportasi, Perawatan & Umum', d1.biayaTransportLain, is2Col ? d2.biayaTransportLain : 0, 3)}
            ${subTotalLR('Total Biaya Operasional', d1.totalBiayaOperasional, is2Col ? d2.totalBiayaOperasional : 0, '#0d5c8a', true)}

            <tr><td colspan="4" style="padding:6px 4px 2px 14px;font-weight:800;font-size:10.5px;">Biaya Non Operasional</td></tr>
            ${barisLR('6600-00-010', 'Penyusutan Peralatan & Inventaris Toko', d1.penyusutanAsetBulanan, is2Col ? d2.penyusutanAsetBulanan : 0, 3)}
            ${subTotalLR('Total Biaya Non Operasional', d1.totalBiayaNonOperasional, is2Col ? d2.totalBiayaNonOperasional : 0, '#0d5c8a', true)}
            ${subTotalLR('Total Pengeluaran Operasional', d1.totalPengeluaranOperasional, is2Col ? d2.totalPengeluaranOperasional : 0, '#0d5c8a', false)}
            ${subTotalLR('Laba/Rugi Operasi', d1.labaOperasi, is2Col ? d2.labaOperasi : 0, '#b91c1c', true)}
          </tbody>
        </table>
      `;
    }

    // ---------------------------------------------------------------------
    // B. LABA RUGI - PERBANDINGAN 4 KOLOM (BANIN, BANAT, DAYCARE, DC)
    // ---------------------------------------------------------------------
    else if (st.reportId === 'lr_4unit') {
      const [uBanin, uBanat, uDaycare, uDC] = await Promise.all([
        hitungSnapshotBulanZahir(st.bulan1, 'Banin', masterCache),
        hitungSnapshotBulanZahir(st.bulan1, 'Banat', masterCache),
        hitungSnapshotBulanZahir(st.bulan1, 'Kantin Daycare', masterCache),
        hitungSnapshotBulanZahir(st.bulan1, 'Gudang Pusat', masterCache)
      ]);

      var row4 = (kode, label, fGet, isBold, colorHex) => {
        var v1 = fGet(uBanin), v2 = fGet(uBanat), v3 = fGet(uDaycare), v4 = fGet(uDC);
        var tot = v1 + v2 + v3 + v4;
        excelExport.push({ 'Kode': kode, 'Akun': label, 'Banin': v1, 'Banat': v2, 'Daycare': v3, 'Gudang DC': v4, 'Total': tot });
        return `
          <tr style="${isBold ? `font-weight:800;color:${colorHex};background:#f8fafc;` : ''}">
            <td style="padding:3px 4px;font-size:10px;">${kode ? kode + ' ' : ''}${label}</td>
            <td style="padding:3px 4px;text-align:right;font-size:10px;">${fmtZahirNum(v1)}</td>
            <td style="padding:3px 4px;text-align:right;font-size:10px;">${fmtZahirNum(v2)}</td>
            <td style="padding:3px 4px;text-align:right;font-size:10px;">${fmtZahirNum(v3)}</td>
            <td style="padding:3px 4px;text-align:right;font-size:10px;">${fmtZahirNum(v4)}</td>
            <td style="padding:3px 4px;text-align:right;font-size:10px;font-weight:800;">${fmtZahirNum(tot)}</td>
          </tr>
        `;
      };

      bodyHtml = `
        ${headerHtml('Laba Rugi - Perbandingan 4 Kolom (Unit Usaha)', `Periode: ${formatNamaBulanInggris(st.bulan1)}`)}
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:1.5px solid #0d5c8a;font-size:10px;">
              <th style="text-align:left;padding:4px;">Keterangan Akun</th>
              <th style="text-align:right;padding:4px;">Banin</th>
              <th style="text-align:right;padding:4px;">Banat</th>
              <th style="text-align:right;padding:4px;">Daycare</th>
              <th style="text-align:right;padding:4px;">Gudang DC</th>
              <th style="text-align:right;padding:4px;">Konsolidasi</th>
            </tr>
          </thead>
          <tbody>
            ${row4('4100-00', 'Total Pendapatan Usaha', x => x.totalPendapatanUsaha, true, '#0d5c8a')}
            ${row4('5100-00', 'Harga Pokok Penjualan (HPP)', x => x.totalBiayaProduksiHpp, false, '#1e293b')}
            ${row4('5200-00', 'Penyesuaian Persediaan & Selisih Kas', x => x.totalBiayaLainHpp, false, '#1e293b')}
            ${row4('', 'Laba/Rugi Kotor', x => x.labaKotor, true, '#0d5c8a')}
            ${row4('6100-01', 'Beban Gaji Karyawan', x => x.gajiKaryawan, false, '#1e293b')}
            ${row4('6100-02', 'Beban Operasional Toko & Gudang', x => x.totalBiayaOperasional - x.gajiKaryawan, false, '#1e293b')}
            ${row4('', 'Laba/Rugi Operasi Unit', x => x.labaOperasi, true, '#b91c1c')}
          </tbody>
        </table>
      `;
    }

    // ---------------------------------------------------------------------
    // C. LABA RUGI - YEAR TO DATE (YTD)
    // ---------------------------------------------------------------------
    else if (st.reportId === 'lr_ytd') {
      var [yr, mo] = st.bulan1.split('-').map(Number);
      var snaps = [];
      for (var m = 1; m <= mo; m++) {
        var ymStr = `${yr}-${String(m).padStart(2, '0')}`;
        snaps.push(await hitungSnapshotBulanZahir(ymStr, st.unit, masterCache));
      }
      var sumF = (fn) => snaps.reduce((s, x) => s + fn(x), 0);
      var curr = snaps[snaps.length - 1];

      var rowYtd = (kode, nama, fn, bold, col) => {
        var vCurr = fn(curr);
        var vYtd = sumF(fn);
        excelExport.push({ 'Kode': kode, 'Akun': nama, 'Bulan Ini': vCurr, 'Year to Date (YTD)': vYtd });
        return `
          <tr style="${bold ? `font-weight:800;color:${col};border-top:1px solid #94a3b8;` : ''}">
            <td style="padding:3px 4px;font-size:10.5px;">${kode ? kode + ' ' : ''}${nama}</td>
            <td style="padding:3px 6px;text-align:right;font-size:10.5px;">${fmtZahirNum(vCurr)}</td>
            <td style="padding:3px 6px;text-align:right;font-size:10.5px;">${fmtZahirNum(vYtd)}</td>
          </tr>
        `;
      };

      bodyHtml = `
        ${headerHtml('Laba Rugi - Years to Date (YTD)', `Januari ${yr} s/d ${formatNamaBulanInggris(st.bulan1)}`)}
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:1.5px solid #0d5c8a;font-size:10.5px;">
              <th style="text-align:left;padding:4px;">Keterangan Akun</th>
              <th style="text-align:right;padding:4px 6px;width:140px;">${formatNamaBulanInggris(st.bulan1)}<br><span style="font-weight:400;font-size:9px;">IDR</span></th>
              <th style="text-align:right;padding:4px 6px;width:150px;">Year To Date (${yr})<br><span style="font-weight:400;font-size:9px;">IDR</span></th>
            </tr>
          </thead>
          <tbody>
            ${rowYtd('4100-00', 'Total Pendapatan Usaha', x => x.totalPendapatanUsaha, true, '#0d5c8a')}
            ${rowYtd('5100-00', 'Total Harga Pokok Penjualan (HPP)', x => x.totalBiayaProduksiHpp, false, '#1e293b')}
            ${rowYtd('5200-00', 'Biaya Lain & Penyesuaian Persediaan', x => x.totalBiayaLainHpp, false, '#1e293b')}
            ${rowYtd('', 'Laba/Rugi Kotor', x => x.labaKotor, true, '#0d5c8a')}
            ${rowYtd('6100-01', 'Beban Gaji Karyawan', x => x.gajiKaryawan, false, '#1e293b')}
            ${rowYtd('6100-02', 'Beban Operasional Toko', x => x.totalBiayaOperasional - x.gajiKaryawan, false, '#1e293b')}
            ${rowYtd('6600-01', 'Penyusutan Aset Tetap', x => x.penyusutanAsetBulanan, false, '#1e293b')}
            ${rowYtd('', 'Laba/Rugi Operasi Bersih', x => x.labaOperasi, true, '#b91c1c')}
          </tbody>
        </table>
      `;
    }

    // ---------------------------------------------------------------------
    // D. NERACA STANDAR & NERACA PERBANDINGAN 2 KOLOM
    // ---------------------------------------------------------------------
    else if (st.reportId === 'neraca_standar' || st.reportId === 'neraca_2kolom') {
      var is2N = st.reportId === 'neraca_2kolom';
      var n1 = await hitungSnapshotBulanZahir(st.bulan1, st.unit, masterCache);
      var n2 = is2N ? await hitungSnapshotBulanZahir(st.bulan2 || getBulanSebelumnya(st.bulan1), st.unit, masterCache) : null;

      var rowN = (kode, nama, v1, v2, bold, col) => {
        excelExport.push({ 'Kode': kode, 'Akun': nama, [formatNamaBulanInggris(n1.bulan)]: v1, ...(is2N ? { [formatNamaBulanInggris(n2.bulan)]: v2 } : {}) });
        return `
          <tr style="${bold ? `font-weight:800;color:${col};border-top:1px solid #94a3b8;border-bottom:1px solid #94a3b8;` : ''}">
            <td style="padding:2.5px 4px 2.5px ${kode ? '20px' : '6px'};font-size:10.5px;">${kode ? kode + ' ' : ''}${nama}</td>
            <td style="padding:2.5px 6px;text-align:right;font-size:10.5px;">${fmtZahirNum(v1)}</td>
            ${is2N ? `<td style="padding:2.5px 6px;text-align:right;font-size:10.5px;">${fmtZahirNum(v2)}</td>` : ''}
          </tr>
        `;
      };

      bodyHtml = `
        ${headerHtml(is2N ? 'Neraca - Perbandingan 2 Kolom' : 'Neraca Standar', is2N ? `${formatNamaBulanInggris(n1.bulan)} vs ${formatNamaBulanInggris(n2.bulan)}` : `Per Akhir ${formatNamaBulanInggris(n1.bulan)}`)}
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:1.5px solid #0d5c8a;font-size:10.5px;">
              <th style="text-align:left;padding:4px;">Kode & Nama Akun</th>
              <th style="text-align:right;padding:4px 6px;width:135px;">${formatNamaBulanInggris(n1.bulan)}<br><span style="font-weight:400;font-size:9px;">IDR</span></th>
              ${is2N ? `<th style="text-align:right;padding:4px 6px;width:135px;">${formatNamaBulanInggris(n2.bulan)}<br><span style="font-weight:400;font-size:9px;">IDR</span></th>` : ''}
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="3" style="padding:6px 4px 2px;font-weight:800;font-size:11px;">ASET (HARTA)</td></tr>
            ${rowN('1100-00-010', 'Kas Tunai & Laci Kasir', n1.kasTunaiAkhir, is2N ? n2.kasTunaiAkhir : 0, false)}
            ${rowN('1100-00-020', 'Rekening Bank (BRI / BSI)', n1.saldoBankAkhir, is2N ? n2.saldoBankAkhir : 0, false)}
            ${rowN('1200-00-010', 'Piutang Karyawan (Kasbon Aktif)', n1.piutangKaryawanAktif, is2N ? n2.piutangKaryawanAktif : 0, false)}
            ${rowN('1300-00-010', 'Persediaan Barang Dagang', n1.persediaanAkhir, is2N ? n2.persediaanAkhir : 0, false)}
            ${rowN('1500-00-010', 'Aset Tetap & Inventaris (Nilai Buku)', n1.nilaiBukuAset, is2N ? n2.nilaiBukuAset : 0, false)}
            ${rowN('', 'TOTAL ASET', n1.totalAset, is2N ? n2.totalAset : 0, true, '#0d5c8a')}

            <tr><td colspan="3" style="padding:10px 4px 2px;font-weight:800;font-size:11px;">KEWAJIBAN & MODAL (PASIVA)</td></tr>
            ${rowN('2100-00-010', 'Hutang Usaha Supplier (Faktur Tempo)', n1.hutangSupplierAktif, is2N ? n2.hutangSupplierAktif : 0, false)}
            ${rowN('3100-00-010', 'Modal Disetor Yayasan', n1.modalYayasan, is2N ? n2.modalYayasan : 0, false)}
            ${rowN('3200-00-010', 'Laba Ditahan & Penyeimbang Awal', n1.labaDitahan + n1.penyeimbangEkuitas, is2N ? (n2.labaDitahan + n2.penyeimbangEkuitas) : 0, false)}
            ${rowN('3300-00-010', 'Laba/Rugi Tahun Berjalan', n1.labaOperasi, is2N ? n2.labaOperasi : 0, false)}
            ${rowN('', 'TOTAL KEWAJIBAN & MODAL', n1.hutangSupplierAktif + n1.totalEkuitas, is2N ? (n2.hutangSupplierAktif + n2.totalEkuitas) : 0, true, '#0d5c8a')}
          </tbody>
        </table>
      `;
    }

    // ---------------------------------------------------------------------
    // E. NERACA SALDO (TRIAL BALANCE)
    // ---------------------------------------------------------------------
    else if (st.reportId === 'neraca_saldo') {
      var tbData = await hitungSnapshotBulanZahir(st.bulan1, st.unit, masterCache);
      var akunList = [
        { kode: '1100-00-010', nama: 'Kas Tunai & Laci Kasir', val: tbData.kasTunaiAkhir, normal: 'D' },
        { kode: '1100-00-020', nama: 'Rekening Bank (BRI / BSI)', val: tbData.saldoBankAkhir, normal: 'D' },
        { kode: '1200-00-010', nama: 'Piutang Karyawan', val: tbData.piutangKaryawanAktif, normal: 'D' },
        { kode: '1300-00-010', nama: 'Persediaan Barang Dagang', val: tbData.persediaanAkhir, normal: 'D' },
        { kode: '1500-00-010', nama: 'Aset Tetap & Inventaris', val: tbData.nilaiBukuAset, normal: 'D' },
        { kode: '2100-00-010', nama: 'Hutang Usaha Supplier', val: tbData.hutangSupplierAktif, normal: 'K' },
        { kode: '3100-00-010', nama: 'Modal Yayasan & Ekuitas Awal', val: tbData.modalYayasan + tbData.labaDitahan + tbData.penyeimbangEkuitas, normal: 'K' },
        { kode: '4100-00-010', nama: 'Pendapatan Penjualan Bersih', val: tbData.totalPendapatanUsaha, normal: 'K' },
        { kode: '5100-00-010', nama: 'Harga Pokok Penjualan (HPP)', val: tbData.totalBiayaProduksiHpp, normal: 'D' },
        { kode: '5200-00-010', nama: 'Penyesuaian Persediaan & Kas', val: tbData.totalBiayaLainHpp, normal: 'D' },
        { kode: '6100-00-010', nama: 'Beban Gaji Karyawan', val: tbData.gajiKaryawan, normal: 'D' },
        { kode: '6100-00-030', nama: 'Beban Operasional Toko', val: tbData.totalBiayaOperasional - tbData.gajiKaryawan, normal: 'D' },
        { kode: '6600-00-010', nama: 'Beban Penyusutan Aset', val: tbData.penyusutanAsetBulanan, normal: 'D' }
      ];

      var totD = 0;
      var totK = 0;
      var rowsTb = akunList.map(a => {
        var dVal = 0;
        var kVal = 0;
        if (a.normal === 'D') {
          if (a.val >= 0) dVal = a.val;
          else kVal = Math.abs(a.val);
        } else {
          if (a.val >= 0) kVal = a.val;
          else dVal = Math.abs(a.val);
        }
        totD += dVal;
        totK += kVal;
        excelExport.push({ 'Kode Akun': a.kode, 'Nama Akun': a.nama, 'Debit': dVal, 'Kredit': kVal });
        return `
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:3px 4px;font-family:monospace;font-size:10px;">${a.kode}</td>
            <td style="padding:3px 4px;font-size:10.5px;">${a.nama}</td>
            <td style="padding:3px 6px;text-align:right;font-size:10.5px;">${dVal ? fmtZahirNum(dVal) : '0.00'}</td>
            <td style="padding:3px 6px;text-align:right;font-size:10.5px;">${kVal ? fmtZahirNum(kVal) : '0.00'}</td>
          </tr>
        `;
      }).join('');

      bodyHtml = `
        ${headerHtml('Neraca Saldo (Trial Balance)', `Periode: ${formatNamaBulanInggris(st.bulan1)}`)}
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:1.5px solid #0d5c8a;font-size:10.5px;">
              <th style="text-align:left;padding:4px;width:110px;">Kode Akun</th>
              <th style="text-align:left;padding:4px;">Nama Akun</th>
              <th style="text-align:right;padding:4px 6px;width:130px;">Debit (IDR)</th>
              <th style="text-align:right;padding:4px 6px;width:130px;">Kredit (IDR)</th>
            </tr>
          </thead>
          <tbody>${rowsTb}</tbody>
          <tfoot>
            <tr style="font-weight:800;color:#0d5c8a;border-top:1.5px solid #0d5c8a;border-bottom:2px double #0d5c8a;font-size:10.5px;">
              <td colspan="2" style="padding:5px 4px;text-align:right;">TOTAL NERACA SALDO :</td>
              <td style="padding:5px 6px;text-align:right;">${fmtZahirNum(totD)}</td>
              <td style="padding:5px 6px;text-align:right;">${fmtZahirNum(totK)}</td>
            </tr>
          </tfoot>
        </table>
      `;
    }

    // ---------------------------------------------------------------------
    // F. BUKU BESAR & JURNAL UMUM OTOMATIS
    // ---------------------------------------------------------------------
    else if (st.reportId === 'bb_akun' || st.reportId === 'jurnal_umum') {
      var bbData = await hitungSnapshotBulanZahir(st.bulan1, st.unit, masterCache);
      var jurnalEntries = [];

      bbData.posRows.forEach(t => {
        var nom = Number(t.total_belanja || t.total_nominal || t.total || 0);
        var isCash = String(t.metode_bayar || 'Tunai').toLowerCase().includes('tunai');
        jurnalEntries.push({
          tanggal: t.tanggal || st.bulan1 + '-01',
          ref: t.no_struk || 'POS',
          ket: `Penjualan POS (${t.unit_toko || t.im || '-'})`,
          akunDebit: isCash ? '1100-00-010' : '1100-00-020',
          akunKredit: '4100-00-010',
          nominal: nom
        });
      });

      bbData.fakturRows.forEach(f => {
        var nom = Number(f.total_nominal) || 0;
        var isTempo = String(f.status_bayar) === 'Tempo';
        jurnalEntries.push({
          tanggal: f.tanggal || st.bulan1 + '-01',
          ref: f.no_faktur || 'BELI',
          ket: `Pembelian dari ${f.supplier} (${f.status_bayar})`,
          akunDebit: '1300-00-010',
          akunKredit: isTempo ? '2100-00-010' : '1100-00-010',
          nominal: nom
        });
      });

      bbData.biayaRows.forEach(b => {
        jurnalEntries.push({
          tanggal: b.tanggal || st.bulan1 + '-01',
          ref: 'BY-' + String(b.id || '').slice(0, 4),
          ket: `${b.kategori}: ${b.keterangan || '-'}`,
          akunDebit: '6100-00-010',
          akunKredit: '1100-00-010',
          nominal: Number(b.nominal) || 0
        });
      });

      bbData.mutasiKbList.forEach(m => {
        var nom = Number(m.nominal) || 0;
        var deb = '1100-00-020', kre = '1100-00-010';
        if (m.jenis_mutasi === 'TARIK_BANK') { deb = '1100-00-010'; kre = '1100-00-020'; }
        else if (m.jenis_mutasi === 'BAYAR_TEMPO_BANK') { deb = '2100-00-010'; kre = '1100-00-020'; }
        else if (m.jenis_mutasi === 'BAYAR_TEMPO_KAS') { deb = '2100-00-010'; kre = '1100-00-010'; }
        jurnalEntries.push({
          tanggal: m.tanggal,
          ref: m.no_faktur_ref || 'KB',
          ket: m.keterangan || m.jenis_mutasi,
          akunDebit: deb,
          akunKredit: kre,
          nominal: nom
        });
      });

      jurnalEntries.sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));

      if (st.reportId === 'jurnal_umum') {
        var rowsJ = jurnalEntries.slice(0, 120).map(j => {
          excelExport.push({ 'Tanggal': j.tanggal, 'No Ref': j.ref, 'Keterangan': j.ket, 'Akun Debit': j.akunDebit, 'Akun Kredit': j.akunKredit, 'Nominal': j.nominal });
          return `
            <tr style="border-bottom:1px solid #e2e8f0;font-size:10px;">
              <td style="padding:3px 4px;">${j.tanggal}</td>
              <td style="padding:3px 4px;font-family:monospace;">${j.ref}</td>
              <td style="padding:3px 4px;">${j.ket}</td>
              <td style="padding:3px 4px;font-family:monospace;">${j.akunDebit} / ${j.akunKredit}</td>
              <td style="padding:3px 6px;text-align:right;">${fmtZahirNum(j.nominal)}</td>
            </tr>
          `;
        }).join('');
        bodyHtml = `
          ${headerHtml('Jurnal Umum Otomatis (General Journal)', `Periode: ${formatNamaBulanInggris(st.bulan1)}`)}
          <table style="width:100%;border-collapse:collapse;">
            <thead><tr style="border-bottom:1.5px solid #0d5c8a;font-size:10px;"><th style="text-align:left;padding:4px;">Tanggal</th><th style="text-align:left;padding:4px;">Ref</th><th style="text-align:left;padding:4px;">Keterangan Transaksi</th><th style="text-align:left;padding:4px;">Debit / Kredit</th><th style="text-align:right;padding:4px 6px;">Nominal (IDR)</th></tr></thead>
            <tbody>${rowsJ || '<tr><td colspan="5" style="padding:12px;text-align:center;color:#94a3b8;">Belum ada jurnal pada periode ini.</td></tr>'}</tbody>
          </table>
        `;
      } else {
        var targetAkun = st.akunBukuBesar;
        var saldoAwalAkun = targetAkun === '1100-00-010' ? bbData.kasAwal : (targetAkun === '1100-00-020' ? bbData.bankAwal : 0);
        var running = saldoAwalAkun;
        var filteredJ = jurnalEntries.filter(j => j.akunDebit === targetAkun || j.akunKredit === targetAkun);

        var rowsBB = filteredJ.slice(0, 120).map(j => {
          var deb = j.akunDebit === targetAkun ? j.nominal : 0;
          var kre = j.akunKredit === targetAkun ? j.nominal : 0;
          var isAssetOrExpense = targetAkun.startsWith('1') || targetAkun.startsWith('5') || targetAkun.startsWith('6');
          running += isAssetOrExpense ? (deb - kre) : (kre - deb);
          excelExport.push({ 'Tanggal': j.tanggal, 'Ref': j.ref, 'Keterangan': j.ket, 'Debit': deb, 'Kredit': kre, 'Saldo': running });
          return `
            <tr style="border-bottom:1px solid #e2e8f0;font-size:10px;">
              <td style="padding:3px 4px;">${j.tanggal}</td>
              <td style="padding:3px 4px;font-family:monospace;">${j.ref}</td>
              <td style="padding:3px 4px;">${j.ket}</td>
              <td style="padding:3px 6px;text-align:right;">${deb ? fmtZahirNum(deb) : '0.00'}</td>
              <td style="padding:3px 6px;text-align:right;">${kre ? fmtZahirNum(kre) : '0.00'}</td>
              <td style="padding:3px 6px;text-align:right;font-weight:700;">${fmtZahirNum(running)}</td>
            </tr>
          `;
        }).join('');

        bodyHtml = `
          ${headerHtml(`Buku Besar Akun: ${targetAkun}`, `Periode: ${formatNamaBulanInggris(st.bulan1)}`)}
          <table style="width:100%;border-collapse:collapse;">
            <thead><tr style="border-bottom:1.5px solid #0d5c8a;font-size:10px;"><th style="text-align:left;padding:4px;">Tanggal</th><th style="text-align:left;padding:4px;">Ref</th><th style="text-align:left;padding:4px;">Keterangan</th><th style="text-align:right;padding:4px 6px;">Debit</th><th style="text-align:right;padding:4px 6px;">Kredit</th><th style="text-align:right;padding:4px 6px;">Saldo</th></tr></thead>
            <tbody>
              <tr style="background:#f8fafc;font-weight:700;font-size:10px;"><td colspan="5" style="padding:4px;">Saldo Awal Periode</td><td style="padding:4px 6px;text-align:right;">${fmtZahirNum(saldoAwalAkun)}</td></tr>
              ${rowsBB || '<tr><td colspan="6" style="padding:12px;text-align:center;color:#94a3b8;">Tidak ada mutasi pada akun ini.</td></tr>'}
            </tbody>
          </table>
        `;
      }
    }

    // ---------------------------------------------------------------------
    // G. LAPORAN PENUNJANG LAINNYA (ARUS KAS, PENJUALAN, PEMBELIAN, BARANG)
    // ---------------------------------------------------------------------
    else {
      var genData = await hitungSnapshotBulanZahir(st.bulan1, st.unit, masterCache);
      var rowsGen = [];

      if (st.reportId === 'aruskas_rangkuman' || st.reportId === 'aruskas_rincian') {
        rowsGen = [
          ['Saldo Awal Kas & Bank', genData.kasAwal + genData.bankAwal],
          ['(+) Penerimaan Penjualan POS Tunai', genData.jualPosTunai],
          ['(+) Penerimaan Penjualan POS Non-Tunai (QRIS/EDC)', genData.jualPosNonTunai],
          ['(+) Penerimaan Bazar & Portal Wali Santri', genData.jualBazar + genData.jualSantri],
          ['(-) Pembayaran Kulakan Tunai Supplier', -genData.belanjaTunai],
          ['(-) Pembayaran Gaji & Operasional Toko', -genData.totalBiayaOperasional],
          ['Saldo Akhir Kas Tunai (1100-00-010)', genData.kasTunaiAkhir],
          ['Saldo Akhir Rekening Bank (1100-00-020)', genData.saldoBankAkhir]
        ];
      } else if (st.reportId === 'jual_kategori' || st.reportId === 'persediaan_kategori') {
        rowsGen = Object.values(genData.katMap).map(k => [
          `${k.kategori} (Stok: ${k.stokPcs} Pcs | Modal: Rp ${Math.round(k.stokModal).toLocaleString('id-ID')})`,
          st.reportId === 'jual_kategori' ? k.omzet : k.stokModal
        ]);
      } else if (st.reportId === 'jual_kanal') {
        rowsGen = [
          ['1. Kasir POS Toko (Tunai)', genData.jualPosTunai],
          ['2. Kasir POS Toko (QRIS & EDC)', genData.jualPosNonTunai],
          ['3. Bazar & Kantin Daycare', genData.jualBazar],
          ['4. Portal Online Wali Santri (Selesai)', genData.jualSantri],
          ['(-) Retur Penjualan POS', -genData.totalReturPos],
          ['TOTAL PENDAPATAN USAHA BERSIH', genData.totalPendapatanUsaha]
        ];
      } else if (st.reportId === 'piutang_karyawan') {
        rowsGen = masterCache.allPiutang.map(p => [`${p.tanggal} • ${p.nama_karyawan} (${p.unit_toko}) [${p.status}]`, Number(p.nominal) || 0]);
      } else if (st.reportId === 'beli_supplier' || st.reportId === 'umur_hutang') {
        var listF = st.reportId === 'umur_hutang' ? masterCache.allTempo : genData.fakturRows;
        rowsGen = listF.map(f => [`${f.no_faktur} • ${f.supplier} (${f.status_bayar} | JT: ${f.jatuh_tempo || '-'})`, Number(f.total_nominal) || 0]);
      } else if (st.reportId === 'penyesuaian_stok') {
        rowsGen = [
          ['Selisih Kurang Stock Opname', -genData.rugiSO],
          ['Selisih Lebih Stock Opname', genData.lebihSO],
          ['Kerusakan & Barang Expired (Bad Stock)', -genData.rugiBadStock],
          ['Selisih Kas Shift Kasir', genData.selisihKas]
        ];
      } else if (st.reportId === 'aset_penyusutan') {
        rowsGen = masterCache.allAset.map(a => {
          var tot = Number(a.jumlah) || ((Number(a.stock || a.qty || 1)) * (Number(a.harga_satuan || a.harga || 0)));
          return [`${a.nama_barang || a.nama || 'Aset'} (Susut/bln: Rp ${Math.round(tot / 48).toLocaleString('id-ID')})`, tot];
        });
      }

      excelExport = rowsGen.map(r => ({ 'Keterangan': r[0], 'Nilai (IDR)': r[1] }));
      bodyHtml = `
        ${headerHtml(repObj.title, `Periode: ${formatNamaBulanInggris(st.bulan1)}`)}
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:1.5px solid #0d5c8a;font-size:10.5px;">
              <th style="text-align:left;padding:4px;">Keterangan</th>
              <th style="text-align:right;padding:4px 6px;width:160px;">Nominal (IDR)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsGen.length === 0
              ? '<tr><td colspan="2" style="padding:14px;text-align:center;color:#94a3b8;">Tidak ada data pada periode ini.</td></tr>'
              : rowsGen.map(r => `
                <tr style="border-bottom:1px solid #e2e8f0;font-size:10.5px;">
                  <td style="padding:4px;">${r[0]}</td>
                  <td style="padding:4px 6px;text-align:right;font-variant-numeric:tabular-nums;">${fmtZahirNum(r[1])}</td>
                </tr>
              `).join('')}
          </tbody>
        </table>
      `;
    }

    var fullHtml = bodyHtml + footerHtml;
    paper.innerHTML = fullHtml;
    window.zahirState.lastRenderedHtml = fullHtml;
    window.zahirState.lastRenderedTitle = repObj.title;
    window.zahirState.lastExcelRows = excelExport;
  } catch (err) {
    paper.innerHTML = `<div class="py-12 text-center text-rose-600 text-xs font-bold">Gagal menyusun laporan: ${err.message}</div>`;
  }
}

function printZahirPreviewA4() {
  if (!window.zahirState.lastRenderedHtml) return showToast('Laporan belum dimuat.', 'error');
  var win = window.open('', '_blank', 'width=900,height=740');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>${window.zahirState.lastRenderedTitle} - Islam Mart</title>
      <style>
        @page { size: A4 portrait; margin: 14mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; }
      </style>
    </head>
    <body>
      ${window.zahirState.lastRenderedHtml}
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}

function exportExcelZahirActive() {
  var rows = window.zahirState.lastExcelRows || [];
  if (rows.length === 0) return showToast('Tidak ada baris data untuk di-export.', 'error');
  if (typeof XLSX === 'undefined') return showToast('Library Excel belum siap.', 'error');

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Laporan');
  var safeTitle = window.zahirState.lastRenderedTitle.replace(/[^a-zA-Z0-9]/g, '_');
  XLSX.writeFile(wb, `${safeTitle}_${window.zahirState.bulan1}.xlsx`);
  showToast('File Excel berhasil diunduh!', 'success');
}

window.addEventListener('DOMContentLoaded', initZahirReportCenterUI);
window.addEventListener('load', initZahirReportCenterUI);