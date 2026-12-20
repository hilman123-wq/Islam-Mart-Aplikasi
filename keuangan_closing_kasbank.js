// =========================================================================
// DASHBOARD KEUANGAN SIMPEL ALA ZAHIR ACCOUNTING (3 GRAFIK + 5 TOMBOL UTAMA)
// =========================================================================

window.zahirSimpleCharts = { lr: null, kat: null, trend12: null };
window.zahirSimpleData = null;

function initSimpleZahirDashboard() {
  var section = document.getElementById('tab-keuangan-retail');
  if (!section || document.getElementById('keuSubTabZahirDash')) return;

  // 1. Rapikan bar navigasi atas Keuangan menjadi 3 tab simpel saja
  var btnSetoran = document.getElementById('btnKeuSubSetoran');
  var btnBiaya = document.getElementById('btnKeuSubBiaya');
  var btnLaba = document.getElementById('btnKeuSubLaba');
  var btnStd = document.getElementById('btnKeuSubStandar');
  var btnZahirOld = document.getElementById('btnKeuSubZahir');

  if (btnSetoran && btnSetoran.parentElement) {
    var navBar = btnSetoran.parentElement;
    navBar.className = 'max-w-2xl mx-auto grid grid-cols-3 gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-sm';

    // Sembunyikan tab lama yang terlalu banyak pilihan
    if (btnLaba) btnLaba.style.display = 'none';
    if (btnStd) btnStd.style.display = 'none';
    if (btnZahirOld) btnZahirOld.style.display = 'none';

    // Buat Tab 1: Dashboard Keuangan (Ala Zahir)
    var btnDash = document.createElement('button');
    btnDash.type = 'button';
    btnDash.id = 'btnKeuSubZahirDash';
    btnDash.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 bg-[#0d5c8a] text-white shadow-sm';
    btnDash.innerHTML = '<i class="fa-solid fa-chart-simple"></i> <span>1. Dashboard</span>';
    btnDash.onclick = function () { switchKeuSubTab('zahirdash'); };

    navBar.insertBefore(btnDash, btnSetoran);
    if (btnSetoran) btnSetoran.innerHTML = '<i class="fa-solid fa-money-bill-transfer"></i> <span>2. Setoran Kasir</span>';
    if (btnBiaya) btnBiaya.innerHTML = '<i class="fa-solid fa-receipt"></i> <span>3. Biaya & Kas</span>';
  }

  // 2. Buat Kontainer Utama Dashboard Zahir (3 Grafik + 5 Kotak Menu Kanan)
  var dashPane = document.createElement('div');
  dashPane.id = 'keuSubTabZahirDash';
  dashPane.className = 'bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden';
  dashPane.innerHTML = `
    <!-- TOP BAR BIRU ALA ZAHIR -->
    <div class="bg-[#0d5c8a] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2.5">
        <i class="fa-solid fa-chart-column text-sky-200 text-lg"></i>
        <div>
          <h2 id="zDashHeaderTitle" class="font-black text-sm sm:text-base tracking-wide">Laba Rugi - Islam Mart</h2>
          <p class="text-[10px] text-sky-100">Ringkasan Grafik Keuangan & Akses Cepat 5 Laporan Utama</p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" onclick="bukaTutupBukuDariDashboard()" id="btnZDashTutupBuku"
          class="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg font-black flex items-center gap-1.5 shadow-xs">
          <i class="fa-solid fa-lock"></i> <span>Tutup Buku</span>
        </button>
        <button type="button" onclick="if(typeof exportExcelStandarRitel==='function') exportExcelStandarRitel();"
          class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-black flex items-center gap-1.5 shadow-xs">
          <i class="fa-solid fa-file-excel"></i> <span>Excel</span>
        </button>
      </div>
    </div>

    <!-- TOOLBAR FILTER SIMPEL -->
    <div class="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex flex-wrap items-center gap-2">
        <input type="month" id="zDashBulan" onchange="loadSimpleZahirDashboard()"
          class="px-3 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-800">
        <select id="zDashUnit" onchange="loadSimpleZahirDashboard()"
          class="px-3 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-800">
          <option value="ALL">Semua Unit (Konsolidasi)</option>
          <option value="Banin">Toko IM Banin</option>
          <option value="Banat">Toko IM Banat</option>
          <option value="Kantin Daycare">Kantin Daycare</option>
          <option value="Gudang Pusat">Gudang Pusat (DC)</option>
        </select>
        <button type="button" onclick="loadSimpleZahirDashboard()"
          class="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl font-bold text-slate-700 flex items-center gap-1">
          <i class="fa-solid fa-rotate text-[#0d5c8a]"></i> <span>Update</span>
        </button>
      </div>
      <div id="zDashStatusBadge" class="text-[11px] font-bold text-slate-500"></div>
    </div>

    <!-- GRID UTAMA ALA ZAHIR: GRAFIK KIRI (4) + GRAFIK TENGAH (6) + 5 TOMBOL KOTAK KANAN (2) -->
    <div class="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 bg-slate-50/40">
      
      <!-- KOLOM KIRI: GRAFIK LABA RUGI (PENDAPATAN vs PENGELUARAN vs KEUNTUNGAN) -->
      <div class="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between shadow-2xs">
        <div>
          <div class="flex items-center justify-between mb-1">
            <span id="zChart1Title" class="text-xs font-bold text-amber-700">Laba Rugi (Grafik)</span>
            <span class="text-[10px] text-slate-400">Dalam Rupiah</span>
          </div>
          <div class="h-72 sm:h-80 w-full relative">
            <canvas id="zSimpleChartLR"></canvas>
          </div>
        </div>
        <div class="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-3 gap-1 text-center text-[10px]">
          <div class="bg-blue-50 p-1.5 rounded-lg">
            <span class="text-slate-500 block">Pendapatan</span>
            <b id="zSumPendapatan" class="text-blue-800 font-mono">Rp 0</b>
          </div>
          <div class="bg-amber-50 p-1.5 rounded-lg">
            <span class="text-slate-500 block">Pengeluaran</span>
            <b id="zSumPengeluaran" class="text-amber-800 font-mono">Rp 0</b>
          </div>
          <div class="bg-rose-50 p-1.5 rounded-lg">
            <span class="text-slate-500 block">Keuntungan</span>
            <b id="zSumKeuntungan" class="text-rose-800 font-mono">Rp 0</b>
          </div>
        </div>
      </div>

      <!-- KOLOM TENGAH: 2 GRAFIK BERTUMPUK (KATEGORI & TREN 12 BULAN) -->
      <div class="lg:col-span-6 flex flex-col gap-4">
        <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div class="flex items-center justify-between mb-1">
            <span id="zChart2Title" class="text-xs font-bold text-amber-700">Pendapatan Usaha per Kategori</span>
            <button type="button" onclick="openZahirTileModal('kategori')" class="text-[10px] font-bold text-[#0d5c8a] hover:underline">Lihat Rincian →</button>
          </div>
          <div class="h-44 w-full relative">
            <canvas id="zSimpleChartKategori"></canvas>
          </div>
        </div>

        <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div class="flex items-center justify-between mb-1">
            <span id="zChart3Title" class="text-xs font-bold text-amber-700">Pendapatan 12 Bulan (Jan - Des)</span>
            <span class="text-[10px] text-slate-400">Realisasi Bulanan</span>
          </div>
          <div class="h-44 w-full relative">
            <canvas id="zSimpleChart12Bulan"></canvas>
          </div>
        </div>
      </div>

      <!-- KOLOM KANAN: 5 KOTAK IKON BESAR ALA ZAHIR -->
      <div class="lg:col-span-2 grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-1 gap-2.5">
        <button type="button" onclick="openZahirTileModal('pnl')"
          class="bg-[#0277bd] hover:bg-[#01579b] text-white rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 shadow-sm transition active:scale-95 min-h-[82px]">
          <i class="fa-solid fa-file-invoice-dollar text-2xl"></i>
          <span class="text-xs font-black tracking-wide">Laba Rugi</span>
        </button>

        <button type="button" onclick="openZahirTileModal('neraca')"
          class="bg-[#d97706] hover:bg-[#b45309] text-white rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 shadow-sm transition active:scale-95 min-h-[82px]">
          <i class="fa-solid fa-landmark text-2xl"></i>
          <span class="text-xs font-black tracking-wide">Neraca</span>
        </button>

        <button type="button" onclick="openZahirTileModal('bank')"
          class="bg-[#15803d] hover:bg-[#166534] text-white rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 shadow-sm transition active:scale-95 min-h-[82px]">
          <i class="fa-solid fa-building-columns text-2xl"></i>
          <span class="text-xs font-black tracking-wide">Saldo Bank</span>
        </button>

        <button type="button" onclick="openZahirTileModal('rasio')"
          class="bg-[#0f766e] hover:bg-[#115e59] text-white rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 shadow-sm transition active:scale-95 min-h-[82px]">
          <i class="fa-solid fa-chart-line text-2xl"></i>
          <span class="text-xs font-black tracking-wide">Analisa Rasio</span>
        </button>

        <button type="button" onclick="openZahirTileModal('bep')"
          class="col-span-2 sm:col-span-1 bg-[#78350f] hover:bg-[#451a03] text-white rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 shadow-sm transition active:scale-95 min-h-[82px]">
          <i class="fa-solid fa-scale-balanced text-2xl"></i>
          <span class="text-xs font-black tracking-wide">Break Even</span>
        </button>
      </div>
    </div>
  `;

  // Sisipkan tepat sebelum #keuSubTabSetoran
  var setoranPane = document.getElementById('keuSubTabSetoran');
  if (setoranPane && setoranPane.parentElement) {
    setoranPane.parentElement.insertBefore(dashPane, setoranPane);
  } else {
    section.appendChild(dashPane);
  }

  // Tambahkan tombol cepat Piutang Karyawan & Mutasi Kas/Bank di Tab 3 (Biaya & Kas) agar mudah diakses
  var biayaPane = document.getElementById('keuSubTabBiaya');
  if (biayaPane && !document.getElementById('keuQuickKasToolbar')) {
    var qBar = document.createElement('div');
    qBar.id = 'keuQuickKasToolbar';
    qBar.className = 'bg-slate-900 text-white p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs';
    qBar.innerHTML = `
      <span class="font-bold text-slate-200"><i class="fa-solid fa-bolt text-amber-400 mr-1"></i> Pencatatan Kas & Karyawan:</span>
      <div class="flex flex-wrap gap-2">
        <button type="button" onclick="if(typeof bukaModalKasBank==='function') bukaModalKasBank();" class="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 rounded-xl font-black">+ Setor Bank / Bayar Hutang Tempo</button>
        <button type="button" onclick="if(typeof bukaModalPiutangKaryawan==='function') bukaModalPiutangKaryawan();" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-black">+ Kasbon / Piutang Karyawan</button>
        <button type="button" onclick="if(typeof bukaModalSaldoAwalKeu==='function') bukaModalSaldoAwalKeu();" class="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black">Atur Saldo Awal</button>
      </div>
    `;
    biayaPane.prepend(qBar);
  }

  // Modal Popup Detail untuk 5 Kotak Menu Kanan
  if (!document.getElementById('zahirTileDetailModal')) {
    var modal = document.createElement('div');
    modal.id = 'zahirTileDetailModal';
    modal.style.display = 'none';
    modal.className = 'fixed inset-0 bg-slate-900/75 backdrop-blur-xs z-[90] items-center justify-center p-3 sm:p-5';
    modal.innerHTML = `
      <div class="bg-white w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col">
        <div id="zahirTileModalHeader" class="px-5 py-3.5 bg-[#0d5c8a] text-white flex items-center justify-between shrink-0">
          <div>
            <h3 id="zahirTileModalTitle" class="font-black text-sm sm:text-base">Detail Laporan</h3>
            <p id="zahirTileModalSub" class="text-[11px] text-sky-100">Islam Mart</p>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="if(typeof cetakPaketKeuanganRitelA4==='function') cetakPaketKeuanganRitelA4();"
              class="px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-black flex items-center gap-1">
              <i class="fa-solid fa-print"></i> Cetak A4
            </button>
            <button type="button" onclick="document.getElementById('zahirTileDetailModal').style.display='none'"
              class="w-8 h-8 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-black">✕</button>
          </div>
        </div>
        <div id="zahirTileModalBody" class="p-4 sm:p-6 overflow-y-auto flex-1 text-xs space-y-4"></div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  // Sambungkan switchKeuSubTab agar default membuka Dashboard Zahir
  var origSwitchKeu = window.switchKeuSubTab;
  if (typeof origSwitchKeu === 'function' && !origSwitchKeu._simpleZahirWrapped) {
    window.switchKeuSubTab = function (sub) {
      var pDash = document.getElementById('keuSubTabZahirDash');
      var bDash = document.getElementById('btnKeuSubZahirDash');
      var inactiveCls = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';

      if (pDash) pDash.style.display = 'none';
      if (bDash) bDash.className = inactiveCls;

      // Jika user membuka Keuangan pertama kali (default 'setoran' dari app.js) atau klik 'zahirdash'
      if (sub === 'zahirdash') {
        ['keuSubTabSetoran', 'keuSubTabBiaya', 'keuSubTabLaba', 'keuSubTabStandar', 'keuSubTabZahir'].forEach(id => {
          var el = document.getElementById(id);
          if (el) el.style.display = 'none';
        });
        ['btnKeuSubSetoran', 'btnKeuSubBiaya'].forEach(id => {
          var btn = document.getElementById(id);
          if (btn) btn.className = inactiveCls;
        });

        if (pDash) pDash.style.display = 'block';
        if (bDash) bDash.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 bg-[#0d5c8a] text-white shadow-sm';
        loadSimpleZahirDashboard();
        return;
      }

      origSwitchKeu.apply(this, arguments);
    };
    window.switchKeuSubTab._simpleZahirWrapped = true;
  }

  // Otomatis arahkan menu Keuangan ke Dashboard Zahir saat dibuka dari navigasi utama
  var origSwitchTab = window.switchTab;
  if (typeof origSwitchTab === 'function' && !origSwitchTab._zahirDefaultWrapped) {
    window.switchTab = function (tabName) {
      origSwitchTab.apply(this, arguments);
      if (tabName === 'keuangan-retail') {
        setTimeout(() => switchKeuSubTab('zahirdash'), 60);
      }
    };
    window.switchTab._zahirDefaultWrapped = true;
  }
}

// =========================================================================
// MUAT DATA & GAMBAR 3 GRAFIK ALA ZAHIR
// =========================================================================
async function loadSimpleZahirDashboard() {
  var inpBln = document.getElementById('zDashBulan');
  if (inpBln && !inpBln.value) inpBln.value = new Date().toISOString().slice(0, 7);
  var bulan = inpBln?.value || new Date().toISOString().slice(0, 7);
  var unit = document.getElementById('zDashUnit')?.value || 'ALL';

  // Sinkronkan filter ke modul standar di belakang layar agar datanya menyatu
  var stdBln = document.getElementById('stdKeuBulan');
  var stdUnit = document.getElementById('stdKeuUnit');
  if (stdBln) stdBln.value = bulan;
  if (stdUnit) stdUnit.value = unit;

  var [yr, mo] = bulan.split('-').map(Number);
  var monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var bulanLabel = `${monthNames[(mo - 1) % 12]} ${yr}`;

  var hdrTitle = document.getElementById('zDashHeaderTitle');
  if (hdrTitle) hdrTitle.innerText = `Laba Rugi - ${bulanLabel}`;
  var c1Title = document.getElementById('zChart1Title');
  if (c1Title) c1Title.innerText = `Laba Rugi (Grafik) - ${bulanLabel}`;
  var c2Title = document.getElementById('zChart2Title');
  if (c2Title) c2Title.innerText = `Pendapatan Usaha per Kategori - ${bulanLabel}`;
  var c3Title = document.getElementById('zChart3Title');
  if (c3Title) c3Title.innerText = `Pendapatan 12 Bulan - Tahun ${yr}`;

  // Jalankan mesin hitung keuangan standar yang sudah ada
  if (typeof loadStandarLaporanKeuangan === 'function') {
    await loadStandarLaporanKeuangan();
  }

  var d = window.lastStandarKeuReport;
  if (!d) return;
  window.zahirSimpleData = d;

  // Update badge tutup buku
  var badgeEl = document.getElementById('zDashStatusBadge');
  var btnClose = document.getElementById('btnZDashTutupBuku');
  if (d.isClosedSnapshot) {
    if (badgeEl) badgeEl.innerHTML = '<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-black">🔒 BUKU DITUTUP (SNAPSHOT)</span>';
    if (btnClose) btnClose.innerHTML = '<i class="fa-solid fa-lock-open"></i> <span>Buka Kunci</span>';
  } else {
    if (badgeEl) badgeEl.innerHTML = '<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-black">🔓 PERIODE AKTIF</span>';
    if (btnClose) btnClose.innerHTML = `<i class="fa-solid fa-lock"></i> <span>Tutup Buku ${bulan}</span>`;
  }

  // Hitung 3 batang utama (Pendapatan, Pengeluaran = HPP + Biaya + Susut, Keuntungan = Laba Bersih)
  var pendapatan = Math.max(0, Number(d.penjualanBersih) || 0);
  var pengeluaran = Math.max(0, (Number(d.totalHpp) || 0) + (Number(d.totalSeluruhBebanOps) || 0) + Math.max(0, -(Number(d.penyesuaianPersediaanNet) || 0)));
  var keuntungan = Number(d.labaBersih) || 0;

  document.getElementById('zSumPendapatan').innerText = 'Rp ' + Math.round(pendapatan).toLocaleString('id-ID');
  document.getElementById('zSumPengeluaran').innerText = 'Rp ' + Math.round(pengeluaran).toLocaleString('id-ID');
  document.getElementById('zSumKeuntungan').innerText = (keuntungan < 0 ? '-Rp ' : 'Rp ') + Math.abs(Math.round(keuntungan)).toLocaleString('id-ID');

  // Render Chart 1: Vertical Bar (Pendapatan, Pengeluaran, Keuntungan)
  if (typeof Chart !== 'undefined') {
    var ctx1 = document.getElementById('zSimpleChartLR')?.getContext('2d');
    if (ctx1) {
      if (window.zahirSimpleCharts.lr) window.zahirSimpleCharts.lr.destroy();
      window.zahirSimpleCharts.lr = new Chart(ctx1, {
        type: 'bar',
        data: {
          labels: ['Pendapatan', 'Pengeluaran', 'Keuntungan'],
          datasets: [{
            data: [pendapatan, pengeluaran, Math.max(0, keuntungan)],
            backgroundColor: ['#2563eb', '#d97706', '#be123c'],
            borderRadius: 4,
            barPercentage: 0.65
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { font: { size: 10 } } },
            x: { ticks: { font: { size: 11, weight: 'bold' } } }
          }
        }
      });
    }

    // Render Chart 2: Horizontal Bar (Pendapatan Usaha per Kategori)
    var ctx2 = document.getElementById('zSimpleChartKategori')?.getContext('2d');
    if (ctx2 && d.katStats) {
      if (window.zahirSimpleCharts.kat) window.zahirSimpleCharts.kat.destroy();
      var katEntries = Object.values(d.katStats)
        .filter(x => x.omzet > 0 || ['Makanan', 'Minuman', 'ATK', 'Pembersih', 'Seragam dan Pakaian'].includes(x.kategori))
        .sort((a, b) => a.omzet - b.omzet);

      window.zahirSimpleCharts.kat = new Chart(ctx2, {
        type: 'bar',
        data: {
          labels: katEntries.map(x => x.kategori),
          datasets: [{
            data: katEntries.map(x => x.omzet),
            backgroundColor: ['#0284c7', '#d97706', '#be123c', '#16a34a', '#0f766e', '#7c3aed', '#991b1b'],
            borderRadius: 3
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { beginAtZero: true, ticks: { font: { size: 9 } } },
            y: { ticks: { font: { size: 10, weight: 'bold' } } }
          }
        }
      });
    }

    // Render Chart 3: Tren 12 Bulan (Jan - Des Tahun Terpilih)
    await renderChart12BulanZahir(yr, unit);
  }
}

async function renderChart12BulanZahir(tahun, unitFilter) {
  var ctx3 = document.getElementById('zSimpleChart12Bulan')?.getContext('2d');
  if (!ctx3 || typeof Chart === 'undefined') return;

  var startYr = `${tahun}-01-01`;
  var endYr = `${tahun}-12-31`;
  var monthlyOmzet = new Array(12).fill(0);

  var matchU = (uVal) => unitFilter === 'ALL' || String(uVal || '').trim().toLowerCase() === unitFilter.toLowerCase();

  try {
    const [posRes, bazarRes] = await Promise.all([
      supaClient.from('pos_transaksi').select('tanggal, total_belanja, total_nominal, unit_toko, im').gte('tanggal', startYr).lte('tanggal', endYr).limit(5000),
      supaClient.from('bazar_transaksi').select('tanggal, total_nominal, jenis, im, unit_toko').gte('tanggal', startYr).lte('tanggal', endYr).limit(5000)
    ]);

    (posRes.data || []).filter(r => matchU(r.unit_toko || r.im)).forEach(r => {
      var mIdx = parseInt(String(r.tanggal || '').slice(5, 7), 10) - 1;
      if (mIdx >= 0 && mIdx < 12) monthlyOmzet[mIdx] += Number(r.total_belanja || r.total_nominal || 0);
    });

    (bazarRes.data || []).filter(r => String(r.jenis || '').toUpperCase() === 'PENJUALAN' && matchU(r.im || r.unit_toko)).forEach(r => {
      var mIdx = parseInt(String(r.tanggal || '').slice(5, 7), 10) - 1;
      if (mIdx >= 0 && mIdx < 12) monthlyOmzet[mIdx] += Number(r.total_nominal || 0);
    });
  } catch (e) { /* abaikan jika tabel kosong */ }

  if (window.zahirSimpleCharts.trend12) window.zahirSimpleCharts.trend12.destroy();
  window.zahirSimpleCharts.trend12 = new Chart(ctx3, {
    type: 'bar',
    data: {
      labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
      datasets: [{
        label: 'Realisasi Omzet',
        data: monthlyOmzet,
        backgroundColor: '#2a9d8f',
        borderRadius: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { font: { size: 9 } } },
        x: { ticks: { font: { size: 10, weight: 'bold' } } }
      }
    }
  });
}

function bukaTutupBukuDariDashboard() {
  var d = window.zahirSimpleData;
  if (!d) return;
  if (d.isClosedSnapshot && typeof bukaKunciTutupBuku === 'function') {
    bukaKunciTutupBuku(d.bulan);
  } else if (typeof eksekusiTutupBukuBulanan === 'function') {
    eksekusiTutupBukuBulanan();
  }
}

// =========================================================================
// AKSI 5 TOMBOL KOTAK KANAN (LABA RUGI, NERACA, SALDO BANK, RASIO, BEP)
// =========================================================================
function openZahirTileModal(tileType) {
  var d = window.zahirSimpleData || window.lastStandarKeuReport;
  if (!d) return showToast('Data keuangan sedang dimuat, silakan tunggu sebentar.', 'info');

  var modal = document.getElementById('zahirTileDetailModal');
  var titleEl = document.getElementById('zahirTileModalTitle');
  var subEl = document.getElementById('zahirTileModalSub');
  var bodyEl = document.getElementById('zahirTileModalBody');
  if (!modal || !bodyEl) return;

  var unitText = d.unitFilter === 'ALL' ? 'Konsolidasi Semua Unit' : d.unitFilter;
  subEl.innerText = `Periode: ${d.bulan} • Unit: ${unitText}`;

  // Gunakan renderer bawaan keuangan_standar.js untuk Laba Rugi, Neraca, Kategori & Kas/Bank
  if (tileType === 'pnl' || tileType === 'neraca' || tileType === 'kategori') {
    var titles = { pnl: 'Laporan Laba Rugi Standar', neraca: 'Laporan Posisi Keuangan (Neraca)', kategori: 'Penjualan & Stok per Kategori' };
    titleEl.innerText = titles[tileType];
    window.activeStandarKeuView = tileType;
    if (typeof renderStandarKeuView === 'function') renderStandarKeuView();
    var stdContent = document.getElementById('stdKeuContentArea');
    bodyEl.innerHTML = stdContent ? stdContent.innerHTML : '';
    modal.style.display = 'flex';
    return;
  }

  if (tileType === 'bank') {
    titleEl.innerText = 'Saldo Kas Tunai, Rekening Bank & Hutang Supplier';
    window.activeStandarKeuView = 'kasbank';
    if (typeof renderBukuKasBankView === 'function') renderBukuKasBankView();
    var kbContent = document.getElementById('stdKeuContentArea');
    bodyEl.innerHTML = `
      <div class="flex flex-wrap gap-2 mb-3">
        <button type="button" onclick="document.getElementById('zahirTileDetailModal').style.display='none'; if(typeof bukaModalKasBank==='function') bukaModalKasBank();"
          class="px-3.5 py-2 bg-teal-700 text-white rounded-xl font-black">+ Catat Setor Bank / Bayar Hutang</button>
        <button type="button" onclick="document.getElementById('zahirTileDetailModal').style.display='none'; if(typeof bukaModalSaldoAwalKeu==='function') bukaModalSaldoAwalKeu();"
          class="px-3.5 py-2 bg-amber-100 text-amber-900 border border-amber-300 rounded-xl font-black">Atur Saldo Awal</button>
      </div>
      ${kbContent ? kbContent.innerHTML : ''}
    `;
    modal.style.display = 'flex';
    return;
  }

  if (tileType === 'rasio') {
    titleEl.innerText = 'Analisa Rasio Kesehatan Ritel';
    var grossPct = d.penjualanBersih > 0 ? (d.labaKotor / d.penjualanBersih) * 100 : 0;
    var opexPct = d.penjualanBersih > 0 ? (d.totalSeluruhBebanOps / d.penjualanBersih) * 100 : 0;
    var netPct = d.penjualanBersih > 0 ? (d.labaBersih / d.penjualanBersih) * 100 : 0;
    var shrinkVal = -(Number(d.penyesuaianPersediaanNet) || 0);
    var shrinkPct = d.penjualanBersih > 0 ? (shrinkVal / d.penjualanBersih) * 100 : 0;

    bodyEl.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="p-4 rounded-2xl bg-blue-50 border border-blue-200">
          <div class="text-[10px] font-bold uppercase text-blue-700">1. Gross Profit Margin (Margin Kotor)</div>
          <div class="text-2xl font-black text-blue-950 mt-1">${grossPct.toFixed(2)}%</div>
          <p class="text-[11px] text-slate-600 mt-1">Standar minimarket: <b>14% – 22%</b>. Mengukur selisih harga jual terhadap harga modal.</p>
        </div>
        <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200">
          <div class="text-[10px] font-bold uppercase text-amber-700">2. Rasio Beban Operasional & Gaji</div>
          <div class="text-2xl font-black text-amber-950 mt-1">${opexPct.toFixed(2)}%</div>
          <p class="text-[11px] text-slate-600 mt-1">Persentase gaji & biaya operasional toko dibanding total omzet bulan ini.</p>
        </div>
        <div class="p-4 rounded-2xl bg-rose-50 border border-rose-200">
          <div class="text-[10px] font-bold uppercase text-rose-700">3. Shrinkage Ratio (Susut SO & Bad Stock)</div>
          <div class="text-2xl font-black text-rose-900 mt-1">${shrinkPct.toFixed(2)}%</div>
          <p class="text-[11px] text-slate-600 mt-1">Batas aman ritel modern: <b>maksimal 0,50%</b> dari omzet.</p>
        </div>
        <div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
          <div class="text-[10px] font-bold uppercase text-emerald-700">4. Net Profit Margin (Laba Bersih)</div>
          <div class="text-2xl font-black text-emerald-950 mt-1">${netPct.toFixed(2)}%</div>
          <p class="text-[11px] text-slate-600 mt-1">Keuntungan bersih akhir setelah dikurangi seluruh HPP, gaji, biaya, dan susut.</p>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
    return;
  }

  if (tileType === 'bep') {
    titleEl.innerText = 'Analisa Titik Impas (Break Even Point / BEP)';
    var marginRasio = d.penjualanBersih > 0 ? (d.labaKotor / d.penjualanBersih) : 0.15; // fallback estimasi margin 15% jika omzet 0
    var marginDigunakan = marginRasio > 0 ? marginRasio : 0.15;
    var biayaTetap = Number(d.totalSeluruhBebanOps) || 0;
    var omzetBepBulanan = marginDigunakan > 0 ? (biayaTetap / marginDigunakan) : 0;
    var targetHarianBep = omzetBepBulanan / 30;
    var selisihBep = d.penjualanBersih - omzetBepBulanan;

    bodyEl.innerHTML = `
      <div class="space-y-4">
        <div class="p-4 rounded-2xl ${selisihBep >= 0 ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-amber-50 border-amber-300 text-amber-950'} border">
          <div class="font-black text-sm">
            ${selisihBep >= 0
              ? `✔ SUDAH MELAMPAUI TITIK IMPAS (+${fmtRpKeu(selisihBep)} di atas BEP)`
              : `⏳ BELUM MENCAPAI TITIK IMPAS (Kurang ${fmtRpKeu(Math.abs(selisihBep))} lagi untuk menutup biaya tetap)`}
          </div>
          <p class="text-[11px] mt-1">Perhitungan menggunakan Margin Kotor ${d.penjualanBersih > 0 ? 'aktual' : 'estimasi standar ritel'} sebesar <b>${(marginDigunakan * 100).toFixed(2)}%</b>.</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="p-4 rounded-2xl bg-slate-50 border">
            <div class="text-[10px] font-bold uppercase text-slate-500">Total Biaya Tetap (Gaji & Ops)</div>
            <div class="text-lg font-black font-mono text-slate-900 mt-1">${fmtRpKeu(biayaTetap)}</div>
          </div>
          <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200">
            <div class="text-[10px] font-bold uppercase text-amber-800">Target Omzet BEP / Bulan</div>
            <div class="text-lg font-black font-mono text-amber-950 mt-1">${fmtRpKeu(omzetBepBulanan)}</div>
          </div>
          <div class="p-4 rounded-2xl bg-blue-50 border border-blue-200">
            <div class="text-[10px] font-bold uppercase text-blue-800">Minimal Penjualan / Hari (÷ 30)</div>
            <div class="text-lg font-black font-mono text-blue-950 mt-1">${fmtRpKeu(targetHarianBep)}</div>
          </div>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  }
}

window.addEventListener('DOMContentLoaded', initSimpleZahirDashboard);
window.addEventListener('load', initSimpleZahirDashboard);

// =========================================================================
// PENYEDERHANAAN TAMPILAN OPERASIONAL (MASTER BARANG, PEMBELIAN, PO, BERANDA)
// =========================================================================

function initSimplifiedOperasionalUI() {
  simplifyMasterBarangToolbar();
  simplifyPembelianExtraFields();
  unifyOrderPoWorkflow();
  simplifyBerandaDashboard();
}

// 1. MASTER BARANG: RINGKAS 8 TOMBOL MENJADI 3 TOMBOL UTAMA + MENU "ALAT & DATA"
function simplifyMasterBarangToolbar() {
  var tab = document.getElementById('tab-master-barang');
  if (!tab || document.getElementById('btnMasterAlatDataWrap')) return;

  var btnTambah = document.getElementById('btnMasterTambah');
  var btnBar = btnTambah ? btnTambah.parentElement : null;
  if (!btnBar) return;

  // Sembunyikan 5 tombol teknis/berbahaya agar tidak berjejer di layar utama
  var secondaryOnclicks = ['exportMasterModal', 'cekBedaHargaKlik', 'previewZahirInput'];
  btnBar.querySelectorAll('button').forEach(btn => {
    var oc = btn.getAttribute('onclick') || '';
    if (
      btn.id === 'btnMasterImport' ||
      btn.id === 'btnMasterHapusSemua' ||
      secondaryOnclicks.some(key => oc.includes(key))
    ) {
      btn.style.display = 'none';
      btn.dataset.hiddenBySimpleUi = '1';
    }
  });

  // Pindahkan tombol "+ Tambah Baru" ke urutan paling depan agar mudah dijangkau
  if (btnTambah) {
    btnTambah.innerHTML = '<i class="fa-solid fa-plus"></i> <span>Tambah Barang</span>';
    btnBar.insertBefore(btnTambah, btnBar.firstChild);
  }

  // Tambahkan tombol dropdown "Alat & Data"
  var dropWrap = document.createElement('div');
  dropWrap.id = 'btnMasterAlatDataWrap';
  dropWrap.className = 'relative inline-block';
  dropWrap.innerHTML = `
    <button type="button" onclick="toggleMasterAlatDropdown(event)"
      class="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition">
      <i class="fa-solid fa-sliders text-slate-600"></i>
      <span>Alat & Data</span>
      <i class="fa-solid fa-chevron-down text-[10px]"></i>
    </button>
    <div id="masterAlatDropdownMenu" style="display:none;"
      class="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 py-1.5 text-xs overflow-hidden">
      <button type="button" id="ddMasterImport" onclick="closeMasterAlatDropdown(); openImportBarangModal();"
        class="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 text-slate-700 font-bold flex items-center gap-2.5">
        <i class="fa-solid fa-file-import text-blue-600 w-4"></i> <span>Import Excel Barang</span>
      </button>
      <button type="button" onclick="closeMasterAlatDropdown(); openModal('exportMasterModal');"
        class="w-full px-3.5 py-2.5 text-left hover:bg-teal-50 text-slate-700 font-bold flex items-center gap-2.5">
        <i class="fa-solid fa-file-excel text-teal-600 w-4"></i> <span>Ekspor Excel Barang</span>
      </button>
      <button type="button" onclick="closeMasterAlatDropdown(); cekBedaHargaKlik();"
        class="w-full px-3.5 py-2.5 text-left hover:bg-amber-50 text-slate-700 font-bold flex items-center gap-2.5">
        <i class="fa-solid fa-triangle-exclamation text-amber-500 w-4"></i> <span>Cek Beda Harga Unit</span>
      </button>
      <button type="button" onclick="closeMasterAlatDropdown(); document.getElementById('previewZahirInput')?.click();"
        class="w-full px-3.5 py-2.5 text-left hover:bg-indigo-50 text-slate-700 font-bold flex items-center gap-2.5">
        <i class="fa-solid fa-broom text-indigo-600 w-4"></i> <span>Cuci File Zahir</span>
      </button>
      <div id="ddMasterDangerDivider" class="border-t border-slate-100 my-1"></div>
      <button type="button" id="ddMasterHapusSemua" onclick="closeMasterAlatDropdown(); promptDeleteAllMasterItems();"
        class="w-full px-3.5 py-2.5 text-left hover:bg-rose-50 text-rose-600 font-black flex items-center gap-2.5">
        <i class="fa-solid fa-trash-can w-4"></i> <span>Hapus Semua Barang</span>
      </button>
    </div>
  `;
  btnBar.appendChild(dropWrap);

  document.addEventListener('click', function (ev) {
    if (!dropWrap.contains(ev.target)) closeMasterAlatDropdown();
  });
}

function toggleMasterAlatDropdown(e) {
  if (e) e.stopPropagation();
  var menu = document.getElementById('masterAlatDropdownMenu');
  if (!menu) return;

  // Sesuaikan hak akses dengan status tombol asli
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var roleLow = String(u?.role || '').toLowerCase();
  var isKasirOnly = roleLow.includes('kasir') && !roleLow.includes('admin') && !roleLow.includes('kepala');

  var ddImp = document.getElementById('ddMasterImport');
  var ddDel = document.getElementById('ddMasterHapusSemua');
  var ddDiv = document.getElementById('ddMasterDangerDivider');
  if (ddImp) ddImp.style.display = isKasirOnly ? 'none' : 'flex';
  if (ddDel) ddDel.style.display = isKasirOnly ? 'none' : 'flex';
  if (ddDiv) ddDiv.style.display = isKasirOnly ? 'none' : 'block';

  menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
}

function closeMasterAlatDropdown() {
  var menu = document.getElementById('masterAlatDropdownMenu');
  if (menu) menu.style.display = 'none';
}

// 2. PEMBELIAN GUDANG: BERSIHKAN BLOK DUPLIKAT & LIPAT DISKON/PPN/ONGKIR
function simplifyPembelianExtraFields() {
  // Hapus blok duplikat yang berada di luar #beliSubTabInput
  var allDiskon = document.querySelectorAll('#beliDiskonRp');
  if (allDiskon.length > 1) {
    var orphanBox = allDiskon[0].closest('.grid');
    if (orphanBox && !orphanBox.closest('#beliSubTabInput')) {
      orphanBox.remove();
    }
  }

  var realDiskon = document.getElementById('beliDiskonRp');
  var extraBox = realDiskon ? realDiskon.closest('.grid') : null;
  if (!extraBox || document.getElementById('btnToggleBeliExtra')) return;

  extraBox.style.display = 'none';
  var toggleBar = document.createElement('div');
  toggleBar.className = 'flex items-center justify-between';
  toggleBar.innerHTML = `
    <button type="button" id="btnToggleBeliExtra" onclick="toggleBeliExtraFields()"
      class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition">
      <i class="fa-solid fa-sliders text-blue-600"></i>
      <span>+ Diskon Faktur / PPN / Ongkir (Opsional)</span>
    </button>
    <span class="text-[10px] text-slate-400">Klik hanya jika faktur supplier memakai potongan/PPN</span>
  `;
  extraBox.parentNode.insertBefore(toggleBar, extraBox);
}

function toggleBeliExtraFields() {
  var realDiskon = document.getElementById('beliDiskonRp');
  var extraBox = realDiskon ? realDiskon.closest('.grid') : null;
  var btn = document.getElementById('btnToggleBeliExtra');
  if (!extraBox) return;

  var isHidden = extraBox.style.display === 'none';
  extraBox.style.display = isHidden ? 'grid' : 'none';
  if (btn) {
    btn.innerHTML = isHidden
      ? '<i class="fa-solid fa-chevron-up text-blue-600"></i> <span>Sembunyikan Diskon / PPN / Ongkir</span>'
      : '<i class="fa-solid fa-sliders text-blue-600"></i> <span>+ Diskon Faktur / PPN / Ongkir (Opsional)</span>';
  }
}

// 3. ORDER PO: SATUKAN PO SUPPLIER KE FORM CEPAT (KATALOG KARTU KHUSUS WALI SANTRI)
function unifyOrderPoWorkflow() {
  if (window._poWorkflowUnified) return;
  window._poWorkflowUnified = true;

  var origSwitchTab = window.switchTab;
  if (typeof origSwitchTab === 'function') {
    window.switchTab = function (tabName) {
      var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
      var roleLow = String(u?.role || '').toLowerCase();
      var isWali = roleLow.includes('wali');

      if (tabName === 'order-create' && !isWali && typeof bukaPusatKontrolDC === 'function' && typeof cekBolehAksesDC === 'function' && cekBolehAksesDC()) {
        bukaPusatKontrolDC('po');
        return;
      }

      origSwitchTab.apply(this, arguments);

      if (tabName === 'dashboard') {
        setTimeout(applyRoleBasedDashboardCards, 80);
      }
    };
  }
}

// 4. BERANDA UTAMA: HILANGKAN DUPLIKAT KARTU STOK & SESUAIKAN PER JABATAN
function simplifyBerandaDashboard() {
  // Sembunyikan alert Stok Kritis ganda karena sudah tampil di kartu KPI atas
  var alertStok = document.getElementById('alertBoxStok');
  if (alertStok) alertStok.style.display = 'none';

  // Pindahkan kotak Batch Hampir Expired ke dalam grid #dashboardQuickAlerts agar sejajar rapi
  var quickGrid = document.getElementById('dashboardQuickAlerts');
  var alertExp = document.getElementById('alertBoxExpired');
  if (quickGrid && alertExp && alertExp.parentElement !== quickGrid) {
    quickGrid.appendChild(alertExp);
  }

  applyRoleBasedDashboardCards();
}

function applyRoleBasedDashboardCards() {
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  if (!u) return;

  var roleLow = String(u.role || '').toLowerCase();
  var isAdminOrMgr = roleLow.includes('admin') || roleLow.includes('kepala');
  var isKasir = roleLow.includes('kasir') && !isAdminOrMgr;
  var isGudang = roleLow.includes('gudang') && !isAdminOrMgr;

  var cardOmzet = document.getElementById('cardKpiOmzet');
  var cardStok = document.getElementById('cardKpiStok');
  var cardChartPos = document.getElementById('cardChartPos');
  var alertHutang = document.getElementById('alertBoxHutang');
  var alertExp = document.getElementById('alertBoxExpired');

  if (isKasir) {
    if (cardStok) cardStok.style.display = 'none';
    if (alertHutang) alertHutang.style.display = 'none';
    if (alertExp) alertExp.style.display = 'none';
  } else if (isGudang) {
    if (cardOmzet) cardOmzet.style.display = 'none';
    if (cardChartPos) cardChartPos.style.display = 'none';
  }
}

window.addEventListener('DOMContentLoaded', initSimplifiedOperasionalUI);
window.addEventListener('load', initSimplifiedOperasionalUI);

// =========================================================================
// DASHBOARD BERANDA SUPER SIMPEL & AKSES DASHBOARD KEUANGAN UNTUK ADMIN
// =========================================================================

function isUserAdminOrFinance() {
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var roleLow = String(u?.role || '').toLowerCase();
  var userLow = String(u?.username || '').toLowerCase();
  return (
    roleLow.includes('admin') ||
    roleLow.includes('kepala') ||
    roleLow.includes('keuangan') ||
    userLow === 'admin'
  );
}

function unlockAdminKeuanganMenu() {
  if (!isUserAdminOrFinance()) return;
  var btnKeu = document.getElementById('btnNavBtmKeuangan');
  if (btnKeu) btnKeu.style.display = 'inline-flex';
}

function bukaDashboardKeuanganAdmin() {
  if (typeof initSimpleZahirDashboard === 'function') initSimpleZahirDashboard();
  switchTab('keuangan-retail');
  setTimeout(() => {
    if (typeof switchKeuSubTab === 'function') switchKeuSubTab('zahirdash');
  }, 80);
}

function initUltraSimpleDashboard() {
  var tabDash = document.getElementById('tab-dashboard');
  if (!tabDash) return;

  if (!document.getElementById('ultraSimpleDashBox')) {
    var box = document.createElement('div');
    box.id = 'ultraSimpleDashBox';
    box.className = 'space-y-4';
    box.innerHTML = `
      <!-- 1. BARIS STATUS HARIAN & TOMBOL UTAMA -->
      <div class="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-base shrink-0">
            <i class="fa-solid fa-store"></i>
          </div>
          <div class="min-w-0">
            <h2 id="usDashGreeting" class="text-sm sm:text-base font-black text-slate-800 truncate">Selamat Bertugas</h2>
            <p id="usDashChecklistStatus" class="text-[11px] text-slate-500 font-semibold truncate">Memeriksa status tugas hari ini...</p>
          </div>
        </div>
        <div id="usDashHeaderActions" class="flex items-center gap-2">
          <button type="button" id="usDashPrimaryBtn" onclick="goToMyChecklist()"
            class="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs flex items-center gap-1.5 transition active:scale-95">
            <i class="fa-solid fa-clipboard-check"></i> <span>Isi Ceklis</span>
          </button>
        </div>
      </div>

      <!-- 2. TIGA KARTU RINGKASAN INTI (DINAMIS SESUAI JABATAN) -->
      <div id="usDashCardsGrid" class="grid grid-cols-1 sm:grid-cols-3 gap-3"></div>

      <!-- 3. TOMBOL PINTAS CEPAT + SAKLAR GRAFIK -->
      <div class="bg-white p-3.5 rounded-3xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div id="usDashQuickButtons" class="flex flex-wrap items-center gap-2"></div>
        <button type="button" id="btnToggleDashCharts" onclick="toggleUltraSimpleCharts()"
          class="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ml-auto">
          <i class="fa-solid fa-chart-column text-emerald-600"></i>
          <span>Lihat Grafik</span>
        </button>
      </div>
    `;
    tabDash.insertBefore(box, tabDash.firstChild);
  }

  // Sembunyikan blok lama yang terlalu padat tanpa menghapus ID-nya
  ['dashboardDailyReminderBanner', 'dashboardKpiGrid', 'dashboardQuickAlerts', 'gudangDashboardPanel'].forEach(id => {
    var el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  var chartsGrid = document.getElementById('dashboardChartsGrid');
  if (chartsGrid && !chartsGrid.dataset.folded) {
    chartsGrid.style.display = 'none';
    chartsGrid.dataset.folded = '1';
  }

  // Pasang hook switchTab agar langsung merender ulang saat Admin selesai login
  var origSwitchTab = window.switchTab;
  if (typeof origSwitchTab === 'function' && !origSwitchTab._ultraDashWrapped) {
    window.switchTab = function (tabName) {
      origSwitchTab.apply(this, arguments);
      unlockAdminKeuanganMenu();
      if (tabName === 'dashboard') {
        renderUltraSimpleDashboardContent();
        if (isUserAdminOrFinance()) muatRingkasanKeuanganUntukBerandaAdmin();
      }
    };
    window.switchTab._ultraDashWrapped = true;
  }

  // Pantau perubahan angka live dari app.js
  if (!window._usDashObserverAttached) {
    window._usDashObserverAttached = true;
    var syncIds = [
      'statPosToday', 'statPosMonth', 'statStokKritis',
      'statKinerjaBanin', 'statKinerjaBanat',
      'alertSetoranCount', 'alertHutangCount', 'alertExpiredCount',
      'reminderBannerTitle', 'reminderBannerDesc'
    ];
    var obs = new MutationObserver(() => renderUltraSimpleDashboardContent());
    syncIds.forEach(id => {
      var target = document.getElementById(id);
      if (target) obs.observe(target, { childList: true, subtree: true, characterData: true });
    });
  }

  unlockAdminKeuanganMenu();
  renderUltraSimpleDashboardContent();
  if (isUserAdminOrFinance()) muatRingkasanKeuanganUntukBerandaAdmin();
}

async function muatRingkasanKeuanganUntukBerandaAdmin() {
  if (window._loadingAdminKeuDash) return;
  window._loadingAdminKeuDash = true;
  try {
    if (typeof initSimpleZahirDashboard === 'function') initSimpleZahirDashboard();
    if (typeof loadSimpleZahirDashboard === 'function') {
      await loadSimpleZahirDashboard();
      renderUltraSimpleDashboardContent();
    }
  } finally {
    window._loadingAdminKeuDash = false;
  }
}

function toggleUltraSimpleCharts() {
  var chartsGrid = document.getElementById('dashboardChartsGrid');
  var btn = document.getElementById('btnToggleDashCharts');
  if (!chartsGrid) return;

  var isHidden = chartsGrid.style.display === 'none';
  chartsGrid.style.display = isHidden ? 'grid' : 'none';
  if (btn) {
    btn.innerHTML = isHidden
      ? '<i class="fa-solid fa-eye-slash text-slate-500"></i> <span>Sembunyikan Grafik</span>'
      : '<i class="fa-solid fa-chart-column text-emerald-600"></i> <span>Lihat Grafik</span>';
  }
}

function renderUltraSimpleDashboardContent() {
  var box = document.getElementById('ultraSimpleDashBox');
  var waliPanel = document.getElementById('waliDashboardPanel');
  if (!box) return;

  if (waliPanel && waliPanel.style.display !== 'none') {
    box.style.display = 'none';
    return;
  }
  box.style.display = 'block';

  ['dashboardDailyReminderBanner', 'dashboardKpiGrid', 'dashboardQuickAlerts', 'gudangDashboardPanel'].forEach(id => {
    var el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  unlockAdminKeuanganMenu();

  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var namaUser = u?.nama || 'Tim Islam Mart';
  var roleStr = String(u?.role || '');
  var roleLow = roleStr.toLowerCase();
  var imStr = String(u?.im || '');

  var isAdminOrMgr = isUserAdminOrFinance();
  var isKasir = roleLow.includes('kasir') && !isAdminOrMgr;
  var isGudang = roleLow.includes('gudang') && !isAdminOrMgr;

  var greetEl = document.getElementById('usDashGreeting');
  if (greetEl) greetEl.innerText = `Ahlan, ${namaUser}`;

  var remTitle = document.getElementById('reminderBannerTitle')?.innerText || '';
  var remDesc = document.getElementById('reminderBannerDesc')?.innerText || '';
  var statusEl = document.getElementById('usDashChecklistStatus');
  if (statusEl) {
    statusEl.innerText = remDesc || remTitle || `${roleStr} ${imStr ? '• ' + imStr : ''}`;
  }

  // Tombol header kanan: untuk Admin tampilkan tombol langsung ke Dashboard Keuangan
  var hdrActions = document.getElementById('usDashHeaderActions');
  if (hdrActions) {
    if (isAdminOrMgr) {
      hdrActions.innerHTML = `
        <button type="button" onclick="bukaDashboardKeuanganAdmin()"
          class="px-4 py-2.5 bg-[#0d5c8a] hover:bg-[#09476b] text-white rounded-xl text-xs font-black shadow-xs flex items-center gap-1.5 transition active:scale-95">
          <i class="fa-solid fa-chart-pie"></i> <span>Buka Dashboard Keuangan</span>
        </button>
      `;
    } else {
      hdrActions.innerHTML = `
        <button type="button" id="usDashPrimaryBtn" onclick="goToMyChecklist()"
          class="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs flex items-center gap-1.5 transition active:scale-95">
          <i class="fa-solid fa-clipboard-check"></i> <span>Isi Ceklis</span>
        </button>
      `;
    }
  }

  var omzetHariIni = document.getElementById('statPosToday')?.innerText || 'Rp 0';
  var omzetBulanIni = document.getElementById('statPosMonth')?.innerText || 'Bulan ini: Rp 0';
  var stokKritis = document.getElementById('statStokKritis')?.innerText || '0';
  var expCount = document.getElementById('alertExpiredCount')?.innerText || '0';
  var setoranCount = document.getElementById('alertSetoranCount')?.innerText || '0';
  var hutangCount = document.getElementById('alertHutangCount')?.innerText || '0';
  var skorBanin = document.getElementById('statKinerjaBanin')?.innerText || '0%';
  var skorBanat = document.getElementById('statKinerjaBanat')?.innerText || '0%';

  var cardsGrid = document.getElementById('usDashCardsGrid');
  var quickBar = document.getElementById('usDashQuickButtons');
  if (!cardsGrid || !quickBar) return;

  if (isKasir) {
    var skorUnit = imStr.toLowerCase().includes('banat') ? skorBanat : skorBanin;
    cardsGrid.innerHTML = `
      <div onclick="switchTab('pos-kasir')" class="bg-white p-4 rounded-3xl border border-slate-200 hover:border-emerald-400 cursor-pointer transition">
        <span class="text-[10px] font-bold uppercase text-slate-400">Omzet POS Hari Ini</span>
        <div class="text-xl font-black text-emerald-700 mt-1">${omzetHariIni}</div>
        <div class="text-[11px] text-slate-500 mt-0.5">${omzetBulanIni}</div>
      </div>
      <div onclick="switchTab('pos-kasir')" class="bg-emerald-600 text-white p-4 rounded-3xl shadow-xs hover:bg-emerald-700 cursor-pointer transition flex flex-col justify-between">
        <span class="text-[10px] font-bold uppercase text-emerald-100">Transaksi Kasir</span>
        <div class="text-lg font-black mt-1 flex items-center justify-between">
          <span>Buka Kasir POS</span>
          <i class="fa-solid fa-arrow-right"></i>
        </div>
        <div class="text-[11px] text-emerald-100 mt-0.5">Scan barcode & cetak struk</div>
      </div>
      <div onclick="switchTab('data-history')" class="bg-white p-4 rounded-3xl border border-slate-200 hover:border-teal-400 cursor-pointer transition">
        <span class="text-[10px] font-bold uppercase text-slate-400">Disiplin Ceklis ${imStr || 'Toko'}</span>
        <div class="text-xl font-black text-teal-700 mt-1">${skorUnit}</div>
        <div class="text-[11px] text-slate-500 mt-0.5">Klik untuk lihat riwayat ceklis</div>
      </div>
    `;
    quickBar.innerHTML = `
      <button type="button" onclick="switchTab('pos-kasir')" class="px-3.5 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black">+ Kasir POS</button>
      <button type="button" onclick="switchTab('master-barang')" class="px-3.5 py-2 bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold">Cek Harga & Label</button>
      <button type="button" onclick="switchTab('stock-opname')" class="px-3.5 py-2 bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold">Stock Opname</button>
    `;
  } else if (isGudang) {
    cardsGrid.innerHTML = `
      <div onclick="switchTab('master-barang')" class="bg-white p-4 rounded-3xl border border-slate-200 hover:border-amber-400 cursor-pointer transition">
        <span class="text-[10px] font-bold uppercase text-slate-400">Barang Stok Kritis (≤ 5)</span>
        <div class="text-xl font-black text-amber-600 mt-1">${stokKritis} Item</div>
        <div class="text-[11px] text-slate-500 mt-0.5">Klik untuk cek daftar stok</div>
      </div>
      <div onclick="if(typeof bukaRadarExpired==='function') bukaRadarExpired();" class="bg-white p-4 rounded-3xl border border-slate-200 hover:border-orange-400 cursor-pointer transition">
        <span class="text-[10px] font-bold uppercase text-slate-400">Batch Hampir Expired</span>
        <div class="text-xl font-black text-orange-600 mt-1">${expCount} Batch</div>
        <div class="text-[11px] text-slate-500 mt-0.5">Masa berlaku ≤ 60 hari</div>
      </div>
      <div onclick="if(typeof bukaPusatKontrolDC==='function' && cekBolehAksesDC()){ bukaPusatKontrolDC('dashboard'); } else { switchTab('mutasi-stok'); }"
        class="bg-indigo-600 text-white p-4 rounded-3xl shadow-xs hover:bg-indigo-700 cursor-pointer transition flex flex-col justify-between">
        <span class="text-[10px] font-bold uppercase text-indigo-200">Kontrol Gudang</span>
        <div class="text-lg font-black mt-1 flex items-center justify-between">
          <span>Buka Mutasi & DC</span>
          <i class="fa-solid fa-arrow-right"></i>
        </div>
        <div class="text-[11px] text-indigo-100 mt-0.5">Kirim stok, RO cabang & PO</div>
      </div>
    `;
    quickBar.innerHTML = `
      <button type="button" onclick="switchTab('pembelian-gudang')" class="px-3.5 py-2 bg-blue-50 text-blue-800 border border-blue-200 rounded-xl text-xs font-black">+ Input Faktur Masuk</button>
      <button type="button" onclick="switchTab('mutasi-stok')" class="px-3.5 py-2 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-black">Mutasi Stok</button>
      <button type="button" onclick="switchTab('stock-opname')" class="px-3.5 py-2 bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold">Stock Opname</button>
    `;
  } else {
    // Tampilan Admin / Kepala Toko / Keuangan: Kartu Utama Langsung Dashboard Keuangan Zahir
    var keu = window.zahirSimpleData || window.lastStandarKeuReport;
    var omzetBulanVal = keu ? ('Rp ' + Math.round(Number(keu.penjualanBersih) || 0).toLocaleString('id-ID')) : omzetHariIni;
    var labaBulanNum = keu ? (Number(keu.labaBersih) || 0) : 0;
    var labaBulanStr = keu
      ? ((labaBulanNum < 0 ? '-Rp ' : 'Rp ') + Math.abs(Math.round(labaBulanNum)).toLocaleString('id-ID'))
      : 'Klik untuk buka grafik & neraca';

    cardsGrid.innerHTML = `
      <div onclick="bukaDashboardKeuanganAdmin()"
        class="bg-gradient-to-br from-[#0d5c8a] to-sky-900 text-white p-4 rounded-3xl shadow-sm hover:shadow-md cursor-pointer transition flex flex-col justify-between">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-black uppercase text-sky-200">Dashboard Keuangan (Zahir)</span>
          <i class="fa-solid fa-arrow-up-right-from-square text-xs text-sky-200"></i>
        </div>
        <div class="text-xl font-black font-mono mt-1">${omzetBulanVal}</div>
        <div class="text-[11px] text-sky-100 mt-0.5">Laba Bersih Bulan Ini: <b>${labaBulanStr}</b></div>
      </div>

      <div onclick="bukaDashboardKeuanganAdmin()" class="bg-white p-4 rounded-3xl border border-slate-200 hover:border-purple-400 cursor-pointer transition">
        <span class="text-[10px] font-bold uppercase text-slate-400">Setoran & Hutang Tempo</span>
        <div class="text-xl font-black text-purple-700 mt-1">${setoranCount} Setoran • ${hutangCount} Faktur</div>
        <div class="text-[11px] text-slate-500 mt-0.5">Verifikasi shift & jatuh tempo supplier</div>
      </div>

      <div onclick="switchTab('master-barang')" class="bg-white p-4 rounded-3xl border border-slate-200 hover:border-amber-400 cursor-pointer transition">
        <span class="text-[10px] font-bold uppercase text-slate-400">Stok Kritis & Expired</span>
        <div class="text-xl font-black text-amber-600 mt-1">${stokKritis} Kritis • ${expCount} ED</div>
        <div class="text-[11px] text-slate-500 mt-0.5">Stok ≤ 5 pcs & batch ≤ 60 hari</div>
      </div>
    `;
    quickBar.innerHTML = `
      <button type="button" onclick="bukaDashboardKeuanganAdmin()" class="px-3.5 py-2 bg-sky-50 text-[#0d5c8a] border border-sky-200 rounded-xl text-xs font-black">📊 Dashboard Keuangan</button>
      <button type="button" onclick="if(typeof bukaPusatKontrolDC==='function') bukaPusatKontrolDC('dashboard');" class="px-3.5 py-2 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-black">🏭 Pusat Kontrol DC</button>
      <button type="button" onclick="switchTab('pembelian-gudang')" class="px-3.5 py-2 bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold">📥 Input Pembelian</button>
    `;
  }
}

window.addEventListener('DOMContentLoaded', initUltraSimpleDashboard);
window.addEventListener('load', () => {
  initUltraSimpleDashboard();
  setTimeout(() => {
    renderUltraSimpleDashboardContent();
    if (isUserAdminOrFinance()) muatRingkasanKeuanganUntukBerandaAdmin();
  }, 500);
});

// =========================================================================
// CETAK STRUK TUTUP SHIFT KASIR (Z-REPORT THERMAL & REPRINT RIWAYAT)
// =========================================================================

window.lastClosedShiftPrintData = null;

function parseRpTextPOS(txt) {
  if (typeof txt === 'number') return txt;
  var str = String(txt || '0').trim();
  var isNeg = str.includes('-') || str.includes('(');
  var digits = str.replace(/[^\d]/g, '');
  var val = parseInt(digits, 10) || 0;
  return isNeg ? -val : val;
}

function fmtRpPosPrint(num) {
  var n = Math.round(Number(num) || 0);
  if (n < 0) return '-Rp ' + Math.abs(n).toLocaleString('id-ID');
  return 'Rp ' + n.toLocaleString('id-ID');
}

function initPrintTutupShiftPOS() {
  var closeModal = document.getElementById('posCloseShiftModal');
  if (!closeModal) return;

  // 1. Tambahkan tombol "Cetak" berdampingan dengan "SIMPAN & TUTUP SHIFT"
  var submitBtn = closeModal.querySelector('button[type="submit"]');
  if (submitBtn && !document.getElementById('btnCetakDraftTutupShift')) {
    var btnWrap = document.createElement('div');
    btnWrap.className = 'grid grid-cols-3 gap-2 pt-1';
    submitBtn.parentNode.insertBefore(btnWrap, submitBtn);

    var btnDraft = document.createElement('button');
    btnDraft.type = 'button';
    btnDraft.id = 'btnCetakDraftTutupShift';
    btnDraft.className = 'col-span-1 py-3.5 bg-slate-800 hover:bg-slate-900 text-white font-black rounded-xl shadow flex items-center justify-center gap-1.5 active:scale-95 transition';
    btnDraft.innerHTML = '<i class="fa-solid fa-print text-amber-400"></i> <span>Cetak</span>';
    btnDraft.onclick = function () {
      var snap = ambilSnapshotFormTutupShift('DRAFT (BELUM TUTUP)');
      tampilkanModalStrukTutupShift(snap);
    };

    submitBtn.className = 'col-span-2 py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl shadow active:scale-95 transition';
    btnWrap.appendChild(btnDraft);
    btnWrap.appendChild(submitBtn);
  }

  // 2. Buat Modal Struk Tutup Shift (Tampil otomatis setelah berhasil tutup shift)
  if (!document.getElementById('posCloseReceiptModal')) {
    var rModal = document.createElement('div');
    rModal.id = 'posCloseReceiptModal';
    rModal.style.display = 'none';
    rModal.className = 'fixed inset-0 bg-slate-900/80 z-[90] items-center justify-center p-4 backdrop-blur-sm';
    rModal.innerHTML = `
      <div class="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        <div class="p-4 bg-slate-900 text-white text-center">
          <i class="fa-solid fa-file-invoice-dollar text-2xl text-amber-400 mb-1"></i>
          <h3 class="font-black text-sm">Struk Laporan Tutup Shift</h3>
          <p class="text-[11px] text-slate-300">Cetak bukti ini untuk dilampirkan saat setor uang ke Keuangan.</p>
        </div>
        <div class="p-4 overflow-y-auto custom-scrollbar bg-slate-100 flex justify-center">
          <div id="posCloseReceiptPrintArea" class="bg-white p-4 border border-dashed border-slate-400 w-[265px] font-mono text-[11px] text-slate-900 space-y-1.5 shadow-xs"></div>
        </div>
        <div class="p-4 bg-white border-t grid grid-cols-2 gap-2">
          <button type="button" onclick="cetakStrukTutupShiftThermal()"
            class="py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow active:scale-95 transition">
            <i class="fa-solid fa-print"></i> Cetak Struk
          </button>
          <button type="button" onclick="document.getElementById('posCloseReceiptModal').style.display='none'"
            class="py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-xl text-xs">
            Selesai / Tutup
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(rModal);
  }

  // 3. Bungkus submitClosingShiftPOS agar otomatis menampilkan struk cetak saat shift selesai ditutup
  var origSubmitClosing = window.submitClosingShiftPOS;
  if (typeof origSubmitClosing === 'function' && !origSubmitClosing._printWrapped) {
    window.submitClosingShiftPOS = async function (e) {
      var snapBefore = ambilSnapshotFormTutupShift('FINAL (SHIFT DITUTUP)');
      await origSubmitClosing.apply(this, arguments);

      // Jika modal tutup shift berhasil tertutup, tampilkan struk cetak otomatis
      var modalEl = document.getElementById('posCloseShiftModal');
      if (modalEl && modalEl.style.display === 'none') {
        await lengkapiJumlahTrxShift(snapBefore);
        tampilkanModalStrukTutupShift(snapBefore);
      }
    };
    window.submitClosingShiftPOS._printWrapped = true;
  }

  // 4. Tambahkan tombol cetak ulang di Modal "Riwayat Shift" (#posHistoryModal)
  var histModal = document.getElementById('posHistoryModal');
  if (histModal && !histModal.dataset.reprintObserved) {
    histModal.dataset.reprintObserved = '1';
    var obs = new MutationObserver(() => {
      if (histModal.style.display !== 'none') {
        muatDaftarCetakUlangShift();
      }
    });
    obs.observe(histModal, { attributes: true, attributeFilter: ['style'] });
  }
}

function ambilSnapshotFormTutupShift(statusLabel) {
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var unitBadge = document.getElementById('posShiftUnitBadge')?.innerText?.trim();
  var unit = (unitBadge && unitBadge !== '-') ? unitBadge : (u?.im || 'Islam Mart');
  var infoTxt = document.getElementById('posShiftInfoText')?.innerText || '';
  var waktuBukaMatch = infoTxt.match(/Buka:\s*([^•|]+)/i);

  var modalAwal = parseRpTextPOS(document.getElementById('closeShiftModalAwal')?.innerText);
  var tunai = parseRpTextPOS(document.getElementById('closeShiftTunai')?.innerText);
  var nonTunai = parseRpTextPOS(document.getElementById('closeShiftNonTunai')?.innerText);
  var seharusnya = parseRpTextPOS(document.getElementById('closeShiftSeharusnya')?.innerText);
  var uangFisik = Number(document.getElementById('closeShiftUangFisik')?.value) || 0;
  var selisih = uangFisik - seharusnya;
  var catatan = (document.getElementById('closeShiftCatatan')?.value || '').trim();

  var now = new Date();
  var waktuTutupStr = now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ', ' + now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  return {
    statusLabel: statusLabel || 'FINAL',
    unit: unit,
    kasir: u?.nama || 'Kasir',
    waktuBuka: waktuBukaMatch ? waktuBukaMatch[1].trim() : '-',
    waktuTutup: waktuTutupStr,
    jumlahTrx: '-',
    modalAwal: modalAwal,
    tunai: tunai,
    nonTunai: nonTunai,
    totalOmzet: tunai + nonTunai,
    seharusnya: seharusnya,
    uangFisik: uangFisik,
    selisih: selisih,
    catatan: catatan
  };
}

async function lengkapiJumlahTrxShift(snap) {
  try {
    var todayStr = new Date().toISOString().split('T')[0];
    const { data } = await supaClient
      .from('pos_transaksi')
      .select('id, unit_toko, im, kasir')
      .eq('tanggal', todayStr);

    if (Array.isArray(data)) {
      var filtered = data.filter(t => {
        var uMatch = String(t.unit_toko || t.im || '').toLowerCase() === String(snap.unit || '').toLowerCase();
        var kMatch = !t.kasir || String(t.kasir).toLowerCase() === String(snap.kasir || '').toLowerCase();
        return uMatch && kMatch;
      });
      snap.jumlahTrx = filtered.length + ' Struk';
    }
  } catch (e) { /* biarkan default '-' */ }
}

function tampilkanModalStrukTutupShift(data) {
  window.lastClosedShiftPrintData = data;
  var area = document.getElementById('posCloseReceiptPrintArea');
  var modal = document.getElementById('posCloseReceiptModal');
  if (!area || !modal) return;

  var statusSelisih = data.selisih === 0 ? 'KLOP' : (data.selisih > 0 ? 'LEBIH' : 'KURANG');

  area.innerHTML = `
    <div style="text-align:center;border-bottom:1px dashed #334155;padding-bottom:6px;">
      <div style="font-weight:900;font-size:13px;">ISLAM MART</div>
      <div style="font-weight:700;font-size:11px;">UNIT: ${String(data.unit).toUpperCase()}</div>
      <div style="font-weight:900;font-size:11px;margin-top:3px;">LAPORAN TUTUP SHIFT KASIR</div>
      <div style="font-size:9.5px;color:#475569;">[${data.statusLabel}]</div>
    </div>

    <div style="border-bottom:1px dashed #334155;padding:5px 0;font-size:10.5px;">
      <div style="display:flex;justify-content:space-between;"><span>Kasir:</span><b>${data.kasir}</b></div>
      <div style="display:flex;justify-content:space-between;"><span>Buka:</span><span>${data.waktuBuka}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>Tutup:</span><span>${data.waktuTutup}</span></div>
      ${data.jumlahTrx && data.jumlahTrx !== '-' ? `<div style="display:flex;justify-content:space-between;"><span>Transaksi:</span><b>${data.jumlahTrx}</b></div>` : ''}
    </div>

    <div style="border-bottom:1px dashed #334155;padding:5px 0;font-size:10.5px;">
      <div style="display:flex;justify-content:space-between;"><span>Modal Awal:</span><span>${fmtRpPosPrint(data.modalAwal)}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>Jual Tunai:</span><span>${fmtRpPosPrint(data.tunai)}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>QRIS / EDC:</span><span>${fmtRpPosPrint(data.nonTunai)}</span></div>
      <div style="display:flex;justify-content:space-between;font-weight:800;border-top:1px dotted #94a3b8;margin-top:3px;padding-top:3px;">
        <span>Total Omzet:</span><span>${fmtRpPosPrint(data.totalOmzet)}</span>
      </div>
    </div>

    <div style="border-bottom:1px dashed #334155;padding:5px 0;font-size:10.5px;">
      <div style="display:flex;justify-content:space-between;"><span>Kas Sistem:</span><b>${fmtRpPosPrint(data.seharusnya)}</b></div>
      <div style="display:flex;justify-content:space-between;"><span>Uang Fisik:</span><b>${fmtRpPosPrint(data.uangFisik)}</b></div>
      <div style="display:flex;justify-content:space-between;font-weight:900;font-size:11.5px;margin-top:3px;">
        <span>Selisih (${statusSelisih}):</span><span>${fmtRpPosPrint(data.selisih)}</span>
      </div>
      ${data.catatan ? `<div style="margin-top:4px;font-size:10px;">Ket: ${data.catatan}</div>` : ''}
    </div>

    <div style="padding-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:center;font-size:10px;">
      <div>
        <div>Kasir,</div>
        <div style="height:34px;"></div>
        <div style="font-weight:700;">(${data.kasir})</div>
      </div>
      <div>
        <div>Keuangan,</div>
        <div style="height:34px;"></div>
        <div style="font-weight:700;">(...........)</div>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
}

function cetakStrukTutupShiftThermal() {
  var area = document.getElementById('posCloseReceiptPrintArea');
  if (!area) return;

  var win = window.open('', '_blank', 'width=360,height=620');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Struk Tutup Shift Kasir - Islam Mart</title>
      <style>
        @page { size: 58mm auto; margin: 2mm; }
        body {
          font-family: 'Courier New', Courier, monospace;
          font-size: 11px;
          color: #000;
          width: 54mm;
          margin: 0 auto;
          padding: 2mm 0;
        }
      </style>
    </head>
    <body>
      ${area.innerHTML}
      <script>
        window.onload = function () {
          setTimeout(function () {
            window.print();
          }, 250);
        };
      <\/script>
    </body>
    </html>
  `);
  win.document.close();
}

// =========================================================================
// CETAK ULANG STRUK TUTUP SHIFT SEBELUMNYA DI MODAL RIWAYAT SHIFT
// =========================================================================
async function muatDaftarCetakUlangShift() {
  var listContainer = document.getElementById('posHistoryList');
  if (!listContainer) return;

  var oldPanel = document.getElementById('posReprintClosedShiftsBox');
  if (oldPanel) oldPanel.remove();

  var unitBadge = document.getElementById('posShiftUnitBadge')?.innerText?.trim();
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var unitFilter = (unitBadge && unitBadge !== '-') ? unitBadge : (u?.im || '');

  try {
    let query = supaClient
      .from('pos_shifts')
      .select('*')
      .not('waktu_tutup', 'is', null)
      .order('waktu_tutup', { ascending: false })
      .limit(5);

    if (unitFilter && unitFilter !== 'ALL' && unitFilter !== 'Gudang Pusat') {
      query = query.eq('unit_toko', unitFilter);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data) || data.length === 0) return;

    window._recentClosedShiftsCache = data;

    var panel = document.createElement('div');
    panel.id = 'posReprintClosedShiftsBox';
    panel.className = 'mb-3 p-3 rounded-2xl bg-slate-900 text-white space-y-2';
    panel.innerHTML = `
      <div class="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
        <i class="fa-solid fa-print"></i> Cetak Ulang Laporan Tutup Shift Sebelumnya
      </div>
      <div class="space-y-1.5">
        ${data.map((sh, idx) => {
          var tglTutup = sh.waktu_tutup ? new Date(sh.waktu_tutup).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
          var fisik = Number(sh.uang_fisik ?? sh.kas_fisik ?? 0);
          return `
            <div class="p-2 rounded-xl bg-white/10 flex items-center justify-between gap-2 text-[11px]">
              <div class="min-w-0">
                <div class="font-bold truncate">${sh.nama_kasir || sh.kasir || 'Kasir'} • <span class="text-emerald-300">${sh.unit_toko || '-'}</span></div>
                <div class="text-[10px] text-slate-300">Tutup: ${tglTutup} • Fisik: ${fmtRpPosPrint(fisik)}</div>
              </div>
              <button type="button" onclick="cetakUlangShiftByIndex(${idx})"
                class="px-2.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg font-black text-[10px] shrink-0 flex items-center gap-1">
                <i class="fa-solid fa-print"></i> Cetak
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    listContainer.prepend(panel);
  } catch (e) { /* abaikan jika gagal memuat */ }
}

function cetakUlangShiftByIndex(idx) {
  var sh = (window._recentClosedShiftsCache || [])[idx];
  if (!sh) return;

  var modalAwal = Number(sh.modal_awal || 0);
  var tunai = Number(sh.total_tunai ?? sh.penjualan_tunai ?? 0);
  var nonTunai = Number(sh.total_non_tunai ?? sh.penjualan_non_tunai ?? 0);
  var seharusnya = modalAwal + tunai;
  var uangFisik = Number(sh.uang_fisik ?? sh.kas_fisik ?? seharusnya);
  var selisih = sh.selisih !== undefined && sh.selisih !== null ? Number(sh.selisih) : (uangFisik - seharusnya);

  var fmtWaktu = (iso) => iso ? new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

  tampilkanModalStrukTutupShift({
    statusLabel: 'CETAK ULANG (ARSIP)',
    unit: sh.unit_toko || 'Islam Mart',
    kasir: sh.nama_kasir || sh.kasir || 'Kasir',
    waktuBuka: fmtWaktu(sh.waktu_buka || sh.created_at),
    waktuTutup: fmtWaktu(sh.waktu_tutup),
    jumlahTrx: '-',
    modalAwal: modalAwal,
    tunai: tunai,
    nonTunai: nonTunai,
    totalOmzet: tunai + nonTunai,
    seharusnya: seharusnya,
    uangFisik: uangFisik,
    selisih: selisih,
    catatan: sh.catatan || ''
  });
}

window.addEventListener('DOMContentLoaded', initPrintTutupShiftPOS);
window.addEventListener('load', initPrintTutupShiftPOS);

// =========================================================================
// MODERN RESPONSIVE POS UI (PAS DI LAYAR HP & KOMPUTER + QUICK TAP PRODUK)
// =========================================================================

window.posModernQuickItems = [];
window.posModernQuickCat = 'ALL';
window.posModernMobileSheetOpen = false;

function initModernResponsivePOS() {
  var tabPos = document.getElementById('tab-pos-kasir');
  if (!tabPos || tabPos.dataset.modernized === '1') return;
  tabPos.dataset.modernized = '1';

  // 1. RAPIKAN HEADER SHIFT: GABUNGKAN TOMBOL SEKUNDER KE DROPDOWN "MENU KASIR"
  var headerCard = tabPos.firstElementChild;
  if (headerCard) {
    headerCard.className = 'bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs p-3 sm:p-4 flex items-center justify-between gap-2';
    var rightBtnGroup = headerCard.lastElementChild;
    if (rightBtnGroup) {
      var btnClosing = rightBtnGroup.querySelector('button[onclick*="bukaModalClosingPOS"]');
      var btnSync = document.getElementById('btnPosOfflineSync');

      // Buat tombol dropdown Menu Kasir
      var menuWrap = document.createElement('div');
      menuWrap.className = 'relative';
      menuWrap.innerHTML = `
        <button type="button" onclick="togglePosMenuDropdown(event)"
          class="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 rounded-xl text-xs font-black flex items-center gap-1.5 transition">
          <i class="fa-solid fa-bars text-slate-600"></i>
          <span class="hidden sm:inline">Menu Kasir</span>
          <span id="posMenuBadgeCount" style="display:none;" class="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[9px] font-black">0</span>
        </button>
        <div id="posKasirMenuDropdown" style="display:none;"
          class="absolute right-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-2xl shadow-2xl z-[85] py-1.5 text-xs overflow-hidden">
          <button type="button" onclick="closePosMenuDropdown(); tundaTransaksiPOS();"
            class="w-full px-3.5 py-2.5 text-left hover:bg-amber-50 text-slate-700 font-bold flex items-center gap-2.5">
            <i class="fa-solid fa-pause text-amber-600 w-4"></i> <span>Tunda Transaksi</span>
          </button>
          <button type="button" onclick="closePosMenuDropdown(); bukaDaftarTundaPOS();"
            class="w-full px-3.5 py-2.5 text-left hover:bg-indigo-50 text-slate-700 font-bold flex items-center justify-between">
            <span class="flex items-center gap-2.5"><i class="fa-solid fa-clock-rotate-left text-indigo-600 w-4"></i> Panggil Tunda</span>
            <span id="posDropdownHoldCount" class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-black">0</span>
          </button>
          <button type="button" onclick="closePosMenuDropdown(); if(typeof bukaModalReturPOS==='function') bukaModalReturPOS();"
            class="w-full px-3.5 py-2.5 text-left hover:bg-rose-50 text-rose-700 font-bold flex items-center gap-2.5">
            <i class="fa-solid fa-rotate-left text-rose-600 w-4"></i> <span>Retur / Batal Struk</span>
          </button>
          <button type="button" onclick="closePosMenuDropdown(); bukaRiwayatShiftPOS();"
            class="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 text-slate-700 font-bold flex items-center gap-2.5">
            <i class="fa-solid fa-receipt text-slate-600 w-4"></i> <span>Riwayat Shift</span>
          </button>
        </div>
      `;

      // Sembunyikan tombol lama yang berderet panjang (tetap ada di DOM agar ID tidak error)
      rightBtnGroup.querySelectorAll('button').forEach(b => {
        if (b !== btnClosing && b !== btnSync) {
          b.style.display = 'none';
        }
      });

      if (btnClosing) {
        btnClosing.className = 'px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs active:scale-95 transition';
        btnClosing.innerHTML = '<i class="fa-solid fa-lock"></i> <span>Tutup Shift</span>';
        rightBtnGroup.insertBefore(menuWrap, btnClosing);
      } else {
        rightBtnGroup.appendChild(menuWrap);
      }

      document.addEventListener('click', function (ev) {
        if (!menuWrap.contains(ev.target)) closePosMenuDropdown();
      });
    }
  }

  // 2. SUSUN ULANG GRID UTAMA POS (KIRI: SCAN + QUICK TAP + KERANJANG | KANAN: CHECKOUT)
  var mainGrid = tabPos.querySelector('.grid.grid-cols-1.lg\\:grid-cols-12');
  if (!mainGrid) return;

  var leftCol = mainGrid.children[0];
  var rightCol = mainGrid.children[1];
  if (!leftCol || !rightCol) return;

  leftCol.className = 'lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs p-3 sm:p-5 space-y-3';
  rightCol.id = 'posModernPaymentPanel';

  // Tambahkan Rak Produk Cepat (Quick Tap) tepat di bawah bar scan barcode
  var scanRow = leftCol.firstElementChild;
  if (scanRow && !document.getElementById('posQuickTapShelf')) {
    var quickShelf = document.createElement('div');
    quickShelf.id = 'posQuickTapShelf';
    quickShelf.className = 'bg-slate-50 rounded-2xl border border-slate-200/80 p-2.5 space-y-2';
    quickShelf.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px]" id="posQuickCatPills">
          <button type="button" onclick="setPosQuickCategory('ALL')" data-qcat="ALL" class="px-2.5 py-1 rounded-lg font-black bg-emerald-600 text-white shrink-0">Semua</button>
          <button type="button" onclick="setPosQuickCategory('Makanan')" data-qcat="Makanan" class="px-2.5 py-1 rounded-lg font-bold bg-white border text-slate-600 shrink-0">Makanan</button>
          <button type="button" onclick="setPosQuickCategory('Minuman')" data-qcat="Minuman" class="px-2.5 py-1 rounded-lg font-bold bg-white border text-slate-600 shrink-0">Minuman</button>
          <button type="button" onclick="setPosQuickCategory('ATK')" data-qcat="ATK" class="px-2.5 py-1 rounded-lg font-bold bg-white border text-slate-600 shrink-0">ATK</button>
          <button type="button" onclick="setPosQuickCategory('Pembersih')" data-qcat="Pembersih" class="px-2.5 py-1 rounded-lg font-bold bg-white border text-slate-600 shrink-0">Pembersih</button>
        </div>
        <button type="button" id="btnTogglePosQuickShelf" onclick="togglePosQuickShelfGrid()"
          class="text-[10px] font-black text-emerald-700 hover:underline shrink-0 px-1.5">
          Sembunyikan
        </button>
      </div>
      <div id="posQuickTapGrid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-36 overflow-y-auto custom-scrollbar">
        <div class="col-span-full py-3 text-center text-[11px] text-slate-400">Memuat produk cepat...</div>
      </div>
    `;
    scanRow.parentNode.insertBefore(quickShelf, scanRow.nextSibling);
  }

  // Tambahkan wadah Kartu Keranjang Mobile (tanpa scroll horizontal) di atas tabel desktop
  var tableWrap = leftCol.querySelector('.overflow-x-auto');
  if (tableWrap && !document.getElementById('posMobileCartCards')) {
    tableWrap.classList.add('hidden', 'lg:block');
    var mobileCards = document.createElement('div');
    mobileCards.id = 'posMobileCartCards';
    mobileCards.className = 'lg:hidden space-y-2 max-h-[44vh] overflow-y-auto custom-scrollbar';
    mobileCards.innerHTML = '<div class="py-8 text-center text-xs text-slate-400 font-semibold">Keranjang kosong. Scan atau ketuk produk di atas.</div>';
    tableWrap.parentNode.insertBefore(mobileCards, tableWrap);
  }

  // 3. MODERNISASI PANEL PEMBAYARAN KANAN (TOMBOL METODE BAYAR 1-TAP + BOTTOM SHEET HP)
  enhancePosPaymentPanel(rightCol);

  // 4. BUAT FLOATING CHECKOUT BAR KHUSUS LAYAR HP
  if (!document.getElementById('posMobileStickyPayBar')) {
    var stickyBar = document.createElement('div');
    stickyBar.id = 'posMobileStickyPayBar';
    stickyBar.style.display = 'none';
    stickyBar.className = 'lg:hidden fixed bottom-16 inset-x-0 z-[65] px-3 pb-2 pointer-events-none';
    stickyBar.innerHTML = `
      <div class="max-w-lg mx-auto bg-slate-900 text-white rounded-2xl p-3 shadow-2xl border border-emerald-500/40 flex items-center justify-between gap-3 pointer-events-auto">
        <div>
          <div class="text-[10px] font-bold uppercase text-emerald-400">Total (<span id="posMobileStickyQty">0</span> item)</div>
          <div id="posMobileStickyTotal" class="text-lg font-black font-mono leading-tight">Rp 0</div>
        </div>
        <button type="button" onclick="openPosMobilePaymentSheet()"
          class="px-5 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider shadow-lg active:scale-95 transition flex items-center gap-1.5">
          <span>Bayar</span>
          <i class="fa-solid fa-arrow-right"></i>
        </button>
      </div>
    `;
    document.body.appendChild(stickyBar);
  }

  // 5. OBSERVER SINKRONISASI KERANJANG, TOTAL & HOLD COUNT
  var tbody = document.getElementById('posCartTableBody');
  if (tbody) {
    var cartObs = new MutationObserver(() => {
      syncPosMobileCardsFromTable();
      syncPosStickyTotals();
    });
    cartObs.observe(tbody, { childList: true, subtree: true, characterData: true });
  }

  var totalEl = document.getElementById('posGrandTotalDisplay');
  if (totalEl) {
    var totObs = new MutationObserver(syncPosStickyTotals);
    totObs.observe(totalEl, { childList: true, subtree: true, characterData: true });
  }

  var holdEl = document.getElementById('posHoldCount');
  if (holdEl) {
    var holdObs = new MutationObserver(() => {
      var n = holdEl.innerText || '0';
      var ddBadge = document.getElementById('posDropdownHoldCount');
      var topBadge = document.getElementById('posMenuBadgeCount');
      if (ddBadge) ddBadge.innerText = n;
      if (topBadge) {
        topBadge.innerText = n;
        topBadge.style.display = Number(n) > 0 ? 'inline-block' : 'none';
      }
    });
    holdObs.observe(holdEl, { childList: true, subtree: true, characterData: true });
  }

  // Tutup sheet HP otomatis jika struk selesai muncul
  var receiptModal = document.getElementById('posReceiptModal');
  if (receiptModal) {
    var recObs = new MutationObserver(() => {
      if (receiptModal.style.display !== 'none') {
        closePosMobilePaymentSheet();
      }
    });
    recObs.observe(receiptModal, { attributes: true, attributeFilter: ['style'] });
  }

  window.addEventListener('resize', applyPosResponsiveLayout);
  applyPosResponsiveLayout();
  loadPosQuickTapProducts();
}

function enhancePosPaymentPanel(rightCol) {
  if (document.getElementById('posMobileSheetHeader')) return;

  // Header khusus Bottom Sheet saat dibuka di HP
  var sheetHdr = document.createElement('div');
  sheetHdr.id = 'posMobileSheetHeader';
  sheetHdr.className = 'lg:hidden flex items-center justify-between border-b pb-2.5';
  sheetHdr.innerHTML = `
    <span class="font-black text-sm text-slate-800 flex items-center gap-1.5">
      <i class="fa-solid fa-wallet text-emerald-600"></i> Penyelesaian Pembayaran
    </span>
    <button type="button" onclick="closePosMobilePaymentSheet()"
      class="w-8 h-8 rounded-full bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-600 font-black">✕</button>
  `;
  rightCol.insertBefore(sheetHdr, rightCol.firstChild);

  // Tambahkan tombol pilihan cepat Metode Bayar (1-Tap Pill) di atas select asli
  var metodeSelect = document.getElementById('posMetodeBayarMain');
  if (metodeSelect && !document.getElementById('posMetodeQuickPills')) {
    var pillBar = document.createElement('div');
    pillBar.id = 'posMetodeQuickPills';
    pillBar.className = 'grid grid-cols-3 gap-1.5';
    pillBar.innerHTML = `
      <button type="button" onclick="pilihMetodeBayarQuick('Tunai')" data-m="Tunai"
        class="py-2 rounded-xl text-xs font-black bg-emerald-600 text-white shadow-2xs transition">💵 Tunai</button>
      <button type="button" onclick="pilihMetodeBayarQuick('QRIS')" data-m="QRIS"
        class="py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition">📱 QRIS</button>
      <button type="button" onclick="pilihMetodeBayarQuick('EDC BRI')" data-m="EDC BRI"
        class="py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition">💳 EDC BRI</button>
    `;
    var gridPelanggan = metodeSelect.closest('.grid');
    if (gridPelanggan) {
      gridPelanggan.parentNode.insertBefore(pillBar, gridPelanggan);
    }
  }
}

function pilihMetodeBayarQuick(metode) {
  var sel = document.getElementById('posMetodeBayarMain');
  if (sel) {
    sel.value = metode;
    if (typeof onMetodeBayarPOSChange === 'function') onMetodeBayarPOSChange();
  }
  document.querySelectorAll('#posMetodeQuickPills button').forEach(btn => {
    var active = btn.dataset.m === metode;
    btn.className = active
      ? 'py-2 rounded-xl text-xs font-black bg-emerald-600 text-white shadow-2xs transition'
      : 'py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
  });
}

// =========================================================================
// LAYOUT RESPONSIVE HP vs KOMPUTER
// =========================================================================
function applyPosResponsiveLayout() {
  var tabPos = document.getElementById('tab-pos-kasir');
  var rightCol = document.getElementById('posModernPaymentPanel');
  var stickyBar = document.getElementById('posMobileStickyPayBar');
  if (!tabPos || !rightCol) return;

  var isPosVisible = tabPos.style.display !== 'none';
  var isDesktop = window.innerWidth >= 1024;

  if (isDesktop) {
    window.posModernMobileSheetOpen = false;
    rightCol.style.display = 'block';
    rightCol.className = 'lg:col-span-5 bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3.5 sticky top-20';
    if (stickyBar) stickyBar.style.display = 'none';
  } else {
    if (stickyBar) stickyBar.style.display = isPosVisible && !window.posModernMobileSheetOpen ? 'block' : 'none';
    if (window.posModernMobileSheetOpen && isPosVisible) {
      rightCol.style.display = 'block';
      rightCol.className = 'fixed inset-x-0 bottom-0 z-[85] bg-white rounded-t-3xl border-t-2 border-emerald-500 shadow-[0_-20px_50px_rgba(15,23,42,0.45)] p-4 space-y-3 max-h-[88vh] overflow-y-auto';
    } else {
      rightCol.style.display = 'none';
    }
  }
}

function openPosMobilePaymentSheet() {
  window.posModernMobileSheetOpen = true;
  applyPosResponsiveLayout();
  var inpUang = document.getElementById('posUangDiterima');
  if (inpUang && document.getElementById('posWrapTunai')?.style.display !== 'none') {
    setTimeout(() => inpUang.focus(), 100);
  }
}

function closePosMobilePaymentSheet() {
  window.posModernMobileSheetOpen = false;
  applyPosResponsiveLayout();
}

function togglePosMenuDropdown(e) {
  if (e) e.stopPropagation();
  var dd = document.getElementById('posKasirMenuDropdown');
  if (dd) dd.style.display = dd.style.display === 'none' ? 'block' : 'none';
}

function closePosMenuDropdown() {
  var dd = document.getElementById('posKasirMenuDropdown');
  if (dd) dd.style.display = 'none';
}

// =========================================================================
// SINKRONISASI KARTU KERANJANG HP DARI TABEL DESKTOP (TANPA GESER SAMPING)
// =========================================================================
function syncPosMobileCardsFromTable() {
  var tbody = document.getElementById('posCartTableBody');
  var container = document.getElementById('posMobileCartCards');
  if (!tbody || !container) return;

  var rows = Array.from(tbody.querySelectorAll('tr'));
  if (rows.length === 0 || (rows.length === 1 && rows[0].cells.length < 4)) {
    container.innerHTML = '<div class="py-8 text-center text-xs text-slate-400 font-semibold">Keranjang kosong. Scan atau ketuk produk di atas.</div>';
    return;
  }

  container.innerHTML = '';
  rows.forEach((tr) => {
    if (tr.cells.length < 4) return;
    var namaHtml = tr.cells[0].innerHTML;
    var hargaTxt = tr.cells[1].innerText.trim();
    var subtotalTxt = tr.cells[3].innerText.trim();

    var qtyCell = tr.cells[2];
    var qtyButtons = qtyCell.querySelectorAll('button');
    var qtyInput = qtyCell.querySelector('input');
    var qtyVal = qtyInput ? qtyInput.value : (qtyCell.innerText.replace(/[^\d]/g, '') || '1');
    var delBtn = tr.cells[4] ? tr.cells[4].querySelector('button') : null;

    var card = document.createElement('div');
    card.className = 'p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2.5';
    card.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="text-xs font-black text-slate-800 leading-snug">${namaHtml}</div>
        <div class="text-[11px] text-slate-500 mt-0.5">${hargaTxt} • <b class="text-emerald-700 font-mono">${subtotalTxt}</b></div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" data-act="minus" class="w-8 h-8 rounded-xl bg-white border border-slate-300 font-black text-slate-700 active:scale-90">-</button>
        <span class="w-7 text-center font-black text-xs text-slate-900">${qtyVal}</span>
        <button type="button" data-act="plus" class="w-8 h-8 rounded-xl bg-emerald-600 text-white font-black active:scale-90">+</button>
        <button type="button" data-act="del" class="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 ml-1 active:scale-90">
          <i class="fa-solid fa-trash-can text-xs"></i>
        </button>
      </div>
    `;

    card.querySelector('[data-act="minus"]').onclick = () => {
      if (qtyButtons[0]) qtyButtons[0].click();
    };
    card.querySelector('[data-act="plus"]').onclick = () => {
      if (qtyButtons[1]) qtyButtons[1].click();
    };
    card.querySelector('[data-act="del"]').onclick = () => {
      if (delBtn) delBtn.click();
    };

    container.appendChild(card);
  });
}

function syncPosStickyTotals() {
  var totTxt = document.getElementById('posGrandTotalDisplay')?.innerText || 'Rp 0';
  var qtyTxt = document.getElementById('posTotalQty')?.innerText || '0';
  var stTot = document.getElementById('posMobileStickyTotal');
  var stQty = document.getElementById('posMobileStickyQty');
  if (stTot) stTot.innerText = totTxt;
  if (stQty) stQty.innerText = qtyTxt;
}

// =========================================================================
// RAK PRODUK CEPAT (QUICK TAP) UNTUK BARANG TANPA BARCODE
// =========================================================================
async function loadPosQuickTapProducts() {
  var grid = document.getElementById('posQuickTapGrid');
  if (!grid) return;

  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var unitBadge = document.getElementById('posShiftUnitBadge')?.innerText?.trim();
  var unit = (unitBadge && unitBadge !== '-' && unitBadge !== 'ALL') ? unitBadge : (u?.im || 'Banin');

  try {
    let q = supaClient
      .from('master_barang')
      .select('id, barcode, nama, kategori, harga_jual, qty, im')
      .gt('qty', 0)
      .order('nama', { ascending: true })
      .limit(120);

    if (unit && unit !== 'Gudang Pusat') {
      q = q.eq('im', unit);
    }

    const { data, error } = await q;
    if (!error && Array.isArray(data)) {
      window.posModernQuickItems = data;
      renderPosQuickTapGrid();
    }
  } catch (e) { /* abaikan jika offline */ }
}

function setPosQuickCategory(cat) {
  window.posModernQuickCat = cat;
  document.querySelectorAll('#posQuickCatPills button').forEach(btn => {
    var active = btn.dataset.qcat === cat;
    btn.className = active
      ? 'px-2.5 py-1 rounded-lg font-black bg-emerald-600 text-white shrink-0'
      : 'px-2.5 py-1 rounded-lg font-bold bg-white border text-slate-600 shrink-0';
  });
  renderPosQuickTapGrid();
}

function togglePosQuickShelfGrid() {
  var grid = document.getElementById('posQuickTapGrid');
  var btn = document.getElementById('btnTogglePosQuickShelf');
  if (!grid) return;
  var hide = grid.style.display !== 'none';
  grid.style.display = hide ? 'none' : 'grid';
  if (btn) btn.innerText = hide ? 'Tampilkan Produk' : 'Sembunyikan';
}

function renderPosQuickTapGrid() {
  var grid = document.getElementById('posQuickTapGrid');
  if (!grid) return;

  var cat = window.posModernQuickCat;
  var list = window.posModernQuickItems.filter(it => {
    if (cat === 'ALL') return true;
    return String(it.kategori || '').toLowerCase().includes(cat.toLowerCase());
  }).slice(0, 24);

  if (list.length === 0) {
    grid.innerHTML = '<div class="col-span-full py-3 text-center text-[11px] text-slate-400">Tidak ada stok pada kategori ini.</div>';
    return;
  }

  grid.innerHTML = list.map((it, i) => `
    <button type="button" onclick="tapQuickProductPOS('${String(it.barcode || it.nama).replace(/'/g, "\\'")}')"
      class="p-2 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-400 rounded-xl text-left transition active:scale-95 flex flex-col justify-between">
      <div class="text-[11px] font-bold text-slate-800 line-clamp-1">${it.nama}</div>
      <div class="flex items-center justify-between mt-1">
        <span class="text-[10px] font-mono font-black text-emerald-700">Rp ${Number(it.harga_jual || 0).toLocaleString('id-ID')}</span>
        <span class="text-[9px] text-slate-400">Stok ${it.qty}</span>
      </div>
    </button>
  `).join('');
}

function tapQuickProductPOS(keyword) {
  var inp = document.getElementById('posScanInput');
  if (!inp) return;
  inp.value = keyword;
  if (typeof cariBarangPOS === 'function') {
    cariBarangPOS({ key: 'Enter', preventDefault: function () {} });
  }
}

// Hook saat membuka tab POS agar layout & produk cepat langsung diperbarui
(function hookSwitchTabForModernPOS() {
  var origSwitch = window.switchTab;
  if (typeof origSwitch === 'function' && !origSwitch._modernPosWrapped) {
    window.switchTab = function (tabName) {
      origSwitch.apply(this, arguments);
      if (tabName === 'pos-kasir') {
        initModernResponsivePOS();
        applyPosResponsiveLayout();
        loadPosQuickTapProducts();
      } else {
        var stickyBar = document.getElementById('posMobileStickyPayBar');
        if (stickyBar) stickyBar.style.display = 'none';
      }
    };
    window.switchTab._modernPosWrapped = true;
  }
})();

window.addEventListener('DOMContentLoaded', initModernResponsivePOS);
window.addEventListener('load', initModernResponsivePOS);

// =========================================================================
// PERBAIKAN PENCARIAN STOCK OPNAME (LANGSUNG KE SUPABASE, BEBAS LIMIT 1000)
// =========================================================================
window.cariBarangSO = async function (e) {
  if (e && e.key && e.key !== 'Enter') return;
  if (e && typeof e.preventDefault === 'function') e.preventDefault();

  var inp = document.getElementById('soBarcode');
  var namaEl = document.getElementById('soNamaBarang');
  var fisikEl = document.getElementById('soFisik');
  var unitEl = document.getElementById('soUnitToko');
  var rawQ = (inp?.value || '').trim();
  var unit = unitEl?.value || 'Banin';

  if (!rawQ) return;

  var cleanQ = rawQ.replace(/[\r\n\t]/g, '').trim();
  if (typeof showLoading === 'function') showLoading('Mencari barang di Master ' + unit + '...');

  try {
    // 1. Cek kecocokan exact barcode di unit terpilih
    var resExact = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', unit)
      .eq('barcode', cleanQ)
      .limit(20);

    var found = (!resExact.error && Array.isArray(resExact.data)) ? resExact.data : [];

    // 2. Jika tidak ketemu exact barcode, cari sebagian barcode & nama barang (bebas limit 1.000)
    if (found.length === 0) {
      var [resByBc, resByName] = await Promise.all([
        supaClient
          .from('master_barang')
          .select('*')
          .eq('im', unit)
          .ilike('barcode', '%' + cleanQ + '%')
          .limit(30),
        supaClient
          .from('master_barang')
          .select('*')
          .eq('im', unit)
          .ilike('nama', '%' + cleanQ + '%')
          .order('nama', { ascending: true })
          .limit(50)
      ]);

      var mergedMap = {};
      [].concat(resByBc.data || [], resByName.data || []).forEach(function (it) {
        if (it && it.id && !mergedMap[it.id]) mergedMap[it.id] = it;
      });
      found = Object.values(mergedMap);
    }

    if (typeof hideLoading === 'function') hideLoading();

    // 3. Jika tetap 0 di unit terpilih, cek apakah barang sebenarnya ada di unit lain
    if (found.length === 0) {
      var [cekBcLain, cekNamaLain] = await Promise.all([
        supaClient.from('master_barang').select('im, nama, barcode').eq('barcode', cleanQ).limit(5),
        supaClient.from('master_barang').select('im, nama, barcode').ilike('nama', '%' + cleanQ + '%').limit(5)
      ]);

      var lain = [].concat(cekBcLain.data || [], cekNamaLain.data || []);
      if (lain.length > 0) {
        var daftarUnit = [...new Set(lain.map(x => x.im).filter(Boolean))].join(', ');
        if (typeof showToast === 'function') {
          showToast('Tidak ada di ' + unit + ', tetapi ditemukan di unit: ' + daftarUnit + '!', 'error');
        }
      } else if (typeof showToast === 'function') {
        showToast('Barang "' + cleanQ + '" tidak ada di Master ' + unit + '!', 'error');
      }

      window.currentItemSO = null;
      if (namaEl) namaEl.innerText = '-';
      return;
    }

    // 4. Jika tepat 1 barang ditemukan -> langsung pilih & fokus ke input Qty Fisik
    if (found.length === 1) {
      pilihItemHasilSO(found[0]);
      return;
    }

    // 5. Jika lebih dari 1 barang -> tampilkan modal pilihan
    var modal = document.getElementById('soPilihBarangModal');
    var listEl = document.getElementById('soPilihBarangList');
    if (!modal || !listEl) {
      pilihItemHasilSO(found[0]);
      return;
    }

    listEl.innerHTML = '';
    found.forEach(function (it) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w-full text-left p-3 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-400 rounded-2xl transition flex items-center justify-between gap-2';
      btn.innerHTML = `
        <div class="min-w-0">
          <div class="font-black text-xs text-slate-800 truncate"></div>
          <div class="text-[10px] font-mono text-slate-500 mt-0.5"></div>
        </div>
        <span class="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-black text-[10px] shrink-0">Pilih</span>
      `;
      btn.querySelector('.font-black').textContent = it.nama || '-';
      btn.querySelector('.font-mono').textContent = (it.barcode || 'Tanpa Barcode') + ' • ' + (it.im || unit);
      btn.onclick = function () {
        modal.classList.add('hidden');
        modal.style.display = 'none';
        pilihItemHasilSO(it);
      };
      listEl.appendChild(btn);
    });

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  } catch (err) {
    if (typeof hideLoading === 'function') hideLoading();
    if (typeof showToast === 'function') showToast('Gagal mencari barang: ' + err.message, 'error');
  }
};

function pilihItemHasilSO(item) {
  window.currentItemSO = item;
  var inp = document.getElementById('soBarcode');
  var namaEl = document.getElementById('soNamaBarang');
  var fisikEl = document.getElementById('soFisik');

  if (inp) inp.value = item.barcode || item.nama || '';
  if (namaEl) namaEl.innerText = item.nama || '-';
  if (fisikEl) {
    fisikEl.value = '';
    setTimeout(function () { fisikEl.focus(); }, 60);
  }
  if (typeof showToast === 'function') showToast('Barang ditemukan: ' + item.nama, 'success');
}

// =========================================================================
// TOMBOL SINKRON MASTER -> STOK KOMPUTER HASIL SO (KHUSUS STATUS PENDING)
// =========================================================================
function initTombolSinkronMasterSO() {
  var btnTerapkan = document.getElementById('btnSoTerapkan');
  if (!btnTerapkan || document.getElementById('btnSoSinkronMaster')) return;

  var btnSync = document.createElement('button');
  btnSync.type = 'button';
  btnSync.id = 'btnSoSinkronMaster';
  btnSync.onclick = sinkronMasterKeSOPending;
  btnSync.className = 'px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm';
  btnSync.innerHTML = '<i class="fa-solid fa-arrows-rotate"></i> <span>Sinkron Master</span>';
  btnTerapkan.parentNode.insertBefore(btnSync, btnTerapkan);

  function syncBtnVisibility() {
    var statusVal = document.getElementById('soFilterStatus')?.value || 'Pending';
    var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
    var roleLow = String(u?.role || '').toLowerCase();
    var boleh = roleLow.includes('admin') || roleLow.includes('kepala') || roleLow.includes('gudang') || roleLow.includes('keuangan');
    btnSync.style.display = (boleh && statusVal === 'Pending') ? 'inline-flex' : 'none';
  }

  var filterStatus = document.getElementById('soFilterStatus');
  if (filterStatus) filterStatus.addEventListener('change', syncBtnVisibility);
  var obs = new MutationObserver(syncBtnVisibility);
  obs.observe(btnTerapkan, { attributes: true, attributeFilter: ['style'] });
  syncBtnVisibility();
}

async function fetchAllRowsPaged(tableName, selectCols, eqCol, eqVal) {
  var all = [];
  var from = 0;
  var step = 1000;
  while (true) {
    var q = supaClient.from(tableName).select(selectCols).range(from, from + step - 1);
    if (eqCol && eqVal !== undefined && eqVal !== 'ALL') q = q.eq(eqCol, eqVal);
    var res = await q;
    if (res.error) throw res.error;
    var chunk = res.data || [];
    all = all.concat(chunk);
    if (chunk.length < step) break;
    from += step;
  }
  return all;
}

async function sinkronMasterKeSOPending() {
  var unitFilter = document.getElementById('soFilterUnit')?.value || 'ALL';
  var labelUnit = unitFilter === 'ALL' ? 'SEMUA UNIT' : unitFilter;

  if (!confirm('Sinkronkan Stok Komputer, Harga Beli, dan Nama dari Master Barang ke semua hasil SO berstatus PENDING untuk ' + labelUnit + '?\n\nPastikan tidak ada transaksi kasir berjalan agar tidak timbul selisih semu.')) {
    return;
  }

  if (typeof showLoading === 'function') showLoading('Menyinkronkan SO Pending dengan Master Barang...');
  try {
    var [pendingAll, masterAll] = await Promise.all([
      fetchAllRowsPaged('stock_opname', '*', 'status', 'Pending'),
      fetchAllRowsPaged('master_barang', 'id, im, barcode, nama, qty, harga_beli', 'im', unitFilter)
    ]);

    if (pendingAll.length === 0) {
      if (typeof hideLoading === 'function') hideLoading();
      return showToast('Tidak ada data SO berstatus Pending.', 'info');
    }

    var sample = pendingAll[0];
    var unitKey = 'unit_toko' in sample ? 'unit_toko' : ('im' in sample ? 'im' : null);
    var namaKey = 'nama_barang' in sample ? 'nama_barang' : ('nama' in sample ? 'nama' : null);
    var idBarangKey = 'barang_id' in sample ? 'barang_id' : ('master_id' in sample ? 'master_id' : ('item_id' in sample ? 'item_id' : null));

    var mbById = {};
    var mbByUnitBc = {};
    masterAll.forEach(function (m) {
      mbById[String(m.id)] = m;
      var k = String(m.im || '').trim().toLowerCase() + '|' + String(m.barcode || '').trim().toLowerCase();
      if (!String(m.barcode || '').trim()) return;
      if (mbByUnitBc[k]) mbByUnitBc[k] = '__DUP__';
      else mbByUnitBc[k] = m;
    });

    var pendingTarget = unitFilter === 'ALL' || !unitKey
      ? pendingAll
      : pendingAll.filter(function (r) {
          return String(r[unitKey] || '').trim().toLowerCase() === unitFilter.toLowerCase();
        });

    var updated = 0, skippedDup = 0, skippedMissing = 0;

    for (var i = 0; i < pendingTarget.length; i++) {
      var row = pendingTarget[i];
      var mb = (idBarangKey && row[idBarangKey]) ? mbById[String(row[idBarangKey])] : null;
      if (!mb) {
        var uVal = unitKey ? String(row[unitKey] || '').trim().toLowerCase() : '';
        var bVal = String(row.barcode || '').trim().toLowerCase();
        var lookup = mbByUnitBc[uVal + '|' + bVal];
        if (lookup === '__DUP__') { skippedDup++; continue; }
        mb = lookup || null;
      }
      if (!mb) { skippedMissing++; continue; }

      var newStok = Number(mb.qty) || 0;
      var newHpp = Number(mb.harga_beli) || 0;
      var newNama = String(mb.nama || '');
      var fisik = Number(row.stok_fisik) || 0;

      var adaBeda =
        (Number(row.stok_komputer) || 0) !== newStok ||
        Math.abs((Number(row.harga_beli) || 0) - newHpp) > 0.001 ||
        (namaKey && String(row[namaKey] || '') !== newNama);

      if (!adaBeda) continue;

      var basePayload = { stok_komputer: newStok, harga_beli: newHpp };
      if (namaKey) basePayload[namaKey] = newNama;

      var extPayload = Object.assign({}, basePayload);
      if ('selisih' in row) extPayload.selisih = fisik - newStok;
      if ('nilai_selisih' in row) extPayload.nilai_selisih = (fisik - newStok) * newHpp;
      if ('nilai' in row) extPayload.nilai = (fisik - newStok) * newHpp;

      var upd = await supaClient.from('stock_opname').update(extPayload).eq('id', row.id).eq('status', 'Pending');
      if (upd.error) {
        // Fallback jika kolom selisih/nilai bertipe generated column di Postgres
        var retry = await supaClient.from('stock_opname').update(basePayload).eq('id', row.id).eq('status', 'Pending');
        if (retry.error) throw retry.error;
      }
      updated++;
    }

    if (typeof hideLoading === 'function') hideLoading();
    if (typeof loadLaporanSO === 'function') loadLaporanSO();

    var msg = 'Sinkron selesai: ' + updated + ' barang diperbarui.';
    if (skippedDup > 0) msg += ' (' + skippedDup + ' dilewati: barcode ganda)';
    if (skippedMissing > 0) msg += ' (' + skippedMissing + ' tidak ketemu di Master)';
    if (typeof showToast === 'function') showToast(msg, updated > 0 ? 'success' : 'info');
  } catch (err) {
    if (typeof hideLoading === 'function') hideLoading();
    if (typeof showToast === 'function') showToast('Gagal sinkron: ' + err.message, 'error');
  }
}

window.addEventListener('DOMContentLoaded', initTombolSinkronMasterSO);
window.addEventListener('load', initTombolSinkronMasterSO);
