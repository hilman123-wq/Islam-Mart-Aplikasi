// =========================================================================
// MODUL MESIN PROMO MULTI-TIPE (JSM, DISKON %, BUY X GET Y, BUY A GET B, PAKET)
// =========================================================================
window.activePosPromos = {}; // Map: barcode -> objek promo lengkap
window.selectedPromoItem = null;
window.selectedPromoGratisItem = null;
window.cachedPromoList = [];

async function loadActivePromosForPOS() {
  try {
    var today = new Date().toISOString().split('T')[0];
    const { data, error } = await supaClient
      .from('promo_barang')
      .select('*')
      .eq('aktif', true)
      .lte('tgl_mulai', today)
      .gte('tgl_selesai', today);

    if (error) throw error;
    window.activePosPromos = {};
    (data || []).forEach(p => {
      if (p.barcode) window.activePosPromos[String(p.barcode).trim()] = p;
    });
  } catch (err) {
    console.warn('Gagal memuat promo aktif POS:', err.message);
  }
}

function initPromoTab() {
  var today = new Date().toISOString().split('T')[0];
  var nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  if (document.getElementById('promoTglMulai') && !document.getElementById('promoTglMulai').value) {
    document.getElementById('promoTglMulai').value = today;
  }
  if (document.getElementById('promoTglSelesai') && !document.getElementById('promoTglSelesai').value) {
    document.getElementById('promoTglSelesai').value = nextWeek;
  }
  onJenisPromoChange();
  loadDaftarPromo();
}

function onJenisPromoChange() {
  var jenis = document.getElementById('promoJenis') ? document.getElementById('promoJenis').value : 'HARGA_SPESIAL';
  var wHarga = document.getElementById('wrapPromoHarga');
  var lblHarga = document.getElementById('lblPromoHarga');
  var wPersen = document.getElementById('wrapPromoPersen');
  var wMinQty = document.getElementById('wrapPromoMinQty');
  var wGratisQty = document.getElementById('wrapPromoGratisQty');
  var wGratisBrg = document.getElementById('wrapPromoBarangGratis');

  if (wHarga) wHarga.style.display = (jenis === 'HARGA_SPESIAL' || jenis === 'PAKET_HEMAT') ? 'block' : 'none';
  if (lblHarga) lblHarga.innerText = jenis === 'PAKET_HEMAT' ? 'Total Harga Paket (Rp) *' : 'Harga Promo / Pcs (Rp) *';
  if (wPersen) wPersen.style.display = jenis === 'DISKON_PERSEN' ? 'block' : 'none';
  if (wMinQty) wMinQty.style.display = (jenis === 'BUY_X_GET_Y' || jenis === 'BUY_A_GET_B' || jenis === 'PAKET_HEMAT') ? 'block' : 'none';
  if (wGratisQty) wGratisQty.style.display = (jenis === 'BUY_X_GET_Y' || jenis === 'BUY_A_GET_B') ? 'block' : 'none';
  if (wGratisBrg) wGratisBrg.style.display = jenis === 'BUY_A_GET_B' ? 'block' : 'none';
}

async function cariBarangPromo(e, target = 'UTAMA') {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var inpId = target === 'GRATIS' ? 'promoGratisInput' : 'promoScanInput';
  var q = document.getElementById(inpId).value.trim();
  if (!q) return;

  showLoading('Mencari barang...');
  try {
    var cleanQ = q.replace(/,/g, ' ');
    const { data, error } = await supaClient
      .from('master_barang')
      .select('barcode, nama, harga_jual, harga_beli')
      .or(`barcode.eq.${cleanQ},nama.ilike.%${cleanQ}%`)
      .limit(20);

    hideLoading();
    if (error) throw error;
    if (!data || data.length === 0) return showToast('Barang tidak ditemukan!', 'error');

    var uniqueMap = {};
    data.forEach(b => {
      var key = b.barcode || b.nama;
      if (!uniqueMap[key]) uniqueMap[key] = b;
    });
    var list = Object.values(uniqueMap);

    var terpilih = null;
    if (list.length === 1) {
      terpilih = list[0];
    } else {
      var pilihan = list.map((b, i) => `${i + 1}. ${b.nama} (Normal: Rp ${Number(b.harga_jual || 0).toLocaleString('id-ID')})`).join('\n');
      var idxStr = prompt('Pilih nomor barang:\n\n' + pilihan, '1');
      if (!idxStr) return;
      terpilih = list[parseInt(idxStr, 10) - 1];
    }

    if (!terpilih) return;
    if (target === 'GRATIS') {
      window.selectedPromoGratisItem = terpilih;
      document.getElementById('promoGratisInput').value = terpilih.barcode || terpilih.nama;
      document.getElementById('promoGratisTerpilih').innerText = `Hadiah: ${terpilih.nama} (${terpilih.barcode || '-'})`;
    } else {
      window.selectedPromoItem = terpilih;
      document.getElementById('promoScanInput').value = terpilih.barcode || terpilih.nama;
      document.getElementById('promoBarangTerpilih').innerText =
        `${terpilih.nama} • Normal: Rp ${Number(terpilih.harga_jual || 0).toLocaleString('id-ID')} (Modal: Rp ${Number(terpilih.harga_beli || 0).toLocaleString('id-ID')})`;
    }
  } catch (err) {
    hideLoading();
    showToast('Gagal mencari: ' + err.message, 'error');
  }
}

