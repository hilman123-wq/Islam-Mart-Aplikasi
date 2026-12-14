// =========================================================================
// MODUL TATA KELOLA: RBAC ROLE GUARD, RETUR SUPPLIER & KONSOLIDASI PIMPINAN
// =========================================================================

window.rtrSupCart = [];
window.cachedRtrSupList = [];
window.cachedTempoFakturList = [];
window.lastKonsolidasiData = null;

// =========================================================================
// 1. KONTROL HAK AKSES PER ROLE (RBAC)
// =========================================================================
function getRoleProfile() {
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var role = String(u?.role || '').trim();
  var roleLow = role.toLowerCase();
  var im = String(u?.im || '').trim();

  var isSuperAdmin = ['admin', 'administrator', 'kepala islam mart', 'kepala administrasi', 'kepala toko'].some(r => roleLow.includes(r));
  var isGudangDC = roleLow.includes('gudang pusat') || (roleLow.includes('gudang') && im.toLowerCase() === 'gudang pusat');
  var isKeuangan = roleLow.includes('keuangan');
  var isGudangCabang = !isSuperAdmin && !isGudangDC && roleLow.includes('gudang');
  var isKasirOperasional = !isSuperAdmin && !isGudangDC && !isKeuangan && !isGudangCabang && role !== '';

  var unitAssigned = '';
  if (roleLow.includes('banin') || im.toLowerCase() === 'banin') unitAssigned = 'Banin';
  else if (roleLow.includes('banat') || im.toLowerCase() === 'banat') unitAssigned = 'Banat';
  else if (roleLow.includes('daycare') || im.toLowerCase().includes('daycare')) unitAssigned = 'Kantin Daycare';
  else if (isGudangDC) unitAssigned = 'Gudang Pusat';

  return {
    user: u,
    role: role,
    isSuperAdmin,
    isGudangDC,
    isKeuangan,
    isGudangCabang,
    isKasirOperasional,
    unitAssigned
  };
}

function bolehAksesPusatDC() {
  var p = getRoleProfile();
  return Boolean(p.user && (p.isSuperAdmin || p.isGudangDC));
}

function terapkanHakAksesRole() {
  var p = getRoleProfile();
  if (!p.user) return;

  // A. Kunci pilihan unit untuk staf cabang / kasir agar tidak salah input ke unit lain
  if ((p.isGudangCabang || p.isKasirOperasional) && p.unitAssigned) {
    var lockedSelectIds = [
      'beliUnitToko', 'mutasiUnitAsal', 'roUnitPeminta',
      'returUnitAsal', 'soUnitToko', 'posOpenShiftUnit', 'biayaUnit'
    ];
    lockedSelectIds.forEach(id => {
      var el = document.getElementById(id);
      if (el) {
        var optExists = Array.from(el.options).some(o => o.value === p.unitAssigned);
        if (optExists) {
          el.value = p.unitAssigned;
          el.disabled = true;
        }
      }
    });
  }

  // B. Pembatasan khusus Kasir / Operasional non-manajerial
  if (p.isKasirOperasional) {
    ['btnMasterHapusSemua', 'btnMasterImport', 'btnMasterTambah', 'btnSoTerapkan'].forEach(id => {
      var el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });

    var inpHb = document.getElementById('itemFormHargaBeli');
    if (inpHb && inpHb.parentElement) inpHb.parentElement.style.display = 'none';
  }

  // C. Pembatasan Hapus/Edit Faktur Pembelian (Hanya SuperAdmin & Gudang DC)
  if (!p.isSuperAdmin && !p.isGudangDC) {
    document.querySelectorAll('#beliHistoryTableBody .btn-hapus, #beliHistoryTableBody .btn-edit').forEach(btn => {
      btn.style.display = 'none';
    });
  }

  // D. Pembatasan Verifikasi Setoran Kasir (Hanya SuperAdmin & Keuangan)
  if (!p.isSuperAdmin && !p.isKeuangan) {
    document.querySelectorAll('#keuSetoranTableBody button').forEach(btn => {
      if (btn.innerText.toLowerCase().includes('verifikasi')) {
        btn.disabled = true;
        btn.classList.add('opacity-40', 'cursor-not-allowed');
        btn.title = 'Hanya bagian Keuangan / Admin yang dapat memverifikasi setoran';
      }
    });
  }

  // E. Tampilkan tombol Pusat Kontrol DC hanya untuk Admin & Gudang Pusat (DC)
  var aksesDC = bolehAksesPusatDC();
  var btnMutasiDC = document.getElementById('btnMutasiPusatKontrolDC');
  if (btnMutasiDC) btnMutasiDC.style.display = aksesDC ? 'flex' : 'none';

  var btnMenuDC = document.getElementById('btnMenuPusatKontrolDC');
  if (btnMenuDC && !aksesDC) btnMenuDC.remove();
  if (typeof syncVisibilitasSubTabMutasi === 'function') {
    syncVisibilitasSubTabMutasi();
  }

  // F. Pembatasan Tab di dalam Pusat Kontrol DC
  var bolehKeuanganAudit = p.isSuperAdmin || p.isGudangDC || p.isKeuangan;
  var bolehPOdanReturSup = p.isSuperAdmin || p.isGudangDC;

  var tabDashboard = document.getElementById('dcTabBtn_dashboard');
  var tabPO = document.getElementById('dcTabBtn_po');
  var tabReturSup = document.getElementById('dcTabBtn_retursup');
  var tabKonsolidasi = document.getElementById('dcTabBtn_konsolidasi');

  if (tabDashboard) tabDashboard.style.display = bolehKeuanganAudit ? 'inline-flex' : 'none';
  if (tabPO) tabPO.style.display = bolehPOdanReturSup ? 'inline-flex' : 'none';
  if (tabReturSup) tabReturSup.style.display = bolehPOdanReturSup ? 'inline-flex' : 'none';
  if (tabKonsolidasi) tabKonsolidasi.style.display = (p.isSuperAdmin || p.isGudangDC || p.isKeuangan) ? 'inline-flex' : 'none';
}

