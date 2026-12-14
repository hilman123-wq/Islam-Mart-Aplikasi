// =========================================================================
// MODUL AKSELERASI OPERASIONAL ISLAM MART:
// A. Cetak Label Rak 1-Klik dari Faktur Pembelian (A4 - 36 Label)
// B. Notifikasi WhatsApp Lintas Divisi (RO, Surat Jalan & Jatuh Tempo)
// C. Pelacak Riwayat Harga Beli & Perbandingan Supplier Termurah
// =========================================================================

window.cachedHargaSupplierRaw = [];
window.cachedHargaSupplierSummary = [];

// =========================================================================
// A. CETAK LABEL HARGA RAK 1-KLIK DARI FAKTUR PEMBELIAN (A4 - 36 LABEL)
// =========================================================================
async function cetakLabelRakDariFaktur(fakturId) {
  if (!fakturId) return showToast('ID Faktur tidak ditemukan.', 'error');

  showLoading('Menyiapkan label harga rak (A4)...');
  try {
    const { data: faktur, error } = await supaClient
      .from('pembelian_faktur')
      .select('*, pembelian_items(*)')
      .eq('id', fakturId)
      .single();

    if (error) throw error;
    var items = faktur.pembelian_items || [];
    if (items.length === 0) {
      hideLoading();
      return showToast('Faktur ini tidak memiliki rincian barang.', 'error');
    }

    // Ambil harga jual terbaru & lokasi rak dari Master Barang sesuai unit faktur
    const { data: masterUnit } = await supaClient
      .from('master_barang')
      .select('barcode, nama, harga_jual, lokasi_rak, kategori')
      .eq('im', faktur.unit_toko || 'Gudang Pusat');

    var byBarcode = {};
    var byNama = {};
    (masterUnit || []).forEach(m => {
      if (m.barcode) byBarcode[String(m.barcode).trim()] = m;
      if (m.nama) byNama[String(m.nama).trim().toLowerCase()] = m;
    });

    var labelList = items.map(it => {
      var bc = String(it.barcode || '').trim();
      var nm = String(it.nama_barang || '').trim();
      var ref = (bc && byBarcode[bc]) || byNama[nm.toLowerCase()] || {};
      return {
        barcode: bc || '-',
        nama: nm || '-',
        harga_jual: Number(ref.harga_jual) || 0,
        lokasi_rak: ref.lokasi_rak || '',
        unit: faktur.unit_toko || ''
      };
    });

    hideLoading();
    bukaJendelaPrintLabelA4(labelList, `Label Rak Faktur ${faktur.no_faktur} (${faktur.unit_toko})`);
  } catch (err) {
    hideLoading();
    showToast('Gagal menyiapkan label rak: ' + err.message, 'error');
  }
}

function bukaJendelaPrintLabelA4(labelList, judulDokumen) {
  var tglCetak = new Date().toLocaleDateString('id-ID');
  var cardsHtml = labelList.map(item => {
    var hargaFmt = Number(item.harga_jual || 0).toLocaleString('id-ID');
    return `
      <div class="tag-card">
        <div class="tag-top">
          <span>ISLAM MART • ${item.unit}</span>
          <span>${item.lokasi_rak || tglCetak}</span>
        </div>
        <div class="tag-name">${item.nama}</div>
        <div class="tag-price">
          <span class="rp">Rp</span>
          <span class="num">${hargaFmt}</span>
        </div>
        <div class="tag-bottom">
          <span class="bc">${item.barcode}</span>
          <span>/ pcs</span>
        </div>
      </div>
    `;
  }).join('');

  var win = window.open('', '_blank', 'width=960,height=720');
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>${judulDokumen}</title>
      <style>
        @page { size: A4 portrait; margin: 8mm; }
        * { box-sizing: border-box; }
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; color: #0f172a; }
        .grid-a4 {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 3mm;
        }
        .tag-card {
          border: 1.5px dashed #334155;
          border-radius: 4px;
          padding: 2.5mm 3mm;
          height: 22.5mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          page-break-inside: avoid;
        }
        .tag-top {
          display: flex;
          justify-content: space-between;
          font-size: 7pt;
          font-weight: 800;
          color: #065f46;
          text-transform: uppercase;
          border-bottom: 1px solid #cbd5e1;
          padding-bottom: 1px;
        }
        .tag-name {
          font-size: 8.5pt;
          font-weight: 800;
          line-height: 1.15;
          max-height: 7.5mm;
          overflow: hidden;
          text-transform: uppercase;
        }
        .tag-price {
          display: flex;
          align-items: baseline;
          justify-content: flex-end;
          gap: 2px;
        }
        .tag-price .rp { font-size: 8.5pt; font-weight: 800; }
        .tag-price .num { font-size: 14pt; font-weight: 900; letter-spacing: -0.3px; }
        .tag-bottom {
          display: flex;
          justify-content: space-between;
          font-size: 6.8pt;
          color: #475569;
          font-family: monospace;
        }
      </style>
    </head>
    <body>
      <div class="grid-a4">${cardsHtml}</div>
      <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}