async function simpanPromoJSM(e) {
  e.preventDefault();
  if (!window.selectedPromoItem) return showToast('Cari dan pilih barang utama terlebih dahulu!', 'error');

  var jenis = document.getElementById('promoJenis').value;
  var b = window.selectedPromoItem;
  var hargaPromo = Number(document.getElementById('promoHarga').value) || 0;
  var diskonPersen = Number(document.getElementById('promoPersen').value) || 0;
  var minQty = parseInt(document.getElementById('promoMinQty').value, 10) || 1;
  var gratisQty = parseInt(document.getElementById('promoGratisQty').value, 10) || 0;
  var tglMulai = document.getElementById('promoTglMulai').value;
  var tglSelesai = document.getElementById('promoTglSelesai').value;

  if (tglSelesai < tglMulai) return showToast('Tanggal selesai tidak boleh sebelum tanggal mulai!', 'error');
  if ((jenis === 'HARGA_SPESIAL' || jenis === 'PAKET_HEMAT') && hargaPromo <= 0) return showToast('Isi harga promo/paket terlebih dahulu!', 'error');
  if (jenis === 'DISKON_PERSEN' && (diskonPersen <= 0 || diskonPersen >= 100)) return showToast('Isi diskon 1 - 99%!', 'error');
  if (jenis === 'BUY_A_GET_B' && !window.selectedPromoGratisItem) return showToast('Pilih barang hadiah (Barang B) terlebih dahulu!', 'error');

  var payload = {
    barcode: String(b.barcode || b.nama),
    nama_barang: b.nama,
    jenis_promo: jenis,
    harga_promo: (jenis === 'HARGA_SPESIAL' || jenis === 'PAKET_HEMAT') ? hargaPromo : 0,
    diskon_persen: jenis === 'DISKON_PERSEN' ? diskonPersen : 0,
    min_qty: (jenis === 'HARGA_SPESIAL' || jenis === 'DISKON_PERSEN') ? 1 : minQty,
    gratis_qty: (jenis === 'BUY_X_GET_Y' || jenis === 'BUY_A_GET_B') ? gratisQty : 0,
    gratis_barcode: jenis === 'BUY_A_GET_B' ? String(window.selectedPromoGratisItem.barcode || window.selectedPromoGratisItem.nama) : null,
    gratis_nama: jenis === 'BUY_A_GET_B' ? window.selectedPromoGratisItem.nama : null,
    tgl_mulai: tglMulai,
    tgl_selesai: tglSelesai,
    aktif: true
  };

  showLoading('Menyimpan promo...');
  try {
    const { error } = await supaClient.from('promo_barang').insert([payload]);
    hideLoading();
    if (error) throw error;

    showToast('Promo berhasil diaktifkan & langsung terbaca di POS!', 'success');
    window.selectedPromoItem = null;
    window.selectedPromoGratisItem = null;
    document.getElementById('promoScanInput').value = '';
    document.getElementById('promoBarangTerpilih').innerText = 'Belum ada barang dipilih';
    document.getElementById('promoHarga').value = '';
    document.getElementById('promoPersen').value = '';
    if (document.getElementById('promoGratisInput')) document.getElementById('promoGratisInput').value = '';
    if (document.getElementById('promoGratisTerpilih')) document.getElementById('promoGratisTerpilih').innerText = 'Belum ada barang gratis dipilih';

    loadDaftarPromo();
    loadActivePromosForPOS();
  } catch (err) {
    hideLoading();
    showToast('Gagal simpan promo: ' + err.message, 'error');
  }
}

function formatRingkasanPromo(p) {
  var j = p.jenis_promo || 'HARGA_SPESIAL';
  if (j === 'DISKON_PERSEN') return `DISKON ${p.diskon_persen}%`;
  if (j === 'BUY_X_GET_Y') return `BELI ${p.min_qty} GRATIS ${p.gratis_qty}`;
  if (j === 'BUY_A_GET_B') return `BELI ${p.min_qty} GRATIS ${p.gratis_qty} ${p.gratis_nama || ''}`;
  if (j === 'PAKET_HEMAT') return `BELI ${p.min_qty} HANYA Rp ${Number(p.harga_promo).toLocaleString('id-ID')}`;
  return `Rp ${Number(p.harga_promo).toLocaleString('id-ID')}`;
}

