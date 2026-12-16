// =========================================================================
// MODUL PELENGKAP STANDAR AKUNTANSI RITEL ISLAM MART:
// 1. Buku Mutasi Kas <-> Bank, Setoran Yayasan & Pelunasan Hutang Tempo
// 2. Tutup Buku Bulanan (Monthly Closing Snapshot + Auto Saldo Awal Bulan Depan)
// 3. Retur Penjualan / Pembatalan Struk Kasir POS (Potong Omzet + Kembali Stok)
// =========================================================================

window.cachedMutasiKasBank = [];
window.cachedClosingSnapshot = null;
window.posReturSelectedTrx = null;
window.posReturItemsDraft = [];

// =========================================================================
// 1. INJEKSI STATUS TUTUP BUKU & TAB "7. BUKU KAS & BANK" KE STANDAR RITEL
// =========================================================================
function initClosingDanKasBankUI() {
  var paneStd = document.getElementById('keuSubTabStandar');
  if (paneStd && !document.getElementById('stdViewBtn_kasbank')) {
    // Tambah tombol tab ke-7 "7. Buku Kas & Bank"
    var btnPenyesuaian = document.getElementById('stdViewBtn_penyesuaian');
    if (btnPenyesuaian && btnPenyesuaian.parentElement) {
      var btnKb = document.createElement('button');
      btnKb.type = 'button';
      btnKb.id = 'stdViewBtn_kasbank';
      btnKb.className = 'px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white';
      btnKb.innerText = '7. Buku Kas & Bank';
      btnKb.onclick = function () { switchStandarKeuView('kasbank'); };
      btnPenyesuaian.parentElement.appendChild(btnKb);
    }

    // Tambah Bar Status Tutup Buku & Tombol Mutasi Kas/Bank di atas KPI Bar
    var kpiBar = document.getElementById('stdKeuKpiBar');
    if (kpiBar && kpiBar.parentElement) {
      var statusBanner = document.createElement('div');
      statusBanner.id = 'stdKeuClosingBanner';
      statusBanner.className = 'p-3 rounded-2xl border bg-slate-50 border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs';
      statusBanner.innerHTML = '<span class="text-slate-500 font-semibold">Memeriksa status tutup buku periode...</span>';
      kpiBar.parentElement.insertBefore(statusBanner, kpiBar);
    }

    // Tambah Modal Input Mutasi Kas/Bank & Pelunasan Hutang Tempo
    var modalKb = document.createElement('div');
    modalKb.id = 'stdKeuKasBankModal';
    modalKb.style.display = 'none';
    modalKb.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[75] items-center justify-center p-4';
    modalKb.innerHTML = `
      <div class="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-4 bg-teal-900 text-white flex items-center justify-between">
          <div>
            <h3 class="font-black text-sm">Catat Mutasi Kas/Bank & Pelunasan Tempo</h3>
            <p class="text-[11px] text-teal-200">Menjaga saldo Kas Tunai, Bank & Hutang Supplier tetap akurat di Neraca.</p>
          </div>
          <button type="button" onclick="document.getElementById('stdKeuKasBankModal').style.display='none'" class="w-8 h-8 rounded-full bg-white/15 font-black">✕</button>
        </div>
        <form onsubmit="simpanMutasiKasBank(event)" class="p-5 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Tanggal *</label>
              <input type="date" id="kbTanggal" required class="w-full p-2.5 bg-slate-50 border rounded-xl font-bold">
            </div>
            <div>
              <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Unit Terkait *</label>
              <select id="kbUnitToko" required class="w-full p-2.5 bg-slate-50 border rounded-xl font-bold">
                <option value="ALL">Pusat / Konsolidasi</option>
                <option value="Banin">Toko IM Banin</option>
                <option value="Banat">Toko IM Banat</option>
                <option value="Kantin Daycare">Kantin Daycare</option>
                <option value="Gudang Pusat">Gudang Pusat (DC)</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Jenis Transaksi Kas / Bank *</label>
            <select id="kbJenisMutasi" onchange="onJenisMutasiKasBankChange()" required class="w-full p-2.5 bg-teal-50 border border-teal-300 rounded-xl font-black text-teal-950">
              <option value="SETOR_BANK">1. Setor Tunai Brankas → Rekening Bank (Kas -, Bank +)</option>
              <option value="TARIK_BANK">2. Tarik Tunai dari Bank → Kas Laci (Bank -, Kas +)</option>
              <option value="BAYAR_TEMPO_BANK">3. Pelunasan Faktur Tempo via Transfer Bank (Bank -, Hutang -)</option>
              <option value="BAYAR_TEMPO_KAS">4. Pelunasan Faktur Tempo via Kas Tunai (Kas -, Hutang -)</option>
              <option value="KOREKSI_BIAYA_BANK">5. Reklasifikasi Gaji/Biaya Dibayar Transfer Bank (Kas +, Bank -)</option>
              <option value="MODAL_MASUK_BANK">6. Tambahan Suntikan Modal Yayasan ke Bank (Bank +, Ekuitas +)</option>
              <option value="SETOR_YAYASAN_BANK">7. Penyerahan Hasil Usaha ke Yayasan dari Bank (Bank -, Ekuitas -)</option>
            </select>
          </div>

          <!-- Pilihan Faktur Tempo (muncul jika pilih Pelunasan Tempo) -->
          <div id="kbWrapFakturTempo" style="display:none;" class="p-3 bg-rose-50/70 border border-rose-200 rounded-2xl space-y-2">
            <label class="block font-bold text-rose-800 uppercase text-[10px]">Pilih Faktur Tempo yang Dibayar *</label>
            <select id="kbFakturSelect" onchange="onSelectFakturKasBank()" class="w-full p-2 bg-white border border-rose-300 rounded-xl font-bold text-slate-800">
              <option value="">-- Memuat daftar faktur tempo... --</option>
            </select>
          </div>

          <div>
            <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Nominal (Rp) *</label>
            <input type="number" id="kbNominal" min="1" required placeholder="0" class="w-full p-2.5 bg-slate-50 border rounded-xl font-mono font-black text-right text-base">
          </div>

          <div>
            <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Keterangan / No. Referensi Transfer</label>
            <input type="text" id="kbKeterangan" placeholder="Contoh: Setoran omzet pekan ke-2 ke BRI..." class="w-full p-2.5 bg-slate-50 border rounded-xl">
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="document.getElementById('stdKeuKasBankModal').style.display='none'" class="px-4 py-2 bg-slate-100 rounded-xl font-bold">Batal</button>
            <button type="submit" class="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-black">Simpan Transaksi</button>
          </div>
        </form>
      </div>
    `;
    paneStd.appendChild(modalKb);
  }

  // Sambungkan switchStandarKeuView agar mengenali 'kasbank'
  var origSwitchView = window.switchStandarKeuView;
  if (typeof origSwitchView === 'function' && !origSwitchView._kbWrapped) {
    window.switchStandarKeuView = function (viewName) {
      var btnKb = document.getElementById('stdViewBtn_kasbank');
      if (btnKb) {
        btnKb.className = (viewName === 'kasbank')
          ? 'px-3 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white shadow-2xs'
          : 'px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white';
      }
      if (viewName === 'kasbank') {
        window.activeStandarKeuView = 'kasbank';
        ['pnl', 'neraca', 'kategori', 'piutang', 'cashflow', 'penyesuaian'].forEach(v => {
          var b = document.getElementById('stdViewBtn_' + v);
          if (b) b.className = 'px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-white';
        });
        renderBukuKasBankView();
        return;
      }
      origSwitchView.apply(this, arguments);
    };
    window.switchStandarKeuView._kbWrapped = true;
  }

  // Bungkus loadStandarLaporanKeuangan agar memperhitungkan Mutasi Kas/Bank, Retur POS, dan Snapshot Tutup Buku
  var origLoadStd = window.loadStandarLaporanKeuangan;
  if (typeof origLoadStd === 'function' && !origLoadStd._closingWrapped) {
    window.loadStandarLaporanKeuangan = async function () {
      await origLoadStd.apply(this, arguments);
      await terapkanRekonsiliasiDanTutupBuku();
    };
    window.loadStandarLaporanKeuangan._closingWrapped = true;
  }

  // Suntik tombol "↩️ Retur / Batal Struk" di Header Kasir POS
  injectTombolReturPOS();
}

