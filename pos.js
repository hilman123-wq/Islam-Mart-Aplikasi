// =========================================================================
// MODUL POINT OF SALES (POS) ISLAM MART
// Terpisah dari app.js agar ringan & mudah dirawat
// =========================================================================

window.currentPosShift = null;
window.posCart = [];
let html5QrcodeScannerPOS = null;
let isPosCameraOpen = false;
let closingCalcCache = { modalAwal: 0, tunai: 0, nonTunai: 0, seharusnya: 0 };

// 1. INISIALISASI TAB POS & CEK SHIFT AKTIF
async function initPosTab() {
  if (!currentUser) return;
  if (typeof loadActivePromosForPOS === 'function') await loadActivePromosForPOS();
  showLoading('Memeriksa shift kasir...');
  try {
    const { data, error } = await supaClient
      .from('pos_shifts')
      .select('*')
      .eq('kasir_nama', currentUser.nama)
      .eq('status', 'OPEN')
      .order('waktu_buka', { ascending: false })
      .limit(1);

    hideLoading();
    if (error) throw error;

    if (data && data.length > 0) {
      window.currentPosShift = data[0];
      updatePosHeaderUI();
      setTimeout(() => {
        var inp = document.getElementById('posScanInput');
        if (inp) inp.focus();
      }, 200);
    } else {
      window.currentPosShift = null;
      var selUnit = document.getElementById('posOpenShiftUnit');
      if (selUnit && currentUser.im) selUnit.value = currentUser.im;
      document.getElementById('posOpenShiftModalAwal').value = 0;
      document.getElementById('posOpenShiftModal').style.display = 'flex';
    }
  } catch (err) {
    hideLoading();
    showToast('Gagal cek shift: ' + err.message, 'error');
  }
}

function updatePosHeaderUI() {
  if (!window.currentPosShift) return;
  var s = window.currentPosShift;
  document.getElementById('posShiftUnitBadge').innerText = s.unit_toko;
  var jamBuka = new Date(s.waktu_buka).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('posShiftInfoText').innerText =
    `Kasir: ${s.kasir_nama} • Buka: ${jamBuka} • Modal Laci: Rp ${Number(s.modal_awal).toLocaleString('id-ID')}`;
}

async function bukaShiftPOS(e) {
  e.preventDefault();
  var unit = document.getElementById('posOpenShiftUnit').value;
  var modalAwal = Number(document.getElementById('posOpenShiftModalAwal').value) || 0;

  showLoading('Membuka shift kasir...');
  try {
    const { data, error } = await supaClient
      .from('pos_shifts')
      .insert([{
        unit_toko: unit,
        kasir_nama: currentUser.nama,
        modal_awal: modalAwal,
        status: 'OPEN'
      }])
      .select()
      .single();

    hideLoading();
    if (error) throw error;

    window.currentPosShift = data;
    document.getElementById('posOpenShiftModal').style.display = 'none';
    updatePosHeaderUI();
    showToast('Shift kasir dibuka untuk ' + unit, 'success');
    document.getElementById('posScanInput').focus();
  } catch (err) {
    hideLoading();
    showToast('Gagal buka shift: ' + err.message, 'error');
  }
}

// 2. SCANNER KAMERA HP & PENCARIAN BARANG
function bukaKameraPOS() {
  document.getElementById('posCameraModal').style.display = 'flex';
  if (!html5QrcodeScannerPOS) {
    html5QrcodeScannerPOS = new Html5Qrcode('pos-camera-reader');
  }
  const config = { fps: 10, qrbox: { width: 250, height: 150 } };
  html5QrcodeScannerPOS.start({ facingMode: 'environment' }, config, (decodedText) => {
    if (typeof playBeepSO === 'function') playBeepSO();
    tutupKameraPOS();
    document.getElementById('posScanInput').value = decodedText;
    cariBarangPOS({ key: 'Enter', preventDefault: () => {} });
  }).catch(err => console.warn('Kamera POS:', err));
  isPosCameraOpen = true;
}

function tutupKameraPOS() {
  document.getElementById('posCameraModal').style.display = 'none';
  if (html5QrcodeScannerPOS && isPosCameraOpen) {
    try {
      html5QrcodeScannerPOS.stop().then(() => { isPosCameraOpen = false; }).catch(() => { isPosCameraOpen = false; });
    } catch (e) { isPosCameraOpen = false; }
  }
}

