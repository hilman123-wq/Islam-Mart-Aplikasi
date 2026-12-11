// =========================================================================
// MODUL MESIN PROMO (JSM) & HARGA GROSIR OTOMATIS
// =========================================================================
window.activePosPromos = {}; // Map: barcode -> harga_promo
window.selectedPromoItem = null;

// Dipanggil otomatis saat Kasir POS dibuka
async function loadActivePromosForPOS() {
  try {
    var today = new Date().toISOString().split('T')[0];
    const { data, error } = await supaClient
      .from('promo_barang')
      .select('barcode, harga_promo')
      .eq('aktif', true)
      .lte('tgl_mulai', today)
      .gte('tgl_selesai', today);

    if (error) throw error;
    window.activePosPromos = {};
    (data || []).forEach(p => {
      if (p.barcode) window.activePosPromos[String(p.barcode).trim()] = Number(p.harga_promo) || 0;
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
  loadDaftarPromo();
}

async function cariBarangPromo(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var q = document.getElementById('promoScanInput').value.trim();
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

    // Ambil barang unik berdasarkan barcode
    var uniqueMap = {};
    data.forEach(b => {
      var key = b.barcode || b.nama;
      if (!uniqueMap[key]) uniqueMap[key] = b;
    });
    var list = Object.values(uniqueMap);

    if (list.length === 1) {
      pilihBarangPromo(list[0]);
    } else {
      var pilihan = list.map((b, i) => `${i + 1}. ${b.nama} (Normal: Rp ${Number(b.harga_jual || 0).toLocaleString('id-ID')})`).join('\n');
      var idxStr = prompt('Pilih nomor barang untuk promo:\n\n' + pilihan, '1');
      if (!idxStr) return;
      var idx = parseInt(idxStr, 10) - 1;
      if (list[idx]) pilihBarangPromo(list[idx]);
    }
  } catch (err) {
    hideLoading();
    showToast('Gagal mencari: ' + err.message, 'error');
  }
}

function pilihBarangPromo(b) {
  window.selectedPromoItem = b;
  document.getElementById('promoScanInput').value = b.barcode || b.nama;
  document.getElementById('promoBarangTerpilih').innerText =
    `${b.nama} • Harga Normal: Rp ${Number(b.harga_jual || 0).toLocaleString('id-ID')} (Modal: Rp ${Number(b.harga_beli || 0).toLocaleString('id-ID')})`;
  document.getElementById('promoHarga').value = '';
  document.getElementById('promoHarga').focus();
}

async function simpanPromoJSM(e) {
  e.preventDefault();
  if (!window.selectedPromoItem) return showToast('Cari dan pilih barang terlebih dahulu!', 'error');

  var b = window.selectedPromoItem;
  var hargaPromo = Number(document.getElementById('promoHarga').value) || 0;
  var tglMulai = document.getElementById('promoTglMulai').value;
  var tglSelesai = document.getElementById('promoTglSelesai').value;

  if (hargaPromo <= 0) return showToast('Harga promo harus lebih dari 0!', 'error');
  if (tglSelesai < tglMulai) return showToast('Tanggal selesai tidak boleh sebelum tanggal mulai!', 'error');

  showLoading('Menyimpan promo...');
  try {
    const { error } = await supaClient.from('promo_barang').insert([{
      barcode: String(b.barcode || b.nama),
      nama_barang: b.nama,
      harga_promo: hargaPromo,
      tgl_mulai: tglMulai,
      tgl_selesai: tglSelesai,
      aktif: true
    }]);
    hideLoading();
    if (error) throw error;

    showToast('Promo JSM berhasil disimpan & aktif di POS!', 'success');
    window.selectedPromoItem = null;
    document.getElementById('promoScanInput').value = '';
    document.getElementById('promoBarangTerpilih').innerText = 'Belum ada barang dipilih';
    document.getElementById('promoHarga').value = '';
    loadDaftarPromo();
    loadActivePromosForPOS();
  } catch (err) {
    hideLoading();
    showToast('Gagal simpan promo: ' + err.message, 'error');
  }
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
    if (!data || data.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">Belum ada promo terdaftar.</td></tr>';
      return;
    }

    var today = new Date().toISOString().split('T')[0];
    tb.innerHTML = data.map(p => {
      var isBerjalan = p.aktif && p.tgl_mulai <= today && p.tgl_selesai >= today;
      var badge = isBerjalan
        ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">AKTIF</span>'
        : (p.tgl_selesai < today
          ? '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">SELESAI</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">TERJADWAL</span>');

      return `<tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3"><div class="font-black text-slate-800">${p.nama_barang}</div><div class="text-[10px] font-mono text-slate-400">${p.barcode}</div></td>
        <td class="py-2.5 px-3 text-right font-mono font-black text-rose-600">Rp ${Number(p.harga_promo).toLocaleString('id-ID')}</td>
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
// CETAK LABEL RAK PROMO ALA RITEL MODERN (A4 - KUNING MERAH)
// =========================================================================
async function cetakLabelPromoA4() {
  var list = window.cachedPromoList || [];
  var today = new Date().toISOString().split('T')[0];

  // Filter hanya promo yang masih aktif / terjadwal (belum lewat tanggal)
  var aktifList = list.filter(p => p.aktif && p.tgl_selesai >= today);
  if (aktifList.length === 0) {
    return showToast('Tidak ada promo aktif/terjadwal untuk dicetak!', 'info');
  }

  showLoading('Menyiapkan label promo A4...');
  try {
    // Ambil harga normal dari master_barang berdasarkan barcode
    var barcodes = [...new Set(aktifList.map(p => String(p.barcode).trim()))];
    const { data: masterData } = await supaClient
      .from('master_barang')
      .select('barcode, harga_jual')
      .in('barcode', barcodes);

    var normalPriceMap = {};
    (masterData || []).forEach(m => {
      var bc = String(m.barcode).trim();
      if (!normalPriceMap[bc] && Number(m.harga_jual) > 0) {
        normalPriceMap[bc] = Number(m.harga_jual);
      }
    });

    hideLoading();

    // Bangun kartu label promo (12 label per lembar A4, 3 kolom x 4 baris)
    var cardsHtml = aktifList.map(p => {
      var bc = String(p.barcode).trim();
      var hPromo = Number(p.harga_promo) || 0;
      var hNormal = normalPriceMap[bc] || 0;
      var hemat = hNormal > hPromo ? (hNormal - hPromo) : 0;

      return `
        <div class="label-card">
          <div class="label-header">
            <span>★ PROMO HEMAT ★</span>
            <span class="store-tag">ISLAM MART</span>
          </div>
          <div class="label-body">
            <div class="prod-name">${p.nama_barang}</div>
            <div class="price-row">
              ${hNormal > hPromo ? `<div class="old-price">Rp ${hNormal.toLocaleString('id-ID')}</div>` : '<div></div>'}
              ${hemat > 0 ? `<div class="hemat-badge">HEMAT Rp ${hemat.toLocaleString('id-ID')}</div>` : ''}
            </div>
            <div class="promo-price">
              <span class="rp">Rp</span>${hPromo.toLocaleString('id-ID')}
            </div>
          </div>
          <div class="label-footer">
            <span>SKU: ${bc}</span>
            <span>Periode: ${p.tgl_mulai} s/d ${p.tgl_selesai}</span>
          </div>
        </div>
      `;
    }).join('');

    var printWin = window.open('', '_blank', 'width=900,height=700');
    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Cetak Label Promo - Islam Mart</title>
        <style>
          @page { size: A4 portrait; margin: 8mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0; background: #fff; }
          .grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 6px;
          }
          .label-card {
            border: 2px solid #dc2626;
            border-radius: 6px;
            overflow: hidden;
            background: #fef08a;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            height: 64mm;
            page-break-inside: avoid;
          }
          .label-header {
            background: #dc2626;
            color: #ffffff;
            padding: 4px 8px;
            font-size: 10px;
            font-weight: 900;
            display: flex;
            justify-content: space-between;
            align-items: center;
            letter-spacing: 0.5px;
          }
          .store-tag { font-size: 8px; background: #991b1b; padding: 1px 5px; border-radius: 3px; }
          .label-body { padding: 6px 8px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
          .prod-name {
            font-size: 11px;
            font-weight: 900;
            color: #0f172a;
            text-transform: uppercase;
            line-height: 1.2;
            max-height: 28px;
            overflow: hidden;
          }
          .price-row { display: flex; justify-content: space-between; align-items: center; margin-top: 4px; }
          .old-price { font-size: 11px; font-weight: 700; color: #475569; text-decoration: line-through; }
          .hemat-badge { background: #16a34a; color: #fff; font-size: 8.5px; font-weight: 900; padding: 2px 5px; border-radius: 4px; }
          .promo-price {
            font-size: 28px;
            font-weight: 900;
            color: #dc2626;
            text-align: right;
            line-height: 1;
            margin-top: 2px;
            letter-spacing: -0.5px;
          }
          .promo-price .rp { font-size: 13px; vertical-align: top; margin-right: 2px; }
          .label-footer {
            background: #ffffff;
            border-top: 1px dashed #dc2626;
            padding: 3px 6px;
            font-size: 8px;
            font-weight: 700;
            color: #334155;
            display: flex;
            justify-content: space-between;
          }
        </style>
      </head>
      <body>
        <div class="grid">${cardsHtml}</div>
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 300); };
        <\/script>
      </body>
      </html>
    `);
    printWin.document.close();
  } catch (err) {
    hideLoading();
    showToast('Gagal mencetak label promo: ' + err.message, 'error');
  }
}