// =========================================================================
// 2. REKONSILIASI MUTASI KAS/BANK, RETUR POS & SNAPSHOT TUTUP BUKU
// =========================================================================
async function terapkanRekonsiliasiDanTutupBuku() {
  var d = window.lastStandarKeuReport;
  if (!d) return;

  var bulan = d.bulan;
  var unitFilter = d.unitFilter;
  var start = bulan + '-01';
  var parts = bulan.split('-');
  var lastDay = new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  var end = `${bulan}-${String(lastDay).padStart(2, '0')}`;

  try {
    const [resKb, resClosing, resReturPos] = await Promise.all([
      supaClient.from('keuangan_mutasi_kas_bank').select('*').gte('tanggal', start).lte('tanggal', end).order('tanggal', { ascending: false }),
      supaClient.from('keuangan_tutup_buku').select('*').eq('periode', bulan).maybeSingle(),
      supaClient.from('pos_retur').select('*').gte('tanggal', start).lte('tanggal', end)
    ]);

    var matchUnit = (uVal) => {
      if (unitFilter === 'ALL') return true;
      var uStr = String(uVal || '').trim().toLowerCase();
      return uStr === unitFilter.toLowerCase() || uStr === 'all';
    };

    window.cachedMutasiKasBank = (resKb.data || []).filter(x => matchUnit(x.unit_toko));
    window.cachedClosingSnapshot = resClosing.data || null;

    // Jika buku bulan ini sudah DITUTUP dan sedang melihat Konsolidasi, gunakan angka Snapshot Permanen
    if (window.cachedClosingSnapshot && window.cachedClosingSnapshot.status === 'CLOSED' && unitFilter === 'ALL') {
      var snap = window.cachedClosingSnapshot.snapshot_data;
      if (snap && snap.bulan === bulan) {
        window.lastStandarKeuReport = {
          ...d,
          ...snap,
          isClosedSnapshot: true
        };
        renderClosingBanner(true, window.cachedClosingSnapshot);
        if (typeof renderStandarKeuKpi === 'function') renderStandarKeuKpi();
        if (window.activeStandarKeuView === 'kasbank') renderBukuKasBankView();
        else if (typeof renderStandarKeuView === 'function') renderStandarKeuView();
        return;
      }
    }

    // Hitung dampak Mutasi Kas <-> Bank & Pelunasan Tempo terhadap saldo akhir bulan berjalan
    var deltaKas = 0;
    var deltaBank = 0;
    var deltaModal = 0;

    window.cachedMutasiKasBank.forEach(m => {
      var nom = Number(m.nominal) || 0;
      switch (m.jenis_mutasi) {
        case 'SETOR_BANK':
          deltaKas -= nom;
          deltaBank += nom;
          break;
        case 'TARIK_BANK':
          deltaBank -= nom;
          deltaKas += nom;
          break;
        case 'BAYAR_TEMPO_BANK':
          deltaBank -= nom;
          break;
        case 'BAYAR_TEMPO_KAS':
          deltaKas -= nom;
          break;
        case 'KOREKSI_BIAYA_BANK':
          deltaKas += nom;
          deltaBank -= nom;
          break;
        case 'MODAL_MASUK_BANK':
          deltaBank += nom;
          deltaModal += nom;
          break;
        case 'SETOR_YAYASAN_BANK':
          deltaBank -= nom;
          deltaModal -= nom;
          break;
      }
    });

    // Hitung dampak Retur Penjualan POS (mengurangi Penjualan Bersih & HPP)
    var returPosFiltered = (resReturPos.data || []).filter(r =>
      unitFilter === 'ALL' || String(r.unit_toko || '').toLowerCase() === unitFilter.toLowerCase()
    );
    var totalReturPosOmzet = returPosFiltered.reduce((s, r) => s + (Number(r.total_refund) || 0), 0);
    var totalReturPosHpp = returPosFiltered.reduce((s, r) => s + (Number(r.total_hpp_retur) || 0), 0);
    var totalReturPosTunai = returPosFiltered
      .filter(r => String(r.metode_refund || 'Tunai').toLowerCase().includes('tunai'))
      .reduce((s, r) => s + (Number(r.total_refund) || 0), 0);

    d.penjualanBersih = Math.max(0, d.penjualanBersih - totalReturPosOmzet);
    d.penjualanTunai = Math.max(0, d.penjualanTunai - totalReturPosTunai);
    d.totalHpp = Math.max(0, d.totalHpp - totalReturPosHpp);
    d.labaKotor = d.penjualanBersih - d.totalHpp;
    d.labaBersih = d.labaKotor - d.totalSeluruhBebanOps + d.penyesuaianPersediaanNet + d.selisihKasShift;

    d.kasTunaiAkhir = d.kasTunaiAkhir + deltaKas - totalReturPosTunai;
    d.saldoBankAkhir = d.saldoBankAkhir + deltaBank;
    d.modalYayasan = d.modalYayasan + deltaModal;
    d.totalAset = d.kasTunaiAkhir + d.saldoBankAkhir + d.persediaanAkhirTotal + d.totalPiutangKaryawanAktif + d.nilaiAsetTetap;
    d.penyesuaianEkuitas = d.totalAset - d.totalHutangDagang - (d.modalYayasan + d.labaDitahan + d.labaBersih);
    d.totalEkuitas = d.modalYayasan + d.labaDitahan + d.labaBersih + d.penyesuaianEkuitas;
    d.isClosedSnapshot = false;

    renderClosingBanner(false, window.cachedClosingSnapshot);
    if (typeof renderStandarKeuKpi === 'function') renderStandarKeuKpi();
    if (window.activeStandarKeuView === 'kasbank') renderBukuKasBankView();
    else if (typeof renderStandarKeuView === 'function') renderStandarKeuView();
  } catch (err) {
    console.warn('Rekonsiliasi kas/bank:', err.message);
  }
}