async function cariBarangPOS(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if (!window.currentPosShift) return initPosTab();

  var inp = document.getElementById('posScanInput');
  var keyword = inp.value.trim();
  if (!keyword) return;

  var unitAktif = window.currentPosShift.unit_toko;
  var cleanKey = keyword.replace(/,/g, ' ');

  try {
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .or(`barcode.eq.${cleanKey},nama.ilike.%${cleanKey}%`)
      .limit(25);

    if (error) throw error;
    var filtered = (data || []).filter(b => {
      var u = String(b.im || b.unit || b.toko || '').toLowerCase();
      return u.includes(unitAktif.toLowerCase());
    });

    if (filtered.length === 0) {
      showToast('Barang tidak ditemukan di ' + unitAktif + '!', 'error');
      inp.select();
      return;
    }

    var exact = filtered.find(b => String(b.barcode) === keyword);
    if (exact) {
      tambahKeKeranjangPOS(exact);
      inp.value = '';
      inp.focus();
    } else if (filtered.length === 1) {
      tambahKeKeranjangPOS(filtered[0]);
      inp.value = '';
      inp.focus();
    } else {
      tampilkanModalPilihBarangPOS(filtered);
    }
  } catch (err) {
    showToast('Error cari barang: ' + err.message, 'error');
  }
}

function tampilkanModalPilihBarangPOS(list) {
  var wrap = document.getElementById('posPilihBarangList');
  wrap.innerHTML = '';
  list.forEach(b => {
    var hargaJual = Number(b.harga_jual || b.harga || 0);
    var div = document.createElement('div');
    div.className = 'p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-emerald-50 flex justify-between items-center transition';
    div.onclick = () => {
      tambahKeKeranjangPOS(b);
      document.getElementById('posPilihBarangModal').style.display = 'none';
      document.getElementById('posScanInput').value = '';
      document.getElementById('posScanInput').focus();
    };
    div.innerHTML = `
      <div>
        <div class="font-black text-xs text-slate-800">${b.nama}</div>
        <div class="text-[10px] font-mono text-slate-500">${b.barcode || '-'} • Stok: ${b.qty ?? 0}</div>
      </div>
      <div class="font-mono font-black text-xs text-emerald-700">Rp ${hargaJual.toLocaleString('id-ID')}</div>
    `;
    wrap.appendChild(div);
  });
  document.getElementById('posPilihBarangModal').style.display = 'flex';
}

// 3. MANAJEMEN KERANJANG POS
function hitungHargaEfektifPOS(item) {
  if (item.is_bonus) {
    item.harga_jual = 0;
    item.subtotal = 0;
    return;
  }

  var hNormal = Number(item.harga_normal) || 0;
  var hargaFinal = hNormal;
  var subtotalFinal = item.qty * hNormal;
  var label = '';

  // 1. Cek Harga Grosir
  if (Number(item.min_qty_grosir) > 0 && Number(item.harga_grosir) > 0 && item.qty >= Number(item.min_qty_grosir)) {
    if (Number(item.harga_grosir) < hargaFinal) {
      hargaFinal = Number(item.harga_grosir);
      subtotalFinal = item.qty * hargaFinal;
      label = 'GROSIR';
    }
  }

  // 2. Cek Mesin Promo Multi-Tipe
  var p = (window.activePosPromos || {})[String(item.barcode).trim()];
  if (p) {
    var j = p.jenis_promo || 'HARGA_SPESIAL';
    if (j === 'HARGA_SPESIAL' && Number(p.harga_promo) > 0 && Number(p.harga_promo) < hargaFinal) {
      hargaFinal = Number(p.harga_promo);
      subtotalFinal = item.qty * hargaFinal;
      label = 'PROMO JSM';
    } else if (j === 'DISKON_PERSEN' && Number(p.diskon_persen) > 0) {
      var hDisc = Math.round(hNormal * (100 - Number(p.diskon_persen)) / 100);
      if (hDisc < hargaFinal) {
        hargaFinal = hDisc;
        subtotalFinal = item.qty * hargaFinal;
        label = `DISC ${p.diskon_persen}%`;
      }
    } else if (j === 'PAKET_HEMAT' && Number(p.min_qty) > 0 && Number(p.harga_promo) > 0 && item.qty >= Number(p.min_qty)) {
      var jmlPaket = Math.floor(item.qty / Number(p.min_qty));
      var sisaPcs = item.qty % Number(p.min_qty);
      var subPaket = (jmlPaket * Number(p.harga_promo)) + (sisaPcs * hNormal);
      if (subPaket < subtotalFinal) {
        subtotalFinal = subPaket;
        hargaFinal = Math.round(subtotalFinal / item.qty);
        label = `PAKET ${p.min_qty}`;
      }
    }
  }

  item.harga_jual = hargaFinal;
  item.label_harga = label;
  item.subtotal = subtotalFinal;
}