// =========================================================================
// B. NOTIFIKASI WHATSAPP LINTAS DIVISI (RO, SURAT JALAN & HUTANG TEMPO)
// =========================================================================
function formatNomorWaIndonesia(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

function bukaWaDenganDirektori(keyUnit, labelTujuan, pesanText) {
  var storageKey = 'im_wa_dir_' + String(keyUnit || 'umum').toLowerCase().replace(/\s+/g, '_');
  var savedPhone = localStorage.getItem(storageKey) || '';
  var inputPhone = prompt(
    `Masukkan Nomor WhatsApp Tujuan (${labelTujuan}):\n(Nomor akan tersimpan otomatis untuk pengiriman berikutnya)`,
    savedPhone
  );
  if (inputPhone === null) return;

  var formatted = formatNomorWaIndonesia(inputPhone);
  if (!formatted || formatted.length < 10) {
    return showToast('Nomor WhatsApp tidak valid! Masukkan minimal 10 digit angka.', 'error');
  }

  localStorage.setItem(storageKey, inputPhone.trim());
  var url = `https://wa.me/${formatted}?text=${encodeURIComponent(pesanText)}`;
  window.open(url, '_blank');
}

async function kirimWaRequestOrder(roId) {
  var ro = (window.cachedROList || []).find(x => x.id === roId);
  if (!ro) {
    const { data } = await supaClient.from('request_order_dc').select('*').eq('id', roId).single();
    ro = data;
  }
  if (!ro) return showToast('Data Request Order tidak ditemukan.', 'error');

  var daftarItem = (ro.items || [])
    .map((it, i) => `${i + 1}. ${it.nama} — *${it.qty} Pcs* (Stok Cabang: ${it.stok_cabang ?? '-'})`)
    .join('\n');

  var pesan =
    `*REQUEST ORDER (RO) CABANG KE DC*\n` +
    `No. RO: *${ro.no_ro}*\n` +
    `Unit Peminta: *${ro.unit_peminta}*\n` +
    `Tgl Kebutuhan: ${ro.tanggal}\n` +
    `Pemohon: ${ro.petugas_ro || '-'}\n` +
    `--------------------------------\n` +
    `${daftarItem}\n` +
    `--------------------------------\n` +
    `Total: *${ro.total_qty} Pcs*\n` +
    (ro.catatan ? `Catatan: _${ro.catatan}_\n` : '') +
    `\nMohon diproses pengiriman dari Gudang Pusat (DC). Terima kasih.`;

  bukaWaDenganDirektori('Gudang_Pusat', 'Admin Gudang Pusat / DC', pesan);
}

async function kirimWaSuratJalanMutasi(mutasiId) {
  var m = (window.cachedMutasiList || []).find(x => x.id === mutasiId);
  if (!m) {
    const { data } = await supaClient.from('mutasi_stok').select('*').eq('id', mutasiId).single();
    m = data;
  }
  if (!m) return showToast('Data Mutasi tidak ditemukan.', 'error');

  var daftarItem = (m.items || [])
    .map((it, i) => `${i + 1}. ${it.nama} — *${it.qty} Pcs*`)
    .join('\n');

  var pesan =
    `*INFO PENGIRIMAN BARANG (SURAT JALAN DC)*\n` +
    `No. Mutasi: *${m.no_mutasi}*\n` +
    `Dari: *${m.unit_asal}* → Tujuan: *${m.unit_tujuan}*\n` +
    `Tanggal: ${m.tanggal}\n` +
    `Pengirim: ${m.petugas_kirim || '-'}\n` +
    `--------------------------------\n` +
    `${daftarItem}\n` +
    `--------------------------------\n` +
    `Total Kirim: *${m.total_qty} Pcs*\n` +
    (m.catatan ? `Catatan: _${m.catatan}_\n` : '') +
    `\nMohon dicek fisik barang saat tiba dan konfirmasi di menu *Mutasi DC → Terima & Riwayat*.`;

  bukaWaDenganDirektori(m.unit_tujuan, `Petugas Unit ${m.unit_tujuan}`, pesan);
}

async function kirimWaTagihanTempo(fakturId) {
  var f = (window.cachedRiwayatBeli || []).find(x => x.id === fakturId);
  if (!f) {
    const { data } = await supaClient.from('pembelian_faktur').select('*').eq('id', fakturId).single();
    f = data;
  }
  if (!f) return showToast('Data Faktur tidak ditemukan.', 'error');

  var pesan =
    `*PENGINGAT TAGIHAN FAKTUR TEMPO*\n` +
    `No. Faktur: *${f.no_faktur}*\n` +
    `Supplier: *${f.supplier}*\n` +
    `Unit Penerima: ${f.unit_toko}\n` +
    `Jatuh Tempo: *${f.jatuh_tempo || '-'}*\n` +
    `Total Tagihan: *Rp ${Number(f.total_nominal || 0).toLocaleString('id-ID')}*\n` +
    (f.catatan ? `Catatan: _${f.catatan}_\n` : '') +
    `\nMohon konfirmasi jadwal pembayaran/pelunasan faktur tersebut. Terima kasih.`;

  bukaWaDenganDirektori('Keuangan', 'Bagian Keuangan Islam Mart', pesan);
}

// =========================================================================
// C. PELACAK RIWAYAT HARGA SUPPLIER & PERBANDINGAN TERMURAH
// =========================================================================
function injectTabHargaSupplier() {
  var modal = document.getElementById('dcPusatKontrolModal');
  if (!modal || document.getElementById('dcTabBtn_hargasup')) return;

  var navRef = document.getElementById('dcTabBtn_po');
  if (navRef && navRef.parentElement) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'dcTabBtn_hargasup';
    btn.innerText = '💹 Riwayat Harga Supplier';
    btn.onclick = function () { switchDcKontrolTab('hargasup'); };
    navRef.parentElement.appendChild(btn);
  }

  var paneRef = document.getElementById('dcPane_po');
  if (paneRef && paneRef.parentElement) {
    var pane = document.createElement('div');
    pane.id = 'dcPane_hargasup';
    pane.style.display = 'none';
    pane.className = 'space-y-4';
    pane.innerHTML = `
      <div class="bg-emerald-50/60 p-3.5 rounded-2xl border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 class="font-black text-emerald-950 text-sm">Pelacak Riwayat Harga Beli & Supplier Termurah</h4>
          <p class="text-[11px] text-emerald-800">Bandingkan harga beli antar-supplier dan pantau kenaikan modal otomatis dari riwayat faktur.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input type="text" id="hsSearchInput" oninput="filterRenderHargaSupplier()" placeholder="Cari nama barang / supplier..."
            class="px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-bold outline-none w-52">
          <button type="button" onclick="loadRiwayatHargaSupplier()" class="px-3 py-2 bg-white border rounded-xl text-xs font-bold hover:bg-slate-50">
            <i class="fa-solid fa-rotate"></i>
          </button>
          <button type="button" onclick="exportExcelHargaSupplier()" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5">
            <i class="fa-solid fa-file-excel"></i> Excel
          </button>
        </div>
      </div>

      <div class="space-y-2">
        <h5 class="font-black text-[11px] uppercase text-slate-700">1. Perbandingan Supplier Termurah & Tren Harga per Barang</h5>
        <div class="overflow-x-auto border rounded-2xl">
          <table class="w-full text-left">
            <thead class="bg-slate-100 text-[10px] uppercase">
              <tr>
                <th class="p-2.5">Barang</th>
                <th class="p-2.5 text-right">Harga Termurah</th>
                <th class="p-2.5 text-right">Harga Tertinggi</th>
                <th class="p-2.5 text-right">Harga Terakhir</th>
                <th class="p-2.5 text-center">Tren Harga</th>
              </tr>
            </thead>
            <tbody id="hsSummaryTableBody" class="divide-y"></tbody>
          </table>
        </div>
      </div>

      <div class="space-y-2">
        <h5 class="font-black text-[11px] uppercase text-slate-700">2. Log Historis Harga Beli per Faktur</h5>
        <div class="overflow-x-auto border rounded-2xl max-h-72">
          <table class="w-full text-left">
            <thead class="bg-slate-100 text-[10px] uppercase sticky top-0">
              <tr>
                <th class="p-2.5">Tanggal & Faktur</th>
                <th class="p-2.5">Supplier</th>
                <th class="p-2.5">Nama Barang</th>
                <th class="p-2.5 text-center">Qty</th>
                <th class="p-2.5 text-right">Harga Beli (Rp)</th>
              </tr>
            </thead>
            <tbody id="hsLogTableBody" class="divide-y"></tbody>
          </table>
        </div>
      </div>
    `;
    paneRef.parentElement.appendChild(pane);
  }

  // Sambungkan ke switchDcKontrolTab
  var origSwitch = window.switchDcKontrolTab;
  if (typeof origSwitch === 'function' && !origSwitch._akselerasiWrapped) {
    window.switchDcKontrolTab = function (tab) {
      var paneHs = document.getElementById('dcPane_hargasup');
      var btnHs = document.getElementById('dcTabBtn_hargasup');
      if (paneHs) paneHs.style.display = 'none';
      if (btnHs) btnHs.className = 'px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition shrink-0';

      origSwitch.apply(this, arguments);

      if (tab === 'hargasup') {
        if (paneHs) paneHs.style.display = 'block';
        if (btnHs) btnHs.className = 'px-3.5 py-2 rounded-xl text-xs font-black bg-indigo-600 text-white shadow-xs transition shrink-0';
        loadRiwayatHargaSupplier();
      }
    };
    window.switchDcKontrolTab._akselerasiWrapped = true;
  }
}