function renderClosingBanner(isClosed, snapRow) {
  var banner = document.getElementById('stdKeuClosingBanner');
  var d = window.lastStandarKeuReport;
  if (!banner || !d) return;

  if (isClosed && snapRow) {
    var tglTutup = snapRow.closed_at ? new Date(snapRow.closed_at).toLocaleDateString('id-ID') : '-';
    banner.className = 'p-3 rounded-2xl border bg-emerald-50 border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs';
    banner.innerHTML = `
      <div class="flex items-center gap-2 text-emerald-950 font-bold">
        <span class="px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-black">🔒 BUKU DITUTUP</span>
        <span>Periode <b>${d.bulan}</b> terkunci pada <b>${tglTutup}</b> oleh <b>${snapRow.closed_by || 'Admin'}</b> (Menampilkan angka Snapshot Persediaan & Neraca permanen).</span>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" onclick="bukaKunciTutupBuku('${d.bulan}')" class="px-3 py-1.5 bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 rounded-xl font-black text-[11px]">
          <i class="fa-solid fa-lock-open"></i> Buka Kunci (Revisi)
        </button>
      </div>
    `;
  } else {
    banner.className = 'p-3 rounded-2xl border bg-amber-50/70 border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs';
    banner.innerHTML = `
      <div class="flex items-center gap-2 text-amber-950 font-semibold">
        <span class="px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">🔓 PERIODE AKTIF</span>
        <span>Menampilkan data berjalan <b>${d.bulan}</b>. Lakukan <b>Tutup Buku</b> di akhir bulan untuk mengunci nilai persediaan & meneruskan saldo ke bulan berikutnya.</span>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" onclick="bukaModalKasBank()" class="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl font-black text-[11px]">
          + Mutasi Kas/Bank & Bayar Hutang
        </button>
        <button type="button" onclick="eksekusiTutupBukuBulanan()" class="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black text-[11px]">
          🔒 Tutup Buku ${d.bulan}
        </button>
      </div>
    `;
  }
}