// Otomatis menambahkan/menghapus baris BONUS (Rp 0) untuk Buy X Get Y & Buy A Get B
function sinkronBonusPromoPOS() {
  // Hapus dulu baris bonus lama agar selalu akurat saat qty diubah
  window.posCart = window.posCart.filter(it => !it.is_bonus);

  var promoMap = window.activePosPromos || {};
  var bonusToAdd = [];

  window.posCart.forEach(it => {
    var p = promoMap[String(it.barcode).trim()];
    if (!p) return;
    var j = p.jenis_promo;
    if ((j === 'BUY_X_GET_Y' || j === 'BUY_A_GET_B') && Number(p.min_qty) > 0 && Number(p.gratis_qty) > 0) {
      var kelipatan = Math.floor(it.qty / Number(p.min_qty));
      if (kelipatan > 0) {
        var qtyBonus = kelipatan * Number(p.gratis_qty);
        var bcBonus = j === 'BUY_A_GET_B' ? String(p.gratis_barcode) : String(it.barcode);
        var namaBonus = j === 'BUY_A_GET_B' ? (p.gratis_nama || 'Bonus') : it.nama;
        bonusToAdd.push({
          barcode: bcBonus,
          nama: `[BONUS] ${namaBonus}`,
          qty: qtyBonus,
          harga_modal: 0,
          harga_normal: 0,
          harga_jual: 0,
          subtotal: 0,
          is_bonus: true
        });
      }
    }
  });

  bonusToAdd.forEach(b => window.posCart.push(b));
}

function tambahKeKeranjangPOS(barang) {
  var stokSaatIni = Number(barang.qty) || 0;
  if (stokSaatIni <= 0) {
    return showToast('Stok "' + barang.nama + '" kosong (0)! Tidak bisa dijual.', 'error');
  }

  var keys = Object.keys(barang);
  var modalKey = keys.find(k => k.toLowerCase().includes('modal') || k.toLowerCase().includes('beli') || k.toLowerCase() === 'hpp');
  var jualKey = keys.find(k => k.toLowerCase().includes('jual') || k.toLowerCase() === 'harga');

  var hModal = modalKey ? Number(barang[modalKey]) || 0 : 0;
  var hNormal = jualKey ? Number(barang[jualKey]) || 0 : 0;
  var bc = String(barang.barcode || barang.nama);

  var idx = window.posCart.findIndex(x => x.barcode === bc);
  if (idx >= 0) {
    if (window.posCart[idx].qty + 1 > stokSaatIni) {
      return showToast('Stok maksimal hanya ' + stokSaatIni + ' pcs!', 'error');
    }
    window.posCart[idx].qty += 1;
    hitungHargaEfektifPOS(window.posCart[idx]);
  } else {
    var newItem = {
      barcode: bc,
      nama: barang.nama,
      qty: 1,
      stok_awal: stokSaatIni,
      harga_modal: hModal,
      harga_normal: hNormal,
      min_qty_grosir: Number(barang.min_qty_grosir) || 0,
      harga_grosir: Number(barang.harga_grosir) || 0,
      harga_jual: hNormal,
      label_harga: '',
      subtotal: hNormal
    };
    hitungHargaEfektifPOS(newItem);
    window.posCart.unshift(newItem);
  }
  sinkronBonusPromoPOS();
  renderKeranjangPOS();
}

function ubahQtyPOS(idx, delta) {
  if (!window.posCart[idx]) return;
  var item = window.posCart[idx];
  if (delta > 0 && item.stok_awal !== undefined && (item.qty + delta) > Number(item.stok_awal)) {
    return showToast('Stok maksimal hanya ' + item.stok_awal + ' pcs!', 'error');
  }
  item.qty += delta;
  if (item.qty <= 0) {
    window.posCart.splice(idx, 1);
  } else {
    hitungHargaEfektifPOS(item);
  }
  sinkronBonusPromoPOS();
  renderKeranjangPOS();
}

function hapusItemPOS(idx) {
  window.posCart.splice(idx, 1);
  renderKeranjangPOS();
}

function kosongkanKeranjangPOS() {
  if (window.posCart.length === 0) return;
  if (!confirm('Kosongkan keranjang belanja?')) return;
  window.posCart = [];
  document.getElementById('posUangDiterima').value = '';
  renderKeranjangPOS();
}