// =========================================================================
// 2. INJEKSI OTOMATIS TAB "RETUR SUPPLIER" & "KONSOLIDASI PIMPINAN"
// =========================================================================
function injectTataKelolaUI() {
  var modal = document.getElementById('dcPusatKontrolModal');
  if (!modal || document.getElementById('dcTabBtn_retursup')) return;

  // Tambah 2 Tombol Tab di Navigasi Pusat Kontrol DC
  var tabPoBtn = document.getElementById('dcTabBtn_po');
  if (tabPoBtn && tabPoBtn.parentElement) {
    var navBar = tabPoBtn.parentElement;

    var btnReturSup = document.createElement('button');
    btnReturSup.type = 'button';
    btnReturSup.id = 'dcTabBtn_retursup';
    btnReturSup.innerText = '🚚 Retur Supplier';
    btnReturSup.onclick = function () { switchDcKontrolTab('retursup'); };
    navBar.appendChild(btnReturSup);

    var btnKonsol = document.createElement('button');
    btnKonsol.type = 'button';
    btnKonsol.id = 'dcTabBtn_konsolidasi';
    btnKonsol.innerText = '📈 Konsolidasi Pimpinan';
    btnKonsol.onclick = function () { switchDcKontrolTab('konsolidasi'); };
    navBar.appendChild(btnKonsol);
  }

  // Tambah 2 Kontainer Pane di dalam Body Modal Pusat Kontrol DC
  var panePo = document.getElementById('dcPane_po');
  if (panePo && panePo.parentElement) {
    var bodyWrap = panePo.parentElement;

    // PANE 5: RETUR DC KE SUPPLIER (POTONG HUTANG TEMPO)
    var paneReturSup = document.createElement('div');
    paneReturSup.id = 'dcPane_retursup';
    paneReturSup.style.display = 'none';
    paneReturSup.className = 'space-y-4';
    paneReturSup.innerHTML = `
      <div class="bg-amber-50/60 p-4 rounded-2xl border border-amber-200 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-black text-amber-900">Retur Barang DC ke Supplier (Potong Hutang / Tukar Barang)</div>
            <div class="text-[11px] text-amber-700">Stok gudang otomatis berkurang & dapat langsung memotong saldo Faktur Tempo supplier.</div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-600 mb-1">Unit Pengirim</label>
            <select id="rtrSupUnit" class="w-full p-2 bg-white border rounded-xl font-bold">
              <option value="Gudang Pusat">Gudang Pusat (DC)</option>
              <option value="Banin">Banin</option>
              <option value="Banat">Banat</option>
            </select>
          </div>
          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-600 mb-1">Supplier Tujuan *</label>
            <input type="text" id="rtrSupSupplier" list="supplierMasterDatalist" oninput="filterFakturTempoReturSup()" placeholder="Ketik nama supplier..."
              class="w-full p-2 bg-white border rounded-xl font-bold">
          </div>
          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-600 mb-1">Tanggal Retur</label>
            <input type="date" id="rtrSupTanggal" class="w-full p-2 bg-white border rounded-xl font-bold">
          </div>
          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-600 mb-1">Catatan</label>
            <input type="text" id="rtrSupCatatan" placeholder="Contoh: Barang expired / kemasan rusak" class="w-full p-2 bg-white border rounded-xl">
          </div>
        </div>

        <!-- OPSI POTONG FAKTUR TEMPO -->
        <div class="bg-white p-3 rounded-xl border border-amber-200 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div class="sm:col-span-7">
            <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Tautkan ke Faktur Tempo Belum Lunas (Opsional)</label>
            <select id="rtrSupFakturSelect" onchange="onSelectFakturTempoReturSup()" class="w-full p-2 bg-slate-50 border rounded-xl text-xs font-bold text-slate-800">
              <option value="">-- Tidak ditautkan ke faktur (Tukar Guling / Tukar Barang) --</option>
            </select>
          </div>
          <div class="sm:col-span-5 flex items-center gap-2 pt-3 sm:pt-4">
            <input type="checkbox" id="rtrSupPotongHutang" disabled class="w-4 h-4 accent-rose-600">
            <label for="rtrSupPotongHutang" class="text-[11px] font-black text-rose-700 cursor-pointer">
              Potong langsung tagihan Faktur Tempo terpilih
            </label>
          </div>
        </div>

        <input type="text" id="rtrSupScanInput" onkeydown="cariBarangReturSup(event)" placeholder="Scan barcode / ketik nama barang yang diretur ke supplier lalu Enter..."
          class="w-full p-2.5 bg-white border-2 border-amber-300 rounded-xl font-bold outline-none">

        <div class="overflow-x-auto bg-white border rounded-xl">
          <table class="w-full text-left">
            <thead class="bg-slate-100 text-[10px] uppercase">
              <tr>
                <th class="p-2">Barang</th>
                <th class="p-2 text-center">Qty Retur</th>
                <th class="p-2 text-right">Harga Beli (Rp)</th>
                <th class="p-2">Alasan</th>
                <th class="p-2 text-right">Subtotal</th>
                <th class="p-2 text-center">Hapus</th>
              </tr>
            </thead>
            <tbody id="rtrSupCartBody" class="divide-y"></tbody>
          </table>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-bold">Total Nilai Retur: <span id="rtrSupTotalDisplay" class="font-mono font-black text-rose-700 text-sm">Rp 0</span></div>
          <button type="button" onclick="simpanReturSupplierDC()" class="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black shadow-xs">
            Simpan Retur & Potong Stok
          </button>
        </div>
      </div>

      <div class="overflow-x-auto border rounded-2xl">
        <table class="w-full text-left">
          <thead class="bg-slate-100 text-[10px] uppercase">
            <tr>
              <th class="p-2.5">No. Retur</th>
              <th class="p-2.5">Supplier</th>
              <th class="p-2.5">Ref Faktur</th>
              <th class="p-2.5 text-right">Nilai Retur</th>
              <th class="p-2.5 text-center">Cetak Nota</th>
            </tr>
          </thead>
          <tbody id="rtrSupHistoryBody" class="divide-y"></tbody>
        </table>
      </div>
    `;
    bodyWrap.appendChild(paneReturSup);

    // PANE 6: LAPORAN KONSOLIDASI PIMPINAN (A4 & EXCEL)
    var paneKonsol = document.createElement('div');
    paneKonsol.id = 'dcPane_konsolidasi';
    paneKonsol.style.display = 'none';
    paneKonsol.className = 'space-y-4';
    paneKonsol.innerHTML = `
      <div class="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 class="font-black text-slate-800 text-sm">Laporan Konsolidasi Eksekutif Islam Mart</h4>
          <p class="text-[11px] text-slate-500">Rekap terpadu Omzet, Pembelian, Hutang Tempo, Distribusi DC, Biaya & Valuasi Stok.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input type="month" id="konsolBulanInput" onchange="loadLaporanKonsolidasiPimpinan()" class="p-2 bg-white border rounded-xl font-bold text-xs">
          <button type="button" onclick="exportExcelKonsolidasiPimpinan()" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5">
            <i class="fa-solid fa-file-excel"></i> Excel
          </button>
          <button type="button" onclick="cetakLaporanKonsolidasiA4()" class="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5">
            <i class="fa-solid fa-print"></i> Cetak A4
          </button>
        </div>
      </div>

      <div id="konsolKpiGrid" class="grid grid-cols-1 sm:grid-cols-4 gap-3"></div>

      <div class="space-y-2">
        <h5 class="font-black text-[11px] uppercase text-slate-700">A. Kinerja Keuangan & Valuasi Stok per Unit</h5>
        <div class="overflow-x-auto border rounded-2xl">
          <table class="w-full text-left">
            <thead class="bg-slate-100 text-[10px] uppercase">
              <tr>
                <th class="p-2.5">Unit Usaha</th>
                <th class="p-2.5 text-right">Omzet Penjualan</th>
                <th class="p-2.5 text-right">Belanja / HPP</th>
                <th class="p-2.5 text-right">Biaya Ops</th>
                <th class="p-2.5 text-right">Valuasi Stok Akhir</th>
                <th class="p-2.5 text-right">Potensi Jual Stok</th>
              </tr>
            </thead>
            <tbody id="konsolUnitTableBody" class="divide-y"></tbody>
          </table>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1.5">
          <h5 class="font-black text-[11px] uppercase text-indigo-800">B. Ringkasan Logistik & Distribusi DC</h5>
          <div id="konsolLogistikBox" class="text-xs text-slate-600 space-y-1"></div>
        </div>
        <div class="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1.5">
          <h5 class="font-black text-[11px] uppercase text-rose-800">C. Posisi Hutang Supplier & Retur</h5>
          <div id="konsolHutangBox" class="text-xs text-slate-600 space-y-1"></div>
        </div>
      </div>
    `;
    bodyWrap.appendChild(paneKonsol);
  }

  // Sambungkan switchDcKontrolTab agar mengenali tab 'retursup' dan 'konsolidasi'
  var origSwitch = window.switchDcKontrolTab;
  if (typeof origSwitch === 'function' && !origSwitch._tataKelolaWrapped) {
    window.switchDcKontrolTab = function (tab) {
      ['retursup', 'konsolidasi'].forEach(extra => {
        var pane = document.getElementById('dcPane_' + extra);
        var btn = document.getElementById('dcTabBtn_' + extra);
        if (pane) pane.style.display = 'none';
        if (btn) btn.className = 'px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition shrink-0';
      });

      origSwitch.apply(this, arguments);

      if (tab === 'retursup' || tab === 'konsolidasi') {
        var activePane = document.getElementById('dcPane_' + tab);
        var activeBtn = document.getElementById('dcTabBtn_' + tab);
        if (activePane) activePane.style.display = 'block';
        if (activeBtn) activeBtn.className = 'px-3.5 py-2 rounded-xl text-xs font-black bg-indigo-600 text-white shadow-xs transition shrink-0';

        if (tab === 'retursup') initTabReturSupplier();
        if (tab === 'konsolidasi') loadLaporanKonsolidasiPimpinan();
      }
      terapkanHakAksesRole();
    };
    window.switchDcKontrolTab._tataKelolaWrapped = true;
  }

  // Blokir akses bukaPusatKontrolDC selain Admin & Gudang Pusat (DC)
  var origBuka = window.bukaPusatKontrolDC;
  if (typeof origBuka === 'function' && !origBuka._tataKelolaWrapped) {
    window.bukaPusatKontrolDC = function (tabAwal) {
      if (!bolehAksesPusatDC()) {
        if (typeof showToast === 'function') {
          showToast('Akses ditolak! Pusat Kontrol DC hanya untuk Admin & Gudang Pusat (DC).', 'error');
        }
        return;
      }
      origBuka.call(this, tabAwal || 'dashboard');
      terapkanHakAksesRole();
    };
    window.bukaPusatKontrolDC._tataKelolaWrapped = true;
  }
}