function renderBukuKasBankView() {
  var d = window.lastStandarKeuReport;
  var area = document.getElementById('stdKeuContentArea');
  if (!d || !area) return;

  var labelJenis = {
    SETOR_BANK: 'Setor Tunai ke Bank',
    TARIK_BANK: 'Tarik Tunai dari Bank',
    BAYAR_TEMPO_BANK: 'Pelunasan Tempo (Bank)',
    BAYAR_TEMPO_KAS: 'Pelunasan Tempo (Kas Tunai)',
    KOREKSI_BIAYA_BANK: 'Reklasifikasi Biaya via Bank',
    MODAL_MASUK_BANK: 'Suntikan Modal Yayasan (Bank)',
    SETOR_YAYASAN_BANK: 'Setoran Laba ke Yayasan (Bank)'
  };

  var rows = window.cachedMutasiKasBank.length === 0
    ? '<tr><td colspan="6" class="py-6 text-center text-slate-400">Belum ada catatan mutasi Kas/Bank pada periode ini. Klik <b>+ Mutasi Kas/Bank & Bayar Hutang</b> untuk mencatat setoran bank atau pelunasan supplier.</td></tr>'
    : window.cachedMutasiKasBank.map(m => `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3 font-mono">${m.tanggal}</td>
        <td class="py-2.5 px-3 font-black text-slate-800">${labelJenis[m.jenis_mutasi] || m.jenis_mutasi}</td>
        <td class="py-2.5 px-3">${m.unit_toko === 'ALL' ? 'Pusat' : m.unit_toko}</td>
        <td class="py-2.5 px-3">${m.no_faktur_ref ? `<span class="px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-mono text-[10px] font-bold mr-1">${m.no_faktur_ref}</span>` : ''}${m.keterangan || '-'}</td>
        <td class="py-2.5 px-3 text-right font-mono font-black text-teal-800">${fmtRpKeu(m.nominal)}</td>
        <td class="py-2.5 px-3 text-center">
          <button type="button" onclick="hapusMutasiKasBank('${m.id}')" class="text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash-can"></i></button>
        </td>
      </tr>
    `).join('');

  area.innerHTML = `
    <div class="space-y-3">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
          <div class="text-[10px] font-bold uppercase text-emerald-700">Saldo Akhir Kas Tunai (1-1100)</div>
          <div class="text-lg font-black font-mono text-emerald-950 mt-0.5">${fmtRpKeu(d.kasTunaiAkhir)}</div>
        </div>
        <div class="p-3.5 rounded-2xl bg-blue-50 border border-blue-200">
          <div class="text-[10px] font-bold uppercase text-blue-700">Saldo Akhir Rekening Bank (1-1200)</div>
          <div class="text-lg font-black font-mono text-blue-950 mt-0.5">${fmtRpKeu(d.saldoBankAkhir)}</div>
        </div>
        <div class="p-3.5 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
          <div>
            <div class="text-[10px] font-bold uppercase text-slate-400">Total Likuiditas Kas & Bank</div>
            <div class="text-lg font-black font-mono mt-0.5">${fmtRpKeu(d.kasTunaiAkhir + d.saldoBankAkhir)}</div>
          </div>
          <button type="button" onclick="bukaModalKasBank()" class="px-3 py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 rounded-xl font-black text-xs">
            + Catat Mutasi
          </button>
        </div>
      </div>

      <table class="w-full text-left text-xs border rounded-2xl overflow-hidden min-w-[680px]">
        <thead class="bg-teal-950 text-white text-[10px] uppercase">
          <tr>
            <th class="py-2.5 px-3">Tanggal</th>
            <th class="py-2.5 px-3">Jenis Mutasi</th>
            <th class="py-2.5 px-3">Unit</th>
            <th class="py-2.5 px-3">Referensi Faktur & Keterangan</th>
            <th class="py-2.5 px-3 text-right">Nominal</th>
            <th class="py-2.5 px-3 text-center">Hapus</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rows}</tbody>
      </table>
    </div>
  `;
}

