// =========================================================================
// MODUL GUDANG PUSAT (DC) & MUTASI STOK ANTAR-UNIT
// =========================================================================
window.mutasiCart = [];
window.cachedMutasiList = [];

function getMutasiUserScope() {
  var roleStr = String(currentUser ? currentUser.role : '').toLowerCase();
  var imStr = String(currentUser ? currentUser.im : '').toLowerCase();
  var isAdmin = (typeof isUserAdmin === 'function' && isUserAdmin(currentUser)) || roleStr.includes('kepala administrasi');
  var isDC = roleStr.includes('gudang pusat') || imStr.includes('gudang pusat');
  var unitCabang = imStr.includes('banat') ? 'Banat' : (imStr.includes('daycare') ? 'Kantin Daycare' : 'Banin');
  return { isAdmin, isDC, unitCabang };
}

function initMutasiTab() {
  var tglEl = document.getElementById('mutasiTanggal');
  if (tglEl && !tglEl.value) tglEl.value = new Date().toISOString().split('T')[0];

  var scope = getMutasiUserScope();
  var btnKirim = document.getElementById('btnMutasiSubKirim');
  var selAsal = document.getElementById('mutasiUnitAsal');

  if (!scope.isAdmin && !scope.isDC) {
    // Gudang Banin / Banat: Sembunyikan tab Kirim, langsung buka tab Terima Barang
    if (btnKirim) btnKirim.style.display = 'none';
    switchMutasiSubTab('riwayat');
  } else {
    // Gudang Pusat (DC) & Admin: Bisa Kirim Surat Jalan
    if (btnKirim) btnKirim.style.display = 'flex';
    if (selAsal) {
      if (scope.isDC && !scope.isAdmin) {
        selAsal.value = 'Gudang Pusat';
        selAsal.disabled = true;
      } else {
        selAsal.disabled = false;
      }
    }
    renderMutasiCart();
    loadRiwayatMutasi();
  }
}

function switchMutasiSubTab(mode) {
  var tabKirim = document.getElementById('mutasiSubTabKirim');
  var tabRiwayat = document.getElementById('mutasiSubTabRiwayat');
  var btnKirim = document.getElementById('btnMutasiSubKirim');
  var btnRiwayat = document.getElementById('btnMutasiSubRiwayat');

  if (mode === 'kirim') {
    if (tabKirim) tabKirim.style.display = 'block';
    if (tabRiwayat) tabRiwayat.style.display = 'none';
    if (btnKirim) btnKirim.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-indigo-600 text-white shadow-sm';
    if (btnRiwayat) btnRiwayat.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-600 hover:bg-slate-50';
  } else {
    if (tabKirim) tabKirim.style.display = 'none';
    if (tabRiwayat) tabRiwayat.style.display = 'block';
    if (btnRiwayat) btnRiwayat.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-emerald-600 text-white shadow-sm';
    if (btnKirim) btnKirim.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-600 hover:bg-slate-50';
    loadRiwayatMutasi();
  }
}

function kosongkanCartMutasi(silent) {
  window.mutasiCart = [];
  renderMutasiCart();
  if (!silent) showToast('Daftar mutasi dikosongkan.', 'info');
}

async function cariBarangMutasi(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var q = document.getElementById('mutasiScanInput').value.trim();
  var unitAsal = document.getElementById('mutasiUnitAsal').value;
  if (!q) return;

  showLoading('Mencari barang di ' + unitAsal + '...');
  try {
    var cleanQ = q.replace(/,/g, ' ');
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', unitAsal)
      .or(`barcode.eq.${cleanQ},nama.ilike.%${cleanQ}%`)
      .limit(20);

    hideLoading();
    if (error) throw error;
    if (!data || data.length === 0) {
      return showToast('Barang tidak ditemukan di ' + unitAsal + '!', 'error');
    }

    if (data.length === 1 || data[0].barcode === q) {
      tambahKeCartMutasi(data[0]);
      document.getElementById('mutasiScanInput').value = '';
    } else {
      tampilkanModalPilihBarangMutasi(data);
    }
  } catch (err) {
    hideLoading();
    showToast('Gagal mencari: ' + err.message, 'error');
  }
}

