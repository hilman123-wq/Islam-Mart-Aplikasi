// =========================================================================
// MODUL STANDAR LAPORAN KEUANGAN RITEL MODERN (ALA ALFAMART / INDOMARET)
// 1. Laba Rugi Bertingkat + Rasio % Penjualan
// 2. Neraca (Laporan Posisi Keuangan)
// 3. Laporan Arus Kas
// 4. Analisa Umur Hutang Supplier (AP Aging)
// 5. Laporan Pengendalian Susut (Shrinkage) & Selisih Kas
// =========================================================================

window.lastStandarKeuReport = null;
window.activeStandarKeuView = 'pnl';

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
// 1. INJEKSI SUB-TAB KE-4 DI MENU KEUANGAN ("4. LAPORAN STANDAR RITEL")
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
            <i class="fa-solid fa-scale-balanced text-emerald-600"></i> Standar Laporan Keuangan Ritel Modern
          </h2>
          <p class="text-[11px] text-slate-500">Format PSAK Ritel Multi-Unit (COA Terstandar, Rasio Margin %, Neraca, Arus Kas & Audit Susut).</p>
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
          <button type="button" onclick="bukaModalSaldoAwalKeu()" class="px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-xl font-black flex items-center gap-1.5">
            <i class="fa-solid fa-sliders"></i> Saldo Awal
          </button>
          <button type="button" onclick="exportExcelStandarRitel()" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black flex items-center gap-1.5 shadow-xs">
            <i class="fa-solid fa-file-excel"></i> Excel 5-Sheet
          </button>
          <button type="button" onclick="cetakPaketKeuanganRitelA4()" class="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black flex items-center gap-1.5 shadow-xs">
            <i class="fa-solid fa-print"></i> Cetak A4
          </button>
        </div>
      </div>

      <!-- KPI RINGKASAN RITEL -->
      <div id="stdKeuKpiBar" class="grid grid-cols-2 lg:grid-cols-5 gap-2.5"></div>

      <!-- NAVIGASI 5 LAPORAN STANDAR -->
      <div class="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
        <button type="button" id="stdViewBtn_pnl" onclick="switchStandarKeuView('pnl')" class="px-3 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white">1. Laba Rugi (P&L + %)</button>
        <button type="button" id="stdViewBtn_neraca" onclick="switchStandarKeuView('neraca')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">2. Neraca (Posisi Keuangan)</button>
        <button type="button" id="stdViewBtn_cashflow" onclick="switchStandarKeuView('cashflow')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">3. Arus Kas</button>
        <button type="button" id="stdViewBtn_aging" onclick="switchStandarKeuView('aging')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">4. Umur Hutang Supplier</button>
        <button type="button" id="stdViewBtn_shrinkage" onclick="switchStandarKeuView('shrinkage')" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white">5. Audit Susut & Selisih</button>
      </div>

      <!-- AREA KONTEN LAPORAN -->
      <div id="stdKeuContentArea" class="overflow-x-auto"></div>
    </div>

    <!-- MODAL ATUR SALDO AWAL KAS, BANK & MODAL YAYASAN -->
    <div id="stdKeuSaldoModal" style="display:none;" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] items-center justify-center p-4">
      <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h3 class="font-black text-sm">Saldo Awal Kas, Bank & Modal Yayasan</h3>
            <p class="text-[11px] text-slate-300">Digunakan sebagai basis awal Laporan Neraca & Arus Kas.</p>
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
  ['pnl', 'neraca', 'cashflow', 'aging', 'shrinkage'].forEach(v => {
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
        .limit(3000);
      if (!error && Array.isArray(data)) return data;
    } catch (e) { /* lanjut kandidat tabel */ }
  }
  return [];
}

