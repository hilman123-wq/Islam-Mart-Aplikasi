// =========================================================================
// MODUL RETUR SUPPLIER & BAD STOCK (BARANG RUSAK / EXPIRED)
// =========================================================================
window.selectedReturItem = null;

function initReturTab() {
  var tglEl = document.getElementById('returTanggal');
  if (tglEl && !tglEl.value) tglEl.value = new Date().toISOString().split('T')[0];

  // Kunci unit otomatis jika staf Gudang Cabang (Banin/Banat)
  var roleStr = String(currentUser ? currentUser.role : '').toLowerCase();
  var imStr = String(currentUser ? currentUser.im : '').toLowerCase();
  var isAdmin = (typeof isUserAdmin === 'function' && isUserAdmin(currentUser)) || roleStr.includes('kepala administrasi');
  var isDC = roleStr.includes('gudang pusat') || imStr.includes('gudang pusat');

  var selUnit = document.getElementById('returUnitToko');
  if (selUnit) {
    if (!isAdmin && !isDC) {
      selUnit.value = imStr.includes('banat') ? 'Banat' : 'Banin';
      selUnit.disabled = true;
    } else {
      selUnit.disabled = false;
      if (isDC && !isAdmin) selUnit.value = 'Gudang Pusat';
    }
  }

  loadRiwayatRetur();
}

async function cariBarangRetur(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var q = document.getElementById('returScanInput').value.trim();
  var unit = document.getElementById('returUnitToko').value;
  if (!q) return;

  showLoading('Mencari barang di ' + unit + '...');
  try {
    var cleanQ = q.replace(/,/g, ' ');
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', unit)
      .or(`barcode.eq.${cleanQ},nama.ilike.%${cleanQ}%`)
      .limit(20);

    hideLoading();
    if (error) throw error;
    if (!data || data.length === 0) {
      return showToast('Barang tidak ditemukan di ' + unit + '!', 'error');
    }

    if (data.length === 1 || data[0].barcode === q) {
      pilihBarangRetur(data[0]);
    } else {
      tampilkanModalPilihBarangRetur(data);
    }
  } catch (err) {
    hideLoading();
    showToast('Gagal mencari: ' + err.message, 'error');
  }
}

function tampilkanModalPilihBarangRetur(list) {
  var wrap = document.getElementById('returPilihBarangList');
  wrap.innerHTML = '';
  list.forEach(b => {
    var div = document.createElement('div');
    div.className = 'p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-rose-50 flex items-center justify-between gap-2 transition';
    div.onclick = () => {
      pilihBarangRetur(b);
      document.getElementById('returPilihBarangModal').style.display = 'none';
    };
    div.innerHTML = `
      <div class="min-w-0">
        <div class="font-black text-xs text-slate-800 truncate">${b.nama}</div>
        <div class="text-[10px] font-mono text-slate-500">${b.barcode || '-'} • Stok: <b>${b.qty || 0}</b> • Modal: Rp ${Number(b.harga_beli || 0).toLocaleString('id-ID')}</div>
      </div>
      <span class="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-[10px] font-black shrink-0">Pilih</span>
    `;
    wrap.appendChild(div);
  });
  document.getElementById('returPilihBarangModal').style.display = 'flex';
}

function pilihBarangRetur(b) {
  window.selectedReturItem = b;
  document.getElementById('returScanInput').value = b.barcode || b.nama;
  document.getElementById('returBarangTerpilih').innerText = `${b.nama} (Stok: ${b.qty || 0} | Modal: Rp ${Number(b.harga_beli || 0).toLocaleString('id-ID')})`;
  if (document.getElementById('returSupplier')) {
    document.getElementById('returSupplier').value = b.supplier || '';
  }
  document.getElementById('returQty').value = 1;
  document.getElementById('returQty').focus();
}

function getReturUserScope() {
  var roleStr = String(currentUser ? currentUser.role : '').toLowerCase();
  var imStr = String(currentUser ? currentUser.im : '').toLowerCase();
  var isAdmin = (typeof isUserAdmin === 'function' && isUserAdmin(currentUser)) || roleStr.includes('kepala administrasi');
  var isDC = roleStr.includes('gudang pusat') || imStr.includes('gudang pusat');
  var unitCabang = imStr.includes('banat') ? 'Banat' : (imStr.includes('daycare') ? 'Kantin Daycare' : 'Banin');
  return { isAdmin, isDC, unitCabang };
}

