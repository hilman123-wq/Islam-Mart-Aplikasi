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