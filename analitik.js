// =========================================================================
// MODUL ANALITIK PRODUK (TOP 10 TERLARIS, DEAD STOCK, & SARAN KIRIM DC)
// =========================================================================
window.lastSaranKirimDC = [];

function initAnalitikTab() {
  switchAnalitikSubTab('terlaris');
}

function switchAnalitikSubTab(mode) {
  var map = {
    terlaris: { tab: 'anaSubTabTerlaris', btn: 'btnAnaSubTerlaris', color: 'bg-emerald-600' },
    deadstock: { tab: 'anaSubTabDeadstock', btn: 'btnAnaSubDeadstock', color: 'bg-rose-600' },
    sarandc: { tab: 'anaSubTabSaranDC', btn: 'btnAnaSubSaranDC', color: 'bg-indigo-600' }
  };

  Object.keys(map).forEach(k => {
    var t = document.getElementById(map[k].tab);
    var b = document.getElementById(map[k].btn);
    if (k === mode) {
      if (t) t.style.display = 'block';
      if (b) b.className = `py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 ${map[k].color} text-white shadow-sm`;
    } else {
      if (t) t.style.display = 'none';
      if (b) b.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
    }
  });

  if (mode === 'terlaris') loadTop10Terlaris();
  else if (mode === 'deadstock') loadDeadStock();
  else if (mode === 'sarandc') loadSaranKirimDC();
}

// Helper: Ambil seluruh master barang per unit (bypass limit 1000 Supabase)
async function fetchAllMasterByUnitAnalitik(unitFilter) {
  let all = [];
  let start = 0;
  let limit = 1000;
  let hasMore = true;
  while (hasMore) {
    let q = supaClient
      .from('master_barang')
      .select('id, barcode, nama, kategori, qty, im, harga_beli, harga_jual, min_stok')
      .range(start, start + limit - 1);
    if (unitFilter && unitFilter !== 'ALL') q = q.ilike('im', `%${unitFilter}%`);
    const { data, error } = await q;
    if (error) throw error;
    all = all.concat(data || []);
    if (!data || data.length < limit) hasMore = false;
    else start += limit;
  }
  return all;
}

// ==========================================
// 1. TOP 10 PRODUK TERLARIS (FAST MOVING)
// ==========================================
async function loadTop10Terlaris() {
  var tb = document.getElementById('anaTerlarisTableBody');
  var unit = document.getElementById('anaTerlarisUnit').value;
  var hari = parseInt(document.getElementById('anaTerlarisHari').value, 10) || 30;

  tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-emerald-600 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Menganalisis data penjualan...</td></tr>';
  try {
    var startDate = new Date(Date.now() - hari * 24 * 60 * 60 * 1000).toISOString();
    let q = supaClient
      .from('pos_transactions')
      .select('unit_toko, pos_transaction_items(barcode, nama_barang, qty, subtotal)')
      .eq('status', 'SELESAI')
      .gte('created_at', startDate);
    if (unit !== 'ALL') q = q.eq('unit_toko', unit);

    const { data, error } = await q;
    if (error) throw error;

    var map = {};
    (data || []).forEach(trx => {
      (trx.pos_transaction_items || []).forEach(it => {
        var key = String(it.barcode || it.nama_barang).trim();
        if (!map[key]) {
          map[key] = { barcode: it.barcode || '-', nama: it.nama_barang || 'Tanpa Nama', qty: 0, omzet: 0 };
        }
        map[key].qty += Number(it.qty) || 0;
        map[key].omzet += Number(it.subtotal) || 0;
      });
    });

    var sorted = Object.values(map).sort((a, b) => b.qty - a.qty).slice(0, 10);
    if (sorted.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">Belum ada data penjualan pada periode ini.</td></tr>';
      return;
    }

    tb.innerHTML = sorted.map((it, idx) => {
      var rankBadge = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `#${idx + 1}`));
      return `<tr class="hover:bg-emerald-50/40">
        <td class="py-3 px-3 text-center font-black text-sm">${rankBadge}</td>
        <td class="py-3 px-3"><div class="font-black text-slate-800">${it.nama}</div><div class="text-[10px] font-mono text-slate-400">${it.barcode}</div></td>
        <td class="py-3 px-3 text-center font-black text-emerald-700 text-sm">${it.qty.toLocaleString('id-ID')} pcs</td>
        <td class="py-3 px-3 text-right font-mono font-black text-slate-800">Rp ${it.omzet.toLocaleString('id-ID')}</td>
        <td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">FAST MOVING</span></td>
      </tr>`;
    }).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