// =========================================================================
// 3. LOGIKA RETUR DC KE SUPPLIER (POTONG HUTANG TEMPO + NOTA A4)
// =========================================================================
async function initTabReturSupplier() {
  var tgl = document.getElementById('rtrSupTanggal');
  if (tgl && !tgl.value) tgl.value = new Date().toISOString().split('T')[0];
  renderCartReturSup();
  await loadFakturTempoUntukRetur();
  await loadRiwayatReturSup();
}

async function loadFakturTempoUntukRetur() {
  try {
    const { data, error } = await supaClient
      .from('pembelian_faktur')
      .select('id, no_faktur, supplier, total_nominal, jatuh_tempo, unit_toko, catatan')
      .eq('status_bayar', 'Tempo')
      .gt('total_nominal', 0)
      .order('jatuh_tempo', { ascending: true })
      .limit(100);

    if (error) throw error;
    window.cachedTempoFakturList = data || [];
    filterFakturTempoReturSup();
  } catch (err) {
    console.warn('Gagal memuat faktur tempo:', err.message);
  }
}

function filterFakturTempoReturSup() {
  var sel = document.getElementById('rtrSupFakturSelect');
  if (!sel) return;
  var supKey = (document.getElementById('rtrSupSupplier')?.value || '').trim().toLowerCase();

  var list = window.cachedTempoFakturList.filter(f =>
    !supKey || String(f.supplier || '').toLowerCase().includes(supKey)
  );

  sel.innerHTML = '<option value="">-- Tidak ditautkan ke faktur (Tukar Guling / Tukar Barang) --</option>' +
    list.map(f => `<option value="${f.id}">${f.no_faktur} • ${f.supplier} (Sisa Hutang: Rp ${Number(f.total_nominal).toLocaleString('id-ID')} | JT: ${f.jatuh_tempo || '-'})</option>`).join('');

  onSelectFakturTempoReturSup();
}