// =========================================================================
// 3. MODAL MUTASI KAS/BANK & PELUNASAN HUTANG TEMPO
// =========================================================================
async function bukaModalKasBank() {
  document.getElementById('kbTanggal').value = new Date().toISOString().split('T')[0];
  document.getElementById('kbNominal').value = '';
  document.getElementById('kbKeterangan').value = '';
  document.getElementById('kbJenisMutasi').value = 'SETOR_BANK';
  onJenisMutasiKasBankChange();

  var modal = document.getElementById('stdKeuKasBankModal');
  if (modal) modal.style.display = 'flex';

  // Muat daftar faktur tempo yang masih belum lunas
  const { data } = await supaClient
    .from('pembelian_faktur')
    .select('id, no_faktur, supplier, unit_toko, total_nominal, jatuh_tempo')
    .eq('status_bayar', 'Tempo')
    .gt('total_nominal', 0)
    .order('jatuh_tempo', { ascending: true });

  window._kbTempoList = data || [];
  var sel = document.getElementById('kbFakturSelect');
  if (sel) {
    sel.innerHTML = '<option value="">-- Pilih Faktur Tempo yang Dilunasi --</option>' +
      window._kbTempoList.map(f => `<option value="${f.id}">${f.no_faktur} • ${f.supplier} (${f.unit_toko}) — Tagihan: Rp ${Number(f.total_nominal).toLocaleString('id-ID')}</option>`).join('');
  }
}

function onJenisMutasiKasBankChange() {
  var jenis = document.getElementById('kbJenisMutasi')?.value || '';
  var wrapFk = document.getElementById('kbWrapFakturTempo');
  if (wrapFk) {
    wrapFk.style.display = (jenis === 'BAYAR_TEMPO_BANK' || jenis === 'BAYAR_TEMPO_KAS') ? 'block' : 'none';
  }
}

function onSelectFakturKasBank() {
  var fId = document.getElementById('kbFakturSelect')?.value;
  var fk = (window._kbTempoList || []).find(x => x.id === fId);
  if (fk) {
    document.getElementById('kbNominal').value = Number(fk.total_nominal) || 0;
    document.getElementById('kbUnitToko').value = fk.unit_toko || 'ALL';
    document.getElementById('kbKeterangan').value = `Pelunasan faktur ${fk.no_faktur} (${fk.supplier})`;
  }
}

async function simpanMutasiKasBank(e) {
  e.preventDefault();
  var jenis = document.getElementById('kbJenisMutasi').value;
  var nominal = Number(document.getElementById('kbNominal').value) || 0;
  var fakturId = null;
  var noFakturRef = '';

  if (jenis === 'BAYAR_TEMPO_BANK' || jenis === 'BAYAR_TEMPO_KAS') {
    fakturId = document.getElementById('kbFakturSelect').value;
    if (!fakturId) return showToast('Pilih faktur Tempo yang akan dilunasi!', 'error');
    var fk = (window._kbTempoList || []).find(x => x.id === fakturId);
    if (fk) {
      noFakturRef = fk.no_faktur;
      var sisa = Math.max(0, (Number(fk.total_nominal) || 0) - nominal);
      var updatePayload = sisa === 0
        ? { status_bayar: 'Lunas' }
        : { total_nominal: sisa, status_bayar: 'Tempo' };
      const { error: errFk } = await supaClient.from('pembelian_faktur').update(updatePayload).eq('id', fakturId);
      if (errFk) return showToast('Gagal memperbarui status faktur: ' + errFk.message, 'error');
    }
  }

  var payload = {
    tanggal: document.getElementById('kbTanggal').value,
    unit_toko: document.getElementById('kbUnitToko').value,
    jenis_mutasi: jenis,
    nominal: nominal,
    faktur_id: fakturId,
    no_faktur_ref: noFakturRef,
    keterangan: document.getElementById('kbKeterangan').value.trim(),
    petugas: currentUser ? currentUser.nama : 'Keuangan'
  };

  showLoading('Menyimpan mutasi kas/bank...');
  const { error } = await supaClient.from('keuangan_mutasi_kas_bank').insert([payload]);
  hideLoading();

  if (error) return showToast('Gagal menyimpan mutasi: ' + error.message, 'error');
  document.getElementById('stdKeuKasBankModal').style.display = 'none';
  showToast('Mutasi Kas/Bank berhasil dicatat!', 'success');
  loadStandarLaporanKeuangan();
}

async function hapusMutasiKasBank(id) {
  if (!confirm('Hapus catatan mutasi Kas/Bank ini?')) return;
  const { error } = await supaClient.from('keuangan_mutasi_kas_bank').delete().eq('id', id);
  if (error) return showToast('Gagal menghapus: ' + error.message, 'error');
  loadStandarLaporanKeuangan();
}