async function querySafeAll(tables) {
  for (var t of tables) {
    try {
      const { data, error } = await supaClient.from(t).select('*').limit(3000);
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
      supaClient.from('keuangan_saldo_awal').select('*').eq('periode', bulan).maybeSingle()
    ]);

    var matchUnit = (uVal) => {
      if (unitFilter === 'ALL') return true;
      return String(uVal || '').trim().toLowerCase() === unitFilter.toLowerCase();
    };

    // Map HPP master untuk fallback jika pos_transaksi belum menyimpan total_hpp
    var masterHppMap = {};
    allBarang.forEach(b => {
      if (b.barcode) masterHppMap[String(b.barcode).trim()] = Number(b.harga_beli) || 0;
      if (b.nama) masterHppMap['nm:' + String(b.nama).trim().toLowerCase()] = Number(b.harga_beli) || 0;
    });

    // A. PENJUALAN & HPP (4-1000 & 5-1000)
    var penjualanTunai = 0;
    var penjualanNonTunai = 0; // QRIS + EDC BRI
    var diskonPenjualan = 0;
    var totalHpp = 0;

    posRows.filter(r => matchUnit(r.unit_toko || r.im)).forEach(t => {
      var net = Number(t.total_belanja || t.total_nominal || t.total || 0);
      var disc = Number(t.diskon || t.total_diskon || 0);
      var metode = String(t.metode_bayar || 'Tunai').toLowerCase();

      diskonPenjualan += disc;
      if (metode.includes('tunai') || metode.includes('cash')) penjualanTunai += net;
      else penjualanNonTunai += net;

      var hppRow = Number(t.total_hpp || t.total_modal || 0);
      if (hppRow > 0) {
        totalHpp += hppRow;
      } else if (Array.isArray(t.items)) {
        t.items.forEach(it => {
          var q = Number(it.qty) || 0;
          var hb = Number(it.harga_beli) || masterHppMap[String(it.barcode || '').trim()] || masterHppMap['nm:' + String(it.nama || '').trim().toLowerCase()] || 0;
          totalHpp += q * hb;
        });
      }
    });

    var penjualanBersih = penjualanTunai + penjualanNonTunai;
    var penjualanBruto = penjualanBersih + diskonPenjualan;
    var labaKotor = penjualanBersih - totalHpp;

    // B. BEBAN OPERASIONAL PER KATEGORI COA (6-1000)
    var biayaByKat = {
      'Plastik & Kemasan': 0,
      'Listrik & Air': 0,
      'ATK & Struk': 0,
      'Transport & Belanja': 0,
      'Perawatan & Lainnya': 0
    };
    biayaRows.filter(r => matchUnit(r.unit_toko || r.im)).forEach(b => {
      var kat = b.kategori || 'Perawatan & Lainnya';
      if (biayaByKat[kat] === undefined) biayaByKat[kat] = 0;
      biayaByKat[kat] += Number(b.nominal) || 0;
    });
    var totalBebanOps = Object.values(biayaByKat).reduce((s, v) => s + v, 0);

    // C. SHRINKAGE & SELISIH KAS (7-1000)
    var rugiSO = 0;
    var lebihSO = 0;
    soRows.filter(s => matchUnit(s.unit_toko || s.im) && String(s.created_at || s.tanggal || '').startsWith(bulan)).forEach(s => {
      var selisihQty = (Number(s.stok_fisik) || 0) - (Number(s.stok_komputer) || 0);
      var hb = Number(s.harga_beli) || 0;
      if (selisihQty < 0) rugiSO += Math.abs(selisihQty) * hb;
      else if (selisihQty > 0) lebihSO += selisihQty * hb;
    });

    var rugiBadStock = 0;
    badStockRows.filter(r => matchUnit(r.unit_toko || r.im) && String(r.jenis || 'BAD_STOCK') === 'BAD_STOCK').forEach(r => {
      rugiBadStock += Number(r.total_nominal || ((Number(r.qty) || 0) * (Number(r.harga_beli) || 0))) || 0;
    });

    var selisihKasShift = 0; // negatif = kurang kas, positif = lebih kas
    shiftRows.filter(sh => matchUnit(sh.unit_toko || sh.im) && String(sh.waktu_tutup || sh.created_at || '').startsWith(bulan)).forEach(sh => {
      selisihKasShift += Number(sh.selisih || 0);
    });

    var totalShrinkageBeban = rugiSO + rugiBadStock + (selisihKasShift < 0 ? Math.abs(selisihKasShift) : 0);
    var totalPendapatanLain = lebihSO + (selisihKasShift > 0 ? selisihKasShift : 0);

    var labaOperasional = labaKotor - totalBebanOps;
    var labaBersih = labaOperasional - totalShrinkageBeban + totalPendapatanLain;

    // D. POSISI NERACA (ASET, KEWAJIBAN, EKUITAS)
    var persediaanAkhir = 0;
    allBarang.filter(b => matchUnit(b.im)).forEach(b => {
      persediaanAkhir += Math.max(0, Number(b.qty) || 0) * (Number(b.harga_beli) || 0);
    });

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

    // Pembelian bulan ini (Tunai vs Tempo)
    var belanjaTunai = 0;
    var belanjaTempoBaru = 0;
    fakturBulan.filter(f => matchUnit(f.unit_toko)).forEach(f => {
      if (String(f.status_bayar) === 'Tempo') belanjaTempoBaru += Number(f.total_nominal) || 0;
      else belanjaTunai += Number(f.total_nominal) || 0;
    });

    // Arus Kas Periode Berjalan
    var arusKasMasukOperasi = penjualanTunai + penjualanNonTunai;
    var arusKasKeluarOperasi = belanjaTunai + totalBebanOps;
    var arusKasBersih = arusKasMasukOperasi - arusKasKeluarOperasi;

    var kasTunaiAkhir = kasAwal + penjualanTunai - belanjaTunai - totalBebanOps;
    var saldoBankAkhir = bankAwal + penjualanNonTunai;
    var totalAset = kasTunaiAkhir + saldoBankAkhir + persediaanAkhir + nilaiAsetTetap;

    // E. ANALISA UMUR HUTANG SUPPLIER (AP AGING)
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
    var totalKewajiban = totalHutangDagang;
    var penyesuaianEkuitas = totalAset - totalKewajiban - (modalYayasan + labaDitahan + labaBersih);
    var totalEkuitas = modalYayasan + labaDitahan + labaBersih + penyesuaianEkuitas;

    window.lastStandarKeuReport = {
      bulan,
      unitFilter,
      penjualanBruto,
      diskonPenjualan,
      penjualanTunai,
      penjualanNonTunai,
      penjualanBersih,
      totalHpp,
      labaKotor,
      biayaByKat,
      totalBebanOps,
      labaOperasional,
      rugiSO,
      rugiBadStock,
      selisihKasShift,
      totalShrinkageBeban,
      totalPendapatanLain,
      labaBersih,
      kasAwal,
      bankAwal,
      kasTunaiAkhir,
      saldoBankAkhir,
      persediaanAkhir,
      nilaiAsetTetap,
      totalAset,
      totalHutangDagang,
      totalKewajiban,
      modalYayasan,
      labaDitahan,
      penyesuaianEkuitas,
      totalEkuitas,
      belanjaTunai,
      belanjaTempoBaru,
      arusKasMasukOperasi,
      arusKasKeluarOperasi,
      arusKasBersih,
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

  var totalShrinkageNet = d.totalShrinkageBeban - d.totalPendapatanLain;
  bar.innerHTML = `
    <div class="p-3 rounded-2xl bg-slate-900 text-white">
      <div class="text-[10px] font-bold uppercase text-slate-400">Penjualan Bersih</div>
      <div class="text-base font-black font-mono mt-0.5">${fmtRpKeu(d.penjualanBersih)}</div>
      <div class="text-[10px] text-emerald-400 font-bold">100,00% Omzet</div>
    </div>
    <div class="p-3 rounded-2xl bg-blue-50 border border-blue-200">
      <div class="text-[10px] font-bold uppercase text-blue-700">Laba Kotor (Gross Margin)</div>
      <div class="text-base font-black font-mono text-blue-900 mt-0.5">${fmtRpKeu(d.labaKotor)}</div>
      <div class="text-[10px] text-blue-700 font-black">Rasio: ${fmtPctKeu(d.labaKotor, d.penjualanBersih)}</div>
    </div>
    <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200">
      <div class="text-[10px] font-bold uppercase text-amber-700">Beban Operasional</div>
      <div class="text-base font-black font-mono text-amber-900 mt-0.5">${fmtRpKeu(d.totalBebanOps)}</div>
      <div class="text-[10px] text-amber-700 font-black">OpEx: ${fmtPctKeu(d.totalBebanOps, d.penjualanBersih)}</div>
    </div>
    <div class="p-3 rounded-2xl bg-rose-50 border border-rose-200">
      <div class="text-[10px] font-bold uppercase text-rose-700">Susut & Selisih (Shrinkage)</div>
      <div class="text-base font-black font-mono text-rose-800 mt-0.5">${fmtRpKeu(totalShrinkageNet)}</div>
      <div class="text-[10px] text-rose-700 font-black">Rasio: ${fmtPctKeu(totalShrinkageNet, d.penjualanBersih)}</div>
    </div>
    <div class="p-3 rounded-2xl bg-emerald-600 text-white col-span-2 lg:col-span-1">
      <div class="text-[10px] font-bold uppercase text-emerald-100">Laba Bersih Usaha</div>
      <div class="text-base font-black font-mono mt-0.5">${fmtRpKeu(d.labaBersih)}</div>
      <div class="text-[10px] text-emerald-100 font-black">Net Margin: ${fmtPctKeu(d.labaBersih, d.penjualanBersih)}</div>
    </div>
  `;
}

function renderStandarKeuView() {
  var d = window.lastStandarKeuReport;
  var area = document.getElementById('stdKeuContentArea');
  if (!d || !area) return;

  var v = window.activeStandarKeuView;

  // 1. LABA RUGI BERTINGKAT (MULTI-STEP P&L + % RASIO)
  if (v === 'pnl') {
    var katRows = Object.entries(d.biayaByKat).map(([k, nom]) => `
      <tr>
        <td class="py-2 px-3 pl-7 text-slate-600">6-1000 • Beban ${k}</td>
        <td class="py-2 px-3 text-right font-mono">${fmtRpKeu(nom)}</td>
        <td class="py-2 px-3 text-right font-mono text-slate-500">${fmtPctKeu(nom, d.penjualanBersih)}</td>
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
          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">4-1000 • PENDAPATAN USAHA RITEL</td></tr>
          <tr><td class="py-2 px-3 pl-7">Penjualan POS Tunai (Cash)</td><td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.penjualanTunai)}</td><td class="py-2 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.penjualanTunai, d.penjualanBersih)}</td></tr>
          <tr><td class="py-2 px-3 pl-7">Penjualan POS Non-Tunai (QRIS & EDC BRI)</td><td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.penjualanNonTunai)}</td><td class="py-2 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.penjualanNonTunai, d.penjualanBersih)}</td></tr>
          <tr class="bg-emerald-50/70 font-black text-emerald-900">
            <td class="py-2.5 px-3">TOTAL PENJUALAN BERSIH (NET SALES)</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.penjualanBersih)}</td>
            <td class="py-2.5 px-3 text-right font-mono">100,00%</td>
          </tr>

          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">5-1000 • HARGA POKOK PENJUALAN (COGS)</td></tr>
          <tr><td class="py-2 px-3 pl-7">Harga Pokok Barang Terjual</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.totalHpp)}</td><td class="py-2 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.totalHpp, d.penjualanBersih)}</td></tr>
          <tr class="bg-blue-50 font-black text-blue-900">
            <td class="py-2.5 px-3">LABA KOTOR (GROSS PROFIT)</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.labaKotor)}</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.labaKotor, d.penjualanBersih)}</td>
          </tr>

          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">6-1000 • BEBAN OPERASIONAL TOKO & GUDANG</td></tr>
          ${katRows}
          <tr class="bg-amber-50/70 font-black text-amber-900">
            <td class="py-2.5 px-3">TOTAL BEBAN OPERASIONAL (OPEX)</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(-d.totalBebanOps)}</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.totalBebanOps, d.penjualanBersih)}</td>
          </tr>

          <tr class="bg-slate-100 font-black text-slate-900">
            <td class="py-2.5 px-3">LABA OPERASIONAL SEBELUM SUSUT</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.labaOperasional)}</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.labaOperasional, d.penjualanBersih)}</td>
          </tr>

          <tr class="bg-slate-50 font-black text-slate-800"><td colspan="3" class="py-2 px-3">7-1000 • PENGENDALIAN SUSUT (SHRINKAGE) & SELISIH</td></tr>
          <tr><td class="py-2 px-3 pl-7">Kerugian Selisih Stock Opname</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.rugiSO)}</td><td class="py-2 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.rugiSO, d.penjualanBersih)}</td></tr>
          <tr><td class="py-2 px-3 pl-7">Kerugian Bad Stock / Expired (Afkir)</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.rugiBadStock)}</td><td class="py-2 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.rugiBadStock, d.penjualanBersih)}</td></tr>
          <tr><td class="py-2 px-3 pl-7">Selisih Kas Shift Kasir</td><td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.selisihKasShift)}</td><td class="py-2 px-3 text-right font-mono text-slate-500">${fmtPctKeu(d.selisihKasShift, d.penjualanBersih)}</td></tr>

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

  // 2. NERACA (BALANCE SHEET)
  if (v === 'neraca') {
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
            <tr><td class="py-2 px-3 pl-6">1-1300 • Persediaan Barang Dagang (Nilai Modal)</td><td class="py-2 px-3 text-right font-mono font-bold text-indigo-700">${fmtRpKeu(d.persediaanAkhir)}</td></tr>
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
              <td class="py-3 px-3 text-right font-mono">${fmtRpKeu(d.totalKewajiban + d.totalEkuitas)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  // 3. ARUS KAS (CASH FLOW)
  if (v === 'cashflow') {
    area.innerHTML = `
      <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
        <thead class="bg-teal-900 text-white text-[10px] uppercase">
          <tr><th class="py-2.5 px-3">Komponen Laporan Arus Kas (Metode Langsung)</th><th class="py-2.5 px-3 text-right w-48">Nominal (Rp)</th></tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr class="bg-slate-50 font-black"><td colspan="2" class="py-2 px-3">A. ARUS KAS DARI AKTIVITAS OPERASI</td></tr>
          <tr><td class="py-2 px-3 pl-6">Penerimaan Kas dari Penjualan POS Tunai</td><td class="py-2 px-3 text-right font-mono text-emerald-700">${fmtRpKeu(d.penjualanTunai)}</td></tr>
          <tr><td class="py-2 px-3 pl-6">Penerimaan Mutasi Bank dari QRIS & EDC BRI</td><td class="py-2 px-3 text-right font-mono text-emerald-700">${fmtRpKeu(d.penjualanNonTunai)}</td></tr>
          <tr><td class="py-2 px-3 pl-6">Pembayaran Belanja Kulakan Tunai ke Supplier</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.belanjaTunai)}</td></tr>
          <tr><td class="py-2 px-3 pl-6">Pembayaran Beban Operasional Toko & Gudang</td><td class="py-2 px-3 text-right font-mono text-rose-700">${fmtRpKeu(-d.totalBebanOps)}</td></tr>
          <tr class="bg-teal-50 font-black text-teal-950">
            <td class="py-2.5 px-3">Arus Kas Bersih dari Aktivitas Operasi</td>
            <td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.arusKasBersih)}</td>
          </tr>
          <tr class="bg-slate-50 font-black"><td colspan="2" class="py-2 px-3">B. REKONSILIASI SALDO KAS & BANK</td></tr>
          <tr><td class="py-2 px-3 pl-6">Saldo Awal Kas Tunai & Bank (${d.bulan})</td><td class="py-2 px-3 text-right font-mono">${fmtRpKeu(d.kasAwal + d.bankAwal)}</td></tr>
          <tr class="bg-teal-900 text-white font-black text-sm">
            <td class="py-3 px-3">SALDO AKHIR KAS & BANK</td>
            <td class="py-3 px-3 text-right font-mono">${fmtRpKeu(d.kasTunaiAkhir + d.saldoBankAkhir)}</td>
          </tr>
        </tbody>
      </table>
    `;
    return;
  }

  // 4. ANALISA UMUR HUTANG SUPPLIER (AP AGING)
  if (v === 'aging') {
    var rows = d.agingList.length === 0
      ? '<tr><td colspan="6" class="py-6 text-center text-slate-400">Tidak ada hutang supplier Tempo yang belum lunas.</td></tr>'
      : d.agingList.map(f => {
        var badge = f.lewatHari > 0
          ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">${f.bucket} (${f.lewatHari} hr)</span>`
          : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Belum Jatuh Tempo</span>`;
        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3 font-mono font-bold">${f.no_faktur}</td>
            <td class="py-2.5 px-3 font-black text-slate-800">${f.supplier}</td>
            <td class="py-2.5 px-3">${f.unit_toko}</td>
            <td class="py-2.5 px-3 text-center font-mono">${f.jatuh_tempo || '-'}</td>
            <td class="py-2.5 px-3 text-center">${badge}</td>
            <td class="py-2.5 px-3 text-right font-mono font-black text-rose-700">${fmtRpKeu(f.total_nominal)}</td>
          </tr>
        `;
      }).join('');

    area.innerHTML = `
      <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
        <thead class="bg-rose-900 text-white text-[10px] uppercase">
          <tr>
            <th class="py-2.5 px-3">No. Faktur</th>
            <th class="py-2.5 px-3">Supplier</th>
            <th class="py-2.5 px-3">Unit</th>
            <th class="py-2.5 px-3 text-center">Jatuh Tempo</th>
            <th class="py-2.5 px-3 text-center">Status Umur Hutang</th>
            <th class="py-2.5 px-3 text-right">Sisa Tagihan</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
        <tfoot class="bg-slate-100 font-black">
          <tr>
            <td colspan="5" class="py-2.5 px-3 text-right">TOTAL HUTANG USAHA SUPPLIER:</td>
            <td class="py-2.5 px-3 text-right font-mono text-rose-800">${fmtRpKeu(d.totalHutangDagang)}</td>
          </tr>
        </tfoot>
      </table>
    `;
    return;
  }

  // 5. AUDIT SUSUT (SHRINKAGE) & SELISIH KAS
  if (v === 'shrinkage') {
    var totalShrink = d.totalShrinkageBeban - d.totalPendapatanLain;
    var rasioShrink = d.penjualanBersih > 0 ? (totalShrink / d.penjualanBersih) * 100 : 0;
    var statusAudit = rasioShrink <= 0.5
      ? '<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-black">AMAN (≤ 0,50% Batas Ritel)</span>'
      : '<span class="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 font-black">WASPADA (> 0,50% Perlu Audit Stok/Kasir)</span>';

    area.innerHTML = `
      <div class="space-y-3">
        <div class="p-3.5 rounded-2xl bg-slate-50 border flex flex-wrap items-center justify-between gap-2">
          <div class="font-bold text-slate-700">Indikator Pengendalian Susut Ritel (Standar Maksimal 0,50% dari Omzet):</div>
          <div>${statusAudit}</div>
        </div>
        <table class="w-full text-left text-xs border rounded-2xl overflow-hidden">
          <thead class="bg-slate-800 text-white text-[10px] uppercase">
            <tr>
              <th class="py-2.5 px-3">Sumber Selisih / Kebocoran</th>
              <th class="py-2.5 px-3 text-right">Nilai Dampak (Rp)</th>
              <th class="py-2.5 px-3 text-right">% Terhadap Omzet</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr><td class="py-2.5 px-3">1. Selisih Kurang Stock Opname (Barang Hilang / Belum Tercatat)</td><td class="py-2.5 px-3 text-right font-mono text-rose-700">${fmtRpKeu(d.rugiSO)}</td><td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.rugiSO, d.penjualanBersih)}</td></tr>
            <tr><td class="py-2.5 px-3">2. Barang Rusak / Kadaluarsa (Bad Stock / Afkir)</td><td class="py-2.5 px-3 text-right font-mono text-rose-700">${fmtRpKeu(d.rugiBadStock)}</td><td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.rugiBadStock, d.penjualanBersih)}</td></tr>
            <tr><td class="py-2.5 px-3">3. Selisih Kas Tutup Shift Kasir (Minus = Kurang Setor)</td><td class="py-2.5 px-3 text-right font-mono">${fmtRpKeu(d.selisihKasShift)}</td><td class="py-2.5 px-3 text-right font-mono">${fmtPctKeu(d.selisihKasShift, d.penjualanBersih)}</td></tr>
            <tr class="bg-rose-50 font-black text-rose-900">
              <td class="py-3 px-3">TOTAL SUSUT & SELISIH BERSIH</td>
              <td class="py-3 px-3 text-right font-mono">${fmtRpKeu(totalShrink)}</td>
              <td class="py-3 px-3 text-right font-mono">${fmtPctKeu(totalShrink, d.penjualanBersih)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }
}

// =========================================================================
// 3. SIMPAN SALDO AWAL, CETAK A4 & EXPORT EXCEL 5-SHEET
// =========================================================================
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

  var win = window.open('', '_blank', 'width=960,height=740');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Laporan Keuangan Standar Ritel - ${d.bulan}</title>
      <style>
        @page { size: A4 portrait; margin: 13mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10.5px; color: #0f172a; }
        .hdr { border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; }
        h3 { font-size: 11.5px; margin: 14px 0 6px; text-transform: uppercase; background: #e2e8f0; padding: 4px 8px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
        th, td { border: 1px solid #475569; padding: 5px 7px; }
        th { background: #f1f5f9; font-size: 9.5px; text-transform: uppercase; }
        .r { text-align: right; font-family: monospace; }
        .b { font-weight: 800; background: #f8fafc; }
        .signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; text-align: center; margin-top: 26px; }
      </style>
    </head>
    <body>
      <div class="hdr">
        <div>
          <div style="font-size:15px;font-weight:900;">LAPORAN KEUANGAN STANDAR RITEL ISLAM MART</div>
          <div>Unit: <b>${d.unitFilter === 'ALL' ? 'Konsolidasi Seluruh Unit' : d.unitFilter}</b></div>
        </div>
        <div style="text-align:right;"><b>Periode: ${d.bulan}</b><br>Dicetak: ${new Date().toLocaleDateString('id-ID')}</div>
      </div>

      <h3>I. Laporan Laba Rugi (Income Statement)</h3>
      <table>
        <thead><tr><th>Keterangan Akun</th><th class="r">Nominal (Rp)</th><th class="r">% Omzet</th></tr></thead>
        <tbody>
          <tr><td>Penjualan POS Tunai</td><td class="r">${fmtRpKeu(d.penjualanTunai)}</td><td class="r">${fmtPctKeu(d.penjualanTunai, d.penjualanBersih)}</td></tr>
          <tr><td>Penjualan POS Non-Tunai (QRIS & EDC)</td><td class="r">${fmtRpKeu(d.penjualanNonTunai)}</td><td class="r">${fmtPctKeu(d.penjualanNonTunai, d.penjualanBersih)}</td></tr>
          <tr class="b"><td>Penjualan Bersih (Net Sales)</td><td class="r">${fmtRpKeu(d.penjualanBersih)}</td><td class="r">100,00%</td></tr>
          <tr><td>Harga Pokok Penjualan (HPP)</td><td class="r">${fmtRpKeu(-d.totalHpp)}</td><td class="r">${fmtPctKeu(d.totalHpp, d.penjualanBersih)}</td></tr>
          <tr class="b"><td>Laba Kotor (Gross Profit)</td><td class="r">${fmtRpKeu(d.labaKotor)}</td><td class="r">${fmtPctKeu(d.labaKotor, d.penjualanBersih)}</td></tr>
          <tr><td>Total Beban Operasional (OpEx)</td><td class="r">${fmtRpKeu(-d.totalBebanOps)}</td><td class="r">${fmtPctKeu(d.totalBebanOps, d.penjualanBersih)}</td></tr>
          <tr><td>Susut Stok (SO + Bad Stock) & Selisih Kas</td><td class="r">${fmtRpKeu(-(d.totalShrinkageBeban - d.totalPendapatanLain))}</td><td class="r">${fmtPctKeu(d.totalShrinkageBeban - d.totalPendapatanLain, d.penjualanBersih)}</td></tr>
          <tr class="b" style="background:#dcfce7;"><td>LABA BERSIH USAHA</td><td class="r">${fmtRpKeu(d.labaBersih)}</td><td class="r">${fmtPctKeu(d.labaBersih, d.penjualanBersih)}</td></tr>
        </tbody>
      </table>

      <h3>II. Laporan Posisi Keuangan (Neraca)</h3>
      <table>
        <thead><tr><th>Pos Aset</th><th class="r">Saldo (Rp)</th><th>Pos Kewajiban & Ekuitas</th><th class="r">Saldo (Rp)</th></tr></thead>
        <tbody>
          <tr><td>Kas Tunai & Laci</td><td class="r">${fmtRpKeu(d.kasTunaiAkhir)}</td><td>Hutang Usaha Supplier</td><td class="r">${fmtRpKeu(d.totalHutangDagang)}</td></tr>
          <tr><td>Rekening Bank</td><td class="r">${fmtRpKeu(d.saldoBankAkhir)}</td><td>Modal Yayasan</td><td class="r">${fmtRpKeu(d.modalYayasan)}</td></tr>
          <tr><td>Persediaan Barang Dagang</td><td class="r">${fmtRpKeu(d.persediaanAkhir)}</td><td>Laba Ditahan & Penyesuaian</td><td class="r">${fmtRpKeu(d.labaDitahan + d.penyesuaianEkuitas)}</td></tr>
          <tr><td>Aset Tetap & Inventaris</td><td class="r">${fmtRpKeu(d.nilaiAsetTetap)}</td><td>Laba Bulan Berjalan</td><td class="r">${fmtRpKeu(d.labaBersih)}</td></tr>
          <tr class="b"><td>TOTAL ASET</td><td class="r">${fmtRpKeu(d.totalAset)}</td><td>TOTAL KEWAJIBAN & EKUITAS</td><td class="r">${fmtRpKeu(d.totalKewajiban + d.totalEkuitas)}</td></tr>
        </tbody>
      </table>

      <div class="signs">
        <div>Disusun Oleh (Bag. Keuangan),<div style="height:48px;"></div><b>( ....................... )</b></div>
        <div>Diperiksa Oleh (Kepala Islam Mart),<div style="height:48px;"></div><b>( ....................... )</b></div>
        <div>Disetujui Oleh (Pimpinan Yayasan),<div style="height:48px;"></div><b>( ....................... )</b></div>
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
    { 'COA': '4-1100', 'Akun': 'Penjualan POS Tunai', 'Nominal (Rp)': d.penjualanTunai, '% Omzet': fmtPctKeu(d.penjualanTunai, d.penjualanBersih) },
    { 'COA': '4-1200', 'Akun': 'Penjualan POS Non-Tunai (QRIS/EDC)', 'Nominal (Rp)': d.penjualanNonTunai, '% Omzet': fmtPctKeu(d.penjualanNonTunai, d.penjualanBersih) },
    { 'COA': '4-1000', 'Akun': 'TOTAL PENJUALAN BERSIH', 'Nominal (Rp)': d.penjualanBersih, '% Omzet': '100,00%' },
    { 'COA': '5-1000', 'Akun': 'Harga Pokok Penjualan (HPP)', 'Nominal (Rp)': -d.totalHpp, '% Omzet': fmtPctKeu(d.totalHpp, d.penjualanBersih) },
    { 'COA': '', 'Akun': 'LABA KOTOR (GROSS PROFIT)', 'Nominal (Rp)': d.labaKotor, '% Omzet': fmtPctKeu(d.labaKotor, d.penjualanBersih) },
    ...Object.entries(d.biayaByKat).map(([k, v]) => ({ 'COA': '6-1000', 'Akun': 'Beban ' + k, 'Nominal (Rp)': -v, '% Omzet': fmtPctKeu(v, d.penjualanBersih) })),
    { 'COA': '7-1100', 'Akun': 'Kerugian Selisih Stock Opname', 'Nominal (Rp)': -d.rugiSO, '% Omzet': fmtPctKeu(d.rugiSO, d.penjualanBersih) },
    { 'COA': '7-1200', 'Akun': 'Kerugian Bad Stock / Expired', 'Nominal (Rp)': -d.rugiBadStock, '% Omzet': fmtPctKeu(d.rugiBadStock, d.penjualanBersih) },
    { 'COA': '7-1300', 'Akun': 'Selisih Kas Shift Kasir', 'Nominal (Rp)': d.selisihKasShift, '% Omzet': fmtPctKeu(d.selisihKasShift, d.penjualanBersih) },
    { 'COA': '', 'Akun': 'LABA BERSIH USAHA', 'Nominal (Rp)': d.labaBersih, '% Omzet': fmtPctKeu(d.labaBersih, d.penjualanBersih) }
  ];

  var sNeraca = [
    { 'Kelompok': 'ASET', 'Kode COA': '1-1100', 'Nama Akun': 'Kas Tunai & Laci Kasir', 'Saldo (Rp)': d.kasTunaiAkhir },
    { 'Kelompok': 'ASET', 'Kode COA': '1-1200', 'Nama Akun': 'Saldo Rekening Bank', 'Saldo (Rp)': d.saldoBankAkhir },
    { 'Kelompok': 'ASET', 'Kode COA': '1-1300', 'Nama Akun': 'Persediaan Barang Dagang', 'Saldo (Rp)': d.persediaanAkhir },
    { 'Kelompok': 'ASET', 'Kode COA': '1-2100', 'Nama Akun': 'Aset Tetap & Inventaris', 'Saldo (Rp)': d.nilaiAsetTetap },
    { 'Kelompok': 'TOTAL ASET', 'Kode COA': '', 'Nama Akun': 'TOTAL ASET', 'Saldo (Rp)': d.totalAset },
    { 'Kelompok': 'KEWAJIBAN', 'Kode COA': '2-1100', 'Nama Akun': 'Hutang Usaha Supplier (Tempo)', 'Saldo (Rp)': d.totalHutangDagang },
    { 'Kelompok': 'EKUITAS', 'Kode COA': '3-1100', 'Nama Akun': 'Modal Yayasan', 'Saldo (Rp)': d.modalYayasan },
    { 'Kelompok': 'EKUITAS', 'Kode COA': '3-1200', 'Nama Akun': 'Laba Ditahan', 'Saldo (Rp)': d.labaDitahan },
    { 'Kelompok': 'EKUITAS', 'Kode COA': '3-1300', 'Nama Akun': 'Laba Bersih Bulan Berjalan', 'Saldo (Rp)': d.labaBersih },
    { 'Kelompok': 'EKUITAS', 'Kode COA': '3-1900', 'Nama Akun': 'Saldo Penyeimbang Awal', 'Saldo (Rp)': d.penyesuaianEkuitas },
    { 'Kelompok': 'TOTAL PASIVA', 'Kode COA': '', 'Nama Akun': 'TOTAL KEWAJIBAN & EKUITAS', 'Saldo (Rp)': d.totalKewajiban + d.totalEkuitas }
  ];

  var sCashflow = [
    { 'Aktivitas': 'Operasi - Penerimaan POS Tunai', 'Nominal (Rp)': d.penjualanTunai },
    { 'Aktivitas': 'Operasi - Penerimaan QRIS & EDC', 'Nominal (Rp)': d.penjualanNonTunai },
    { 'Aktivitas': 'Operasi - Pembayaran Kulakan Tunai', 'Nominal (Rp)': -d.belanjaTunai },
    { 'Aktivitas': 'Operasi - Pembayaran Beban Operasional', 'Nominal (Rp)': -d.totalBebanOps },
    { 'Aktivitas': 'Arus Kas Bersih Operasi', 'Nominal (Rp)': d.arusKasBersih },
    { 'Aktivitas': 'Saldo Awal Kas & Bank', 'Nominal (Rp)': d.kasAwal + d.bankAwal },
    { 'Aktivitas': 'Saldo Akhir Kas & Bank', 'Nominal (Rp)': d.kasTunaiAkhir + d.saldoBankAkhir }
  ];

  var sAging = d.agingList.map(f => ({
    'No Faktur': f.no_faktur,
    'Supplier': f.supplier,
    'Unit': f.unit_toko,
    'Tanggal Faktur': f.tanggal,
    'Jatuh Tempo': f.jatuh_tempo || '-',
    'Lewat Hari': f.lewatHari,
    'Kategori Umur': f.bucket,
    'Nominal Tagihan (Rp)': Number(f.total_nominal) || 0
  }));

  var sShrinkage = [
    { 'Komponen': 'Selisih Kurang Stock Opname', 'Nominal (Rp)': d.rugiSO, '% Omzet': fmtPctKeu(d.rugiSO, d.penjualanBersih) },
    { 'Komponen': 'Kerugian Bad Stock / Expired', 'Nominal (Rp)': d.rugiBadStock, '% Omzet': fmtPctKeu(d.rugiBadStock, d.penjualanBersih) },
    { 'Komponen': 'Selisih Kas Shift Kasir', 'Nominal (Rp)': d.selisihKasShift, '% Omzet': fmtPctKeu(d.selisihKasShift, d.penjualanBersih) }
  ];

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sPnl), '1_Laba_Rugi');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sNeraca), '2_Neraca');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sCashflow), '3_Arus_Kas');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sAging.length ? sAging : [{ Info: 'Tidak ada hutang tempo' }]), '4_Umur_Hutang');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sShrinkage), '5_Audit_Susut');
  XLSX.writeFile(wb, `Laporan_Keuangan_Standar_IslamMart_${d.unitFilter}_${d.bulan}.xlsx`);
  showToast('Excel 5-Sheet Standar Ritel berhasil diunduh!', 'success');
}

window.addEventListener('DOMContentLoaded', initStandarKeuanganUI);
window.addEventListener('load', initStandarKeuanganUI);