function onSelectFakturTempoReturSup() {
  var sel = document.getElementById('rtrSupFakturSelect');
  var cb = document.getElementById('rtrSupPotongHutang');
  if (!sel || !cb) return;

  if (sel.value) {
    cb.disabled = false;
    cb.checked = true;
    var fk = window.cachedTempoFakturList.find(x => x.id === sel.value);
    if (fk && document.getElementById('rtrSupSupplier') && !document.getElementById('rtrSupSupplier').value.trim()) {
      document.getElementById('rtrSupSupplier').value = fk.supplier;
    }
  } else {
    cb.checked = false;
    cb.disabled = true;
  }
}

async function cariBarangReturSup(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var inp = document.getElementById('rtrSupScanInput');
  var q = inp.value.trim();
  if (!q) return;

  var unit = document.getElementById('rtrSupUnit').value;
  var cleanQ = q.replace(/,/g, ' ');

  showLoading('Mencari barang di ' + unit + '...');
  try {
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', unit)
      .or(`barcode.eq.${cleanQ},nama.ilike.%${cleanQ}%`)
      .limit(15);

    hideLoading();
    if (error) throw error;
    if (!data || data.length === 0) {
      return showToast('Barang tidak ditemukan di ' + unit + '!', 'error');
    }

    var b = data.find(x => String(x.barcode) === q) || data[0];
    if ((Number(b.qty) || 0) <= 0) {
      return showToast(`Stok "${b.nama}" di ${unit} kosong (0)!`, 'error');
    }

    var idx = window.rtrSupCart.findIndex(x => x.id === b.id);
    if (idx >= 0) {
      window.rtrSupCart[idx].qty = Math.min(Number(b.qty), window.rtrSupCart[idx].qty + 1);
    } else {
      window.rtrSupCart.push({
        id: b.id,
        barcode: b.barcode || '',
        nama: b.nama,
        stok_asal: Number(b.qty) || 0,
        qty: 1,
        harga_beli: Number(b.harga_beli) || 0,
        alasan: 'Expired / Mendekati ED'
      });
    }

    if (b.supplier && !document.getElementById('rtrSupSupplier').value.trim()) {
      document.getElementById('rtrSupSupplier').value = b.supplier;
      filterFakturTempoReturSup();
    }

    inp.value = '';
    renderCartReturSup();
  } catch (err) {
    hideLoading();
    showToast('Gagal mencari barang: ' + err.message, 'error');
  }
}

function updateItemReturSup(idx, field, val) {
  var it = window.rtrSupCart[idx];
  if (!it) return;
  if (field === 'qty') {
    var n = parseInt(val, 10) || 0;
    if (n <= 0) window.rtrSupCart.splice(idx, 1);
    else it.qty = Math.min(it.stok_asal, n);
  } else if (field === 'harga_beli') {
    it.harga_beli = Math.max(0, Number(val) || 0);
  } else if (field === 'alasan') {
    it.alasan = val;
  }
  renderCartReturSup();
}

function renderCartReturSup() {
  var tb = document.getElementById('rtrSupCartBody');
  var elTotal = document.getElementById('rtrSupTotalDisplay');
  if (!tb) return;

  var total = window.rtrSupCart.reduce((s, x) => s + ((Number(x.qty) || 0) * (Number(x.harga_beli) || 0)), 0);
  if (elTotal) elTotal.innerText = 'Rp ' + total.toLocaleString('id-ID');

  if (window.rtrSupCart.length === 0) {
    tb.innerHTML = '<tr><td colspan="6" class="py-5 text-center text-slate-400">Belum ada barang yang akan diretur ke supplier.</td></tr>';
    return;
  }

  tb.innerHTML = window.rtrSupCart.map((it, idx) => {
    var sub = (Number(it.qty) || 0) * (Number(it.harga_beli) || 0);
    return `
      <tr>
        <td class="py-2 px-2">
          <div class="font-black text-slate-800">${it.nama}</div>
          <div class="text-[10px] font-mono text-slate-400">${it.barcode || '-'} • Stok: ${it.stok_asal}</div>
        </td>
        <td class="py-2 px-2 text-center">
          <input type="number" min="1" max="${it.stok_asal}" value="${it.qty}" onchange="updateItemReturSup(${idx}, 'qty', this.value)"
            class="w-16 p-1.5 bg-rose-50 border border-rose-200 rounded-lg text-center font-black">
        </td>
        <td class="py-2 px-2 text-right">
          <input type="number" min="0" value="${it.harga_beli}" onchange="updateItemReturSup(${idx}, 'harga_beli', this.value)"
            class="w-24 p-1.5 bg-slate-50 border rounded-lg text-right font-mono font-bold">
        </td>
        <td class="py-2 px-2">
          <select onchange="updateItemReturSup(${idx}, 'alasan', this.value)" class="w-full p-1.5 bg-slate-50 border rounded-lg text-[11px] font-bold">
            <option value="Expired / Mendekati ED" ${it.alasan === 'Expired / Mendekati ED' ? 'selected' : ''}>Expired / Mendekati ED</option>
            <option value="Rusak Pabrik / Bocor" ${it.alasan === 'Rusak Pabrik / Bocor' ? 'selected' : ''}>Rusak Pabrik / Bocor</option>
            <option value="Salah Kirim Supplier" ${it.alasan === 'Salah Kirim Supplier' ? 'selected' : ''}>Salah Kirim Supplier</option>
          </select>
        </td>
        <td class="py-2 px-2 text-right font-mono font-black text-rose-700">Rp ${sub.toLocaleString('id-ID')}</td>
        <td class="py-2 px-2 text-center">
          <button type="button" onclick="updateItemReturSup(${idx}, 'qty', 0)" class="text-rose-500"><i class="fa-solid fa-trash-can"></i></button>
        </td>
      </tr>
    `;
  }).join('');
}

