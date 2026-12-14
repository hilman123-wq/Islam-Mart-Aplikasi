// =========================================================================
// MODUL TERPADU: DASHBOARD DC, RADAR EXPIRED, RETUR CABANG & ORDER PO
// =========================================================================

window.dcLanjutanCurrentTab = 'dashboard';
window.returCart = [];
window.cachedReturList = [];
window.poCart = [];
window.cachedPOList = [];
window.activePOBeingProcessed = null;

function bukaPusatKontrolDC(tabAwal) {
  var modal = document.getElementById('dcPusatKontrolModal');
  if (!modal) return;
  modal.style.display = 'flex';
  switchDcKontrolTab(tabAwal || window.dcLanjutanCurrentTab || 'dashboard');
}

function tutupPusatKontrolDC() {
  var modal = document.getElementById('dcPusatKontrolModal');
  if (modal) modal.style.display = 'none';
}

function switchDcKontrolTab(tab) {
  window.dcLanjutanCurrentTab = tab;
  var tabs = ['dashboard', 'expired', 'retur', 'po'];
  tabs.forEach(t => {
    var pane = document.getElementById('dcPane_' + t);
    var btn = document.getElementById('dcTabBtn_' + t);
    if (pane) pane.style.display = (t === tab) ? 'block' : 'none';
    if (btn) {
      btn.className = (t === tab)
        ? 'px-3.5 py-2 rounded-xl text-xs font-black bg-indigo-600 text-white shadow-xs transition shrink-0'
        : 'px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition shrink-0';
    }
  });

  if (tab === 'dashboard') loadDashboardEksekutifDC();
  else if (tab === 'expired') loadRadarExpiredDC();
  else if (tab === 'retur') initTabReturCabang();
  else if (tab === 'po') initTabOrderPO();
}