function getPosGrandTotal() {
  return window.posCart.reduce((acc, item) => acc + item.subtotal, 0);
}

function renderKeranjangPOS() {
  var tb = document.getElementById('posCartTableBody');
  var totalQty = window.posCart.reduce((acc, item) => acc + item.qty, 0);
  var grandTotal = getPosGrandTotal();

  document.getElementById('posTotalQty').innerText = totalQty;
  document.getElementById('posGrandTotalDisplay').innerText = 'Rp ' + grandTotal.toLocaleString('id-ID');

  if (window.posCart.length === 0) {
    tb.innerHTML = '<tr><td colspan="5" class="py-10 text-center text-slate-400 font-semibold">Keranjang kosong. Silakan scan barang.</td></tr>';
    hitungKembalianPOS();
    return;
  }

  var html = '';
  window.posCart.forEach((item, idx) => {
    html += `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-2.5 px-3">
          <div class="font-black text-slate-800">${item.nama}</div>
          <div class="text-[10px] font-mono text-slate-400">${item.barcode}</div>
        </td>
        <td class="py-2.5 px-2 text-right font-mono font-semibold">Rp ${item.harga_jual.toLocaleString('id-ID')}</td>
        <td class="py-2.5 px-2">
          <div class="flex items-center justify-center gap-1.5">
            <button type="button" onclick="ubahQtyPOS(${idx}, -1)" class="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300 font-black">-</button>
            <span class="w-7 text-center font-black text-slate-800">${item.qty}</span>
            <button type="button" onclick="ubahQtyPOS(${idx}, 1)" class="w-6 h-6 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-black">+</button>
          </div>
        </td>
        <td class="py-2.5 px-3 text-right font-mono font-black text-emerald-700">Rp ${item.subtotal.toLocaleString('id-ID')}</td>
        <td class="py-2.5 px-2 text-center">
          <button type="button" onclick="hapusItemPOS(${idx})" class="text-rose-400 hover:text-rose-600"><i class="fa-solid fa-xmark"></i></button>
        </td>
      </tr>
    `;
  });
  tb.innerHTML = html;
  hitungKembalianPOS();
}

// 4. PEMBAYARAN & PROSES TRANSAKSI (RPC ANTI-BENTROK)
function onMetodeBayarPOSChange() {
  var metode = document.getElementById('posMetodeBayarMain').value;
  var isTunai = (metode === 'Tunai');
  document.getElementById('posWrapTunai').style.display = isTunai ? 'block' : 'none';
  document.getElementById('posWrapRefEdc').style.display = isTunai ? 'none' : 'block';
}

function setUangCepatPOS(nominal) {
  var total = getPosGrandTotal();
  document.getElementById('posUangDiterima').value = (nominal === 'PAS') ? total : nominal;
  hitungKembalianPOS();
}

function hitungKembalianPOS() {
  var total = getPosGrandTotal();
  var bayar = Number(document.getElementById('posUangDiterima').value) || 0;
  var kembali = bayar - total;
  var el = document.getElementById('posKembalianDisplay');
  if (bayar === 0) {
    el.innerText = 'Rp 0';
    el.className = 'font-mono font-black text-lg text-slate-800';
  } else if (kembali < 0) {
    el.innerText = 'Kurang Rp ' + Math.abs(kembali).toLocaleString('id-ID');
    el.className = 'font-mono font-black text-base text-rose-600';
  } else {
    el.innerText = 'Rp ' + kembali.toLocaleString('id-ID');
    el.className = 'font-mono font-black text-lg text-emerald-700';
  }
}