// =========================================================================
// 4. TUTUP BUKU BULANAN (MONTHLY CLOSING SNAPSHOT)
// =========================================================================
async function eksekusiTutupBukuBulanan() {
  var d = window.lastStandarKeuReport;
  if (!d) return;
  if (d.unitFilter !== 'ALL') {
    return showToast('Pilih "Konsolidasi Semua Unit" terlebih dahulu untuk melakukan Tutup Buku Bulanan.', 'error');
  }

  var msg = `Tutup Buku Periode ${d.bulan}?\n\n` +
    `• Persediaan Akhir Terkunci: ${fmtRpKeu(d.persediaanAkhirTotal)}\n` +
    `• Kas Tunai Akhir: ${fmtRpKeu(d.kasTunaiAkhir)}\n` +
    `• Saldo Bank Akhir: ${fmtRpKeu(d.saldoBankAkhir)}\n` +
    `• Laba Bersih Bulan Ini: ${fmtRpKeu(d.labaBersih)}\n\n` +
    `Angka Neraca & Persediaan bulan ${d.bulan} akan dikunci permanen dan saldo akhir otomatis diteruskan sebagai Saldo Awal bulan berikutnya.`;

  if (!confirm(msg)) return;

  showLoading('Mengunci laporan & meneruskan saldo ke bulan berikutnya...');
  try {
    var cleanSnapshot = JSON.parse(JSON.stringify(d));
    const { error } = await supaClient.from('keuangan_tutup_buku').upsert({
      periode: d.bulan,
      status: 'CLOSED',
      snapshot_data: cleanSnapshot,
      closed_by: currentUser ? currentUser.nama : 'Admin',
      closed_at: new Date().toISOString()
    }, { onConflict: 'periode' });

    if (error) throw error;

    // Hitung periode bulan berikutnya (YYYY-MM) dan teruskan saldo awal otomatis
    var [y, m] = d.bulan.split('-').map(Number);
    var nextDate = new Date(y, m, 1); // bulan m di JS adalah bulan berikutnya (0-indexed)
    var nextBulan = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;

    await supaClient.from('keuangan_saldo_awal').upsert({
      periode: nextBulan,
      kas_tunai: Math.max(0, Math.round(d.kasTunaiAkhir)),
      saldo_bank: Math.max(0, Math.round(d.saldoBankAkhir)),
      modal_yayasan: Math.max(0, Math.round(d.modalYayasan)),
      laba_ditahan: Math.round((Number(d.labaDitahan) || 0) + (Number(d.labaBersih) || 0)),
      catatan: `Saldo pindahan otomatis dari Tutup Buku ${d.bulan}`,
      updated_at: new Date().toISOString()
    }, { onConflict: 'periode' });

    hideLoading();
    showToast(`Tutup Buku ${d.bulan} selesai! Saldo awal ${nextBulan} otomatis terisi.`, 'success');
    loadStandarLaporanKeuangan();
  } catch (err) {
    hideLoading();
    showToast('Gagal tutup buku: ' + err.message, 'error');
  }
}

async function bukaKunciTutupBuku(bulan) {
  if (!confirm(`Buka kunci Tutup Buku periode ${bulan} untuk melakukan revisi data?`)) return;
  showLoading('Membuka kunci periode...');
  const { error } = await supaClient.from('keuangan_tutup_buku').delete().eq('periode', bulan);
  hideLoading();
  if (error) return showToast('Gagal membuka kunci: ' + error.message, 'error');
  showToast(`Kunci periode ${bulan} dibuka.`, 'info');
  loadStandarLaporanKeuangan();
}