// ==========================================
// 2. DEAD STOCK (TIDAK LAKU 30 HARI TERAKHIR)
// ==========================================
async function loadDeadStock() {
  var tb = document.getElementById('anaDeadStockTableBody');
  var unit = document.getElementById('anaDeadStockUnit').value;

  tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-rose-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Memindai barang tidak bergerak...</td></tr>';
  try {
    var startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [masterList, resPos] = await Promise.all([
      fetchAllMasterByUnitAnalitik(unit),
      supaClient
        .from('pos_transactions')
        .select('pos_transaction_items(barcode, nama_barang)')
        .eq('status', 'SELESAI')
        .eq('unit_toko', unit)
        .gte('created_at', startDate)
    ]);
    if (resPos.error) throw resPos.error;

    var soldSet = new Set();
    (resPos.data || []).forEach(trx => {
      (trx.pos_transaction_items || []).forEach(it => {
        if (it.barcode) soldSet.add(String(it.barcode).trim());
        if (it.nama_barang) soldSet.add(String(it.nama_barang).trim().toLowerCase());
      });
    });

    var deadList = masterList.filter(b => {
      var stok = Number(b.qty) || 0;
      if (stok <= 0) return false;
      var bc = String(b.barcode || '').trim();
      var nm = String(b.nama || '').trim().toLowerCase();
      return !soldSet.has(bc) && !soldSet.has(nm);
    });

    var totalModalMengendap = 0;
    deadList.forEach(b => {
      b._nilaiModal = (Number(b.qty) || 0) * (Number(b.harga_beli) || 0);
      totalModalMengendap += b._nilaiModal;
    });

    deadList.sort((a, b) => b._nilaiModal - a._nilaiModal);

    if (document.getElementById('anaDeadCount')) document.getElementById('anaDeadCount').innerText = deadList.length + ' SKU';
    if (document.getElementById('anaDeadModal')) document.getElementById('anaDeadModal').innerText = 'Rp ' + totalModalMengendap.toLocaleString('id-ID');

    if (deadList.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-emerald-600 font-bold">Luar biasa! Tidak ada Dead Stock di unit ini.</td></tr>';
      return;
    }

    tb.innerHTML = deadList.slice(0, 100).map(b => `
      <tr class="hover:bg-rose-50/40">
        <td class="py-2.5 px-3"><div class="font-black text-slate-800">${b.nama}</div><div class="text-[10px] font-mono text-slate-400">${b.barcode || '-'}</div></td>
        <td class="py-2.5 px-3 text-center font-black text-slate-700">${b.qty} pcs</td>
        <td class="py-2.5 px-3 text-right font-mono text-slate-600">Rp ${Number(b.harga_beli || 0).toLocaleString('id-ID')}</td>
        <td class="py-2.5 px-3 text-right font-mono font-black text-rose-700">Rp ${b._nilaiModal.toLocaleString('id-ID')}</td>
        <td class="py-2.5 px-3 text-center">
          <button type="button" onclick="switchTab('promo-jsm')" class="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-lg text-[10px] font-black">Buat Promo</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

// ==========================================
// 3. SARAN KIRIM DC OTOMATIS (AUTO-REPLENISHMENT)
// ==========================================
async function loadSaranKirimDC() {
  var tb = document.getElementById('anaSaranDCTableBody');
  var cabang = document.getElementById('anaSaranDCCabang').value;

  tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-indigo-600 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Menghitung kebutuhan stok ' + cabang + ' vs Gudang Pusat (DC)...</td></tr>';
  try {
    const [listCabang, listDC] = await Promise.all([
      fetchAllMasterByUnitAnalitik(cabang),
      fetchAllMasterByUnitAnalitik('Gudang Pusat')
    ]);

    var dcMap = {};
    listDC.forEach(d => {
      var key = String(d.barcode || d.nama).trim().toLowerCase();
      dcMap[key] = Number(d.qty) || 0;
    });

    var saranList = [];
    listCabang.forEach(c => {
      var stokCabang = Number(c.qty) || 0;
      var minStok = Number(c.min_stok) || 5;
      if (stokCabang <= minStok) {
        var key = String(c.barcode || c.nama).trim().toLowerCase();
        var stokDC = dcMap[key] || 0;
        var targetStok = minStok * 3; // Target aman 3x batas minimum
        var butuh = Math.max(1, targetStok - stokCabang);
        var saranKirim = stokDC > 0 ? Math.min(butuh, stokDC) : 0;

        saranList.push({
          barcode: c.barcode || '-',
          nama: c.nama,
          stok_cabang: stokCabang,
          min_stok: minStok,
          stok_dc: stokDC,
          saran_kirim: saranKirim,
          status: stokDC > 0 ? 'SIAP KIRIM DC' : 'PO KE SUPPLIER'
        });
      }
    });

    // Urutkan: yang stok DC-nya siap kirim tampil di atas
    saranList.sort((a, b) => b.saran_kirim - a.saran_kirim);
    window.lastSaranKirimDC = saranList;

    if (saranList.length === 0) {
      tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-emerald-600 font-bold">Semua stok di ' + cabang + ' dalam kondisi aman!</td></tr>';
      return;
    }

    tb.innerHTML = saranList.slice(0, 150).map(s => {
      var badge = s.saran_kirim > 0
        ? '<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black">SIAP KIRIM DC</span>'
        : '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">DC KOSONG (PO)</span>';
      return `<tr class="hover:bg-indigo-50/30">
        <td class="py-2.5 px-3"><div class="font-black text-slate-800">${s.nama}</div><div class="text-[10px] font-mono text-slate-400">${s.barcode}</div></td>
        <td class="py-2.5 px-3 text-center font-black text-rose-600">${s.stok_cabang}</td>
        <td class="py-2.5 px-3 text-center text-slate-500 font-bold">${s.min_stok}</td>
        <td class="py-2.5 px-3 text-center font-black text-emerald-700">${s.stok_dc}</td>
        <td class="py-2.5 px-3 text-center font-black text-indigo-700 text-sm">${s.saran_kirim > 0 ? s.saran_kirim + ' pcs' : '-'}</td>
        <td class="py-2.5 px-3 text-center">${badge}</td>
      </tr>`;
    }).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

function exportSaranKirimDCExcel() {
  if (!window.lastSaranKirimDC || window.lastSaranKirimDC.length === 0) {
    return showToast('Tidak ada data saran kirim untuk diekspor!', 'info');
  }
  var cabang = document.getElementById('anaSaranDCCabang').value;
  var rows = window.lastSaranKirimDC.map((s, i) => ({
    'No': i + 1,
    'Barcode': s.barcode,
    'Nama Barang': s.nama,
    'Stok Cabang': s.stok_cabang,
    'Min Stok': s.min_stok,
    'Stok DC': s.stok_dc,
    'Saran Kirim (Pcs)': s.saran_kirim,
    'Rekomendasi': s.status
  }));
  var ws = XLSX.utils.json_to_sheet(rows);
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Saran Kirim DC');
  XLSX.writeFile(wb, `Saran_Kirim_DC_ke_${cabang}_${new Date().toISOString().split('T')[0]}.xlsx`);
}

function prosesSaranKeMutasiDC() {
  var list = (window.lastSaranKirimDC || []).filter(s => Number(s.saran_kirim) > 0);
  if (list.length === 0) {
    return showToast('Tidak ada barang berstatus SIAP KIRIM DC untuk diproses!', 'info');
  }

  var cabang = document.getElementById('anaSaranDCCabang').value;
  if (!confirm(`Masukkan ${list.length} item rekomendasi ke keranjang Mutasi DC tujuan ${cabang}?`)) return;

  if (typeof muatDariSaranDC === 'function') {
    muatDariSaranDC(cabang, list);
  } else {
    showToast('Fungsi muatDariSaranDC belum terpasang di mutasi.js', 'error');
  }
}