async function simpanBadStockRetur(e) {
  e.preventDefault();
  if (!window.selectedReturItem) return showToast('Cari dan pilih barang terlebih dahulu!', 'error');

  var scope = getReturUserScope();
  var b = window.selectedReturItem;
  var unit = document.getElementById('returUnitToko').value;
  var jenis = document.getElementById('returJenis').value;
  var tanggal = document.getElementById('returTanggal').value;
  var qty = parseInt(document.getElementById('returQty').value, 10) || 0;
  var supplier = document.getElementById('returSupplier').value.trim();
  var alasan = document.getElementById('returAlasan').value.trim();

  var stokSaatIni = Number(b.qty) || 0;
  if (qty <= 0) return showToast('Jumlah (Qty) harus lebih dari 0!', 'error');
  if (qty > stokSaatIni) return showToast('Qty melebihi stok tersedia (' + stokSaatIni + ')!', 'error');

  var hargaModal = Number(b.harga_beli) || 0;
  var totalNilai = qty * hargaModal;
  var stokBaru = stokSaatIni - qty;
  var isCabangKirimKeDC = !scope.isDC && !scope.isAdmin;
  var statusAwal = isCabangKirimKeDC ? 'Dikirim ke DC' : 'Diproses DC';
  var labelJenis = jenis === 'RETUR_SUPPLIER' ? 'RETUR SUPPLIER' : 'BAD STOCK';

  var pesanKonfirm = isCabangKirimKeDC
    ? `Serahkan ${labelJenis} "${b.nama}" (${qty} pcs) ke Gudang Pusat (DC)?\nStok ${unit} akan berkurang menjadi ${stokBaru}.`
    : `Catat & proses langsung ${labelJenis} "${b.nama}" (${qty} pcs) di ${unit}?`;

  if (!confirm(pesanKonfirm)) return;

  showLoading('Menyimpan catatan & memotong stok...');
  try {
    // 1. Potong stok di master_barang
    const { error: errUpd } = await supaClient.from('master_barang').update({ qty: stokBaru }).eq('id', b.id);
    if (errUpd) throw errUpd;

    // 2. Simpan ke tabel bad_stock_retur
    const { error: errIns } = await supaClient.from('bad_stock_retur').insert([{
      tanggal: tanggal,
      unit_toko: unit,
      jenis: jenis,
      barcode: b.barcode || '',
      nama_barang: b.nama,
      supplier: supplier || b.supplier || '-',
      qty: qty,
      harga_modal: hargaModal,
      total_nilai: totalNilai,
      alasan: alasan || '-',
      petugas: currentUser ? currentUser.nama : 'Staf',
      status: statusAwal,
      petugas_dc: isCabangKirimKeDC ? null : (currentUser ? currentUser.nama : 'DC'),
      waktu_proses_dc: isCabangKirimKeDC ? null : new Date().toISOString()
    }]);
    if (errIns) throw errIns;

    // 3. Catat ke Kartu Stok
    if (typeof catatKartuStok === 'function') {
      await catatKartuStok({
        unit_toko: unit,
        barcode: b.barcode,
        nama_barang: b.nama,
        jenis_mutasi: isCabangKirimKeDC ? 'KIRIM BS/RETUR KE DC' : labelJenis,
        qty_perubahan: -qty,
        stok_akhir: stokBaru,
        referensi: alasan || labelJenis
      });
    }

    if (typeof recordSystemLog === 'function') {
      recordSystemLog(labelJenis, `${b.nama} (-${qty} pcs) di ${unit} [${statusAwal}]`);
    }

    hideLoading();
    showToast(isCabangKirimKeDC ? 'Berhasil dikirim ke Gudang Pusat (DC)!' : 'Berhasil dicatat & diproses!', 'success');

    window.selectedReturItem = null;
    document.getElementById('returScanInput').value = '';
    document.getElementById('returBarangTerpilih').innerText = 'Belum ada barang dipilih';
    document.getElementById('returQty').value = 1;
    document.getElementById('returAlasan').value = '';
    window.isMasterLoaded = false;
    loadRiwayatRetur();
  } catch (err) {
    hideLoading();
    showToast('Gagal menyimpan: ' + err.message, 'error');
  }
}