function tampilkanModalPilihBarangMutasi(list) {
  var wrap = document.getElementById('mutasiPilihBarangList');
  wrap.innerHTML = '';
  list.forEach(b => {
    var div = document.createElement('div');
    div.className = 'p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-indigo-50 flex items-center justify-between gap-2 transition';
    div.onclick = () => {
      tambahKeCartMutasi(b);
      document.getElementById('mutasiPilihBarangModal').style.display = 'none';
      document.getElementById('mutasiScanInput').value = '';
    };
    div.innerHTML = `
      <div class="min-w-0">
        <div class="font-black text-xs text-slate-800 truncate">${b.nama}</div>
        <div class="text-[10px] font-mono text-slate-500">${b.barcode || '-'} • Stok ${b.im}: <b>${b.qty || 0}</b></div>
      </div>
      <span class="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-[10px] font-black shrink-0">+ Pilih</span>
    `;
    wrap.appendChild(div);
  });
  document.getElementById('mutasiPilihBarangModal').style.display = 'flex';
}

function tambahKeCartMutasi(b) {
  var stokTersedia = Number(b.qty) || 0;
  if (stokTersedia <= 0) {
    return showToast('Stok "' + b.nama + '" di unit asal kosong (0)!', 'error');
  }

  var existing = window.mutasiCart.find(x => x.id === b.id);
  if (existing) {
    if (existing.qty + 1 > stokTersedia) return showToast('Melebihi sisa stok (' + stokTersedia + ')!', 'error');
    existing.qty += 1;
  } else {
    window.mutasiCart.push({
      id: b.id,
      barcode: b.barcode || '',
      nama: b.nama,
      kategori: b.kategori || 'Lainnya',
      harga_beli: Number(b.harga_beli) || 0,
      harga_jual: Number(b.harga_jual) || 0,
      supplier: b.supplier || '',
      stok_asal: stokTersedia,
      qty: 1,
      lokasi_rak: b.lokasi_rak || '',
      isi_per_dus: Number(b.isi_per_dus) || 1,
    });
  }
  renderMutasiCart();
}

function ubahQtyMutasi(idx, val) {
  var item = window.mutasiCart[idx];
  if (!item) return;
  var n = parseInt(val, 10) || 1;
  if (n > item.stok_asal) {
    showToast('Maksimal stok tersedia: ' + item.stok_asal, 'error');
    n = item.stok_asal;
  }
  if (n <= 0) window.mutasiCart.splice(idx, 1);
  else item.qty = n;
  renderMutasiCart();
}

function hapusItemMutasi(idx) {
  window.mutasiCart.splice(idx, 1);
  renderMutasiCart();
}

function renderMutasiCart() {
  var tb = document.getElementById('mutasiCartTableBody');
  var elTotal = document.getElementById('mutasiTotalQtyDisplay');
  if (!tb) return;

  if (window.mutasiCart.length === 0) {
    tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">Belum ada barang. Scan atau cari barang dari Unit Asal.</td></tr>';
    if (elTotal) elTotal.innerText = '0 Pcs';
    return;
  }

  var totalQty = 0;
  tb.innerHTML = window.mutasiCart.map((it, idx) => {
    totalQty += Number(it.qty);
    return `<tr class="hover:bg-slate-50">
      <td class="py-2.5 px-3">
        <div class="font-black text-slate-800">${it.nama}</div>
        <div class="text-[10px] font-mono text-slate-500 flex items-center gap-1.5 mt-0.5">
          <span>${it.barcode || '-'}</span>
          ${it.lokasi_rak ? `<span class="px-1.5 py-0.2 bg-indigo-100 text-indigo-800 rounded font-black">${it.lokasi_rak}</span>` : ''}
        </div>
      </td>
      <td class="py-2.5 px-2 text-center font-bold text-slate-500">${it.stok_asal}</td>
      <td class="py-2.5 px-2 text-center">
        <div class="flex items-center justify-center gap-1">
          <input type="number" min="1" max="${it.stok_asal}" value="${it.qty}" onchange="ubahQtyMutasi(${idx}, this.value)"
            class="w-16 p-1.5 bg-indigo-50 border border-indigo-200 rounded-lg text-center font-black text-indigo-800">
          <button type="button" onclick="inputDusMutasi(${idx})" title="Hitung pakai Dus/Karton"
            class="px-1.5 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-lg text-[10px] font-black">Dus</button>
        </div>
      </td>
        <input type="number" min="1" max="${it.stok_asal}" value="${it.qty}" onchange="ubahQtyMutasi(${idx}, this.value)"
          class="w-16 p-1.5 bg-indigo-50 border border-indigo-200 rounded-lg text-center font-black text-indigo-800">
      </td>
      <td class="py-2.5 px-2 text-center font-bold text-slate-600">${it.stok_asal - it.qty}</td>
      <td class="py-2.5 px-2 text-center">
        <button type="button" onclick="hapusItemMutasi(${idx})" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash-can"></i></button>
      </td>
    </tr>`;
  }).join('');

  if (elTotal) elTotal.innerText = totalQty + ' Pcs';
}