// =========================================================================
// 1. DASHBOARD EKSEKUTIF DC (VALUASI ASET, HUTANG TEMPO & AUDIT SELISIH)
// =========================================================================
async function loadDashboardEksekutifDC() {
  var wrapValuasi = document.getElementById('dcValuasiCards');
  var tbTempo = document.getElementById('dcAuditTempoBody');
  var tbSelisih = document.getElementById('dcAuditSelisihBody');

  if (wrapValuasi) wrapValuasi.innerHTML = '<div class="col-span-full py-6 text-center text-slate-400 text-xs">Menghitung valuasi aset seluruh unit...</div>';

  try {
    // A. Hitung Valuasi Stok per Unit
    const { data: allBarang, error: errBrg } = await supaClient
      .from('master_barang')
      .select('im, qty, harga_beli, harga_jual');
    if (errBrg) throw errBrg;

    var units = ['Gudang Pusat', 'Banin', 'Banat', 'Kantin Daycare'];
    var stats = {};
    units.forEach(u => {
      stats[u] = { sku: 0, pcs: 0, modal: 0, omzet: 0 };
    });

    (allBarang || []).forEach(b => {
      var u = units.find(x => String(b.im || '').toLowerCase() === x.toLowerCase()) || 'Lainnya';
      if (!stats[u]) stats[u] = { sku: 0, pcs: 0, modal: 0, omzet: 0 };
      var q = Math.max(0, Number(b.qty) || 0);
      var hb = Math.max(0, Number(b.harga_beli) || 0);
      var hj = Math.max(0, Number(b.harga_jual) || 0);
      stats[u].sku += 1;
      stats[u].pcs += q;
      stats[u].modal += (q * hb);
      stats[u].omzet += (q * hj);
    });

    var grandModal = 0, grandOmzet = 0, grandPcs = 0;
    units.forEach(u => {
      grandModal += stats[u].modal;
      grandOmzet += stats[u].omzet;
      grandPcs += stats[u].pcs;
    });

    if (wrapValuasi) {
      var cardsHtml = `
        <div class="p-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-700 text-white shadow-sm col-span-full sm:col-span-2">
          <div class="text-[10px] font-black uppercase tracking-wider text-indigo-100">Total Valuasi Aset Islam Mart</div>
          <div class="text-xl font-black font-mono mt-1">Rp ${grandModal.toLocaleString('id-ID')}</div>
          <div class="text-[11px] text-indigo-100 mt-1">
            Potensi Jual: <b>Rp ${grandOmzet.toLocaleString('id-ID')}</b> • Fisik: <b>${grandPcs.toLocaleString('id-ID')} Pcs</b>
          </div>
        </div>
      `;

      units.forEach(u => {
        var s = stats[u];
        cardsHtml += `
          <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
            <div class="flex items-center justify-between">
              <span class="font-black text-xs text-slate-800">${u}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border text-slate-600">${s.sku} SKU</span>
            </div>
            <div class="font-mono font-black text-sm text-blue-700 mt-1.5">Rp ${s.modal.toLocaleString('id-ID')}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">${s.pcs.toLocaleString('id-ID')} Pcs • Jual: Rp ${s.omzet.toLocaleString('id-ID')}</div>
          </div>
        `;
      });
      wrapValuasi.innerHTML = cardsHtml;
    }

    // B. Daftar Hutang Supplier Tempo
    const { data: listTempo } = await supaClient
      .from('pembelian_faktur')
      .select('*')
      .eq('status_bayar', 'Tempo')
      .order('jatuh_tempo', { ascending: true })
      .limit(30);

    if (tbTempo) {
      if (!listTempo || listTempo.length === 0) {
        tbTempo.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Tidak ada faktur Tempo yang belum lunas.</td></tr>';
      } else {
        var today = new Date().toISOString().split('T')[0];
        tbTempo.innerHTML = listTempo.map(f => {
          var lewat = f.jatuh_tempo && f.jatuh_tempo <= today;
          return `
            <tr class="hover:bg-slate-50">
              <td class="py-2 px-3 font-mono font-bold text-slate-800">${f.no_faktur}</td>
              <td class="py-2 px-3 font-bold">${f.supplier} <span class="text-[10px] text-slate-400">(${f.unit_toko})</span></td>
              <td class="py-2 px-3 text-center">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${lewat ? 'bg-rose-100 text-rose-700 animate-pulse' : 'bg-amber-100 text-amber-800'}">
                  ${f.jatuh_tempo || '-'}
                </span>
              </td>
              <td class="py-2 px-3 text-right font-mono font-black text-rose-700">Rp ${Number(f.total_nominal).toLocaleString('id-ID')}</td>
              <td class="py-2 px-3 text-center">
                <button type="button" onclick="lunasiDariDashboardDC('${f.id}', '${f.no_faktur}')" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black">Lunasi</button>
              </td>
            </tr>
          `;
        }).join('');
      }
    }

    // C. Audit Selisih Mutasi Cabang
    const { data: listSelisih } = await supaClient
      .from('mutasi_stok')
      .select('*')
      .eq('status', 'Diterima (Selisih)')
      .order('created_at', { ascending: false })
      .limit(20);

    if (tbSelisih) {
      if (!listSelisih || listSelisih.length === 0) {
        tbSelisih.innerHTML = '<tr><td colspan="4" class="py-5 text-center text-emerald-600 font-bold">Semua pengiriman mutasi diterima klop tanpa selisih.</td></tr>';
      } else {
        tbSelisih.innerHTML = listSelisih.map(m => `
          <tr class="hover:bg-slate-50">
            <td class="py-2 px-3 font-mono font-black text-rose-700">${m.no_mutasi}<div class="text-[10px] text-slate-400 font-sans">${m.tanggal}</div></td>
            <td class="py-2 px-3 font-bold text-slate-700">${m.unit_asal} → ${m.unit_tujuan}</td>
            <td class="py-2 px-3 text-[11px] text-slate-600">${m.catatan || '-'}</td>
            <td class="py-2 px-3 text-center text-[10px] font-bold text-slate-500">${m.petugas_terima || '-'}</td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    showToast('Gagal memuat Dashboard DC: ' + err.message, 'error');
  }
}

async function lunasiDariDashboardDC(id, noFaktur) {
  if (!confirm(`Tandai faktur Tempo ${noFaktur} sudah LUNAS?`)) return;
  showLoading('Melunasi faktur...');
  try {
    const { error } = await supaClient.from('pembelian_faktur').update({ status_bayar: 'Lunas' }).eq('id', id);
    hideLoading();
    if (error) throw error;
    showToast(`Faktur ${noFaktur} lunas!`, 'success');
    loadDashboardEksekutifDC();
  } catch (err) {
    hideLoading();
    showToast('Gagal: ' + err.message, 'error');
  }
}

// =========================================================================
// 2. RADAR EXPIRED (FEFO) & PERINGATAN KADALUARSA
// =========================================================================
async function loadRadarExpiredDC() {
  var tb = document.getElementById('dcRadarExpiredBody');
  var fUnit = document.getElementById('dcExpFilterUnit')?.value || 'ALL';
  if (!tb) return;

  tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Memindai tanggal kadaluarsa barang masuk...</td></tr>';
  try {
    const { data, error } = await supaClient
      .from('pembelian_items')
      .select('*, pembelian_faktur(no_faktur, unit_toko, supplier, tanggal)')
      .not('expired_date', 'is', null)
      .order('expired_date', { ascending: true })
      .limit(150);
    if (error) throw error;

    var now = new Date();
    now.setHours(0, 0, 0, 0);

    var filtered = (data || []).filter(it => {
      var u = it.pembelian_faktur?.unit_toko || '';
      return fUnit === 'ALL' || u === fUnit;
    });

    if (filtered.length === 0) {
      tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Belum ada data tanggal kadaluarsa yang tercatat.</td></tr>';
      return;
    }

    tb.innerHTML = filtered.map(it => {
      var expDate = new Date(it.expired_date + 'T00:00:00');
      var diffDays = Math.ceil((expDate - now) / (1000 * 60 * 60 * 24));
      var badge = '';
      if (diffDays < 0) {
        badge = `<span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">EXPIRED (${Math.abs(diffDays)} hr lalu)</span>`;
      } else if (diffDays <= 30) {
        badge = `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">KRITIS (${diffDays} hr lagi)</span>`;
      } else if (diffDays <= 60) {
        badge = `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">WASPADA (${diffDays} hr lagi)</span>`;
      } else {
        badge = `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Aman (${diffDays} hr)</span>`;
      }

      var fk = it.pembelian_faktur || {};
      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3">
            <div class="font-black text-slate-800">${it.nama_barang}</div>
            <div class="text-[10px] font-mono text-slate-400">${it.barcode || '-'}</div>
          </td>
          <td class="py-2.5 px-3 font-bold text-slate-700">${fk.unit_toko || '-'}</td>
          <td class="py-2.5 px-3 text-center font-mono font-black text-slate-800">${it.expired_date}</td>
          <td class="py-2.5 px-3 text-center">${badge}</td>
          <td class="py-2.5 px-3 text-center font-bold">${it.qty} Pcs</td>
          <td class="py-2.5 px-3 text-[10px] text-slate-500">${fk.supplier || '-'} (${fk.no_faktur || '-'})</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-rose-500">Gagal memuat radar expired: ${err.message}</td></tr>`;
  }
}

// =========================================================================
// 3. RETUR CABANG KE GUDANG PUSAT (DC)
// =========================================================================
function initTabReturCabang() {
  var tgl = document.getElementById('returTanggal');
  if (tgl && !tgl.value) tgl.value = new Date().toISOString().split('T')[0];
  renderCartRetur();
  loadDaftarRetur();
}

async function cariBarangRetur(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var inp = document.getElementById('returScanInput');
  var q = inp.value.trim();
  if (!q) return;

  var unitAsal = document.getElementById('returUnitAsal').value;
  var cleanQ = q.replace(/,/g, ' ');

  showLoading('Mencari stok di ' + unitAsal + '...');
  try {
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

    var ref = data.find(b => String(b.barcode) === q) || data[0];
    if ((Number(ref.qty) || 0) <= 0) {
      return showToast(`Stok "${ref.nama}" di ${unitAsal} kosong (0)!`, 'error');
    }

    var idx = window.returCart.findIndex(x => x.id === ref.id);
    if (idx >= 0) {
      window.returCart[idx].qty = Math.min(Number(ref.qty), window.returCart[idx].qty + 1);
    } else {
      window.returCart.push({
        id: ref.id,
        barcode: ref.barcode || '',
        nama: ref.nama,
        kategori: ref.kategori || 'Lainnya',
        harga_beli: Number(ref.harga_beli) || 0,
        harga_jual: Number(ref.harga_jual) || 0,
        stok_asal: Number(ref.qty) || 0,
        qty: 1,
        alasan: 'Mendekati Expired'
      });
    }
    inp.value = '';
    renderCartRetur();
  } catch (err) {
    hideLoading();
    showToast('Error cari barang retur: ' + err.message, 'error');
  }
}

function updateItemRetur(idx, field, val) {
  var it = window.returCart[idx];
  if (!it) return;
  if (field === 'qty') {
    var n = parseInt(val, 10) || 0;
    if (n <= 0) window.returCart.splice(idx, 1);
    else it.qty = Math.min(it.stok_asal, n);
  } else if (field === 'alasan') {
    it.alasan = val;
  }
  renderCartRetur();
}

function renderCartRetur() {
  var tb = document.getElementById('returCartBody');
  if (!tb) return;
  if (window.returCart.length === 0) {
    tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Belum ada barang yang akan diretur ke DC.</td></tr>';
    return;
  }

  tb.innerHTML = window.returCart.map((it, idx) => `
    <tr>
      <td class="py-2 px-3">
        <div class="font-black text-slate-800">${it.nama}</div>
        <div class="text-[10px] font-mono text-slate-400">${it.barcode || '-'} • Stok Cabang: ${it.stok_asal}</div>
      </td>
      <td class="py-2 px-2 text-center">
        <input type="number" min="1" max="${it.stok_asal}" value="${it.qty}" onchange="updateItemRetur(${idx}, 'qty', this.value)"
          class="w-16 p-1.5 bg-rose-50 border border-rose-300 rounded-lg text-center font-black text-rose-900">
      </td>
      <td class="py-2 px-2">
        <select onchange="updateItemRetur(${idx}, 'alasan', this.value)" class="w-full p-1.5 bg-slate-50 border rounded-lg text-[11px] font-bold">
          <option value="Mendekati Expired" ${it.alasan === 'Mendekati Expired' ? 'selected' : ''}>Mendekati Expired</option>
          <option value="Rusak / Kemasan Penyok" ${it.alasan === 'Rusak / Kemasan Penyok' ? 'selected' : ''}>Rusak / Kemasan Penyok</option>
          <option value="Overstock / Kurang Laku" ${it.alasan === 'Overstock / Kurang Laku' ? 'selected' : ''}>Overstock / Kurang Laku</option>
          <option value="Salah Kirim DC" ${it.alasan === 'Salah Kirim DC' ? 'selected' : ''}>Salah Kirim DC</option>
        </select>
      </td>
      <td class="py-2 px-2 text-center">
        <button type="button" onclick="updateItemRetur(${idx}, 'qty', 0)" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash-can"></i></button>
      </td>
    </tr>
  `).join('');
}

async function kirimReturKeDC() {
  if (window.returCart.length === 0) return showToast('Daftar barang retur masih kosong!', 'error');
  var unitAsal = document.getElementById('returUnitAsal').value;
  var tanggal = document.getElementById('returTanggal').value;
  var catatan = document.getElementById('returCatatan').value.trim();
  var totalQty = window.returCart.reduce((s, x) => s + (Number(x.qty) || 0), 0);
  var noRetur = 'RTR-' + Date.now().toString().slice(-6);

  if (!confirm(`Kirim Retur ${noRetur} (${totalQty} Pcs) dari ${unitAsal} ke Gudang Pusat?\nStok ${unitAsal} akan langsung dikurangi.`)) return;

  showLoading('Memproses retur & memotong stok cabang...');
  try {
    for (var it of window.returCart) {
      var stokBaru = Math.max(0, (Number(it.stok_asal) || 0) - Number(it.qty));
      const { error: errUpd } = await supaClient.from('master_barang').update({ qty: stokBaru }).eq('id', it.id);
      if (errUpd) throw errUpd;

      if (typeof catatKartuStok === 'function') {
        await catatKartuStok({
          unit_toko: unitAsal,
          barcode: it.barcode,
          nama_barang: it.nama,
          jenis_mutasi: 'RETUR KELUAR',
          qty_perubahan: -Number(it.qty),
          stok_akhir: stokBaru,
          referensi: `${noRetur} → Gudang Pusat (${it.alasan})`
        });
      }
    }

    const { error: errIns } = await supaClient.from('retur_cabang_dc').insert([{
      no_retur: noRetur,
      tanggal: tanggal,
      unit_asal: unitAsal,
      unit_tujuan: 'Gudang Pusat',
      status: 'Menunggu Verifikasi DC',
      total_qty: totalQty,
      items: window.returCart,
      catatan: catatan,
      petugas_retur: currentUser ? currentUser.nama : unitAsal
    }]);
    if (errIns) throw errIns;

    hideLoading();
    window.returCart = [];
    document.getElementById('returCatatan').value = '';
    window.isMasterLoaded = false;
    renderCartRetur();
    loadDaftarRetur();
    showToast(`Retur ${noRetur} terkirim ke Gudang Pusat!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal mengirim retur: ' + err.message, 'error');
  }
}

async function loadDaftarRetur() {
  var tb = document.getElementById('returHistoryBody');
  if (!tb) return;

  tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Memuat riwayat retur...</td></tr>';
  try {
    const { data, error } = await supaClient
      .from('retur_cabang_dc')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40);
    if (error) throw error;

    window.cachedReturList = data || [];
    if (window.cachedReturList.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Belum ada data retur cabang.</td></tr>';
      return;
    }

    tb.innerHTML = window.cachedReturList.map(r => {
      var isPending = r.status === 'Menunggu Verifikasi DC';
      var rincian = (r.items || []).map(x => `${x.nama} (${x.qty} - ${x.alasan})`).join(', ');
      var badge = isPending
        ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">⏳ Menunggu DC</span>'
        : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">✔ ${r.status}</span>`;

      var aksi = isPending
        ? `<div class="flex items-center justify-center gap-1 flex-wrap">
             <button type="button" onclick="verifikasiReturDC('${r.id}', true)" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black" title="Barang layak jual, masukkan kembali ke stok DC">Terima Layak (+Stok DC)</button>
             <button type="button" onclick="verifikasiReturDC('${r.id}', false)" class="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-black" title="Barang rusak/expired, jangan masuk stok jual">Terima Afkir (Rusak)</button>
           </div>`
        : `<span class="text-[10px] text-slate-400 font-bold">${r.petugas_dc || '-'}</span>`;

      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-mono font-black text-rose-700">${r.no_retur}<div class="text-[10px] text-slate-400 font-sans">${r.tanggal}</div></td>
          <td class="py-2.5 px-3 font-bold text-slate-800">${r.unit_asal}</td>
          <td class="py-2.5 px-3 text-[11px] text-slate-600">${rincian}</td>
          <td class="py-2.5 px-3 text-center">${badge}</td>
          <td class="py-2.5 px-3 text-center">${aksi}</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="5" class="py-5 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

async function verifikasiReturDC(returId, masukStokDC) {
  var r = window.cachedReturList.find(x => x.id === returId);
  if (!r) return;

  var label = masukStokDC ? 'TERIMA LAYAK (Menambah Stok Gudang Pusat)' : 'TERIMA AFKIR / RUSAK (Tidak Masuk Stok Jual)';
  if (!confirm(`Verifikasi Retur ${r.no_retur} dari ${r.unit_asal} sebagai:\n${label}?`)) return;

  showLoading('Memverifikasi retur di Gudang Pusat...');
  try {
    if (masukStokDC) {
      for (var it of (r.items || [])) {
        let findQ = supaClient.from('master_barang').select('*').eq('im', 'Gudang Pusat');
        if (it.barcode) findQ = findQ.eq('barcode', it.barcode);
        else findQ = findQ.eq('nama', it.nama);

        const { data: dcList } = await findQ.limit(1);
        var stokAkhir = Number(it.qty) || 0;
        if (dcList && dcList.length > 0) {
          stokAkhir = (Number(dcList[0].qty) || 0) + Number(it.qty);
          await supaClient.from('master_barang').update({ qty: stokAkhir }).eq('id', dcList[0].id);
        } else {
          await supaClient.from('master_barang').insert([{
            barcode: it.barcode || '',
            nama: it.nama,
            kategori: it.kategori || 'Lainnya',
            im: 'Gudang Pusat',
            qty: stokAkhir,
            harga_beli: Number(it.harga_beli) || 0,
            harga_jual: Number(it.harga_jual) || 0
          }]);
        }

        if (typeof catatKartuStok === 'function') {
          await catatKartuStok({
            unit_toko: 'Gudang Pusat',
            barcode: it.barcode,
            nama_barang: it.nama,
            jenis_mutasi: 'RETUR MASUK',
            qty_perubahan: Number(it.qty),
            stok_akhir: stokAkhir,
            referensi: `${r.no_retur} ← ${r.unit_asal}`
          });
        }
      }
    }

    const { error } = await supaClient.from('retur_cabang_dc').update({
      status: masukStokDC ? 'Diterima DC (Layak)' : 'Diterima DC (Afkir/Rusak)',
      petugas_dc: currentUser ? currentUser.nama : 'Admin DC'
    }).eq('id', r.id);
    if (error) throw error;

    hideLoading();
    window.isMasterLoaded = false;
    loadDaftarRetur();
    showToast('Retur berhasil diverifikasi!', 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal verifikasi retur: ' + err.message, 'error');
  }
}

// =========================================================================
// 4. MODUL PURCHASE ORDER (PO) SUPPLIER + TARIK PO 1-KLIK DI PEMBELIAN
// =========================================================================
function initTabOrderPO() {
  var tgl = document.getElementById('poTanggal');
  if (tgl && !tgl.value) tgl.value = new Date().toISOString().split('T')[0];

  var supInp = document.getElementById('poSupplier');
  if (supInp && !supInp.getAttribute('list')) {
    supInp.setAttribute('list', 'supplierMasterDatalist');
  }

  pasangLiveDropdownPO();
  renderCartPO();
  loadDaftarPO();
}

async function tarikStokMenipisKePO() {
  var unit = document.getElementById('poUnitToko')?.value || 'Gudang Pusat';
  showLoading('Mengambil daftar stok menipis di ' + unit + '...');
  try {
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', unit)
      .lte('qty', 10)
      .order('qty', { ascending: true })
      .limit(40);

    hideLoading();
    if (error) throw error;
    if (!data || data.length === 0) {
      return showToast(`Tidak ada barang dengan stok ≤ 10 Pcs di ${unit}.`, 'info');
    }

    var tambahan = 0;
    data.forEach(b => {
      var bc = String(b.barcode || b.nama);
      if (!window.poCart.some(x => x.barcode === bc)) {
        var isiDus = Math.max(1, Number(b.isi_per_dus) || 1);
        var qtySaran = isiDus > 1 ? isiDus : 20;
        window.poCart.push({
          barcode: bc,
          nama: b.nama,
          qty: qtySaran,
          harga_beli: Number(b.harga_beli) || 0,
          isi_per_dus: isiDus,
          stok_saat_ini: Number(b.qty) || 0
        });
        tambahan++;
      }
    });

    renderCartPO();
    showToast(`${tambahan} barang stok menipis ditambahkan ke keranjang PO!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal menarik stok menipis: ' + err.message, 'error');
  }
}

function pasangLiveDropdownPO() {
  var inp = document.getElementById('poScanInput');
  if (!inp || inp.dataset.liveSearchReady) return;
  inp.dataset.liveSearchReady = '1';

  var wrapper = document.createElement('div');
  wrapper.className = 'relative w-full';
  inp.parentNode.insertBefore(wrapper, inp);
  wrapper.appendChild(inp);

  var dropdown = document.createElement('div');
  dropdown.id = 'poLiveSearchDropdown';
  dropdown.style.display = 'none';
  dropdown.className = 'absolute left-0 right-0 top-full mt-1 bg-white border-2 border-blue-300 rounded-2xl shadow-xl z-50 max-h-64 overflow-y-auto divide-y divide-slate-100';
  wrapper.appendChild(dropdown);

  var timer = null;
  inp.addEventListener('input', function () {
    clearTimeout(timer);
    var q = inp.value.trim();
    if (q.length < 2) {
      dropdown.style.display = 'none';
      return;
    }
    timer = setTimeout(() => jalankanPencarianKatalogPO(q, false), 250);
  });

  document.addEventListener('click', function (ev) {
    if (!wrapper.contains(ev.target)) {
      dropdown.style.display = 'none';
    }
  });
}

function tambahItemMasterKeCartPO(b) {
  var bc = String(b.barcode || b.nama);
  var existing = window.poCart.find(x => x.barcode === bc);
  if (existing) {
    existing.qty += 1;
  } else {
    window.poCart.push({
      barcode: bc,
      nama: b.nama,
      qty: 1,
      harga_beli: Number(b.harga_beli) || 0,
      isi_per_dus: Math.max(1, Number(b.isi_per_dus) || 1),
      stok_saat_ini: Number(b.stok_unit) || 0
    });
  }
  var inp = document.getElementById('poScanInput');
  var dropdown = document.getElementById('poLiveSearchDropdown');
  if (inp) inp.value = '';
  if (dropdown) dropdown.style.display = 'none';
  renderCartPO();
}

async function jalankanPencarianKatalogPO(q, isEnterKey) {
  var unit = document.getElementById('poUnitToko')?.value || 'Gudang Pusat';
  var dropdown = document.getElementById('poLiveSearchDropdown');
  var cleanQ = q.replace(/,/g, ' ');

  if (isEnterKey) showLoading('Mencari barang di katalog...');
  try {
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .or(`barcode.eq.${cleanQ},nama.ilike.%${cleanQ}%`)
      .limit(60);

    if (isEnterKey) hideLoading();
    if (error) throw error;

    if (!data || data.length === 0) {
      if (dropdown) {
        dropdown.innerHTML = '<div class="p-3 text-center text-xs text-slate-400">Barang tidak ditemukan di Master Barang.</div>';
        dropdown.style.display = 'block';
      }
      if (isEnterKey) showToast('Barang tidak ditemukan di Master Barang!', 'error');
      return;
    }

    var mapBarang = {};
    data.forEach(item => {
      var key = String(item.barcode || item.nama).trim().toLowerCase();
      var isUnitTarget = String(item.im || '').toLowerCase() === unit.toLowerCase();
      if (!mapBarang[key]) {
        mapBarang[key] = {
          ...item,
          stok_unit: isUnitTarget ? (Number(item.qty) || 0) : 0,
          unit_sumber: item.im || '-'
        };
      } else if (isUnitTarget) {
        mapBarang[key].stok_unit = Number(item.qty) || 0;
        mapBarang[key].harga_beli = Number(item.harga_beli) || mapBarang[key].harga_beli;
        mapBarang[key].isi_per_dus = Number(item.isi_per_dus) || mapBarang[key].isi_per_dus;
        mapBarang[key].unit_sumber = unit;
      }
    });

    var list = Object.values(mapBarang);

    var exactBarcode = list.find(x => String(x.barcode).trim() === q);
    if (isEnterKey && (exactBarcode || list.length === 1)) {
      tambahItemMasterKeCartPO(exactBarcode || list[0]);
      return;
    }

    if (dropdown) {
      dropdown.innerHTML = '';
      list.slice(0, 25).forEach(b => {
        var row = document.createElement('div');
        row.className = 'p-2.5 hover:bg-blue-50 cursor-pointer flex items-center justify-between gap-2 transition';
        row.onclick = () => tambahItemMasterKeCartPO(b);
        row.innerHTML = `
          <div class="min-w-0">
            <div class="font-black text-xs text-slate-800 truncate">${b.nama}</div>
            <div class="text-[10px] font-mono text-slate-500">
              ${b.barcode || '-'} • Stok ${unit}: <b class="${b.stok_unit > 0 ? 'text-emerald-700' : 'text-rose-600'}">${b.stok_unit}</b> • Est. HPP: <b>Rp ${(Number(b.harga_beli) || 0).toLocaleString('id-ID')}</b>
            </div>
          </div>
          <span class="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-[10px] font-black shrink-0">+ Pilih</span>
        `;
        dropdown.appendChild(row);
      });
      dropdown.style.display = 'block';
    }
  } catch (err) {
    if (isEnterKey) hideLoading();
    showToast('Gagal mencari barang: ' + err.message, 'error');
  }
}

async function cariBarangPO(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  pasangLiveDropdownPO();
  var q = (document.getElementById('poScanInput')?.value || '').trim();
  if (!q) return;
  await jalankanPencarianKatalogPO(q, true);
}

function updateItemPO(idx, field, val) {
  var it = window.poCart[idx];
  if (!it) return;
  if (field === 'qty') {
    var n = parseInt(val, 10) || 0;
    if (n <= 0) window.poCart.splice(idx, 1);
    else it.qty = n;
  } else if (field === 'harga_beli') {
    it.harga_beli = Math.max(0, Number(val) || 0);
  }
  renderCartPO();
}

function inputDusPO(idx) {
  var it = window.poCart[idx];
  if (!it) return;
  var jmlDus = prompt(`Order "${it.nama}" berapa Dus/Karton?`, '1');
  if (!jmlDus) return;
  var isiDus = prompt(`1 Dus isi berapa Pcs?`, String(it.isi_per_dus || 24));
  if (!isiDus) return;
  var total = (parseInt(jmlDus, 10) || 0) * (parseInt(isiDus, 10) || 1);
  if (total > 0) updateItemPO(idx, 'qty', total);
}

function renderCartPO() {
  var tb = document.getElementById('poCartBody');
  var elTotal = document.getElementById('poTotalEstimasiDisplay');
  if (!tb) return;

  var total = window.poCart.reduce((s, x) => s + ((Number(x.qty) || 0) * (Number(x.harga_beli) || 0)), 0);
  if (elTotal) elTotal.innerText = 'Rp ' + total.toLocaleString('id-ID');

  if (window.poCart.length === 0) {
    tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Keranjang PO kosong. Scan barang atau klik "Tarik Stok Menipis".</td></tr>';
    return;
  }

  tb.innerHTML = window.poCart.map((it, idx) => {
    var sub = (Number(it.qty) || 0) * (Number(it.harga_beli) || 0);
    return `
      <tr>
        <td class="py-2 px-3">
          <div class="font-black text-slate-800">${it.nama}</div>
          <div class="text-[10px] font-mono text-slate-400">${it.barcode} • Sisa Stok: ${it.stok_saat_ini ?? '-'}</div>
        </td>
        <td class="py-2 px-2 text-center">
          <div class="flex items-center justify-center gap-1">
            <input type="number" min="1" value="${it.qty}" onchange="updateItemPO(${idx}, 'qty', this.value)"
              class="w-16 p-1.5 bg-blue-50 border border-blue-200 rounded-lg text-center font-black">
            <button type="button" onclick="inputDusPO(${idx})" class="px-1.5 py-1.5 bg-amber-100 text-amber-800 rounded-lg text-[10px] font-black">Dus</button>
          </div>
        </td>
        <td class="py-2 px-2 text-right">
          <input type="number" min="0" value="${it.harga_beli}" onchange="updateItemPO(${idx}, 'harga_beli', this.value)"
            class="w-24 p-1.5 bg-slate-50 border rounded-lg text-right font-mono font-bold">
        </td>
        <td class="py-2 px-3 text-right font-mono font-black text-blue-700">Rp ${sub.toLocaleString('id-ID')}</td>
        <td class="py-2 px-2 text-center">
          <button type="button" onclick="updateItemPO(${idx}, 'qty', 0)" class="text-rose-500"><i class="fa-solid fa-trash-can"></i></button>
        </td>
      </tr>
    `;
  }).join('');
}

async function simpanOrderPO() {
  if (window.poCart.length === 0) return showToast('Daftar barang PO masih kosong!', 'error');
  var unitToko = document.getElementById('poUnitToko').value;
  var supplier = document.getElementById('poSupplier').value.trim();
  var tanggal = document.getElementById('poTanggal').value;
  var catatan = document.getElementById('poCatatan').value.trim();

  if (!supplier) return showToast('Nama Supplier wajib diisi!', 'error');

  var totalEstimasi = window.poCart.reduce((s, x) => s + ((Number(x.qty) || 0) * (Number(x.harga_beli) || 0)), 0);
  var noPO = 'PO-' + Date.now().toString().slice(-6);

  if (!confirm(`Simpan Purchase Order ${noPO} ke ${supplier} senilai estimasi Rp ${totalEstimasi.toLocaleString('id-ID')}?`)) return;

  showLoading('Menyimpan dokumen PO...');
  try {
    const { error } = await supaClient.from('purchase_order_dc').insert([{
      no_po: noPO,
      tanggal: tanggal,
      unit_toko: unitToko,
      supplier: supplier,
      status: 'Menunggu Barang',
      total_estimasi: totalEstimasi,
      items: window.poCart,
      catatan: catatan,
      petugas: currentUser ? currentUser.nama : 'Purchasing'
    }]);
    hideLoading();
    if (error) throw error;

    window.poCart = [];
    document.getElementById('poSupplier').value = '';
    document.getElementById('poCatatan').value = '';
    renderCartPO();
    loadDaftarPO();
    showToast(`Purchase Order ${noPO} berhasil disimpan!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal menyimpan PO: ' + err.message, 'error');
  }
}

async function loadDaftarPO() {
  var tb = document.getElementById('poHistoryBody');
  if (!tb) return;

  tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Memuat daftar PO...</td></tr>';
  try {
    const { data, error } = await supaClient
      .from('purchase_order_dc')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;

    window.cachedPOList = data || [];
    if (window.cachedPOList.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Belum ada Purchase Order.</td></tr>';
      return;
    }

    tb.innerHTML = window.cachedPOList.map(po => {
      var isPending = po.status === 'Menunggu Barang';
      var badge = isPending
        ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">⏳ Menunggu Barang</span>'
        : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">✔ Selesai (${po.no_faktur_ref || '-'})</span>`;

      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-mono font-black text-blue-700">${po.no_po}<div class="text-[10px] text-slate-400 font-sans">${po.tanggal} • ${po.unit_toko}</div></td>
          <td class="py-2.5 px-3 font-bold text-slate-800">${po.supplier}<div class="text-[10px] text-slate-500">${(po.items || []).length} item</div></td>
          <td class="py-2.5 px-3 text-right font-mono font-bold">Rp ${Number(po.total_estimasi).toLocaleString('id-ID')}</td>
          <td class="py-2.5 px-3 text-center">${badge}</td>
          <td class="py-2.5 px-3 text-center">
            <div class="flex items-center justify-center gap-1">
              <button type="button" onclick="cetakDokumenPO('${po.id}')" class="px-2 py-1 bg-slate-800 text-white rounded-lg text-[10px] font-bold"><i class="fa-solid fa-print"></i> PO</button>
              ${isPending ? `<button type="button" onclick="tarikPOKePembelian('${po.id}')" class="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-black">Terima Barang</button>` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="5" class="py-5 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
  }
}

function cetakDokumenPO(poId) {
  var po = window.cachedPOList.find(x => x.id === poId);
  if (!po) return;
  var rows = (po.items || []).map((it, i) => {
    var sub = (Number(it.qty) || 0) * (Number(it.harga_beli) || 0);
    return `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="font-family:monospace;">${it.barcode || '-'}</td>
        <td><b>${it.nama}</b></td>
        <td style="text-align:center;font-weight:900;">${it.qty} Pcs</td>
        <td style="text-align:right;font-family:monospace;">Rp ${Number(it.harga_beli).toLocaleString('id-ID')}</td>
        <td style="text-align:right;font-family:monospace;font-weight:700;">Rp ${sub.toLocaleString('id-ID')}</td>
      </tr>
    `;
  }).join('');

  var win = window.open('', '_blank', 'width=900,height=700');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Purchase Order - ${po.no_po}</title>
      <style>
        @page { size: A4 portrait; margin: 14mm; }
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11.5px; color: #0f172a; }
        .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border: 1px solid #334155; padding: 6px 8px; }
        th { background: #e2e8f0; text-transform: uppercase; font-size: 10px; }
      </style>
    </head>
    <body>
      <div class="head">
        <div>
          <div style="font-size:18px;font-weight:900;">PURCHASE ORDER (PO)</div>
          <div>ISLAM MART • Bagian Purchasing & Gudang Pusat (DC)</div>
        </div>
        <div style="text-align:right;font-family:monospace;">
          <b>No. PO: ${po.no_po}</b><br>Tanggal: ${po.tanggal}
        </div>
      </div>
      <div>
        <b>Kepada Yth. Supplier:</b> ${po.supplier}<br>
        <b>Alamat Pengiriman:</b> ${po.unit_toko} Islam Mart<br>
        <b>Catatan:</b> ${po.catatan || '-'}
      </div>
      <table>
        <thead>
          <tr><th>No</th><th>Barcode</th><th>Nama Barang</th><th>Qty Order</th><th>Est. Harga</th><th>Est. Subtotal</th></tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr style="background:#f1f5f9;font-weight:900;">
            <td colspan="5" style="text-align:right;">TOTAL ESTIMASI ORDER:</td>
            <td style="text-align:right;font-family:monospace;">Rp ${Number(po.total_estimasi).toLocaleString('id-ID')}</td>
          </tr>
        </tfoot>
      </table>
      <div style="display:grid;grid-template-columns:1fr 1fr;text-align:center;margin-top:36px;">
        <div>Hormat Kami (Purchasing),<div style="height:55px;"></div><b>${po.petugas || '( ....................... )'}</b></div>
        <div>Disetujui Oleh (Manajemen),<div style="height:55px;"></div><b>( ....................... )</b></div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}

// =========================================================================
// 5. TARIK PO 1-KLIK LANGSUNG KE HALAMAN PEMBELIAN
// =========================================================================
async function bukaModalTarikPOBeli() {
  showLoading('Memuat daftar PO aktif...');
  try {
    const { data, error } = await supaClient
      .from('purchase_order_dc')
      .select('*')
      .eq('status', 'Menunggu Barang')
      .order('created_at', { ascending: false })
      .limit(30);

    hideLoading();
    if (error) throw error;
    window.cachedPOList = data || [];

    if (window.cachedPOList.length === 0) {
      return showToast('Tidak ada Purchase Order (PO) yang menunggu pengiriman.', 'info');
    }

    var wrap = document.getElementById('beliTarikPOList');
    wrap.innerHTML = window.cachedPOList.map(po => `
      <div onclick="tarikPOKePembelian('${po.id}')" class="p-3 bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded-xl cursor-pointer flex items-center justify-between gap-2 transition">
        <div>
          <div class="font-mono font-black text-xs text-blue-700">${po.no_po} • ${po.supplier}</div>
          <div class="text-[10px] text-slate-500">${po.tanggal} • ${(po.items || []).length} item • Unit: ${po.unit_toko}</div>
        </div>
        <span class="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-[10px] font-black shrink-0">Tarik PO</span>
      </div>
    `).join('');

    document.getElementById('beliTarikPOModal').style.display = 'flex';
  } catch (err) {
    hideLoading();
    showToast('Gagal memuat PO: ' + err.message, 'error');
  }
}

function tarikPOKePembelian(poId) {
  var po = window.cachedPOList.find(x => x.id === poId);
  if (!po) return;

  tutupPusatKontrolDC();
  if (document.getElementById('beliTarikPOModal')) {
    document.getElementById('beliTarikPOModal').style.display = 'none';
  }

  // Pindah ke halaman Pembelian jika fungsi navigasi tersedia
  if (typeof switchBeliSubTab === 'function') switchBeliSubTab('input');

  window.activePOBeingProcessed = po;
  if (document.getElementById('beliUnitToko')) document.getElementById('beliUnitToko').value = po.unit_toko || 'Gudang Pusat';
  if (document.getElementById('beliSupplier')) document.getElementById('beliSupplier').value = po.supplier || '';
  if (document.getElementById('beliCatatan')) document.getElementById('beliCatatan').value = `Ref ${po.no_po}${po.catatan ? ' - ' + po.catatan : ''}`;

  window.beliCart = (po.items || []).map(it => {
    var q = Math.max(1, Number(it.qty) || 1);
    var hb = Math.max(0, Number(it.harga_beli) || 0);
    return {
      barcode: it.barcode || '',
      nama: it.nama || '',
      qty_bayar: q,
      qty_bonus: 0,
      qty: q,
      harga_beli_satuan: hb,
      harga_beli: hb,
      expired_date: '',
      subtotal: q * hb,
      harga_beli_lama: hb,
      harga_jual: 0,
      isi_per_dus: Number(it.isi_per_dus) || 1
    };
  });

  if (typeof renderDaftarBeli === 'function') renderDaftarBeli();
  showToast(`PO ${po.no_po} (${po.supplier}) ditarik ke Pembelian! Silakan cek fisik, isi No. Faktur & Expired Date.`, 'success');
}

// =========================================================================
// AUTO-INJECT TOMBOL "PUSAT KONTROL DC" (KHUSUS ADMIN & GUDANG PUSAT DC)
// =========================================================================
function cekBolehAksesDC() {
  if (typeof bolehAksesPusatDC === 'function') return bolehAksesPusatDC();
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  if (!u) return false;
  var roleLow = String(u.role || '').toLowerCase();
  var imLow = String(u.im || '').toLowerCase();
  var isAdmin = ['admin', 'administrator', 'kepala islam mart', 'kepala administrasi', 'kepala toko'].some(r => roleLow.includes(r));
  var isDC = roleLow.includes('gudang pusat') || (roleLow.includes('gudang') && imLow === 'gudang pusat');
  return isAdmin || isDC;
}

(function hookPersediaanMenuDC() {
  function pasangHook() {
    var origOpenGrouped = window.openGroupedMenu;
    if (typeof origOpenGrouped === 'function' && !origOpenGrouped._dcHooked) {
      window.openGroupedMenu = function (group) {
        origOpenGrouped.apply(this, arguments);
        if (group === 'persediaan') {
          var grid = document.getElementById('mobileMoreMenuGrid');
          var existingBtn = document.getElementById('btnMenuPusatKontrolDC');
          if (!cekBolehAksesDC()) {
            if (existingBtn) existingBtn.remove();
            return;
          }
          if (grid && !existingBtn) {
            var btn = document.createElement('button');
            btn.id = 'btnMenuPusatKontrolDC';
            btn.type = 'button';
            btn.className = 'p-4 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 flex flex-col items-center justify-center gap-2 text-center transition active:scale-95';
            btn.innerHTML = '<i class="fa-solid fa-gauge-high text-xl text-indigo-700"></i><span class="text-xs font-black text-indigo-900 leading-tight">Pusat Kontrol DC</span>';
            btn.onclick = function () {
              if (typeof closeModal === 'function') closeModal('mobileMoreMenuModal');
              bukaPusatKontrolDC('dashboard');
            };
            grid.appendChild(btn);
          }
        }
      };
      window.openGroupedMenu._dcHooked = true;
    }
  }
  pasangHook();
  window.addEventListener('DOMContentLoaded', pasangHook);
})();

// =========================================================================
// 6. EKSTENSI MUTASI DC UNTUK CABANG: (4) RETUR KE DC & (5) RADAR EXPIRED
// =========================================================================
window.cabangReturCart = [];
window.cachedCabangExpiredRows = [];

function getCabangUserContext() {
  var u = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
  var roleLow = String(u?.role || '').toLowerCase();
  var imLow = String(u?.im || '').toLowerCase();

  var isAdminOrDC = cekBolehAksesDC();
  var branchUnit = '';
  if (roleLow.includes('banin') || imLow === 'banin') branchUnit = 'Banin';
  else if (roleLow.includes('banat') || imLow === 'banat') branchUnit = 'Banat';
  else if (roleLow.includes('daycare') || imLow.includes('daycare')) branchUnit = 'Kantin Daycare';

  return { user: u, isAdminOrDC, branchUnit };
}

function syncVisibilitasSubTabMutasi() {
  var ctx = getCabangUserContext();
  var isDCOrAdmin = ctx.isAdminOrDC;

  var btnRetur = document.getElementById('btnMutasiSubRetur');
  var btnExp = document.getElementById('btnMutasiSubExpired');
  var navBar = document.getElementById('btnMutasiSubRO')?.parentElement;

  // Bersihkan tombol duplikat "Pusat Kontrol DC & PO" di sisi kiri atas jika ada
  document.querySelectorAll('#mutasiSubTabKirim button').forEach(b => {
    if (b.id !== 'btnMutasiPusatKontrolDC' && b.textContent.includes('Pusat Kontrol DC')) {
      b.remove();
    }
  });

  if (isDCOrAdmin) {
    // Sembunyikan sub-tab 4 & 5 untuk Admin dan Gudang Pusat (DC)
    if (btnRetur) btnRetur.style.display = 'none';
    if (btnExp) btnExp.style.display = 'none';
    var pRetur = document.getElementById('mutasiSubTabRetur');
    var pExp = document.getElementById('mutasiSubTabExpired');
    if (pRetur) pRetur.style.display = 'none';
    if (pExp) pExp.style.display = 'none';
    if (navBar) {
      navBar.className = 'max-w-2xl mx-auto grid grid-cols-3 gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-sm';
    }
  } else {
    // Tampilkan sub-tab 4 & 5 khusus untuk staf cabang
    if (btnRetur) btnRetur.style.display = 'flex';
    if (btnExp) btnExp.style.display = 'flex';
    if (navBar) {
      navBar.className = 'max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-sm';
    }
  }
}

function initMutasiCabangExtensions() {
  var section = document.getElementById('tab-mutasi-stok');
  if (!section) return;
  if (document.getElementById('btnMutasiSubRetur')) {
    syncVisibilitasSubTabMutasi();
    return;
  }

  // 1. Tambahkan tombol sub-tab 4 & 5 ke bar navigasi Mutasi DC
  var btnRO = document.getElementById('btnMutasiSubRO');
  if (btnRO && btnRO.parentElement) {
    var navBar = btnRO.parentElement;

    var btnRetur = document.createElement('button');
    btnRetur.type = 'button';
    btnRetur.id = 'btnMutasiSubRetur';
    btnRetur.style.display = 'none';
    btnRetur.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
    btnRetur.innerHTML = '<i class="fa-solid fa-rotate-left text-rose-500"></i> <span>4. Retur ke DC</span>';
    btnRetur.onclick = function () { switchMutasiSubTab('retur'); };
    navBar.appendChild(btnRetur);

    var btnExp = document.createElement('button');
    btnExp.type = 'button';
    btnExp.id = 'btnMutasiSubExpired';
    btnExp.style.display = 'none';
    btnExp.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
    btnExp.innerHTML = '<i class="fa-solid fa-hourglass-half text-amber-500"></i> <span>5. Radar Expired</span>';
    btnExp.onclick = function () { switchMutasiSubTab('expired'); };
    navBar.appendChild(btnExp);
  }

  // 2. Tambahkan Kontainer Pane 4: Retur Cabang ke DC
  var paneRetur = document.createElement('div');
  paneRetur.id = 'mutasiSubTabRetur';
  paneRetur.style.display = 'none';
  paneRetur.className = 'space-y-4';
  paneRetur.innerHTML = `
    <div class="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div>
          <h2 class="text-sm sm:text-base font-black text-slate-800 flex items-center gap-2">
            <i class="fa-solid fa-rotate-left text-rose-600"></i> Pengajuan Retur Barang Cabang ke Gudang Pusat (DC)
          </h2>
          <p class="text-[11px] text-slate-500">Gunakan untuk mengembalikan barang mendekati expired, overstock, atau salah kirim ke DC.</p>
        </div>
        <span class="px-2.5 py-1 bg-rose-100 text-rose-800 rounded-full text-[10px] font-black">Tujuan: Gudang Pusat (DC)</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Unit Asal (Cabang)</label>
          <select id="cabangReturUnitAsal" onchange="resetCartCabangRetur()" class="w-full p-2.5 bg-slate-50 border rounded-xl font-black text-slate-800">
            <option value="Banin">Banin</option>
            <option value="Banat">Banat</option>
            <option value="Kantin Daycare">Kantin Daycare</option>
          </select>
        </div>
        <div>
          <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Tanggal Retur</label>
          <input type="date" id="cabangReturTanggal" class="w-full p-2.5 bg-slate-50 border rounded-xl font-bold">
        </div>
        <div>
          <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Catatan Retur (Opsional)</label>
          <input type="text" id="cabangReturCatatan" placeholder="Contoh: Titip driver pagi ke DC..." class="w-full p-2.5 bg-slate-50 border rounded-xl font-semibold">
        </div>
      </div>

      <div class="relative">
        <label class="block font-bold text-slate-600 uppercase text-[10px] mb-1">Scan Barcode / Ketik Nama Barang Cabang</label>
        <input type="text" id="cabangReturScanInput" onkeydown="cariBarangCabangReturEnter(event)"
          placeholder="Ketik minimal 2 huruf nama barang atau scan barcode..."
          class="w-full p-3 bg-rose-50/40 border-2 border-rose-300 rounded-2xl text-xs font-bold outline-none focus:bg-white focus:border-rose-500">
        <div id="cabangReturLiveDropdown" style="display:none;"
          class="absolute left-0 right-0 top-full mt-1 bg-white border-2 border-rose-300 rounded-2xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-slate-100"></div>
      </div>

      <div class="overflow-x-auto border rounded-2xl">
        <table class="w-full text-left text-xs min-w-[540px]">
          <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
            <tr>
              <th class="py-2.5 px-3">Barang</th>
              <th class="py-2.5 px-2 text-center w-24">Qty Retur</th>
              <th class="py-2.5 px-2 w-48">Alasan Retur</th>
              <th class="py-2.5 px-2 text-center w-14">Hapus</th>
            </tr>
          </thead>
          <tbody id="cabangReturCartBody" class="divide-y">
            <tr><td colspan="4" class="py-5 text-center text-slate-400">Belum ada barang yang akan diretur ke DC.</td></tr>
          </tbody>
        </table>
      </div>

      <div class="flex justify-end pt-1">
        <button type="button" onclick="kirimCabangReturKeDC()" class="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black shadow-xs flex items-center gap-2">
          <i class="fa-solid fa-paper-plane"></i> Kirim Pengajuan Retur ke DC
        </button>
      </div>
    </div>

    <div class="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="font-black text-sm text-slate-800">Riwayat & Status Retur Cabang</h3>
          <p class="text-[11px] text-slate-500">Pantau apakah barang retur sudah diterima & diverifikasi oleh Gudang Pusat (DC).</p>
        </div>
        <button type="button" onclick="loadRiwayatCabangRetur()" class="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold">
          <i class="fa-solid fa-rotate"></i>
        </button>
      </div>
      <div class="overflow-x-auto border rounded-2xl">
        <table class="w-full text-left text-xs min-w-[620px]">
          <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
            <tr>
              <th class="py-2.5 px-3">No. Retur</th>
              <th class="py-2.5 px-3">Cabang</th>
              <th class="py-2.5 px-3">Rincian Barang</th>
              <th class="py-2.5 px-3 text-center">Status</th>
              <th class="py-2.5 px-3 text-center">Keterangan / Verifikasi</th>
            </tr>
          </thead>
          <tbody id="cabangReturHistoryBody" class="divide-y"></tbody>
        </table>
      </div>
    </div>
  `;
  section.appendChild(paneRetur);

  // 3. Tambahkan Kontainer Pane 5: Radar Expired (FEFO) Cabang
  var paneExp = document.createElement('div');
  paneExp.id = 'mutasiSubTabExpired';
  paneExp.style.display = 'none';
  paneExp.className = 'bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4';
  paneExp.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
      <div>
        <h2 class="text-sm sm:text-base font-black text-slate-800 flex items-center gap-2">
          <i class="fa-solid fa-hourglass-half text-amber-500"></i> Radar Expired Date (FEFO) Unit Cabang
        </h2>
        <p class="text-[11px] text-slate-500">Pantau batch barang mendekati kadaluarsa. Klik <b>Retur ED</b> untuk mengembalikan ke DC sebelum kadaluarsa.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <select id="cabangExpFilterUnit" onchange="loadRadarExpiredCabang()" class="p-2 bg-slate-50 border rounded-xl font-bold">
          <option value="ALL">Semua Unit</option>
          <option value="Banin">Banin</option>
          <option value="Banat">Banat</option>
          <option value="Kantin Daycare">Kantin Daycare</option>
          <option value="Gudang Pusat">Gudang Pusat</option>
        </select>
        <select id="cabangExpFilterStatus" onchange="renderRadarExpiredCabang()" class="p-2 bg-slate-50 border rounded-xl font-bold">
          <option value="ALL">Semua Status</option>
          <option value="KRITIS">Expired & Kritis (≤ 30 Hr)</option>
          <option value="WASPADA">Waspada (≤ 60 Hr)</option>
        </select>
        <input type="text" id="cabangExpSearch" oninput="renderRadarExpiredCabang()" placeholder="Cari barang..."
          class="p-2 bg-slate-50 border rounded-xl font-semibold w-40 outline-none focus:border-amber-500">
        <button type="button" onclick="loadRadarExpiredCabang()" class="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold">
          <i class="fa-solid fa-rotate"></i>
        </button>
      </div>
    </div>

    <div class="overflow-x-auto border rounded-2xl">
      <table class="w-full text-left text-xs min-w-[680px]">
        <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
          <tr>
            <th class="py-2.5 px-3">Barang</th>
            <th class="py-2.5 px-3">Unit</th>
            <th class="py-2.5 px-3 text-center">Tgl Expired</th>
            <th class="py-2.5 px-3 text-center">Status FEFO</th>
            <th class="py-2.5 px-3 text-center">Stok Rak Saat Ini</th>
            <th class="py-2.5 px-3 text-center">Tindakan</th>
          </tr>
        </thead>
        <tbody id="cabangRadarExpiredBody" class="divide-y"></tbody>
      </table>
    </div>
  `;
  section.appendChild(paneExp);

  // Pasang live search pada input retur cabang
  pasangLiveSearchCabangRetur();

  // Sambungkan switchMutasiSubTab agar mengenali tab 'retur' dan 'expired'
  var origSwitchMutasi = window.switchMutasiSubTab;
  if (typeof origSwitchMutasi === 'function' && !origSwitchMutasi._cabangExtended) {
   window.switchMutasiSubTab = function (sub) {
      syncVisibilitasSubTabMutasi();
      if (getCabangUserContext().isAdminOrDC && (sub === 'retur' || sub === 'expired')) {
        sub = 'kirim';
      }
      var pRetur = document.getElementById('mutasiSubTabRetur');
      var pExp = document.getElementById('mutasiSubTabExpired');
      var bRetur = document.getElementById('btnMutasiSubRetur');
      var bExp = document.getElementById('btnMutasiSubExpired');

      var inactiveCls = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-50';
      if (pRetur) pRetur.style.display = 'none';
      if (pExp) pExp.style.display = 'none';
      if (bRetur) bRetur.className = inactiveCls;
      if (bExp) bExp.className = inactiveCls;

      if (sub === 'kirim' || sub === 'riwayat' || sub === 'ro') {
        origSwitchMutasi.apply(this, arguments);
        return;
      }

      // Sembunyikan 3 pane bawaan saat membuka tab 4 atau 5
      ['mutasiSubTabKirim', 'mutasiSubTabRiwayat', 'mutasiSubTabRO'].forEach(id => {
        var el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      ['btnMutasiSubKirim', 'btnMutasiSubRiwayat', 'btnMutasiSubRO'].forEach(id => {
        var btn = document.getElementById(id);
        if (btn) btn.className = inactiveCls;
      });

      if (sub === 'retur') {
        if (pRetur) pRetur.style.display = 'block';
        if (bRetur) bRetur.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 bg-rose-600 text-white shadow-sm';
        initTabCabangRetur();
      } else if (sub === 'expired') {
        if (pExp) pExp.style.display = 'block';
        if (bExp) bExp.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-black transition flex items-center justify-center gap-1.5 bg-amber-600 text-white shadow-sm';
        initTabCabangExpired();
      }
    };
    window.switchMutasiSubTab._cabangExtended = true;
  }
}

// --- LOGIKA TAB 4: RETUR CABANG KE DC ---
function initTabCabangRetur() {
  var ctx = getCabangUserContext();
  var selUnit = document.getElementById('cabangReturUnitAsal');
  if (selUnit && !ctx.isAdminOrDC && ctx.branchUnit) {
    selUnit.value = ctx.branchUnit;
    selUnit.disabled = true;
  }
  var tgl = document.getElementById('cabangReturTanggal');
  if (tgl && !tgl.value) tgl.value = new Date().toISOString().split('T')[0];

  renderCartCabangRetur();
  loadRiwayatCabangRetur();
}

function resetCartCabangRetur() {
  window.cabangReturCart = [];
  renderCartCabangRetur();
}

function pasangLiveSearchCabangRetur() {
  var inp = document.getElementById('cabangReturScanInput');
  var dropdown = document.getElementById('cabangReturLiveDropdown');
  if (!inp || !dropdown || inp.dataset.ready) return;
  inp.dataset.ready = '1';

  var timer = null;
  inp.addEventListener('input', function () {
    clearTimeout(timer);
    var q = inp.value.trim();
    if (q.length < 2) {
      dropdown.style.display = 'none';
      return;
    }
    timer = setTimeout(() => jalankanCariCabangRetur(q, false), 250);
  });

  document.addEventListener('click', function (ev) {
    if (!inp.parentElement.contains(ev.target)) {
      dropdown.style.display = 'none';
    }
  });
}

function tambahKeCartCabangRetur(ref, alasanDefault) {
  var idx = window.cabangReturCart.findIndex(x => x.id === ref.id);
  if (idx >= 0) {
    window.cabangReturCart[idx].qty = Math.min(Number(ref.qty), window.cabangReturCart[idx].qty + 1);
  } else {
    window.cabangReturCart.push({
      id: ref.id,
      barcode: ref.barcode || '',
      nama: ref.nama,
      kategori: ref.kategori || 'Lainnya',
      harga_beli: Number(ref.harga_beli) || 0,
      harga_jual: Number(ref.harga_jual) || 0,
      stok_asal: Number(ref.qty) || 0,
      qty: 1,
      alasan: alasanDefault || 'Mendekati Expired'
    });
  }
  var inp = document.getElementById('cabangReturScanInput');
  var dropdown = document.getElementById('cabangReturLiveDropdown');
  if (inp) inp.value = '';
  if (dropdown) dropdown.style.display = 'none';
  renderCartCabangRetur();
}

async function jalankanCariCabangRetur(q, isEnterKey) {
  var unitAsal = document.getElementById('cabangReturUnitAsal')?.value || 'Banin';
  var dropdown = document.getElementById('cabangReturLiveDropdown');
  var cleanQ = q.replace(/,/g, ' ');

  if (isEnterKey) showLoading('Mencari stok di ' + unitAsal + '...');
  try {
    const { data, error } = await supaClient
      .from('master_barang')
      .select('*')
      .eq('im', unitAsal)
      .or(`barcode.eq.${cleanQ},nama.ilike.%${cleanQ}%`)
      .limit(25);

    if (isEnterKey) hideLoading();
    if (error) throw error;

    if (!data || data.length === 0) {
      if (dropdown) {
        dropdown.innerHTML = `<div class="p-3 text-center text-xs text-slate-400">Barang tidak ditemukan di ${unitAsal}.</div>`;
        dropdown.style.display = 'block';
      }
      if (isEnterKey) showToast('Barang tidak ditemukan di ' + unitAsal + '!', 'error');
      return;
    }

    var exact = data.find(b => String(b.barcode).trim() === q);
    if (isEnterKey && (exact || data.length === 1)) {
      var target = exact || data[0];
      if ((Number(target.qty) || 0) <= 0) {
        return showToast(`Stok "${target.nama}" di ${unitAsal} kosong (0)!`, 'error');
      }
      tambahKeCartCabangRetur(target);
      return;
    }

    if (dropdown) {
      dropdown.innerHTML = '';
      data.forEach(b => {
        var stok = Number(b.qty) || 0;
        var row = document.createElement('div');
        row.className = 'p-2.5 hover:bg-rose-50 cursor-pointer flex items-center justify-between gap-2 transition';
        row.onclick = () => {
          if (stok <= 0) return showToast(`Stok "${b.nama}" di ${unitAsal} kosong (0)!`, 'error');
          tambahKeCartCabangRetur(b);
        };
        row.innerHTML = `
          <div class="min-w-0">
            <div class="font-black text-xs text-slate-800 truncate">${b.nama}</div>
            <div class="text-[10px] font-mono text-slate-500">${b.barcode || '-'} • Stok ${unitAsal}: <b class="${stok > 0 ? 'text-emerald-700' : 'text-rose-600'}">${stok} Pcs</b></div>
          </div>
          <span class="px-2.5 py-1 ${stok > 0 ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-400'} rounded-lg text-[10px] font-black shrink-0">+ Pilih</span>
        `;
        dropdown.appendChild(row);
      });
      dropdown.style.display = 'block';
    }
  } catch (err) {
    if (isEnterKey) hideLoading();
    showToast('Error cari barang: ' + err.message, 'error');
  }
}

async function cariBarangCabangReturEnter(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  var q = (document.getElementById('cabangReturScanInput')?.value || '').trim();
  if (!q) return;
  await jalankanCariCabangRetur(q, true);
}

function updateItemCabangRetur(idx, field, val) {
  var it = window.cabangReturCart[idx];
  if (!it) return;
  if (field === 'qty') {
    var n = parseInt(val, 10) || 0;
    if (n <= 0) window.cabangReturCart.splice(idx, 1);
    else it.qty = Math.min(it.stok_asal, n);
  } else if (field === 'alasan') {
    it.alasan = val;
  }
  renderCartCabangRetur();
}

function renderCartCabangRetur() {
  var tb = document.getElementById('cabangReturCartBody');
  if (!tb) return;
  if (window.cabangReturCart.length === 0) {
    tb.innerHTML = '<tr><td colspan="4" class="py-5 text-center text-slate-400">Belum ada barang yang akan diretur ke DC.</td></tr>';
    return;
  }

  tb.innerHTML = window.cabangReturCart.map((it, idx) => `
    <tr>
      <td class="py-2 px-3">
        <div class="font-black text-slate-800">${it.nama}</div>
        <div class="text-[10px] font-mono text-slate-400">${it.barcode || '-'} • Stok Cabang: ${it.stok_asal}</div>
      </td>
      <td class="py-2 px-2 text-center">
        <input type="number" min="1" max="${it.stok_asal}" value="${it.qty}" onchange="updateItemCabangRetur(${idx}, 'qty', this.value)"
          class="w-16 p-1.5 bg-rose-50 border border-rose-300 rounded-lg text-center font-black text-rose-900">
      </td>
      <td class="py-2 px-2">
        <select onchange="updateItemCabangRetur(${idx}, 'alasan', this.value)" class="w-full p-1.5 bg-slate-50 border rounded-lg text-[11px] font-bold">
          <option value="Mendekati Expired" ${it.alasan === 'Mendekati Expired' ? 'selected' : ''}>Mendekati Expired</option>
          <option value="Rusak / Kemasan Penyok" ${it.alasan === 'Rusak / Kemasan Penyok' ? 'selected' : ''}>Rusak / Kemasan Penyok</option>
          <option value="Overstock / Kurang Laku" ${it.alasan === 'Overstock / Kurang Laku' ? 'selected' : ''}>Overstock / Kurang Laku</option>
          <option value="Salah Kirim DC" ${it.alasan === 'Salah Kirim DC' ? 'selected' : ''}>Salah Kirim DC</option>
        </select>
      </td>
      <td class="py-2 px-2 text-center">
        <button type="button" onclick="updateItemCabangRetur(${idx}, 'qty', 0)" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash-can"></i></button>
      </td>
    </tr>
  `).join('');
}

async function kirimCabangReturKeDC() {
  if (window.cabangReturCart.length === 0) return showToast('Daftar barang retur masih kosong!', 'error');
  var unitAsal = document.getElementById('cabangReturUnitAsal').value;
  var tanggal = document.getElementById('cabangReturTanggal').value;
  var catatan = document.getElementById('cabangReturCatatan').value.trim();
  var totalQty = window.cabangReturCart.reduce((s, x) => s + (Number(x.qty) || 0), 0);
  var noRetur = 'RTR-' + Date.now().toString().slice(-6);

  if (!confirm(`Kirim Retur ${noRetur} (${totalQty} Pcs) dari ${unitAsal} ke Gudang Pusat (DC)?\nStok ${unitAsal} akan otomatis dikurangi.`)) return;

  showLoading('Mengirim pengajuan retur ke DC...');
  try {
    for (var it of window.cabangReturCart) {
      var stokBaru = Math.max(0, (Number(it.stok_asal) || 0) - Number(it.qty));
      const { error: errUpd } = await supaClient.from('master_barang').update({ qty: stokBaru }).eq('id', it.id);
      if (errUpd) throw errUpd;

      if (typeof catatKartuStok === 'function') {
        await catatKartuStok({
          unit_toko: unitAsal,
          barcode: it.barcode,
          nama_barang: it.nama,
          jenis_mutasi: 'RETUR KELUAR',
          qty_perubahan: -Number(it.qty),
          stok_akhir: stokBaru,
          referensi: `${noRetur} → Gudang Pusat (${it.alasan})`
        });
      }
    }

    const { error: errIns } = await supaClient.from('retur_cabang_dc').insert([{
      no_retur: noRetur,
      tanggal: tanggal,
      unit_asal: unitAsal,
      unit_tujuan: 'Gudang Pusat',
      status: 'Menunggu Verifikasi DC',
      total_qty: totalQty,
      items: window.cabangReturCart,
      catatan: catatan,
      petugas_retur: currentUser ? currentUser.nama : unitAsal
    }]);
    if (errIns) throw errIns;

    hideLoading();
    window.cabangReturCart = [];
    document.getElementById('cabangReturCatatan').value = '';
    window.isMasterLoaded = false;
    renderCartCabangRetur();
    loadRiwayatCabangRetur();
    showToast(`Retur ${noRetur} berhasil diajukan ke Gudang Pusat!`, 'success');
  } catch (err) {
    hideLoading();
    showToast('Gagal mengirim retur: ' + err.message, 'error');
  }
}

async function loadRiwayatCabangRetur() {
  var tb = document.getElementById('cabangReturHistoryBody');
  if (!tb) return;

  var ctx = getCabangUserContext();
  tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Memuat riwayat retur...</td></tr>';

  try {
    let query = supaClient
      .from('retur_cabang_dc')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40);

    if (!ctx.isAdminOrDC && ctx.branchUnit) {
      query = query.eq('unit_asal', ctx.branchUnit);
    }

    const { data, error } = await query;
    if (error) throw error;

    window.cachedReturList = data || [];
    if (window.cachedReturList.length === 0) {
      tb.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Belum ada data retur cabang.</td></tr>';
      return;
    }

    tb.innerHTML = window.cachedReturList.map(r => {
      var isPending = r.status === 'Menunggu Verifikasi DC';
      var rincian = (r.items || []).map(x => `${x.nama} (${x.qty} - ${x.alasan})`).join(', ');
      var badge = isPending
        ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">⏳ Menunggu DC</span>'
        : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">✔ ${r.status}</span>`;

      var aksi = '';
      if (isPending && ctx.isAdminOrDC) {
        aksi = `<div class="flex items-center justify-center gap-1 flex-wrap">
          <button type="button" onclick="verifikasiReturDariMutasi('${r.id}', true)" class="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black">Terima Layak</button>
          <button type="button" onclick="verifikasiReturDariMutasi('${r.id}', false)" class="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-black">Terima Afkir</button>
        </div>`;
      } else if (isPending) {
        aksi = '<span class="text-[10px] text-amber-700 font-bold">Menunggu cek fisik DC</span>';
      } else {
        aksi = `<span class="text-[10px] text-slate-500 font-bold">Diverifikasi: ${r.petugas_dc || '-'}</span>`;
      }

      return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-mono font-black text-rose-700">${r.no_retur}<div class="text-[10px] text-slate-400 font-sans">${r.tanggal}</div></td>
          <td class="py-2.5 px-3 font-bold text-slate-800">${r.unit_asal}</td>
          <td class="py-2.5 px-3 text-[11px] text-slate-600">${rincian}</td>
          <td class="py-2.5 px-3 text-center">${badge}</td>
          <td class="py-2.5 px-3 text-center">${aksi}</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="5" class="py-5 text-center text-rose-500">Gagal memuat: ${err.message}</td></tr>`;
  }
}

async function verifikasiReturDariMutasi(returId, masukStokDC) {
  await verifikasiReturDC(returId, masukStokDC);
  loadRiwayatCabangRetur();
}

// --- LOGIKA TAB 5: RADAR EXPIRED CABANG (FEFO) ---
function initTabCabangExpired() {
  var ctx = getCabangUserContext();
  var selUnit = document.getElementById('cabangExpFilterUnit');
  if (selUnit && !ctx.isAdminOrDC && ctx.branchUnit) {
    selUnit.value = ctx.branchUnit;
    selUnit.disabled = true;
  }
  loadRadarExpiredCabang();
}

async function loadRadarExpiredCabang() {
  var tb = document.getElementById('cabangRadarExpiredBody');
  var fUnit = document.getElementById('cabangExpFilterUnit')?.value || 'ALL';
  if (!tb) return;

  tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Memindai tanggal kadaluarsa barang...</td></tr>';
  try {
    const [resExp, resMaster] = await Promise.all([
      supaClient
        .from('pembelian_items')
        .select('*, pembelian_faktur(no_faktur, unit_toko, supplier, tanggal)')
        .not('expired_date', 'is', null)
        .order('expired_date', { ascending: true })
        .limit(250),
      supaClient
        .from('master_barang')
        .select('id, im, barcode, nama, kategori, qty, harga_beli, harga_jual')
    ]);

    if (resExp.error) throw resExp.error;

    var masterMap = {};
    (resMaster.data || []).forEach(m => {
      var uKey = String(m.im || '').toLowerCase();
      if (m.barcode) masterMap[uKey + '|' + String(m.barcode).trim()] = m;
      if (m.nama) masterMap[uKey + '|nm:' + String(m.nama).trim().toLowerCase()] = m;
    });

    var now = new Date();
    now.setHours(0, 0, 0, 0);

    window.cachedCabangExpiredRows = (resExp.data || [])
      .filter(it => it.expired_date && (fUnit === 'ALL' || (it.pembelian_faktur?.unit_toko || '') === fUnit))
      .map(it => {
        var fk = it.pembelian_faktur || {};
        var unit = fk.unit_toko || '-';
        var uKey = unit.toLowerCase();
        var bc = String(it.barcode || '').trim();
        var nm = String(it.nama_barang || '').trim();
        var mRef = (bc && masterMap[uKey + '|' + bc]) || masterMap[uKey + '|nm:' + nm.toLowerCase()] || null;

        var expDate = new Date(it.expired_date + 'T00:00:00');
        var diffDays = Math.ceil((expDate - now) / (1000 * 60 * 60 * 24));

        return {
          barcode: bc,
          nama_barang: nm,
          unit_toko: unit,
          expired_date: it.expired_date,
          diffDays: diffDays,
          qty_masuk: Number(it.qty) || 0,
          stok_rak: mRef ? (Number(mRef.qty) || 0) : null,
          masterRef: mRef,
          no_faktur: fk.no_faktur || '-'
        };
      });

    renderRadarExpiredCabang();
  } catch (err) {
    tb.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-rose-500">Gagal memuat radar expired: ${err.message}</td></tr>`;
  }
}

function renderRadarExpiredCabang() {
  var tb = document.getElementById('cabangRadarExpiredBody');
  if (!tb) return;

  var statusFilter = document.getElementById('cabangExpFilterStatus')?.value || 'ALL';
  var q = (document.getElementById('cabangExpSearch')?.value || '').trim().toLowerCase();

  var list = (window.cachedCabangExpiredRows || []).filter(r => {
    if (statusFilter === 'KRITIS' && r.diffDays > 30) return false;
    if (statusFilter === 'WASPADA' && r.diffDays > 60) return false;
    if (q && !r.nama_barang.toLowerCase().includes(q) && !r.barcode.toLowerCase().includes(q)) return false;
    return true;
  });

  if (list.length === 0) {
    tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Tidak ada batch barang mendekati kadaluarsa pada filter ini.</td></tr>';
    return;
  }

  tb.innerHTML = list.map((r, idx) => {
    var badge = '';
    if (r.diffDays < 0) {
      badge = `<span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">EXPIRED (${Math.abs(r.diffDays)} hr lalu)</span>`;
    } else if (r.diffDays <= 30) {
      badge = `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">KRITIS (${r.diffDays} hr lagi)</span>`;
    } else if (r.diffDays <= 60) {
      badge = `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">WASPADA (${r.diffDays} hr lagi)</span>`;
    } else {
      badge = `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">Aman (${r.diffDays} hr)</span>`;
    }

    var stokTxt = r.stok_rak !== null ? `<b>${r.stok_rak} Pcs</b>` : `<span class="text-slate-400">Masuk: ${r.qty_masuk}</span>`;
    var canRetur = r.unit_toko !== 'Gudang Pusat' && r.masterRef && r.stok_rak > 0 && r.diffDays <= 60;
    var btnAksi = canRetur
      ? `<button type="button" onclick="ajukanReturDariExpired(${idx})" class="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-black">Retur ED ke DC</button>`
      : `<span class="text-[10px] text-slate-400">${r.no_faktur}</span>`;

    return `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3">
          <div class="font-black text-slate-800">${r.nama_barang}</div>
          <div class="text-[10px] font-mono text-slate-400">${r.barcode || '-'}</div>
        </td>
        <td class="py-2.5 px-3 font-bold text-slate-700">${r.unit_toko}</td>
        <td class="py-2.5 px-3 text-center font-mono font-black text-slate-800">${r.expired_date}</td>
        <td class="py-2.5 px-3 text-center">${badge}</td>
        <td class="py-2.5 px-3 text-center">${stokTxt}</td>
        <td class="py-2.5 px-3 text-center">${btnAksi}</td>
      </tr>
    `;
  }).join('');
}

function ajukanReturDariExpired(idx) {
  var statusFilter = document.getElementById('cabangExpFilterStatus')?.value || 'ALL';
  var q = (document.getElementById('cabangExpSearch')?.value || '').trim().toLowerCase();
  var list = (window.cachedCabangExpiredRows || []).filter(r => {
    if (statusFilter === 'KRITIS' && r.diffDays > 30) return false;
    if (statusFilter === 'WASPADA' && r.diffDays > 60) return false;
    if (q && !r.nama_barang.toLowerCase().includes(q) && !r.barcode.toLowerCase().includes(q)) return false;
    return true;
  });

  var item = list[idx];
  if (!item || !item.masterRef) return;

  switchMutasiSubTab('retur');
  var selUnit = document.getElementById('cabangReturUnitAsal');
  if (selUnit && !selUnit.disabled) selUnit.value = item.unit_toko;

  tambahKeCartCabangRetur(item.masterRef, 'Mendekati Expired');
  showToast(`"${item.nama_barang}" ditambahkan ke daftar Retur ke DC!`, 'info');
}

window.addEventListener('DOMContentLoaded', () => {
  initMutasiCabangExtensions();
  syncVisibilitasSubTabMutasi();
});
window.addEventListener('load', () => {
  initMutasiCabangExtensions();
  syncVisibilitasSubTabMutasi();
});