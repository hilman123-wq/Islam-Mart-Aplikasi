// =========================================================================
// MODUL INPUT PEMBELIAN GUDANG (BARANG MASUK & KARTU STOK)
// =========================================================================

window.beliCart = [];

function initPembelianTab() {
  var tglEl = document.getElementById('beliTanggal');
  if (tglEl && !tglEl.value) {
    tglEl.value = new Date().toISOString().split('T')[0];
  }
  if (currentUser && currentUser.im && document.getElementById('beliUnitToko')) {
    var u = currentUser.im;
    if (u === 'Banin' || u === 'Banat') {
      document.getElementById('beliUnitToko').value = u;
    }
  }
  switchBeliSubTab('input');
}

function switchBeliSubTab(mode) {
  var tabIn = document.getElementById('beliSubTabInput');
  var tabRiw = document.getElementById('beliSubTabRiwayat');
  var btnIn = document.getElementById('btnBeliSubInput');
  var btnRiw = document.getElementById('btnBeliSubRiwayat');

  if (mode === 'input') {
    if (tabIn) tabIn.style.display = 'block';
    if (tabRiw) tabRiw.style.display = 'none';
    if (btnIn) btnIn.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-blue-600 text-white shadow-sm';
    if (btnRiw) btnRiw.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-600 hover:bg-slate-50';
  } else {
    if (tabIn) tabIn.style.display = 'none';
    if (tabRiw) tabRiw.style.display = 'block';
    if (btnRiw) btnRiw.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-blue-600 text-white shadow-sm';
    if (btnIn) btnIn.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-600 hover:bg-slate-50';
    loadRiwayatPembelian();
  }
}

function onBeliMetodeChange() {
  var metode = document.getElementById('beliMetodeBayar').value;
  var wrapJT = document.getElementById('beliWrapJatuhTempo');
  if (wrapJT) wrapJT.style.display = (metode === 'Tempo') ? 'block' : 'none';
}

async function cariBarangBeli(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var inp = document.getElementById('beliScanInput');
  var keyword = inp.value.trim();
  if (!keyword) return;

  var unitToko = document.getElementById('beliUnitToko').value;
  var cleanKey = keyword.replace(/,/g, ' ');

  showLoading('Mencari di Master ' + unitToko + '...');
  try {
    // 1. Cari langsung di unit tujuan
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', unitToko)
      .or(`barcode.eq.${cleanKey},nama.ilike.%${cleanKey}%`)
      .limit(25);

    if (error) throw error;

    if (data && data.length > 0) {
      hideLoading();
      var exact = data.find(b => String(b.barcode) === keyword);
      if (exact || data.length === 1) {
        tambahKeDaftarBeli(exact || data[0]);
        inp.value = '';
        inp.focus();
      } else {
        tampilkanModalPilihBeli(data);
      }
      return;
    }

    // 2. Jika belum ada di unit ini, cek apakah sudah terdaftar di unit lain (Banin/Banat)
    const { data: lainList, error: errLain } = await supaClient
      .from('master_barang')
      .select('*')
      .neq('im', unitToko)
      .or(`barcode.eq.${cleanKey},nama.ilike.%${cleanKey}%`)
      .limit(10);

    hideLoading();
    if (errLain) throw errLain;

    if (lainList && lainList.length > 0) {
      var ref = lainList.find(b => String(b.barcode) === keyword) || lainList[0];
      if (confirm(`"${ref.nama}" (${ref.barcode || '-'}) sudah ada di unit ${ref.im}, tapi belum terdaftar di ${unitToko}.\n\nSalin data barang ini ke ${unitToko} dan masukkan ke faktur?`)) {
        showLoading('Menyalin master barang ke ' + unitToko + '...');
        const payload = {
          barcode: ref.barcode || ('899' + Date.now().toString().slice(-9)),
          nama: ref.nama,
          kategori: ref.kategori || 'Lainnya',
          im: unitToko,
          qty: 0,
          harga_beli: Number(ref.harga_beli) || 0,
          harga_jual: Number(ref.harga_jual) || 0,
          isi_per_dus: Number(ref.isi_per_dus) || 1,
          lokasi_rak: '',
          supplier: ref.supplier || ''
        };
        const { data: baru, error: errIns } = await supaClient
          .from('master_barang')
          .insert([payload])
          .select()
          .single();
        hideLoading();
        if (errIns) throw errIns;

        window.isMasterLoaded = false;
        tambahKeDaftarBeli(baru || payload);
        inp.value = '';
        inp.focus();
        showToast(`"${ref.nama}" disalin ke ${unitToko} & masuk keranjang!`, 'success');
        return;
      }
    }

    showToast('Barang tidak ditemukan di Master ' + unitToko + '!', 'error');
    inp.select();
  } catch (err) {
    hideLoading();
    showToast('Error cari barang: ' + err.message, 'error');
  }
}

function tampilkanModalPilihBeli(list) {
  var wrap = document.getElementById('beliPilihBarangList');
  wrap.innerHTML = '';
  list.forEach(b => {
    var hBeli = Number(b.harga_beli || b.hargaBeli || 0);
    var div = document.createElement('div');
    div.className = 'p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-blue-50 flex justify-between items-center transition';
    div.onclick = () => {
      tambahKeDaftarBeli(b);
      document.getElementById('beliPilihBarangModal').style.display = 'none';
      document.getElementById('beliScanInput').value = '';
      document.getElementById('beliScanInput').focus();
    };
    div.innerHTML = `
      <div>
        <div class="font-black text-xs text-slate-800">${b.nama}</div>
        <div class="text-[10px] font-mono text-slate-500">${b.barcode || '-'} • Stok: ${b.qty ?? 0}</div>
      </div>
      <div class="font-mono font-bold text-xs text-blue-700">Modal: Rp ${hBeli.toLocaleString('id-ID')}</div>
    `;
    wrap.appendChild(div);
  });
  document.getElementById('beliPilihBarangModal').style.display = 'flex';
}