async function prosesBayarPOS() {
  if (!window.currentPosShift) return initPosTab();
  if (window.posCart.length === 0) return showToast('Keranjang masih kosong!', 'error');

  var total = getPosGrandTotal();
  var subtotalNormal = window.posCart.reduce((acc, it) => acc + ((Number(it.harga_normal || it.harga_jual) || 0) * it.qty), 0);
  var totalDiskon = Math.max(0, subtotalNormal - total);
  var metode = document.getElementById('posMetodeBayarMain').value;
  var tipePelanggan = document.getElementById('posTipePelangganMain').value;
  var namaPelanggan = document.getElementById('posNamaPelangganMain').value.trim();
  var noRef = document.getElementById('posNoRefEdcMain').value.trim();

  var uangDiterima = total;
  var kembalian = 0;

  if (metode === 'Tunai') {
    uangDiterima = Number(document.getElementById('posUangDiterima').value) || 0;
    if (uangDiterima < total) {
      return showToast('Uang diterima masih kurang!', 'error');
    }
    kembalian = uangDiterima - total;
  }

  var unitCode = window.currentPosShift.unit_toko === 'Banin' ? 'BN' : (window.currentPosShift.unit_toko === 'Banat' ? 'BT' : 'DC');
  var now = new Date();
  var stamp = now.toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(now.getTime()).slice(-4);
  var noStruk = `INV-${unitCode}-${stamp}`;

  showLoading('Menyimpan transaksi...');
  try {
    const { error } = await supaClient.rpc('proses_transaksi_pos', {
      p_no_struk: noStruk,
      p_shift_id: window.currentPosShift.id,
      p_unit_toko: window.currentPosShift.unit_toko,
      p_kasir_nama: currentUser.nama,
      p_tipe_pelanggan: tipePelanggan,
      p_nama_pelanggan: namaPelanggan,
      p_subtotal: subtotalNormal,
      p_diskon: totalDiskon,
      p_total_bayar: total,
      p_metode_bayar: metode,
      p_uang_diterima: uangDiterima,
      p_kembalian: kembalian,
      p_no_ref_edc: noRef,
      p_items: window.posCart
    });

    hideLoading();
    if (error) throw error;

    tampilkanStrukPOS({
      no_struk: noStruk,
      unit_toko: window.currentPosShift.unit_toko,
      kasir_nama: currentUser.nama,
      waktu: now.toLocaleString('id-ID'),
      items: [...window.posCart],
      total_bayar: total,
      metode_bayar: metode,
      uang_diterima: uangDiterima,
      kembalian: kembalian
    });

    // Reset keranjang
    window.posCart = [];
    document.getElementById('posUangDiterima').value = '';
    document.getElementById('posNamaPelangganMain').value = '';
    document.getElementById('posNoRefEdcMain').value = '';
    renderKeranjangPOS();
  } catch (err) {
    hideLoading();
    showToast('Gagal proses bayar: ' + err.message, 'error');
  }
}

function tampilkanStrukPOS(trx) {
  document.getElementById('receiptModalKembalian').innerText = 'Rp ' + Number(trx.kembalian).toLocaleString('id-ID');
  var itemsHtml = trx.items.map(it => {
    var hNormal = Number(it.harga_normal || it.harga_jual) || 0;
    var hJual = Number(it.harga_jual) || 0;
    var hematItem = (!it.is_bonus && hNormal > hJual) ? (hNormal - hJual) * it.qty : 0;
    return `
      <div class="mb-1.5">
        <div class="font-bold">${it.nama || it.nama_barang} ${it.label_harga ? `[${it.label_harga}]` : ''}</div>
        <div class="flex justify-between">
          <span>${it.qty} x ${hJual.toLocaleString('id-ID')}</span>
          <span>${Number(it.subtotal).toLocaleString('id-ID')}</span>
        </div>
        ${hematItem > 0 ? `<div class="flex justify-between text-[10px] italic"><span>  (Hemat Promo)</span><span>-${hematItem.toLocaleString('id-ID')}</span></div>` : ''}
      </div>
    `;
  }).join('');

  var diskonTotal = Number(trx.diskon) || 0;

  document.getElementById('posReceiptPrintArea').innerHTML = `
    <div class="text-center border-b border-dashed border-slate-400 pb-2">
      <div class="font-black text-sm">ISLAM MART ${trx.unit_toko.toUpperCase()}</div>
      <div class="text-[10px]">Struk Pembelian Resmi</div>
    </div>
    <div class="text-[10px] border-b border-dashed border-slate-400 pb-1.5 space-y-0.5">
      <div>No   : ${trx.no_struk}</div>
      <div>Tgl  : ${trx.waktu}</div>
      <div>Kasir: ${trx.kasir_nama}</div>
    </div>
    <div class="border-b border-dashed border-slate-400 pb-1.5">${itemsHtml}</div>
    <div class="space-y-0.5">
      ${diskonTotal > 0 ? `
        <div class="flex justify-between"><span>Subtotal</span><span>Rp ${Number(trx.subtotal || trx.total_bayar).toLocaleString('id-ID')}</span></div>
        <div class="flex justify-between font-bold"><span>Diskon / Hemat</span><span>-Rp ${diskonTotal.toLocaleString('id-ID')}</span></div>
      ` : ''}
      <div class="flex justify-between font-black text-xs"><span>TOTAL</span><span>Rp ${Number(trx.total_bayar).toLocaleString('id-ID')}</span></div>
      <div class="flex justify-between"><span>${trx.metode_bayar}</span><span>Rp ${Number(trx.uang_diterima).toLocaleString('id-ID')}</span></div>
      <div class="flex justify-between"><span>Kembali</span><span>Rp ${Number(trx.kembalian).toLocaleString('id-ID')}</span></div>
    </div>
    <div class="text-center text-[10px] pt-2 border-t border-dashed border-slate-400">
      ${diskonTotal > 0 ? `<b>Anda Hemat Rp ${diskonTotal.toLocaleString('id-ID')}!</b><br>` : ''}
      Jazakumullahu Khairan<br>Barang yang sudah dibeli tidak dapat ditukar
    </div>
  `;
  document.getElementById('posReceiptModal').style.display = 'flex';
}