async function loadDaftarPromo() {
  var tb = document.getElementById('promoTableBody');
  if (!tb) return;
  tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-amber-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Memuat daftar promo...</td></tr>';

  try {
    const { data, error } = await supaClient
      .from('promo_barang')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;

    window.cachedPromoList = data || [];
    if (window.cachedPromoList.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">Belum ada promo terdaftar.</td></tr>';
      return;
    }

    var today = new Date().toISOString().split('T')[0];
    tb.innerHTML = window.cachedPromoList.map(p => {
      var isBerjalan = p.aktif && p.tgl_mulai <= today && p.tgl_selesai >= today;
      var badge = isBerjalan
        ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">AKTIF</span>'
        : (p.tgl_selesai < today
          ? '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">SELESAI</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">TERJADWAL</span>');

      return `<tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3"><div class="font-black text-slate-800">${p.nama_barang}</div><div class="text-[10px] font-mono text-slate-400">${p.barcode}</div></td>
        <td class="py-2.5 px-3 text-right font-mono font-black text-rose-600">${formatRingkasanPromo(p)}</td>
        <td class="py-2.5 px-3 text-center font-mono text-[11px] text-slate-600">${p.tgl_mulai} s/d ${p.tgl_selesai}</td>
        <td class="py-2.5 px-3 text-center">${badge}</td>
        <td class="py-2.5 px-3 text-center">
          <button type="button" onclick="hapusPromoJSM('${p.id}')" class="p-1.5 text-rose-500 hover:text-rose-700" title="Hapus Promo"><i class="fa-solid fa-trash-can"></i></button>
        </td>
      </tr>`;
    }).join('');
  } catch (err) {
    tb.innerHTML = '<tr><td colspan="5" class="py-6 text-center text-rose-500">Gagal memuat: ' + err.message + '</td></tr>';
  }
}

async function hapusPromoJSM(id) {
  if (!confirm('Hapus promo ini?')) return;
  try {
    const { error } = await supaClient.from('promo_barang').delete().eq('id', id);
    if (error) throw error;
    showToast('Promo dihapus.', 'success');
    loadDaftarPromo();
    loadActivePromosForPOS();
  } catch (err) {
    showToast('Gagal hapus: ' + err.message, 'error');
  }
}