async function simpanReturSupplierDC() {
  if (window.rtrSupCart.length === 0) return showToast('Daftar barang retur masih kosong!', 'error');

  var unitToko = document.getElementById('rtrSupUnit').value;
  var supplier = document.getElementById('rtrSupSupplier').value.trim();
  var tanggal = document.getElementById('rtrSupTanggal').value;
  var catatan = document.getElementById('rtrSupCatatan').value.trim();
  var fakturId = document.getElementById('rtrSupFakturSelect').value || null;
  var potongHutang = Boolean(fakturId && document.getElementById('rtrSupPotongHutang')?.checked);

  if (!supplier) return showToast('Nama Supplier wajib diisi!', 'error');

  var totalQty = window.rtrSupCart.reduce((s, x) => s + (Number(x.qty) || 0), 0);
  var totalNominal = window.rtrSupCart.reduce((s, x) => s + ((Number(x.qty) || 0) * (Number(x.harga_beli) || 0)), 0);
  var noReturSup = 'RTS-' + Date.now().toString().slice(-6);
  var fkTarget = fakturId ? window.cachedTempoFakturList.find(x => x.id === fakturId) : null;

  var msg = `Simpan Retur Supplier ${noReturSup} ke ${supplier} (${totalQty} Pcs / Rp ${totalNominal.toLocaleString('id-ID')})?`;
  if (potongHutang && fkTarget) {
    msg += `\n\nTagihan Faktur Tempo ${fkTarget.no_faktur} akan otomatis dipotong sebesar Rp ${totalNominal.toLocaleString('id-ID')}.`;
  }
  if (!confirm(msg)) return;

  showLoading('Memproses retur supplier & memperbarui stok...');
  try {
    for (var it of window.rtrSupCart) {
      var stokBaru = Math.max(0, (Number(it.stok_asal) || 0) - Number(it.qty));
      const { error: errUpd } = await supaClient.from('master_barang').update({ qty: stokBaru }).eq('id', it.id);
      if (errUpd) throw errUpd;

      if (typeof catatKartuStok === 'function') {
        await catatKartuStok({
          unit_toko: unitToko,
          barcode: it.barcode,
          nama_barang: it.nama,
          jenis_mutasi: 'RETUR SUPPLIER',
          qty_perubahan: -Number(it.qty),
          stok_akhir: stokBaru,
          referensi: `${noReturSup} → ${supplier}`
        });
      }
    }

    if (potongHutang && fkTarget) {
      var sisaHutang = Math.max(0, (Number(fkTarget.total_nominal) || 0) - totalNominal);
      var statusBaru = sisaHutang === 0 ? 'Lunas' : 'Tempo';
      var catBaru = (fkTarget.catatan ? fkTarget.catatan + ' | ' : '') + `[Potong ${noReturSup}: -Rp ${totalNominal.toLocaleString('id-ID')}]`;

      const { error: errFk } = await supaClient
        .from('pembelian_faktur')
        .update({
          total_nominal: sisaHutang,
          status_bayar: statusBaru,
          catatan: catBaru
        })
        .eq('id', fkTarget.id);
      if (errFk) throw errFk;
    }

    const { error: errIns } = await supaClient.from('retur_supplier_dc').insert([{
      no_retur_sup: noReturSup,
      tanggal: tanggal,
      unit_toko: unitToko,
      supplier: supplier,
      faktur_id: fakturId,
      no_faktur_ref: fkTarget ? fkTarget.no_faktur : '',
      potong_hutang: potongHutang,
      total_qty: totalQty,
      total_nominal: totalNominal,
      items: window.rtrSupCart,
      catatan: catatan,
      petugas: currentUser ? currentUser.nama : 'Gudang DC'
    }]);
    if (errIns) throw errIns;

    hideLoading();
    window.rtrSupCart = [];
    document.getElementById('rtrSupCatatan').value = '';
    window.isMasterLoaded = false;
    renderCartReturSup();
    await loadFakturTempoUntukRetur();
    await loadRiwayatReturSup();
    showToast(`Retur ${noReturSup} berhasil disimpan!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal menyimpan retur supplier: ' + err.message, 'error');
  }
}

async function loadRiwayatReturSup() {
  var tb = document.getElementById('rtrSupHistoryBody');
  if (!tb) return;

  tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Memuat riwayat retur supplier...</td></tr>';
  try {
    const { data, error } = await supaClient
      .from('retur_supplier_dc')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;

    window.cachedRtrSupList = data || [];
    if (window.cachedRtrSupList.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Belum ada riwayat retur ke supplier.</td></tr>';
      return;
    }

    tb.innerHTML = window.cachedRtrSupList.map(r => {
      var refBadge = r.no_faktur_ref
        ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">${r.potong_hutang ? 'Potong ' : 'Ref '}${r.no_faktur_ref}</span>`
        : '<span class="text-[10px] text-slate-400 font-bold">Tukar Barang</span>';

      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-mono font-black text-rose-700">${r.no_retur_sup}<div class="text-[10px] text-slate-400 font-sans">${r.tanggal} • ${r.unit_toko}</div></td>
          <td class="py-2.5 px-3 font-bold text-slate-800">${r.supplier}<div class="text-[10px] text-slate-500">${r.total_qty} Pcs (${(r.items || []).length} item)</div></td>
          <td class="py-2.5 px-3">${refBadge}</td>
          <td class="py-2.5 px-3 text-right font-mono font-black text-slate-800">Rp ${Number(r.total_nominal).toLocaleString('id-ID')}</td>
          <td class="py-2.5 px-3 text-center">
            <button type="button" onclick="cetakNotaReturSupplier('${r.id}')" class="px-2.5 py-1 bg-slate-800 text-white rounded-lg text-[10px] font-bold">
              <i class="fa-solid fa-print"></i> Nota A4
            </button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="5" class="py-5 text-center text-rose-500">Gagal memuat retur supplier: ${err.message}</td></tr>`;
  }
}

function cetakNotaReturSupplier(id) {
  var r = window.cachedRtrSupList.find(x => x.id === id);
  if (!r) return;

  var rows = (r.items || []).map((it, i) => {
    var sub = (Number(it.qty) || 0) * (Number(it.harga_beli) || 0);
    return `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="font-family:monospace;">${it.barcode || '-'}</td>
        <td><b>${it.nama}</b></td>
        <td style="text-align:center;font-weight:900;">${it.qty} Pcs</td>
        <td style="text-align:right;font-family:monospace;">Rp ${Number(it.harga_beli).toLocaleString('id-ID')}</td>
        <td>${it.alasan || '-'}</td>
        <td style="text-align:right;font-family:monospace;font-weight:700;">Rp ${sub.toLocaleString('id-ID')}</td>
      </tr>
    `;
  }).join('');

  var win = window.open('', '_blank', 'width=920,height=700');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Nota Retur Supplier - ${r.no_retur_sup}</title>
      <style>
        @page { size: A4 portrait; margin: 14mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11.5px; color: #0f172a; }
        .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border: 1px solid #334155; padding: 6px 8px; }
        th { background: #e2e8f0; text-transform: uppercase; font-size: 10px; }
        .signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; text-align: center; margin-top: 36px; }
      </style>
    </head>
    <body>
      <div class="head">
        <div>
          <div style="font-size:17px;font-weight:900;">NOTA RETUR PEMBELIAN KE SUPPLIER</div>
          <div>ISLAM MART • Gudang Pusat (DC) & Distribusi Ritel</div>
        </div>
        <div style="text-align:right;font-family:monospace;">
          <b>No. Retur: ${r.no_retur_sup}</b><br>Tanggal: ${r.tanggal}
        </div>
      </div>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;padding:10px;border-radius:6px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div><b>Kepada Supplier:</b> ${r.supplier}<br><b>Unit Pengirim:</b> ${r.unit_toko}</div>
        <div><b>Penyelesaian:</b> ${r.potong_hutang ? 'Potong Tagihan Faktur ' + r.no_faktur_ref : 'Tukar Barang / Nota Kredit'}<br><b>Catatan:</b> ${r.catatan || '-'}</div>
      </div>
      <table>
        <thead>
          <tr><th>No</th><th>Barcode</th><th>Nama Barang</th><th>Qty</th><th>Harga Beli</th><th>Alasan Retur</th><th>Subtotal</th></tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr style="background:#f1f5f9;font-weight:900;">
            <td colspan="3" style="text-align:right;">TOTAL RETUR:</td>
            <td style="text-align:center;">${r.total_qty} Pcs</td>
            <td colspan="2" style="text-align:right;">TOTAL NILAI RETUR:</td>
            <td style="text-align:right;font-family:monospace;">Rp ${Number(r.total_nominal).toLocaleString('id-ID')}</td>
          </tr>
        </tfoot>
      </table>
      <div class="signs">
        <div>Diserahkan Oleh (Gudang DC),<div style="height:55px;"></div><b>${r.petugas || '( ....................... )'}</b></div>
        <div>Diterima Sales / Pengantar Supplier,<div style="height:55px;"></div><b>( ....................... )</b></div>
        <div>Mengetahui (Keuangan / Admin),<div style="height:55px;"></div><b>( ....................... )</b></div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}

// =========================================================================
// 4. LAPORAN KONSOLIDASI PIMPINAN (A4 & EXCEL MULTI-SHEET)
// =========================================================================
async function fetchRowsMonthSafe(tableCandidates, bulanStr) {
  var startDate = bulanStr + '-01';
  var parts = bulanStr.split('-');
  var lastDay = new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  var endDate = `${bulanStr}-${String(lastDay).padStart(2, '0')}`;

  for (var tbl of tableCandidates) {
    try {
      const { data, error } = await supaClient
        .from(tbl)
        .select('*')
        .gte('tanggal', startDate)
        .lte('tanggal', endDate)
        .limit(2000);
      if (!error && Array.isArray(data)) return data;
    } catch (e) { /* lanjut coba kandidat tabel berikutnya */ }
  }
  return [];
}

async function loadLaporanKonsolidasiPimpinan() {
  var inpBulan = document.getElementById('konsolBulanInput');
  if (inpBulan && !inpBulan.value) {
    inpBulan.value = new Date().toISOString().slice(0, 7);
  }
  var bulan = inpBulan?.value || new Date().toISOString().slice(0, 7);

  var kpiGrid = document.getElementById('konsolKpiGrid');
  if (kpiGrid) kpiGrid.innerHTML = '<div class="col-span-full py-6 text-center text-slate-400">Menghimpun data konsolidasi seluruh unit...</div>';

  try {
    const { data: allBarang } = await supaClient.from('master_barang').select('im, qty, harga_beli, harga_jual');

    var fakturBulanIni = await fetchRowsMonthSafe(['pembelian_faktur'], bulan);
    const { data: hutangAktif } = await supaClient
      .from('pembelian_faktur')
      .select('total_nominal, jatuh_tempo')
      .eq('status_bayar', 'Tempo')
      .gt('total_nominal', 0);

    var posRows = await fetchRowsMonthSafe(['pos_transaksi', 'transaksi_pos'], bulan);
    var biayaRows = await fetchRowsMonthSafe(['biaya_operasional', 'keuangan_biaya'], bulan);
    var mutasiRows = await fetchRowsMonthSafe(['mutasi_stok'], bulan);
    var returSupRows = await fetchRowsMonthSafe(['retur_supplier_dc'], bulan);

    var units = ['Gudang Pusat', 'Banin', 'Banat', 'Kantin Daycare'];
    var unitMap = {};
    units.forEach(u => {
      unitMap[u] = { unit: u, omzet: 0, hppTerjual: 0, belanja: 0, biaya: 0, valuasiModal: 0, valuasiJual: 0, sku: 0, pcs: 0 };
    });

    (allBarang || []).forEach(b => {
      var u = units.find(x => String(b.im || '').toLowerCase() === x.toLowerCase());
      if (!u) return;
      var q = Math.max(0, Number(b.qty) || 0);
      unitMap[u].sku += 1;
      unitMap[u].pcs += q;
      unitMap[u].valuasiModal += q * (Number(b.harga_beli) || 0);
      unitMap[u].valuasiJual += q * (Number(b.harga_jual) || 0);
    });

    posRows.forEach(t => {
      var u = units.find(x => String(t.unit_toko || t.im || '').toLowerCase() === x.toLowerCase()) || 'Banin';
      unitMap[u].omzet += Number(t.total_belanja || t.total_nominal || t.total || 0);
      unitMap[u].hppTerjual += Number(t.total_hpp || t.total_modal || 0);
    });

    fakturBulanIni.forEach(f => {
      var u = units.find(x => String(f.unit_toko || '').toLowerCase() === x.toLowerCase()) || 'Gudang Pusat';
      unitMap[u].belanja += Number(f.total_nominal) || 0;
    });

    biayaRows.forEach(by => {
      var u = units.find(x => String(by.unit_toko || by.im || '').toLowerCase() === x.toLowerCase()) || 'Banin';
      unitMap[u].biaya += Number(by.nominal) || 0;
    });

    var totalOmzet = units.reduce((s, u) => s + unitMap[u].omzet, 0);
    var totalBelanja = units.reduce((s, u) => s + unitMap[u].belanja, 0);
    var totalBiaya = units.reduce((s, u) => s + unitMap[u].biaya, 0);
    var totalValuasiModal = units.reduce((s, u) => s + unitMap[u].valuasiModal, 0);
    var totalHutangAktif = (hutangAktif || []).reduce((s, h) => s + (Number(h.total_nominal) || 0), 0);
    var totalReturSup = returSupRows.reduce((s, r) => s + (Number(r.total_nominal) || 0), 0);

    var jmlMutasi = mutasiRows.length;
    var jmlMutasiSelisih = mutasiRows.filter(m => m.status === 'Diterima (Selisih)').length;
    var totalPcsMutasi = mutasiRows.reduce((s, m) => s + (Number(m.total_qty) || 0), 0);

    window.lastKonsolidasiData = {
      bulan,
      units: units.map(u => unitMap[u]),
      totalOmzet,
      totalBelanja,
      totalBiaya,
      totalValuasiModal,
      totalHutangAktif,
      totalReturSup,
      jmlMutasi,
      jmlMutasiSelisih,
      totalPcsMutasi
    };

    if (kpiGrid) {
      kpiGrid.innerHTML = `
        <div class="p-3.5 rounded-2xl bg-emerald-600 text-white">
          <div class="text-[10px] font-bold uppercase text-emerald-100">Omzet Penjualan (${bulan})</div>
          <div class="text-lg font-black font-mono mt-1">Rp ${totalOmzet.toLocaleString('id-ID')}</div>
        </div>
        <div class="p-3.5 rounded-2xl bg-blue-600 text-white">
          <div class="text-[10px] font-bold uppercase text-blue-100">Belanja Kulakan (${bulan})</div>
          <div class="text-lg font-black font-mono mt-1">Rp ${totalBelanja.toLocaleString('id-ID')}</div>
        </div>
        <div class="p-3.5 rounded-2xl bg-indigo-700 text-white">
          <div class="text-[10px] font-bold uppercase text-indigo-100">Valuasi Aset Stok Akhir</div>
          <div class="text-lg font-black font-mono mt-1">Rp ${totalValuasiModal.toLocaleString('id-ID')}</div>
        </div>
        <div class="p-3.5 rounded-2xl bg-rose-600 text-white">
          <div class="text-[10px] font-bold uppercase text-rose-100">Sisa Hutang Tempo Aktif</div>
          <div class="text-lg font-black font-mono mt-1">Rp ${totalHutangAktif.toLocaleString('id-ID')}</div>
        </div>
      `;
    }

    var tbUnit = document.getElementById('konsolUnitTableBody');
    if (tbUnit) {
      tbUnit.innerHTML = units.map(u => {
        var row = unitMap[u];
        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3 font-black text-slate-800">${row.unit}<div class="text-[10px] font-normal text-slate-400">${row.sku} SKU • ${row.pcs.toLocaleString('id-ID')} Pcs</div></td>
            <td class="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">Rp ${row.omzet.toLocaleString('id-ID')}</td>
            <td class="py-2.5 px-3 text-right font-mono font-bold text-blue-700">Rp ${row.belanja.toLocaleString('id-ID')}</td>
            <td class="py-2.5 px-3 text-right font-mono text-slate-600">Rp ${row.biaya.toLocaleString('id-ID')}</td>
            <td class="py-2.5 px-3 text-right font-mono font-black text-indigo-700">Rp ${row.valuasiModal.toLocaleString('id-ID')}</td>
            <td class="py-2.5 px-3 text-right font-mono text-slate-700">Rp ${row.valuasiJual.toLocaleString('id-ID')}</td>
          </tr>
        `;
      }).join('');
    }

    var logBox = document.getElementById('konsolLogistikBox');
    if (logBox) {
      logBox.innerHTML = `
        <div>• Total Surat Jalan Mutasi DC: <b>${jmlMutasi} pengiriman</b> (${totalPcsMutasi.toLocaleString('id-ID')} Pcs)</div>
        <div>• Pengiriman Diterima Selisih: <b class="${jmlMutasiSelisih > 0 ? 'text-rose-600' : 'text-emerald-600'}">${jmlMutasiSelisih} pengiriman</b></div>
        <div>• Total Biaya Operasional Tercatat: <b>Rp ${totalBiaya.toLocaleString('id-ID')}</b></div>
      `;
    }

    var hutangBox = document.getElementById('konsolHutangBox');
    if (hutangBox) {
      hutangBox.innerHTML = `
        <div>• Total Sisa Hutang Supplier Tempo: <b class="text-rose-700">Rp ${totalHutangAktif.toLocaleString('id-ID')}</b> (${(hutangAktif || []).length} faktur)</div>
        <div>• Total Retur Barang ke Supplier (${bulan}): <b>Rp ${totalReturSup.toLocaleString('id-ID')}</b></div>
      `;
    }
  } catch (err) {
    showToast('Gagal menyusun laporan konsolidasi: ' + err.message, 'error');
  }
}