function recalcItemBeli(it) {
  var qBayar = Math.max(0, parseInt(it.qty_bayar, 10) || 0);
  var qBonus = Math.max(0, parseInt(it.qty_bonus, 10) || 0);
  if (qBayar === 0 && qBonus === 0) qBayar = 1;

  var hSatuan = Math.max(0, Number(it.harga_beli_satuan) || 0);
  var totalQty = qBayar + qBonus;
  var subtotal = qBayar * hSatuan;

  it.qty_bayar = qBayar;
  it.qty_bonus = qBonus;
  it.qty = totalQty;
  it.harga_beli_satuan = hSatuan;
  it.subtotal = subtotal;
  // Jika ada bonus, HPP per pcs otomatis dirata-rata agar nilai modal akurat & tidak Rp 0
  it.harga_beli = (qBayar > 0 && totalQty > 0)
    ? Math.round(subtotal / totalQty)
    : (Number(it.harga_beli_lama) || hSatuan);
}

function tambahKeDaftarBeli(barang) {
  var bc = String(barang.barcode || barang.nama);
  var hBeli = Number(barang.harga_beli || barang.hargaBeli || 0);

  var idx = window.beliCart.findIndex(x => x.barcode === bc);
  if (idx >= 0) {
    window.beliCart[idx].qty_bayar = (Number(window.beliCart[idx].qty_bayar) || 0) + 1;
    recalcItemBeli(window.beliCart[idx]);
  } else {
    var itemBaru = {
      barcode: bc,
      nama: barang.nama,
      qty_bayar: 1,
      qty_bonus: 0,
      qty: 1,
      harga_beli_satuan: hBeli,
      harga_beli: hBeli,
      expired_date: '',
      subtotal: hBeli,
      harga_beli_lama: hBeli,
      harga_jual: Number(barang.harga_jual) || 0,
      isi_per_dus: Number(barang.isi_per_dus) || 1
    };
    recalcItemBeli(itemBaru);
    window.beliCart.unshift(itemBaru);
  }
  renderDaftarBeli();
}

function updateItemBeli(idx, field, val) {
  var it = window.beliCart[idx];
  if (!it) return;
  if (field === 'qty') {
    it.qty_bayar = Math.max(0, parseInt(val, 10) || 0);
  } else if (field === 'harga_beli') {
    it.harga_beli_satuan = Math.max(0, Number(val) || 0);
  } else if (field === 'expired_date') {
    it.expired_date = val;
  }
  recalcItemBeli(it);
  renderDaftarBeli();
}

function renderDaftarBeli() {
  var tb = document.getElementById('beliCartTableBody');
  var ringkasan = hitungRingkasanFakturBeli();

  document.getElementById('beliGrandTotalDisplay').innerText = 'Rp ' + ringkasan.grandTotal.toLocaleString('id-ID');
  var elBreak = document.getElementById('beliBreakdownText');
  if (elBreak) {
    var parts = [`Subtotal: Rp ${ringkasan.bruto.toLocaleString('id-ID')}`];
    if (ringkasan.diskon > 0) parts.push(`Diskon: -Rp ${ringkasan.diskon.toLocaleString('id-ID')}`);
    if (ringkasan.ppnRp > 0) parts.push(`PPN ${ringkasan.ppnPersen}%: +Rp ${ringkasan.ppnRp.toLocaleString('id-ID')}`);
    if (ringkasan.ongkir > 0) parts.push(`Ongkir: +Rp ${ringkasan.ongkir.toLocaleString('id-ID')}`);
    elBreak.innerText = parts.join(' • ');
  }

  if (window.beliCart.length === 0) {
    tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada barang. Scan atau cari barang di atas.</td></tr>';
    return;
  }

  var html = '';
  window.beliCart.forEach((it, idx) => {
    var qBayar = Number(it.qty_bayar ?? it.qty) || 0;
    var qBonus = Number(it.qty_bonus) || 0;
    var hSatuan = Number(it.harga_beli_satuan ?? it.harga_beli) || 0;
    var hbEfektif = Number(it.harga_beli) || 0;
    var hbLama = Number(it.harga_beli_lama) || 0;
    var hj = Number(it.harga_jual) || 0;

    var infoBonus = qBonus > 0
      ? `<div class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
           🎁 +${qBonus} Bonus (Total: ${it.qty} Pcs)
           <button type="button" onclick="hapusBonusPembelian(${idx})" class="text-rose-600 ml-1" title="Hapus Bonus">✕</button>
         </div>`
      : '';

    var infoHarga = '';
    if (qBonus > 0 && qBayar > 0) {
      infoHarga += `<div class="mt-0.5 text-right text-[10px] font-bold text-emerald-700">HPP Efektif: Rp ${hbEfektif.toLocaleString('id-ID')}/pcs</div>`;
    }
    if (hj > 0 && hbEfektif >= hj) {
      infoHarga += `<div class="mt-0.5 flex items-center justify-end gap-1 text-[10px] font-black text-rose-600 animate-pulse">
        <span>⚠ RUGI! Jual Rp ${hj.toLocaleString('id-ID')}</span>
        <button type="button" onclick="ubahHargaJualCepat(${idx})" class="px-1.5 py-0.5 bg-rose-600 text-white rounded text-[9px] hover:bg-rose-700">Ubah</button>
      </div>`;
    } else if (hbLama > 0 && hbEfektif > hbLama) {
      infoHarga += `<div class="mt-0.5 flex items-center justify-end gap-1 text-[10px] font-bold text-amber-700">
        <span>▲ Naik (Lama: ${hbLama.toLocaleString('id-ID')})</span>
        ${hj > 0 ? `<button type="button" onclick="ubahHargaJualCepat(${idx})" class="px-1.5 py-0.5 bg-amber-100 border border-amber-300 text-amber-800 rounded text-[9px] font-black">Jual: ${hj.toLocaleString('id-ID')}</button>` : ''}
      </div>`;
    } else if (hj > 0) {
      infoHarga += `<div class="mt-0.5 text-right text-[9px] text-slate-400">
        Jual: Rp ${hj.toLocaleString('id-ID')} <button type="button" onclick="ubahHargaJualCepat(${idx})" class="text-blue-500 underline ml-1">Edit</button>
      </div>`;
    }

    html += `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3">
          <div class="font-black text-slate-800">${it.nama}</div>
          <div class="text-[10px] font-mono text-slate-400">${it.barcode}</div>
          ${infoBonus}
        </td>
        <td class="py-2.5 px-2 text-center">
          <div class="flex items-center justify-center gap-1">
            <input type="number" min="0" value="${qBayar}" onchange="updateItemBeli(${idx}, 'qty', this.value)"
              class="w-16 p-1.5 bg-slate-50 border rounded-lg text-center font-black text-slate-800" title="Qty Beli Berbayar">
            <button type="button" onclick="hitungDusPembelian(${idx})" title="Input pakai Dus/Karton"
              class="px-1.5 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-lg text-[10px] font-black">Dus</button>
            <button type="button" onclick="inputBonusPembelian(${idx})" title="Tambah Bonus Barang Gratis"
              class="px-1.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg text-[10px] font-black">+Bonus</button>
          </div>
        </td>
        <td class="py-2.5 px-2 text-right">
          <input type="number" min="0" value="${hSatuan}" onchange="updateItemBeli(${idx}, 'harga_beli', this.value)"
            class="w-28 p-1.5 bg-slate-50 border rounded-lg text-right font-mono font-bold text-slate-800">
          ${infoHarga}
        </td>
        <td class="py-2.5 px-2 text-center">
          <input type="date" value="${it.expired_date || ''}" onchange="updateItemBeli(${idx}, 'expired_date', this.value)"
            class="w-32 p-1.5 bg-slate-50 border rounded-lg text-[11px] font-semibold text-slate-700">
        </td>
        <td class="py-2.5 px-3 text-right font-mono font-black text-blue-700">Rp ${Number(it.subtotal).toLocaleString('id-ID')}</td>
        <td class="py-2.5 px-2 text-center">
          <button type="button" onclick="hapusItemBeli(${idx})" class="text-rose-400 hover:text-rose-600"><i class="fa-solid fa-trash-can"></i></button>
        </td>
      </tr>
    `;
  });
  tb.innerHTML = html;
}