// =========================================================================
// CETAK LABEL RAK PROMO A4 (OTOMATIS MENYESUAIKAN 5 JENIS PROMO)
// =========================================================================
async function cetakLabelPromoA4() {
  var list = window.cachedPromoList || [];
  var today = new Date().toISOString().split('T')[0];
  var aktifList = list.filter(p => p.aktif && p.tgl_selesai >= today);
  if (aktifList.length === 0) return showToast('Tidak ada promo aktif/terjadwal untuk dicetak!', 'info');

  showLoading('Menyiapkan label promo A4...');
  try {
    var barcodes = [...new Set(aktifList.map(p => String(p.barcode).trim()))];
    const { data: masterData } = await supaClient.from('master_barang').select('barcode, harga_jual').in('barcode', barcodes);

    var normalPriceMap = {};
    (masterData || []).forEach(m => {
      var bc = String(m.barcode).trim();
      if (!normalPriceMap[bc] && Number(m.harga_jual) > 0) normalPriceMap[bc] = Number(m.harga_jual);
    });
    hideLoading();

    var cardsHtml = aktifList.map(p => {
      var bc = String(p.barcode).trim();
      var j = p.jenis_promo || 'HARGA_SPESIAL';
      var hNormal = normalPriceMap[bc] || 0;
      var headerTitle = '★ PROMO HEMAT ★';
      var bodyHargaHtml = '';

      if (j === 'HARGA_SPESIAL') {
        var hPromo = Number(p.harga_promo) || 0;
        var hemat = hNormal > hPromo ? (hNormal - hPromo) : 0;
        bodyHargaHtml = `
          <div class="price-row">
            ${hNormal > hPromo ? `<div class="old-price">Rp ${hNormal.toLocaleString('id-ID')}</div>` : '<div></div>'}
            ${hemat > 0 ? `<div class="hemat-badge">HEMAT Rp ${hemat.toLocaleString('id-ID')}</div>` : ''}
          </div>
          <div class="promo-price"><span class="rp">Rp</span>${hPromo.toLocaleString('id-ID')}</div>`;
      } else if (j === 'DISKON_PERSEN') {
        headerTitle = `★ DISKON ${p.diskon_persen}% ★`;
        var hAkhir = hNormal > 0 ? Math.round(hNormal * (100 - Number(p.diskon_persen)) / 100) : 0;
        bodyHargaHtml = `
          <div class="price-row">
            ${hNormal > 0 ? `<div class="old-price">Rp ${hNormal.toLocaleString('id-ID')}</div>` : '<div></div>'}
            <div class="hemat-badge">DISC ${p.diskon_persen}%</div>
          </div>
          <div class="promo-price">${hAkhir > 0 ? `<span class="rp">Rp</span>${hAkhir.toLocaleString('id-ID')}` : `${p.diskon_persen}% OFF`}</div>`;
      } else if (j === 'BUY_X_GET_Y') {
        headerTitle = `★ BELI ${p.min_qty} GRATIS ${p.gratis_qty} ★`;
        bodyHargaHtml = `
          <div class="promo-big-tag">BELI ${p.min_qty} GRATIS ${p.gratis_qty}</div>
          <div style="font-size:11px;font-weight:900;text-align:right;color:#0f172a;">Harga: Rp ${hNormal.toLocaleString('id-ID')} / pcs</div>`;
      } else if (j === 'BUY_A_GET_B') {
        headerTitle = '★ PROMO HADIAH ★';
        bodyHargaHtml = `
          <div class="promo-big-tag" style="font-size:14px;">BELI ${p.min_qty} GRATIS ${p.gratis_qty}</div>
          <div style="font-size:10px;font-weight:900;color:#15803d;background:#dcfce7;padding:2px 5px;border-radius:4px;">FREE: ${p.gratis_nama || '-'}</div>`;
      } else if (j === 'PAKET_HEMAT') {
        headerTitle = '★ PAKET HEMAT ★';
        bodyHargaHtml = `
          <div class="price-row"><div class="hemat-badge">BELI ${p.min_qty} PCS</div></div>
          <div class="promo-price"><span class="rp">Rp</span>${Number(p.harga_promo).toLocaleString('id-ID')}</div>`;
      }

      return `
        <div class="label-card">
          <div class="label-header"><span>${headerTitle}</span><span class="store-tag">ISLAM MART</span></div>
          <div class="label-body">
            <div class="prod-name">${p.nama_barang}</div>
            ${bodyHargaHtml}
          </div>
          <div class="label-footer"><span>SKU: ${bc}</span><span>${p.tgl_mulai} s/d ${p.tgl_selesai}</span></div>
        </div>`;
    }).join('');

    var printWin = window.open('', '_blank', 'width=900,height=700');
    printWin.document.write(`
      <!DOCTYPE html><html><head><title>Cetak Label Promo - Islam Mart</title>
      <style>
        @page { size: A4 portrait; margin: 8mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; background: #fff; }
        .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .label-card { border: 2px solid #dc2626; border-radius: 6px; overflow: hidden; background: #fef08a; display: flex; flex-direction: column; justify-content: space-between; height: 64mm; page-break-inside: avoid; }
        .label-header { background: #dc2626; color: #fff; padding: 4px 8px; font-size: 10px; font-weight: 900; display: flex; justify-content: space-between; align-items: center; }
        .store-tag { font-size: 8px; background: #991b1b; padding: 1px 5px; border-radius: 3px; }
        .label-body { padding: 6px 8px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
        .prod-name { font-size: 11px; font-weight: 900; color: #0f172a; text-transform: uppercase; line-height: 1.2; max-height: 28px; overflow: hidden; }
        .price-row { display: flex; justify-content: space-between; align-items: center; margin-top: 4px; }
        .old-price { font-size: 11px; font-weight: 700; color: #475569; text-decoration: line-through; }
        .hemat-badge { background: #16a34a; color: #fff; font-size: 8.5px; font-weight: 900; padding: 2px 5px; border-radius: 4px; }
        .promo-price { font-size: 26px; font-weight: 900; color: #dc2626; text-align: right; line-height: 1; }
        .promo-price .rp { font-size: 12px; vertical-align: top; margin-right: 2px; }
        .promo-big-tag { background: #dc2626; color: #fef08a; font-size: 16px; font-weight: 900; text-align: center; padding: 4px; border-radius: 4px; }
        .label-footer { background: #fff; border-top: 1px dashed #dc2626; padding: 3px 6px; font-size: 8px; font-weight: 700; color: #334155; display: flex; justify-content: space-between; }
      </style></head>
      <body><div class="grid">${cardsHtml}</div>
      <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };<\/script></body></html>
    `);
    printWin.document.close();
  } catch (err) {
    hideLoading();
    showToast('Gagal mencetak label promo: ' + err.message, 'error');
  }
}