async function kirimMutasiStok() {
  var unitAsal = document.getElementById('mutasiUnitAsal').value;
  var unitTujuan = document.getElementById('mutasiUnitTujuan').value;
  var tanggal = document.getElementById('mutasiTanggal').value;
  var catatan = document.getElementById('mutasiCatatan').value.trim();

  if (unitAsal === unitTujuan) return showToast('Unit Asal dan Unit Tujuan tidak boleh sama!', 'error');
  if (window.mutasiCart.length === 0) return showToast('Daftar barang mutasi masih kosong!', 'error');

  if (!confirm(`Kirim ${window.mutasiCart.length} jenis barang dari ${unitAsal} ke ${unitTujuan}?\nStok di ${unitAsal} akan langsung dikurangi.`)) return;

  var noMutasi = 'MUT-' + Date.now().toString().slice(-6);
  var totalQty = window.mutasiCart.reduce((s, x) => s + Number(x.qty), 0);

  showLoading('Memproses pengiriman & memotong stok ' + unitAsal + '...');
  try {
    // 1. Potong stok unit asal & catat Kartu Stok (MUTASI KELUAR)
    for (var it of window.mutasiCart) {
      var stokBaruAsal = Math.max(0, Number(it.stok_asal) - Number(it.qty));
      const { error: errUpd } = await supaClient
        .from('master_barang')
        .update({ qty: stokBaruAsal })
        .eq('id', it.id);
      if (errUpd) throw errUpd;

      if (typeof catatKartuStok === 'function') {
        await catatKartuStok({
          unit_toko: unitAsal,
          barcode: it.barcode,
          nama_barang: it.nama,
          jenis_mutasi: 'MUTASI KELUAR',
          qty_perubahan: -Number(it.qty),
          stok_akhir: stokBaruAsal,
          referensi: noMutasi + ' → ' + unitTujuan
        });
      }
    }

    // 2. Simpan dokumen Surat Jalan Mutasi
    const { error: errIns } = await supaClient.from('mutasi_stok').insert([{
      no_mutasi: noMutasi,
      tanggal: tanggal,
      unit_asal: unitAsal,
      unit_tujuan: unitTujuan,
      status: 'Dikirim',
      total_qty: totalQty,
      items: window.mutasiCart,
      catatan: catatan,
      petugas_kirim: currentUser ? currentUser.nama : 'Admin'
    }]);
    if (errIns) throw errIns;

    hideLoading();
    showToast('Surat Jalan ' + noMutasi + ' berhasil dikirim ke ' + unitTujuan + '!', 'success');
    kosongkanCartMutasi(true);
    document.getElementById('mutasiCatatan').value = '';
    window.isMasterLoaded = false;
    switchMutasiSubTab('riwayat');
  } catch (err) {
    hideLoading();
    showToast('Gagal kirim mutasi: ' + err.message, 'error');
  }
}