async function loadRiwayatHargaSupplier() {
  var tbSum = document.getElementById('hsSummaryTableBody');
  var tbLog = document.getElementById('hsLogTableBody');
  if (tbSum) tbSum.innerHTML = '<tr><td colspan="5" class="py-6 text-center text-slate-400">Menganalisis riwayat harga supplier...</td></tr>';

  try {
    const { data, error } = await supaClient
      .from('pembelian_items')
      .select('*, pembelian_faktur(no_faktur, tanggal, supplier, unit_toko)')
      .order('created_at', { ascending: false })
      .limit(400);

    if (error) throw error;

    window.cachedHargaSupplierRaw = (data || []).map(it => {
      var fk = it.pembelian_faktur || {};
      return {
        barcode: it.barcode || '-',
        nama_barang: it.nama_barang || '-',
        qty: Number(it.qty) || 0,
        harga_beli: Number(it.harga_beli) || 0,
        tanggal: fk.tanggal || '',
        no_faktur: fk.no_faktur || '-',
        supplier: fk.supplier || 'Tanpa Nama Supplier',
        unit_toko: fk.unit_toko || '-'
      };
    });

    // Kelompokkan per barang untuk hitung termurah, tertinggi & tren
    var grouped = {};
    window.cachedHargaSupplierRaw.forEach(row => {
      var key = (row.barcode && row.barcode !== '-') ? row.barcode : row.nama_barang.toLowerCase();
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(row);
    });

    window.cachedHargaSupplierSummary = Object.values(grouped).map(list => {
      // list sudah terurut terbaru -> terlama
      var terbaru = list[0];
      var sebelumnya = list[1] || null;

      var termurah = list.reduce((min, cur) => (cur.harga_beli > 0 && cur.harga_beli < min.harga_beli) ? cur : min, list[0]);
      var tertinggi = list.reduce((max, cur) => (cur.harga_beli > max.harga_beli) ? cur : max, list[0]);

      var persenPerubahan = 0;
      if (sebelumnya && sebelumnya.harga_beli > 0) {
        persenPerubahan = ((terbaru.harga_beli - sebelumnya.harga_beli) / sebelumnya.harga_beli) * 100;
      }

      return {
        barcode: terbaru.barcode,
        nama_barang: terbaru.nama_barang,
        jumlah_beli: list.length,
        harga_termurah: termurah.harga_beli,
        supplier_termurah: termurah.supplier,
        harga_tertinggi: tertinggi.harga_beli,
        supplier_tertinggi: tertinggi.supplier,
        harga_terakhir: terbaru.harga_beli,
        supplier_terakhir: terbaru.supplier,
        tanggal_terakhir: terbaru.tanggal,
        persen_perubahan: persenPerubahan
      };
    });

    filterRenderHargaSupplier();
  } catch (err) {
    if (tbSum) tbSum.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-rose-500">Gagal: ${err.message}</td></tr>`;
    if (tbLog) tbLog.innerHTML = '';
  }
}