// =========================================================================
// 5. RETUR PENJUALAN / BATAL STRUK KASIR POS
// =========================================================================
function injectTombolReturPOS() {
  var btnRiwayatShift = document.querySelector('#tab-pos-kasir button[onclick*="bukaRiwayatShiftPOS"]');
  if (btnRiwayatShift && btnRiwayatShift.parentElement && !document.getElementById('btnPosReturStruk')) {
    var btnRetur = document.createElement('button');
    btnRetur.type = 'button';
    btnRetur.id = 'btnPosReturStruk';
    btnRetur.className = 'px-3 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 rounded-xl text-xs font-black flex items-center gap-1.5 transition';
    btnRetur.innerHTML = '<i class="fa-solid fa-rotate-left"></i> <span>Retur / Batal Struk</span>';
    btnRetur.onclick = bukaModalReturPOS;
    btnRiwayatShift.parentElement.insertBefore(btnRetur, btnRiwayatShift);
  }

  if (!document.getElementById('posReturModal')) {
    var modal = document.createElement('div');
    modal.id = 'posReturModal';
    modal.style.display = 'none';
    modal.className = 'fixed inset-0 bg-slate-900/75 backdrop-blur-xs z-[85] items-center justify-center p-4';
    modal.innerHTML = `
      <div class="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        <div class="px-5 py-4 bg-rose-900 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 class="font-black text-sm">Retur Penjualan / Pembatalan Struk Kasir</h3>
            <p class="text-[11px] text-rose-200">Stok barang otomatis kembali ke rak & omzet penjualan dikoreksi.</p>
          </div>
          <button type="button" onclick="document.getElementById('posReturModal').style.display='none'" class="w-8 h-8 rounded-full bg-white/15 font-black">✕</button>
        </div>
        <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs flex-1">
          <div class="flex gap-2">
            <input type="text" id="posReturCariInput" onkeydown="if(event.key==='Enter'){event.preventDefault();cariTransaksiPosUntukRetur();}"
              placeholder="Ketik nomor struk atau nama pembeli (kosongkan lalu klik Cari untuk 15 transaksi terakhir)..."
              class="flex-1 p-2.5 bg-slate-50 border rounded-xl font-bold outline-none focus:border-rose-500">
            <button type="button" onclick="cariTransaksiPosUntukRetur()" class="px-4 py-2.5 bg-slate-800 text-white rounded-xl font-black">Cari Struk</button>
          </div>

          <div id="posReturListStruk" class="border rounded-2xl divide-y max-h-44 overflow-y-auto bg-slate-50"></div>

          <div id="posReturDetailWrap" style="display:none;" class="space-y-3 border-t pt-3">
            <div class="flex flex-wrap items-center justify-between gap-2 bg-rose-50 p-3 rounded-2xl border border-rose-200">
              <div id="posReturSelectedInfo" class="font-bold text-rose-950"></div>
              <select id="posReturMetodeRefund" class="p-2 bg-white border border-rose-300 rounded-xl font-black text-rose-900">
                <option value="Tunai">Kembalikan Uang Tunai (Laci)</option>
                <option value="Tukar Barang">Tukar Barang / Tanpa Uang Keluar</option>
              </select>
            </div>

            <div class="overflow-x-auto border rounded-2xl">
              <table class="w-full text-left">
                <thead class="bg-slate-100 text-[10px] uppercase">
                  <tr>
                    <th class="p-2">Nama Barang</th>
                    <th class="p-2 text-center">Qty Beli</th>
                    <th class="p-2 text-center">Qty Retur</th>
                    <th class="p-2 text-right">Harga</th>
                    <th class="p-2 text-right">Refund</th>
                  </tr>
                </thead>
                <tbody id="posReturItemsBody" class="divide-y"></tbody>
              </table>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <input type="text" id="posReturAlasan" placeholder="Alasan retur (Contoh: Salah ambil ukuran / barang ditukar) *"
                class="p-2.5 bg-slate-50 border rounded-xl font-semibold">
              <div class="text-right font-black text-sm text-rose-700">
                Total Refund: <span id="posReturTotalDisplay" class="font-mono">Rp 0</span>
              </div>
            </div>

            <div class="flex justify-end">
              <button type="button" onclick="prosesSimpanReturPOS()" class="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black shadow-xs">
                ✔ Konfirmasi Retur & Kembalikan Stok
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }
}

async function bukaModalReturPOS() {
  var modal = document.getElementById('posReturModal');
  if (modal) modal.style.display = 'flex';
  document.getElementById('posReturDetailWrap').style.display = 'none';
  await cariTransaksiPosUntukRetur();
}

async function cariTransaksiPosUntukRetur() {
  var q = (document.getElementById('posReturCariInput')?.value || '').trim().toLowerCase();
  var box = document.getElementById('posReturListStruk');
  if (!box) return;

  box.innerHTML = '<div class="p-4 text-center text-slate-400">Memuat riwayat struk POS...</div>';
  var rows = await querySafeAll(['pos_transaksi', 'transaksi_pos']);
  var filtered = rows
    .sort((a, b) => String(b.created_at || b.tanggal || '').localeCompare(String(a.created_at || a.tanggal || '')))
    .filter(r => {
      if (!q) return true;
      var noStruk = String(r.no_struk || r.kode_transaksi || r.id || '').toLowerCase();
      var nama = String(r.nama_pelanggan || '').toLowerCase();
      return noStruk.includes(q) || nama.includes(q);
    })
    .slice(0, 15);

  window._posTrxReturCandidates = filtered;
  if (filtered.length === 0) {
    box.innerHTML = '<div class="p-4 text-center text-slate-400">Transaksi tidak ditemukan.</div>';
    return;
  }

  box.innerHTML = filtered.map((r, idx) => {
    var noStruk = r.no_struk || r.kode_transaksi || String(r.id).slice(0, 8);
    var total = Number(r.total_belanja || r.total_nominal || r.total || 0);
    return `
      <div onclick="pilihStrukUntukRetur(${idx})" class="p-2.5 hover:bg-rose-50 cursor-pointer flex items-center justify-between gap-2 bg-white">
        <div>
          <div class="font-black text-slate-800">${noStruk} • <span class="text-emerald-700">${r.unit_toko || r.im || '-'}</span></div>
          <div class="text-[10px] text-slate-500">${r.tanggal || ''} • ${r.metode_bayar || 'Tunai'} • Pembeli: ${r.nama_pelanggan || 'Umum'}</div>
        </div>
        <div class="text-right">
          <div class="font-mono font-black text-slate-900">Rp ${total.toLocaleString('id-ID')}</div>
          <span class="text-[10px] font-bold text-rose-600">Pilih Retur →</span>
        </div>
      </div>
    `;
  }).join('');
}

function pilihStrukUntukRetur(idx) {
  var trx = (window._posTrxReturCandidates || [])[idx];
  if (!trx) return;
  window.posReturSelectedTrx = trx;

  var items = Array.isArray(trx.items) ? trx.items : [];
  if (items.length === 0) {
    return showToast('Struk lama ini tidak menyimpan rincian item sehingga tidak bisa diretur otomatis.', 'error');
  }

  window.posReturItemsDraft = items.map(it => ({
    barcode: it.barcode || '',
    nama: it.nama || it.nama_barang || '-',
    qty_beli: Number(it.qty) || 1,
    qty_retur: 0,
    harga_jual: Number(it.harga_jual || it.harga || 0),
    harga_beli: Number(it.harga_beli || 0)
  }));

  var noStruk = trx.no_struk || trx.kode_transaksi || String(trx.id).slice(0, 8);
  document.getElementById('posReturSelectedInfo').innerText = `Struk: ${noStruk} (${trx.unit_toko || trx.im || 'Banin'})`;
  document.getElementById('posReturDetailWrap').style.display = 'block';
  renderDraftReturPOS();
}

function updateQtyDraftReturPOS(idx, val) {
  var it = window.posReturItemsDraft[idx];
  if (!it) return;
  var n = parseInt(val, 10) || 0;
  it.qty_retur = Math.max(0, Math.min(it.qty_beli, n));
  renderDraftReturPOS();
}

function renderDraftReturPOS() {
  var tb = document.getElementById('posReturItemsBody');
  var totalEl = document.getElementById('posReturTotalDisplay');
  if (!tb) return;

  var totalRefund = window.posReturItemsDraft.reduce((s, x) => s + (x.qty_retur * x.harga_jual), 0);
  if (totalEl) totalEl.innerText = 'Rp ' + totalRefund.toLocaleString('id-ID');

  tb.innerHTML = window.posReturItemsDraft.map((it, idx) => `
    <tr>
      <td class="p-2 font-bold text-slate-800">${it.nama}</td>
      <td class="p-2 text-center font-bold">${it.qty_beli}</td>
      <td class="p-2 text-center">
        <input type="number" min="0" max="${it.qty_beli}" value="${it.qty_retur}" onchange="updateQtyDraftReturPOS(${idx}, this.value)"
          class="w-16 p-1 bg-rose-50 border border-rose-300 rounded-lg text-center font-black">
      </td>
      <td class="p-2 text-right font-mono">Rp ${it.harga_jual.toLocaleString('id-ID')}</td>
      <td class="p-2 text-right font-mono font-black text-rose-700">Rp ${(it.qty_retur * it.harga_jual).toLocaleString('id-ID')}</td>
    </tr>
  `).join('');
}

async function prosesSimpanReturPOS() {
  var trx = window.posReturSelectedTrx;
  if (!trx) return;
  var itemsRetur = window.posReturItemsDraft.filter(x => x.qty_retur > 0);
  if (itemsRetur.length === 0) return showToast('Isi minimal 1 barang dengan Qty Retur > 0!', 'error');

  var alasan = document.getElementById('posReturAlasan').value.trim();
  if (!alasan) return showToast('Alasan retur wajib diisi!', 'error');

  var unitToko = trx.unit_toko || trx.im || 'Banin';
  var metodeRefund = document.getElementById('posReturMetodeRefund').value;
  var totalRefund = itemsRetur.reduce((s, x) => s + (x.qty_retur * x.harga_jual), 0);
  var totalHppRetur = itemsRetur.reduce((s, x) => s + (x.qty_retur * x.harga_beli), 0);
  var noReturPos = 'RPOS-' + Date.now().toString().slice(-6);
  var noStruk = trx.no_struk || trx.kode_transaksi || String(trx.id).slice(0, 8);

  if (!confirm(`Proses Retur Penjualan ${noReturPos} senilai Rp ${totalRefund.toLocaleString('id-ID')}?\nStok barang akan otomatis dikembalikan ke ${unitToko}.`)) return;

  showLoading('Memproses retur penjualan & mengembalikan stok...');
  try {
    // 1. Kembalikan stok ke master_barang unit terkait
    for (var it of itemsRetur) {
      let query = supaClient.from('master_barang').select('id, qty, barcode').eq('im', unitToko);
      if (it.barcode) query = query.eq('barcode', it.barcode);
      else query = query.ilike('nama', it.nama);

      const { data: found } = await query.limit(1);
      if (found && found.length > 0) {
        var stokBaru = (Number(found[0].qty) || 0) + it.qty_retur;
        await supaClient.from('master_barang').update({ qty: stokBaru }).eq('id', found[0].id);

        if (typeof catatKartuStok === 'function') {
          await catatKartuStok({
            unit_toko: unitToko,
            barcode: it.barcode,
            nama_barang: it.nama,
            jenis_mutasi: 'RETUR PENJUALAN',
            qty_perubahan: it.qty_retur,
            stok_akhir: stokBaru,
            referensi: `${noReturPos} (Struk ${noStruk})`
          });
        }
      }
    }

    // 2. Simpan catatan retur ke pos_retur
    const { error } = await supaClient.from('pos_retur').insert([{
      no_retur_pos: noReturPos,
      tanggal: new Date().toISOString().split('T')[0],
      unit_toko: unitToko,
      transaksi_id: String(trx.id || ''),
      no_struk_ref: noStruk,
      metode_refund: metodeRefund,
      total_refund: totalRefund,
      total_hpp_retur: totalHppRetur,
      items: itemsRetur,
      alasan: alasan,
      petugas: currentUser ? currentUser.nama : 'Kasir'
    }]);
    if (error) throw error;

    hideLoading();
    window.isMasterLoaded = false;
    document.getElementById('posReturModal').style.display = 'none';
    showToast(`Retur ${noReturPos} berhasil! Stok & laporan penjualan otomatis disesuaikan.`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal memproses retur POS: ' + err.message, 'error');
  }
}

window.addEventListener('DOMContentLoaded', initClosingDanKasBankUI);
window.addEventListener('load', initClosingDanKasBankUI);