async function loadRiwayatMutasi() {
  var tb = document.getElementById('mutasiHistoryTableBody');
  if (!tb) return;
  var filterStatus = document.getElementById('mutasiFilterStatus') ? document.getElementById('mutasiFilterStatus').value : 'ALL';
  var scope = getMutasiUserScope();

  tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-indigo-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Memuat riwayat mutasi...</td></tr>';
  try {
    let q = supaClient.from('mutasi_stok').select('*').order('created_at', { ascending: false }).limit(80);
    if (filterStatus !== 'ALL') q = q.eq('status', filterStatus);

    // Khusus Gudang Cabang (Banin/Banat): Hanya tampilkan kiriman untuk unitnya sendiri
    if (!scope.isAdmin && !scope.isDC) {
      q = q.eq('unit_tujuan', scope.unitCabang);
    }

    const { data, error } = await q;
    if (error) throw error;
    window.cachedMutasiList = data || [];

    if (window.cachedMutasiList.length === 0) {
      tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada data mutasi stok.</td></tr>';
      return;
    }

    tb.innerHTML = window.cachedMutasiList.map(m => {
      var isDikirim = m.status === 'Dikirim';
      var badge = isDikirim
        ? '<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">🚚 Dikirim</span>'
        : '<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">✔ Diterima</span>';

      var btnCetak = `<button type="button" onclick="cetakSuratJalanMutasi('${m.id}')" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[10px] font-bold mr-1" title="Cetak Surat Jalan A4"><i class="fa-solid fa-print"></i> SJ</button>`;

      // Tombol Terima hanya untuk Cabang tujuan atau Admin (DC hanya memantau)
      var bolehTerima = scope.isAdmin || (!scope.isDC && m.unit_tujuan === scope.unitCabang);
      var btnTerima = isDikirim
        ? (bolehTerima
            ? `<button type="button" onclick="terimaBarangMutasi('${m.id}')" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black shadow-xs active:scale-95 transition">Terima Barang</button>`
            : `<span class="text-[10px] text-amber-700 font-bold italic">Menunggu Cabang</span>`)
        : `<span class="text-[10px] text-slate-400 font-bold">${m.petugas_terima || '-'}</span>`;

      return `<tr class="hover:bg-slate-50">
        <td class="py-3 px-3"><div class="font-mono font-black text-indigo-700">${m.no_mutasi}</div><div class="text-[10px] text-slate-400">${m.tanggal}</div></td>
        <td class="py-3 px-3 font-bold text-slate-700">${m.unit_asal} <i class="fa-solid fa-arrow-right text-slate-400 mx-1"></i> <span class="text-emerald-700">${m.unit_tujuan}</span></td>
        <td class="py-3 px-3 text-center font-black text-slate-800">${m.total_qty} Pcs <span class="text-[10px] text-slate-400 font-normal">(${(m.items || []).length} item)</span></td>
        <td class="py-3 px-3 text-slate-600 text-[11px]">${m.catatan || '-'}<div class="text-[9px] text-slate-400">Kirim: ${m.petugas_kirim || '-'}</div></td>
        <td class="py-3 px-3 text-center">${badge}</td>
        <td class="py-3 px-3 text-center">${btnCetak}${btnTerima}</td>
      </tr>`;
    }).join('');
  } catch (err) {
    tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-rose-500">Gagal memuat: ' + err.message + '</td></tr>';
  }
}

async function terimaBarangMutasi(mutasiId) {
  var m = window.cachedMutasiList.find(x => x.id === mutasiId);
  if (!m) return;
  if (!confirm(`Konfirmasi penerimaan ${m.no_mutasi} (${m.total_qty} Pcs) di ${m.unit_tujuan}?\nStok di Master Barang ${m.unit_tujuan} akan otomatis bertambah.`)) return;

  showLoading('Menambahkan stok ke ' + m.unit_tujuan + '...');
  try {
    for (var it of (m.items || [])) {
      // Cek apakah barang sudah ada di unit tujuan
      let findQ = supaClient.from('master_barang').select('*').eq('im', m.unit_tujuan);
      if (it.barcode) findQ = findQ.eq('barcode', it.barcode);
      else findQ = findQ.eq('nama', it.nama);

      const { data: existingList } = await findQ.limit(1);
      var stokAkhirTujuan = Number(it.qty);

      if (existingList && existingList.length > 0) {
        var target = existingList[0];
        stokAkhirTujuan = (Number(target.qty) || 0) + Number(it.qty);
        const { error: errUpd } = await supaClient.from('master_barang').update({ qty: stokAkhirTujuan }).eq('id', target.id);
        if (errUpd) throw errUpd;
      } else {
        // Jika barang belum ada di unit tujuan, otomatis buat baru di Master Barang tujuan
        const { error: errInsBrg } = await supaClient.from('master_barang').insert([{
          barcode: it.barcode || '',
          nama: it.nama,
          kategori: it.kategori || 'Lainnya',
          im: m.unit_tujuan,
          qty: stokAkhirTujuan,
          harga_beli: Number(it.harga_beli) || 0,
          harga_jual: Number(it.harga_jual) || 0,
          supplier: it.supplier || ''
        }]);
        if (errInsBrg) throw errInsBrg;
      }

      if (typeof catatKartuStok === 'function') {
        await catatKartuStok({
          unit_toko: m.unit_tujuan,
          barcode: it.barcode,
          nama_barang: it.nama,
          jenis_mutasi: 'MUTASI MASUK',
          qty_perubahan: Number(it.qty),
          stok_akhir: stokAkhirTujuan,
          referensi: m.no_mutasi + ' ← ' + m.unit_asal
        });
      }
    }

    const { error: errDone } = await supaClient
      .from('mutasi_stok')
      .update({
        status: 'Diterima',
        petugas_terima: currentUser ? currentUser.nama : 'Staf',
        waktu_terima: new Date().toISOString()
      })
      .eq('id', m.id);
    if (errDone) throw errDone;

    hideLoading();
    showToast('Barang berhasil diterima & stok ' + m.unit_tujuan + ' bertambah!', 'success');
    window.isMasterLoaded = false;
    loadRiwayatMutasi();
  } catch (err) {
    hideLoading();
    showToast('Gagal menerima barang: ' + err.message, 'error');
  }
}