function hapusItemBeli(idx) {
  window.beliCart.splice(idx, 1);
  renderDaftarBeli();
}

function kosongkanDaftarBeli(silent) {
  if (!silent && window.beliCart.length > 0 && !confirm('Kosongkan daftar barang masuk?')) return;
  window.beliCart = [];
  renderDaftarBeli();
}

function hitungRingkasanFakturBeli() {
  var bruto = window.beliCart.reduce((acc, it) => acc + (Number(it.subtotal) || 0), 0);
  var diskon = Number(document.getElementById('beliDiskonRp')?.value) || 0;
  var ppnPersen = Number(document.getElementById('beliPpnPersen')?.value) || 0;
  var ongkir = Number(document.getElementById('beliOngkirRp')?.value) || 0;
  var setelahDiskon = Math.max(0, bruto - diskon);
  var ppnRp = Math.round(setelahDiskon * (ppnPersen / 100));
  var grandTotal = setelahDiskon + ppnRp + ongkir;
  return { bruto, diskon, ppnPersen, ppnRp, ongkir, grandTotal };
}

async function simpanFakturPembelian() {
  if (window.beliCart.length === 0) return showToast('Daftar barang masih kosong!', 'error');

  var unitToko = document.getElementById('beliUnitToko').value;
  var noFaktur = document.getElementById('beliNoFaktur').value.trim();
  var tanggal = document.getElementById('beliTanggal').value;
  var supplier = document.getElementById('beliSupplier').value.trim();
  var metode = document.getElementById('beliMetodeBayar').value;
  var jatuhTempo = (metode === 'Tempo') ? (document.getElementById('beliJatuhTempo').value || null) : null;
  var catatan = document.getElementById('beliCatatan').value.trim();

  if (!noFaktur) return showToast('Nomor Faktur / Nota wajib diisi!', 'error');
  if (!supplier) return showToast('Nama Supplier wajib diisi!', 'error');
  if (metode === 'Tempo' && !jatuhTempo) return showToast('Tanggal Jatuh Tempo wajib diisi untuk pembayaran Tempo!', 'error');

  var ringkasan = hitungRingkasanFakturBeli();
  var totalNominal = ringkasan.grandTotal;
  var infoTambahan = [];
  if (ringkasan.diskon > 0) infoTambahan.push(`Diskon: -Rp ${ringkasan.diskon.toLocaleString('id-ID')}`);
  if (ringkasan.ppnRp > 0) infoTambahan.push(`PPN ${ringkasan.ppnPersen}%: +Rp ${ringkasan.ppnRp.toLocaleString('id-ID')}`);
  if (ringkasan.ongkir > 0) infoTambahan.push(`Ongkir: +Rp ${ringkasan.ongkir.toLocaleString('id-ID')}`);
  if (infoTambahan.length > 0) catatan = (catatan ? catatan + ' | ' : '') + '[' + infoTambahan.join(', ') + ']';

  var listBonus = window.beliCart.filter(x => Number(x.qty_bonus) > 0).map(x => `${x.nama} +${x.qty_bonus} Pcs`);
  if (listBonus.length > 0) infoTambahan.push(`Bonus Gratis: ${listBonus.join(', ')}`);
  if (!confirm(`Simpan Faktur ${noFaktur} (${window.beliCart.length} barang) senilai Rp ${totalNominal.toLocaleString('id-ID')}?\nStok di Master Barang ${unitToko} akan langsung bertambah.`)) return;

  showLoading('Menyimpan faktur & menambah stok...');
  try {
    const { error } = await supaClient.rpc('proses_pembelian_gudang', {
      p_no_faktur: noFaktur,
      p_tanggal: tanggal,
      p_unit_toko: unitToko,
      p_supplier: supplier,
      p_metode_bayar: metode,
      p_jatuh_tempo: jatuhTempo,
      p_total_nominal: totalNominal,
      p_catatan: catatan,
      p_petugas: currentUser ? currentUser.nama : 'Gudang',
      p_items: window.beliCart
    });

    hideLoading();
    if (error) throw error;

    showToast('Faktur berhasil disimpan! Stok Master & Kartu Stok diperbarui.', 'success');
    if (typeof recordSystemLog === 'function') {
      recordSystemLog('PEMBELIAN GUDANG', `Input faktur ${noFaktur} (${supplier}) - ${unitToko} Rp ${totalNominal.toLocaleString('id-ID')}`);
    }

    if (window.activePOBeingProcessed && window.activePOBeingProcessed.id) {
      await supaClient.from('purchase_order_dc').update({
        status: 'Selesai',
        no_faktur_ref: noFaktur
      }).eq('id', window.activePOBeingProcessed.id);
      window.activePOBeingProcessed = null;
    }
    
    // Reset Form
    window.beliCart = [];
    document.getElementById('beliNoFaktur').value = '';
    document.getElementById('beliCatatan').value = '';
    if (document.getElementById('beliDiskonRp')) document.getElementById('beliDiskonRp').value = 0;
    if (document.getElementById('beliPpnPersen')) document.getElementById('beliPpnPersen').value = 0;
    if (document.getElementById('beliOngkirRp')) document.getElementById('beliOngkirRp').value = 0;
    renderDaftarBeli();
    window.isMasterLoaded = false;
  } catch (err) {
    hideLoading();
    showToast('Gagal menyimpan faktur: ' + err.message, 'error');
  }
}