function cetakStrukThermal() {
  document.body.classList.add('printing-receipt');
  window.print();
  setTimeout(() => document.body.classList.remove('printing-receipt'), 500);
}

function tutupModalStrukPOS() {
  document.getElementById('posReceiptModal').style.display = 'none';
  var inp = document.getElementById('posScanInput');
  if (inp) inp.focus();
}

// 5. CLOSING SHIFT & RIWAYAT SHIFT
async function bukaModalClosingPOS() {
  if (!window.currentPosShift) return showToast('Belum ada shift aktif!', 'error');
  showLoading('Menghitung rekap shift...');
  try {
    const { data, error } = await supaClient
      .from('pos_transactions')
      .select('total_bayar, metode_bayar')
      .eq('shift_id', window.currentPosShift.id)
      .eq('status', 'SELESAI');

    hideLoading();
    if (error) throw error;

    var tunai = 0;
    var nonTunai = 0;
    (data || []).forEach(t => {
      if (t.metode_bayar === 'Tunai') tunai += Number(t.total_bayar) || 0;
      else nonTunai += Number(t.total_bayar) || 0;
    });

    var modalAwal = Number(window.currentPosShift.modal_awal) || 0;
    var seharusnya = modalAwal + tunai;
    closingCalcCache = { modalAwal, tunai, nonTunai, seharusnya };

    document.getElementById('closeShiftModalAwal').innerText = 'Rp ' + modalAwal.toLocaleString('id-ID');
    document.getElementById('closeShiftTunai').innerText = 'Rp ' + tunai.toLocaleString('id-ID');
    document.getElementById('closeShiftNonTunai').innerText = 'Rp ' + nonTunai.toLocaleString('id-ID');
    document.getElementById('closeShiftSeharusnya').innerText = 'Rp ' + seharusnya.toLocaleString('id-ID');
    document.getElementById('closeShiftUangFisik').value = '';
    document.getElementById('closeShiftSelisih').innerText = 'Rp 0';
    document.getElementById('posCloseShiftModal').style.display = 'flex';
  } catch (err) {
    hideLoading();
    showToast('Gagal rekap shift: ' + err.message, 'error');
  }
}

function hitungSelisihClosingPOS() {
  var fisik = Number(document.getElementById('closeShiftUangFisik').value) || 0;
  var selisih = fisik - closingCalcCache.seharusnya;
  var el = document.getElementById('closeShiftSelisih');
  el.innerText = (selisih > 0 ? '+' : '') + 'Rp ' + selisih.toLocaleString('id-ID');
  el.className = 'font-mono font-black text-base ' + (selisih < 0 ? 'text-rose-600' : (selisih > 0 ? 'text-emerald-600' : 'text-slate-800'));
}

async function submitClosingShiftPOS(e) {
  e.preventDefault();
  if (!confirm('Yakin menutup shift sekarang? Pastikan uang fisik sudah dihitung ulang.')) return;

  var fisik = Number(document.getElementById('closeShiftUangFisik').value) || 0;
  var selisih = fisik - closingCalcCache.seharusnya;
  var catatan = document.getElementById('closeShiftCatatan').value.trim();

  showLoading('Menyimpan closing shift...');
  try {
    const { error } = await supaClient
      .from('pos_shifts')
      .update({
        waktu_tutup: new Date().toISOString(),
        total_tunai_sistem: closingCalcCache.tunai,
        total_non_tunai: closingCalcCache.nonTunai,
        uang_fisik_laci: fisik,
        selisih_kas: selisih,
        status: 'CLOSED',
        catatan: catatan
      })
      .eq('id', window.currentPosShift.id);

    hideLoading();
    if (error) throw error;

    window.currentPosShift = null;
    document.getElementById('posCloseShiftModal').style.display = 'none';
    showToast('Shift berhasil ditutup! Silakan setor kas ke brankas.', 'success');
    switchTab('dashboard');
  } catch (err) {
    hideLoading();
    showToast('Gagal closing: ' + err.message, 'error');
  }
}