// =========================================================================
// 1. TERIMA DATA 1-KLIK DARI SARAN KIRIM DC (ANALITIK)
// =========================================================================
function muatDariSaranDC(cabangTujuan, listSaran) {
  switchTab('mutasi-stok');
  if (typeof switchMutasiSubTab === 'function') switchMutasiSubTab('kirim');

  if (document.getElementById('mutasiUnitAsal')) document.getElementById('mutasiUnitAsal').value = 'Gudang Pusat';
  if (document.getElementById('mutasiUnitTujuan')) document.getElementById('mutasiUnitTujuan').value = cabangTujuan;
  if (document.getElementById('mutasiCatatan')) document.getElementById('mutasiCatatan').value = 'Auto-Replenishment dari Saran Kirim DC';

  window.mutasiCart = listSaran.map(s => ({
    barcode: String(s.barcode || s.nama),
    nama: s.nama,
    stok_asal: Number(s.stok_dc) || 0,
    qty: Number(s.saran_kirim) || 1
  }));

  if (typeof renderCartMutasi === 'function') renderCartMutasi();
  showToast(`${listSaran.length} barang otomatis masuk keranjang Mutasi DC!`, 'success');
}

// =========================================================================
// 1. TERIMA DATA 1-KLIK DARI SARAN KIRIM DC (ANALITIK)
// =========================================================================
async function muatDariSaranDC(cabangTujuan, listSaran) {
  showLoading('Memuat barang dari Gudang Pusat (DC)...');
  try {
    var barcodes = listSaran.map(s => String(s.barcode || '').trim()).filter(Boolean);
    const { data: dcItems } = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', 'Gudang Pusat')
      .in('barcode', barcodes);

    var dcMap = {};
    (dcItems || []).forEach(b => {
      dcMap[String(b.barcode || '').trim()] = b;
    });

    hideLoading();
    switchTab('mutasi-stok');
    if (typeof switchMutasiSubTab === 'function') switchMutasiSubTab('kirim');

    if (document.getElementById('mutasiUnitAsal')) document.getElementById('mutasiUnitAsal').value = 'Gudang Pusat';
    if (document.getElementById('mutasiUnitTujuan')) document.getElementById('mutasiUnitTujuan').value = cabangTujuan;
    if (document.getElementById('mutasiCatatan')) document.getElementById('mutasiCatatan').value = 'Auto-Replenishment dari Saran Kirim DC';

    window.mutasiCart = [];
    listSaran.forEach(s => {
      var bc = String(s.barcode || '').trim();
      var ref = dcMap[bc];
      if (ref && Number(ref.qty) > 0) {
        window.mutasiCart.push({
          id: ref.id,
          barcode: ref.barcode || '',
          nama: ref.nama,
          kategori: ref.kategori || 'Lainnya',
          harga_beli: Number(ref.harga_beli) || 0,
          harga_jual: Number(ref.harga_jual) || 0,
          supplier: ref.supplier || '',
          stok_asal: Number(ref.qty) || 0,
          qty: Math.min(Number(s.saran_kirim) || 1, Number(ref.qty))
        });
      }
    });

    renderMutasiCart();
    showToast(`${window.mutasiCart.length} barang otomatis masuk keranjang Mutasi DC!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal memuat ke mutasi: ' + err.message, 'error');
  }
}

// =========================================================================
// 2. CETAK SURAT JALAN MUTASI DC (A4 RESMI BERTANDA TANGAN)
// =========================================================================
async function cetakSuratJalanMutasi(mutasiId) {
  showLoading('Menyiapkan Surat Jalan A4...');
  try {
    const { data: hdr, error: errH } = await supaClient
      .from('mutasi_stok')
      .select('*')
      .eq('id', mutasiId)
      .single();
    if (errH) throw errH;

    var items = hdr.items || [];
    items = [...items].sort((a, b) => String(a.lokasi_rak || 'ZZZ').localeCompare(String(b.lokasi_rak || 'ZZZ')));
    hideLoading();

    var totalQty = 0;
    var rowsHtml = items.map((it, idx) => {
      var q = Number(it.qty) || 0;
      totalQty += q;
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="font-family:monospace;">${it.barcode || '-'}</td>
          <td><b>${it.nama_barang || it.nama || '-'}</b></td>
          <td style="text-align:center;font-weight:900;">${q}</td>
          <td style="text-align:center;">[ &nbsp;&nbsp;&nbsp; ]</td>
          <td></td>
        </tr>`;
    }).join('');

    var printWin = window.open('', '_blank', 'width=900,height=700');
    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Surat Jalan - ${hdr.no_mutasi || mutasiId}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 12px; margin: 0; }
          .header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
          .title { font-size: 18px; font-weight: 900; letter-spacing: 0.5px; }
          .sub { font-size: 11px; color: #475569; margin-top: 2px; }
          .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px; border-radius: 6px; margin-bottom: 14px; font-size: 11px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
          th, td { border: 1px solid #334155; padding: 6px 8px; }
          th { background: #e2e8f0; text-transform: uppercase; font-size: 10px; }
          .sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; text-align: center; margin-top: 30px; font-size: 11px; }
          .sign-space { height: 60px; }
          .sign-line { border-top: 1px solid #0f172a; padding-top: 4px; font-weight: 700; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="title">SURAT JALAN / TRANSFER STOK (DC)</div>
            <div class="sub">ISLAM MART • Sistem Distribusi Terpadu</div>
          </div>
          <div style="text-align:right;font-family:monospace;font-size:12px;">
            <b>No: ${hdr.no_mutasi || '-'}</b><br>
            Status: ${(hdr.status || 'Dikirim').toUpperCase()}
          </div>
        </div>

        <div class="meta">
          <div>
            <b>Unit Asal:</b> ${hdr.unit_asal || '-'}<br>
            <b>Unit Tujuan:</b> ${hdr.unit_tujuan || '-'}<br>
            <b>Tanggal Kirim:</b> ${hdr.tanggal || '-'}
          </div>
          <div>
            <b>Petugas Kirim:</b> ${hdr.petugas_kirim || '-'}<br>
            <b>Petugas Terima:</b> ${hdr.petugas_terima || '-'}<br>
            <b>Catatan / Supir:</b> ${hdr.catatan || '-'}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:32px;">No</th>
              <th style="width:120px;">Barcode</th>
              <th>Nama Barang</th>
              <th style="width:70px;">Qty Kirim</th>
              <th style="width:75px;">Cek Fisik</th>
              <th style="width:120px;">Ket / Selisih</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr style="background:#f1f5f9;font-weight:900;">
              <td colspan="3" style="text-align:right;">TOTAL BARANG DIKIRIM:</td>
              <td style="text-align:center;">${totalQty} pcs</td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
        </table>

        <div class="sign-grid">
          <div>
            <div>Disiapkan Oleh (Admin DC),</div>
            <div class="sign-space"></div>
            <div class="sign-line">${hdr.petugas_kirim || '( ........................... )'}</div>
          </div>
          <div>
            <div>Pengantar / Driver,</div>
            <div class="sign-space"></div>
            <div class="sign-line">( ........................... )</div>
          </div>
          <div>
            <div>Diterima Oleh (Cabang),</div>
            <div class="sign-space"></div>
            <div class="sign-line">${hdr.petugas_terima || '( ........................... )'}</div>
          </div>
        </div>

        <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };<\/script>
      </body>
      </html>
    `);
    printWin.document.close();
  } catch (err) {
    hideLoading();
    showToast('Gagal mencetak Surat Jalan: ' + err.message, 'error');
  }
}

function inputDusMutasi(idx) {
  var it = window.mutasiCart[idx];
  if (!it) return;
  var jmlDus = prompt(`Kirim "${it.nama}" berapa Dus/Karton?`, '1');
  if (!jmlDus) return;
  var isiPerDus = prompt(`1 Dus isi berapa Pcs?`, String(it.isi_per_dus || 12));
  if (!isiPerDus) return;

  var totalPcs = (parseInt(jmlDus, 10) || 0) * (parseInt(isiPerDus, 10) || 1);
  if (totalPcs <= 0) return;
  ubahQtyMutasi(idx, totalPcs);
}