async function loadRiwayatRetur() {
  var tb = document.getElementById('returHistoryTableBody');
  if (!tb) return;

  var scope = getReturUserScope();
  var filterJenis = document.getElementById('returFilterJenis') ? document.getElementById('returFilterJenis').value : 'ALL';
  var filterUnit = document.getElementById('returFilterUnit') ? document.getElementById('returFilterUnit').value : 'ALL';

  tb.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-rose-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Memuat riwayat...</td></tr>';
  try {
    let q = supaClient.from('bad_stock_retur').select('*').order('created_at', { ascending: false }).limit(100);
    if (filterJenis !== 'ALL') q = q.eq('jenis', filterJenis);

    // Cabang hanya melihat data unitnya sendiri; DC & Admin melihat semua
    if (!scope.isAdmin && !scope.isDC) {
      q = q.eq('unit_toko', scope.unitCabang);
    } else if (filterUnit !== 'ALL') {
      q = q.eq('unit_toko', filterUnit);
    }

    const { data, error } = await q;
    if (error) throw error;

    var sumBadStock = 0;
    var sumRetur = 0;
    (data || []).forEach(r => {
      if (r.jenis === 'BAD_STOCK') sumBadStock += Number(r.total_nilai) || 0;
      else sumRetur += Number(r.total_nilai) || 0;
    });

    if (document.getElementById('returSumBadStock')) document.getElementById('returSumBadStock').innerText = 'Rp ' + sumBadStock.toLocaleString('id-ID');
    if (document.getElementById('returSumRetur')) document.getElementById('returSumRetur').innerText = 'Rp ' + sumRetur.toLocaleString('id-ID');

    if (!data || data.length === 0) {
      tb.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-slate-400">Belum ada catatan Bad Stock / Retur.</td></tr>';
      return;
    }

    tb.innerHTML = data.map(r => {
      var isRetur = r.jenis === 'RETUR_SUPPLIER';
      var badgeJenis = isRetur
        ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">RETUR SUPPLIER</span>'
        : '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">BAD STOCK</span>';

      var isPendingDC = r.status === 'Dikirim ke DC';
      var statusAksiHtml = '';
      if (isPendingDC) {
        if (scope.isDC || scope.isAdmin) {
          statusAksiHtml = `<button type="button" onclick="prosesReturOlehDC('${r.id}', '${String(r.nama_barang).replace(/'/g, "\\'")}', ${r.qty})"
            class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-black shadow-xs active:scale-95 transition">
            ✔ Terima & Proses DC
          </button>`;
        } else {
          statusAksiHtml = '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">🚚 Menunggu DC</span>';
        }
      } else {
        statusAksiHtml = `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">✔ Diproses DC</span>
          <div class="text-[9px] text-slate-400 mt-0.5">${r.petugas_dc || '-'}</div>`;
      }

      return `<tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3 font-mono text-[11px] text-slate-500">${r.tanggal}<div class="text-[9px] font-bold text-slate-400">${r.unit_toko}</div></td>
        <td class="py-2.5 px-3">${badgeJenis}</td>
        <td class="py-2.5 px-3"><div class="font-black text-slate-800">${r.nama_barang}</div><div class="text-[10px] text-slate-400">Sup: ${r.supplier || '-'}</div></td>
        <td class="py-2.5 px-3 text-center font-black text-rose-600">-${r.qty}</td>
        <td class="py-2.5 px-3 text-right font-mono font-bold text-slate-700">Rp ${Number(r.total_nilai || 0).toLocaleString('id-ID')}</td>
        <td class="py-2.5 px-3 text-[11px] text-slate-600">${r.alasan || '-'}<div class="text-[9px] text-slate-400">Oleh: ${r.petugas || '-'}</div></td>
        <td class="py-2.5 px-3 text-center">${statusAksiHtml}</td>
      </tr>`;
    }).join('');
  } catch (err) {
    tb.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-rose-500">Gagal memuat: ' + err.message + '</td></tr>';
  }
}

async function prosesReturOlehDC(id, namaBarang, qty) {
  if (!confirm(`Konfirmasi barang "${namaBarang}" (${qty} pcs) sudah diterima fisik di Gudang Pusat (DC) dan selesai diproses?`)) return;

  showLoading('Memproses penyelesaian di DC...');
  try {
    const { error } = await supaClient
      .from('bad_stock_retur')
      .update({
        status: 'Diproses DC',
        petugas_dc: currentUser ? currentUser.nama : 'DC',
        waktu_proses_dc: new Date().toISOString()
      })
      .eq('id', id);

    hideLoading();
    if (error) throw error;
    if (typeof recordSystemLog === 'function') {
      recordSystemLog('PROSES RETUR DC', `Menyelesaikan retur/BS "${namaBarang}" (${qty} pcs)`);
    }
    showToast('Retur / Bad Stock berhasil diproses oleh DC!', 'success');
    loadRiwayatRetur();
  } catch (err) {
    hideLoading();
    showToast('Gagal memproses: ' + err.message, 'error');
  }
}   