function cetakLaporanKonsolidasiA4() {
  var d = window.lastKonsolidasiData;
  if (!d) return showToast('Data laporan belum dimuat.', 'error');

  var rowsHtml = d.units.map(u => `
    <tr>
      <td><b>${u.unit}</b> (${u.sku} SKU / ${u.pcs.toLocaleString('id-ID')} Pcs)</td>
      <td style="text-align:right;font-family:monospace;">Rp ${u.omzet.toLocaleString('id-ID')}</td>
      <td style="text-align:right;font-family:monospace;">Rp ${u.belanja.toLocaleString('id-ID')}</td>
      <td style="text-align:right;font-family:monospace;">Rp ${u.biaya.toLocaleString('id-ID')}</td>
      <td style="text-align:right;font-family:monospace;font-weight:700;">Rp ${u.valuasiModal.toLocaleString('id-ID')}</td>
      <td style="text-align:right;font-family:monospace;">Rp ${u.valuasiJual.toLocaleString('id-ID')}</td>
    </tr>
  `).join('');

  var win = window.open('', '_blank', 'width=980,height=720');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Laporan Konsolidasi Islam Mart - ${d.bulan}</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #0f172a; }
        .header { border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; }
        .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
        .box { border: 1px solid #cbd5e1; padding: 8px 10px; border-radius: 6px; background: #f8fafc; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
        th, td { border: 1px solid #334155; padding: 6px 8px; }
        th { background: #e2e8f0; text-transform: uppercase; font-size: 9.5px; }
        .signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; text-align: center; margin-top: 28px; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <div style="font-size:16px;font-weight:900;">LAPORAN KONSOLIDASI OPERASIONAL & ASET RITEL</div>
          <div>ISLAM MART • Gudang Pusat (DC), Banin, Banat & Kantin Daycare</div>
        </div>
        <div style="text-align:right;">
          <b>Periode Laporan: ${d.bulan}</b><br>Dicetak: ${new Date().toLocaleDateString('id-ID')}
        </div>
      </div>

      <div class="kpi">
        <div class="box"><div>Total Omzet Penjualan</div><b style="font-size:13px;">Rp ${d.totalOmzet.toLocaleString('id-ID')}</b></div>
        <div class="box"><div>Total Belanja Kulakan</div><b style="font-size:13px;">Rp ${d.totalBelanja.toLocaleString('id-ID')}</b></div>
        <div class="box"><div>Valuasi Aset Stok Akhir</div><b style="font-size:13px;">Rp ${d.totalValuasiModal.toLocaleString('id-ID')}</b></div>
        <div class="box"><div>Sisa Hutang Tempo Aktif</div><b style="font-size:13px;">Rp ${d.totalHutangAktif.toLocaleString('id-ID')}</b></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Unit Usaha</th>
            <th>Omzet Penjualan</th>
            <th>Belanja Kulakan</th>
            <th>Biaya Operasional</th>
            <th>Valuasi Stok (Modal)</th>
            <th>Potensi Jual Stok</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div style="font-size:10.5px;background:#f8fafc;border:1px solid #cbd5e1;padding:8px 10px;border-radius:6px;">
        <b>Catatan Distribusi & Audit:</b> Total Mutasi DC: ${d.jmlMutasi} pengiriman (${d.totalPcsMutasi.toLocaleString('id-ID')} Pcs) • Selisih Mutasi: ${d.jmlMutasiSelisih} kasus • Total Biaya Ops: Rp ${d.totalBiaya.toLocaleString('id-ID')} • Retur ke Supplier: Rp ${d.totalReturSup.toLocaleString('id-ID')}.
      </div>

      <div class="signs">
        <div>Disusun Oleh (Keuangan / Admin),<div style="height:50px;"></div><b>( ........................... )</b></div>
        <div>Diperiksa Oleh (Kepala Islam Mart),<div style="height:50px;"></div><b>( ........................... )</b></div>
        <div>Disetujui Oleh (Pimpinan Yayasan),<div style="height:50px;"></div><b>( ........................... )</b></div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}

function exportExcelKonsolidasiPimpinan() {
  var d = window.lastKonsolidasiData;
  if (!d) return showToast('Data laporan belum dimuat.', 'error');
  if (typeof XLSX === 'undefined') return showToast('Library Excel belum siap.', 'error');

  var sheetRingkasan = [
    { 'Indikator': 'Periode Laporan', 'Nilai': d.bulan },
    { 'Indikator': 'Total Omzet Penjualan (Rp)', 'Nilai': d.totalOmzet },
    { 'Indikator': 'Total Belanja Kulakan (Rp)', 'Nilai': d.totalBelanja },
    { 'Indikator': 'Total Biaya Operasional (Rp)', 'Nilai': d.totalBiaya },
    { 'Indikator': 'Valuasi Aset Stok Akhir HPP (Rp)', 'Nilai': d.totalValuasiModal },
    { 'Indikator': 'Sisa Hutang Supplier Tempo (Rp)', 'Nilai': d.totalHutangAktif },
    { 'Indikator': 'Total Retur Supplier (Rp)', 'Nilai': d.totalReturSup },
    { 'Indikator': 'Total Pengiriman Mutasi DC', 'Nilai': d.jmlMutasi },
    { 'Indikator': 'Pengiriman Diterima Selisih', 'Nilai': d.jmlMutasiSelisih }
  ];

  var sheetUnit = d.units.map(u => ({
    'Unit Usaha': u.unit,
    'Jumlah SKU': u.sku,
    'Fisik Stok (Pcs)': u.pcs,
    'Omzet Penjualan (Rp)': u.omzet,
    'Belanja Kulakan (Rp)': u.belanja,
    'Biaya Operasional (Rp)': u.biaya,
    'Valuasi Stok Modal (Rp)': u.valuasiModal,
    'Potensi Jual Stok (Rp)': u.valuasiJual
  }));

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRingkasan), 'Ringkasan Eksekutif');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetUnit), 'Rincian Per Unit');
  XLSX.writeFile(wb, `Laporan_Konsolidasi_IslamMart_${d.bulan}.xlsx`);
  showToast('Excel Laporan Konsolidasi berhasil diunduh!', 'success');
}

// =========================================================================
// INISIALISASI OTOMATIS SAAT HALAMAN DIMUAT & SAAT TAB BERUBAH
// =========================================================================
window.addEventListener('DOMContentLoaded', () => {
  injectTataKelolaUI();
  terapkanHakAksesRole();
});

if (typeof MutationObserver !== 'undefined') {
  var rbacObserver = new MutationObserver(() => {
    terapkanHakAksesRole();
  });
  window.addEventListener('load', () => {
    injectTataKelolaUI();
    terapkanHakAksesRole();
    var target = document.getElementById('viewportContainer');
    if (target) rbacObserver.observe(target, { childList: true, subtree: true });
  });
}