function filterRenderHargaSupplier() {
  var q = (document.getElementById('hsSearchInput')?.value || '').trim().toLowerCase();
  var tbSum = document.getElementById('hsSummaryTableBody');
  var tbLog = document.getElementById('hsLogTableBody');

  var sumList = (window.cachedHargaSupplierSummary || []).filter(x =>
    !q ||
    x.nama_barang.toLowerCase().includes(q) ||
    x.barcode.toLowerCase().includes(q) ||
    x.supplier_termurah.toLowerCase().includes(q) ||
    x.supplier_terakhir.toLowerCase().includes(q)
  );

  var logList = (window.cachedHargaSupplierRaw || []).filter(x =>
    !q ||
    x.nama_barang.toLowerCase().includes(q) ||
    x.barcode.toLowerCase().includes(q) ||
    x.supplier.toLowerCase().includes(q) ||
    x.no_faktur.toLowerCase().includes(q)
  );

  if (tbSum) {
    if (sumList.length === 0) {
      tbSum.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Tidak ada data riwayat harga yang cocok.</td></tr>';
    } else {
      tbSum.innerHTML = sumList.slice(0, 80).map(s => {
        var trenBadge = '<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">Stabil (0%)</span>';
        if (s.persen_perubahan > 0.1) {
          trenBadge = `<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-black">▲ +${s.persen_perubahan.toFixed(1)}%</span>`;
        } else if (s.persen_perubahan < -0.1) {
          trenBadge = `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-black">▼ ${s.persen_perubahan.toFixed(1)}%</span>`;
        }

        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3">
              <div class="font-black text-slate-800">${s.nama_barang}</div>
              <div class="text-[10px] font-mono text-slate-400">${s.barcode} • ${s.jumlah_beli}x pembelian</div>
            </td>
            <td class="py-2.5 px-3 text-right">
              <div class="font-mono font-black text-emerald-700">Rp ${s.harga_termurah.toLocaleString('id-ID')}</div>
              <div class="text-[10px] font-bold text-slate-500">${s.supplier_termurah}</div>
            </td>
            <td class="py-2.5 px-3 text-right">
              <div class="font-mono font-bold text-slate-700">Rp ${s.harga_tertinggi.toLocaleString('id-ID')}</div>
              <div class="text-[10px] text-slate-400">${s.supplier_tertinggi}</div>
            </td>
            <td class="py-2.5 px-3 text-right">
              <div class="font-mono font-black text-blue-700">Rp ${s.harga_terakhir.toLocaleString('id-ID')}</div>
              <div class="text-[10px] text-slate-500">${s.supplier_terakhir} (${s.tanggal_terakhir})</div>
            </td>
            <td class="py-2.5 px-3 text-center">${trenBadge}</td>
          </tr>
        `;
      }).join('');
    }
  }

  if (tbLog) {
    if (logList.length === 0) {
      tbLog.innerHTML = '<tr><td colspan="5" class="py-5 text-center text-slate-400">Belum ada log pembelian.</td></tr>';
    } else {
      tbLog.innerHTML = logList.slice(0, 100).map(r => `
        <tr class="hover:bg-slate-50">
          <td class="py-2 px-3 font-mono text-[11px]"><b>${r.tanggal}</b> • ${r.no_faktur}</td>
          <td class="py-2 px-3 font-bold text-slate-700">${r.supplier}</td>
          <td class="py-2 px-3 font-bold text-slate-800">${r.nama_barang}</td>
          <td class="py-2 px-3 text-center font-bold">${r.qty}</td>
          <td class="py-2 px-3 text-right font-mono font-black text-blue-700">Rp ${r.harga_beli.toLocaleString('id-ID')}</td>
        </tr>
      `).join('');
    }
  }
}

function exportExcelHargaSupplier() {
  if (!window.cachedHargaSupplierSummary || window.cachedHargaSupplierSummary.length === 0) {
    return showToast('Tidak ada data untuk di-export.', 'error');
  }
  if (typeof XLSX === 'undefined') return showToast('Library Excel belum siap.', 'error');

  var s1 = window.cachedHargaSupplierSummary.map(s => ({
    'Barcode': s.barcode,
    'Nama Barang': s.nama_barang,
    'Harga Termurah (Rp)': s.harga_termurah,
    'Supplier Termurah': s.supplier_termurah,
    'Harga Tertinggi (Rp)': s.harga_tertinggi,
    'Supplier Tertinggi': s.supplier_tertinggi,
    'Harga Terakhir (Rp)': s.harga_terakhir,
    'Supplier Terakhir': s.supplier_terakhir,
    'Tanggal Terakhir': s.tanggal_terakhir,
    'Perubahan Harga (%)': Number(s.persen_perubahan.toFixed(2))
  }));

  var s2 = window.cachedHargaSupplierRaw.map(r => ({
    'Tanggal': r.tanggal,
    'No Faktur': r.no_faktur,
    'Unit': r.unit_toko,
    'Supplier': r.supplier,
    'Barcode': r.barcode,
    'Nama Barang': r.nama_barang,
    'Qty': r.qty,
    'Harga Beli (Rp)': r.harga_beli
  }));

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(s1), 'Perbandingan Supplier');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(s2), 'Log Harga Beli');
  XLSX.writeFile(wb, `Riwayat_Harga_Supplier_${new Date().toISOString().split('T')[0]}.xlsx`);
  showToast('Excel Riwayat Harga Supplier berhasil diunduh!', 'success');
}

// =========================================================================
// AUTO-INJECT TOMBOL AKSI (LABEL RAK & NOTIFIKASI WA) KE TABEL YANG ADA
// =========================================================================
function injectAkselerasiButtons() {
  // 1. Tombol "Label Rak" & "WA Tempo" di tabel Riwayat Faktur Pembelian
  var beliRows = document.querySelectorAll('#beliHistoryTableBody tr');
  beliRows.forEach((tr, idx) => {
    if (tr.dataset.akselerasiDone) return;
    var f = (window.cachedRiwayatBeli || [])[idx];
    var actionWrap = tr.querySelector('td:last-child div');
    if (f && actionWrap) {
      tr.dataset.akselerasiDone = '1';

      var btnLabel = document.createElement('button');
      btnLabel.type = 'button';
      btnLabel.className = 'px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold';
      btnLabel.title = 'Cetak Label Harga Rak A4 untuk barang di faktur ini';
      btnLabel.innerHTML = '<i class="fa-solid fa-tag"></i> Label';
      btnLabel.onclick = () => cetakLabelRakDariFaktur(f.id);
      actionWrap.appendChild(btnLabel);

      if (f.status_bayar === 'Tempo') {
        var btnWa = document.createElement('button');
        btnWa.type = 'button';
        btnWa.className = 'px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold';
        btnWa.title = 'Kirim Pengingat Jatuh Tempo via WhatsApp';
        btnWa.innerHTML = '<i class="fa-brands fa-whatsapp"></i>';
        btnWa.onclick = () => kirimWaTagihanTempo(f.id);
        actionWrap.appendChild(btnWa);
      }
    }
  });

  // 2. Tombol "Cetak Label Rak (A4)" di dalam Modal Detail Faktur
  var detailBody = document.getElementById('beliDetailBody');
  if (detailBody && window.currentDetailFaktur && !detailBody.querySelector('.btn-detail-label-rak')) {
    var footerBtnWrap = detailBody.querySelector('div.pt-2.flex');
    if (footerBtnWrap) {
      footerBtnWrap.classList.add('gap-2');
      var btnDetLabel = document.createElement('button');
      btnDetLabel.type = 'button';
      btnDetLabel.className = 'btn-detail-label-rak px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black flex items-center gap-2';
      btnDetLabel.innerHTML = '<i class="fa-solid fa-tag"></i> Cetak Label Rak (A4)';
      btnDetLabel.onclick = () => cetakLabelRakDariFaktur(window.currentDetailFaktur.id);
      footerBtnWrap.prepend(btnDetLabel);
    }
  }

  // 3. Tombol "WA ke DC" pada tabel Request Order (RO)
  var roRows = document.querySelectorAll('#roHistoryTableBody tr');
  roRows.forEach((tr, idx) => {
    if (tr.dataset.akselerasiDone) return;
    var ro = (window.cachedROList || [])[idx];
    var lastTd = tr.querySelector('td:last-child');
    if (ro && lastTd) {
      tr.dataset.akselerasiDone = '1';
      var btnWaRo = document.createElement('button');
      btnWaRo.type = 'button';
      btnWaRo.className = 'mt-1 px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1';
      btnWaRo.innerHTML = '<i class="fa-brands fa-whatsapp"></i> WA DC';
      btnWaRo.onclick = () => kirimWaRequestOrder(ro.id);
      lastTd.appendChild(document.createElement('br'));
      lastTd.appendChild(btnWaRo);
    }
  });

  // 4. Tombol "WA Cabang" pada tabel Riwayat Mutasi / Surat Jalan
  var mutasiRows = document.querySelectorAll('#mutasiHistoryTableBody tr');
  mutasiRows.forEach((tr, idx) => {
    if (tr.dataset.akselerasiDone) return;
    var m = (window.cachedMutasiList || [])[idx];
    var lastTd = tr.querySelector('td:last-child');
    if (m && lastTd) {
      tr.dataset.akselerasiDone = '1';
      var btnWaMut = document.createElement('button');
      btnWaMut.type = 'button';
      btnWaMut.className = 'ml-1 px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1';
      btnWaMut.title = 'Kirim Info Surat Jalan ke WhatsApp Cabang Tujuan';
      btnWaMut.innerHTML = '<i class="fa-brands fa-whatsapp"></i> WA';
      btnWaMut.onclick = () => kirimWaSuratJalanMutasi(m.id);
      lastTd.appendChild(btnWaMut);
    }
  });

  // 5. Tombol "WA" pada Radar Tagihan Tempo di Dashboard DC
  var tempoRows = document.querySelectorAll('#dcAuditTempoBody tr');
  tempoRows.forEach(tr => {
    if (tr.dataset.akselerasiDone) return;
    var btnLunasi = tr.querySelector('button[onclick*="lunasiDariDashboardDC"]');
    if (btnLunasi) {
      tr.dataset.akselerasiDone = '1';
      var match = btnLunasi.getAttribute('onclick').match(/'([^']+)'/);
      if (match && match[1]) {
        var fId = match[1];
        var btnWaTempo = document.createElement('button');
        btnWaTempo.type = 'button';
        btnWaTempo.className = 'ml-1 px-2 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[10px] font-bold';
        btnWaTempo.title = 'Kirim Pengingat WA';
        btnWaTempo.innerHTML = '<i class="fa-brands fa-whatsapp"></i>';
        btnWaTempo.onclick = () => kirimWaTagihanTempo(fId);
        btnLunasi.parentElement.appendChild(btnWaTempo);
      }
    }
  });
}

window.addEventListener('DOMContentLoaded', () => {
  injectTabHargaSupplier();
  injectAkselerasiButtons();
});

window.addEventListener('load', () => {
  injectTabHargaSupplier();
  injectAkselerasiButtons();
  if (typeof MutationObserver !== 'undefined') {
    var obs = new MutationObserver(() => {
      injectAkselerasiButtons();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
});