window.cachedRiwayatBeli = [];

async function loadRiwayatPembelian() {
  var tb = document.getElementById('beliHistoryTableBody');
  var fUnit = document.getElementById('beliFilterUnit').value;
  var fStatus = document.getElementById('beliFilterStatus').value;

  tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">Memuat riwayat...</td></tr>';
  try {
    let query = supaClient
      .from('pembelian_faktur')
      .select('*, pembelian_items(*)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (fUnit !== 'ALL') query = query.eq('unit_toko', fUnit);
    if (fStatus !== 'ALL') query = query.eq('status_bayar', fStatus);

    const { data, error } = await query;
    if (error) throw error;

    window.cachedRiwayatBeli = data || [];

    if (window.cachedRiwayatBeli.length === 0) {
      tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400">Belum ada riwayat pembelian.</td></tr>';
      return;
    }

    tb.innerHTML = '';
    window.cachedRiwayatBeli.forEach(f => {
      var isLunas = f.status_bayar === 'Lunas';
      var badgeStatus = isLunas
        ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">Lunas</span>'
        : `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">Tempo (${f.jatuh_tempo || '-'})</span>`;

      var tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50';
      tr.innerHTML = `
        <td class="py-3 px-3">
          <div class="font-mono font-black text-slate-800">${f.no_faktur}</div>
          <div class="text-[10px] text-slate-400">${f.tanggal} • ${f.petugas || '-'}</div>
        </td>
        <td class="py-3 px-3 font-bold text-slate-700">${f.unit_toko}</td>
        <td class="py-3 px-3 font-bold text-slate-800">${f.supplier}</td>
        <td class="py-3 px-3 text-right font-mono font-black text-blue-700">Rp ${Number(f.total_nominal).toLocaleString('id-ID')}</td>
        <td class="py-3 px-3 text-center">${badgeStatus}</td>
        <td class="py-3 px-3 text-center">
          <div class="flex items-center justify-center gap-1 flex-wrap">
            <button type="button" class="btn-detail px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold">Detail</button>
            <button type="button" class="btn-lpb px-2 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[10px] font-bold" title="Cetak Bukti Terima Barang (LPB A4)"><i class="fa-solid fa-print"></i> LPB</button>
            ${!isLunas ? `<button type="button" onclick="lunasiFakturPembelian('${f.id}', '${f.no_faktur}')" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold">Lunasi</button>` : ''}
            <button type="button" class="btn-edit px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-lg text-[10px] font-bold" title="Edit Faktur"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="btn-hapus px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg text-[10px] font-bold" title="Hapus Faktur"><i class="fa-solid fa-trash-can"></i></button>
          </div>
        </td>
      `;
      tr.querySelector('.btn-detail').onclick = () => tampilkanDetailFaktur(f);
      tr.querySelector('.btn-lpb').onclick = () => cetakLPBPembelian(f);
      tr.querySelector('.btn-edit').onclick = () => editFakturPembelian(f);
      tr.querySelector('.btn-hapus').onclick = () => hapusFakturPembelian(f);
      tb.appendChild(tr);
    });
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

function tampilkanDetailFaktur(f) {
  window.currentDetailFaktur = f;
  document.getElementById('beliDetailTitle').innerText = `Faktur ${f.no_faktur} (${f.supplier})`;
  var items = f.pembelian_items || [];
  var rowsHtml = items.map((it, i) => `
    <tr class="border-b">
      <td class="py-2 px-2 text-center">${i + 1}</td>
      <td class="py-2 px-2"><div class="font-bold">${it.nama_barang}</div><div class="text-[10px] font-mono text-slate-400">${it.barcode}</div></td>
      <td class="py-2 px-2 text-center font-black">${it.qty}</td>
      <td class="py-2 px-2 text-right font-mono">Rp ${Number(it.harga_beli).toLocaleString('id-ID')}</td>
      <td class="py-2 px-2 text-center text-[10px]">${it.expired_date || '-'}</td>
      <td class="py-2 px-2 text-right font-mono font-bold">Rp ${Number(it.subtotal).toLocaleString('id-ID')}</td>
    </tr>
  `).join('');

  document.getElementById('beliDetailBody').innerHTML = `
    <div class="bg-slate-50 p-3 rounded-xl border grid grid-cols-2 gap-2 text-[11px]">
      <div>Unit: <b>${f.unit_toko}</b></div>
      <div>Tanggal: <b>${f.tanggal}</b></div>
      <div>Pembayaran: <b>${f.metode_bayar} (${f.status_bayar})</b></div>
      <div>Total: <b class="text-blue-700">Rp ${Number(f.total_nominal).toLocaleString('id-ID')}</b></div>
      ${f.catatan ? `<div class="col-span-2 text-slate-600">Catatan: <b>${f.catatan}</b></div>` : ''}
    </div>
    <table class="w-full text-left border rounded-xl overflow-hidden">
      <thead class="bg-slate-100 text-[10px] uppercase">
        <tr><th class="p-2 text-center">No</th><th class="p-2">Barang</th><th class="p-2 text-center">Qty</th><th class="p-2 text-right">Harga Beli</th><th class="p-2 text-center">Expired</th><th class="p-2 text-right">Subtotal</th></tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="pt-2 flex justify-end">
      <button type="button" onclick="cetakLPBPembelian(window.currentDetailFaktur)" class="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black flex items-center gap-2">
        <i class="fa-solid fa-print"></i> Cetak LPB (A4)
      </button>
    </div>
  `;
  document.getElementById('beliDetailModal').style.display = 'flex';
}

async function lunasiFakturPembelian(id, noFaktur) {
  if (!confirm(`Tandai faktur ${noFaktur} sudah LUNAS?`)) return;
  showLoading('Memperbarui status...');
  try {
    const { error } = await supaClient.from('pembelian_faktur').update({ status_bayar: 'Lunas' }).eq('id', id);
    hideLoading();
    if (error) throw error;
    showToast(`Faktur ${noFaktur} ditandai Lunas!`, 'success');
    loadRiwayatPembelian();
  } catch (err) {
    hideLoading();
    showToast('Gagal: ' + err.message, 'error');
  }
}

// =========================================================================
// KONVERSI DUS / KARTON -> PCS + HITUNG HPP SATUAN OTOMATIS (RECEIVING DC)
// =========================================================================
function hitungDusPembelian(idx) {
  var it = window.beliCart[idx];
  if (!it) return;

  var jmlDus = prompt(`Barang masuk "${it.nama}" berapa Dus/Karton?`, '1');
  if (!jmlDus) return;
  var isiDus = prompt(`1 Dus isi berapa Pcs?`, String(it.isi_per_dus || 24));
  if (!isiDus) return;
  var hargaDus = prompt(`Harga beli per 1 Dus (Rp)? (Kosongkan jika tidak ubah harga)`, '');

  var totalPcs = (parseInt(jmlDus, 10) || 0) * (parseInt(isiDus, 10) || 1);
  if (totalPcs <= 0) return;

  it.qty_bayar = totalPcs;
  if (hargaDus && Number(hargaDus) > 0) {
    it.harga_beli_satuan = Math.round(Number(hargaDus) / (parseInt(isiDus, 10) || 1));
  }
  recalcItemBeli(it);
  renderDaftarBeli();
  showToast(`Terkonversi: ${jmlDus} Dus × ${isiDus} = ${totalPcs} Pcs`, 'success');
}

// =========================================================================
// HELPER ROLLBACK STOK & HAPUS FAKTUR PEMBELIAN
// =========================================================================
async function rollbackDanHapusFaktur(f, labelAksi) {
  var items = f.pembelian_items || [];
  for (var it of items) {
    var qtyMasuk = Number(it.qty) || 0;
    if (qtyMasuk <= 0) continue;

    let findQ = supaClient.from('master_barang').select('id, qty').eq('im', f.unit_toko);
    if (it.barcode) findQ = findQ.eq('barcode', it.barcode);
    else findQ = findQ.eq('nama', it.nama_barang || it.nama);

    const { data: brgList } = await findQ.limit(1);
    if (brgList && brgList.length > 0) {
      var brg = brgList[0];
      var stokBaru = Math.max(0, (Number(brg.qty) || 0) - qtyMasuk);
      await supaClient.from('master_barang').update({ qty: stokBaru }).eq('id', brg.id);

      if (typeof catatKartuStok === 'function') {
        await catatKartuStok({
          unit_toko: f.unit_toko,
          barcode: it.barcode || '',
          nama_barang: it.nama_barang || it.nama || '-',
          jenis_mutasi: labelAksi,
          qty_perubahan: -qtyMasuk,
          stok_akhir: stokBaru,
          referensi: f.no_faktur
        });
      }
    }
  }

  // Hapus item faktur & header faktur
  await supaClient.from('pembelian_items').delete().eq('faktur_id', f.id);
  const { error: errDel } = await supaClient.from('pembelian_faktur').delete().eq('id', f.id);
  if (errDel) throw errDel;
}

async function hapusFakturPembelian(f) {
  if (!confirm(`Hapus Faktur ${f.no_faktur} (${f.supplier})?\nStok barang di ${f.unit_toko} akan otomatis dikurangi kembali sesuai isi faktur.`)) return;

  showLoading('Menghapus faktur & mengembalikan stok...');
  try {
    await rollbackDanHapusFaktur(f, 'HAPUS PEMBELIAN');
    hideLoading();
    showToast(`Faktur ${f.no_faktur} berhasil dihapus & stok dikembalikan!`, 'success');
    if (typeof recordSystemLog === 'function') {
      recordSystemLog('HAPUS PEMBELIAN', `Hapus faktur ${f.no_faktur} (${f.supplier}) - ${f.unit_toko}`);
    }
    window.isMasterLoaded = false;
    loadRiwayatPembelian();
  } catch (err) {
    hideLoading();
    showToast('Gagal menghapus faktur: ' + err.message, 'error');
  }
}

async function editFakturPembelian(f) {
  if (!confirm(`Edit Faktur ${f.no_faktur}?\nFaktur akan ditarik ke Form Input (stok sementara dikembalikan) agar bisa Anda ubah lalu disimpan ulang.`)) return;

  showLoading('Menyiapkan form edit faktur...');
  try {
    await rollbackDanHapusFaktur(f, 'EDIT PEMBELIAN');

    // Isi kembali header form
    document.getElementById('beliUnitToko').value = f.unit_toko || 'Gudang Pusat';
    document.getElementById('beliNoFaktur').value = f.no_faktur || '';
    document.getElementById('beliTanggal').value = f.tanggal || new Date().toISOString().split('T')[0];
    document.getElementById('beliSupplier').value = f.supplier || '';
    document.getElementById('beliMetodeBayar').value = f.metode_bayar || 'Tunai';
    if (typeof onBeliMetodeChange === 'function') onBeliMetodeChange();
    if (document.getElementById('beliJatuhTempo')) document.getElementById('beliJatuhTempo').value = f.jatuh_tempo || '';
    document.getElementById('beliCatatan').value = f.catatan || '';

    // Isi kembali keranjang barang
    window.beliCart = (f.pembelian_items || []).map(it => {
      var q = Number(it.qty) || 1;
      var hb = Number(it.harga_beli) || 0;
      return {
        barcode: it.barcode || '',
        nama: it.nama_barang || it.nama || '',
        qty: q,
        harga_beli: hb,
        expired_date: it.expired_date || '',
        subtotal: Number(it.subtotal) || (q * hb),
        harga_beli_lama: hb,
        harga_jual: 0
      };
    });

    hideLoading();
    window.isMasterLoaded = false;
    renderDaftarBeli();
    switchBeliSubTab('input');
    showToast(`Faktur ${f.no_faktur} siap diedit. Jangan lupa klik SIMPAN setelah selesai!`, 'info');
  } catch (err) {
    hideLoading();
    showToast('Gagal memuat edit faktur: ' + err.message, 'error');
  }
}

// =========================================================================
// UBAH HARGA JUAL CEPAT SAAT HARGA BELI NAIK / RUGI
// =========================================================================
async function ubahHargaJualCepat(idx) {
  var it = window.beliCart[idx];
  if (!it) return;
  var unitToko = document.getElementById('beliUnitToko').value;
  var saran = Math.ceil((Number(it.harga_beli) * 1.15) / 500) * 500;
  var baru = prompt(`Ubah Harga Jual "${it.nama}" di ${unitToko}\nHarga Beli Baru: Rp ${Number(it.harga_beli).toLocaleString('id-ID')}\nHarga Jual Lama: Rp ${Number(it.harga_jual).toLocaleString('id-ID')}\n(Saran margin ~15%: Rp ${saran.toLocaleString('id-ID')})`, String(saran));
  if (!baru) return;

  var nominalBaru = parseInt(baru, 10);
  if (isNaN(nominalBaru) || nominalBaru <= 0) return showToast('Harga jual tidak valid!', 'error');

  showLoading('Memperbarui harga jual...');
  try {
    let q = supaClient.from('master_barang').update({ harga_jual: nominalBaru }).eq('im', unitToko);
    if (it.barcode) q = q.eq('barcode', it.barcode);
    else q = q.eq('nama', it.nama);

    const { error } = await q;
    hideLoading();
    if (error) throw error;

    it.harga_jual = nominalBaru;
    window.isMasterLoaded = false;
    renderDaftarBeli();
    showToast(`Harga jual diperbarui jadi Rp ${nominalBaru.toLocaleString('id-ID')}!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal update harga jual: ' + err.message, 'error');
  }
}

// =========================================================================
// INPUT BONUS BARANG GRATIS (FREE GOODS)
// =========================================================================
function inputBonusPembelian(idx) {
  var it = window.beliCart[idx];
  if (!it) return;

  var mode = prompt(
    `Input Bonus Gratis untuk "${it.nama}":\nKetik jumlah Pcs bonus (contoh: 5)\nAtau ketik format Dus seperti: 1x24 (1 Dus isi 24)`,
    String(it.qty_bonus > 0 ? it.qty_bonus : 1)
  );
  if (!mode) return;

  var bonusPcs = 0;
  if (mode.toLowerCase().includes('x')) {
    var parts = mode.toLowerCase().split('x');
    bonusPcs = (parseInt(parts[0], 10) || 0) * (parseInt(parts[1], 10) || 1);
  } else {
    bonusPcs = parseInt(mode, 10) || 0;
  }

  if (bonusPcs < 0) return;
  it.qty_bonus = bonusPcs;
  recalcItemBeli(it);
  renderDaftarBeli();
  showToast(`Bonus +${bonusPcs} Pcs diterapkan (Total masuk: ${it.qty} Pcs)`, 'success');
}

function hapusBonusPembelian(idx) {
  var it = window.beliCart[idx];
  if (!it) return;
  it.qty_bonus = 0;
  recalcItemBeli(it);
  renderDaftarBeli();
}

// =========================================================================
// QUICK ADD BARANG BARU LANGSUNG DI HALAMAN PEMBELIAN
// =========================================================================
function bukaModalQuickAddBeli() {
  var unitToko = document.getElementById('beliUnitToko').value;
  var scanVal = (document.getElementById('beliScanInput')?.value || '').trim();

  document.getElementById('qaBeliUnitLabel').innerText = unitToko;
  document.getElementById('qaBeliBarcode').value = /^\d+$/.test(scanVal) ? scanVal : '';
  document.getElementById('qaBeliNama').value = !/^\d+$/.test(scanVal) ? scanVal.toUpperCase() : '';
  document.getElementById('qaBeliKategori').value = 'Makanan';
  document.getElementById('qaBeliIsiDus').value = 1;
  document.getElementById('qaBeliHargaBeli').value = '';
  document.getElementById('qaBeliHargaJual').value = '';
  document.getElementById('qaBeliLokasiRak').value = '';

  document.getElementById('beliQuickAddModal').style.display = 'flex';
  setTimeout(() => {
    if (!document.getElementById('qaBeliBarcode').value) document.getElementById('qaBeliBarcode').focus();
    else document.getElementById('qaBeliNama').focus();
  }, 100);
}

function tutupModalQuickAddBeli() {
  document.getElementById('beliQuickAddModal').style.display = 'none';
}

function generateBarcodeQuickAdd() {
  document.getElementById('qaBeliBarcode').value = '899' + Date.now().toString().slice(-9);
}

async function simpanQuickAddBeli(e) {
  e.preventDefault();
  var unitToko = document.getElementById('beliUnitToko').value;
  var barcode = document.getElementById('qaBeliBarcode').value.trim() || ('899' + Date.now().toString().slice(-9));
  var nama = document.getElementById('qaBeliNama').value.trim().toUpperCase();
  var kategori = document.getElementById('qaBeliKategori').value;
  var isiDus = Math.max(1, parseInt(document.getElementById('qaBeliIsiDus').value, 10) || 1);
  var hargaBeli = Math.max(0, Number(document.getElementById('qaBeliHargaBeli').value) || 0);
  var hargaJual = Math.max(0, Number(document.getElementById('qaBeliHargaJual').value) || 0);
  var lokasiRak = document.getElementById('qaBeliLokasiRak').value.trim().toUpperCase();
  var supplier = (document.getElementById('beliSupplier')?.value || '').trim();

  if (!nama) return showToast('Nama barang wajib diisi!', 'error');

  showLoading('Mendaftarkan barang baru ke ' + unitToko + '...');
  try {
    const payload = {
      barcode: barcode,
      nama: nama,
      kategori: kategori,
      im: unitToko,
      qty: 0,
      harga_beli: hargaBeli,
      harga_jual: hargaJual,
      isi_per_dus: isiDus,
      lokasi_rak: lokasiRak,
      supplier: supplier
    };

    const { data, error } = await supaClient
      .from('master_barang')
      .insert([payload])
      .select()
      .single();

    hideLoading();
    if (error) throw error;

    tutupModalQuickAddBeli();
    if (document.getElementById('beliScanInput')) document.getElementById('beliScanInput').value = '';
    window.isMasterLoaded = false;

    tambahKeDaftarBeli(data || payload);
    showToast(`"${nama}" terdaftar di ${unitToko} & masuk keranjang faktur!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal menambah barang: ' + err.message, 'error');
  }
}

// =========================================================================
// CETAK LAPORAN PENERIMAAN BARANG (LPB) A4 RESMI
// =========================================================================
function cetakLPBPembelian(f) {
  if (!f) return;
  var items = f.pembelian_items || [];
  var totalQty = 0;

  var rowsHtml = items.map((it, idx) => {
    var q = Number(it.qty) || 0;
    var hb = Number(it.harga_beli) || 0;
    var sub = Number(it.subtotal) || (q * hb);
    totalQty += q;
    return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td style="font-family:monospace;">${it.barcode || '-'}</td>
        <td><b>${it.nama_barang || it.nama || '-'}</b></td>
        <td style="text-align:center;font-weight:900;">${q}</td>
        <td style="text-align:right;font-family:monospace;">Rp ${hb.toLocaleString('id-ID')}</td>
        <td style="text-align:center;">${it.expired_date || '-'}</td>
        <td style="text-align:right;font-family:monospace;font-weight:700;">Rp ${sub.toLocaleString('id-ID')}</td>
        <td style="text-align:center;">[ &nbsp;&nbsp; ]</td>
      </tr>
    `;
  }).join('');

  var statusLabel = f.status_bayar === 'Lunas'
    ? 'LUNAS (TUNAI)'
    : `TEMPO (JT: ${f.jatuh_tempo || '-'})`;

  var printWin = window.open('', '_blank', 'width=950,height=720');
  printWin.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>LPB - ${f.no_faktur}</title>
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 11.5px; margin: 0; }
        .header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
        .title { font-size: 17px; font-weight: 900; letter-spacing: 0.4px; }
        .sub { font-size: 11px; color: #475569; margin-top: 2px; }
        .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px; border-radius: 6px; margin-bottom: 14px; font-size: 11px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
        th, td { border: 1px solid #334155; padding: 6px 7px; }
        th { background: #e2e8f0; text-transform: uppercase; font-size: 9.5px; }
        .sign-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; text-align: center; margin-top: 28px; font-size: 11px; }
        .sign-space { height: 58px; }
        .sign-line { border-top: 1px solid #0f172a; padding-top: 4px; font-weight: 700; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <div class="title">LAPORAN PENERIMAAN BARANG (LPB)</div>
          <div class="sub">ISLAM MART • Sistem Gudang Pusat & Ritel Terpadu</div>
        </div>
        <div style="text-align:right;font-family:monospace;font-size:11.5px;">
          <b>No. Faktur: ${f.no_faktur || '-'}</b><br>
          Status: ${statusLabel}
        </div>
      </div>

      <div class="meta">
        <div>
          <b>Unit Penerima:</b> ${f.unit_toko || '-'}<br>
          <b>Supplier:</b> ${f.supplier || '-'}<br>
          <b>Tanggal Masuk:</b> ${f.tanggal || '-'}
        </div>
        <div>
          <b>Petugas Gudang:</b> ${f.petugas || '-'}<br>
          <b>Metode Bayar:</b> ${f.metode_bayar || '-'}<br>
          <b>Catatan:</b> ${f.catatan || '-'}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:28px;">No</th>
            <th style="width:105px;">Barcode</th>
            <th>Nama Barang</th>
            <th style="width:55px;">Qty</th>
            <th style="width:90px;">Harga Beli</th>
            <th style="width:75px;">Expired</th>
            <th style="width:100px;">Subtotal</th>
            <th style="width:45px;">Cek</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr style="background:#f1f5f9;font-weight:900;">
            <td colspan="3" style="text-align:right;">TOTAL PENERIMAAN:</td>
            <td style="text-align:center;">${totalQty} pcs</td>
            <td colspan="2" style="text-align:right;">GRAND TOTAL FAKTUR:</td>
            <td style="text-align:right;font-family:monospace;">Rp ${Number(f.total_nominal || 0).toLocaleString('id-ID')}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      <div class="sign-grid">
        <div>
          <div>Diterima Oleh (Staf Gudang),</div>
          <div class="sign-space"></div>
          <div class="sign-line">${f.petugas || '( ........................... )'}</div>
        </div>
        <div>
          <div>Pengantar / Sales Supplier,</div>
          <div class="sign-space"></div>
          <div class="sign-line">( ........................... )</div>
        </div>
        <div>
          <div>Mengetahui (Admin / Keuangan),</div>
          <div class="sign-space"></div>
          <div class="sign-line">( ........................... )</div>
        </div>
      </div>

      <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };<\/script>
    </body>
    </html>
  `);
  printWin.document.close();
}

// =========================================================================
// EXPORT EXCEL RIWAYAT FAKTUR & RINCIAN BARANG MASUK
// =========================================================================
function exportExcelPembelian() {
  var list = window.cachedRiwayatBeli || [];
  if (list.length === 0) {
    return showToast('Tidak ada data riwayat faktur untuk di-export!', 'error');
  }

  var tglStr = new Date().toISOString().split('T')[0];

  // Gunakan SheetJS (XLSX) jika tersedia di halaman
  if (typeof XLSX !== 'undefined') {
    var rowsFaktur = list.map((f, idx) => ({
      'No': idx + 1,
      'No Faktur': f.no_faktur || '',
      'Tanggal': f.tanggal || '',
      'Unit Toko': f.unit_toko || '',
      'Supplier': f.supplier || '',
      'Metode Bayar': f.metode_bayar || '',
      'Jatuh Tempo': f.jatuh_tempo || '-',
      'Status Bayar': f.status_bayar || '',
      'Total Nominal (Rp)': Number(f.total_nominal) || 0,
      'Petugas': f.petugas || '',
      'Catatan': f.catatan || ''
    }));

    var rowsItems = [];
    list.forEach(f => {
      (f.pembelian_items || []).forEach(it => {
        rowsItems.push({
          'No Faktur': f.no_faktur || '',
          'Tanggal': f.tanggal || '',
          'Unit Toko': f.unit_toko || '',
          'Supplier': f.supplier || '',
          'Barcode': it.barcode || '',
          'Nama Barang': it.nama_barang || '',
          'Qty Masuk': Number(it.qty) || 0,
          'Harga Beli (Rp)': Number(it.harga_beli) || 0,
          'Expired Date': it.expired_date || '-',
          'Subtotal (Rp)': Number(it.subtotal) || 0
        });
      });
    });

    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsFaktur), 'Rekap Faktur');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsItems), 'Rincian Barang');
    XLSX.writeFile(wb, `Riwayat_Pembelian_IslamMart_${tglStr}.xlsx`);
    showToast('File Excel berhasil diunduh!', 'success');
    return;
  }

  // Fallback otomatis ke .xls jika library XLSX tidak dimuat
  var html = `
    <table border="1">
      <thead>
        <tr>
          <th>No</th><th>No Faktur</th><th>Tanggal</th><th>Unit</th><th>Supplier</th>
          <th>Metode</th><th>Jatuh Tempo</th><th>Status</th><th>Total (Rp)</th><th>Petugas</th><th>Catatan</th>
        </tr>
      </thead>
      <tbody>
        ${list.map((f, i) => `
          <tr>
            <td>${i + 1}</td><td>${f.no_faktur}</td><td>${f.tanggal}</td><td>${f.unit_toko}</td><td>${f.supplier}</td>
            <td>${f.metode_bayar}</td><td>${f.jatuh_tempo || '-'}</td><td>${f.status_bayar}</td>
            <td>${Number(f.total_nominal) || 0}</td><td>${f.petugas || '-'}</td><td>${f.catatan || '-'}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
  var blob = new Blob([html], { type: 'application/vnd.ms-excel' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Riwayat_Pembelian_IslamMart_${tglStr}.xls`;
  a.click();
  showToast('File Excel berhasil diunduh!', 'success');
}