async function bukaRiwayatShiftPOS() {
  if (!window.currentPosShift) return;
  document.getElementById('posHistoryModal').style.display = 'flex';
  var wrap = document.getElementById('posHistoryList');
  wrap.innerHTML = '<p class="text-center text-slate-400 py-6">Memuat riwayat...</p>';

  try {
    const { data, error } = await supaClient
      .from('pos_transactions')
      .select('*, pos_transaction_items(*)')
      .eq('shift_id', window.currentPosShift.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    if (!data || data.length === 0) {
      wrap.innerHTML = '<p class="text-center text-slate-400 py-6">Belum ada transaksi di shift ini.</p>';
      return;
    }

    wrap.innerHTML = '';
    data.forEach(t => {
      var div = document.createElement('div');
      div.className = 'p-3 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-2';
      div.innerHTML = `
        <div>
          <div class="font-mono font-black text-slate-800">${t.no_struk}</div>
          <div class="text-[10px] text-slate-500">${new Date(t.created_at).toLocaleTimeString('id-ID')} • ${t.metode_bayar} • ${t.tipe_pelanggan} ${t.nama_pelanggan ? '(' + t.nama_pelanggan + ')' : ''}</div>
        </div>
        <div class="flex items-center gap-2">
          <span class="font-mono font-black text-emerald-700">Rp ${Number(t.total_bayar).toLocaleString('id-ID')}</span>
          <button type="button" class="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg font-bold text-[10px]"><i class="fa-solid fa-print"></i></button>
        </div>
      `;
      div.querySelector('button').onclick = () => {
        tampilkanStrukPOS({
      no_struk: noStruk,
      unit_toko: window.currentPosShift.unit_toko,
      kasir_nama: currentUser.nama,
      waktu: now.toLocaleString('id-ID'),
      items: [...window.posCart],
      subtotal: subtotalNormal,
      diskon: totalDiskon,
      total_bayar: total,
      metode_bayar: metode,
      uang_diterima: uangDiterima,
      kembalian: kembalian
    });
      };
      wrap.appendChild(div);
    });
  } catch (err) {
    wrap.innerHTML = '<p class="text-center text-rose-500 py-6">Gagal: ' + err.message + '</p>';
  }
}

// 6. SHORTCUT KEYBOARD PC KASIR (F2 = Scan, F8 = Bayar)
document.addEventListener('keydown', (e) => {
  var tabPos = document.getElementById('tab-pos-kasir');
  if (!tabPos || tabPos.style.display === 'none') return;
  if (e.key === 'F2') {
    e.preventDefault();
    var inp = document.getElementById('posScanInput');
    if (inp) inp.focus();
  } else if (e.key === 'F8') {
    e.preventDefault();
    var bayar = document.getElementById('posUangDiterima');
    if (bayar) { bayar.focus(); bayar.select(); }
  }
});

// =========================================================================
// KASIR PRO: TUNDA STRUK (HOLD), PIN SUPERVISOR, & ANTREAN OFFLINE
// =========================================================================
const POS_SUPERVISOR_PIN = '123456'; // Ubah PIN Supervisor di sini

function getHeldTransactions() {
  try { return JSON.parse(localStorage.getItem('ISLAMMART_POS_HOLD') || '[]'); } catch (e) { return []; }
}

function updateHoldBadgePOS() {
  var el = document.getElementById('posHoldCount');
  if (el) el.innerText = getHeldTransactions().length;
}

function tundaTransaksiPOS() {
  if (!window.posCart || window.posCart.length === 0) {
    return showToast('Keranjang kosong, tidak ada yang ditunda.', 'info');
  }
  var label = prompt('Catatan penundaan (contoh: Santri ambil sabun dulu):', 'Antrean Tunda');
  if (label === null) return;

  var list = getHeldTransactions();
  list.push({
    id: 'HOLD-' + Date.now().toString().slice(-4),
    waktu: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    label: label || 'Tanpa Catatan',
    cart: JSON.parse(JSON.stringify(window.posCart))
  });
  localStorage.setItem('ISLAMMART_POS_HOLD', JSON.stringify(list));

  window.posCart = [];
  renderKeranjangPOS();
  updateHoldBadgePOS();
  showToast('Transaksi ditunda! Silakan layani pembeli berikutnya.', 'success');
}

function bukaDaftarTundaPOS() {
  var list = getHeldTransactions();
  if (list.length === 0) return showToast('Tidak ada transaksi yang ditunda.', 'info');

  var pilihan = list.map((h, i) => `${i + 1}. [${h.waktu}] ${h.label} (${h.cart.length} item)`).join('\n');
  var idxStr = prompt('Pilih nomor transaksi yang ingin dipanggil kembali:\n\n' + pilihan, '1');
  if (!idxStr) return;

  var idx = parseInt(idxStr, 10) - 1;
  if (isNaN(idx) || !list[idx]) return showToast('Nomor tidak valid!', 'error');

  window.posCart = list[idx].cart;
  list.splice(idx, 1);
  localStorage.setItem('ISLAMMART_POS_HOLD', JSON.stringify(list));

  renderKeranjangPOS();
  updateHoldBadgePOS();
  showToast('Keranjang berhasil dipanggil kembali!', 'success');
}

// Proteksi Void / Hapus Transaksi dengan PIN Supervisor
async function voidTransaksiDenganPIN(trxId, noStruk) {
  var pin = prompt('Masukkan PIN Supervisor untuk membatalkan struk ' + noStruk + ':');
  if (pin === null) return;
  if (pin !== POS_SUPERVISOR_PIN) {
    return showToast('PIN Supervisor salah! Pembatalan ditolak.', 'error');
  }

  showLoading('Membatalkan transaksi...');
  try {
    const { error } = await supaClient.from('pos_transactions').update({ status: 'VOID' }).eq('id', trxId);
    hideLoading();
    if (error) throw error;
    if (typeof recordSystemLog === 'function') {
      recordSystemLog('VOID POS', 'Membatalkan struk ' + noStruk + ' dengan PIN Supervisor');
    }
    showToast('Struk ' + noStruk + ' berhasil di-VOID!', 'success');
    if (typeof bukaRiwayatShiftPOS === 'function') bukaRiwayatShiftPOS();
  } catch (err) {
    hideLoading();
    showToast('Gagal VOID: ' + err.message, 'error');
  }
}

// Antrean Offline POS (Otomatis simpan lokal jika internet putus)
function getOfflinePosQueue() {
  try { return JSON.parse(localStorage.getItem('ISLAMMART_POS_OFFLINE') || '[]'); } catch (e) { return []; }
}

function updateOfflineBadgePOS() {
  var q = getOfflinePosQueue();
  var btn = document.getElementById('btnPosOfflineSync');
  var cnt = document.getElementById('posOfflineCount');
  if (cnt) cnt.innerText = q.length;
  if (btn) btn.style.display = q.length > 0 ? 'flex' : 'none';
}

function simpanKeAntreanOfflinePOS(payloadTransaksi) {
  var q = getOfflinePosQueue();
  q.push(payloadTransaksi);
  localStorage.setItem('ISLAMMART_POS_OFFLINE', JSON.stringify(q));
  updateOfflineBadgePOS();
  showToast('Internet putus! Transaksi disimpan di Antrean Offline (' + q.length + ').', 'info');
}

async function syncAntreanOfflinePOS() {
  var q = getOfflinePosQueue();
  if (q.length === 0) return showToast('Tidak ada antrean offline.', 'info');
  if (!navigator.onLine) return showToast('Masih offline! Cek koneksi Wi-Fi dulu.', 'error');

  showLoading('Menyinkronkan ' + q.length + ' transaksi offline...');
  var gagal = [];
  for (var trx of q) {
    try {
      const { error } = await supaClient.from('pos_transactions').insert([trx]);
      if (error) throw error;
    } catch (e) {
      gagal.push(trx);
    }
  }
  localStorage.setItem('ISLAMMART_POS_OFFLINE', JSON.stringify(gagal));
  hideLoading();
  updateOfflineBadgePOS();

  if (gagal.length === 0) showToast('Semua transaksi offline berhasil disinkronkan!', 'success');
  else showToast(gagal.length + ' transaksi gagal disinkronkan, coba lagi nanti.', 'error');
}

window.addEventListener('online', function () {
  if (getOfflinePosQueue().length > 0) syncAntreanOfflinePOS();
});
document.addEventListener('DOMContentLoaded', function () {
  updateHoldBadgePOS();
  updateOfflineBadgePOS();
});