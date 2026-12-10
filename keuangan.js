// =========================================================================
// MODUL KEUANGAN RETAIL (VERIFIKASI SETORAN, BIAYA OPS, & LABA RUGI)
// =========================================================================

window.lastLabaRugiData = null;

function initKeuanganTab() {
  var today = new Date().toISOString().split('T')[0];
  var curMonth = today.substring(0, 7);

  if (document.getElementById('biayaTanggal') && !document.getElementById('biayaTanggal').value) {
    document.getElementById('biayaTanggal').value = today;
  }
  if (document.getElementById('biayaFilterBulan') && !document.getElementById('biayaFilterBulan').value) {
    document.getElementById('biayaFilterBulan').value = curMonth;
  }
  if (document.getElementById('labaFilterBulan') && !document.getElementById('labaFilterBulan').value) {
    document.getElementById('labaFilterBulan').value = curMonth;
  }

  switchKeuSubTab('setoran');
}

function switchKeuSubTab(mode) {
  var map = {
    setoran: { tab: 'keuSubTabSetoran', btn: 'btnKeuSubSetoran', color: 'bg-purple-600' },
    biaya: { tab: 'keuSubTabBiaya', btn: 'btnKeuSubBiaya', color: 'bg-purple-600' },
    laba: { tab: 'keuSubTabLaba', btn: 'btnKeuSubLaba', color: 'bg-emerald-600' }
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

  if (mode === 'setoran') loadSetoranKasir();
  else if (mode === 'biaya') loadDaftarBiaya();
  else if (mode === 'laba') loadLaporanLabaRugi();
}

// ==========================================
// 1. VERIFIKASI SETORAN SHIFT KASIR
// ==========================================
async function loadSetoranKasir() {
  var tb = document.getElementById('keuSetoranTableBody');
  var fUnit = document.getElementById('keuFilterUnitSetoran').value;
  var fStatus = document.getElementById('keuFilterStatusSetoran').value;

  tb.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-slate-400">Memuat data setoran...</td></tr>';
  try {
    let query = supaClient
      .from('pos_shifts')
      .select('*')
      .eq('status', 'CLOSED')
      .order('waktu_tutup', { ascending: false })
      .limit(100);

    if (fUnit !== 'ALL') query = query.eq('unit_toko', fUnit);
    if (fStatus !== 'ALL') query = query.eq('status_verifikasi', fStatus);

    const { data, error } = await query;
    if (error) throw error;

    if (!data || data.length === 0) {
      tb.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-slate-400">Tidak ada data setoran kasir pada filter ini.</td></tr>';
      return;
    }

    var html = '';
    data.forEach(s => {
      var tglTutup = s.waktu_tutup ? new Date(s.waktu_tutup).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
      var selisih = Number(s.selisih_kas) || 0;
      var clsSelisih = selisih < 0 ? 'text-rose-600' : (selisih > 0 ? 'text-emerald-600' : 'text-slate-600');
      var isVerified = s.status_verifikasi === 'Terverifikasi';

      var aksiHtml = isVerified
        ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">✔ ${s.verifikasi_oleh || 'Terverifikasi'}</span>`
        : `<button type="button" onclick="verifikasiSetoranShift('${s.id}', '${s.kasir_nama}', ${Number(s.uang_fisik_laci) || 0})" class="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-[10px] font-black shadow-sm active:scale-95 transition">Terima & Verifikasi</button>`;

      html += `
        <tr class="hover:bg-slate-50">
          <td class="py-3 px-3">
            <div class="font-black text-slate-800">${s.kasir_nama}</div>
            <div class="text-[10px] text-slate-400">Tutup: ${tglTutup}</div>
            ${s.catatan ? `<div class="text-[10px] text-slate-500 italic mt-0.5">"${s.catatan}"</div>` : ''}
          </td>
          <td class="py-3 px-3 font-bold text-slate-700">${s.unit_toko}</td>
          <td class="py-3 px-3 text-right font-mono font-bold text-emerald-700">Rp ${Number(s.total_tunai_sistem || 0).toLocaleString('id-ID')}</td>
          <td class="py-3 px-3 text-right font-mono font-bold text-blue-700">Rp ${Number(s.total_non_tunai || 0).toLocaleString('id-ID')}</td>
          <td class="py-3 px-3 text-right font-mono font-black text-slate-800">Rp ${Number(s.uang_fisik_laci || 0).toLocaleString('id-ID')}</td>
          <td class="py-3 px-3 text-right font-mono font-black ${clsSelisih}">${selisih > 0 ? '+' : ''}Rp ${selisih.toLocaleString('id-ID')}</td>
          <td class="py-3 px-3 text-center">${aksiHtml}</td>
        </tr>
      `;
    });
    tb.innerHTML = html;
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

async function verifikasiSetoranShift(shiftId, kasirNama, uangFisik) {
  var catatan = prompt(`Verifikasi penerimaan setoran dari ${kasirNama} sebesar Rp ${uangFisik.toLocaleString('id-ID')}?\nCatatan keuangan (opsional):`, 'Uang diterima sesuai');
  if (catatan === null) return;

  showLoading('Memverifikasi setoran...');
  try {
    const { error } = await supaClient
      .from('pos_shifts')
      .update({
        status_verifikasi: 'Terverifikasi',
        verifikasi_oleh: currentUser ? currentUser.nama : 'Keuangan',
        waktu_verifikasi: new Date().toISOString(),
        catatan_keuangan: catatan.trim()
      })
      .eq('id', shiftId);

    hideLoading();
    if (error) throw error;
    showToast('Setoran kasir berhasil diverifikasi!', 'success');
    loadSetoranKasir();
  } catch (err) {
    hideLoading();
    showToast('Gagal verifikasi: ' + err.message, 'error');
  }
}

// ==========================================
// 2. BIAYA OPERASIONAL TOKO
// ==========================================
async function simpanBiayaOperasional(e) {
  e.preventDefault();
  var payload = {
    tanggal: document.getElementById('biayaTanggal').value,
    unit_toko: document.getElementById('biayaUnit').value,
    kategori: document.getElementById('biayaKategori').value,
    nominal: Number(document.getElementById('biayaNominal').value) || 0,
    keterangan: document.getElementById('biayaKeterangan').value.trim(),
    petugas: currentUser ? currentUser.nama : 'Keuangan'
  };

  showLoading('Menyimpan biaya...');
  try {
    const { error } = await supaClient.from('keuangan_biaya').insert([payload]);
    hideLoading();
    if (error) throw error;

    showToast('Biaya operasional tercatat!', 'success');
    document.getElementById('biayaNominal').value = '';
    document.getElementById('biayaKeterangan').value = '';
    loadDaftarBiaya();
  } catch (err) {
    hideLoading();
    showToast('Gagal simpan biaya: ' + err.message, 'error');
  }
}

async function loadDaftarBiaya() {
  var tb = document.getElementById('keuBiayaTableBody');
  var bulan = document.getElementById('biayaFilterBulan').value;
  var unit = document.getElementById('biayaFilterUnit').value;

  tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Memuat biaya...</td></tr>';
  try {
    let query = supaClient.from('keuangan_biaya').select('*').order('tanggal', { ascending: false });
    if (unit !== 'ALL') query = query.eq('unit_toko', unit);
    if (bulan) {
      var [y, m] = bulan.split('-');
      var lastDay = new Date(y, m, 0).getDate();
      query = query.gte('tanggal', `${bulan}-01`).lte('tanggal', `${bulan}-${lastDay}`);
    }

    const { data, error } = await query;
    if (error) throw error;

    if (!data || data.length === 0) {
      tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Belum ada biaya operasional di periode ini.</td></tr>';
      return;
    }

    var html = '';
    var total = 0;
    data.forEach(b => {
      total += Number(b.nominal) || 0;
      html += `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-mono">${b.tanggal}</td>
          <td class="py-2.5 px-3 font-bold">${b.unit_toko}</td>
          <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold">${b.kategori}</span></td>
          <td class="py-2.5 px-3">${b.keterangan}</td>
          <td class="py-2.5 px-3 text-right font-mono font-black text-rose-600">Rp ${Number(b.nominal).toLocaleString('id-ID')}</td>
          <td class="py-2.5 px-2 text-center">
            <button type="button" onclick="hapusBiayaOperasional('${b.id}')" class="text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash-can"></i></button>
          </td>
        </tr>
      `;
    });
    html += `<tr class="bg-slate-50 font-black"><td colspan="4" class="py-2.5 px-3 text-right">TOTAL BIAYA OPERASIONAL</td><td class="py-2.5 px-3 text-right font-mono text-rose-700">Rp ${total.toLocaleString('id-ID')}</td><td></td></tr>`;
    tb.innerHTML = html;
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

async function hapusBiayaOperasional(id) {
  if (!confirm('Hapus catatan biaya ini?')) return;
  try {
    const { error } = await supaClient.from('keuangan_biaya').delete().eq('id', id);
    if (error) throw error;
    showToast('Biaya dihapus.', 'success');
    loadDaftarBiaya();
  } catch (err) {
    showToast('Gagal hapus: ' + err.message, 'error');
  }
}

// ==========================================
// 3. LAPORAN LABA RUGI RETAIL OTOMATIS
// ==========================================
async function loadLaporanLabaRugi() {
  var bulan = document.getElementById('labaFilterBulan').value;
  var unit = document.getElementById('labaFilterUnit').value;
  var tb = document.getElementById('lrDetailTableBody');

  if (!bulan) return;
  var [y, m] = bulan.split('-');
  var lastDay = new Date(y, m, 0).getDate();
  var startDate = `${bulan}-01`;
  var endDate = `${bulan}-${lastDay}`;

  tb.innerHTML = '<tr><td colspan="2" class="py-8 text-center text-slate-400"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Menghitung Laporan Laba Rugi...</td></tr>';

  try {
    // A. Tarik Transaksi POS + Item (untuk Omzet & HPP)
    let qPos = supaClient
      .from('pos_transactions')
      .select('total_bayar, metode_bayar, pos_transaction_items(qty, harga_modal)')
      .eq('status', 'SELESAI')
      .gte('created_at', `${startDate}T00:00:00`)
      .lte('created_at', `${endDate}T23:59:59`);
    if (unit !== 'ALL') qPos = qPos.eq('unit_toko', unit);

    // B. Tarik Biaya Operasional
    let qBiaya = supaClient
      .from('keuangan_biaya')
      .select('nominal')
      .gte('tanggal', startDate)
      .lte('tanggal', endDate);
    if (unit !== 'ALL') qBiaya = qBiaya.eq('unit_toko', unit);

    // C. Tarik Selisih SO yang sudah Diterapkan
    let qSO = supaClient
      .from('riwayat_so')
      .select('total_kerugian')
      .eq('status', 'Diterapkan')
      .gte('tanggal', startDate)
      .lte('tanggal', endDate);
    if (unit !== 'ALL') qSO = qSO.eq('unit_toko', unit);

    // D. Tarik Kerugian Bad Stock (Barang Rusak / Expired)
    let qBS = supaClient
      .from('bad_stock_retur')
      .select('total_nilai')
      .eq('jenis', 'BAD_STOCK')
      .gte('tanggal', startDate)
      .lte('tanggal', endDate);
    if (unit !== 'ALL') qBS = qBS.eq('unit_toko', unit);

    const [resPos, resBiaya, resSO, resBS] = await Promise.all([qPos, qBiaya, qSO, qBS]);
    if (resPos.error) throw resPos.error;
    if (resBiaya.error) throw resBiaya.error;
    if (resSO.error) throw resSO.error;
    if (resBS.error) throw resBS.error;

    var omzetTunai = 0;
    var omzetNonTunai = 0;
    var totalHpp = 0;

    (resPos.data || []).forEach(trx => {
      var nom = Number(trx.total_bayar) || 0;
      if (trx.metode_bayar === 'Tunai') omzetTunai += nom;
      else omzetNonTunai += nom;

      (trx.pos_transaction_items || []).forEach(it => {
        totalHpp += (Number(it.qty) || 0) * (Number(it.harga_modal) || 0);
      });
    });

    var totalOmzet = omzetTunai + omzetNonTunai;
    var labaKotor = totalOmzet - totalHpp;

    var totalBiayaOps = (resBiaya.data || []).reduce((acc, b) => acc + (Number(b.nominal) || 0), 0);
    var totalBadStock = (resBS.data || []).reduce((acc, r) => acc + (Number(r.total_nilai) || 0), 0);
    // Selisih SO negatif berarti rugi (mengurangi laba), positif berarti lebih (menambah)
    var totalSelisihSO = (resSO.data || []).reduce((acc, r) => acc + (Number(r.total_kerugian) || 0), 0);

    var labaBersih = labaKotor - totalBiayaOps - totalBadStock + totalSelisihSO;

    window.lastLabaRugiData = {
      bulan, unit, omzetTunai, omzetNonTunai, totalOmzet,
      totalHpp, labaKotor, totalBiayaOps, totalBadStock, totalSelisihSO, labaBersih
    };

    document.getElementById('lrOmzetCard').innerText = 'Rp ' + totalOmzet.toLocaleString('id-ID');
    document.getElementById('lrLabaKotorCard').innerText = 'Rp ' + labaKotor.toLocaleString('id-ID');
    document.getElementById('lrLabaBersihCard').innerText = (labaBersih < 0 ? '-Rp ' : 'Rp ') + Math.abs(labaBersih).toLocaleString('id-ID');

    tb.innerHTML = `
      <tr><td class="py-3 px-4 pl-6 text-slate-500">Penjualan Tunai (POS)</td><td class="py-3 px-4 text-right font-mono">Rp ${omzetTunai.toLocaleString('id-ID')}</td></tr>
      <tr><td class="py-3 px-4 pl-6 text-slate-500">Penjualan Non-Tunai (QRIS / EDC)</td><td class="py-3 px-4 text-right font-mono">Rp ${omzetNonTunai.toLocaleString('id-ID')}</td></tr>
      <tr class="bg-slate-50 font-black"><td class="py-3 px-4">TOTAL OMZET PENJUALAN</td><td class="py-3 px-4 text-right font-mono">Rp ${totalOmzet.toLocaleString('id-ID')}</td></tr>
      <tr><td class="py-3 px-4 text-rose-600">(-) Harga Pokok Penjualan (HPP / Modal Barang)</td><td class="py-3 px-4 text-right font-mono text-rose-600">-Rp ${totalHpp.toLocaleString('id-ID')}</td></tr>
      <tr class="bg-blue-50 font-black text-blue-900"><td class="py-3 px-4">LABA KOTOR</td><td class="py-3 px-4 text-right font-mono">Rp ${labaKotor.toLocaleString('id-ID')}</td></tr>
      <tr><td class="py-3 px-4 text-rose-600">(-) Total Biaya Operasional Toko</td><td class="py-3 px-4 text-right font-mono text-rose-600">-Rp ${totalBiayaOps.toLocaleString('id-ID')}</td></tr>
      <tr><td class="py-3 px-4 text-rose-600">(-) Kerugian Bad Stock (Rusak / Expired)</td><td class="py-3 px-4 text-right font-mono text-rose-600">-Rp ${totalBadStock.toLocaleString('id-ID')}</td></tr>
      <tr><td class="py-3 px-4 ${totalSelisihSO < 0 ? 'text-rose-600' : 'text-emerald-600'}">(+/-) Selisih Stock Opname (Diterapkan)</td><td class="py-3 px-4 text-right font-mono ${totalSelisihSO < 0 ? 'text-rose-600' : 'text-emerald-600'}">${totalSelisihSO >= 0 ? '+' : '-'}Rp ${Math.abs(totalSelisihSO).toLocaleString('id-ID')}</td></tr>
      <tr class="bg-emerald-100 font-black text-emerald-950 text-sm"><td class="py-3.5 px-4">LABA BERSIH PERIODE ${bulan}</td><td class="py-3.5 px-4 text-right font-mono">${labaBersih < 0 ? '-Rp ' : 'Rp '}${Math.abs(labaBersih).toLocaleString('id-ID')}</td></tr>
    `;
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="2" class="py-6 text-center text-rose-500">Gagal memuat: ${err.message}</td></tr>`;
  }
}

function exportLabaRugiExcel() {
  if (!window.lastLabaRugiData) return showToast('Data belum dimuat!', 'error');
  var d = window.lastLabaRugiData;
  var rows = [
    { 'Komponen': 'Penjualan Tunai (POS)', 'Nominal (Rp)': d.omzetTunai },
    { 'Komponen': 'Penjualan Non-Tunai (QRIS / EDC)', 'Nominal (Rp)': d.omzetNonTunai },
    { 'Komponen': 'TOTAL OMZET PENJUALAN', 'Nominal (Rp)': d.totalOmzet },
    { 'Komponen': 'Harga Pokok Penjualan (HPP)', 'Nominal (Rp)': -d.totalHpp },
    { 'Komponen': 'LABA KOTOR', 'Nominal (Rp)': d.labaKotor },
    { 'Komponen': 'Biaya Operasional Toko', 'Nominal (Rp)': -d.totalBiayaOps },
    { 'Komponen': 'Kerugian Bad Stock (Rusak / Expired)', 'Nominal (Rp)': -d.totalBadStock },
    { 'Komponen': 'Selisih Stock Opname (Diterapkan)', 'Nominal (Rp)': d.totalSelisihSO },
    { 'Komponen': 'LABA BERSIH', 'Nominal (Rp)': d.labaBersih }
  ];
  var ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{ wch: 38 }, { wch: 20 }];
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laba Rugi');
  XLSX.writeFile(wb, `Laporan_Laba_Rugi_${d.unit}_${d.bulan}.xlsx`);
}