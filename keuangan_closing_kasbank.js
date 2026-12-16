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