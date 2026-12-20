  // ==========================================
        // KONEKSI DATABASE SUPABASE
        // ==========================================
        const SUPABASE_URL = 'https://uafvpcrjpfjpfcxysrch.supabase.co';
        const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVhZnZwY3JqcGZqcGZjeHlzcmNoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAwMzUyOTAsImV4cCI6MjEwNTYxMTI5MH0.Pss7iyFZQIui00pSgzBjGsMl9fhMyd4018poPQOxhNk';
        const supaClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

        // ==========================================
        // VARIABEL GLOBAL
        // ==========================================
        var currentUser = null;
        var activeTab = 'dashboard';
        var cachedUsers = [];
        var cachedCriteria = null;
        var cachedMasterBarang = [];
        var cachedOrdersList = [];
        var currentSelectedOrder = null;
        var unsubmittedStaffList = [];
        var pendingDeleteUserId = null;
        var pendingDeleteCrit = null;
        var pendingDeleteOrderId = null;
        var pendingDeleteItem = null;
        var isMondayToday = new Date().getDay() === 1;

      var KATEGORI_LAPORAN = {
          "administrasi": ["Laporan Absensi", "Laporan Fingerprint"],
          "gudang": ["CLHK", "Laporan badstock", "Top 10", "Laba rugi barang", "Program toko", "PJ departemen", "Promo", "Dokumentasi kegiatan"],
          "keuangan": ["Neraca", "Laba rugi", "Omzet kasir", "Omzet harian", "SO brangkas", "CLHK", "Cashflow"],
          "sarpras": ["Laporan aset", "RAB"],
          "permak": ["CLHP", "Penjualan banin & banat", "Stok bahan"],
          "bazar": ["Neraca", "Laba Rugi", "Pembelian Aset", "Cashflow", "Laporan Penjualan"]
        };

        var EXCUSED_STATUS_MAP = {
          'OFF': { label: 'Libur Mingguan (Off)', badge: 'bg-sky-100 text-sky-800', icon: 'fa-umbrella-beach' },
          'TUGAS': { label: 'Tugas Belanja / Purchasing', badge: 'bg-teal-100 text-teal-800', icon: 'fa-truck-fast' },
          'LIBUR': { label: 'Libur Pondok / Semester / Raya', badge: 'bg-purple-100 text-purple-800', icon: 'fa-mosque' },
          'IZIN': { label: 'Izin / Sakit / Cuti', badge: 'bg-amber-100 text-amber-800', icon: 'fa-envelope-open-text' }
        };

        function isExcusedChecklist(row) {
          if (!row) return false;
          var p = String(row.predikat || '').toUpperCase().trim();
          var st = (row.checklist_detail && row.checklist_detail.status_kehadiran) ? String(row.checklist_detail.status_kehadiran).toUpperCase().trim() : '';
          return Boolean(EXCUSED_STATUS_MAP[p] || EXCUSED_STATUS_MAP[st]);
        }

        function getExcusedCode(row) {
          if (!row) return '';
          var p = String(row.predikat || '').toUpperCase().trim();
          if (EXCUSED_STATUS_MAP[p]) return p;
          var st = (row.checklist_detail && row.checklist_detail.status_kehadiran) ? String(row.checklist_detail.status_kehadiran).toUpperCase().trim() : '';
          return EXCUSED_STATUS_MAP[st] ? st : '';
        }

        // ==========================================
        // FUNGSI INISIALISASI & UTILITAS
        // ==========================================
        document.addEventListener('DOMContentLoaded', function () {
          var today = new Date().toISOString().split('T')[0];
          var curMonth = today.substring(0, 7);

          ['orderTanggal', 'clhkTanggal', 'clhgTanggal', 'clhkaTanggal', 'clhpTanggal', 'clhdpTanggal'].forEach(id => {
            if (document.getElementById(id)) document.getElementById(id).value = today;
          });

          ['weeklyMonth', 'raportMonth', 'historyMonth', 'filterOrderMonth'].forEach(id => {
            if (document.getElementById(id)) document.getElementById(id).value = curMonth;
          });

          var opt = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
          if (document.getElementById('headerDate')) document.getElementById('headerDate').innerText = new Date().toLocaleDateString('id-ID', opt);

          var saved = sessionStorage.getItem('ISLAMMART_USER');
          if (saved) {
            try { currentUser = JSON.parse(saved); setupSession(); } catch (e) { sessionStorage.removeItem('ISLAMMART_USER'); }
          }
          clearPoCart();
        });

        function showToast(msg, type = 'success') {
          var container = document.getElementById('toastContainer');
          if (!container) return;
          var t = document.createElement('div');
          var bg = type === 'success' ? 'bg-emerald-700' : (type === 'error' ? 'bg-red-700' : 'bg-slate-800');
          var icon = type === 'success' ? 'fa-circle-check' : (type === 'error' ? 'fa-circle-exclamation' : 'fa-info');
          t.className = bg + ' text-white p-3.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-bold pointer-events-auto transition transform translate-y-2 opacity-0 duration-300';
          t.innerHTML = '<i class="fa-solid ' + icon + '"></i><span>' + msg + '</span>';
          container.appendChild(t);
          setTimeout(() => t.classList.remove('translate-y-2', 'opacity-0'), 10);
          setTimeout(() => { t.classList.add('opacity-0', 'translate-y-2'); setTimeout(() => t.remove(), 300); }, 3500);
        }

        function showLoading(txt) {
          if (document.getElementById('loadingText')) document.getElementById('loadingText').innerText = txt || 'Memproses...';
          if (document.getElementById('loadingOverlay')) document.getElementById('loadingOverlay').style.display = 'flex';
        }
        function hideLoading() { if (document.getElementById('loadingOverlay')) document.getElementById('loadingOverlay').style.display = 'none'; }
        
        // FUNGSI UNTUK MENCETAK LAPORAN (PDF OTOMATIS A4)
        function printReport(areaId) {
          var printArea = document.getElementById(areaId);
          if (!printArea) {
            return showToast('Area laporan tidak ditemukan!', 'error');
          }

          // Khusus Label Rak tetap pakai window.print() bawaan agar ukuran stiker presisi
          if (areaId === 'shelfLabelPrintArea') {
            window.print();
            return;
          }

          showToast('Menyiapkan file PDF (A4)...', 'info');

          // Kloning area laporan agar tidak merusak tampilan asli
          var element = printArea.cloneNode(true);
          element.style.display = 'block';
          element.style.padding = '20px';
          element.style.background = '#ffffff';

          // PAKSA TABEL MENYESUAIKAN UKURAN KERTAS A4 (Buang min-width dari Tailwind)
          var tables = element.querySelectorAll('table');
          tables.forEach(t => {
            t.style.minWidth = '100%';
            t.style.width = '100%';
            t.style.fontSize = '10.5px'; // Kecilkan font sedikit agar tabel berkolom banyak bisa muat
          });

          // Deteksi Nama File Otomatis
          var fileName = 'Laporan_Islam_Mart.pdf';
          var titleEl = element.querySelector('h2, h3');
          if (titleEl) fileName = titleEl.innerText.replace(/[^a-zA-Z0-9]/g, '_') + '.pdf';

          // Atur Orientasi Kertas (PO = Portrait, Raport/Laporan = Landscape agar kolom tidak tertumpuk)
          var isPortrait = (areaId === 'poPrintArea');

          // Konfigurasi Kertas A4
          var opt = {
            margin:       0.3,
            filename:     fileName,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true },
            jsPDF:        { unit: 'in', format: 'a4', orientation: isPortrait ? 'portrait' : 'landscape' }
          };

          // Eksekusi Download Langsung
          html2pdf().set(opt).from(element).save().then(function() {
            showToast('File PDF A4 Berhasil Disimpan!', 'success');
          }).catch(function() {
            showToast('Gagal memproses PDF', 'error');
          });
        }

        function openModal(id) {
          var el = document.getElementById(id);
          if (el) {
            el.style.display = 'flex';
            if (!window.isHandlingPopState) {
              history.pushState({ tab: activeTab, modal: id }, '', '#' + activeTab + '-' + id);
            }
          }
        }
        function closeModal(id) {
          if (document.getElementById(id)) document.getElementById(id).style.display = 'none';
        }
        function isUserAdmin(u) {
          if (!u) return false;
          var role = String(u.role || '').toLowerCase().trim();
          var uName = String(u.username || '').toLowerCase().trim();
          return role === 'kepala toko' || role.includes('kepala') || role.includes('admin') || uName === 'admin';
        }

        // ==========================================
        // AUTHENTICATION & SESSION
        // ==========================================
        function togglePasswordVisibility() {
          var input = document.getElementById('loginPassword'), icon = document.getElementById('togglePwdIcon');
          if (!input || !icon) return;
          if (input.type === 'password') { input.type = 'text'; icon.className = 'fa-solid fa-eye-slash'; }
          else { input.type = 'password'; icon.className = 'fa-solid fa-eye'; }
        }

        async function handleLogin(e) {
          if (e) e.preventDefault();
          var u = document.getElementById('loginUsername').value.trim();
          var p = document.getElementById('loginPassword').value.trim();
          if (!u || !p) return showToast('Username/Nama Santri dan Password wajib diisi!', 'error');

          showLoading('Memverifikasi akun...');
          try {
            // 1. Cek terlebih dahulu di tabel Karyawan/Staf (users)
            const { data: staffData } = await supaClient.from('users').select('*').ilike('username', u).eq('password', p).maybeSingle();

            if (staffData) {
              hideLoading();
              if (staffData.status && staffData.status.toLowerCase() !== 'aktif') return showToast('Akun Anda sedang dinonaktifkan!', 'error');
              currentUser = staffData;
              sessionStorage.setItem('ISLAMMART_USER', JSON.stringify(currentUser));
              showToast('Selamat datang, ' + currentUser.nama + '!', 'success');
              setupSession();
              return;
            }

            // 2. Jika bukan staf, cek di tabel Master Santri (Bisa login pakai Nama Santri atau NIS)
            const { data: santriList, error: santriErr } = await supaClient
              .from('master_santri')
              .select('*')
              .or(`nama_santri.ilike.${u},nis.eq.${u}`)
              .eq('password', p)
              .limit(1);

            hideLoading();
            if (santriErr || !santriList || santriList.length === 0) {
              showToast('Nama Santri / Username atau Password salah!', 'error');
            } else {
              var s = santriList[0];
              if (s.status && s.status.toLowerCase() !== 'aktif') return showToast('Status santri sedang nonaktif!', 'error');

              var infoLengkapSantri = s.nama_santri + (s.kelas ? ' - Kelas ' + s.kelas : '') + (s.asrama ? ' (' + s.asrama + ')' : '');
              currentUser = {
                id: s.id,
                username: s.nis || s.nama_santri,
                nama: 'Wali: ' + s.nama_santri,
                nama_santri: s.nama_santri,
                kelas: s.kelas || '',
                asrama: s.asrama || '',
                foto: s.foto || '',
                info_santri: infoLengkapSantri,
                role: 'Wali Santri',
                im: s.im || 'Banin',
                nowa: s.no_wa_wali || ''
              };
              sessionStorage.setItem('ISLAMMART_USER', JSON.stringify(currentUser));
              showToast('Selamat berbelanja, Wali dari ' + s.nama_santri + '!', 'success');
              setupSession();
            }
          } catch (err) {
            hideLoading();
            showToast('Koneksi gagal: ' + err.message, 'error');
          }
        }

        function isWaliSantri(u) {
          if (!u) return false;
          return String(u.role || '').toLowerCase().includes('wali');
        }

        function setupSession() {
          if (!currentUser) return;
          document.getElementById('loginPage').style.setProperty('display', 'none', 'important');
          document.getElementById('mainApp').style.setProperty('display', 'flex', 'important');

          var roleStr = String(currentUser.role || '').toLowerCase();
          var unameStr = String(currentUser.username || '').toLowerCase();

          // Deteksi otomatis jika role = Bazar ATAU username mengandung 'bzr' / 'bazar'
          var isBazar = roleStr.includes('bazar') || unameStr.includes('bzr') || unameStr.includes('bazar');
          var bazarUnit = (roleStr.includes('banat') || unameStr.includes('banat')) ? 'Banat' : ((roleStr.includes('banin') || unameStr.includes('banin')) ? 'Banin' : (currentUser.im || 'Banin'));
          if (isBazar && !roleStr.includes('bazar')) {
            currentUser.role = 'Bazar ' + bazarUnit;
          }

          if (document.getElementById('userFullName')) document.getElementById('userFullName').innerText = currentUser.nama || 'User';
          if (document.getElementById('userInitial')) document.getElementById('userInitial').innerText = (currentUser.nama || 'U').charAt(0).toUpperCase();
          if (document.getElementById('userRoleBadge')) document.getElementById('userRoleBadge').innerText = currentUser.role || 'Staf';
          if (document.getElementById('userIMBadge')) document.getElementById('userIMBadge').innerText = 'IM ' + (currentUser.im || 'Banin');

          ['clhk', 'clhg', 'clhka', 'clhp', 'clhdp', 'clhs'].forEach(pfx => {
            if (document.getElementById(pfx + 'Nama')) document.getElementById(pfx + 'Nama').value = currentUser.nama || '';
            if (document.getElementById(pfx + 'IM')) document.getElementById(pfx + 'IM').value = 'IM ' + (currentUser.im || 'Banin');
          });
          if (document.getElementById('orderIM')) document.getElementById('orderIM').value = currentUser.im || 'Banin';

          var isAdmin = isUserAdmin(currentUser);
          var isKasir = roleStr.includes('kasir');
          var isGudang = roleStr.includes('gudang');
          var isKeuangan = roleStr.includes('keuangan');
          var isPermak = roleStr.includes('permak');
          var isPurchasing = roleStr.includes('purchasing') || roleStr.includes('driver');
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser) && !isBazar;

          // Sesuaikan Label Form Order untuk Wali Santri vs Staf Toko
          var titleOrderEl = document.querySelector('#tab-order-create h2 span');
          var descOrderEl = document.querySelector('#tab-order-create p');
          var lblSupplier = document.querySelector('#orderSupplier') ? document.querySelector('#orderSupplier').closest('div').previousElementSibling : null;
          var inpSupplier = document.getElementById('orderSupplier');
          var lblWaSupplier = document.querySelector('#orderNoWaSupplier') ? document.querySelector('#orderNoWaSupplier').closest('div').previousElementSibling : null;
          var inpWaSupplier = document.getElementById('orderNoWaSupplier');
          var lblCatatan = document.querySelector('#orderCatatan') ? document.querySelector('#orderCatatan').previousElementSibling : null;
          var thHargaModal = document.querySelector('#tab-order-create table thead tr th:nth-child(6)');

          var btnWaProfile = document.querySelector('header button[onclick="openOwnProfileModal()"]');
          var btnExportCart = document.querySelector('button[onclick="exportCurrentPoToExcel()"]');

          if (isWali) {
            if (btnWaProfile) btnWaProfile.style.display = 'flex';
            if (btnExportCart) btnExportCart.style.display = 'none';

            if (titleOrderEl) titleOrderEl.innerText = 'Pesan Barang Kebutuhan Santri';
            if (descOrderEl) descOrderEl.innerText = 'Pilih barang kebutuhan putra/putri Anda di bawah ini.';
            if (lblSupplier) lblSupplier.innerText = 'Identitas Santri Penerima *';
            if (inpSupplier) {
              inpSupplier.value = currentUser.info_santri || currentUser.nama_santri || '';
              inpSupplier.readOnly = true;
              inpSupplier.classList.add('bg-slate-100', 'cursor-not-allowed');
            }
            if (document.getElementById('orderIM')) document.getElementById('orderIM').value = currentUser.im || 'Banin';
            if (lblWaSupplier) lblWaSupplier.innerText = 'No. WA Wali Santri *';
            if (inpWaSupplier) { inpWaSupplier.value = currentUser.nowa || ''; inpWaSupplier.required = true; }
            if (lblCatatan) lblCatatan.innerText = 'Pesan / Catatan Untuk Petugas Toko';
            if (thHargaModal) thHargaModal.innerText = 'Harga (Rp)';
            if (document.getElementById('btnSubmitOrderText')) document.getElementById('btnSubmitOrderText').innerText = 'Kirim Pesanan Santri';
          } else {
            if (btnWaProfile) btnWaProfile.style.display = 'flex';
            if (btnExportCart) btnExportCart.style.display = 'flex';

            if (titleOrderEl) titleOrderEl.innerText = 'Buat Orderan Barang (PO)';
            if (descOrderEl) descOrderEl.innerText = 'Cari barang di bawah, klik tombol tambah, lalu kirim PO ke distributor.';
            if (lblSupplier) lblSupplier.innerText = 'Cari Distributor / Supplier';
            if (inpSupplier) {
              inpSupplier.value = ''; // <-- WAJIB: Kosongkan sisa nama santri
              inpSupplier.placeholder = 'Ketik nama supplier...';
              inpSupplier.setAttribute('list', 'supplierMasterDatalist');
              inpSupplier.required = false;
              inpSupplier.readOnly = false;
              inpSupplier.classList.remove('bg-slate-100', 'cursor-not-allowed');
            }
            if (lblWaSupplier) lblWaSupplier.innerText = 'No. WA Sales';
            if (inpWaSupplier) {
              inpWaSupplier.value = ''; // <-- WAJIB: Kosongkan sisa WA wali santri
              inpWaSupplier.required = false;
            }
            if (lblCatatan) lblCatatan.innerText = 'Catatan Tambahan untuk Distributor';
            if (thHargaModal) thHargaModal.innerText = 'Modal (Rp)';
            if (document.getElementById('btnSubmitOrderText')) document.getElementById('btnSubmitOrderText').innerText = 'Simpan & Ajukan PO';
          }

          // === PENGATURAN BOTTOM NAVIGASI (DINAMIS PER DIVISI) ===
          var btmBeranda = document.getElementById('btnNavBtmBeranda');
          var btmPO = document.getElementById('btnNavBtmPO');
          var btmRiwayatPO = document.getElementById('btnNavBtmRiwayatPO');
          var btmBarang = document.getElementById('btnNavBtmBarang');
          var btmLaporan = document.getElementById('btnNavBtmLaporan');
          var btmForm = document.getElementById('btnNavBtmForm');
          var btmMenu = document.getElementById('btnNavBtmMenu');
          var btmLapMingguan = document.getElementById('btnNavBtmLapMingguan');
          var btmLapBulanan = document.getElementById('btnNavBtmLapBulanan');
          var btmBazarKasir = document.getElementById('btnNavBtmBazarKasir');
          var btmBazarNota = document.getElementById('btnNavBtmBazarNota');
          var btmBazarRiwayat = document.getElementById('btnNavBtmBazarRiwayat');
          var btmBazarBarang = document.getElementById('btnNavBtmBazarBarang');
          var btmStaf = document.getElementById('btnNavBtmStaf');
          var btmStokPermak = document.getElementById('btnNavBtmStokPermak');
          var btmProdPermak = document.getElementById('btnNavBtmProdPermak');
          var btmSantri = document.getElementById('btnNavBtmSantri');
          var btmPermak = document.getElementById('btnNavBtmPermak');
          var btmPurchasing = document.getElementById('btnNavBtmPurchasing');
          var btmSarpras = document.getElementById('btnNavBtmSarpras');
          var btmMasterAset = document.getElementById('btnNavBtmMasterAset');
          var btmSystemLogs = document.getElementById('btnNavBtmSystemLogs');
          var btmStockOpname = document.getElementById('btnNavBtmStockOpname');

          if (btmBeranda) btmBeranda.style.display = 'flex';
          if (btmPO) btmPO.style.display = 'none';
          if (btmRiwayatPO) btmRiwayatPO.style.display = 'none';
          if (btmBarang) btmBarang.style.display = 'none';
          if (btmLaporan) btmLaporan.style.display = 'none';
          if (btmForm) btmForm.style.display = 'none';
          if (btmMenu) btmMenu.style.display = 'none';
          if (btmLapMingguan) btmLapMingguan.style.display = 'none';
          // if (btmLapBulanan) btmLapBulanan.style.display = 'none';
          if (btmBazarKasir) btmBazarKasir.style.display = 'none';
          if (btmBazarNota) btmBazarNota.style.display = 'none';
          if (btmBazarRiwayat) btmBazarRiwayat.style.display = 'none';
          if (btmBazarBarang) btmBazarBarang.style.display = 'none';
          if (btmStaf) btmStaf.style.display = 'none';
          if (btmStokPermak) btmStokPermak.style.display = 'none';
          if (btmProdPermak) btmProdPermak.style.display = 'none';
          if (btmSantri) btmSantri.style.display = 'none';
          if (btmPermak) btmPermak.style.display = 'none';
          if (btmPurchasing) btmPurchasing.style.display = 'none';
          if (btmSarpras) btmSarpras.style.display = 'none';
          if (btmMasterAset) btmMasterAset.style.display = 'none';
          if (btmSystemLogs) btmSystemLogs.style.display = 'none';
          if (btmStockOpname) btmStockOpname.style.display = 'flex';

          var btmPOS = document.getElementById('btnNavBtmPOS');
          if (btmPOS) {
            var roleLower = String(currentUser.role || '').toLowerCase();
            var bolehPOS = roleLower.includes('kasir') || roleLower.includes('admin') || roleLower.includes('kepala') || roleLower.includes('gudang') || roleLower.includes('daycare');
            btmPOS.style.display = bolehPOS ? 'flex' : 'none';
          }

          var isGudangPusat = roleLower.includes('gudang pusat') || String(currentUser.im || '').toLowerCase().includes('gudang pusat');

          var btmBeli = document.getElementById('btnNavBtmPembelian');
          if (btmBeli) {
            var bolehBeli = isGudangPusat || isAdmin || isKepalaAdmin;
            btmBeli.style.display = bolehBeli ? 'flex' : 'none';
          }

          var btmMutasi = document.getElementById('btnNavBtmMutasi');
          if (btmMutasi) {
            var bolehMutasi = roleLower.includes('gudang') || isAdmin || isKepalaAdmin;
            btmMutasi.style.display = bolehMutasi ? 'flex' : 'none';
          }

          var btmRetur = document.getElementById('btnNavBtmRetur');
          if (btmRetur) {
            var bolehRetur = roleLower.includes('gudang') || isAdmin || isKepalaAdmin;
            btmRetur.style.display = bolehRetur ? 'flex' : 'none';
          }

          var btmPromo = document.getElementById('btnNavBtmPromo');
          if (btmPromo) {
            var bolehPromo = roleLower.includes('gudang') || isAdmin || isKepalaAdmin;
            btmPromo.style.display = bolehPromo ? 'flex' : 'none';
          }

          var btmAnalitik = document.getElementById('btnNavBtmAnalitik');
          if (btmAnalitik) {
            btmAnalitik.style.display = btmPromo ? btmPromo.style.display : 'flex';
          }

          var btmKeu = document.getElementById('btnNavBtmKeuangan');
          if (btmKeu) {
            var isKeuRole = roleLower.includes('keuangan');
            var isSuperAdmin = unameStr === 'admin' || roleLower.includes('kepala administrasi');
            btmKeu.style.display = (isKeuRole || isSuperAdmin) ? 'flex' : 'none';
          }
          
        // ATURAN KHUSUS BAZAR BANIN, BANAT & KANTIN DAYCARE (Tanpa Menu Arsip)
          var isKantin = roleStr.includes('kantin') || unameStr.includes('daycare');
          
          if (isBazar || isKantin) {
            if (btmBeranda) {
              btmBeranda.style.display = 'flex';
              btmBeranda.onclick = function() { switchBazarSubMenu('DASHBOARD'); };
            }
            if (btmBazarKasir) {
              btmBazarKasir.style.display = 'flex';
              // Ubah teks menu bawah jadi "Kasir Kantin" jika yang login adalah Kantin
              if (isKantin) btmBazarKasir.querySelector('span').innerText = 'Kasir Kantin';
            }
            if (btmBazarNota) btmBazarNota.style.display = 'flex';
            if (btmBazarRiwayat) btmBazarRiwayat.style.display = 'flex';
            if (btmBazarBarang) btmBazarBarang.style.display = 'flex';
            if (btmLaporan) btmLaporan.style.display = 'flex'; // Hilangkan menu Arsip Lapbul
          }
          
          // ATURAN KHUSUS WALI SANTRI (Sembunyikan Bottom Bar, Logo Header, & tampilkan Ikon Riwayat di atas)
          else if (isWali) {
            if (btmBeranda) btmBeranda.style.display = 'none';
            if (btmPO) btmPO.style.display = 'none';
            if (btmRiwayatPO) btmRiwayatPO.style.display = 'none';
          }
          // ATURAN 1: KASIR
          else if (isKasir && !isKepalaAdmin) {
            if (btmForm) btmForm.style.display = 'flex';
            if (btmPO) { btmPO.style.display = 'flex'; btmPO.querySelector('span').innerText = 'Order PO'; }
            if (btmRiwayatPO) btmRiwayatPO.style.display = 'flex';
            if (btmBarang) btmBarang.style.display = 'flex';
          }
          // ATURAN 2: GUDANG
          else if (isGudang) {
            if (btmForm) btmForm.style.display = 'flex';
            if (btmLapMingguan) btmLapMingguan.style.display = 'flex';
            // if (btmLapBulanan) btmLapBulanan.style.display = 'flex';
            if (btmLaporan) btmLaporan.style.display = 'flex';
            if (btmBarang) btmBarang.style.display = 'flex';
            if (btmSystemLogs) btmSystemLogs.style.display = 'flex';
            if (btmStockOpname) btmStockOpname.style.display = 'flex';
          }

            if (document.getElementById('nav-so-input')) {
            var showSO = (isGudang || isAdmin || isKepalaAdmin) ? 'flex' : 'none';
            document.getElementById('nav-so-input').style.display = showSO;
            document.getElementById('nav-so-report').style.display = showSO;
          }

          
          // ATURAN 3: KEUANGAN
          else if (isKeuangan) {
            if (btmForm) btmForm.style.display = 'flex';
            if (btmLapMingguan) btmLapMingguan.style.display = 'flex';
            //if (btmLapBulanan) btmLapBulanan.style.display = 'flex';
            if (btmLaporan) btmLaporan.style.display = 'flex';
          }
        // ATURAN 4: KEPALA ADMINISTRASI / ADMIN
          else if (isAdmin || isKepalaAdmin) {
            if (btmRiwayatPO) btmRiwayatPO.style.display = 'flex';
            if (btmLaporan) btmLaporan.style.display = 'flex';
            if (btmStaf) btmStaf.style.display = 'flex';
            if (btmSantri) btmSantri.style.display = 'flex';
            
            
            if (btmMasterAset) btmMasterAset.style.display = 'flex'; // <--- Tampilkan Data Aset
            if (btmSystemLogs) btmSystemLogs.style.display = 'flex';
            if (btmMenu) btmMenu.style.display = 'none'; // <--- Sembunyikan Sidebar Menu
          if (btmStockOpname) btmStockOpname.style.display = 'flex';
          }

            if (document.getElementById('nav-so-input')) {
            var showSO = (isGudang || isAdmin || isKepalaAdmin) ? 'flex' : 'none';
            document.getElementById('nav-so-input').style.display = showSO;
            document.getElementById('nav-so-report').style.display = showSO;
          }

          // ATURAN 5: PERMAK
          else if (isPermak) {
            if (btmForm) btmForm.style.display = 'flex';
            if (btmStokPermak) btmStokPermak.style.display = 'flex';
            if (btmProdPermak) btmProdPermak.style.display = 'flex';
            if (btmLaporan) btmLaporan.style.display = 'flex';
          }

          // ATURAN 6: PURCHASING
          else if (isPurchasing) {
            if (btmForm) btmForm.style.display = 'flex';
            if (btmLaporan) btmLaporan.style.display = 'flex';
          }

        // ATURAN 7: SARPRAS
          else if (roleStr.includes('sarpras')) {
            if (btmBeranda) btmBeranda.style.display = 'none'; // Sembunyikan Beranda Umum
            if (btmForm) btmForm.style.display = 'none'; // Sembunyikan tombol hijau "Isi Form"
            
            if (btmSarpras) btmSarpras.style.display = 'flex'; // Ceklis Sarpras
            if (btmMasterAset) btmMasterAset.style.display = 'flex'; // Data Aset
            if (btmLaporan) btmLaporan.style.display = 'flex'; // Upload Laporan
            
            if (btmMenu) btmMenu.style.display = 'none';
          }

          // Atur visibilitas Header Logo, Bottom Bar, & Ikon Riwayat Pojok Kanan Atas khusus Wali Santri
          var bottomNavBarEl = document.getElementById('bottomNavBar');
          var headerBrandEl = document.getElementById('headerBrandBox');
          var waliSpacerEl = document.getElementById('waliHeaderSpacer');
          var btnWaliHistHeader = document.getElementById('btnHeaderWaliHistory');
          var floatCheckoutBar = document.getElementById('waliFloatingCheckoutBar');

          if (isWali) {
            if (bottomNavBarEl) bottomNavBarEl.style.setProperty('display', 'none', 'important');
            if (headerBrandEl) headerBrandEl.style.display = 'none';
            if (waliSpacerEl) waliSpacerEl.style.display = 'flex';
            renderWaliHeaderSantriProfile();
            if (btnWaliHistHeader) btnWaliHistHeader.style.display = 'flex';
            if (floatCheckoutBar) floatCheckoutBar.className = 'fixed bottom-6 sm:bottom-8 inset-x-0 z-[60] px-3 sm:px-6 pointer-events-none transition-all duration-300';
          } else {
            if (bottomNavBarEl) bottomNavBarEl.style.display = 'flex';
            if (headerBrandEl) headerBrandEl.style.display = 'flex';
            if (waliSpacerEl) waliSpacerEl.style.display = 'none';
            if (btnWaliHistHeader) btnWaliHistHeader.style.display = 'none';
            if (floatCheckoutBar) floatCheckoutBar.className = 'fixed bottom-24 sm:bottom-28 inset-x-0 z-[60] px-3 sm:px-6 pointer-events-none transition-all duration-300';
          }

          var mainSidebar = document.getElementById('mainSidebar');
          var mainContent = document.getElementById('mainContent');
          if (mainSidebar) mainSidebar.style.display = 'none';
          if (mainContent) mainContent.classList.remove('sm:ml-72');

          var btnImport = document.getElementById('btnMasterImport');
          var btnTambah = document.getElementById('btnMasterTambah');
          var btnHapusSemua = document.getElementById('btnMasterHapusSemua');
          if (btnImport && btnTambah && btnHapusSemua) {
            if ((isKasir || isWali) && !isKepalaAdmin && !isAdmin) {
              btnImport.style.display = 'none';
              btnTambah.style.display = 'none';
              btnHapusSemua.style.display = 'none';
            } else {
              btnImport.style.display = 'flex';
              btnTambah.style.display = 'flex';
              btnHapusSemua.style.display = 'flex';
            }
          }

          var btnHeaderWa = document.getElementById('btnHeaderWaReminder');
          if (btnHeaderWa) {
            if (isGudang || isAdmin || isKepalaAdmin) {
              btnHeaderWa.style.display = 'flex';
              loadWaReminder(true);
            } else {
              btnHeaderWa.style.display = 'none';
            }
          }

          if (btmStaf && (isAdmin || isKepalaAdmin)) btmStaf.style.display = 'flex';

          updateMobileMoreMenu();
          loadCriteriaAndBuildForms();
          loadUsersForDropdowns();
          loadMasterBarangAutocompleteData();

        // Arahkan langsung sesuai Role (Wali Santri langsung masuk ke Belanja tanpa Dashboard)
          var isSarpras = roleStr.includes('sarpras'); // Deklarasikan peran sarpras
          
          if (isBazar) {
            currentUser.im = bazarUnit;
            switchTab('bazar-management');
          } else if (isKantin) {
            currentUser.im = 'Kantin Daycare';
            switchTab('bazar-management');
          } else if (isWali) {
            switchTab('order-create');
          } else if (isSarpras) {
            switchTab('master-aset'); // <--- Arahkan khusus Sarpras ke tabel Aset
          } else {
            switchTab('dashboard'); // Admin, Kasir, Gudang, dll ke sini
          }
        }

          function handleLogout() {
          sessionStorage.removeItem('ISLAMMART_USER'); currentUser = null;
          document.getElementById('mainApp').style.setProperty('display', 'none', 'important');
          document.getElementById('loginPage').style.setProperty('display', 'flex', 'important');
          showToast('Berhasil keluar dari sistem.', 'info');
        }

        // ==========================================
        // NAVIGASI
        // ==========================================
      function openMobileSidebar() { 
          var sb = document.getElementById('mainSidebar');
          if (sb) { sb.style.display = 'flex'; sb.classList.remove('-translate-x-full'); }
          if (document.getElementById('mobileSidebarBackdrop')) document.getElementById('mobileSidebarBackdrop').style.display = 'block'; 
        }
        function closeMobileSidebar() { document.getElementById('mainSidebar').classList.add('-translate-x-full'); document.getElementById('mobileSidebarBackdrop').style.display = 'none'; }
        function goToMyChecklist() {
          if (!currentUser) return;
          var r = (currentUser.role || '').toLowerCase();
          if (r.includes('gudang')) switchTab('clhg-form');
          else if (r.includes('keuangan')) switchTab('clhka-form');
          else if (r.includes('permak')) switchTab('clhp-form');
          else if (r.includes('purchasing') || r.includes('driver')) switchTab('clhdp-form');
          else switchTab('clhk-form');
        }

        function switchTab(tabId) {
          var roleStr = String(currentUser ? currentUser.role : '').toLowerCase();
          var unameStr = String(currentUser ? currentUser.username : '').toLowerCase();
          var isGudang = roleStr.includes('gudang');
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          var isAdmin = isUserAdmin(currentUser) || isKepalaAdmin;

          // 1. CEK HAK AKSES SEBELUM MEMBUKA TAB
          if (['user-management', 'supplier-management', 'santri-management'].includes(tabId) && !isAdmin) {
            showToast('Menu khusus Administrator!', 'error'); tabId = 'dashboard';
          } else if (tabId === 'wa-reminder' && !isGudang && !isAdmin) {
            showToast('Menu Pengingat WA khusus untuk Kepala Toko dan Gudang!', 'error'); tabId = 'dashboard';
          } else if (tabId === 'system-logs' && !isAdmin && !isGudang) {
            showToast('Menu CCTV khusus Admin & Gudang!', 'error'); tabId = 'dashboard';
          } else if (tabId === 'pembelian-gudang' && !isAdmin && !roleStr.includes('gudang pusat') && !String(currentUser.im || '').toLowerCase().includes('gudang pusat')) {
            showToast('Menu Pembelian khusus untuk Gudang Pusat (DC)!', 'error'); tabId = 'dashboard';
          } else if (tabId === 'keuangan-retail' && !roleStr.includes('keuangan') && unameStr !== 'admin' && !isKepalaAdmin) {
            showToast('Menu Keuangan khusus untuk bagian Keuangan!', 'error'); tabId = 'dashboard';
          }

          // Catat perpindahan halaman ke riwayat tombol Back HP
          if (!window.isHandlingPopState && activeTab !== tabId) {
            history.pushState({ tab: tabId, modal: null }, '', '#' + tabId);
          }
          activeTab = tabId; closeMobileSidebar();
          document.querySelectorAll('.nav-btn').forEach(b => { b.classList.remove('text-emerald-400', 'bg-emerald-950/40', 'border', 'border-emerald-800/50'); b.classList.add('text-slate-300'); });
          var activeBtn = document.getElementById('nav-' + tabId);
          if (activeBtn) { activeBtn.classList.remove('text-slate-300'); activeBtn.classList.add('text-emerald-400', 'bg-emerald-950/40', 'border', 'border-emerald-800/50'); }

          // 2. TUTUP OTOMATIS SEMUA SECTION YANG BERAWALAN "tab-"
          document.querySelectorAll('section[id^="tab-"]').forEach(sec => {
            sec.style.display = 'none';
          });
          if (document.getElementById('tab-' + tabId)) document.getElementById('tab-' + tabId).style.display = 'block';
          window.scrollTo(0, 0);

          if (typeof isWaliSantri === 'function' && isWaliSantri(currentUser)) {
            var btnBackShop = document.getElementById('btnWaliBackToShop');
            if (btnBackShop) btnBackShop.style.display = (tabId === 'order-history') ? 'flex' : 'none';
          }

          // 3. MUAT DATA SESUAI TAB YANG DIBUKA
          if (tabId === 'dashboard') loadDashboard();
          else if (tabId === 'order-create') { document.getElementById('orderTanggal').value = new Date().toISOString().substring(0, 10); clearPoCart(); renderPoCatalog(); }
          else if (tabId === 'master-barang') loadMasterBarang(false);
          else if (tabId === 'order-history') loadOrdersTable(false);
          else if (tabId === 'data-history') loadHistoryTable(false);
          else if (tabId === 'weekly-report') loadWeeklyReport(false);
          else if (tabId === 'monthly-raport') loadMonthlyRaport(false);
          else if (tabId === 'laporan-bulanan') initLaporanBulanView(false);
          else if (tabId === 'user-management') loadUsersTable(false);
          else if (tabId === 'wa-reminder') loadWaReminder(false);
          else if (tabId === 'santri-management') loadSantriTable(false);
          else if (tabId === 'bazar-management') initBazarView(false);
          else if (tabId === 'clhk-form') checkAndLoadChecklistByDate('CLHK');
          else if (tabId === 'clhg-form') checkAndLoadChecklistByDate('CLHG');
          else if (tabId === 'clhka-form') checkAndLoadChecklistByDate('CLHKA');
          else if (tabId === 'clhp-form') checkAndLoadChecklistByDate('CLHP');
          else if (tabId === 'clhdp-form') checkAndLoadChecklistByDate('CLHDP');
          else if (tabId === 'stok-permak') loadStokPermak(false);
          else if (tabId === 'produksi-permak') {
            if (!document.getElementById('filterBulanProdPermak').value) {
              document.getElementById('filterBulanProdPermak').value = new Date().toISOString().substring(0, 7);
            }
            loadProduksiPermak();
          }
          else if (tabId === 'clhs-form') checkAndLoadChecklistByDate('CLHS');
          else if (tabId === 'master-aset') loadMasterAset();
          else if (tabId === 'system-logs') loadSystemLogs();
          else if (tabId === 'rab-history') loadRabHistory();
          else if (tabId === 'stock-opname') loadLaporanSO();
          else if (tabId === 'pos-kasir') initPosTab();
          else if (tabId === 'pembelian-gudang') initPembelianTab();
          else if (tabId === 'keuangan-retail') initKeuanganTab();
          else if (tabId === 'mutasi-stok') initMutasiTab();
          else if (tabId === 'retur-badstock') initReturTab();
          else if (tabId === 'promo-jsm') initPromoTab();
          else if (tabId === 'analitik-produk') initAnalitikTab();
        }

        function refreshTab() {
          window.isOrdersLoaded = false; window.isHistoryLoaded = false; window.isWeeklyLoaded = false; window.isRaportLoaded = false; window.isWaReminderLoaded = false; window.isUsersLoaded = false; window.isLaporanLoaded = false; window.isMasterLoaded = false;
          switchTab(activeTab); showToast('Data berhasil disegarkan.', 'success');
        }

        // ==========================================
        // DASHBOARD
        // ==========================================
        // Variabel penampung grafik
        var myPoChart = null;
        var myCeklisChart = null;

        function initLaporanBulanView() {
          document.getElementById('filterLaporanBulan').value = new Date().toISOString().substring(0, 7);
          var roleStr = String(currentUser.role || '').toLowerCase();
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          var isAdmin = isUserAdmin(currentUser);

          if (document.getElementById('adminFilterLaporan')) {
            document.getElementById('adminFilterLaporan').style.display = (isAdmin || isKepalaAdmin) ? 'flex' : 'none';
          }
          loadLaporanTable();
        }

        async function loadLaporanTable() {
          var b = document.getElementById('filterLaporanBulan').value;
          var d = document.getElementById('filterLaporanDivisi') ? document.getElementById('filterLaporanDivisi').value : 'ALL';
          var u = document.getElementById('filterLaporanUnit') ? document.getElementById('filterLaporanUnit').value : 'ALL';

          var roleStr = String(currentUser.role || '').toLowerCase();
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          var isAdmin = isUserAdmin(currentUser);

          var tb = document.getElementById('laporanTableBody');
          if (tb) tb.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-slate-400">Memuat laporan...</td></tr>';

          try {
            let query = supaClient.from('laporan_bulanan').select('*').order('created_at', { ascending: false });
            if (b) query = query.eq('periode', b);

            if (!isAdmin && !isKepalaAdmin) {
              query = query.eq('petugas', currentUser.nama);
            } else {
              if (d !== 'ALL') query = query.ilike('divisi', '%' + d + '%');
              if (u !== 'ALL') query = query.eq('im', u);
            }

            const { data, error } = await query; if (error) throw error;
            cachedLaporanList = data || [];
            renderLaporanTable(cachedLaporanList);
          } catch (err) { if (tb) tb.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-red-500">Gagal memuat.</td></tr>'; }
        }

        function renderLaporanTable(list) {
          var tbody = document.getElementById('laporanTableBody');
          var printBody = document.getElementById('laporanPrintTableBody');
          if (!tbody || !printBody) return;

          tbody.innerHTML = '';
          printBody.innerHTML = '';

          if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-slate-400">Tidak ada laporan bulan ini.</td></tr>';
            printBody.innerHTML = '<tr><td colspan="5" class="py-4 text-center">Belum ada data laporan yang diunggah.</td></tr>';
            return;
          }

          list.forEach((r, i) => {
            var tgl = new Date(r.created_at).toISOString().split('T')[0];
            tbody.innerHTML += '<tr class="hover:bg-slate-50"><td class="py-3 px-3 text-center">' + (i + 1) + '</td><td class="py-3 px-3">' + r.periode + '</td><td class="py-3 px-4 font-black">' + r.jenis + '</td><td class="py-3 px-3">' + r.divisi + ' - ' + r.im + '</td><td class="py-3 px-3">' + r.petugas + '</td><td class="py-3 px-3">' + tgl + '</td><td class="py-3 px-4 text-center"><button onclick="exportLaporanToExcel(\'' + r.id + '\')" class="px-2 py-1 bg-emerald-100 text-emerald-800 rounded mr-2" title="Unduh File Excel"><i class="fa-solid fa-download"></i></button><button onclick="deleteLaporan(\'' + r.id + '\')" class="p-1 text-red-600"><i class="fa-solid fa-trash"></i></button></td></tr>';

            // Render tabel khusus print
            printBody.innerHTML += '<tr><td class="py-2 px-3 border border-black text-center">' + (i + 1) + '</td><td class="py-2 px-3 border border-black font-bold">' + r.divisi + ' ' + r.im + '</td><td class="py-2 px-3 border border-black">' + r.jenis + '</td><td class="py-2 px-3 border border-black">' + r.petugas + '</td><td class="py-2 px-3 border border-black text-center">' + tgl + '</td></tr>';
          });
        }

        window.dashboardChartMode = 'MONTH'; // 'MONTH' (Mulai Tgl 1) atau '7DAYS' (7 Hari Terakhir)

        function switchDashboardChartMode(mode) {
          window.dashboardChartMode = mode;
          loadDashboard();
        }

        function formatRpRingkas(num) {
          var n = Number(num) || 0;
          if (n >= 1000000) return 'Rp ' + (n / 1000000).toFixed(1) + ' Jt';
          if (n >= 100000) return 'Rp ' + Math.round(n / 1000) + ' Rb';
          return 'Rp ' + n.toLocaleString('id-ID');
        }

        async function loadDashboard() {
          if (!currentUser) return;
          try {
            var today = new Date();
            var yyyy = today.getFullYear();
            var mm = String(today.getMonth() + 1).padStart(2, '0');
            var dd = String(today.getDate()).padStart(2, '0');
            var todayStr = yyyy + '-' + mm + '-' + dd;

            // Bersihkan foto bukti > 30 hari di latar belakang
            var batas30Hari = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
            supaClient.from('orders').update({ bukti_foto: null }).not('bukti_foto', 'is', null).lt('tanggal', batas30Hari).then(() => { });

            var curMonth = yyyy + '-' + mm;
            var lastDay = new Date(yyyy, Number(mm), 0).getDate();
            var startDate = curMonth + '-01';
            var endDate = curMonth + '-' + String(lastDay).padStart(2, '0');
            var batasExp60 = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

            // Tarik semua data dashboard secara paralel & hemat kolom
            const [resClToday, resChecks, resPos, resSetoran, resHutang, resStokKritis, resExpired] = await Promise.all([
              supaClient.from('checklists').select('id').eq('tanggal', todayStr).eq('username', currentUser.username).limit(1),
              supaClient.from('checklists').select('created_at, tanggal, divisi, username, im, nilai_akhir, predikat, checklist_detail').gte('tanggal', startDate).lte('tanggal', endDate).order('created_at', { ascending: true }),
              supaClient.from('pos_transactions').select('created_at, unit_toko, total_bayar').eq('status', 'SELESAI').gte('created_at', startDate + 'T00:00:00').lte('created_at', endDate + 'T23:59:59'),
              supaClient.from('pos_shifts').select('id', { count: 'exact', head: true }).eq('status', 'CLOSED').eq('status_verifikasi', 'Menunggu'),
              supaClient.from('pembelian_faktur').select('id', { count: 'exact', head: true }).eq('status_bayar', 'Belum Lunas'),
              supaClient.from('master_barang').select('id', { count: 'exact', head: true }).lte('qty', 5),
              supaClient.from('kartu_stok').select('id', { count: 'exact', head: true }).not('expired_date', 'is', null).lte('expired_date', batasExp60)
            ]);

            var hasFilled = resClToday.data && resClToday.data.length > 0;
            var posList = resPos.data || [];

            // 1. Hitung Omzet POS (Hari Ini & Bulan Ini) + Map Harian (Banin vs Banat)
            var omzetToday = 0;
            var omzetMonth = 0;
            var posDailyMap = {};

            posList.forEach(trx => {
              var nom = Number(trx.total_bayar) || 0;
              omzetMonth += nom;
              var d = new Date(trx.created_at);
              var dKey = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
              if (dKey === todayStr) omzetToday += nom;

              if (!posDailyMap[dKey]) posDailyMap[dKey] = { banin: 0, banat: 0 };
              var uStr = String(trx.unit_toko || '').toLowerCase();
              if (uStr.includes('banat')) posDailyMap[dKey].banat += nom;
              else posDailyMap[dKey].banin += nom;
            });

            // 2. Deduplikasi & Filter Ceklis Aktif
            var latestCheckMap = {};
            (resChecks.data || []).forEach(c => {
              var key = String(c.username || '').toLowerCase() + '_' + String(c.divisi || '') + '_' + String(c.tanggal || '');
              latestCheckMap[key] = c;
            });
            const checks = Object.values(latestCheckMap).filter(c => typeof isExcusedChecklist === 'function' ? !isExcusedChecklist(c) : true);

            var sumBanin = 0, countBanin = 0, sumBanat = 0, countBanat = 0;
            checks.forEach(c => {
              var unitStr = String(c.im || '').toLowerCase();
              if (unitStr.includes('banin')) { sumBanin += Number(c.nilai_akhir || 0); countBanin++; }
              else if (unitStr.includes('banat')) { sumBanat += Number(c.nilai_akhir || 0); countBanat++; }
            });

            var avgBanin = countBanin > 0 ? (sumBanin / countBanin).toFixed(1) : 0;
            var avgBanat = countBanat > 0 ? (sumBanat / countBanat).toFixed(1) : 0;

            // 3. Susun Data Grafik (Gunakan null agar garis ceklis tidak terjun ke 0 saat belum ada laporan)
            var chartLabels = [];
            var posBaninData = [];
            var posBanatData = [];
            var checkBaninData = [];
            var checkBanatData = [];

            var currentDayNum = today.getDate();
            var startLoopDay = (window.dashboardChartMode === '7DAYS') ? Math.max(1, currentDayNum - 6) : 1;

            for (var dayNum = startLoopDay; dayNum <= currentDayNum; dayNum++) {
              var dateStr = curMonth + '-' + String(dayNum).padStart(2, '0');
              var dObj = new Date(yyyy, Number(mm) - 1, dayNum);
              chartLabels.push(dObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }));

              var pDay = posDailyMap[dateStr] || { banin: 0, banat: 0 };
              posBaninData.push(pDay.banin);
              posBanatData.push(pDay.banat);

              var dailyBanin = checks.filter(c => c.tanggal === dateStr && String(c.im || '').toLowerCase().includes('banin'));
              var dailyBanat = checks.filter(c => c.tanggal === dateStr && String(c.im || '').toLowerCase().includes('banat'));

              checkBaninData.push(dailyBanin.length > 0 ? Number((dailyBanin.reduce((s, c) => s + Number(c.nilai_akhir || 0), 0) / dailyBanin.length).toFixed(1)) : null);
              checkBanatData.push(dailyBanat.length > 0 ? Number((dailyBanat.reduce((s, c) => s + Number(c.nilai_akhir || 0), 0) / dailyBanat.length).toFixed(1)) : null);
            }

            renderDashboard({
              hasFilledToday: hasFilled,
              stats: {
                omzetToday, omzetMonth,
                stokKritis: resStokKritis.count || 0,
                setoranPending: resSetoran.count || 0,
                hutangPending: resHutang.count || 0,
                expiredPending: resExpired.count || 0,
                avgBanin, avgBanat, countBanin, countBanat
              },
              charts: { labels: chartLabels, posBanin: posBaninData, posBanat: posBanatData, checkBanin: checkBaninData, checkBanat: checkBanatData }
            });
          } catch (err) {
            console.error('Error loadDashboard:', err);
          }
        }

        function renderDashboard(res) {
          if (!currentUser) return;
          var roleStr = String(currentUser.role || '').toLowerCase();
          var isAdmin = isUserAdmin(currentUser);
          var isGudang = roleStr.includes('gudang');
          var isKeuangan = roleStr.includes('keuangan');
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          var waliPanel = document.getElementById('waliDashboardPanel');
          var tabDash = document.getElementById('tab-dashboard');

          if (isWali) {
            if (tabDash) {
              Array.from(tabDash.children).forEach(el => {
                el.style.display = (el.id === 'waliDashboardPanel') ? 'block' : 'none';
              });
            }
            if (document.getElementById('waliDashGreeting')) document.getElementById('waliDashGreeting').innerText = 'Ahlan wa Sahlan, ' + (currentUser.nama || 'Wali Santri');
            if (document.getElementById('waliDashSantriInfo')) document.getElementById('waliDashSantriInfo').innerText = 'Santri: ' + (currentUser.info_santri || currentUser.nama_santri || '-') + ' • Unit IM ' + (currentUser.im || 'Banin');
            return;
          } else {
            if (tabDash) {
              Array.from(tabDash.children).forEach(el => {
                if (el.id !== 'waliDashboardPanel' && el.id !== 'gudangDashboardPanel' && el.id !== 'dashboardQuickAlerts') el.style.display = '';
              });
            }
            if (waliPanel) waliPanel.style.display = 'none';
          }

          // 1. Banner Pengingat Ceklis Harian
          var reminderBanner = document.getElementById('dashboardDailyReminderBanner');
          if (isAdmin || isKepalaAdmin) {
            if (reminderBanner) reminderBanner.style.display = 'none';
          } else if (reminderBanner) {
            reminderBanner.style.display = 'flex';
            var iconEl = document.getElementById('reminderBannerIcon'), titleEl = document.getElementById('reminderBannerTitle'), descEl = document.getElementById('reminderBannerDesc'), btnEl = document.getElementById('reminderBannerActionBtn');
            if (res.hasFilledToday) {
              iconEl.className = 'w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-xl shrink-0 shadow-sm'; iconEl.innerHTML = '<i class="fa-solid fa-circle-check"></i>';
              titleEl.innerText = 'Ceklis Harian Selesai Terisi'; descEl.innerText = 'Terima kasih atas kedisiplinan Anda mengisi ceklis hari ini.';
              btnEl.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i><span>Riwayat Saya</span>'; btnEl.onclick = () => switchTab('data-history');
            } else {
              iconEl.className = 'w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center text-xl shrink-0 shadow-sm'; iconEl.innerHTML = '<i class="fa-solid fa-clock"></i>';
              titleEl.innerText = 'Anda Belum Mengisi Ceklis!'; descEl.innerText = 'Mohon lengkapi formulir ceklis operasional Anda hari ini.';
              btnEl.innerHTML = '<span>Isi Form Sekarang</span><i class="fa-solid fa-arrow-right"></i>'; btnEl.onclick = () => goToMyChecklist();
            }
          }

          // 2. Isi 4 Kartu KPI Modern
          if (document.getElementById('statPosToday')) document.getElementById('statPosToday').innerText = formatRpRingkas(res.stats.omzetToday);
          if (document.getElementById('statPosMonth')) document.getElementById('statPosMonth').innerText = 'Bulan ini: ' + formatRpRingkas(res.stats.omzetMonth);
          if (document.getElementById('statStokKritis')) document.getElementById('statStokKritis').innerText = res.stats.stokKritis + ' Item';
          if (document.getElementById('statKinerjaBanin')) document.getElementById('statKinerjaBanin').innerText = res.stats.avgBanin + '%';
          if (document.getElementById('statKinerjaBanat')) document.getElementById('statKinerjaBanat').innerText = res.stats.avgBanat + '%';
          if (document.getElementById('subCountBanin')) document.getElementById('subCountBanin').innerText = res.stats.countBanin + ' laporan aktif (sejak Tgl 1)';
          if (document.getElementById('subCountBanat')) document.getElementById('subCountBanat').innerText = res.stats.countBanat + ' laporan aktif (sejak Tgl 1)';

          // Khusus Kasir: Sembunyikan Omzet Global, Stok Kritis, & Grafik Omzet
          var isKasirUser = roleStr.includes('kasir') && !isAdmin && !isKepalaAdmin;
          var cardOmzet = document.getElementById('cardKpiOmzet');
          var cardStok = document.getElementById('cardKpiStok');
          var cardChartPos = document.getElementById('cardChartPos');
          var kpiGrid = document.getElementById('dashboardKpiGrid');
          var chartsGrid = document.getElementById('dashboardChartsGrid');

          if (cardOmzet) cardOmzet.style.display = isKasirUser ? 'none' : '';
          if (cardStok) cardStok.style.display = isKasirUser ? 'none' : '';
          if (cardChartPos) cardChartPos.style.display = isKasirUser ? 'none' : '';
          if (kpiGrid) kpiGrid.className = isKasirUser ? 'grid grid-cols-2 gap-3 sm:gap-4' : 'grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4';
          if (chartsGrid) chartsGrid.className = isKasirUser ? 'grid grid-cols-1 gap-4 sm:gap-6' : 'grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6';

          // 3. Panel Peringatan Cepat (Actionable Alerts)
          var alertsWrap = document.getElementById('dashboardQuickAlerts');
          var boxSetoran = document.getElementById('alertBoxSetoran');
          var boxHutang = document.getElementById('alertBoxHutang');
          var boxStok = document.getElementById('alertBoxStok');
          var showSetoran = (isKeuangan || isAdmin || isKepalaAdmin) && res.stats.setoranPending > 0;
          var showHutang = (isGudang || isAdmin || isKepalaAdmin) && res.stats.hutangPending > 0;
          var showStok = (isGudang || isAdmin || isKepalaAdmin) && res.stats.stokKritis > 0;
          

          if (document.getElementById('alertSetoranCount')) document.getElementById('alertSetoranCount').innerText = res.stats.setoranPending;
          if (document.getElementById('alertHutangCount')) document.getElementById('alertHutangCount').innerText = res.stats.hutangPending;
          if (document.getElementById('alertStokCount')) document.getElementById('alertStokCount').innerText = res.stats.stokKritis;

          if (boxSetoran) boxSetoran.style.display = showSetoran ? 'flex' : 'none';
          if (boxHutang) boxHutang.style.display = showHutang ? 'flex' : 'none';
          if (boxStok) boxStok.style.display = showStok ? 'flex' : 'none';
          if (alertsWrap) alertsWrap.style.display = (!isKasirUser && (showSetoran || showHutang || showStok || showExpired)) ? 'grid' : 'none';

          var boxExpired = document.getElementById('alertBoxExpired');
          var showExpired = (isGudang || isAdmin || isKepalaAdmin) && res.stats.expiredPending > 0;
          if (document.getElementById('alertExpiredCount')) document.getElementById('alertExpiredCount').innerText = res.stats.expiredPending;
          if (boxExpired) boxExpired.style.display = showExpired ? 'flex' : 'none';

          // 4. Judul Grafik + Tombol Mode (Mulai Tgl 1 vs 7 Hari)
          var isMonth = window.dashboardChartMode !== '7DAYS';
          var modeLabel = isMonth ? 'Mulai Tgl 1' : '7 Hari';
          var posTitleEl = document.getElementById('posChartTitle');
          if (posTitleEl) {
            posTitleEl.innerHTML = '<span><i class="fa-solid fa-chart-column text-emerald-500 mr-1.5"></i> Grafik Omzet POS (' + modeLabel + ')</span>';
          }
          var ceklisTitleEl = document.getElementById('ceklisChartTitle');
          if (ceklisTitleEl) {
            ceklisTitleEl.innerHTML = '<span><i class="fa-solid fa-chart-line text-emerald-500 mr-1.5"></i> Rata-Rata Disiplin Ceklis (' + modeLabel + ')</span>' +
              '<div class="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-black">' +
              '<button type="button" onclick="switchDashboardChartMode(\'MONTH\')" class="px-2 py-1 rounded-md transition ' + (isMonth ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600') + '">Mulai Tgl 1</button>' +
              '<button type="button" onclick="switchDashboardChartMode(\'7DAYS\')" class="px-2 py-1 rounded-md transition ' + (!isMonth ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600') + '">7 Hari</button>' +
              '</div>';
          }

          // 5. Render Chart.js (Omzet POS & Disiplin Ceklis tanpa drop ke 0)
          if (typeof Chart !== 'undefined') {
            var ctxPo = document.getElementById('poChartCanvas');
            if (ctxPo && !isKasirUser) {
              if (myPoChart) myPoChart.destroy();
              myPoChart = new Chart(ctxPo, {
                type: 'bar',
                data: {
                  labels: res.charts.labels,
                  datasets: [
                    { label: 'IM Banin (Rp)', data: res.charts.posBanin, backgroundColor: '#059669', borderRadius: 6 },
                    { label: 'IM Banat (Rp)', data: res.charts.posBanat, backgroundColor: '#e11d48', borderRadius: 6 }
                  ]
                },
                options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
              });
            }

            var ctxCeklis = document.getElementById('ceklisChartCanvas');
            if (ctxCeklis) {
              if (myCeklisChart) myCeklisChart.destroy();
              myCeklisChart = new Chart(ctxCeklis, {
                type: 'line',
                data: {
                  labels: res.charts.labels,
                  datasets: [
                    { label: 'IM Banin', data: res.charts.checkBanin, borderColor: '#059669', backgroundColor: '#059669', tension: 0.3, borderWidth: 3, spanGaps: true },
                    { label: 'IM Banat', data: res.charts.checkBanat, borderColor: '#e11d48', backgroundColor: '#e11d48', tension: 0.3, borderWidth: 3, spanGaps: true }
                  ]
                },
                options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } } }
              });
            }
          }

          // 6. Panel Tambahan per Role (Gudang, Keuangan, Admin)
          var myUnit = String(currentUser.im || 'Banin').toUpperCase();
          var existingKeuangan = document.getElementById('keuanganModernDashboard');
          if (existingKeuangan) existingKeuangan.remove();
          var existingAdmin = document.getElementById('kepalaAdminDashboard');
          if (existingAdmin) existingAdmin.remove();

          var mainSidebar = document.getElementById('mainSidebar');
          var mainContent = document.getElementById('mainContent');
          var gudangPanel = document.getElementById('gudangDashboardPanel');
          if (mainSidebar) mainSidebar.style.display = 'none';
          if (mainContent) mainContent.classList.remove('sm:ml-72');
          if (gudangPanel) gudangPanel.style.display = isGudang ? 'block' : 'none';

          if (isKeuangan && tabDash) {
            var keuHtml = '<div id="keuanganModernDashboard" class="space-y-4 mt-2 mb-6"><h3 class="text-xs font-black uppercase tracking-wider text-purple-700 flex items-center gap-2"><i class="fa-solid fa-wallet"></i> Pusat Operasional Keuangan IM ' + myUnit + '</h3><div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"><div onclick="switchTab(\'clhka-form\')" class="bg-gradient-to-br from-purple-800 to-purple-950 p-5 rounded-3xl border border-purple-700 shadow-lg hover:-translate-y-1 transition duration-300 cursor-pointer"><div class="w-12 h-12 rounded-2xl bg-purple-500/30 text-purple-200 flex items-center justify-center text-xl mb-4 border border-purple-500/40"><i class="fa-solid fa-file-invoice-dollar"></i></div><h4 class="text-sm font-black text-white">1. Form Ceklis</h4><p class="text-[10px] text-purple-200/70 mt-1">Buka form rekonsiliasi kasir & brankas harian.</p></div><div onclick="switchTab(\'data-history\')" class="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm hover:border-indigo-400 hover:-translate-y-1 transition duration-300 cursor-pointer"><div class="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl mb-4"><i class="fa-solid fa-clock-rotate-left"></i></div><h4 class="text-sm font-black text-slate-800">2. Riwayat Ceklis</h4><p class="text-[10px] text-slate-500 mt-1">Pantau histori form ceklis yang sudah disubmit.</p></div></div></div>';
            tabDash.insertAdjacentHTML('beforeend', keuHtml);
          }

          if ((isKepalaAdmin || isAdmin) && tabDash) {
            var adminHtml = '<div id="kepalaAdminDashboard" class="space-y-4 mt-6 mb-2 border-t border-slate-200 pt-6">' +
            '<div onclick="switchTab(\'user-management\')" class="bg-white p-4 rounded-3xl border-2 border-purple-300 hover:border-purple-600 transition cursor-pointer flex items-center gap-3.5"><div class="w-11 h-11 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid fa-users-gear"></i></div><div><h4 class="text-xs font-black text-slate-800">Kelola Karyawan (Staf)</h4><p class="text-[10px] text-slate-500 mt-0.5">Tambah akun Gudang Pusat (DC), Kasir, & atur role.</p></div></div>' +  
            '<h3 class="text-xs font-black uppercase tracking-wider text-amber-700 flex items-center gap-2"><i class="fa-solid fa-list-check"></i> Kelola Indikator Ceklis & Evaluasi Divisi (Khusus Admin)</h3>' +
              '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">' +
              '<div onclick="switchTab(\'clhk-form\')" class="bg-white p-4 rounded-3xl border-2 border-amber-200 hover:border-amber-500 transition cursor-pointer flex items-center gap-3.5"><div class="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid fa-cash-register"></i></div><div><h4 class="text-xs font-black text-slate-800">Kelola CLHK (Kasir)</h4><p class="text-[10px] text-slate-500 mt-0.5">Tambah, edit, & hapus indikator ceklis Kasir.</p></div></div>' +
              '<div onclick="switchTab(\'clhg-form\')" class="bg-white p-4 rounded-3xl border-2 border-blue-200 hover:border-blue-500 transition cursor-pointer flex items-center gap-3.5"><div class="w-11 h-11 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid fa-warehouse"></i></div><div><h4 class="text-xs font-black text-slate-800">Kelola CLHG (Gudang)</h4><p class="text-[10px] text-slate-500 mt-0.5">Tambah, edit, & hapus indikator ceklis Gudang.</p></div></div>' +
              '<div onclick="switchTab(\'clhka-form\')" class="bg-white p-4 rounded-3xl border-2 border-purple-200 hover:border-purple-500 transition cursor-pointer flex items-center gap-3.5"><div class="w-11 h-11 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid fa-file-invoice-dollar"></i></div><div><h4 class="text-xs font-black text-slate-800">Kelola CLHKA (Keu)</h4><p class="text-[10px] text-slate-500 mt-0.5">Tambah, edit, & hapus indikator Keuangan.</p></div></div>' +
              '<div onclick="switchTab(\'clhp-form\')" class="bg-white p-4 rounded-3xl border-2 border-rose-200 hover:border-rose-500 transition cursor-pointer flex items-center gap-3.5"><div class="w-11 h-11 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid fa-scissors"></i></div><div><h4 class="text-xs font-black text-slate-800">Kelola CLHP (Permak)</h4><p class="text-[10px] text-slate-500 mt-0.5">Tambah, edit, & hapus indikator Permak.</p></div></div>' +
              '<div onclick="switchTab(\'clhdp-form\')" class="bg-white p-4 rounded-3xl border-2 border-sky-200 hover:border-sky-500 transition cursor-pointer flex items-center gap-3.5"><div class="w-11 h-11 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid fa-truck-fast"></i></div><div><h4 class="text-xs font-black text-slate-800">Kelola CLHDP (Driver)</h4><p class="text-[10px] text-slate-500 mt-0.5">Tambah, edit, & hapus indikator Driver.</p></div></div>' +
              '<div onclick="switchTab(\'monthly-raport\')" class="bg-white p-4 rounded-3xl border-2 border-emerald-200 hover:border-emerald-500 transition cursor-pointer flex items-center gap-3.5"><div class="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-lg shrink-0"><i class="fa-solid fa-award"></i></div><div><h4 class="text-xs font-black text-slate-800">Raport & Evaluasi</h4><p class="text-[10px] text-slate-500 mt-0.5">Pantau ranking bulanan & nilai seluruh divisi.</p></div></div>' +
              '</div></div>';
            tabDash.insertAdjacentHTML('beforeend', adminHtml);
          }
        }

        function goToAdminReport(tipeDivisi) { var selectType = document.getElementById('raportType'); if (selectType && selectType.value !== tipeDivisi) { selectType.value = tipeDivisi; window.isRaportLoaded = false; } switchTab('monthly-raport'); }

        // ==========================================
        // MASTER BARANG
        // ==========================================
        window.selectedMasterItemIds = []; window.masterCurrentPage = 1; window.masterItemsPerPage = 100; window.filteredMasterItems = [];

        // === FUNGSI PENARIKAN DATA MASSAL (BYPASS LIMIT 1000 SUPABASE) ===
        async function fetchAllMasterBarang() {
          let allData = [];
          let limit = 1000;
          let start = 0;
          let hasMore = true;

          while (hasMore) {
            // Tarik data secara bertahap (0-999, 1000-1999, dst)
            const { data, error } = await supaClient.from('master_barang').select('*').order('nama', { ascending: true }).range(start, start + limit - 1);
            if (error) throw error;

            allData = allData.concat(data); // Gabungkan data

            if (data.length < limit) {
              hasMore = false; // Berhenti jika tarikan terakhir kurang dari 1000
            } else {
              start += limit; // Lanjut ke 1000 berikutnya
            }
          }
          return allData;
        }

        async function loadMasterBarangAutocompleteData() {
          try {
            if (window.isMasterLoaded && cachedMasterBarang.length > 0) {
              onOrderStoreChange();
              return;
            }
            cachedMasterBarang = await fetchAllMasterBarang();
            window.isMasterLoaded = true; // Kunci agar tidak download 2x
            onOrderStoreChange();
          } catch (err) { console.error(err); }
        }

        async function loadMasterBarang(forceRefresh) {
          if (forceRefresh === false && window.isMasterLoaded) { filterAndRenderMasterBarang(); return; }
          var tbody = document.getElementById('masterBarangTableBody');
          if (tbody) tbody.innerHTML = '<tr><td colspan="11" class="py-10 text-center text-emerald-600 font-bold"><i class="fa-solid fa-circle-notch fa-spin text-3xl mb-3 block"></i>Menarik seluruh data katalog barang...</td></tr>';
          try {
            // Gunakan fungsi bypass limit di sini
            cachedMasterBarang = await fetchAllMasterBarang();
            window.isMasterLoaded = true;
            buildMasterDatalists(cachedMasterBarang);
            filterAndRenderMasterBarang();
          } catch (err) {
            if (tbody) tbody.innerHTML = '<tr><td colspan="11" class="py-6 text-center text-red-500 font-bold">Koneksi gagal: ' + err.message + '</td></tr>';
          }
        }

        function buildMasterDatalists(items) {
          var itemDl = document.getElementById('itemMasterDatalist'), bcDl = document.getElementById('barcodeMasterDatalist'), supDl = document.getElementById('supplierMasterDatalist');
          if (!itemDl || !bcDl || !supDl) return;
          var itemHtml = '', bcHtml = '', supHtml = '', uniqueSuppliers = {};
          items.forEach(it => {
            itemHtml += '<option value="' + it.nama + '"></option>';
            if (it.barcode) bcHtml += '<option value="' + it.barcode + '"></option>';
            if (it.supplier && !uniqueSuppliers[it.supplier]) { uniqueSuppliers[it.supplier] = true; supHtml += '<option value="' + it.supplier + '"></option>'; }
          });
          itemDl.innerHTML = itemHtml; bcDl.innerHTML = bcHtml; supDl.innerHTML = supHtml;
        }

        function handleItemSelection(cb) { if (cb.checked) { if (!window.selectedMasterItemIds.includes(cb.value)) window.selectedMasterItemIds.push(cb.value); } else { var idx = window.selectedMasterItemIds.indexOf(cb.value); if (idx !== -1) window.selectedMasterItemIds.splice(idx, 1); } }
        function toggleSelectAllItems(masterCb) { document.querySelectorAll('.item-select-checkbox').forEach(cb => { cb.checked = masterCb.checked; handleItemSelection(cb); }); }

        // Fungsi pendeteksi kunci unit otomatis untuk Kasir, Gudang, Keuangan, & Wali Santri
        function getUserLockedUnit(u) {
          if (!u) return null;
          var roleStr = String(u.role || '').toLowerCase();
          var unameStr = String(u.username || '').toLowerCase();
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          // Kepala Toko, Kepala Administrasi, Admin, dan Driver Purchasing bebas melihat Semua Unit
          if (isUserAdmin(u) || isKepalaAdmin || roleStr.includes('driver')) return null;

          if (roleStr.includes('banat') || unameStr.includes('banat')) return 'Banat';
          if (roleStr.includes('banin') || unameStr.includes('banin')) return 'Banin';
          return u.im || 'Banin';
        }

        // FUNGSI BARU: PREVIEW & CUCI FILE ZAHIR LANGSUNG DI TABEL
        async function processPreviewZahir(e) {
          var files = e.target.files;
          if (!files || files.length === 0) {
            document.getElementById('filterItemIM').value = 'ALL';
            filterAndRenderMasterBarang();
            return;
          }
          showLoading('Membaca & Merapikan File Zahir...');
          try {
            var allData = [];
            for (var i = 0; i < files.length; i++) {
              var aoa = await readExcelFileAOA(files[i]);
              var parsed = parseZahirExcelAOA(aoa);
              allData = allData.concat(parsed);
            }
            
            // Deduplikasi (Gabung Harga Beli & Jual otomatis jika namanya sama)
            var mergedList = [];
            allData.forEach(r => {
              var match = null;
              if (r.barcode) match = mergedList.find(b => String(b.barcode).toLowerCase() === String(r.barcode).toLowerCase());
              if (!match) match = mergedList.find(b => String(b.nama).toLowerCase().trim() === String(r.nama).toLowerCase().trim());

              if (match) {
                if (r.harga_beli > 0) match.harga_beli = r.harga_beli;
                if (r.harga_jual > 0) match.harga_jual = r.harga_jual;
                if (r.qty > 0) match.qty = r.qty;
                if (r.barcode && !match.barcode) match.barcode = r.barcode;
              } else {
                mergedList.push(r);
              }
            });

            // Tampilkan langsung ke tabel tanpa menyentuh Database!
            window.filteredMasterItems = mergedList;
            window.masterCurrentPage = 1;
            renderMasterBarangPage();
            
            hideLoading();
            showToast('Berhasil merapikan ' + mergedList.length + ' baris dari file Zahir!', 'success');
            e.target.value = ''; // Reset input agar bisa pilih file lagi nanti
          } catch (err) {
            hideLoading();
            showToast('Gagal memproses file: ' + err.message, 'error');
            document.getElementById('filterItemIM').value = 'ALL';
            filterAndRenderMasterBarang();
          }
        }

        function filterAndRenderMasterBarang() {
          var searchEl = document.getElementById('filterItemSearch');
          var q = searchEl ? searchEl.value.trim().toLowerCase() : '';
          var selIM = document.getElementById('filterItemIM');
          var katEl = document.getElementById('filterItemCategory');
          var kat = katEl ? katEl.value : 'ALL';
          var sortEl = document.getElementById('filterItemSort');
          var sortBy = sortEl ? sortEl.value : 'nama_asc';

          // 1. Kunci Unit Otomatis untuk Kasir
          var lockedUnit = null;
          if (typeof getUserLockedUnit === 'function' && typeof currentUser !== 'undefined') {
            lockedUnit = getUserLockedUnit(currentUser);
          }
          
          var isRoleKasir = false;
          if (typeof currentUser !== 'undefined' && currentUser && currentUser.role) {
            var roleStr = String(currentUser.role).toLowerCase();
            isRoleKasir = roleStr.includes('kasir') && !roleStr.includes('admin') && !roleStr.includes('gudang');
          }
          
          if (lockedUnit && selIM && isRoleKasir) {
            selIM.value = lockedUnit;
            selIM.disabled = true;
            if (selIM.parentElement) selIM.parentElement.style.display = 'none'; 
          } else if (selIM) {
            selIM.disabled = false;
            if (selIM.parentElement) selIM.parentElement.style.display = ''; 
          }

          var imFilter = (selIM && !selIM.disabled) ? selIM.value : (lockedUnit ? lockedUnit : 'ALL');
          // Jika user memilih Filter File Zahir, hentikan filter database dan buka pencarian file
        if (imFilter === 'PREVIEW_ZAHIR') {
        document.getElementById('previewZahirInput').click();
        return; 
      }  
          // 2. Proses Penyaringan (Filtering)
          var dataSumber = (typeof cachedMasterBarang !== 'undefined' && cachedMasterBarang) ? cachedMasterBarang : [];
          
          window.filteredMasterItems = dataSumber.filter(it => {
            // Sembunyikan barang Banned/Discontinue khusus dari pandangan Kasir
            if (isRoleKasir && typeof getItemSpecialStamp === 'function' && getItemSpecialStamp(it) !== '') return false;

            var itemIM = String(it.im || 'Banin').trim().toLowerCase();
            
            var matchIM = true;
            if (imFilter === 'BEDA_HARGA') {
              var kembaran = dataSumber.find(x => {
                var isBedaToko = String(x.im || 'Banin').toLowerCase().trim() !== itemIM;
                var isBarcodeValid = it.barcode && String(it.barcode).trim() !== '' && it.barcode !== '-';
                
                var isBarcodeSama = false;
                if (isBarcodeValid && x.barcode) {
                  isBarcodeSama = String(x.barcode).toLowerCase().trim() === String(it.barcode).toLowerCase().trim();
                }
                var isNamaSama = String(x.nama || '').toLowerCase().trim() === String(it.nama || '').toLowerCase().trim();
                
                return isBedaToko && (isBarcodeSama || isNamaSama);
              });

              if (kembaran) {
                var hargaKu = Number(it.harga_jual || it.hargaJual || 0);
                var hargaDia = Number(kembaran.harga_jual || kembaran.hargaJual || 0);
                matchIM = (hargaKu !== hargaDia);
              } else {
                matchIM = false; 
              }
            } else if (imFilter !== 'ALL') {
              matchIM = itemIM.includes(String(imFilter).toLowerCase());
            }

            var itemKat = String(it.kategori || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        var targetKat = String(kat).toLowerCase().replace(/[^a-z0-9]/g, '');
        var matchKat = (kat === 'ALL') || (itemKat === targetKat) || (targetKat === 'pembersih' && (itemKat.includes('pembersih') || itemKat.includes('sabun')));
            
            var matchQ = true;
            if (q) matchQ = String(it.nama || '').toLowerCase().includes(q) || String(it.barcode || '').toLowerCase().includes(q) || String(it.supplier || '').toLowerCase().includes(q);
            
            return matchIM && matchKat && matchQ;
          });

          // 3. Pengurutan (Sorting)
          window.filteredMasterItems.sort((a, b) => {
            if (sortBy === 'nama_asc') return String(a.nama).localeCompare(String(b.nama));
            if (sortBy === 'nama_desc') return String(b.nama).localeCompare(String(a.nama));
            if (sortBy === 'stok_asc') return (a.qty || 0) - (b.qty || 0);
            if (sortBy === 'stok_desc') return (b.qty || 0) - (a.qty || 0);
            if (sortBy === 'harga_asc') return (a.harga_jual || a.hargaJual || 0) - (b.harga_jual || b.hargaJual || 0);
            if (sortBy === 'harga_desc') return (b.harga_jual || b.hargaJual || 0) - (a.harga_jual || a.hargaJual || 0);
            return 0;
          });

          window.masterCurrentPage = 1; 
          if (typeof renderMasterBarangPage === 'function') renderMasterBarangPage();
        }

        function cekBedaHargaKlik() {
          // Menyuruh dropdown 'filterItemIM' berubah secara paksa meskipun sudah tidak ada di opsinya,
          // lalu memanggil fungsi render tabel.
          var dropdownIM = document.getElementById('filterItemIM');
          if(dropdownIM) {
              // Kita "suntik" pilihan ini sementara agar sistem memfilternya
              dropdownIM.value = 'BEDA_HARGA'; 
              filterAndRenderMasterBarang();
              
              // Kembalikan dropdown tampilannya ke "Semua Toko" setelah dipencet
              setTimeout(() => { dropdownIM.value = 'ALL'; }, 500); 
          }
        }

        function changeMasterPage(delta) {
          var maxPage = Math.ceil(window.filteredMasterItems.length / window.masterItemsPerPage);
          var newPage = window.masterCurrentPage + delta;
          if (newPage >= 1 && newPage <= maxPage) { window.masterCurrentPage = newPage; renderMasterBarangPage(); }
        }

        function renderMasterBarangPage() {
          var tbody = document.getElementById('masterBarangTableBody'); if (!tbody) return;

          // Deteksi apakah yang login adalah Kasir
          var isRoleKasir = currentUser && String(currentUser.role || '').toLowerCase().includes('kasir') && !isUserAdmin(currentUser);
          var colCount = isRoleKasir ? 7 : 11;

          // Sembunyikan otomatis judul kolom (Header): Unit (ke-6), Stok (ke-7), Supplier (ke-8), & Hrg Beli (ke-9) khusus Kasir
          var tableEl = tbody.closest('table');
          if (tableEl) {
            tableEl.className = isRoleKasir ? 'w-full text-left text-[11px] sm:text-xs min-w-[550px]' : 'w-full text-left text-[11px] sm:text-xs min-w-[850px]';
            var ths = tableEl.querySelectorAll('thead tr th');
            if (ths.length === 11) {
              [5, 6, 7, 8].forEach(idx => {
                ths[idx].style.display = isRoleKasir ? 'none' : '';
              });
            }
          }

          // Sesuaikan placeholder pencarian untuk Kasir (tanpa kata supplier)
          var searchInp = document.getElementById('filterItemSearch');
          if (searchInp) {
            searchInp.placeholder = isRoleKasir ? 'Cari nama barang atau barcode...' : 'Cari nama barang, barcode, supplier...';
          }

          var totalItems = window.filteredMasterItems.length;
          if (totalItems === 0) { 
            tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="py-8 text-center text-slate-400">Tidak ada data barang.</td></tr>'; 
            return; 
          }

          var startIndex = (window.masterCurrentPage - 1) * window.masterItemsPerPage;
          var endIndex = startIndex + window.masterItemsPerPage;
          var itemsToRender = window.filteredMasterItems.slice(startIndex, endIndex);

          var html = '';

          itemsToRender.forEach((it, i) => {
            var isChecked = window.selectedMasterItemIds.includes(it.id) ? 'checked' : '';
            var actualIndex = startIndex + i + 1;
            var safeIt = JSON.stringify(it).replace(/'/g, "&apos;");

            var btnCetak = '<button type="button" onclick=\'printSingleShelfLabel(' + safeIt + ')\' class="p-1.5 text-amber-600 hover:text-amber-700" title="Cetak Label"><i class="fa-solid fa-tag"></i></button>';
            var btnKartu = (!isRoleKasir) ? '<button type="button" onclick="bukaKartuStok(\'' + (it.barcode || '-') + '\', \'' + String(it.nama).replace(/'/g, "\\'") + '\', \'' + (it.im || 'Banin') + '\')" class="p-1.5 text-indigo-600 hover:text-indigo-800" title="Kartu Stok"><i class="fa-solid fa-clock-rotate-left"></i></button>' : '';
            var btnEdit = (!isRoleKasir) ? '<button type="button" onclick=\'openEditItemModal(' + safeIt + ')\' class="p-1.5 text-blue-600 hover:text-blue-800" title="Edit Barang"><i class="fa-solid fa-pen-to-square"></i></button>' : '';
            var btnHapus = (!isRoleKasir) ? '<button type="button" onclick="promptDeleteMasterItem(\'' + it.id + '\', \'' + String(it.nama).replace(/'/g, "\\'") + '\')" class="p-1.5 text-rose-600 hover:text-rose-800" title="Hapus Barang"><i class="fa-solid fa-trash"></i></button>' : '';

            var extraColsNonKasir = isRoleKasir ? '' : (
              '<td class="py-3 px-2 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-bold ' + (it.im === 'Banin' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800') + '">' + (it.im || 'Banin') + '</span></td>' +
              '<td class="py-3 px-3 text-center font-black ' + (it.qty <= 5 ? 'text-rose-600' : 'text-slate-800') + '">' + it.qty + '</td>' +
              '<td class="py-3 px-4 text-slate-600">' + (it.supplier || '-') + '</td>' +
              '<td class="py-3 px-3 text-right font-mono text-slate-600">Rp ' + Number(it.harga_beli || it.hargaBeli || 0).toLocaleString('id-ID') + '</td>'
            );

            // ==========================================
            // LABEL MERAH JIKA BEDA HARGA
            // ==========================================
            var priceWarning = '';
            if (cachedMasterBarang) {
              var validBarcode = it.barcode && it.barcode.trim() !== '' && it.barcode !== '-';
              var otherItem = cachedMasterBarang.find(x => 
                x.id !== it.id && 
                ( (validBarcode && x.barcode === it.barcode) || (!validBarcode && String(x.nama).toLowerCase().trim() === String(it.nama).toLowerCase().trim()) ) && 
                String(x.im).toLowerCase() !== String(it.im).toLowerCase()
              );

              if (otherItem && Number(otherItem.harga_jual || otherItem.hargaJual || 0) !== Number(it.harga_jual || it.hargaJual || 0)) {
                var otherUnitName = String(otherItem.im || 'Banin').toUpperCase();
                var otherPrice = Number(otherItem.harga_jual || otherItem.hargaJual || 0).toLocaleString('id-ID');
                priceWarning = '<div class="mt-1 text-[9px] font-black text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded shadow-sm inline-block"><i class="fa-solid fa-triangle-exclamation mr-1 animate-pulse"></i>' + otherUnitName + ': Rp ' + otherPrice + '</div>';
              }
            }
            
            var trClass = (priceWarning !== '') ? 'bg-rose-50/40 hover:bg-rose-100 transition' : 'hover:bg-slate-50 transition';
            // ==========================================

            html += '<tr class="' + trClass + '">' +
              '<td class="py-3 px-3 text-center"><input type="checkbox" value="' + it.id + '" onchange="handleItemSelection(this)" class="item-select-checkbox w-4 h-4 rounded text-emerald-600" ' + isChecked + '></td>' +
              '<td class="py-3 px-2 text-center font-bold text-slate-400">' + actualIndex + '</td>' +
              '<td class="py-3 px-3 font-mono font-semibold text-slate-600">' + (it.barcode || '-') + '</td>' +
              '<td class="py-3 px-4 font-bold text-slate-800">' + it.nama + '</td>' +
              '<td class="py-3 px-3"><span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">' + it.kategori + '</span></td>' +
              extraColsNonKasir +
              '<td class="py-3 px-3 text-right">' + 
                '<div class="font-mono font-black text-emerald-700">Rp ' + Number(it.harga_jual || it.hargaJual || 0).toLocaleString('id-ID') + '</div>' + 
                priceWarning + 
              '</td>' +
              '<td class="py-3 px-3 text-center"><div class="flex items-center justify-center gap-1.5">' +
              btnCetak + btnEdit + btnHapus + btnKartu + 
              '</div></td></tr>';
          });

          var totalPages = Math.ceil(totalItems / window.masterItemsPerPage);
          if (totalPages > 1) {
            var pageOptions = '';
            for (var p = 1; p <= totalPages; p++) {
              pageOptions += '<option value="' + p + '" ' + (p === window.masterCurrentPage ? 'selected' : '') + '>Hal ' + p + '</option>';
            }

            html += '<tr><td colspan="' + colCount + '" class="py-3 bg-white sticky left-0 border-t"><div class="flex items-center justify-between px-4">' +
              '<span class="text-[11px] font-bold text-slate-500">Tampil ' + (startIndex + 1) + '-' + Math.min(endIndex, totalItems) + ' dari total ' + totalItems + '</span>' +
              '<div class="flex items-center gap-2">' +
              '<button type="button" onclick="changeMasterPage(-1)" class="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg text-[11px] font-black transition disabled:opacity-40" ' + (window.masterCurrentPage === 1 ? 'disabled' : '') + '><i class="fa-solid fa-chevron-left mr-1"></i> Prev</button>' +
              '<select onchange="goToMasterPage(this.value)" class="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-1.5 rounded-lg outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer">' + pageOptions + '</select>' +
              '<span class="text-xs font-bold text-slate-500">/ ' + totalPages + '</span>' +
              '<button type="button" onclick="changeMasterPage(1)" class="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg text-[11px] font-black transition disabled:opacity-40" ' + (window.masterCurrentPage === totalPages ? 'disabled' : '') + '>Next <i class="fa-solid fa-chevron-right ml-1"></i></button>' +
              '</div></div></td></tr>';
          }
          tbody.innerHTML = html;
        }

        // Fungsi Pelompat Halaman Master Barang
        function goToMasterPage(page) {
          var newPage = parseInt(page);
          var maxPage = Math.ceil(window.filteredMasterItems.length / window.masterItemsPerPage);
          if (newPage >= 1 && newPage <= maxPage) {
            window.masterCurrentPage = newPage;
            renderMasterBarangPage();
          }
        }

        // Fungsi Tambahan untuk Hapus Semua Barang
        function promptDeleteAllMasterItems() {
          if (cachedMasterBarang.length === 0) return showToast('Tidak ada data barang untuk dihapus.', 'info');
          if (confirm('PERINGATAN KERAS!\n\nAnda akan MENGHAPUS SEMUA data master barang (' + cachedMasterBarang.length + ' item) secara permanen dari database.\n\nYakin ingin melanjutkan?')) {
            executeDeleteAllMasterItems();
          }
        }

        async function executeDeleteAllMasterItems() {
          showLoading('Menghapus seluruh data master barang...');
          try {
            // Hapus massal dengan mencocokkan UUID kosong (Paling aman untuk Supabase)
            const { error } = await supaClient.from('master_barang').delete().neq('id', '00000000-0000-0000-0000-000000000000');

            hideLoading();
            if (error) throw error;

            showToast('Semua data master barang berhasil dikosongkan!', 'success');
            loadMasterBarang(true);
          } catch (err) {
            hideLoading();
            showToast('Gagal menghapus semua: ' + err.message, 'error');
          }
        }

        function openItemFormModal() {
          document.getElementById('itemFormId').value = ''; document.getElementById('itemFormBarcode').value = ''; document.getElementById('itemFormNama').value = ''; document.getElementById('itemFormKategori').value = 'Makanan'; document.getElementById('itemFormIM').value = currentUser ? (currentUser.im || 'Banin') : 'Banin'; document.getElementById('itemFormQty').value = '0'; document.getElementById('itemFormHargaBeli').value = '0'; document.getElementById('itemFormHargaJual').value = '0'; document.getElementById('itemFormGambar').value = ''; document.getElementById('itemFormGambar').value = ''; document.getElementById('itemFormModalTitle').innerText = 'Tambah Barang Baru';
          openModal('itemFormModal');
          if (document.getElementById('itemFormMinGrosir')) document.getElementById('itemFormMinGrosir').value = '0';
          if (document.getElementById('itemFormHargaGrosir')) document.getElementById('itemFormHargaGrosir').value = '0';
          if (document.getElementById('itemFormLokasiRak')) document.getElementById('itemFormLokasiRak').value = item ? (item.lokasi_rak || '') : '';
          if (document.getElementById('itemFormIsiDus')) document.getElementById('itemFormIsiDus').value = item ? (item.isi_per_dus || 1) : 1;
        }

        function openEditItemModal(it) {
          document.getElementById('itemFormId').value = it.id; document.getElementById('itemFormBarcode').value = it.barcode || ''; document.getElementById('itemFormNama').value = it.nama; document.getElementById('itemFormKategori').value = it.kategori || 'Makanan'; document.getElementById('itemFormIM').value = it.im || 'Banin'; document.getElementById('itemFormQty').value = it.qty || 0; document.getElementById('itemFormHargaBeli').value = it.harga_beli || it.hargaBeli || 0; document.getElementById('itemFormHargaJual').value = it.harga_jual || it.hargaJual || 0; document.getElementById('itemFormGambar').value = it.gambar || ''; document.getElementById('itemFormModalTitle').innerText = 'Edit Data Barang';
          openModal('itemFormModal');
        }

        async function submitItemForm(e) {
          e.preventDefault();
          var id = document.getElementById('itemFormId').value.trim() || null;
          var payload = {
            barcode: document.getElementById('itemFormBarcode').value.trim(),
            nama: document.getElementById('itemFormNama').value.trim(),
            kategori: document.getElementById('itemFormKategori').value,
            im: document.getElementById('itemFormIM').value,
            qty: Number(document.getElementById('itemFormQty').value) || 0,
            harga_beli: Number(document.getElementById('itemFormHargaBeli').value) || 0,
            harga_jual: Number(document.getElementById('itemFormHargaJual').value) || 0,
            supplier: document.getElementById('itemFormSupplier').value.trim(),
            gambar: document.getElementById('itemFormGambar').value.trim(),
            min_qty_grosir: Number(document.getElementById('itemFormMinGrosir') ? document.getElementById('itemFormMinGrosir').value : 0) || 0,
            harga_grosir: Number(document.getElementById('itemFormHargaGrosir') ? document.getElementById('itemFormHargaGrosir').value : 0) || 0,
            lokasi_rak: (document.getElementById('itemFormLokasiRak')?.value || '').trim().toUpperCase(),
            isi_per_dus: Math.max(1, parseInt(document.getElementById('itemFormIsiDus')?.value, 10) || 1),
          };

          showLoading('Menyimpan data barang...');
          try {
            let err;
            if (id) { const res = await supaClient.from('master_barang').update(payload).eq('id', id); err = res.error; }
            else { const res = await supaClient.from('master_barang').insert([payload]); err = res.error; }
            hideLoading();
            if (err) throw err;
            showToast('Barang tersimpan!', 'success');
            recordSystemLog(id ? 'EDIT BARANG' : 'TAMBAH BARANG', 'Menyimpan data barang: ' + payload.nama + ' (Harga Jual: Rp' + payload.harga_jual + ')'); // <--- TAMBAHKAN BARIS INI; closeModal('itemFormModal'); loadMasterBarang(true);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        function promptDeleteMasterItem(id, nama) { pendingDeleteItem = { id: id, nama: nama }; document.getElementById('itemDeleteConfirmPreview').innerText = nama; openModal('itemDeleteConfirmModal'); }

        async function executeDeleteMasterItem() {
          if (!pendingDeleteItem) return;
          showLoading('Menghapus barang dari sistem...');
          try {
            const { error } = await supaClient.from('master_barang').delete().eq('id', pendingDeleteItem.id);
            hideLoading();
            if (error) throw error;
            closeModal('itemDeleteConfirmModal');
            showToast('Barang berhasil dihapus!', 'success');
            recordSystemLog('HAPUS BARANG MASTER', 'Menghapus barang: ' + pendingDeleteItem.nama); // <--- TAMBAHKAN BARIS INI
            loadMasterBarang(true); // Muat ulang tabel master barang
          } catch (err) {
            hideLoading();
            showToast('Gagal menghapus: ' + err.message, 'error');
          }
        }

        // === FITUR IMPORT BARANG DARI EXCEL ===
        function openImportBarangModal() {
          var form = document.getElementById('importBarangForm');
          if (form) form.reset(); 
          
          var lbl1 = document.getElementById('importBeliFileName');
          if (lbl1) lbl1.innerHTML = '<i class="fa-solid fa-upload mr-1"></i> Klik Pilih File 1 (Zahir Beli)';
          
          var lbl2 = document.getElementById('importJualFileName');
          if (lbl2) lbl2.innerHTML = '<i class="fa-solid fa-upload mr-1"></i> Klik Pilih File 2 (Zahir Jual)';

          var lbl3 = document.getElementById('importStandarFileName');
          if (lbl3) lbl3.innerText = 'Klik Pilih Excel Standar';
          
          openModal('importBarangModal');
        }

        function getFuzzyValue(row, baseIndex) {
          if (baseIndex < 0) return '';
          if (row[baseIndex] !== undefined && String(row[baseIndex]).trim() !== '') return String(row[baseIndex]).trim();
          for (var offset of [1, -1, 2, -2]) {
            var checkIdx = baseIndex + offset;
            if (checkIdx >= 0 && checkIdx < row.length) {
              if (row[checkIdx] !== undefined && String(row[checkIdx]).trim() !== '') return String(row[checkIdx]).trim();
            }
          }
          return '';
        }

        function readExcelFileAOA(file) {
          return new Promise((resolve, reject) => {
            var r = new FileReader();
            r.onload = function (e) {
              try {
                var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
                var aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
                resolve(aoa);
              } catch (err) { reject(err); }
            };
            r.onerror = reject;
            r.readAsArrayBuffer(file);
          });
        }

        function parseZahirExcelAOA(aoa) {
          var idxKode = -1, idxNama = -1, idxKat = -1, idxStok = -1, idxBeli = -1, idxJual = -1, idxSup = -1, idxGbr = -1;
          var headerRowIdx = -1;

          // 1. Cari baris pertama yang merupakan Header Kolom Utama
          for (var i = 0; i < aoa.length; i++) {
            var row = aoa[i];
            if (!row || !row.length) continue;
            
            var rowStr = JSON.stringify(row).toLowerCase();
            if ((rowStr.includes('kode') || rowStr.includes('barcode') || rowStr.includes('sku')) &&
                (rowStr.includes('nama') || rowStr.includes('deskripsi'))) {
              headerRowIdx = i;
              for (var j = 0; j < row.length; j++) {
                var val = String(row[j] || '').toLowerCase().trim();
                if (val.includes('kode') || val.includes('barcode') || val.includes('sku')) idxKode = j;
                else if (val.includes('nama') || val.includes('deskripsi')) idxNama = j;
                else if (val === 'kategori' || val === 'kelompok') idxKat = j;
                else if (val.includes('tersedia') || val.includes('stok') || val.includes('qty')) idxStok = j;
                else if (val.includes('harga satuan') || val.includes('harga beli') || val.includes('hpp')) idxBeli = j;
                else if (val.includes('harga jual')) idxJual = j;
                else if (val.includes('pemasok') || val.includes('supplier')) idxSup = j;
                else if (val.includes('gambar') || val.includes('image')) idxGbr = j;
              }
              break; 
            }
          }

          if (headerRowIdx === -1) return [];

          var results = [];
          var currentKategori = "Lainnya"; 

          for (var i = headerRowIdx + 1; i < aoa.length; i++) {
            var row = aoa[i];
            if (!row || row.length === 0) continue;

            var barcode = getFuzzyValue(row, idxKode);
            var nama = getFuzzyValue(row, idxNama);

            // 2. DETEKSI KATEGORI PINTAR
            if (!barcode && !nama) {
              // Filter sangat ketat: Buang jam (misal 16:29), tanggal (September), IDR, dll.
              var possibleText = row.find(x => {
                if (!x || typeof x !== 'string') return false;
                var str = String(x).trim();
                if (str.length < 3 || str.length > 30) return false;
                if (str.toLowerCase() === 'idr' || str.toLowerCase() === 'pcs') return false;
                // Blokir format Jam (HH:MM)
                if (str.match(/^[0-9]{1,2}:[0-9]{2}$/)) return false; 
                // Blokir full angka/simbol
                if (str.match(/^[0-9.,:\s\-]+$/)) return false;
                return true;
              });
              
              if (possibleText) {
                var txt = possibleText.trim();
                var txtLower = txt.toLowerCase();
                
                var isKopSurat = txtLower.includes('head quarter') || 
                                txtLower.includes('daftar') || 
                                txtLower.includes('islam mart') || 
                                txtLower.includes('total') ||
                                txtLower.includes('hal') ||
                                txtLower.includes('page') ||
                                txtLower.match(/januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember/);

                if (!isKopSurat) {
                  if (txtLower.includes('kelompok') || txtLower.includes('kategori')) {
                    var parts = txt.split(':');
                    currentKategori = parts.length > 1 ? parts[1].trim().toUpperCase() : txt.toUpperCase();
                  } else {
                    currentKategori = txt.toUpperCase();
                  }
                }
              }
              continue; 
            }

            if (nama) {
              var nLow = nama.toLowerCase().trim();
              // Buang baris header yang diulang oleh Zahir di setiap halaman baru
              if (nLow === 'nama barang' || nLow === 'deskripsi' || nLow === 'head quarter') continue;
              // Buang baris yang hanya berisi jam (jika meleset masuk ke kolom nama)
              if (nLow.match(/^[0-9]{1,2}:[0-9]{2}$/)) continue;

              var qtyRaw = getFuzzyValue(row, idxStok);
              var hbRaw = getFuzzyValue(row, idxBeli);
              var hjRaw = getFuzzyValue(row, idxJual);
              var supRaw = getFuzzyValue(row, idxSup);
              var gbrRaw = getFuzzyValue(row, idxGbr);
              
              var rowKat = getFuzzyValue(row, idxKat);
              var finalKat = rowKat ? rowKat : currentKategori;

              // ==========================================
              // MESIN AUTO-KATEGORISASI PINTAR (AI-LIKE)
              // Membaca kata kunci pada nama barang jika kategorinya kosong/Lainnya
              // ==========================================
              if (!finalKat || finalKat.toLowerCase() === 'lainnya' || finalKat.trim() === '') {
                var nLow = String(nama).toLowerCase();
                
                // 1. Kategori ATK (Alat Tulis & Kantor)
                if (nLow.match(/buku|pulpen|pensil|penghapus|penggaris|spidol|kertas|hvs|binder|tinta|map|lakban|tipe-x|tipex|isolasi/)) {
                  finalKat = 'ATK';
                } 
                // 2. Kategori Pembersih & Perawatan Diri
                else if (nLow.match(/sabun|shampo|rinso|soklin|daia|sunlight|mama lemon|pasta gigi|sikat gigi|deterjen|pewangi|molto|downy|pembalut|pepsodent|ciptadent|lifebuoy|nuvo|dettol|clear|pantene|sunsilk|rexona|biore|marina|tisu|tissue|kapas|bedak/)) {
                  finalKat = 'Pembersih';
                } 
                // 3. Kategori Obat-obatan
                else if (nLow.match(/tolak angin|antangin|panadol|paramex|bodrex|promag|betadine|hansaplast|kayu putih|salonpas|freshcare|minyak telon|diapet|mixagrip|insto|rohto/)) {
                  finalKat = 'Obat-obatan';
                } 
                // 4. Kategori Minuman
                else if (nLow.match(/air|teh|kopi|susu|milk|sirup|juice|jus|aqua|mineral|hydro|floridina|cimory|pucuk|bear brand|nescafe|luwak|nutriboost|yakult|mizone|pocari|cleo|le minerale/)) {
                  finalKat = 'Minuman';
                } 
                // 5. Kategori Makanan / Snack
                else if (nLow.match(/mie|indomie|sedap|chitato|taro|biskuit|roti|wafer|coklat|permen|beng-beng|beras|gula|garam|kecap|saos|kaldu|tepung|snack|kacang|kuaci|qtela|keripik|beng|roma|slai|oreo|tango|biskuat|malkist|silverqueen|choki/)) {
                  finalKat = 'Makanan';
                } 
                // 6. Kategori Pakaian / Seragam
                else if (nLow.match(/seragam|kaos|celana|baju|peci|sarung|jilbab|kerudung|kaos kaki|dasi|topi/)) {
                  finalKat = 'Seragam dan Pakaian';
                } 
                // 7. Kategori Peralatan / Lainnya
                else if (nLow.match(/piring|gelas|sendok|garpu|ember|sapu|pel|pisau|gunting|gembok|korek|baterai/)) {
                  finalKat = 'Peralatan';
                } 
                // 8. Jika masih tidak dikenali, biarkan menjadi Lainnya
                else {
                  finalKat = 'Lainnya';
                }
              }
              // ==========================================

              var parseNum = function(val) {
                if (typeof val === 'number') return val;
                if (!val) return 0;
                var clean = String(val).replace(/,/g, '');
                var n = parseFloat(clean);
                return isNaN(n) ? 0 : n;
              };

              results.push({
                barcode: barcode,
                nama: nama,
                kategori: finalKat,
                qty: parseNum(qtyRaw),
                harga_beli: parseNum(hbRaw),
                harga_jual: parseNum(hjRaw),
                supplier: supRaw,
                gambar: gbrRaw
              });
            }
          }
          return results;
        }

        async function submitImportBarang(e) {
          e.preventDefault();
          var fileBeli = document.getElementById('importFileBeli').files[0];
          var fileJual = document.getElementById('importFileJual').files[0];
          var fileStandar = document.getElementById('importFileStandar').files[0];
          
          var unitToko = document.getElementById('importBarangIM').value;
          var globalSup = document.getElementById('importSupplierGlobal') ? document.getElementById('importSupplierGlobal').value.trim() : '';

          // Validasi: Minimal salah satu dari 3 kotak harus diisi
          if (!fileStandar && !fileBeli && !fileJual) {
            return showToast('Pilih minimal 1 file Excel untuk di-import!', 'error');
          }

          showLoading('Membaca file Excel & menyaring data ganda...');

          try {
            var dataToProcess = [];

            if (fileStandar) {
              // JALUR B: Excel Standar
              var aoaStandar = await readExcelFileAOA(fileStandar);
              dataToProcess = parseZahirExcelAOA(aoaStandar);
              if (dataToProcess.length === 0) throw new Error("Format Standar tidak dikenali. Pastikan ada baris judul kolom Barcode & Nama Barang.");
            } else {
              // JALUR A: Zahir (File Beli & Jual - Bisa salah satu)
              var dataBeli = [];
              if (fileBeli) {
                var aoaBeli = await readExcelFileAOA(fileBeli);
                dataBeli = parseZahirExcelAOA(aoaBeli);
              }

              var dataJual = [];
              if (fileJual) {
                var aoaJual = await readExcelFileAOA(fileJual);
                dataJual = parseZahirExcelAOA(aoaJual);
              }

              if (dataBeli.length === 0 && dataJual.length === 0) {
                  throw new Error("Format Zahir tidak dikenali atau file kosong.");
              }

              // AUTO-MERGE: Gabungkan Beli & Jual tanpa duplikat
              var mergedList = [];
              // Jika file beli ada, masukkan sebagai basis
              dataBeli.forEach(r => mergedList.push(r));

              // Tambahkan / update dari file jual (meskipun file belinya kosong)
              dataJual.forEach(rj => {
                var match = null;
                if (rj.barcode) {
                  match = mergedList.find(b => String(b.barcode).toLowerCase() === String(rj.barcode).toLowerCase());
                }
                if (!match) {
                  match = mergedList.find(b => String(b.nama).toLowerCase().trim() === String(rj.nama).toLowerCase().trim());
                }
                
                if (match) {
                  if (rj.harga_jual > 0) match.harga_jual = rj.harga_jual;
                  if (rj.barcode && !match.barcode) match.barcode = rj.barcode; 
                } else {
                  mergedList.push(rj);
                }
              });
              dataToProcess = mergedList;
            }

            // SINKRONISASI DATABASE (Menyatukan dengan data lama di server)
            const existingItems = await fetchAllMasterBarang();
            var itemsToInsert = [];
            var itemsToUpdate = [];

            dataToProcess.forEach(r => {
              var matchObj = null;
              
              // Prioritas 1: Cocokkan Barcode
              if (r.barcode) {
                matchObj = existingItems.find(it => it.im === unitToko && String(it.barcode).toLowerCase() === String(r.barcode).toLowerCase());
              }
              // Prioritas 2: Jika Barcode tidak ketemu/kosong, cocokkan Nama Persis
              if (!matchObj) {
                matchObj = existingItems.find(it => it.im === unitToko && String(it.nama).toLowerCase().trim() === String(r.nama).toLowerCase().trim());
              }

              var finalSupplier = globalSup || r.supplier || (matchObj ? matchObj.supplier : '');
              var finalGambar = r.gambar || (matchObj ? matchObj.gambar : '');
              
              // Pertahankan harga/stok lama jika di file yang baru tidak ada datanya (misal hanya upload file jual)
              var finalHB = (r.harga_beli > 0) ? r.harga_beli : (matchObj ? matchObj.harga_beli : 0);
              var finalHJ = (r.harga_jual > 0) ? r.harga_jual : (matchObj ? matchObj.harga_jual : 0);
              var finalQty = (r.qty !== undefined && (fileBeli || fileStandar)) ? r.qty : (matchObj ? matchObj.qty : 0); // Stok diupdate dari File Beli Zahir atau Excel Standar

              var payload = {
                barcode: r.barcode || (matchObj ? matchObj.barcode : ''), 
                nama: r.nama,
                kategori: r.kategori,
                qty: finalQty,
                harga_beli: finalHB,
                harga_jual: finalHJ,
                supplier: finalSupplier,
                im: unitToko,
                gambar: finalGambar
              };

              if (matchObj) {
                payload.id = matchObj.id;
                itemsToUpdate.push(payload);
              } else {
                itemsToInsert.push(payload);
              }
            });

            showLoading('Menyinkronkan ' + dataToProcess.length + ' barang ke server...');

            var BATCH_SIZE = 500;
            if (itemsToInsert.length > 0) {
              for (let i = 0; i < itemsToInsert.length; i += BATCH_SIZE) {
                const batch = itemsToInsert.slice(i, i + BATCH_SIZE).map(b => {
                  b.harga_beli = Number(b.harga_beli) || 0;
                  b.harga_jual = Number(b.harga_jual) || 0;
                  b.qty = Number(b.qty) || 0;
                  return b;
                });
                const { error: insErr } = await supaClient.from('master_barang').insert(batch);
                if (insErr) throw insErr;
              }
            }

            if (itemsToUpdate.length > 0) {
              // Ubah menjadi Update individual paralel agar database tidak kewalahan (Cegah Error 500)
              var UPDATE_BATCH = 50; 
              for (let i = 0; i < itemsToUpdate.length; i += UPDATE_BATCH) {
                const batch = itemsToUpdate.slice(i, i + UPDATE_BATCH);
                const updatePromises = batch.map(it => {
                  var updateId = it.id;
                  var payloadUpdate = Object.assign({}, it);
                  delete payloadUpdate.id; // Hapus ID agar tidak bentrok dengan aturan database
                  
                  // Pastikan angka valid dan bersih (mencegah error NaN)
                  payloadUpdate.harga_beli = Number(payloadUpdate.harga_beli) || 0;
                  payloadUpdate.harga_jual = Number(payloadUpdate.harga_jual) || 0;
                  payloadUpdate.qty = Number(payloadUpdate.qty) || 0;

                  return supaClient.from('master_barang').update(payloadUpdate).eq('id', updateId);
                });
                const results = await Promise.all(updatePromises);
                results.forEach(res => { if (res.error) throw res.error; });
              }
            }

            hideLoading();
            showToast('Sukses! ' + itemsToInsert.length + ' barang baru, ' + itemsToUpdate.length + ' diperbarui.', 'success');
            closeModal('importBarangModal');
            loadMasterBarang(true);

          } catch (err) {
            hideLoading();
            showToast('Gagal Sinkronisasi: ' + err.message, 'error');
            console.error("Detail Error Import:", err);
          }
        }

        // LABEL RAK (CETAK A4, EKSPOR EXCEL, & KIRIM WA OTOMATIS KE NOMOR KANTOR TOKO)
        window.currentRenderedLabelItems = [];

      // Helper pencegah cetak barang Banned / Discontinue / Karmin
        function isItemPrintable(it) {
          var gabungTeks = (String(it.nama || '') + ' ' + String(it.kategori || '') + ' ' + String(it.supplier || '') + ' ' + String(it.status || '') + ' ' + String(it.keterangan || '')).toLowerCase();
          // Tambahkan 'karmin' ke dalam daftar blokir cetak
          var isBanned = gabungTeks.includes('banned') || gabungTeks.includes('boikot') || gabungTeks.includes('dilarang') || gabungTeks.includes('karmin');
          var isDiscontinue = gabungTeks.includes('discontinue') || gabungTeks.includes('diskontinu') || gabungTeks.includes('stop produksi') || gabungTeks.includes('nonaktif');
          return !(isBanned || isDiscontinue);
        }

        function getSelectedOrFilteredLabelItems() {
          document.querySelectorAll('.item-select-checkbox:checked').forEach(cb => {
            if (!window.selectedMasterItemIds.includes(cb.value)) window.selectedMasterItemIds.push(cb.value);
          });
          if (window.selectedMasterItemIds.length > 0) {
            return cachedMasterBarang.filter(it => {
              var isSelected = window.selectedMasterItemIds.includes(String(it.id)) || window.selectedMasterItemIds.includes(it.id);
              // Hanya loloskan barang yang dipilih DAN statusnya BUKAN Banned/Discontinue
              return isSelected && isItemPrintable(it);
            });
          }
          return [];
        }

        function printSingleShelfLabel(it) {
          if (!isItemPrintable(it)) {
            return showToast('Barang Banned / Discontinue tidak perlu dicetak!', 'error');
          }
          renderShelfLabels([it]);
          openModal('priceTagModal');
        }

        function printSelectedShelfLabels() {
          var itemsToPrint = getSelectedOrFilteredLabelItems();
          if (itemsToPrint.length === 0) return showToast('Pilih barang valid! (Barang Banned/Discontinue otomatis diabaikan)', 'info');
          renderShelfLabels(itemsToPrint);
          openModal('priceTagModal');
        }

        // Fungsi pembuat Workbook Excel yang sudah berbentuk KOTAK LABEL RAK SIAP CETAK (4 Kolom A4)
        function createPrintableShelfLabelWorkbook(items, unitToko) {
          var todayStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: '2-digit' });
          var storeHeader = "ISLAM MART " + String(unitToko || 'BANIN').toUpperCase();

          // SHEET 1: TATA LETAK KARTU LABEL SIAP CETAK A4 (4 KOLOM MENYAMPING)
          var gridAoA = [];
          var merges = [];
          var colsPerRow = 4; // 4 Label menyamping per baris

          for (var i = 0; i < items.length; i += colsPerRow) {
            var rowStore = [];
            var rowName = [];
            var rowPrice = [];
            var rowBarcode = [];
            var rowSpacer = [];

            for (var c = 0; c < colsPerRow; c++) {
              var it = items[i + c];
              if (it) {
                var hrg = Number(it.harga_jual || it.hargaJual || 0).toLocaleString('id-ID');
                rowStore.push("[" + storeHeader + "]");
                rowName.push(String(it.nama || '').toUpperCase());
                rowPrice.push("Rp " + hrg);
                rowBarcode.push((it.barcode || '-') + "  •  " + todayStr);
              } else {
                rowStore.push("");
                rowName.push("");
                rowPrice.push("");
                rowBarcode.push("");
              }
            }

            gridAoA.push(rowStore);
            gridAoA.push(rowName);
            gridAoA.push(rowPrice);
            gridAoA.push(rowBarcode);
            gridAoA.push(["", "", "", ""]); // Baris pemisah antar kartu label (untuk gunting)
          }

          var wsPrint = XLSX.utils.aoa_to_sheet(gridAoA);

          // Atur lebar 4 kolom agar pas 1 lembar A4 Portrait saat di-print di Excel
          wsPrint['!cols'] = [
            { wch: 23 },
            { wch: 23 },
            { wch: 23 },
            { wch: 23 }
          ];

          // Atur margin halaman cetak Excel tipis agar muat banyak
          wsPrint['!margins'] = { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 };

          // SHEET 2: DATA TABEL MASTER (Untuk arsip / olah data kantor)
          var dataRows = items.map((it, idx) => ({
            "No": idx + 1,
            "Unit Toko": "Islam Mart " + (it.im || unitToko),
            "Barcode": it.barcode || '-',
            "Nama Barang": it.nama || '-',
            "Kategori": it.kategori || '-',
            "Harga Jual Rak (Rp)": Number(it.harga_jual || it.hargaJual || 0),
            "Tampilan Harga": "Rp " + Number(it.harga_jual || it.hargaJual || 0).toLocaleString('id-ID'),
            "Tanggal Pengajuan": todayStr
          }));
          var wsData = XLSX.utils.json_to_sheet(dataRows);
          wsData['!cols'] = [{ wch: 5 }, { wch: 18 }, { wch: 16 }, { wch: 32 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 14 }];

          var wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, wsPrint, "SIAP_CETAK_LABEL_A4");
          XLSX.utils.book_append_sheet(wb, wsData, "DATA_TABEL_BARANG");
          return wb;
        }

        function exportLabelItemsArrayToExcel(items) {
          if (!items || items.length === 0) return showToast('Pilih/centang minimal 1 barang terlebih dahulu!', 'info');
          var lockedUnit = (typeof getUserLockedUnit === 'function') ? getUserLockedUnit(currentUser) : null;
          var unitToko = lockedUnit || (currentUser && currentUser.im) || (items[0] && items[0].im) || 'Banin';
          unitToko = String(unitToko).toLowerCase().includes('banat') ? 'Banat' : 'Banin';
          var todayStr = new Date().toISOString().split('T')[0];

          var wb = createPrintableShelfLabelWorkbook(items, unitToko);
          var fileName = "Cetak_Label_Rak_IM_" + unitToko + "_" + todayStr + ".xlsx";
          XLSX.writeFile(wb, fileName);
          showToast('File Excel Siap Cetak (' + fileName + ') berhasil diunduh!', 'success');
          return fileName;
        }

        async function sendLabelItemsArrayToStoreWA(items) {
          if (!items || items.length === 0) return showToast('Centang minimal 1 barang pada tabel untuk dikirim ke WA Kantor!', 'info');

          // 1. Deteksi otomatis Unit Toko (IM Banin / IM Banat) dari akun Kasir yang sedang login
          var lockedUnit = (typeof getUserLockedUnit === 'function') ? getUserLockedUnit(currentUser) : null;
          var unitToko = lockedUnit || (currentUser && currentUser.im) || (items[0] && items[0].im) || 'Banin';
          unitToko = String(unitToko).toLowerCase().includes('banat') ? 'Banat' : 'Banin';

          // 2. Ambil Nomor WA HP Kantor masing-masing toko (IM Banin: 081399128497 / IM Banat: 082214011329)
          var rawPhone = (typeof getStoreWaNumber === 'function') ? getStoreWaNumber(unitToko) : (WA_ADMIN_KONFIRMASI[unitToko] || '');
          var phone = String(rawPhone || '').replace(/[^0-9]/g, '');
          if (phone.startsWith('0')) phone = '62' + phone.substring(1);

          var todayStr = new Date().toISOString().split('T')[0];
          var todayFmt = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
          var fileName = "Cetak_Label_Rak_IM_" + unitToko + "_" + todayStr + ".xlsx";

          // 3. Buat & Unduh Otomatis File Excel Siap Cetak terlebih dahulu
          var wb = createPrintableShelfLabelWorkbook(items, unitToko);
          XLSX.writeFile(wb, fileName);

          // 4. Siapkan pesan pengantar WhatsApp ke Kantor Toko
          var msg = "*FILE EXCEL CETAK LABEL HARGA RAK - IM " + unitToko.toUpperCase() + "*\n" +
            "Tanggal: " + todayFmt + "\n" +
            "Petugas: *" + (currentUser ? currentUser.nama : 'Kasir') + "*\n" +
            "Unit Toko: *Islam Mart " + unitToko + "*\n" +
            "Jumlah Label: *" + items.length + " Produk*\n" +
            "Nama File: *" + fileName + "*\n\n" +
            "*Ringkasan Barang:*\n";

          items.slice(0, 15).forEach((it, idx) => {
            var hrg = Number(it.harga_jual || it.hargaJual || 0).toLocaleString('id-ID');
            msg += (idx + 1) + ". " + it.nama + " — *Rp " + hrg + "*\n";
          });
          if (items.length > 15) {
            msg += "...dan " + (items.length - 15) + " barang lainnya (lengkap di file Excel).\n";
          }

          msg += "\n📎 *Berikut saya lampirkan file Excel (" + fileName + ") yang sudah disusun siap cetak (4 kolom A4).*";

          showToast('File Excel "' + fileName + '" terunduh! Membuka WA Kantor IM ' + unitToko + '...', 'success');

          // Beri jeda 600ms agar file Excel selesai terunduh di pojok browser, lalu buka WA Kantor
          setTimeout(function () {
            window.open("https://api.whatsapp.com/send?phone=" + phone + "&text=" + encodeURIComponent(msg), '_blank');
          }, 600);
        }

        function sendLabelItemsArrayToStoreWA(items) {
          if (!items || items.length === 0) return showToast('Centang minimal 1 barang pada tabel untuk dikirim ke WA Kantor!', 'info');

          // Deteksi otomatis Unit Toko (IM Banin / IM Banat) dari akun Kasir yang sedang login
          var lockedUnit = (typeof getUserLockedUnit === 'function') ? getUserLockedUnit(currentUser) : null;
          var unitToko = lockedUnit || (currentUser && currentUser.im) || (items[0] && items[0].im) || 'Banin';
          unitToko = (String(unitToko).toLowerCase().includes('banat')) ? 'Banat' : 'Banin';

          // Ambil Nomor WA HP Kantor masing-masing toko (IM Banin: 081399128497 / IM Banat: 082214011329)
          var rawPhone = (typeof getStoreWaNumber === 'function') ? getStoreWaNumber(unitToko) : (WA_ADMIN_KONFIRMASI[unitToko] || '');
          var phone = String(rawPhone || '').replace(/[^0-9]/g, '');
          if (phone.startsWith('0')) phone = '62' + phone.substring(1);

          var todayFmt = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
          var msg = "*PENGAJUAN CETAK LABEL HARGA RAK - IM " + unitToko.toUpperCase() + "*\n" +
            "Tanggal: " + todayFmt + "\n" +
            "Petugas: *" + (currentUser ? currentUser.nama : 'Kasir') + "*\n" +
            "Unit Toko: *Islam Mart " + unitToko + "*\n" +
            "Total Label: *" + items.length + " Produk*\n\n" +
            "*Daftar Label Harga Rak:*\n";

          items.forEach((it, idx) => {
            var hrg = Number(it.harga_jual || it.hargaJual || 0).toLocaleString('id-ID');
            msg += (idx + 1) + ". *" + it.nama + "*\n" +
              "   Barcode: `" + (it.barcode || '-') + "` | Harga: *Rp " + hrg + "*\n";
          });

          msg += "\nMohon bantuan kantor/admin untuk mencetak label harga rak di atas. Terima kasih.";
          window.open("https://api.whatsapp.com/send?phone=" + phone + "&text=" + encodeURIComponent(msg), '_blank');
        }

        function exportSelectedShelfLabelsToExcel() {
          var items = getSelectedOrFilteredLabelItems();
          if (items.length === 0) return showToast('Centang minimal 1 barang pada tabel untuk diekspor!', 'info');
          exportLabelItemsArrayToExcel(items);
        }

        function sendSelectedShelfLabelsToStoreWA() {
          var items = getSelectedOrFilteredLabelItems();
          if (items.length === 0) return showToast('Centang minimal 1 barang pada tabel untuk dikirim ke WA Kantor!', 'info');
          sendLabelItemsArrayToStoreWA(items);
        }

        function exportCurrentModalLabelsToExcel() {
          exportLabelItemsArrayToExcel(window.currentRenderedLabelItems || []);
        }

        function sendCurrentModalLabelsToStoreWA() {
          sendLabelItemsArrayToStoreWA(window.currentRenderedLabelItems || []);
        }

        // ==========================================
        // FUNGSI RENDER LABEL HARGA RAK (A4) - DESAIN MINIMALIS & ANGKA BESAR
        // ==========================================
        function renderShelfLabels(items) {
          window.currentRenderedLabelItems = items || [];
          var container = document.getElementById('shelfLabelContainer'); 
          if (!container) return; 
          container.innerHTML = '';
          
          var todayStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: '2-digit' });

          var unitSample = (currentUser && currentUser.im) ? currentUser.im : ((items[0] && items[0].im) ? items[0].im : 'Banin');
          var cleanUnit = String(unitSample).toLowerCase().includes('banat') ? 'Banat' : 'Banin';
          if (document.getElementById('btnModalLabelWaText')) {
            document.getElementById('btnModalLabelWaText').innerText = 'Kirim WA Kantor IM ' + cleanUnit;
          }

          items.forEach(it => {
            var card = document.createElement('div'); card.className = 'shelf-label-card'; card.style.padding = '0'; card.style.border = 'none';
            
            card.innerHTML = '<div style="display: flex; flex-direction: column; height: 100%; border: 2px solid #ea580c; border-radius: 6px; overflow: hidden; background-color: #fff;">' +
              
              // Area Nama Barang (Karena Header Hilang, Nama Jadi Punya Ruang Lebih Lebar)
              '<div style="padding: 6px 4px; flex-grow: 1; display: flex; flex-direction: column; justify-content: center; text-align: center; border-bottom: 2px dashed #fb923c;">' +
                '<h4 style="font-weight: 900; font-size: 11.5px; line-height: 1.15; color: #000; text-transform: uppercase; margin: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">' + (it.nama || '') + '</h4>' +
              '</div>' +
              
              // Area Harga (Tanpa "Rp" dan Angka Jauh Lebih Besar)
              '<div style="padding: 2px 4px; flex-shrink: 0; text-align: center; display: flex; align-items: center; justify-content: center;">' +
                '<div style="font-size: 35px; font-weight: 900; color: #000; letter-spacing: -1.5px; line-height: 1;">' + Number(it.harga_jual || it.hargaJual || 0).toLocaleString('id-ID') + '</div>' +
              '</div>' +
              
              // Area Footer (Barcode & Tanggal Diperbesar dan Ditebalkan)
              '<div style="display: flex; flex-shrink: 0; justify-content: space-between; align-items: center; padding: 4px 6px; background-color: #fff7ed; border-top: 1.5px solid #fed7aa; margin-top: auto;">' +
                '<span style="font-size: 9.5px; font-family: monospace; font-weight: 900; color: #000;">' + (it.barcode || it.id).substring(0, 15) + '</span>' +
                '<span style="font-size: 8px; color: #ea580c; font-weight: 900;">' + todayStr + '</span>' +
              '</div>' +
              '</div>';
              
            container.appendChild(card);
          });
        }

        // ==========================================
        // ORDER PO (PEMESANAN BARANG)
        // ==========================================
        window.poCurrentPage = 1; window.poItemsPerPage = 50; window.filteredPoItems = [];

        function getUnitMultiplier(unitStr) { var m = String(unitStr).match(/\((\d+)\s*pcs\)/i); return (m && m[1]) ? parseInt(m[1], 10) : 1; }
        function clearPoCart() { var tb = document.getElementById('orderItemsTableBody'); if (tb) tb.innerHTML = '<tr id="poCartEmptyMsg"><td colspan="8" class="py-6 text-center text-slate-400">Keranjang kosong. Tambah barang.</td></tr>'; calcOrderTotals(); }

        function resetOrderForm() {
          document.getElementById('orderForm').reset();
          document.getElementById('orderId').value = '';
          document.getElementById('orderTanggal').value = new Date().toISOString().split('T')[0];
          if (currentUser) {
            document.getElementById('orderIM').value = currentUser.im || 'Banin';
            if (isWaliSantri(currentUser)) {
              document.getElementById('orderSupplier').value = currentUser.info_santri || currentUser.nama_santri || '';
              document.getElementById('orderNoWaSupplier').value = currentUser.nowa || '';
            }
          }
          clearPoCart();
          onOrderStoreChange();
        }

        function onOrderStoreChange() {
          var selectedIM = document.getElementById('orderIM').value;
          var filteredItems = cachedMasterBarang.filter(it => !it.im || it.im.toLowerCase() === selectedIM.toLowerCase() || it.im.toLowerCase() === 'all');
          buildMasterDatalists(filteredItems); renderPoCatalog();
        }

        function onSupplierSelectChange(supplierName) { renderPoCatalog(); }

        function renderPoCatalog(isChangePage) {
          if (isChangePage !== true) window.poCurrentPage = 1;
          var q = (document.getElementById('poSearchInput').value || '').trim().toLowerCase();
          var cat = document.getElementById('poCatFilter').value;
          var selectedIM = document.getElementById('orderIM').value;
          var sup = (document.getElementById('orderSupplier').value || '').trim().toLowerCase();
          var sortBy = document.getElementById('poSortFilter') ? document.getElementById('poSortFilter').value : 'nama_asc';
          var isWali = isWaliSantri(currentUser);

          window.filteredPoItems = cachedMasterBarang.filter(it => {
              var matchIM = (!it.im || it.im.toLowerCase() === selectedIM.toLowerCase() || it.im.toLowerCase() === 'all');
              
              // PERBAIKAN: Menggunakan 'cat' (huruf C) khusus untuk halaman Order PO
              var itemKat = String(it.kategori || '').toLowerCase().replace(/[^a-z0-9]/g, '');
              var targetKat = String(cat).toLowerCase().replace(/[^a-z0-9]/g, '');
              var matchKat = (cat === 'ALL') || (itemKat === targetKat) || (targetKat === 'pembersih' && (itemKat.includes('pembersih') || itemKat.includes('sabun')));
              
              var matchQ = !q || (it.nama || '').toLowerCase().includes(q) || (it.barcode || '').toLowerCase().includes(q);
              var matchSup = isWali ? true : (!sup || (it.supplier || '').toLowerCase().includes(sup));
              
              return matchIM && matchKat && matchQ && matchSup;
            });

          window.filteredPoItems.sort((a, b) => {
            var priceA = isWali ? (a.harga_jual || a.hargaJual || 0) : (a.harga_beli || a.hargaBeli || 0);
            var priceB = isWali ? (b.harga_jual || b.hargaJual || 0) : (b.harga_beli || b.hargaBeli || 0);
            if (sortBy === 'nama_asc') return String(a.nama).localeCompare(String(b.nama));
            if (sortBy === 'nama_desc') return String(b.nama).localeCompare(String(a.nama));
            if (sortBy === 'harga_asc') return priceA - priceB;
            if (sortBy === 'harga_desc') return priceB - priceA;
            return 0;
          });

          renderPoCatalogPage();
        }

        function changePoPage(delta) {
          var maxPage = Math.ceil(window.filteredPoItems.length / window.poItemsPerPage);
          var newPage = window.poCurrentPage + delta;
          if (newPage >= 1 && newPage <= maxPage) { window.poCurrentPage = newPage; renderPoCatalogPage(); }
        }

        function syncWaliSearch(val) {
          var inp = document.getElementById('poSearchInput');
          if (inp) inp.value = val;
          renderPoCatalog();
        }

        function selectWaliCategory(cat) {
          var sel = document.getElementById('poCatFilter');
          if (sel) sel.value = cat;
          document.querySelectorAll('.wali-cat-btn').forEach(btn => {
            if (btn.getAttribute('data-cat') === cat) {
              btn.classList.add('bg-emerald-50', 'ring-2', 'ring-emerald-500');
            } else {
              btn.classList.remove('bg-emerald-50', 'ring-2', 'ring-emerald-500');
            }
          });
          var titleEl = document.getElementById('waliActiveCatTitle');
          if (titleEl) titleEl.innerText = (cat === 'ALL') ? '🔥 Semua Katalog Produk' : ('📦 Kategori: ' + cat);
          renderPoCatalog();
        }

        // Aktifkan Tampilan Ala Shopee untuk SEMUA USER (Wali Santri & Kasir/Staf)
        function populateTopSupplierDropdown() {
          var sel = document.getElementById('stafTopSupplierSelect');
          if (!sel) return;
          var currentVal = document.getElementById('orderSupplier') ? document.getElementById('orderSupplier').value : '';
          var selectedIM = document.getElementById('orderIM') ? document.getElementById('orderIM').value : (currentUser ? currentUser.im : 'Banin');

          var uniqueSuppliers = [];
          (cachedMasterBarang || []).forEach(it => {
            var matchIM = !it.im || it.im.toLowerCase() === String(selectedIM).toLowerCase() || it.im.toLowerCase() === 'all';
            var sup = String(it.supplier || '').trim();
            if (matchIM && sup && !uniqueSuppliers.includes(sup)) {
              uniqueSuppliers.push(sup);
            }
          });
          uniqueSuppliers.sort((a, b) => a.localeCompare(b));

          var html = '<option value="">-- Semua Distributor (' + uniqueSuppliers.length + ' Supplier) --</option>';
          uniqueSuppliers.forEach(s => {
            var isSel = (s === currentVal) ? 'selected' : '';
            html += '<option value="' + s.replace(/"/g, '&quot;') + '" ' + isSel + '>' + s + '</option>';
          });
          sel.innerHTML = html;
        }

        function onTopSupplierDropdownChange(supName) {
          var inpSup = document.getElementById('orderSupplier');
          if (inpSup) inpSup.value = supName;
          window.poCurrentPage = 1;
          renderPoCatalog();
        }

        // Aktifkan Tampilan Ala Shopee untuk SEMUA USER (Wali Santri & Kasir/Staf)
        function toggleWaliShopeeLayout() {
          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          var shopeeBox = document.getElementById('waliShopeeContainer');
          var stafTopBar = document.getElementById('stafPoTopBar');
          var stafIdGrid = document.getElementById('stafPoIdentityGrid');
          var stafFilterBar = document.getElementById('stafPoFilterBar');
          var stafCartSec = document.getElementById('stafPoCartSection');
          var waliSortBar = document.getElementById('waliSortBar');
          var catWrap = document.getElementById('poCatalogWrapperBox');
          var catCont = document.getElementById('poCatalogContainer');

          if (shopeeBox) shopeeBox.style.display = 'block';
          if (stafTopBar) stafTopBar.style.display = 'none';
          if (stafIdGrid) stafIdGrid.style.display = 'none';
          if (stafFilterBar) stafFilterBar.style.display = 'none';
          if (stafCartSec) stafCartSec.style.display = 'none';
          if (waliSortBar) waliSortBar.style.display = 'flex';
          if (catWrap) catWrap.className = 'p-0 bg-transparent border-0';
          if (catCont) catCont.className = 'bg-transparent border-0 rounded-none';

          var searchInp = document.getElementById('waliSearchInput');
          var santriLbl = document.getElementById('waliShopeeSantriLabel');
          var unitBadge = document.getElementById('waliShopeeUnitBadge');
          var waliRecBox = document.getElementById('waliRecipientInfoBox');
          var stafSupBox = document.getElementById('stafSupplierDropdownBox');
          var catTitle = document.getElementById('waliActiveCatTitle');
          var btmRiwayat = document.getElementById('btnNavBtmRiwayatPO');

          if (isWali) {
            if (waliRecBox) waliRecBox.style.display = 'flex';
            if (stafSupBox) stafSupBox.style.display = 'none';
            if (searchInp) searchInp.placeholder = 'Cari jajanan, sabun, alat tulis santri...';
            if (santriLbl) santriLbl.innerText = currentUser.info_santri || currentUser.nama_santri || '-';
            if (unitBadge) unitBadge.innerText = 'IM ' + (currentUser.im || 'Banin');
            if (catTitle && catTitle.innerText.includes('Katalog')) catTitle.innerText = '🔥 Katalog Produk Santri';
            if (btmRiwayat && btmRiwayat.querySelector('span')) btmRiwayat.querySelector('span').innerText = 'Riwayat Pembelanjaan';
          } else {
            if (waliRecBox) waliRecBox.style.display = 'none';
            if (stafSupBox) stafSupBox.style.display = 'flex';
            if (searchInp) searchInp.placeholder = 'Ketik nama barang / barcode untuk Order PO...';
            var curUnit = document.getElementById('orderIM') ? document.getElementById('orderIM').value : (currentUser ? currentUser.im : 'Banin');
            if (unitBadge) unitBadge.innerText = 'PO IM ' + curUnit;
            if (catTitle && catTitle.innerText.includes('Katalog')) catTitle.innerText = '📦 Katalog Order PO Toko';
            if (btmRiwayat && btmRiwayat.querySelector('span')) btmRiwayat.querySelector('span').innerText = 'Riwayat Pesanan';
            populateTopSupplierDropdown();
          }
        }

        function getCartQtyByItemId(itemId) {
          var row = document.querySelector('#orderItemsTableBody tr[data-id="' + itemId + '"]');
          if (!row) return 0;
          return Number(row.querySelector('.item-qty').value) || 0;
        }

        function changeWaliItemQty(itemId, delta) {
          var row = document.querySelector('#orderItemsTableBody tr[data-id="' + itemId + '"]');
          if (!row && delta > 0) {
            var it = cachedMasterBarang.find(x => String(x.id) === String(itemId));
            if (it) addItmToCart(it);
            return;
          }
          if (row) {
            var qtyInp = row.querySelector('.item-qty');
            var newQty = (Number(qtyInp.value) || 0) + delta;
            if (newQty <= 0) {
              row.remove();
              var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
              if (rows.length === 0) clearPoCart();
            } else {
              qtyInp.value = newQty;
            }
            calcOrderTotals();
            renderPoCatalogPage();
            renderWaliCheckoutModalList();
          }
        }

        // FUNGSI BARU: Mengubah QTY berdasarkan ketikan langsung di input
        function setWaliItemQtyExact(itemId, val) {
          var row = document.querySelector('#orderItemsTableBody tr[data-id="' + itemId + '"]');
          var newQty = parseInt(val, 10);
          
          if (isNaN(newQty) || newQty <= 0) {
            // Jika diketik 0 atau kosong, hapus dari keranjang
            if (row) {
              row.remove();
              var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
              if (rows.length === 0) clearPoCart();
            }
          } else {
            // Jika diketik angka (misal 50), perbarui jumlah di keranjang
            if (row) {
              row.querySelector('.item-qty').value = newQty;
            }
          }
          calcOrderTotals();
          renderPoCatalogPage();
          renderWaliCheckoutModalList();
        }

        function changeCartItemUnit(itemId, newUnit) {
          var row = document.querySelector('#orderItemsTableBody tr[data-id="' + itemId + '"]');
          if (row) {
            row.querySelector('.item-unit').value = newUnit;
            calcOrderTotals();
            renderWaliCheckoutModalList();
          }
        }

        function changeCartItemPrice(itemId, newPrice) {
          var row = document.querySelector('#orderItemsTableBody tr[data-id="' + itemId + '"]');
          if (row) {
            row.querySelector('.item-price').value = Number(newPrice) || 0;
            calcOrderTotals();
          }
        }

        function openWaliCheckoutModal() {
          var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
          if (rows.length === 0) return showToast('Keranjang masih kosong, silakan pilih barang dulu.', 'info');

          var modal = document.getElementById('waliCheckoutModal');
          if (modal) {
            if (modal.parentElement !== document.body) {
              document.body.appendChild(modal);
            }
            modal.style.zIndex = '9999';
            modal.style.paddingBottom = '85px';
            modal.style.alignItems = 'center';
            modal.style.paddingLeft = '12px';
            modal.style.paddingRight = '12px';
            var card = modal.firstElementChild;
            if (card) {
              card.style.maxHeight = '80vh';
              card.style.borderRadius = '24px';
            }
            var h3 = modal.querySelector('h3');
            if (h3) h3.innerText = isWaliSantri(currentUser) ? 'Keranjang Belanja Santri' : 'Keranjang Order PO Toko';
          }

          renderWaliCheckoutModalList();
          openModal('waliCheckoutModal');
        }

        function renderWaliCheckoutModalList() {
          var listEl = document.getElementById('waliCheckoutItemsList');
          if (!listEl) return;
          var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
          
          if (rows.length === 0) {
            listEl.innerHTML = '<div class="py-12 flex flex-col items-center justify-center text-slate-400"><i class="fa-solid fa-cart-arrow-down text-4xl mb-3 text-slate-200"></i><span class="text-xs font-bold">Keranjang belanja Anda kosong</span></div>';
            return;
          }

          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          var html = '';

          // Tampilan Identitas Khusus Staf
          if (!isWali) {
            var curIM = document.getElementById('orderIM') ? document.getElementById('orderIM').value : 'Banin';
            var curSup = document.getElementById('orderSupplier') ? document.getElementById('orderSupplier').value : '';
            var curWa = document.getElementById('orderNoWaSupplier') ? document.getElementById('orderNoWaSupplier').value : '';

            html += '<div class="bg-teal-50/80 p-3 rounded-2xl border border-teal-200 space-y-2 mb-2 text-xs">' +
              '<div class="font-black text-teal-900 text-[11px] uppercase flex items-center justify-between">' +
              '<span><i class="fa-solid fa-truck-field mr-1"></i> Tujuan Order PO</span>' +
              '<button type="button" onclick="closeModal(\'waliCheckoutModal\'); switchTab(\'order-history\');" class="text-[10px] text-teal-700 underline font-bold">Lihat Riwayat PO</button>' +
              '</div>' +
              '<div class="grid grid-cols-2 gap-2">' +
              '<div><label class="text-[10px] font-bold text-slate-500 block mb-0.5">Unit Toko</label>' +
              '<select onchange="document.getElementById(\'orderIM\').value=this.value; onOrderStoreChange();" class="w-full p-2 bg-white border rounded-xl text-xs font-bold">' +
              '<option value="Banin" ' + (curIM === 'Banin' ? 'selected' : '') + '>IM Banin</option>' +
              '<option value="Banat" ' + (curIM === 'Banat' ? 'selected' : '') + '>IM Banat</option>' +
              '</select></div>' +
              '<div><label class="text-[10px] font-bold text-slate-500 block mb-0.5">No. WA Sales</label>' +
              '<input type="text" value="' + curWa + '" oninput="document.getElementById(\'orderNoWaSupplier\').value=this.value" placeholder="08xxxx" class="w-full p-2 bg-white border rounded-xl text-xs font-mono font-bold"></div>' +
              '</div>' +
              '<div><label class="text-[10px] font-bold text-slate-500 block mb-0.5">Nama Distributor / Supplier</label>' +
              '<input type="text" list="supplierMasterDatalist" value="' + curSup + '" oninput="document.getElementById(\'orderSupplier\').value=this.value; onSupplierSelectChange(this.value);" placeholder="Ketik / pilih nama supplier..." class="w-full p-2 bg-white border rounded-xl text-xs font-bold"></div>' +
              '</div>';
          }

          // Kalkulasi Centang
          var allChecked = Array.from(rows).every(r => { var cb = r.querySelector('.item-order-checkbox'); return cb && cb.checked; });
          var checkedCount = Array.from(rows).filter(r => { var cb = r.querySelector('.item-order-checkbox'); return cb && cb.checked; }).length;

          // HEADER "PILIH SEMUA" ALA SHOPEE (Hanya untuk Wali Santri)
          if (isWali) {
            html += '<div class="flex items-center justify-between bg-white p-3 rounded-2xl mb-3 border border-slate-200 shadow-sm sticky top-0 z-10">' +
                '<label class="flex items-center gap-3 cursor-pointer font-black text-slate-700 text-xs">' +
                    '<input type="checkbox" ' + (allChecked ? 'checked' : '') + ' onchange="toggleWaliCartAll(this.checked)" class="w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer">' +
                    '<span>Pilih Semua (' + checkedCount + ')</span>' +
                '</label>' +
                '<button type="button" onclick="removeSelectedWaliCartItems()" class="text-[10px] font-bold text-rose-600 px-3 py-1.5 hover:bg-rose-50 rounded-lg transition border border-rose-200 active:scale-95">Hapus</button>' +
            '</div>';
          }

          rows.forEach(r => {
            var id = r.getAttribute('data-id');
            var cb = r.querySelector('.item-order-checkbox');
            var isChecked = (cb && cb.checked) ? 'checked' : '';
            var nama = r.querySelector('.item-name').value;
            var qty = Number(r.querySelector('.item-qty').value) || 1;
            var unitVal = r.querySelector('.item-unit').value || 'Pcs';
            var mult = getUnitMultiplier(unitVal);
            var price = Number(r.querySelector('.item-price').value) || 0;

            var extraStafControls = '';
            if (!isWali) {
              var units = ['Pcs', 'Lusin (12 pcs)', 'Renceng (10 pcs)', 'Dus (24 pcs)', 'Dus (30 pcs)', 'Dus (40 pcs)', 'Dus (60 pcs)', 'Pack', 'Pack (10 pcs)', 'Pack (12 pcs)', 'Bal', 'Kg'];
              var uOpts = units.map(u => '<option value="' + u + '" ' + (u === unitVal ? 'selected' : '') + '>' + u + '</option>').join('');
              extraStafControls = '<div class="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 w-full">' +
                '<div><span class="text-[9px] text-slate-400 font-bold block">Satuan Beli:</span><select onchange="changeCartItemUnit(\'' + id + '\', this.value)" class="w-full p-1.5 bg-slate-50 border rounded-lg text-[10px] font-bold">' + uOpts + '</select></div>' +
                '<div><span class="text-[9px] text-slate-400 font-bold block">Harga Modal (Rp):</span><input type="number" value="' + price + '" oninput="changeCartItemPrice(\'' + id + '\', this.value)" class="w-full p-1.5 bg-slate-50 border rounded-lg text-[10px] font-mono font-bold text-right"></div>' +
                '</div>';
            }

            var opacityClass = isChecked ? 'bg-white border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-60 grayscale-[30%]';

            html += '<div class="p-3 rounded-2xl shadow-2xs flex flex-col gap-2 mb-2 transition border ' + opacityClass + '">' +
              '<div class="flex items-center gap-3 w-full">' +
                (isWali ? '<input type="checkbox" ' + isChecked + ' onchange="toggleWaliCartItem(\'' + id + '\', this.checked)" class="w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0">' : '') +
                '<div class="min-w-0 flex-1">' +
                  '<h4 class="font-bold text-slate-800 text-xs line-clamp-2 leading-snug">' + nama + '</h4>' +
                  '<div class="flex items-center justify-between mt-2.5">' +
                    '<p class="text-sm font-black ' + (isChecked ? 'text-emerald-600' : 'text-slate-500') + '">Rp' + price.toLocaleString('id-ID') + '</p>' +
                    '<div class="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">' +
                      '<button type="button" onclick="changeWaliItemQty(\'' + id + '\', -1)" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-black active:scale-90 shrink-0 transition">-</button>' +
                      '<input type="number" value="' + qty + '" onchange="setWaliItemQtyExact(\'' + id + '\', this.value)" onclick="this.select()" class="w-10 text-center font-black text-xs text-slate-800 bg-transparent outline-none border-b border-slate-300 focus:border-emerald-500 m-0 p-0 hide-arrows">' +
                      '<button type="button" onclick="changeWaliItemQty(\'' + id + '\', 1)" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-emerald-100 text-emerald-700 font-black active:scale-90 shrink-0 transition">+</button>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              extraStafControls +
              '</div>';
          });
          listEl.innerHTML = html;
        }

        function toggleWaliCartItem(id, isChecked) {
          var row = document.querySelector('#orderItemsTableBody tr[data-id="' + id + '"]');
          if (row) {
            var cb = row.querySelector('.item-order-checkbox');
            if (cb) cb.checked = isChecked;
            calcOrderTotals();
            renderWaliCheckoutModalList(); 
          }
        }

        function toggleWaliCartAll(isChecked) {
          var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
          rows.forEach(row => {
            var cb = row.querySelector('.item-order-checkbox');
            if (cb) cb.checked = isChecked;
          });
          calcOrderTotals();
          renderWaliCheckoutModalList();
        }

        function removeSelectedWaliCartItems() {
          var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
          var anyRemoved = false;
          rows.forEach(row => {
            var cb = row.querySelector('.item-order-checkbox');
            if (cb && cb.checked) {
              row.remove();
              anyRemoved = true;
            }
          });
          
          if (anyRemoved) {
            var remaining = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
            remaining.forEach((r, i) => r.querySelector('.row-num').innerText = i + 1);
            if (remaining.length === 0) clearPoCart();
            calcOrderTotals();
            renderPoCatalogPage();
            renderWaliCheckoutModalList();
          } else {
            showToast('Pilih barang yang ingin dihapus terlebih dahulu!', 'info');
          }
        }

        function getItemSpecialStamp(it) {
          var gabungTeks = (String(it.nama || '') + ' ' + String(it.kategori || '') + ' ' + String(it.supplier || '') + ' ' + String(it.status || '') + ' ' + String(it.keterangan || '')).toLowerCase();
          // Tambahkan 'karmin' agar mendapat stempel merah BANNED
          if (gabungTeks.includes('banned') || gabungTeks.includes('boikot') || gabungTeks.includes('dilarang') || gabungTeks.includes('karmin')) return 'BANNED';
          if (gabungTeks.includes('discontinue') || gabungTeks.includes('diskontinu') || gabungTeks.includes('stop produksi') || gabungTeks.includes('nonaktif')) return 'DISCONTINUE';
          return '';
        }

        function renderPoCatalogPage() {
          toggleWaliShopeeLayout();
          var container = document.getElementById('poCatalogContainer');
          if (!container) return;

          var isWali = isWaliSantri(currentUser);
          var roleStr = String(currentUser ? currentUser.role : '').toLowerCase();
          var isKasirUser = roleStr.includes('kasir') && !isUserAdmin(currentUser) && !roleStr.includes('kepala');

          // Sembunyikan barang Banned/Karmin/Discontinue untuk Wali Santri DAN Kasir
          var sourceList = (isWali || isKasirUser)
            ? window.filteredPoItems.filter(it => getItemSpecialStamp(it) === '')
            : window.filteredPoItems;

          var totalItems = sourceList.length;
          if (totalItems === 0) {
            container.innerHTML = '<div class="p-10 flex flex-col items-center justify-center text-slate-400 bg-white rounded-2xl border border-slate-100"><i class="fa-solid fa-box-open text-4xl mb-3 text-slate-300"></i><span class="text-xs font-bold">Barang tidak ditemukan.</span></div>';
            return;
          }

          var startIndex = (window.poCurrentPage - 1) * window.poItemsPerPage;
          var endIndex = startIndex + window.poItemsPerPage;
          var itemsToRender = sourceList.slice(startIndex, endIndex);

          var html = '<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3 p-0">';

          itemsToRender.forEach(function (it) {
            // Memasang perisai &quot; pada JSON agar tidak memotong tag HTML onclick="..."
            var safeIt = JSON.stringify(it).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
            var encodedIt = encodeURIComponent(JSON.stringify(it)).replace(/'/g, "%27");
            
            var placeholderImg = 'https://placehold.co/400x400/e2e8f0/64748b?text=IM';
            var errorImg = 'https://placehold.co/400x400/fee2e2/ef4444?text=ISLAM+MART';
            var rawImg = String(it.gambar || it.image || '').trim();
            var imgUrl = placeholderImg;

            if (rawImg) {
              var gdriveMatch = rawImg.match(/(?:file\/d\/|id=)([a-zA-Z0-9_-]+)/);
              if (gdriveMatch && gdriveMatch[1]) {
                imgUrl = 'https://drive.google.com/thumbnail?id=' + gdriveMatch[1] + '&sz=w500';
              } else if (rawImg.startsWith('http') || rawImg.startsWith('data:')) {
                imgUrl = rawImg;
              } else {
                imgUrl = placeholderImg; 
              }
            }

            var stokNum = Number(it.qty || 0);
            var isHabisWali = isWali && (stokNum <= 0);
            var displayPrice = isWali ? (it.harga_jual || it.hargaJual || 0) : (it.harga_beli || it.hargaBeli || 0);
            var subInfo = isWali ? (it.kategori || 'Produk') : (it.supplier || it.kategori || '-');
            var stokBadge = isWali ? '' : '<div class="absolute top-2 left-2 z-10 flex flex-col gap-1"><span class="bg-black/60 backdrop-blur-md text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-sm">Stok: ' + stokNum + '</span></div>';

            var stampType = getItemSpecialStamp(it);
            var stampOverlayHtml = '';
            if (stampType === 'BANNED') {
              stampOverlayHtml = '<div class="absolute inset-0 bg-rose-950/35 backdrop-blur-[1px] z-20 flex items-center justify-center p-2 pointer-events-none"><div class="border-4 border-rose-600 bg-white/95 text-rose-600 font-black text-xs sm:text-sm px-3 py-1 rounded-xl uppercase tracking-widest -rotate-12 shadow-xl flex items-center gap-1"><i class="fa-solid fa-ban"></i><span>BANNED</span></div></div>';
            } else if (stampType === 'DISCONTINUE') {
              stampOverlayHtml = '<div class="absolute inset-0 bg-slate-900/35 backdrop-blur-[1px] z-20 flex items-center justify-center p-2 pointer-events-none"><div class="border-4 border-amber-500 bg-slate-900/95 text-amber-400 font-black text-[10px] sm:text-xs px-2.5 py-1 rounded-xl uppercase tracking-wider -rotate-12 shadow-xl flex items-center gap-1"><i class="fa-solid fa-circle-pause"></i><span>DISCONTINUE</span></div></div>';
            }

            // === LOGIKA VARIAN MAKANAN BASAH ===
            var namaClean = String(it.nama || '').toLowerCase().replace(/\./g, '').trim();
            var isVariantItem = ["makanan basah 2500", "makanan basah 3000", "makanan basah 4000", "makanan basah 5000", "makanan basah 9000", "tataboga 2500", "tataboga sb 2500"].includes(namaClean);
            
            var clickAction = isVariantItem ? "openVariantModal(&quot;" + encodedIt + "&quot;)" : "addItmToCart(" + safeIt + ")";
            var imgCursor = isVariantItem ? "cursor-pointer" : "";

            var qtyInCart = getCartQtyByItemId(it.id);
            var actionButtonHtml = '';
            var infoTidakTersediaHtml = '';

            if (stampType === 'BANNED') {
              actionButtonHtml = '<button type="button" disabled class="w-full py-2 bg-rose-100 text-rose-700 border border-rose-300 rounded-xl font-black text-[10px] cursor-not-allowed flex items-center justify-center gap-1"><i class="fa-solid fa-ban"></i> <span>PRODUK BANNED</span></button>';
            } else if (stampType === 'DISCONTINUE') {
              if (isWali) {
                infoTidakTersediaHtml = '<p class="text-[10px] text-slate-400 font-medium leading-snug mb-2">Produk discontinue</p>';
                actionButtonHtml = '<button type="button" disabled class="w-full py-2.5 bg-slate-400 text-white rounded-xl font-bold text-[11px] cursor-not-allowed flex items-center justify-center shadow-2xs"><span>Tidak Tersedia</span></button>';
              } else {
                actionButtonHtml = '<button type="button" disabled class="w-full py-2 bg-amber-100 text-amber-800 border border-amber-300 rounded-xl font-black text-[10px] cursor-not-allowed flex items-center justify-center gap-1"><i class="fa-solid fa-triangle-exclamation"></i> <span>DISCONTINUE</span></button>';
              }
            } else if (isHabisWali) {
              infoTidakTersediaHtml = '<p class="text-[10px] text-slate-400 font-medium leading-snug mb-2">Produk sedang habis di toko</p>';
              actionButtonHtml = '<button type="button" disabled class="w-full py-2.5 bg-slate-400 text-white rounded-xl font-bold text-[11px] cursor-not-allowed flex items-center justify-center shadow-2xs"><span>Tidak Tersedia</span></button>';
            } else if (qtyInCart > 0 && !isVariantItem) {
              actionButtonHtml = '<div class="flex items-center justify-between bg-emerald-50 border-2 border-emerald-500 rounded-xl p-1">' +
                '<button type="button" onclick="changeWaliItemQty(\'' + it.id + '\', -1)" class="w-7 h-7 rounded-lg bg-white text-emerald-800 font-black shadow-2xs active:scale-90 shrink-0">-</button>' +
                '<input type="number" value="' + qtyInCart + '" onchange="setWaliItemQtyExact(\'' + it.id + '\', this.value)" onclick="this.select()" class="w-10 text-center font-black text-xs text-emerald-900 bg-transparent outline-none border-b border-emerald-300 focus:border-emerald-600 m-0 p-0 hide-arrows">' +
                '<button type="button" onclick="changeWaliItemQty(\'' + it.id + '\', 1)" class="w-7 h-7 rounded-lg bg-emerald-600 text-white font-black shadow-2xs active:scale-90 shrink-0">+</button>' +
                '</div>';
            } else {
              var btnLabel = isVariantItem ? 'Pilih Varian' : (isWali ? '+ Beli' : '+ Order PO');
              var btnIcon = isVariantItem ? 'fa-list-ul' : 'fa-cart-plus';
              var btnColor = isVariantItem ? 'bg-orange-500 hover:bg-orange-600' : 'bg-emerald-600 hover:bg-emerald-700';
              actionButtonHtml = '<button type="button" onclick="' + clickAction + '" class="w-full py-2 ' + btnColor + ' text-white rounded-xl font-black text-[11px] shadow-xs transition active:scale-95 flex items-center justify-center gap-1.5"><i class="fa-solid ' + btnIcon + '"></i> <span class="tracking-wide">' + btnLabel + '</span></button>';
            }

            var priceHtml = (isWali && (isHabisWali || stampType === 'DISCONTINUE'))
              ? '<span class="font-bold text-slate-400 text-xs line-through">Rp' + Number(displayPrice).toLocaleString('id-ID') + '</span>'
              : '<span class="font-black text-rose-600 text-xs sm:text-sm">Rp' + Number(displayPrice).toLocaleString('id-ID') + '</span>';

            html += '<div class="bg-white rounded-2xl shadow-xs border ' + (stampType ? 'border-amber-300' : 'border-slate-200/80') + ' overflow-hidden flex flex-col hover:shadow-md transition duration-300 group">' +
              '<div onclick="' + (isVariantItem ? clickAction : '') + '" class="aspect-square bg-slate-100 relative overflow-hidden flex items-center justify-center border-b border-slate-100 ' + imgCursor + '">' +
              '<img src="' + imgUrl + '" onerror="this.src=\'' + errorImg + '\'" class="w-full h-full object-cover ' + (stampType ? 'grayscale-[35%]' : 'group-hover:scale-105') + ' transition duration-500" loading="lazy" alt="Produk">' +
              stokBadge + stampOverlayHtml +
              '</div>' +
              '<div class="p-2.5 sm:p-3 flex flex-col flex-1">' +
              '<span class="text-[9px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded w-fit mb-1 truncate max-w-full">' + subInfo + '</span>' +
              '<h4 class="font-bold text-slate-800 text-[11px] sm:text-xs leading-snug line-clamp-2 mb-1.5">' + it.nama + '</h4>' +
              '<div class="mt-auto pt-1"><div class="flex items-center justify-between mb-1.5">' + priceHtml + '</div>' +
              infoTidakTersediaHtml + actionButtonHtml +
              '</div></div></div>';
          });
          html += '</div>';

          var totalPages = Math.ceil(totalItems / window.poItemsPerPage);
          if (totalPages > 1) {
            var pageOptions = '';
            for (var p = 1; p <= totalPages; p++) {
              pageOptions += '<option value="' + p + '" ' + (p === window.poCurrentPage ? 'selected' : '') + '>Hal ' + p + '</option>';
            }

            html += '<div class="mt-3 p-3 bg-white rounded-2xl flex justify-between items-center gap-3 border border-slate-200 shadow-xs">' +
              '<span class="text-[10px] font-bold text-slate-500">Produk ' + (startIndex + 1) + '-' + Math.min(endIndex, totalItems) + '</span>' +
              '<div class="flex items-center gap-2">' +
              '<button type="button" onclick="changePoPage(-1)" class="px-3 py-1.5 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg text-[11px] font-black transition" ' + (window.poCurrentPage === 1 ? 'disabled' : '') + '>Prev</button>' +
              '<select onchange="goToPoPage(this.value)" class="text-[11px] font-black text-teal-800 bg-teal-100 px-2 py-1.5 rounded-lg border border-teal-200 outline-none cursor-pointer">' + pageOptions + '</select>' +
              '<span class="text-[11px] font-bold text-slate-500">/ ' + totalPages + '</span>' +
              '<button type="button" onclick="changePoPage(1)" class="px-3 py-1.5 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg text-[11px] font-black transition" ' + (window.poCurrentPage === totalPages ? 'disabled' : '') + '>Next</button>' +
              '</div></div>';
          }
          container.innerHTML = html;
        }

        function goToPoPage(page) {
          var newPage = parseInt(page);
          var maxPage = Math.ceil(window.filteredPoItems.length / window.poItemsPerPage);
          if (newPage >= 1 && newPage <= maxPage) {
            window.poCurrentPage = newPage;
            renderPoCatalogPage();
          }
        }

        function addItmToCart(it) {
          var tbody = document.getElementById('orderItemsTableBody');
          var existingRow = tbody.querySelector('tr[data-id="' + it.id + '"]');
          if (existingRow) {
            var qtyInput = existingRow.querySelector('.item-qty');
            qtyInput.value = Number(qtyInput.value) + 1;
            calcOrderTotals();
            renderPoCatalogPage();
            showToast(it.nama + ' ditambah', 'success');
            return;
          }
          if (document.getElementById('poCartEmptyMsg')) document.getElementById('poCartEmptyMsg').style.display = 'none';

          var isWali = isWaliSantri(currentUser);
          var tr = document.createElement('tr');
          tr.setAttribute('data-id', it.id);
          tr.className = 'hover:bg-slate-50 border-b border-slate-100';
          var rowCount = tbody.querySelectorAll('tr[data-id]').length + 1;
          var itemPrice = isWali ? (it.harga_jual || it.hargaJual || 0) : (it.harga_beli || it.hargaBeli || 0);
          var lockPriceAttr = isWali ? 'readonly class="item-price w-20 p-1.5 bg-slate-100 border rounded-lg text-xs font-bold text-right cursor-not-allowed"' : 'oninput="calcOrderTotals()" class="item-price w-20 p-1.5 bg-slate-50 border rounded-lg text-xs font-semibold text-right"';

          tr.innerHTML = '<td class="py-2 px-2 text-center"><input type="checkbox" checked onchange="calcOrderTotals()" class="item-order-checkbox w-4 h-4 text-teal-600"></td>' +
            '<td class="py-2 px-2 text-center font-bold text-slate-400 row-num">' + rowCount + '</td>' +
            '<td class="py-2 px-3"><input type="hidden" class="item-barcode" value="' + (it.barcode || '') + '"><input type="hidden" class="item-name" value="' + it.nama + '"><input type="hidden" class="item-supplier" value="' + (it.supplier || '') + '"><span class="font-bold text-slate-800 text-[11px]">' + it.nama + '</span><br><span class="text-[9px] text-slate-500 font-mono">' + (it.barcode || '-') + '</span></td>' +
            '<td class="py-2 px-2 text-center"><input type="number" min="1" value="1" oninput="calcOrderTotals()" class="item-qty w-14 p-1.5 bg-slate-50 border rounded-lg text-xs font-bold text-center"></td>' +
            '<td class="py-2 px-2"><select onchange="calcOrderTotals()" class="item-unit w-full p-1.5 bg-slate-50 border rounded-lg text-[10px] font-semibold"><option value="Pcs">Pcs</option><option value="Lusin (12 pcs)">Lusin (12 pcs)</option><option value="Renceng (10 pcs)">Renceng (10 pcs)</option><option value="Dus (24 pcs)">Dus (24 pcs)</option><option value="Dus (30 pcs)">Dus (30 pcs)</option><option value="Dus (40 pcs)">Dus (40 pcs)</option><option value="Dus (60 pcs)">Dus (60 pcs)</option><option value="Pack">Pack</option><option value="Pack (10 pcs)">Pack (10 pcs)</option><option value="Pack (12 pcs)">Pack (12 pcs)</option><option value="Bal">Bal</option><option value="Kg">Kg</option></select></td>' +
            '<td class="py-2 px-2"><input type="number" min="0" step="any" value="' + itemPrice + '" ' + lockPriceAttr + '></td>' +
            '<td class="py-2 px-3 text-right font-bold text-slate-800 item-subtotal">Rp ' + Number(itemPrice).toLocaleString('id-ID') + '</td>' +
            '<td class="py-2 px-2 text-center"><button type="button" onclick="removePoCartItem(this)" class="p-1.5 text-slate-400 hover:text-red-600"><i class="fa-solid fa-trash-can"></i></button></td>';
          tbody.appendChild(tr);
          calcOrderTotals();
          renderPoCatalogPage();
          showToast('Masuk keranjang!', 'success');
        }

        function removePoCartItem(btn) {
          btn.closest('tr').remove();
          var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
          rows.forEach((r, i) => r.querySelector('.row-num').innerText = i + 1);
          if (rows.length === 0) clearPoCart();
          calcOrderTotals();
          renderPoCatalogPage();
        }

        function toggleSelectAllOrderItems(masterCb) {
          document.querySelectorAll('.item-order-checkbox').forEach(cb => cb.checked = masterCb.checked);
          calcOrderTotals();
        }

        function calcOrderTotals() {
          var rows = document.querySelectorAll('#orderItemsTableBody tr[data-id]');
          var totalQty = 0, totalEst = 0;
          rows.forEach(r => {
            var cb = r.querySelector('.item-order-checkbox'), isChecked = !cb || cb.checked;
            var q = Number(r.querySelector('.item-qty').value) || 0, mult = getUnitMultiplier(r.querySelector('.item-unit').value), p = Number(r.querySelector('.item-price').value) || 0, sub = q * p * mult;
            r.querySelector('.item-subtotal').innerText = 'Rp ' + sub.toLocaleString('id-ID');
            if (isChecked) { r.classList.remove('opacity-40', 'bg-slate-50'); totalQty += q; totalEst += sub; }
            else { r.classList.add('opacity-40', 'bg-slate-50'); }
          });
          if (document.getElementById('orderTotalQtySummary')) document.getElementById('orderTotalQtySummary').innerText = totalQty;
          if (document.getElementById('orderTotalEstSummary')) document.getElementById('orderTotalEstSummary').innerText = 'Rp ' + totalEst.toLocaleString('id-ID');

          // Tampilkan Bar Checkout Melayang & Badge Keranjang Ala Shopee untuk SEMUA USER
          var floatBar = document.getElementById('waliFloatingCheckoutBar');
          var topBadge = document.getElementById('waliTopCartBadge');
          if (topBadge) {
            topBadge.innerText = totalQty;
            topBadge.style.display = totalQty > 0 ? 'flex' : 'none';
          }
          if (floatBar) {
            floatBar.style.display = (totalQty > 0 && activeTab === 'order-create') ? 'block' : 'none';
          }
          if (document.getElementById('waliFloatQtyBadge')) document.getElementById('waliFloatQtyBadge').innerText = totalQty;
          if (document.getElementById('waliFloatTotalRp')) document.getElementById('waliFloatTotalRp').innerText = 'Rp ' + totalEst.toLocaleString('id-ID');
          if (document.getElementById('waliCheckoutModalTotalRp')) document.getElementById('waliCheckoutModalTotalRp').innerText = 'Rp ' + totalEst.toLocaleString('id-ID');
        }

        // =========================================================================
        // KONFIGURASI REKENING, QRIS & NOMOR WA HP MASING-MASING TOKO (BANIN & BANAT)
        // =========================================================================
        var REKENING_TOKO = {
          Banin: {
            bank: 'BRI (Bank Rakyat Indonesia)',
            norek: '010701001454563',
            atas_nama: 'BARSONO',
            qris_statis: '00020101021126580013ID.CO.BRI.WWW01189360000200407365350208407365350303UMI51440014ID.CO.QRIS.WWW0215ID10232911548710303UMI5204549953033605802ID5916ISLAM MART PUTRA6007CIREBON61054517262070703A01630468B5'
          },
          Banat: {
            bank: 'BRI (Bank Rakyat Indonesia)',
            norek: '010701001453567',
            atas_nama: 'BARSONO',
            qris_statis: '00020101021126580013ID.CO.BRI.WWW01189360000200407365320208407365320303UMI51440014ID.CO.QRIS.WWW0215ID10232911548550303UMI5204549953033605802ID5916ISLAM MART PUTRI6007CIREBON61054517262070703A01630449C5'
          }
        };

        // NOMOR WA HP IM BANIN DAN IM BANAT:
        var WA_ADMIN_KONFIRMASI = {
          Banin: '081399128497', // Nomor WA HP Toko IM Banin
          Banat: '082214011329'  // Nomor WA HP Toko IM Banat
        };

        function getStoreWaNumber(unitIM) {
          var cleanUnit = (String(unitIM || '').toLowerCase() === 'banat') ? 'Banat' : 'Banin';
          return WA_ADMIN_KONFIRMASI[cleanUnit] || WA_ADMIN_KONFIRMASI.Banin;
        }

        // Rumus Standar QRIS Bank Indonesia (EMVCo CRC16-CCITT) untuk Nominal Otomatis
        function hitungCRC16QRIS(str) {
          var crc = 0xFFFF;
          for (var c = 0; c < str.length; c++) {
            crc ^= str.charCodeAt(c) << 8;
            for (var i = 0; i < 8; i++) {
              if (crc & 0x8000) crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
              else crc = (crc << 1) & 0xFFFF;
            }
          }
          return crc.toString(16).toUpperCase().padStart(4, '0');
        }

        function buatQrisDinamisNominal(qrisStatis, nominalBulat) {
          var raw = String(qrisStatis || '').trim();
          if (!raw.startsWith('000201')) return '';

          var idx6304 = raw.lastIndexOf('6304');
          if (idx6304 === -1) return '';
          var body = raw.substring(0, idx6304);

          body = body.replace('010211', '010212');

          var amtStr = String(Math.round(Number(nominalBulat) || 0));
          var tag54 = '54' + String(amtStr.length).padStart(2, '0') + amtStr;

          var splitParts = body.split('5802ID');
          if (splitParts.length < 2) return '';
          var payloadBaru = splitParts[0] + tag54 + '5802ID' + splitParts.slice(1).join('5802ID') + '6304';

          return payloadBaru + hitungCRC16QRIS(payloadBaru);
        }

        async function submitPurchaseOrder(e) {
          e.preventDefault();
          var items = [], totalQ = 0, totalE = 0;

          document.querySelectorAll('#orderItemsTableBody tr[data-id]').forEach(r => {
            var cb = r.querySelector('.item-order-checkbox');
            if (cb && !cb.checked) return;
            var q = Number(r.querySelector('.item-qty').value) || 0;
            var u = r.querySelector('.item-unit').value;
            var m = getUnitMultiplier(u);
            var p = Number(r.querySelector('.item-price').value) || 0;

            if (q > 0) {
              totalQ += q;
              totalE += (q * p * m);
              items.push({
                barcode: r.querySelector('.item-barcode').value,
                nama: r.querySelector('.item-name').value,
                supplier: r.querySelector('.item-supplier').value,
                qty: q,
                satuan: u,
                multiplier: m,
                harga: p,
                subtotal: q * p * m
              });
            }
          });

          if (items.length === 0) return showToast('Keranjang masih kosong!', 'error');

          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          var prefixKode = isWali ? 'SNT-' : 'PO-';
          var supplierOrSantri = document.getElementById('orderSupplier').value.trim();

          // Kunci otomatis Unit Toko sesuai unit santri (Banin / Banat) jika Wali Santri yang belanja
          var unitIM = isWali
            ? (currentUser.im || 'Banin')
            : (document.getElementById('orderIM').value || 'Banin');

          if (isWali && !supplierOrSantri) {
            supplierOrSantri = currentUser.info_santri || currentUser.nama_santri || '';
          }

          // Generate Kode Unik 3 Digit (101 - 999) khusus untuk Belanja Wali Santri
          var kodeUnik = isWali ? (Math.floor(Math.random() * 899) + 101) : 0;
          var totalTransferUnik = totalE + kodeUnik;
          var rekInfo = REKENING_TOKO[unitIM] || REKENING_TOKO.Banin;

          var catatanUser = document.getElementById('orderCatatan').value.trim();
          var catatanFinal = isWali
            ? ('[TF ' + rekInfo.bank + ' ' + rekInfo.norek + ' | Belanja: Rp' + totalE.toLocaleString('id-ID') + ' + Kode Unik: ' + kodeUnik + ' = TOTAL TF: Rp' + totalTransferUnik.toLocaleString('id-ID') + '] ' + catatanUser).trim()
            : catatanUser;

          var noPoGenerated = prefixKode + Date.now().toString().slice(-6);
          var payload = {
            no_po: noPoGenerated,
            tanggal: document.getElementById('orderTanggal').value,
            supplier: isWali ? ('Santri: ' + supplierOrSantri) : (supplierOrSantri || '-'),
            no_wa_supplier: document.getElementById('orderNoWaSupplier').value.trim(),
            im: unitIM,
            catatan: catatanFinal,
            nama_pemohon: currentUser.nama,
            username_pemohon: currentUser.username,
            status: 'Diajukan',
            estimasi_total: totalTransferUnik,
            total_qty: totalQ,
            items: items
          };

          showLoading(isWali ? 'Memproses pesanan & kode unik transfer...' : 'Mengajukan PO...');
          try {
            const { error } = await supaClient.from('orders').insert([payload]);
            hideLoading();
            if (error) throw error;

            window.isOrdersLoaded = false;
            resetOrderForm();

            if (isWali) {
              showWaliTransferModal(payload, totalE, kodeUnik, totalTransferUnik, rekInfo);
            } else {
              showToast('PO Berhasil Diajukan!', 'success');
              switchTab('order-history');
            }
          } catch (err) {
            hideLoading();
            showToast('Gagal: ' + err.message, 'error');
          }
        }

        window.waliTransferTimerInterval = null;
        window.selectedWaliAkadKodeUnik = 'Infaq / Shadaqah untuk Pondok';

        function stopWaliTransferCountdown() {
          if (window.waliTransferTimerInterval) {
            clearInterval(window.waliTransferTimerInterval);
            window.waliTransferTimerInterval = null;
          }
        }

        // Fungsi Bunyi Alarm Peringatan + Getar HP saat waktu tersisa 2 menit
        function triggerWaliTwoMinutesWarning() {
          // 1. Getarkan HP (3 kali getaran panjang) jika dibuka di Android/HP yang mendukung
          if (navigator.vibrate) {
            try { navigator.vibrate([400, 150, 400, 150, 500]); } catch (e) { }
          }

          // 2. Bunyikan nada alarm "Beep-Beep-Beep" menggunakan Web Audio API (Tanpa perlu file MP3)
          try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
              var ctx = new AudioCtx();
              [0, 0.35, 0.7].forEach(function (delay) {
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(880, ctx.currentTime + delay); // Nada tinggi A5 yang jelas
                gain.gain.setValueAtTime(0.35, ctx.currentTime + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.25);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + delay);
                osc.stop(ctx.currentTime + delay + 0.25);
              });
            }
          } catch (e) { }

          // 3. Beri efek kedip pada kotak timer & munculkan notifikasi peringatan di layar
          var timerEl = document.getElementById('tfCountdownTimer');
          if (timerEl) {
            timerEl.className = 'font-mono font-black text-sm sm:text-base text-amber-300 bg-rose-700 px-2.5 py-0.5 rounded-lg shadow-md animate-bounce ring-2 ring-amber-400';
          }
          showToast('⚠️ Waktu pembayaran tersisa 2 menit lagi! Segera selesaikan pembayaran Anda.', 'error');
        }

        // Fungsi Bunyi Alarm Peringatan + Getar HP saat waktu tersisa 2 menit
        function triggerWaliTwoMinutesWarning() {
          // 1. Getarkan HP (3 kali getaran panjang) jika dibuka di Android/HP yang mendukung
          if (navigator.vibrate) {
            try { navigator.vibrate([400, 150, 400, 150, 500]); } catch (e) { }
          }

          // 2. Bunyikan nada alarm "Beep-Beep-Beep" menggunakan Web Audio API (Tanpa perlu file MP3)
          try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
              var ctx = new AudioCtx();
              [0, 0.35, 0.7].forEach(function (delay) {
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(880, ctx.currentTime + delay); // Nada tinggi A5 yang jelas
                gain.gain.setValueAtTime(0.35, ctx.currentTime + delay);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.25);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + delay);
                osc.stop(ctx.currentTime + delay + 0.25);
              });
            }
          } catch (e) { }

          // 3. Beri efek kedip pada kotak timer & munculkan notifikasi peringatan di layar
          var timerEl = document.getElementById('tfCountdownTimer');
          if (timerEl) {
            timerEl.className = 'font-mono font-black text-sm sm:text-base text-amber-300 bg-rose-700 px-2.5 py-0.5 rounded-lg shadow-md animate-bounce ring-2 ring-amber-400';
          }
          showToast('⚠️ Waktu pembayaran tersisa 2 menit lagi! Segera selesaikan pembayaran Anda.', 'error');
        }

        function startWaliTransferCountdown(seconds) {
          stopWaliTransferCountdown();
          var remaining = seconds || 600; // Default 10 menit (600 detik)
          var timerEl = document.getElementById('tfCountdownTimer');

          if (timerEl) {
            timerEl.className = 'font-mono font-black text-sm sm:text-base text-white bg-rose-600 px-2.5 py-0.5 rounded-lg shadow-2xs';
          }

          function updateDisplay() {
            if (!timerEl) return;
            var m = String(Math.floor(remaining / 60)).padStart(2, '0');
            var s = String(remaining % 60).padStart(2, '0');
            timerEl.innerText = m + ':' + s;
          }

          updateDisplay();
          window.waliTransferTimerInterval = setInterval(async function () {
            remaining--;

            // Tepat saat waktu tersisa 2 menit (120 detik), bunyikan suara & getarkan HP!
            if (remaining === 120) {
              triggerWaliTwoMinutesWarning();
            }

            if (remaining <= 0) {
              stopWaliTransferCountdown();
              if (timerEl) timerEl.innerText = '00:00';
              await autoExpireWaliTransfer();
            } else {
              updateDisplay();
            }
          }, 1000);
        }

        async function autoExpireWaliTransfer() {
          var d = window.lastWaliOrderData;
          closeModal('waliTransferModal');
          if (!d || !d.order || !d.order.no_po) return;

          showLoading('Waktu pembayaran 10 menit habis. Membatalkan pesanan otomatis...');
          try {
            await supaClient.from('orders').delete().eq('no_po', d.order.no_po);
            hideLoading();
            window.lastWaliOrderData = null;
            window.isOrdersLoaded = false;
            showToast('Waktu pembayaran (10 menit) telah habis! Pesanan ' + d.order.no_po + ' otomatis dibatalkan.', 'error');
            if (activeTab === 'order-history') {
              loadOrdersTable(true);
            }
          } catch (err) {
            hideLoading();
            showToast('Gagal membatalkan otomatis: ' + err.message, 'error');
          }
        }

        async function onWaliAkadKodeUnikChange(akadChoice) {
          window.selectedWaliAkadKodeUnik = akadChoice;
          var d = window.lastWaliOrderData;
          if (!d || !d.order || !d.order.no_po) return;

          // Perbarui keterangan catatan pesanan di database agar Kasir tahu apakah kode unik diinfaqkan atau diberi permen
          var baseCatatan = String(d.order.catatan || '').replace(/\s*\|\s*AKAD KODE UNIK:[^\]]+/i, '');
          if (baseCatatan.includes(']')) {
            baseCatatan = baseCatatan.replace(']', ' | AKAD KODE UNIK: ' + akadChoice + ']');
          } else {
            baseCatatan = '[AKAD KODE UNIK: ' + akadChoice + '] ' + baseCatatan;
          }
          d.order.catatan = baseCatatan;

          try {
            await supaClient.from('orders').update({ catatan: baseCatatan }).eq('no_po', d.order.no_po);
          } catch (e) { }
        }

        function showWaliTransferModal(orderData, subTotal, kodeUnik, totalTf, rekInfo) {
          var unitToko = (String(orderData.im || '').toLowerCase() === 'banat') ? 'Banat' : 'Banin';
          var noWaToko = getStoreWaNumber(unitToko);

          // Set default akad pilihan pertama (Infaq Pondok)
          window.selectedWaliAkadKodeUnik = 'Infaq / Shadaqah untuk Pondok';
          var radios = document.querySelectorAll('input[name="waliAkadKodeUnik"]');
          if (radios.length > 0) radios[0].checked = true;

          window.lastWaliOrderData = { order: orderData, subTotal: subTotal, kodeUnik: kodeUnik, totalTf: totalTf, rekInfo: rekInfo, noWaToko: noWaToko };
          window.lastUniqueTransferAmount = totalTf;

          // Simpan pilihan akad default ke catatan order
          onWaliAkadKodeUnikChange(window.selectedWaliAkadKodeUnik);

          if (document.getElementById('tfModalNoPo')) document.getElementById('tfModalNoPo').innerText = orderData.no_po;
          if (document.getElementById('tfBankName')) document.getElementById('tfBankName').innerText = rekInfo.bank;
          if (document.getElementById('tfRekeningNum')) document.getElementById('tfRekeningNum').innerText = rekInfo.norek;
          if (document.getElementById('tfRekeningName')) document.getElementById('tfRekeningName').innerText = 'a.n. ' + rekInfo.atas_nama;
          if (document.getElementById('tfSubTotal')) document.getElementById('tfSubTotal').innerText = 'Rp ' + Number(subTotal).toLocaleString('id-ID');
          if (document.getElementById('tfKodeUnik')) document.getElementById('tfKodeUnik').innerText = '+ Rp ' + kodeUnik;
          if (document.getElementById('tfAkadNominalLabel')) document.getElementById('tfAkadNominalLabel').innerText = 'Rp ' + kodeUnik;
          if (document.getElementById('tfTotalBayar')) document.getElementById('tfTotalBayar').innerText = 'Rp ' + Number(totalTf).toLocaleString('id-ID');

          // Tampilkan Nomor WA IM Banin / IM Banat sesuai unit santri
          if (document.getElementById('tfWaStoreLabel')) {
            document.getElementById('tfWaStoreLabel').innerHTML = '<i class="fa-brands fa-whatsapp text-emerald-600 mr-1"></i>WA Kasir IM ' + unitToko + ':';
          }
          if (document.getElementById('tfWaStoreNumber')) {
            document.getElementById('tfWaStoreNumber').innerText = noWaToko;
          }
          if (document.getElementById('tfBtnWaText')) {
            document.getElementById('tfBtnWaText').innerText = 'Kirim Bukti TF ke WA IM ' + unitToko;
          }

          // GENERATE QR OTOMATIS SESUAI NOMINAL & UNIT TOKO (BANIN / BANAT)
          var qrisImgEl = document.getElementById('tfQrisImg');
          var qrisTitleEl = document.getElementById('tfQrisStoreTitle');
          var qrisBadgeEl = document.getElementById('tfQrisBadgeMode');
          var qrisHintEl = document.getElementById('tfQrisHint');

          if (qrisTitleEl) qrisTitleEl.innerText = 'QR PEMBAYARAN IM ' + unitToko.toUpperCase();

          var kodeQrisDinamis = rekInfo.qris_statis ? buatQrisDinamisNominal(rekInfo.qris_statis, totalTf) : '';
          var qrDataString = '';

          if (kodeQrisDinamis) {
            qrDataString = kodeQrisDinamis;
            if (qrisBadgeEl) {
              qrisBadgeEl.innerText = 'QRIS NOMINAL OTOMATIS';
              qrisBadgeEl.className = 'text-[9px] font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full';
            }
            if (qrisHintEl) {
              qrisHintEl.innerHTML = 'Scan dengan <b>BRImo / BSI / BCA / Livin / Dana / GoPay</b>.<br>Tujuan <b>IM ' + unitToko + '</b> & nominal <b>Rp ' + Number(totalTf).toLocaleString('id-ID') + '</b> langsung terisi otomatis!';
            }
          } else {
            qrDataString = 'TRANSFER ' + rekInfo.bank + ' | No.Rek: ' + rekInfo.norek + ' (a.n. ' + rekInfo.atas_nama + ') | Nominal: Rp ' + Number(totalTf).toLocaleString('id-ID') + ' | Order: ' + orderData.no_po;
            if (qrisBadgeEl) {
              qrisBadgeEl.innerText = 'QR RINCIAN TRANSFER';
              qrisBadgeEl.className = 'text-[9px] font-black bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full';
            }
            if (qrisHintEl) {
              qrisHintEl.innerHTML = 'Transfer senilai <b>Rp ' + Number(totalTf).toLocaleString('id-ID') + '</b> ke rekening <b>' + rekInfo.bank + ' ' + rekInfo.norek + '</b> (a.n. ' + rekInfo.atas_nama + ').';
            }
          }

          if (qrisImgEl) {
            qrisImgEl.src = 'https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=10&data=' + encodeURIComponent(qrDataString);
          }

          openModal('waliTransferModal');
          // Jalankan timer hitung mundur 10 menit (600 detik)
          startWaliTransferCountdown(600);
        }

        function copyTextToClipboard(txt, label) {
          navigator.clipboard.writeText(String(txt)).then(() => {
            showToast(label + ' berhasil disalin!', 'success');
          }).catch(() => {
            showToast('Gagal menyalin teks', 'error');
          });
        }

        async function cancelCurrentWaliTransfer() {
          var d = window.lastWaliOrderData;
          if (!d || !d.order || !d.order.no_po) {
            stopWaliTransferCountdown();
            closeModal('waliTransferModal');
            return;
          }

          if (!confirm('Yakin ingin membatalkan transaksi pesanan ' + d.order.no_po + ' ini?')) return;

          stopWaliTransferCountdown();
          showLoading('Membatalkan pesanan...');
          try {
            const { error } = await supaClient
              .from('orders')
              .delete()
              .eq('no_po', d.order.no_po);

            hideLoading();
            if (error) throw error;

            window.lastWaliOrderData = null;
            window.isOrdersLoaded = false;
            closeModal('waliTransferModal');
            showToast('Transaksi pesanan ' + d.order.no_po + ' berhasil dibatalkan.', 'info');

            if (activeTab === 'order-history') {
              loadOrdersTable(true);
            }
          } catch (err) {
            hideLoading();
            showToast('Gagal membatalkan pesanan: ' + err.message, 'error');
          }
        }

        function confirmTransferViaWA() {
          stopWaliTransferCountdown(); // Hentikan timer karena Wali Santri sudah konfirmasi bayar
          var d = window.lastWaliOrderData;
          if (!d) return;
          sendWaliPaymentConfirmationWA(d.order, d.subTotal, d.kodeUnik, d.totalTf, d.rekInfo);
        }

        function sendWaliPaymentConfirmationWA(o, subTotal, kodeUnik, totalTf, rekInfo) {
          var unitToko = (String(o.im || '').toLowerCase() === 'banat') ? 'Banat' : 'Banin';
          var rek = rekInfo || REKENING_TOKO[unitToko] || REKENING_TOKO.Banin;
          var akadPilihan = window.selectedWaliAkadKodeUnik || 'Infaq / Shadaqah untuk Pondok';
          var rincianBarang = '';
          (o.items || []).forEach((it, idx) => {
            rincianBarang += (idx + 1) + '. ' + it.nama + ' (' + it.qty + ' ' + (it.satuan || 'Pcs') + ')\n';
          });

          var msg = "*KONFIRMASI TRANSFER BELANJA SANTRI - IM " + unitToko.toUpperCase() + "*\n" +
            "No. Pesanan: *" + o.no_po + "*\n" +
            "Tanggal: " + o.tanggal + "\n" +
            "Penerima: *" + o.supplier + "*\n" +
            "Unit Toko: *Islam Mart " + unitToko + "*\n\n" +
            (rincianBarang ? "*Daftar Pesanan:*\n" + rincianBarang + "\n" : "") +
            "*Rincian Pembayaran:*\n" +
            (subTotal ? "Total Belanja: Rp " + Number(subTotal).toLocaleString('id-ID') + "\n" : "") +
            (kodeUnik ? "Kode Unik: *" + kodeUnik + "*\n" : "") +
            "*TOTAL TRANSFER: Rp " + Number(totalTf || o.estimasi_total || 0).toLocaleString('id-ID') + "*\n" +
            "Akad Kode Unik: *" + akadPilihan + "*\n" +
            "Tujuan: " + rek.bank + " (" + rek.norek + ")\n\n" +
            "Berikut saya lampirkan bukti transfernya. Mohon diproses untuk ananda, terima kasih.";

          var storePhone = getStoreWaNumber(unitToko).replace(/[^0-9]/g, '');
          if (storePhone.startsWith('0')) storePhone = '62' + storePhone.substring(1);
          window.open("https://api.whatsapp.com/send?phone=" + storePhone + "&text=" + encodeURIComponent(msg), '_blank');
        }

        function sendWaliOrderWaById(orderId) {
          var o = cachedOrdersList.find(x => String(x.id) === String(orderId));
          if (!o) return;
          sendWaliPaymentConfirmationWA(o, null, null, o.estimasi_total, null);
        }

        // Fungsi kirim bukti TF dari tabel Riwayat Pembelanjaan Wali Santri
        function sendWaliOrderWaById(orderId) {
          var o = cachedOrdersList.find(x => String(x.id) === String(orderId));
          if (!o) return;
          sendWaliPaymentConfirmationWA(o, null, null, o.estimasi_total, null);
        }

        window.activeOrderHistoryType = 'PO'; // 'PO' (Supplier) atau 'SNT' (Santri)

        function switchOrderHistoryType(type) {
          window.activeOrderHistoryType = type;
          var btnPO = document.getElementById('btnTabHistPO');
          var btnSNT = document.getElementById('btnTabHistSNT');

          if (type === 'SNT') {
            if (btnSNT) btnSNT.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-white text-emerald-800 shadow-sm';
            if (btnPO) btnPO.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-500 hover:text-teal-700';
            if (document.getElementById('orderHistoryTitleText')) document.getElementById('orderHistoryTitleText').innerText = 'Daftar Riwayat Pesanan Kebutuhan Santri';
            if (document.getElementById('orderHistoryDescText')) document.getElementById('orderHistoryDescText').innerText = 'Pantau pesanan wali santri, status pembayaran transfer, dan unggah foto bukti serah terima paket santri.';
            if (document.getElementById('thOrderKode')) document.getElementById('thOrderKode').innerText = 'No. Pesanan';
            if (document.getElementById('thOrderTujuan')) document.getElementById('thOrderTujuan').innerText = 'Identitas Santri Penerima';
            if (document.getElementById('thOrderPemohon')) document.getElementById('thOrderPemohon').innerText = 'Wali Pemesan';
          } else {
            if (btnPO) btnPO.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-white text-teal-800 shadow-sm';
            if (btnSNT) btnSNT.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-500 hover:text-emerald-700';
            if (document.getElementById('orderHistoryTitleText')) document.getElementById('orderHistoryTitleText').innerText = 'Daftar Riwayat Orderan Barang (PO Supplier)';
            if (document.getElementById('orderHistoryDescText')) document.getElementById('orderHistoryDescText').innerText = 'Pantau status persetujuan PO toko, cetak surat pesanan, atau kirim PO ke distributor/supplier.';
            if (document.getElementById('thOrderKode')) document.getElementById('thOrderKode').innerText = 'Nomor PO';
            if (document.getElementById('thOrderTujuan')) document.getElementById('thOrderTujuan').innerText = 'Distributor / Supplier';
            if (document.getElementById('thOrderPemohon')) document.getElementById('thOrderPemohon').innerText = 'Petugas Pemohon';
          }
          renderOrdersTable(cachedOrdersList);
        }

        function openWaliDatePicker() {
          var inp = document.getElementById('waliMonthPickerInput');
          if (inp && typeof inp.showPicker === 'function') {
            try { inp.showPicker(); } catch (e) { inp.focus(); inp.click(); }
          }
        }

        function onWaliMonthIconChange(val) {
          var mainMonth = document.getElementById('filterOrderMonth');
          if (mainMonth) mainMonth.value = val;
          loadOrdersTable(true);
        }

        async function loadOrdersTable(forceRefresh) {
          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          var lockedUnit = typeof getUserLockedUnit === 'function' ? getUserLockedUnit(currentUser) : null;

          var switcher = document.getElementById('orderHistoryTabSwitcher');
          var stafFilters = document.getElementById('stafOrderHistoryFilters');
          var waliCalBtn = document.getElementById('waliCalendarIconWrap');
          var thPemohon = document.getElementById('thOrderPemohon');
          var thUnit = document.getElementById('thOrderUnit');
          var tblEl = document.getElementById('ordersHistoryMainTable');
          var selOrderIM = document.getElementById('filterOrderIM');

          // Kunci dropdown Unit di Riwayat Pesanan jika yang login adalah Kasir / Gudang (Banin atau Banat)
          if (lockedUnit && selOrderIM) {
            selOrderIM.value = lockedUnit;
            selOrderIM.style.display = 'none';
          } else if (selOrderIM) {
            selOrderIM.style.display = '';
          }

          if (isWali) {
            window.activeOrderHistoryType = 'SNT';
            if (switcher) switcher.style.display = 'none';
            if (stafFilters) stafFilters.style.display = 'none';
            if (waliCalBtn) waliCalBtn.style.display = 'block';
            if (thPemohon) thPemohon.style.display = 'none';
            if (thUnit) thUnit.style.display = 'none';
            if (tblEl) tblEl.className = 'w-full text-left text-xs min-w-[520px]';

            if (document.getElementById('filterOrderStatus')) document.getElementById('filterOrderStatus').value = 'ALL';
            if (selOrderIM) selOrderIM.value = 'ALL';
            if (document.getElementById('waliMonthPickerInput') && document.getElementById('filterOrderMonth')) {
              document.getElementById('waliMonthPickerInput').value = document.getElementById('filterOrderMonth').value;
            }

            if (document.getElementById('orderHistoryTitleText')) document.getElementById('orderHistoryTitleText').innerText = 'Riwayat Pembelanjaan Putra/Putri Anda';
            if (document.getElementById('orderHistoryDescText')) document.getElementById('orderHistoryDescText').innerText = 'Pantau status paket dan lihat foto bukti penerimaan barang oleh santri.';
            if (document.getElementById('thOrderKode')) document.getElementById('thOrderKode').innerText = 'No. Pesanan';
            if (document.getElementById('thOrderTujuan')) document.getElementById('thOrderTujuan').innerText = 'Santri Penerima';
          } else {
            if (switcher) switcher.style.display = 'grid';
            if (stafFilters) stafFilters.style.display = 'flex';
            if (waliCalBtn) waliCalBtn.style.display = 'none';
            if (thPemohon) thPemohon.style.display = '';
            if (thUnit) thUnit.style.display = '';
            if (tblEl) tblEl.className = 'w-full text-left text-xs min-w-[750px]';
          }

          if (forceRefresh === false && window.isOrdersLoaded) {
            renderOrdersTable(cachedOrdersList);
            return;
          }

          var colCount = isWali ? 6 : 8;
          var tbody = document.getElementById('ordersTableBody');
          if (tbody) tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="py-10 text-center text-teal-600 font-bold"><i class="fa-solid fa-circle-notch fa-spin text-3xl mb-3 block"></i>Mengambil data pesanan...</td></tr>';

          var st = document.getElementById('filterOrderStatus').value;
          var im = lockedUnit ? lockedUnit : (selOrderIM ? selOrderIM.value : 'ALL');
          var m = document.getElementById('filterOrderMonth').value;

          try {
            // HEMAT EGRESS: Ambil data teks saja tanpa kolom bukti_foto
            let query = supaClient.from('orders').select('id, created_at, no_po, tanggal, supplier, no_wa_supplier, im, catatan, nama_pemohon, username_pemohon, status, estimasi_total, total_qty, items, waktu_diterima, petugas_serah').order('created_at', { ascending: false }).limit(100);
            if (!isWali && st !== 'ALL') query = query.eq('status', st);
            if (!isWali && im !== 'ALL') query = query.eq('im', im);
            if (m) {
              var ld = new Date(m.split('-')[0], m.split('-')[1], 0).getDate();
              query = query.gte('tanggal', m + '-01').lte('tanggal', m + '-' + ld);
            }
            if (isWali) {
              query = query.eq('username_pemohon', currentUser.username);
            }

            const { data, error } = await query;
            if (error) throw error;
            window.isOrdersLoaded = true;
            cachedOrdersList = data || [];
            renderOrdersTable(cachedOrdersList);
          } catch (err) { if (tbody) tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="py-6 text-center text-red-500 font-bold">Koneksi gagal: ' + err.message + '</td></tr>'; }
        }

        function openOrderById(id) {
          var o = cachedOrdersList.find(x => String(x.id) === String(id));
          if (o) viewOrderDetail(o);
        }

        function openSerahTerimaById(id) {
          var o = cachedOrdersList.find(x => String(x.id) === String(id));
          if (o) openSerahTerimaModal(o);
        }

        // Pop-up khusus melihat Foto Bukti Serah Terima (Unduh Foto On-Demand / Hemat Egress)
        async function viewFotoBuktiById(id) {
          var o = cachedOrdersList.find(x => String(x.id) === String(id));
          if (!o) return;

          // Jika foto belum ada di memori HP/Browser, unduh 1 foto ini saja dari Supabase
          if (!o.bukti_foto) {
            showLoading('Mengambil foto bukti...');
            try {
              const { data, error } = await supaClient.from('orders').select('bukti_foto').eq('id', id).single();
              hideLoading();
              if (error || !data || !data.bukti_foto) {
                return showToast('Foto bukti belum tersedia untuk pesanan ini.', 'info');
              }
              o.bukti_foto = data.bukti_foto; // Simpan di memori agar klik kedua tidak pakai kuota lagi
            } catch (err) {
              hideLoading();
              return showToast('Gagal memuat foto: ' + err.message, 'error');
            }
          }

          var modal = document.getElementById('fotoBuktiViewerModal');
          if (!modal) {
            modal = document.createElement('div');
            modal.id = 'fotoBuktiViewerModal';
            modal.className = 'fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4';
            document.body.appendChild(modal);
          }

          modal.innerHTML = `
          <div class="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 animate-fadeIn">
            <div class="bg-gradient-to-r from-emerald-700 to-teal-800 p-4 text-white flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center text-base">
                  <i class="fa-solid fa-camera-retro"></i>
                </div>
                <div>
                  <h3 class="text-sm font-black">Bukti Paket Diterima Santri</h3>
                  <p class="text-[10px] text-emerald-100 font-mono">${o.no_po} • Islam Mart ${o.im || ''}</p>
                </div>
              </div>
              <button type="button" onclick="closeModal('fotoBuktiViewerModal')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white">
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div class="p-4 space-y-3 bg-slate-50">
              <div class="rounded-2xl overflow-hidden border-2 border-emerald-200 bg-black flex items-center justify-center max-h-[60vh]">
                <img src="${o.bukti_foto}" alt="Foto Bukti" class="w-full h-auto max-h-[60vh] object-contain">
              </div>

              <div class="bg-white p-3.5 rounded-2xl border border-slate-200 text-xs space-y-1.5">
                <div class="flex justify-between">
                  <span class="text-slate-400 font-bold">Penerima:</span>
                  <span class="font-black text-slate-800 text-right">${o.supplier || '-'}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-slate-400 font-bold">Waktu Diterima:</span>
                  <span class="font-bold text-emerald-700">${o.waktu_diterima || 'Selesai Diserahkan'}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-slate-400 font-bold">Petugas Serah:</span>
                  <span class="font-semibold text-slate-700">${o.petugas_serah || 'Kasir Islam Mart'}</span>
                </div>
              </div>

              <button type="button" onclick="closeModal('fotoBuktiViewerModal')" class="w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black uppercase tracking-wider">
                Tutup Foto
              </button>
            </div>
          </div>
        `;
          openModal('fotoBuktiViewerModal');
        }

        function renderOrdersTable(list) {
          cachedOrdersList = list || [];
          var tbody = document.getElementById('ordersTableBody'); if (!tbody) return;

          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          var lockedUnit = (!isWali && typeof getUserLockedUnit === 'function') ? getUserLockedUnit(currentUser) : null;
          var unitFilteredList = lockedUnit
            ? cachedOrdersList.filter(o => String(o.im || '').toLowerCase() === lockedUnit.toLowerCase())
            : cachedOrdersList;

          var listSNT = unitFilteredList.filter(o => String(o.no_po || '').toUpperCase().startsWith('SNT-') || String(o.supplier || '').toLowerCase().startsWith('santri:'));
          var listPO = unitFilteredList.filter(o => !(String(o.no_po || '').toUpperCase().startsWith('SNT-') || String(o.supplier || '').toLowerCase().startsWith('santri:')));

          if (document.getElementById('badgeCountHistPO')) document.getElementById('badgeCountHistPO').innerText = listPO.length;
          if (document.getElementById('badgeCountHistSNT')) document.getElementById('badgeCountHistSNT').innerText = listSNT.length;

          var activeList = (isWali || window.activeOrderHistoryType === 'SNT') ? listSNT : listPO;
          var colCount = isWali ? 6 : 8;

          if (activeList.length === 0) {
            var emptyMsg = (window.activeOrderHistoryType === 'SNT') ? 'Belum ada riwayat pesanan santri pada periode ini.' : 'Belum ada riwayat orderan PO ke supplier pada periode ini.';
            tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="py-8 text-center text-slate-400 font-medium">' + emptyMsg + '</td></tr>';
            return;
          }

          var html = '';
          var isAdmin = isUserAdmin(currentUser);
          var roleStr = String(currentUser.role || '').toLowerCase();
          var canManageStatus = isAdmin || roleStr.includes('kasir') || roleStr.includes('gudang');

          activeList.forEach(o => {
            var isSantriOrder = String(o.no_po || '').toUpperCase().startsWith('SNT-') || String(o.supplier || '').toLowerCase().startsWith('santri:');
            var bc = 'bg-slate-100 text-slate-700';
            if (o.status === 'Diajukan') bc = 'bg-amber-100 text-amber-800';
            else if (o.status === 'Disetujui') bc = 'bg-teal-100 text-teal-800';
            else if (o.status === 'Dikirim') bc = 'bg-blue-100 text-blue-800';
            else if (o.status === 'Selesai') bc = 'bg-emerald-100 text-emerald-800';
            else if (o.status === 'Ditolak') bc = 'bg-rose-100 text-rose-800';

            // Cek apakah usia pesanan sudah lewat 30 hari
            var batas30Hari = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
            var isLewat30Hari = o.tanggal && (o.tanggal < batas30Hari);
            var hasFotoBukti = Boolean(o.bukti_foto || o.waktu_diterima || o.petugas_serah);

            var badgeFoto = '';
            if (isSantriOrder && hasFotoBukti) {
              if (isLewat30Hari) {
                badgeFoto = '<div class="mt-1"><span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-500" title="Foto bukti otomatis dihapus sistem setelah 30 hari"><i class="fa-solid fa-check-double text-emerald-600"></i> Diterima (' + (o.waktu_diterima || 'Selesai') + ')</span></div>';
              } else {
                badgeFoto = '<div class="mt-1"><button type="button" onclick="viewFotoBuktiById(\'' + o.id + '\')" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black bg-emerald-600 text-white cursor-pointer shadow hover:bg-emerald-700 active:scale-95 transition"><i class="fa-solid fa-camera"></i> Lihat Foto Bukti</button></div>';
              }
            }

            var btnKameraKasir = (canManageStatus && isSantriOrder)
              ? '<button type="button" onclick="openSerahTerimaById(\'' + o.id + '\')" title="Fotokan Santri Terima Paket" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs"><i class="fa-solid fa-camera"></i> ' + (hasFotoBukti ? 'Ubah Foto' : 'Foto Serah') + '</button>'
              : '';

            var statusOptions = isSantriOrder
              ? '<option disabled selected>Ubah...</option><option value="Disetujui">✔ Disiapkan</option><option value="Dikirim">🚚 Dikirim ke Pondok</option><option value="Selesai">🏁 Selesai Diterima</option><option value="Ditolak">✖ Ditolak</option>'
              : '<option disabled selected>Ubah...</option><option value="Disetujui">✔ Disetujui</option><option value="Dikirim">🚚 Dikirim Supplier</option><option value="Selesai">🏁 Selesai Masuk</option><option value="Ditolak">✖ Ditolak</option>';

            var showDropdown = canManageStatus;
            // Kasir tidak diberi izin mengubah status PO Supplier (Hanya Admin / Gudang)
            if (roleStr.includes('kasir') && !isAdmin && !isSantriOrder) {
              showDropdown = false;
            }
            var adS = showDropdown ? '<select onchange="changeOrderStatus(\'' + o.id + '\', this.value)" class="text-[11px] font-bold py-1 px-1 rounded-lg border bg-white">' + statusOptions + '</select>' : '';

            var colPemohonUnit = isWali ? '' : ('<td class="py-3 px-3">' + o.nama_pemohon + '</td><td class="py-3 px-2 text-center">' + o.im + '</td>');

            html += '<tr class="hover:bg-slate-50">' +
              '<td class="py-3 px-3 whitespace-nowrap">' + o.tanggal + '</td>' +
              '<td class="py-3 px-3 font-mono font-bold whitespace-nowrap ' + (isSantriOrder ? 'text-emerald-700' : 'text-teal-700') + '">' + o.no_po + '</td>' +
              '<td class="py-3 px-4 font-bold">' + o.supplier + '</td>' +
              colPemohonUnit +
              '<td class="py-3 px-3 text-right font-black whitespace-nowrap">Rp ' + Number(o.estimasi_total).toLocaleString('id-ID') + '</td>' +
              '<td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-black ' + bc + '">' + o.status + '</span>' + badgeFoto + '</td>' +
              '<td class="py-3 px-4 text-center"><div class="flex flex-wrap items-center gap-1 justify-center">' +
              btnKameraKasir + adS +
              (isWali && o.status === 'Diajukan' ? '<button type="button" onclick="sendWaliOrderWaById(\'' + o.id + '\')" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black flex items-center gap-1 shadow-xs active:scale-95 transition" title="Kirim Bukti Transfer ke WA IM ' + o.im + '"><i class="fa-brands fa-whatsapp text-xs"></i> Kirim Bukti TF</button>' : '') +
              (isWali && o.status === 'Selesai' ? '<button type="button" onclick="openNotaWali(\'' + o.id + '\')" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-amber-400 rounded-lg text-[10px] font-black flex items-center gap-1 shadow-xs active:scale-95 transition" title="Lihat E-Nota PDF"><i class="fa-solid fa-file-pdf"></i> E-Nota</button>' : '') +
              '<button type="button" onclick="openOrderById(\'' + o.id + '\')" class="p-1.5 text-slate-500 hover:text-teal-700" title="Lihat Nota Rincian Barang"><i class="fa-solid fa-eye"></i></button>' +
              (isAdmin ? '<button type="button" onclick="promptDeleteOrder(\'' + o.id + '\', \'' + o.no_po + '\')" class="p-1.5 text-slate-400 hover:text-red-600"><i class="fa-solid fa-trash"></i></button>' : '') +
              '</div></td></tr>';
          });
          tbody.innerHTML = html;
        }

        async function changeOrderStatus(id, newStatus) {
          var ord = cachedOrdersList.find(x => String(x.id) === String(id));
          if (newStatus === 'Selesai' && ord && !ord.bukti_foto && String(ord.no_po || '').startsWith('SNT-')) {
            if (confirm('Ingin sekalian mengambil FOTO BUKTI santri menerima paket agar terlihat oleh Wali Santri?')) {
              openSerahTerimaModal(ord);
              return;
            }
          }
          showLoading('Mengubah status...');
          try {
            const { error } = await supaClient.from('orders').update({ status: newStatus }).eq('id', id);
            hideLoading(); if (error) throw error; showToast('Status diperbarui!', 'success'); loadOrdersTable(true);
          } catch (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); }
        }

        function viewOrderDetail(o) {
          currentSelectedOrder = o;
          document.getElementById('orderModalTitle').innerText = 'Detail Order - ' + o.no_po;
          document.getElementById('poDetailStoreTitle').innerText = 'ISLAM MART ' + (o.im || '').toUpperCase();
          document.getElementById('poDetailNoPo').innerText = 'No: ' + o.no_po;
          document.getElementById('poDetailTanggal').innerText = o.tanggal;
          document.getElementById('poDetailIM').innerText = 'Islam Mart ' + o.im;
          document.getElementById('poDetailPemohon').innerText = o.nama_pemohon;
          document.getElementById('poDetailSupplier').innerText = o.supplier;
          document.getElementById('poDetailNoWa').innerText = o.no_wa_supplier || '-';
          document.getElementById('poDetailStatus').innerText = o.status;
          document.getElementById('poDetailCatatan').innerText = o.catatan || '-';

          // Otomatis buat kotak foto di dalam Detail Order jika belum ada di HTML
          var buktiBox = document.getElementById('poDetailBuktiContainer');
          if (!buktiBox && document.getElementById('poDetailCatatan')) {
            var parentCat = document.getElementById('poDetailCatatan').parentElement;
            buktiBox = document.createElement('div');
            buktiBox.id = 'poDetailBuktiContainer';
            buktiBox.className = 'bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200 space-y-2 mt-3';
            parentCat.insertAdjacentElement('afterend', buktiBox);
          }

          if (buktiBox) {
            if (o.bukti_foto) {
              buktiBox.style.display = 'block';
              buktiBox.innerHTML = `
              <div class="flex items-center justify-between">
                <span class="font-black text-emerald-900 text-xs flex items-center gap-1.5">
                  <i class="fa-solid fa-camera-retro text-emerald-600"></i> Bukti Foto Paket Diterima Santri
                </span>
                <span class="text-[10px] font-bold bg-emerald-200/70 text-emerald-900 px-2 py-0.5 rounded-full">${o.waktu_diterima || 'Sudah Diterima'}</span>
              </div>
              <div class="rounded-xl overflow-hidden border border-emerald-300 bg-black max-h-72 flex items-center justify-center">
                <img src="${o.bukti_foto}" alt="Bukti Serah Terima" class="w-full h-auto max-h-72 object-contain">
              </div>
              <p class="text-[10px] text-emerald-700 font-semibold text-center">Diserahkan oleh: ${o.petugas_serah || 'Petugas Kasir Islam Mart'}</p>
            `;
            } else {
              buktiBox.style.display = 'none';
            }
          }

          var tb = document.getElementById('poDetailItemsBody'); tb.innerHTML = '';
          (o.items || []).forEach((it, i) => {
            tb.innerHTML += '<tr><td class="p-2 border text-center font-bold">' + (i + 1) + '</td><td class="p-2 border font-mono">' + (it.barcode || '-') + '</td><td class="p-2 border font-bold">' + it.nama + '</td><td class="p-2 border text-center">' + it.qty + '</td><td class="p-2 border">' + it.satuan + '</td><td class="p-2 border text-right font-mono">Rp ' + Number(it.harga || 0).toLocaleString('id-ID') + '</td><td class="p-2 border text-right font-bold font-mono">Rp ' + Number(it.subtotal || 0).toLocaleString('id-ID') + '</td></tr>';
          });
          document.getElementById('poDetailTotalQty').innerText = o.total_qty || 0;
          document.getElementById('poDetailTotalEst').innerText = 'Rp ' + Number(o.estimasi_total || 0).toLocaleString('id-ID');

          // Sesuaikan teks tombol WhatsApp otomatis sesuai Unit Toko (IM Banin / IM Banat)
          var btnWaModal = document.getElementById('btnSendPoWa');
          if (btnWaModal) {
            var isSantriOrd = String(o.no_po || '').toUpperCase().startsWith('SNT-') || String(o.supplier || '').toLowerCase().startsWith('santri:');
            var unitName = (String(o.im || '').toLowerCase() === 'banat') ? 'Banat' : 'Banin';
            btnWaModal.innerHTML = '<i class="fa-brands fa-whatsapp text-sm"></i><span>' + (isSantriOrd ? ('Kirim ke WA IM ' + unitName) : ('Kirim PO via WA (IM ' + unitName + ')')) + '</span>';
          }

          openModal('orderDetailModal');
        }

        var currentSerahTerimaOrder = null;

        function openSerahTerimaModal(o) {
          currentSerahTerimaOrder = o;
          document.getElementById('serahTerimaForm').reset();
          document.getElementById('serahTerimaOrderId').value = o.id;
          document.getElementById('serahTerimaFotoBase64').value = o.bukti_foto || '';
          document.getElementById('serahTerimaSubtitle').innerText = o.no_po + ' • ' + o.supplier;

          if (o.bukti_foto) {
            document.getElementById('serahTerimaPreviewImg').src = o.bukti_foto;
            document.getElementById('serahTerimaPreviewWrap').style.display = 'flex';
            document.getElementById('serahTerimaPlaceholder').style.display = 'none';
          } else {
            document.getElementById('serahTerimaPreviewWrap').style.display = 'none';
            document.getElementById('serahTerimaPlaceholder').style.display = 'block';
          }
          openModal('serahTerimaModal');
        }

        // Kompresi otomatis foto kamera HP agar hemat database & cepat dibuka Wali Santri
        function handleSerahTerimaFoto(e) {
          var file = e.target.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function (evt) {
            var img = new Image();
            img.onload = function () {
              var canvas = document.createElement('canvas');
              var maxW = 700;
              var scale = (img.width > maxW) ? (maxW / img.width) : 1;
              canvas.width = img.width * scale;
              canvas.height = img.height * scale;
              var ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

              var compressedBase64 = canvas.toDataURL('image/jpeg', 0.65);
              document.getElementById('serahTerimaFotoBase64').value = compressedBase64;
              document.getElementById('serahTerimaPreviewImg').src = compressedBase64;
              document.getElementById('serahTerimaPreviewWrap').style.display = 'flex';
              document.getElementById('serahTerimaPlaceholder').style.display = 'none';
            };
            img.src = evt.target.result;
          };
          reader.readAsDataURL(file);
        }

        async function submitBuktiSerahTerima(e) {
          e.preventDefault();
          var id = document.getElementById('serahTerimaOrderId').value;
          var base64Foto = document.getElementById('serahTerimaFotoBase64').value;
          var ket = document.getElementById('serahTerimaKet').value.trim();

          if (!base64Foto) return showToast('Mohon ambil foto santri menerima paket terlebih dahulu!', 'error');

          var nowStr = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
          var petugasInfo = (currentUser ? currentUser.nama : 'Kasir') + (ket ? ' (' + ket + ')' : '');

          showLoading('Menyimpan foto bukti & menyelesaikan pesanan...');
          try {
            const { error } = await supaClient.from('orders').update({
              status: 'Selesai',
              bukti_foto: base64Foto,
              waktu_diterima: nowStr,
              petugas_serah: petugasInfo
            }).eq('id', id);

            hideLoading();
            if (error) throw error;

            closeModal('serahTerimaModal');
            showToast('Bukti foto tersimpan! Wali Santri kini dapat melihat foto di aplikasi.', 'success');
            loadOrdersTable(true);

            // Tawarkan kirim notifikasi WhatsApp otomatis ke Wali Santri
            if (currentSerahTerimaOrder && currentSerahTerimaOrder.no_wa_supplier) {
              if (confirm('Beritahu Wali Santri via WhatsApp bahwa paket sudah diterima ananda?')) {
                var o = currentSerahTerimaOrder;
                var waWali = String(o.no_wa_supplier).replace(/[^0-9]/g, '');
                if (waWali.startsWith('0')) waWali = '62' + waWali.substring(1);
                var msg = "*KONFIRMASI PAKET DITERIMA SANTRI - ISLAM MART*\n\n" +
                  "Alhamdulillah, pesanan *" + o.no_po + "* untuk *" + o.supplier + "* telah *SELESAI DISERAHKAN* pada *" + nowStr + "*.\n\n" +
                  "📸 *Foto bukti ananda menerima paket* sudah dapat dilihat langsung pada menu *Riwayat Pembelanjaan* di aplikasi Islam Mart.\n\n" +
                  "Jazakumullahu khairan.";
                window.open("https://api.whatsapp.com/send?phone=" + waWali + "&text=" + encodeURIComponent(msg), '_blank');
              }
            }
          } catch (err) {
            hideLoading();
            showToast('Gagal menyimpan foto: ' + err.message, 'error');
          }
        }

        function promptDeleteOrder(id, noPo) { pendingDeleteOrderId = id; document.getElementById('orderDeleteConfirmPreview').innerText = noPo; openModal('orderDeleteConfirmModal'); }
        async function executeDeleteOrder() {
          if (!pendingDeleteOrderId) return;
          showLoading('Menghapus orderan...');
          try {
            const { error } = await supaClient.from('orders').delete().eq('id', pendingDeleteOrderId);
            hideLoading(); if (error) throw error; closeModal('orderDeleteConfirmModal'); showToast('PO dihapus', 'success'); loadOrdersTable(true); recordSystemLog('HAPUS ORDERAN', 'Menghapus dokumen PO/Pesanan');
          } catch (e) { hideLoading(); showToast('Gagal: ' + e.message, 'error'); }
        }

        // EXPORT EXCEL PO
        function exportCurrentPoToExcel() { showToast('Gunakan tombol Export di Riwayat PO untuk hasil terbaik.', 'info'); }
        function exportOrdersHistoryToExcel() {
          if (!cachedOrdersList.length) return showToast('Tidak ada data!', 'error');
          var rows = []; var no = 1;
          cachedOrdersList.forEach(o => { (o.items || []).forEach(it => { rows.push({ "No": no++, "PO": o.no_po, "Tanggal": o.tanggal, "Barang": it.nama, "Qty": it.qty, "Subtotal": it.subtotal }); }); });
          var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "PO"); XLSX.writeFile(wb, "Rekap_PO.xlsx");
        }
        function exportSinglePoToExcel(o) {
          if (!o || !o.items) return;
          var rows = o.items.map((it, i) => ({ "No": i + 1, "Barang": it.nama, "Qty": it.qty, "Harga": it.harga, "Subtotal": it.subtotal }));
          var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "PO"); XLSX.writeFile(wb, o.no_po + ".xlsx");
        }
        function sendPoToSupplierWhatsapp() { 
          if (currentSelectedOrder) sendPoViaWaDirect(currentSelectedOrder); 
        }

        function sendPoViaWaDirect(o) {
          var isSantriOrder = String(o.no_po || '').toUpperCase().startsWith('SNT-') || String(o.supplier || '').toLowerCase().startsWith('santri:');
          var unitToko = (String(o.im || '').toLowerCase() === 'banat') ? 'Banat' : 'Banin';

          // 1. Jika ini adalah Pesanan Santri (SNT-), arahkan langsung ke Nomor WA Toko (IM Banin / IM Banat)
          if (isSantriOrder && typeof sendWaliPaymentConfirmationWA === 'function') {
            sendWaliPaymentConfirmationWA(o, null, null, o.estimasi_total, null);
            return;
          }

          // 2. Jika ini adalah Order PO Toko, gunakan nomor WA Sales jika diisi, atau otomatis ke Nomor WA Toko (IM Banin / IM Banat)
          var storeWa = (typeof getStoreWaNumber === 'function') ? getStoreWaNumber(unitToko) : (WA_ADMIN_KONFIRMASI ? WA_ADMIN_KONFIRMASI[unitToko] : '');
          var rawPhone = (!isSantriOrder && o.no_wa_supplier) ? o.no_wa_supplier : storeWa;

          var phone = String(rawPhone || '').replace(/[^0-9]/g, '');
          if (phone.startsWith('0')) phone = '62' + phone.substring(1);

          var msg = "*SURAT PEMESANAN BARANG (PO) - IM " + unitToko.toUpperCase() + "*\n" +
            "No: *" + o.no_po + "*\n" +
            "Tanggal: " + o.tanggal + "\n" +
            "Unit: Islam Mart " + unitToko + "\n" +
            "Tujuan/Penerima: " + (o.supplier || '-') + "\n\n" +
            "*Daftar Barang:*\n";

          (o.items || []).forEach((it, i) => {
            msg += (i + 1) + ". " + it.nama + " (" + it.qty + " " + (it.satuan || 'Pcs') + ")\n";
          });
          msg += "\n*Total Nominal: Rp " + Number(o.estimasi_total || 0).toLocaleString('id-ID') + "*";

          window.open("https://api.whatsapp.com/send?" + (phone ? "phone=" + phone + "&" : "") + "text=" + encodeURIComponent(msg), '_blank');
        }

        // ==========================================
        // CEKLIS & INDIKATOR & RIWAYAT & LAPORAN BULANAN
        // ==========================================
        // ==========================================
        // CEKLIS & INDIKATOR & RIWAYAT & LAPORAN BULANAN
        // ==========================================
        async function loadCriteriaAndBuildForms() {
          try {
            // Ambil data murni dari database tanpa campur tangan reset otomatis
            const { data, error } = await supaClient.from('app_settings').select('data').eq('id', 'criteria').maybeSingle();
            
            cachedCriteria = (data && data.data) ? data.data : {};

            // Pastikan kerangka wadahnya ada agar tidak error, tapi JANGAN timpa isi databasenya
            if (!cachedCriteria.CLHK) cachedCriteria.CLHK = {};
            if (!cachedCriteria.CLHG) cachedCriteria.CLHG = {};
            if (!cachedCriteria.CLHKA) cachedCriteria.CLHKA = {};
            if (!cachedCriteria.CLHP) cachedCriteria.CLHP = {};
            if (!cachedCriteria.CLHDP) cachedCriteria.CLHDP = {};
            if (!cachedCriteria.CLHS) cachedCriteria.CLHS = {};

            buildChecklistForm('CLHK', cachedCriteria.CLHK); 
            buildChecklistForm('CLHG', cachedCriteria.CLHG); 
            buildChecklistForm('CLHKA', cachedCriteria.CLHKA); 
            buildChecklistForm('CLHP', cachedCriteria.CLHP);
            buildChecklistForm('CLHDP', cachedCriteria.CLHDP);
            buildChecklistForm('CLHS', cachedCriteria.CLHS);
          } catch (err) {
            console.error("Gagal meload indikator ceklis:", err);
          }
        }

        function onChecklistAttendanceChange(divisi) {
          var pfx = divisi.toLowerCase();
          var sel = document.getElementById(pfx + 'StatusKehadiran');
          var statusVal = sel ? sel.value : 'HADIR';
          var itemsWrap = document.getElementById(pfx + 'ChecklistItemsWrap');
          var excusedBox = document.getElementById(pfx + 'ExcusedInfoBox');
          var endDateWrap = document.getElementById(pfx + 'EndDateWrap');
          var startDateVal = document.getElementById(pfx + 'Tanggal') ? document.getElementById(pfx + 'Tanggal').value : '';
          var endDateInp = document.getElementById(pfx + 'TanggalSelesai');

          if (statusVal === 'HADIR') {
            if (itemsWrap) itemsWrap.style.display = 'block';
            if (excusedBox) excusedBox.style.display = 'none';
            calculateLiveScore(divisi);
          } else {
            if (itemsWrap) itemsWrap.style.display = 'none';
            if (excusedBox) excusedBox.style.display = 'block';
            // Tampilkan rentang tanggal selesai khusus jika Libur Pondok / Semester / Raya atau Izin/Cuti
            if (endDateWrap) {
              endDateWrap.style.display = (statusVal === 'LIBUR' || statusVal === 'IZIN') ? 'block' : 'none';
              if (endDateInp && !endDateInp.value) endDateInp.value = startDateVal;
            }
            if (document.getElementById(pfx + 'LiveScore')) document.getElementById(pfx + 'LiveScore').innerText = '100*';
            if (document.getElementById(pfx + 'LiveGrade')) document.getElementById(pfx + 'LiveGrade').innerText = statusVal;
          }
        }

        function buildChecklistForm(divisi, divCriteria) {
          var container = document.getElementById(divisi.toLowerCase() + 'CategoriesContainer');
          if (!container || !divCriteria) return;
          container.innerHTML = '';
          var pfx = divisi.toLowerCase();
          // Hanya Admin / Kepala Toko, Gudang, dan Keuangan yang bisa edit indikator (Kasir dikunci agar tidak terhapus tidak sengaja)
          var canEdit = isUserAdmin(currentUser) || (currentUser && (currentUser.role || '').toLowerCase().includes('kepala administrasi')) || (currentUser && (currentUser.role || '').toLowerCase().includes('gudang')) || (currentUser && (currentUser.role || '').toLowerCase().includes('keuangan'));

          // 0. Banner Peringatan Jika Tanggal Ini Sudah Pernah Diisi
          var lockedBanner = document.createElement('div');
          lockedBanner.id = pfx + 'AlreadySubmittedBanner';
          lockedBanner.style.display = 'none';
          lockedBanner.className = 'bg-amber-50 border-2 border-amber-300 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs';
          lockedBanner.innerHTML = `
            <div class="flex items-center gap-2.5 text-amber-900">
              <i class="fa-solid fa-circle-check text-emerald-600 text-lg shrink-0"></i>
              <div>
                <p class="font-black">Ceklis Pada Tanggal Ini Sudah Anda Isi!</p>
                <p class="text-[11px] text-slate-600 mt-0.5">Menampilkan hasil isian ceklis Anda sebelumnya. Tombol kirim dikunci agar tidak terinput ganda (Hapus dari menu Riwayat jika ingin mengisi ulang).</p>
              </div>
            </div>
          `;
          container.appendChild(lockedBanner);

          // 1. Kotak Pilihan Status Kehadiran / Tugas / Libur
          var statusCard = document.createElement('div');
          statusCard.className = 'bg-emerald-50/70 border-2 border-emerald-200 rounded-2xl p-4 space-y-3';
          statusCard.innerHTML = `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <label class="block text-xs font-black text-emerald-950 uppercase tracking-wide">
                  <i class="fa-solid fa-user-check text-emerald-600 mr-1.5"></i>Status Kehadiran / Tugas Hari Ini *
                </label>
                <p class="text-[11px] text-slate-600 mt-0.5">Pilih status jika sedang Off mingguan, ikut belanja purchasing, libur pondok, atau izin.</p>
              </div>
              <select id="${pfx}StatusKehadiran" onchange="onChecklistAttendanceChange('${divisi}')"
                class="p-2.5 bg-white border-2 border-emerald-500 rounded-xl text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer sm:w-80 shadow-2xs">
                <option value="HADIR">✅ Hadir Kerja Normal (Isi Ceklis)</option>
                <option value="OFF">🏖️ Libur Mingguan (Jatah Off 1 Hari)</option>
                <option value="TUGAS">🚚 Tugas Luar / Ikut Belanja Driver Purchasing</option>
                <option value="LIBUR">🕌 Libur Pondok (Semester 1 & 2 / Idul Fitri / Raya)</option>
                <option value="IZIN">🏥 Izin / Sakit / Cuti Resmi</option>
              </select>
            </div>

            <div id="${pfx}ExcusedInfoBox" style="display: none;" class="bg-white p-3.5 rounded-xl border border-emerald-200 space-y-3 text-xs">
              <div class="flex items-start gap-2.5 text-emerald-800">
                <i class="fa-solid fa-circle-info text-emerald-600 text-base mt-0.5"></i>
                <div>
                  <p class="font-black">Poin Persentase Dikecualikan (Tidak Mengurangi Nilai!)</p>
                  <p class="text-[11px] text-slate-600 mt-0.5">Karena Anda sedang berhalangan/bertugas luar/libur, hari ini <b>tidak akan dihitung sebagai pembagi nilai</b> pada Laporan Mingguan, Raport Bulanan, maupun Grafik Disiplin.</p>
                </div>
              </div>
              <div id="${pfx}EndDateWrap" style="display: none;" class="pt-2 border-t border-slate-100">
                <label class="block font-bold text-slate-700 uppercase text-[10px] mb-1">Sampai Tanggal Berapa? (Khusus Libur Semester / Idul Fitri / Cuti beberapa hari)</label>
                <input type="date" id="${pfx}TanggalSelesai" class="w-full sm:w-60 p-2 bg-slate-50 border rounded-xl font-bold text-slate-800">
                <p class="text-[10px] text-slate-400 mt-1 italic">Biarkan sama dengan Tanggal Tugas jika hanya 1 hari.</p>
              </div>
            </div>
          `;
          container.appendChild(statusCard);

          // 2. Pembungkus Kategori Indikator Ceklis
          var itemsWrap = document.createElement('div');
          itemsWrap.id = pfx + 'ChecklistItemsWrap';
          itemsWrap.className = 'space-y-4';

          for (var catKey in divCriteria) {
            var cat = divCriteria[catKey], catCard = document.createElement('div');
            catCard.className = 'bg-slate-50 border rounded-2xl p-4 space-y-3';
            var hHtml = '<div class="flex items-center justify-between border-b pb-2"><div class="flex items-center gap-2"><h4 class="text-xs font-black">' + cat.name + '</h4>' + (canEdit ? '<button type="button" onclick="openEditCatModal(\'' + divisi + '\',\'' + catKey + '\',\'' + cat.name + '\')" class="text-emerald-600"><i class="fa-solid fa-pen"></i></button>' : '') + '</div><div class="flex items-center gap-2"><span id="badgeCatScore-' + divisi + '-' + catKey + '" class="px-2 py-0.5 rounded text-[11px] font-black bg-slate-200">0%</span>' + (canEdit ? '<button type="button" onclick="openAddCriteriaModal(\'' + divisi + '\',\'' + catKey + '\')" class="px-2 py-1 bg-emerald-100 text-emerald-800 rounded-lg text-[10px] font-bold"><i class="fa-solid fa-plus"></i></button><button type="button" onclick="deleteCategoryPrompt(\'' + divisi + '\',\'' + catKey + '\')" class="px-2 py-1 bg-red-100 text-red-800 rounded-lg text-[10px] font-bold ml-1" title="Hapus Kategori"><i class="fa-solid fa-trash"></i></button>' : '') + '</div></div>';
            var iHtml = '<div class="space-y-2 text-xs">';
            (cat.items || []).forEach((it, i) => {
              iHtml += '<div class="flex items-start gap-3 p-2 bg-white rounded-xl border group"><label class="flex items-start gap-2 flex-1 cursor-pointer"><input type="checkbox" name="chk_' + divisi + '_' + catKey + '" onchange="calculateLiveScore(\'' + divisi + '\')" class="mt-0.5 w-4 h-4 text-emerald-600 rounded"><span class="text-slate-700 font-medium">' + it + '</span></label>' + (canEdit ? '<div class="flex opacity-80 hover:opacity-100"><button type="button" onclick="openEditCriteriaModal(\'' + divisi + '\',\'' + catKey + '\',' + i + ',\'' + it.replace(/'/g, "\\'") + '\')" class="p-1 text-emerald-600"><i class="fa-solid fa-pen-to-square"></i></button><button type="button" onclick="promptDeleteCriteriaItem(\'' + divisi + '\',\'' + catKey + '\',' + i + ',\'' + it.replace(/'/g, "\\'") + '\')" class="p-1 text-red-600"><i class="fa-solid fa-trash"></i></button></div>' : '') + '</div>';
            });
            catCard.innerHTML = hHtml + iHtml + '</div>';
            itemsWrap.appendChild(catCard);
          }

          if (canEdit) {
            var btnAdd = document.createElement('div');
            btnAdd.className = 'flex justify-center pt-2 pb-2';
            btnAdd.innerHTML = '<button type="button" onclick="addNewCategory(\'' + divisi + '\')" class="px-4 py-2 border-2 border-dashed border-emerald-500 text-emerald-600 hover:bg-emerald-50 font-bold rounded-xl text-xs flex items-center gap-2 transition"><i class="fa-solid fa-plus"></i> Tambah Kategori Baru</button>';
            itemsWrap.appendChild(btnAdd);
          }

          container.appendChild(itemsWrap);
          calculateLiveScore(divisi);

          // Langsung cek apakah tanggal yang sedang tampil sudah pernah diisi oleh staf ini
          checkAndLoadChecklistByDate(divisi);
        }

        async function addNewCategory(divisi) {
          var newName = prompt('Masukkan nama Kategori baru (contoh: Pro Aktif):');
          if (!newName || newName.trim() === '') return;
          if (!cachedCriteria[divisi]) cachedCriteria[divisi] = {};

          var nextNum = 1;
          Object.keys(cachedCriteria[divisi]).forEach(k => {
            var num = parseInt(k.replace('cat', ''));
            if (num >= nextNum) nextNum = num + 1;
          });
          var newCatKey = 'cat' + nextNum;

          cachedCriteria[divisi][newCatKey] = { name: newName.trim(), items: [] };
          showLoading('Menambahkan kategori...');
          try {
            const { error } = await supaClient.from('app_settings').update({ data: cachedCriteria }).eq('id', 'criteria');
            hideLoading(); if (error) throw error;
            showToast('Kategori baru ditambahkan!', 'success');
            buildChecklistForm(divisi, cachedCriteria[divisi]);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        async function deleteCategoryPrompt(divisi, catKey) {
          if (!confirm('Yakin ingin menghapus seluruh kategori ini beserta indikator di dalamnya?')) return;
          delete cachedCriteria[divisi][catKey];
          showLoading('Menghapus kategori...');
          try {
            const { error } = await supaClient.from('app_settings').update({ data: cachedCriteria }).eq('id', 'criteria');
            hideLoading(); if (error) throw error;
            showToast('Kategori dihapus!', 'success');
            buildChecklistForm(divisi, cachedCriteria[divisi]);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        // =========================================================================
        // FUNGSI TAMBAH, EDIT, & HAPUS INDIKATOR SERTA NAMA KATEGORI CEKLIS
        // =========================================================================
        function openEditCatModal(divisi, catKey, currentName) {
          document.getElementById('catDivisi').value = divisi;
          document.getElementById('catKey').value = catKey;
          document.getElementById('catNameText').value = currentName || '';
          openModal('criteriaCatModal');
        }

        async function submitCategoryName(e) {
          e.preventDefault();
          var divisi = document.getElementById('catDivisi').value;
          var catKey = document.getElementById('catKey').value;
          var newName = document.getElementById('catNameText').value.trim();
          if (!newName || !cachedCriteria || !cachedCriteria[divisi] || !cachedCriteria[divisi][catKey]) return;

          cachedCriteria[divisi][catKey].name = newName;
          showLoading('Menyimpan nama kategori...');
          try {
            const { error } = await supaClient.from('app_settings').update({ data: cachedCriteria }).eq('id', 'criteria');
            hideLoading();
            if (error) throw error;
            closeModal('criteriaCatModal');
            showToast('Nama kategori berhasil diubah!', 'success');
            buildChecklistForm(divisi, cachedCriteria[divisi]);
          } catch (err) {
            hideLoading();
            showToast('Gagal menyimpan: ' + err.message, 'error');
          }
        }

        function openAddCriteriaModal(divisi, catKey) {
          document.getElementById('critDivisi').value = divisi;
          document.getElementById('critCatKey').value = catKey;
          document.getElementById('critItemIdx').value = '';
          document.getElementById('critItemText').value = '';
          if (document.getElementById('criteriaModalTitle')) {
            document.getElementById('criteriaModalTitle').innerText = 'Tambah Indikator Ceklis';
          }
          openModal('criteriaModal');
        }

        function openEditCriteriaModal(divisi, catKey, itemIdx, currentText) {
          document.getElementById('critDivisi').value = divisi;
          document.getElementById('critCatKey').value = catKey;
          document.getElementById('critItemIdx').value = itemIdx;
          document.getElementById('critItemText').value = currentText || '';
          if (document.getElementById('criteriaModalTitle')) {
            document.getElementById('criteriaModalTitle').innerText = 'Edit Indikator Ceklis';
          }
          openModal('criteriaModal');
        }

        async function submitCriteriaItem(e) {
          e.preventDefault();
          var divisi = document.getElementById('critDivisi').value;
          var catKey = document.getElementById('critCatKey').value;
          var idxStr = document.getElementById('critItemIdx').value;
          var text = document.getElementById('critItemText').value.trim();
          if (!text || !cachedCriteria || !cachedCriteria[divisi] || !cachedCriteria[divisi][catKey]) return;

          if (!Array.isArray(cachedCriteria[divisi][catKey].items)) {
            cachedCriteria[divisi][catKey].items = [];
          }

          if (idxStr === '' || idxStr === null) {
            cachedCriteria[divisi][catKey].items.push(text);
          } else {
            var idx = parseInt(idxStr, 10);
            cachedCriteria[divisi][catKey].items[idx] = text;
          }

          showLoading('Menyimpan indikator ceklis...');
          try {
            const { error } = await supaClient.from('app_settings').update({ data: cachedCriteria }).eq('id', 'criteria');
            hideLoading();
            if (error) throw error;
            closeModal('criteriaModal');
            showToast('Indikator ceklis berhasil disimpan!', 'success');
            buildChecklistForm(divisi, cachedCriteria[divisi]);
          } catch (err) {
            hideLoading();
            showToast('Gagal menyimpan: ' + err.message, 'error');
          }
        }

        function promptDeleteCriteriaItem(divisi, catKey, itemIdx, textPreview) {
          pendingDeleteCrit = { divisi: divisi, catKey: catKey, itemIdx: itemIdx };
          if (document.getElementById('criteriaDeletePreview')) {
            document.getElementById('criteriaDeletePreview').innerText = '"' + textPreview + '"';
          }
          openModal('criteriaDeleteModal');
        }

        async function executeDeleteCriteriaItem() {
          if (!pendingDeleteCrit) return;
          var d = pendingDeleteCrit.divisi;
          var k = pendingDeleteCrit.catKey;
          var idx = pendingDeleteCrit.itemIdx;

          if (cachedCriteria && cachedCriteria[d] && cachedCriteria[d][k] && Array.isArray(cachedCriteria[d][k].items)) {
            cachedCriteria[d][k].items.splice(idx, 1);
          }

          showLoading('Menghapus indikator...');
          try {
            const { error } = await supaClient.from('app_settings').update({ data: cachedCriteria }).eq('id', 'criteria');
            hideLoading();
            if (error) throw error;
            pendingDeleteCrit = null;
            closeModal('criteriaDeleteModal');
            showToast('Indikator berhasil dihapus!', 'success');
            buildChecklistForm(d, cachedCriteria[d]);
          } catch (err) {
            hideLoading();
            showToast('Gagal menghapus: ' + err.message, 'error');
          }
        }

        function calculateLiveScore(divisi) {
          var pfx = divisi.toLowerCase();
          var selStatus = document.getElementById(pfx + 'StatusKehadiran');
          if (selStatus && selStatus.value !== 'HADIR') {
            if (document.getElementById(pfx + 'LiveScore')) document.getElementById(pfx + 'LiveScore').innerText = '100*';
            if (document.getElementById(pfx + 'LiveGrade')) document.getElementById(pfx + 'LiveGrade').innerText = selStatus.value;
            return;
          }
          if (!cachedCriteria || !cachedCriteria[divisi]) return;
          var divCrit = cachedCriteria[divisi], catScores = [];
          for (var catKey in divCrit) {
            var cbs = document.querySelectorAll('input[name="chk_' + divisi + '_' + catKey + '"]'), total = cbs.length, checked = 0;
            cbs.forEach(cb => { if (cb.checked) checked++; });
            var pct = total > 0 ? ((checked / total) * 100) : 100; catScores.push(pct);
            var badge = document.getElementById('badgeCatScore-' + divisi + '-' + catKey);
            if (badge) { badge.innerText = Math.round(pct) + '%'; badge.className = 'px-2 py-0.5 rounded text-[11px] font-black ' + (pct === 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'); }
          }
          var avg = catScores.length > 0 ? (catScores.reduce((a, b) => a + b, 0) / catScores.length) : 0, finalScore = Number(avg.toFixed(1));
          var grade = 'E'; if (finalScore >= 85) grade = 'A'; else if (finalScore >= 75) grade = 'B'; else if (finalScore >= 65) grade = 'C'; else if (finalScore >= 50) grade = 'D';
          if (document.getElementById(pfx + 'LiveScore')) document.getElementById(pfx + 'LiveScore').innerText = finalScore.toFixed(1);
          if (document.getElementById(pfx + 'LiveGrade')) document.getElementById(pfx + 'LiveGrade').innerText = grade;
        }

        // Fungsi Pengunci / Pembuka Tombol Submit & Input Ceklis
        function setChecklistFormLockedState(divisi, isLocked) {
          var pfx = divisi.toLowerCase();
          var btnSubmit = document.querySelector('button[onclick="submitChecklist(\'' + divisi + '\')"]');
          var banner = document.getElementById(pfx + 'AlreadySubmittedBanner');
          var selStatus = document.getElementById(pfx + 'StatusKehadiran');
          var catatanEl = document.getElementById(pfx + 'Catatan');
          var endDateEl = document.getElementById(pfx + 'TanggalSelesai');

          if (banner) banner.style.display = isLocked ? 'flex' : 'none';
          if (selStatus) selStatus.disabled = isLocked;
          if (catatanEl) catatanEl.readOnly = isLocked;
          if (endDateEl) endDateEl.disabled = isLocked;

          document.querySelectorAll('#tab-' + pfx + '-form input[type="checkbox"]').forEach(cb => {
            cb.disabled = isLocked;
          });

          if (btnSubmit) {
            btnSubmit.disabled = isLocked;
            var labelMap = { 'CLHK': 'Kirim Ceklis Kasir', 'CLHG': 'Kirim Ceklis Gudang', 'CLHKA': 'Kirim Ceklis Keuangan', 'CLHP': 'Kirim Ceklis Permak', 'CLHDP': 'Kirim Ceklis Purchasing' };
            var colorMap = { 'CLHK': 'bg-amber-600 hover:bg-amber-700', 'CLHG': 'bg-blue-600 hover:bg-blue-700', 'CLHKA': 'bg-purple-600 hover:bg-purple-700', 'CLHP': 'bg-rose-600 hover:bg-rose-700', 'CLHDP': 'bg-sky-600 hover:bg-sky-700' };

            if (isLocked) {
              btnSubmit.className = 'px-6 py-2.5 bg-slate-300 text-slate-500 font-black rounded-xl text-xs cursor-not-allowed flex items-center gap-2';
              btnSubmit.innerHTML = '<i class="fa-solid fa-lock"></i><span>Ceklis Tanggal Ini Sudah Terkirim</span>';
            } else {
              btnSubmit.className = 'px-6 py-2.5 ' + (colorMap[divisi] || 'bg-emerald-600') + ' text-white font-black rounded-xl text-xs shadow active:scale-95 transition flex items-center gap-2';
              btnSubmit.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i><span>' + (labelMap[divisi] || 'Kirim Ceklis') + '</span>';
            }
          }
        }

        // Fungsi Mengosongkan Form Ceklis (Reset ke Kosong / 0.0)
        function resetChecklistForm(divisi) {
          var pfx = divisi.toLowerCase();
          setChecklistFormLockedState(divisi, false);

          document.querySelectorAll('#tab-' + pfx + '-form input[type="checkbox"]').forEach(cb => {
            cb.checked = false;
          });

          if (document.getElementById(pfx + 'Catatan')) {
            document.getElementById(pfx + 'Catatan').value = '';
          }
          if (document.getElementById(pfx + 'StatusKehadiran')) {
            document.getElementById(pfx + 'StatusKehadiran').value = 'HADIR';
          }
          if (document.getElementById(pfx + 'TanggalSelesai')) {
            document.getElementById(pfx + 'TanggalSelesai').value = '';
          }

          onChecklistAttendanceChange(divisi);
          calculateLiveScore(divisi);
        }

        // Fungsi Otomatis Cek ke Database Apakah Tanggal Tersebut Sudah Pernah Diisi oleh Staf Ini
        async function checkAndLoadChecklistByDate(divisi) {
          if (!currentUser) return;
          var pfx = divisi.toLowerCase();
          var tglEl = document.getElementById(pfx + 'Tanggal');
          if (!tglEl || !tglEl.value) return;
          var selectedDate = tglEl.value;

          // Bersihkan form terlebih dahulu
          resetChecklistForm(divisi);

          try {
            const { data, error } = await supaClient
              .from('checklists')
              .select('*')
              .eq('divisi', divisi)
              .eq('username', currentUser.username)
              .eq('tanggal', selectedDate)
              .order('created_at', { ascending: false })
              .limit(1);

            if (error || !data || data.length === 0) {
              // Belum pernah diisi pada tanggal ini -> Biarkan kosong & tombol submit aktif
              return;
            }

            var savedRow = data[0];
            var selStatus = document.getElementById(pfx + 'StatusKehadiran');
            var catatanEl = document.getElementById(pfx + 'Catatan');

            // 1. Jika yang tersimpan pada tanggal tersebut adalah OFF / TUGAS / LIBUR / IZIN
            if (isExcusedChecklist(savedRow)) {
              var code = getExcusedCode(savedRow) || 'OFF';
              if (selStatus) selStatus.value = code;
              onChecklistAttendanceChange(divisi);
              if (catatanEl) {
                catatanEl.value = String(savedRow.catatan || '').replace(/^\[[^\]]+\]\s*/, '');
              }
            } else {
              // 2. Jika yang tersimpan adalah HADIR KERJA NORMAL -> Munculkan kembali semua centangannya!
              if (selStatus) selStatus.value = 'HADIR';
              onChecklistAttendanceChange(divisi);

              var detail = savedRow.checklist_detail || {};
              for (var catKey in detail) {
                var arr = detail[catKey];
                if (Array.isArray(arr)) {
                  var cbs = document.querySelectorAll('input[name="chk_' + divisi + '_' + catKey + '"]');
                  cbs.forEach((cb, idx) => {
                    cb.checked = Boolean(arr[idx]);
                  });
                }
              }
              if (catatanEl) catatanEl.value = savedRow.catatan || '';
              calculateLiveScore(divisi);
            }

            // Kunci form & matikan tombol Kirim Ceklis agar tidak bisa diklik lagi di tanggal yang sudah terisi ini
            setChecklistFormLockedState(divisi, true);
          } catch (err) {
            console.error('Gagal memeriksa ceklis per tanggal:', err);
          }
        }

        // Pasang pendeteksi otomatis saat staf mengganti Tanggal Tugas di kalender
        ['CLHK', 'CLHG', 'CLHKA', 'CLHP', 'CLHDP'].forEach(function (div) {
          var tglEl = document.getElementById(div.toLowerCase() + 'Tanggal');
          if (tglEl) {
            tglEl.addEventListener('change', function () {
              checkAndLoadChecklistByDate(div);
            });
          }
        });

        async function submitChecklist(divisi) {
          var pfx = divisi.toLowerCase();
          var btnSubmit = document.querySelector('button[onclick="submitChecklist(\'' + divisi + '\')"]');
          if (btnSubmit && btnSubmit.disabled) {
            return showToast('Ceklis pada tanggal ini sudah pernah dikirim!', 'info');
          }

          var tglMulai = document.getElementById(pfx + 'Tanggal').value;
          var catatanUser = document.getElementById(pfx + 'Catatan').value.trim();
          var statusKehadiran = document.getElementById(pfx + 'StatusKehadiran') ? document.getElementById(pfx + 'StatusKehadiran').value : 'HADIR';
          if (!tglMulai) return showToast('Pilih tanggal terlebih dahulu!', 'error');

          // 1. JIKA STAF SEDANG OFF / TUGAS BELANJA PURCHASING / LIBUR PONDOK / IZIN
          if (statusKehadiran !== 'HADIR') {
            var infoLabel = EXCUSED_STATUS_MAP[statusKehadiran] ? EXCUSED_STATUS_MAP[statusKehadiran].label : statusKehadiran;
            var tglSelesai = (statusKehadiran === 'LIBUR' || statusKehadiran === 'IZIN') && document.getElementById(pfx + 'TanggalSelesai') && document.getElementById(pfx + 'TanggalSelesai').value
              ? document.getElementById(pfx + 'TanggalSelesai').value
              : tglMulai;

            if (tglSelesai < tglMulai) tglSelesai = tglMulai;

            var dateList = [];
            var currDate = new Date(tglMulai + 'T00:00:00');
            var lastDate = new Date(tglSelesai + 'T00:00:00');
            var maxLoop = 45;
            while (currDate <= lastDate && dateList.length < maxLoop) {
              var yyyy = currDate.getFullYear();
              var mm = String(currDate.getMonth() + 1).padStart(2, '0');
              var dd = String(currDate.getDate()).padStart(2, '0');
              dateList.push(yyyy + '-' + mm + '-' + dd);
              currDate.setDate(currDate.getDate() + 1);
            }

            var rowsToInsert = dateList.map(dStr => ({
              tanggal: dStr,
              divisi: divisi,
              username: currentUser.username,
              nama: currentUser.nama,
              im: currentUser.im || 'Banin',
              catatan: '[' + infoLabel + '] ' + (catatanUser || 'Dikecualikan dari perhitungan poin'),
              nilai_akhir: 0,
              predikat: statusKehadiran,
              scores: [],
              checklist_detail: { status_kehadiran: statusKehadiran, keterangan_status: infoLabel }
            }));

            showLoading('Menyimpan status ' + infoLabel + '...');
            try {
              const { error } = await supaClient.from('checklists').insert(rowsToInsert);
              hideLoading();
              if (error) throw error;
              window.isHistoryLoaded = false; window.isWeeklyLoaded = false; window.isRaportLoaded = false;
              checkAndLoadChecklistByDate(divisi); // Langsung kunci tampilan tanggal tersebut
              showToast('Status "' + infoLabel + '" berhasil dicatat (' + rowsToInsert.length + ' hari) & tidak mengurangi poin!', 'success');
              switchTab('data-history');
            } catch (err) {
              hideLoading();
              showToast('Gagal: ' + err.message, 'error');
            }
            return;
          }

          // 2. JIKA STAF HADIR KERJA NORMAL
          var divCrit = cachedCriteria[divisi], scores = [], chkListDetail = {};
          for (var catKey in divCrit) {
            var cbs = document.querySelectorAll('input[name="chk_' + divisi + '_' + catKey + '"]'), checked = 0, arrDetail = [];
            cbs.forEach(cb => { arrDetail.push(cb.checked); if (cb.checked) checked++; });
            chkListDetail[catKey] = arrDetail; scores.push(cbs.length > 0 ? Number(((checked / cbs.length) * 100).toFixed(1)) : 100);
          }
          var payload = {
            tanggal: tglMulai,
            divisi: divisi,
            username: currentUser.username,
            nama: currentUser.nama,
            im: currentUser.im || 'Banin',
            catatan: catatanUser,
            nilai_akhir: Number(document.getElementById(pfx + 'LiveScore').innerText) || 0,
            predikat: document.getElementById(pfx + 'LiveGrade').innerText,
            scores: scores,
            checklist_detail: chkListDetail
          };

          showLoading('Menyimpan ceklis...');
          try {
            const { error } = await supaClient.from('checklists').insert([payload]);
            hideLoading();
            if (error) throw error;
            window.isHistoryLoaded = false; window.isWeeklyLoaded = false; window.isRaportLoaded = false;
            checkAndLoadChecklistByDate(divisi); // Langsung kunci tampilan tanggal tersebut
            showToast('Ceklis disimpan!', 'success');
            switchTab('data-history');
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        async function loadHistoryTable(forceRefresh) {
          if (!currentUser) return;

          var roleStr = String(currentUser.role || '').toLowerCase();
          var isAdmin = isUserAdmin(currentUser) || roleStr.includes('kepala administrasi');
          var isOnlyOwnHistory = (roleStr.includes('kasir') || roleStr.includes('keuangan')) && !isAdmin;

          var selType = document.getElementById('historyType');
          var selIM = document.getElementById('historyIM');

          // Jika yang login adalah Kasir atau Keuangan (Banin/Banat):
          // Kunci otomatis ke divisinya sendiri & sembunyikan dropdown Divisi/Unit
          if (isOnlyOwnHistory) {
            var myDivisi = roleStr.includes('keuangan') ? 'CLHKA' : (roleStr.includes('permak') ? 'CLHP' : 'CLHK');
            if (selType) {
              selType.value = myDivisi;
              selType.style.display = 'none';
            }
            if (selIM) {
              selIM.value = currentUser.im || 'Banin';
              selIM.style.display = 'none';
            }
          } else {
            if (selType) selType.style.display = '';
            if (selIM) selIM.style.display = '';
          }

          var type = selType ? selType.value : 'CLHK';
          var im = selIM ? selIM.value : 'ALL';
          var m = document.getElementById('historyMonth') ? document.getElementById('historyMonth').value : '';
          var tbody = document.getElementById('historyTableBody');

          if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-indigo-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin text-3xl mb-3 block"></i>Menarik data ceklis...</td></tr>';

          try {
            let query = supaClient.from('checklists').select('*').eq('divisi', type).order('tanggal', { ascending: false });

            // KHUSUS KASIR & KEUANGAN: Hanya tampilkan riwayat milik user yang sedang login saja
            if (isOnlyOwnHistory) {
              query = query.eq('username', currentUser.username);
            } else if (im !== 'ALL') {
              query = query.eq('im', im);
            }

            if (m) {
              var year = m.split('-')[0];
              var month = m.split('-')[1];
              var lastDay = new Date(year, month, 0).getDate();
              query = query.gte('tanggal', year + '-' + month + '-01').lte('tanggal', year + '-' + month + '-' + lastDay);
            }

            const { data, error } = await query;
            if (error) throw error;

            window.isHistoryLoaded = true;
            renderHistoryTable(type, data || []);
          } catch (err) {
            if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-red-500 font-bold">Koneksi gagal: ' + err.message + '</td></tr>';
          }
        }

        function renderHistoryTable(type, list) {
          var tbody = document.getElementById('historyTableBody');
          if (!tbody) return;
          tbody.innerHTML = '';

          if (!list || list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Tidak ada riwayat ceklis pada filter ini.</td></tr>';
            return;
          }

          list.forEach(item => {
            // Izinkan staf menghapus riwayat miliknya sendiri (dan Gudang/Admin bisa menghapus data di tabelnya)
            var roleStr = String(currentUser ? currentUser.role : '').toLowerCase();
            var canDelete = isUserAdmin(currentUser) || roleStr.includes('kepala') || roleStr.includes('gudang') || (currentUser && item.username === currentUser.username);

            var btnHapus = canDelete
              ? '<button type="button" onclick="deleteHistoryItem(\'' + type + '\', \'' + item.id + '\', \'' + item.tanggal + '\')" class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 active:scale-95 transition" title="Hapus Riwayat Ceklis"><i class="fa-solid fa-trash-can"></i> Hapus</button>'
              : '-';

            var nilaiColHtml = '';
            var gradeColHtml = '';
            if (typeof isExcusedChecklist === 'function' && isExcusedChecklist(item)) {
              var code = getExcusedCode(item);
              var info = EXCUSED_STATUS_MAP[code] || { label: code, badge: 'bg-slate-100 text-slate-700', icon: 'fa-calendar-xmark' };
              nilaiColHtml = '<span class="px-2.5 py-1 rounded-full text-[10px] font-black ' + info.badge + '"><i class="fa-solid ' + info.icon + ' mr-1"></i>' + info.label + '</span>';
              gradeColHtml = '<span class="text-[10px] font-bold text-slate-400 italic">Dikecualikan</span>';
            } else {
              nilaiColHtml = '<span class="font-black">' + (item.nilai_akhir || 0) + '</span>';
              gradeColHtml = '<span class="font-black ' + (item.predikat === 'A' ? 'text-emerald-700' : 'text-slate-800') + '">' + (item.predikat || '-') + '</span>';
            }

            tbody.innerHTML += '<tr class="hover:bg-slate-50">' +
              '<td class="py-3 px-3 font-semibold text-slate-600">' + item.tanggal + '</td>' +
              '<td class="py-3 px-4 font-bold text-slate-800">' + item.nama + (item.catatan ? '<p class="text-[10px] text-slate-400 font-normal mt-0.5">' + item.catatan + '</p>' : '') + '</td>' +
              '<td class="py-3 px-3"><span class="px-2 py-0.5 rounded text-[10px] font-bold ' + (item.im === 'Banin' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800') + '">' + item.im + '</span></td>' +
              '<td class="py-3 px-3 text-center">' + nilaiColHtml + '</td>' +
              '<td class="py-3 px-3 text-center">' + gradeColHtml + '</td>' +
              '<td class="py-3 px-4 text-center">' + btnHapus + '</td></tr>';
          });
        }

        async function deleteHistoryItem(type, id, tgl) {
          if (!confirm('Yakin ingin menghapus data riwayat ceklis tanggal ' + (tgl || '') + ' ini?')) return;
          showLoading('Menghapus riwayat ceklis...');
          try {
            const { error } = await supaClient.from('checklists').delete().eq('id', id);
            hideLoading();
            if (error) throw error;
            window.isHistoryLoaded = false;
            window.isWeeklyLoaded = false;
            window.isRaportLoaded = false;
            showToast('Riwayat ceklis berhasil dihapus!', 'success');
            loadHistoryTable(true);
          } catch (err) {
            hideLoading();
            showToast('Gagal menghapus: ' + err.message, 'error');
          }
        }

        async function loadLaporanTable() {
          var b = document.getElementById('filterLaporanBulan').value;
          var d = document.getElementById('filterLaporanDivisi') ? document.getElementById('filterLaporanDivisi').value : 'ALL';
          var u = document.getElementById('filterLaporanUnit') ? document.getElementById('filterLaporanUnit').value : 'ALL';

          var roleStr = String(currentUser.role || '').toLowerCase();
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          var isAdmin = isUserAdmin(currentUser);

          var tb = document.getElementById('laporanTableBody');
          if (tb) tb.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-slate-400">Memuat laporan...</td></tr>';

          try {
            let query = supaClient.from('laporan_bulanan').select('*').order('created_at', { ascending: false });

            // 1. Filter berdasarkan Bulan
            if (b) {
              query = query.eq('periode', b);
            }

            // 2. Filter berdasarkan Hak Akses (Jabatan)
            if (!isAdmin && !isKepalaAdmin) {
              // Jika staf biasa (Gudang/Keuangan), tampilkan semua laporan di Divisi & Unitnya
              query = query.eq('divisi', currentUser.role).eq('im', currentUser.im);
            } else {
              // Jika Kepala Administrasi / Admin, bisa filter divisi lain
              if (d !== 'ALL') query = query.ilike('divisi', '%' + d + '%');
              if (u !== 'ALL') query = query.eq('im', u);
            }

            const { data, error } = await query;
            if (error) throw error;

            cachedLaporanList = data || [];
            renderLaporanTable(cachedLaporanList);
          } catch (err) {
            if (tb) tb.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-red-500 font-bold">Gagal memuat: ' + err.message + '</td></tr>';
          }
        }

        function renderLaporanTable(list) {
          var tbody = document.getElementById('laporanTableBody');
          var printBody = document.getElementById('laporanPrintTableBody');
          if (!tbody || !printBody) return;

          tbody.innerHTML = '';
          printBody.innerHTML = '';

          if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-slate-400">Tidak ada laporan bulan ini.</td></tr>';
            printBody.innerHTML = '<tr><td colspan="5" class="py-4 text-center">Belum ada data laporan yang diunggah.</td></tr>';
            return;
          }

          list.forEach((r, i) => {
            var tgl = new Date(r.created_at).toISOString().split('T')[0];
            // Tabel Layar
            tbody.innerHTML += '<tr class="hover:bg-slate-50"><td class="py-3 px-3 text-center">' + (i + 1) + '</td><td class="py-3 px-3">' + r.periode + '</td><td class="py-3 px-4 font-black">' + r.jenis + '</td><td class="py-3 px-3">' + r.divisi + ' - ' + r.im + '</td><td class="py-3 px-3">' + r.petugas + '</td><td class="py-3 px-3">' + tgl + '</td><td class="py-3 px-4 text-center"><button onclick="exportLaporanToExcel(\'' + r.id + '\')" class="px-2 py-1 bg-emerald-100 text-emerald-800 rounded mr-2" title="Unduh File Excel"><i class="fa-solid fa-download"></i></button><button onclick="deleteLaporan(\'' + r.id + '\')" class="p-1 text-red-600"><i class="fa-solid fa-trash"></i></button></td></tr>';

            // Tabel Kertas Cetak
            printBody.innerHTML += '<tr><td class="py-2 px-3 border border-black text-center">' + (i + 1) + '</td><td class="py-2 px-3 border border-black font-bold">' + r.divisi + ' ' + r.im + '</td><td class="py-2 px-3 border border-black">' + r.jenis + '</td><td class="py-2 px-3 border border-black">' + r.petugas + '</td><td class="py-2 px-3 border border-black text-center">' + tgl + '</td></tr>';
          });
        }

        function openLaporanModal() {
          document.getElementById('laporanRawJson').value = ''; document.getElementById('laporanFormBulan').value = new Date().toISOString().substring(0, 7); document.getElementById('laporanFileName').innerText = 'Pilih Excel';
          var sel = document.getElementById('laporanFormJenis'); sel.innerHTML = '<option disabled selected>Pilih...</option>';
          var div = String(currentUser.role || '').toLowerCase();
          if (div.includes('admin') || div.includes('kepala')) div = 'ALL'; else if (div.includes('gudang')) div = 'gudang'; else if (div.includes('keuangan')) div = 'keuangan'; else if (div.includes('sarpras')) div = 'sarpras'; else if (div.includes('permak')) div = 'permak'; else if (div.includes('bazar') || div.includes('kantin')) div = 'bazar';
          if (div === 'ALL') { for (let k in KATEGORI_LAPORAN) KATEGORI_LAPORAN[k].forEach(i => sel.innerHTML += '<option value="' + i + '">' + i + '</option>'); }
          else if (KATEGORI_LAPORAN[div]) { KATEGORI_LAPORAN[div].forEach(i => sel.innerHTML += '<option value="' + i + '">' + i + '</option>'); }
          openModal('laporanModal');
        }

        function handleReportUpload(e) {
          var file = e.target.files[0]; 
          if (!file) return; 
          
          // Proteksi Ukuran File (Maksimal 3 MB agar database tidak overload)
          if (file.size > 3 * 1024 * 1024) {
            e.target.value = '';
            return showToast('Ukuran file terlalu besar! Maksimal 3 MB.', 'error');
          }

          document.getElementById('laporanFileName').innerText = file.name;
          var ext = file.name.split('.').pop().toLowerCase();

          if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') {
            // Format Excel lama: Diolah jadi baris data
            var r = new FileReader(); 
            r.onload = function (evt) {
              try {
                var wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
                var json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
                if (!json.length) throw new Error("File Kosong"); 
                document.getElementById('laporanRawJson').value = JSON.stringify(json); 
                showToast('File Excel siap diunggah!', 'success');
              } catch (err) { showToast('Gagal: ' + err.message, 'error'); }
            }; 
            r.readAsArrayBuffer(file);
          } else if (ext === 'pdf' || ext === 'doc' || ext === 'docx') {
            // Format PDF & Word: Disimpan utuh sebagai Base64 di dalam JSON
            var r = new FileReader();
            r.onload = function (evt) {
              var base64Data = evt.target.result;
              var docJson = {
                _is_document: true,
                filename: file.name,
                mime: file.type,
                base64: base64Data
              };
              document.getElementById('laporanRawJson').value = JSON.stringify(docJson);
              showToast('File ' + ext.toUpperCase() + ' siap diunggah!', 'success');
            };
            r.readAsDataURL(file);
          } else {
            showToast('Format file tidak didukung!', 'error');
            e.target.value = '';
          }
        }

        async function submitLaporanForm(e) {
          e.preventDefault();
          var j = document.getElementById('laporanRawJson').value;
          if (!j) return showToast('Pilih file Excel terlebih dahulu!', 'error');

          var bulanInput = document.getElementById('laporanFormBulan').value;
          if (!bulanInput) { bulanInput = new Date().toISOString().substring(0, 7); }

          var payload = {
            periode: bulanInput,
            jenis: document.getElementById('laporanFormJenis').value || 'Laporan Bulanan',
            data_json: JSON.parse(j),
            divisi: currentUser.role,
            im: currentUser.im || 'Banin',
            petugas: currentUser.nama
          };

          showLoading('Mengunggah Laporan...');
          try {
            const { error } = await supaClient.from('laporan_bulanan').insert([payload]);
            hideLoading();
            if (error) throw error;
            showToast('Laporan Berhasil Diunggah!', 'success');
            closeModal('laporanModal');
            loadLaporanTable();
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        function exportLaporanToExcel(id) {
          var r = cachedLaporanList.find(x => x.id === id); 
          if (!r || !r.data_json) return showToast('Data tidak ada!', 'error');
          
          var data = r.data_json;

          if (data._is_document && data.base64) {
            // Download file utuh sebagai Word / PDF sesuai aslinya
            var link = document.createElement('a');
            link.href = data.base64;
            link.download = data.filename || (r.jenis + '_' + r.periode);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast('Mendownload file dokumen...', 'success');
          } else {
            // Download sebagai Excel jika asalnya berupa baris data tabel
            var wb = XLSX.utils.book_new(); 
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), "Laporan"); 
            XLSX.writeFile(wb, r.jenis + "_" + r.periode + ".xlsx");
          }
        }

        async function deleteLaporan(id) {
          if (!confirm('Hapus laporan?')) return; showLoading('Menghapus...');
          try { await supaClient.from('laporan_bulanan').delete().eq('id', id); hideLoading(); showToast('Dihapus!', 'success'); loadLaporanTable(); } catch (e) { hideLoading(); showToast(e.message, 'error'); }
        }

        // ==========================================
        // AGREGASI LOKAL (WEEKLY & MONTHLY)
        // ==========================================
        // ==========================================
        // AGREGASI LAPORAN MINGGUAN (DINAMIS MENGIKUTI KATEGORI)
        // ==========================================
        async function loadWeeklyReport(forceRefresh) {
          if (forceRefresh === false && window.isWeeklyLoaded) return;
          var type = document.getElementById('weeklyType').value, im = document.getElementById('weeklyIM').value, m = document.getElementById('weeklyMonth').value, w = document.getElementById('weeklyWeek').value;
          var tb = document.getElementById('weeklyTableBody'); if (tb) tb.innerHTML = '<tr><td colspan="15" class="py-10 text-center text-sky-500 font-bold">Mengolah data mingguan...</td></tr>';

          try {
            let query = supaClient.from('checklists').select('*').eq('divisi', type);
            if (im !== 'ALL') query = query.eq('im', im);
            if (m) {
              var ld = new Date(m.split('-')[0], m.split('-')[1], 0).getDate();
              var startDay = '01', endDay = String(ld).padStart(2, '0');
              if (w === '1') { startDay = '01'; endDay = '07'; }
              else if (w === '2') { startDay = '08'; endDay = '14'; }
              else if (w === '3') { startDay = '15'; endDay = '21'; }
              else if (w === '4') { startDay = '22'; endDay = '28'; }
              else if (w === '5') { startDay = '29'; endDay = String(ld).padStart(2, '0'); }
              query = query.gte('tanggal', m + '-' + startDay).lte('tanggal', m + '-' + endDay);
            }
            const { data, error } = await query; if (error) throw error;
            window.isWeeklyLoaded = true;

            var catNames = [];
            if (cachedCriteria && cachedCriteria[type]) {
              for (let k in cachedCriteria[type]) catNames.push(cachedCriteria[type][k].name);
            }
            var catCount = catNames.length;

            var res = { meta: { type: type, im: im, month: m, week: w, categoryNames: catNames }, data: [] };
            var userMap = {};

            data.forEach(d => {
              if (!userMap[d.username]) {
                userMap[d.username] = { nama: d.nama, im: d.im, hadirCount: 0, izinCount: 0, sum: 0, catSums: new Array(catCount).fill(0), catDivisors: new Array(catCount).fill(0) };
              }
              // Jika statusnya Off / Tugas Belanja / Libur Pondok / Izin, jangan masukkan ke pembagi nilai!
              if (isExcusedChecklist(d)) {
                userMap[d.username].izinCount++;
                return;
              }
              userMap[d.username].hadirCount++;
              userMap[d.username].sum += Number(d.nilai_akhir || 0);

              var sArr = d.scores || [];
              for (let c = 0; c < catCount; c++) {
                if (sArr[c] !== undefined && sArr[c] !== null) {
                  userMap[d.username].catSums[c] += Number(sArr[c]);
                  userMap[d.username].catDivisors[c]++;
                }
              }
            });

            var i = 1;
            for (let u in userMap) {
              var hadir = userMap[u].hadirCount;
              var izin = userMap[u].izinCount;
              var avg = hadir > 0 ? (userMap[u].sum / hadir).toFixed(1) : '-';
              var pred = hadir === 0 ? 'OFF/IZIN' : (avg >= 85 ? 'A' : (avg >= 75 ? 'B' : (avg >= 65 ? 'C' : 'D')));

              var catAverages = [];
              for (let c = 0; c < catCount; c++) {
                if (userMap[u].catDivisors[c] > 0) {
                  catAverages.push(Math.round(userMap[u].catSums[c] / userMap[u].catDivisors[c]) + '%');
                } else {
                  catAverages.push('-');
                }
              }

              var hariLabel = hadir + ' hr' + (izin > 0 ? ' (+' + izin + ' Off/Izin)' : '');
              res.data.push({
                no: i++, nama: userMap[u].nama, im: userMap[u].im, count: hariLabel,
                catAverages: catAverages,
                rataRata: avg, predikat: pred
              });
            }
            renderWeeklyReport(res);
          } catch (err) { if (tb) tb.innerHTML = '<tr><td colspan="15" class="py-6 text-center text-red-500">Gagal memuat: ' + err.message + '</td></tr>'; }
        }

        function renderWeeklyReport(res) {
          document.getElementById('weeklyPrintTitle').innerText = 'LAPORAN MINGGUAN ' + res.meta.type;
          document.getElementById('weeklyMetaMonth').innerText = res.meta.month;
          if (document.getElementById('weeklyMetaPeriod')) document.getElementById('weeklyMetaPeriod').innerText = 'Minggu ke-' + (res.meta.week || '-');
          
          var textUnit = (res.meta.im === 'ALL') ? 'Semua Unit' : res.meta.im;
          if (document.getElementById('weeklyMetaUnit')) document.getElementById('weeklyMetaUnit').innerText = textUnit;

          if (document.getElementById('weeklyKepalaGudangSign')) {
            document.getElementById('weeklyKepalaGudangSign').innerText = (res.meta.im === 'Banat') ? 'Reza Muhammad Al-Fanny' : 'Hilman Nurul Alfin, S.E';
          }

          var theadTr = document.querySelector('#tab-weekly-report table thead');
          if (theadTr) {
            var headHtml = '<tr><th class="py-2.5 px-2 border border-slate-300 w-10">No</th>' +
              '<th class="py-2.5 px-3 border border-slate-300 text-left">Nama Pegawai</th>' +
              '<th class="py-2.5 px-2 border border-slate-300 w-16">Unit</th>' +
              '<th class="py-2.5 px-2 border border-slate-300 w-24">Hari Kerja Aktif</th>';
            res.meta.categoryNames.forEach(function (cName) {
              headHtml += '<th class="py-2.5 px-2 border border-slate-300 uppercase">' + cName + '</th>';
            });
            headHtml += '<th class="py-2.5 px-3 border border-slate-300 font-black bg-slate-200 w-20">Rata-Rata</th>' +
              '<th class="py-2.5 px-2 border border-slate-300 w-14">Grade</th></tr>';
            theadTr.innerHTML = headHtml;
          }

          var tbody = document.getElementById('weeklyTableBody'); 
          if (!tbody) return; 
          tbody.innerHTML = '';
          var colSpan = 6 + res.meta.categoryNames.length;
          if (!res.data || res.data.length === 0) { 
            tbody.innerHTML = '<tr><td colspan="' + colSpan + '" class="py-6 text-center text-slate-400">Tidak ada data.</td></tr>'; 
            return; 
          }

          res.data.forEach(r => {
            var rowHtml = '<tr class="text-center hover:bg-slate-50"><td class="py-2.5 px-2 border">' + r.no + '</td><td class="py-2.5 px-3 border text-left font-bold">' + r.nama + '</td><td class="py-2.5 px-2 border">' + r.im + '</td><td class="py-2.5 px-2 border font-semibold text-slate-700">' + r.count + '</td>';
            r.catAverages.forEach(function (score) {
              rowHtml += '<td class="border text-emerald-700 font-bold">' + score + '</td>';
            });
            rowHtml += '<td class="py-2.5 px-3 border font-black bg-slate-100">' + r.rataRata + '</td><td class="py-2.5 px-2 border font-black">' + r.predikat + '</td></tr>';
            tbody.innerHTML += rowHtml;
          });
        }

        async function loadMonthlyRaport(forceRefresh) {
          if (forceRefresh === false && window.isRaportLoaded) return;
          var type = document.getElementById('raportType').value, im = document.getElementById('raportIM').value, m = document.getElementById('raportMonth').value;
          var tb = document.getElementById('raportTableBody'); if (tb) tb.innerHTML = '<tr><td colspan="15" class="py-10 text-center text-amber-500 font-bold">Mengolah raport bulanan...</td></tr>';

          try {
            let query = supaClient.from('checklists').select('*').eq('divisi', type);
            if (im !== 'ALL') query = query.eq('im', im);
            if (m) {
              var ld = new Date(m.split('-')[0], m.split('-')[1], 0).getDate();
              query = query.gte('tanggal', m + '-01').lte('tanggal', m + '-' + ld);
            }
            const { data, error } = await query; if (error) throw error;
            window.isRaportLoaded = true;

            var catNames = [];
            if (cachedCriteria && cachedCriteria[type]) {
              for (let k in cachedCriteria[type]) catNames.push(cachedCriteria[type][k].name);
            }
            var catCount = catNames.length;

            var res = { meta: { type: type, im: im, month: m, categoryNames: catNames }, data: [] };
            var userMap = {};

            data.forEach(d => {
              if (!userMap[d.username]) {
                userMap[d.username] = { nama: d.nama, im: d.im, hadirCount: 0, izinCount: 0, sum: 0, catSums: new Array(catCount).fill(0), catDivisors: new Array(catCount).fill(0) };
              }
              // Abaikan hari Off / Tugas Belanja / Libur Pondok / Izin dari pembagi rata-rata bulanan
              if (isExcusedChecklist(d)) {
                userMap[d.username].izinCount++;
                return;
              }
              userMap[d.username].hadirCount++;
              userMap[d.username].sum += Number(d.nilai_akhir || 0);

              var sArr = d.scores || [];
              for (let c = 0; c < catCount; c++) {
                if (sArr[c] !== undefined && sArr[c] !== null) {
                  userMap[d.username].catSums[c] += Number(sArr[c]);
                  userMap[d.username].catDivisors[c]++;
                }
              }
            });

            for (let u in userMap) {
              var hadir = userMap[u].hadirCount;
              var izin = userMap[u].izinCount;
              var avgNum = hadir > 0 ? Number((userMap[u].sum / hadir).toFixed(1)) : 0;
              var pred = hadir === 0 ? 'IZIN' : (avgNum >= 85 ? 'A' : (avgNum >= 75 ? 'B' : (avgNum >= 65 ? 'C' : 'D')));

              var catAverages = [];
              for (let c = 0; c < catCount; c++) {
                if (userMap[u].catDivisors[c] > 0) {
                  catAverages.push(Math.round(userMap[u].catSums[c] / userMap[u].catDivisors[c]) + '%');
                } else {
                  catAverages.push('-');
                }
              }

              var hariLabel = hadir + ' hr' + (izin > 0 ? ' (+' + izin + ' Off/Izin)' : '');
              res.data.push({
                nama: userMap[u].nama, im: userMap[u].im, count: hariLabel,
                catAverages: catAverages,
                rataRata: avgNum, predikat: pred
              });
            }

            res.data.sort((a, b) => b.rataRata - a.rataRata);
            res.data.forEach((d, i) => d.rank = i + 1);

            renderMonthlyRaport(res);
          } catch (err) { if (tb) tb.innerHTML = '<tr><td colspan="15" class="py-6 text-center text-red-500">Gagal memuat: ' + err.message + '</td></tr>'; }
        }

        function renderMonthlyRaport(res) {
          document.getElementById('raportPrintTitle').innerText = 'RAPORT BULANAN ' + res.meta.type;
          document.getElementById('raportMetaMonth').innerText = res.meta.month;
          
          var textUnit = (res.meta.im === 'ALL') ? 'Semua Unit' : res.meta.im;
          if (document.getElementById('raportMetaUnit')) document.getElementById('raportMetaUnit').innerText = textUnit;

          if (document.getElementById('raportKepalaGudangSign')) {
            document.getElementById('raportKepalaGudangSign').innerText = (res.meta.im === 'Banat') ? 'Reza Muhammad Al-Fanny' : 'Hilman Nurul Alfin, S.E';
          }

          var theadTr = document.querySelector('#tab-monthly-raport table thead');
          if (theadTr) {
            var headHtml = '<tr><th class="py-2.5 px-2 border border-slate-300 w-12 bg-amber-100 text-amber-900">Rank</th>' +
              '<th class="py-2.5 px-3 border border-slate-300 text-left">Nama Pegawai</th>' +
              '<th class="py-2.5 px-2 border border-slate-300 w-16">Unit</th>' +
              '<th class="py-2.5 px-2 border border-slate-300 w-24">Hari Kerja Aktif</th>';
            res.meta.categoryNames.forEach(function (cName) {
              headHtml += '<th class="py-2.5 px-2 border border-slate-300 uppercase">' + cName + '</th>';
            });
            headHtml += '<th class="py-2.5 px-3 border border-slate-300 font-black bg-emerald-50 text-emerald-900 w-20">Rata-Rata</th>' +
              '<th class="py-2.5 px-2 border border-slate-300 w-14">Grade</th></tr>';
            theadTr.innerHTML = headHtml;
          }

          var tbody = document.getElementById('raportTableBody'); 
          if (!tbody) return; 
          tbody.innerHTML = '';
          var colSpan = 6 + res.meta.categoryNames.length;
          if (!res.data || res.data.length === 0) { 
            tbody.innerHTML = '<tr><td colspan="' + colSpan + '" class="py-6 text-center text-slate-400">Tidak ada data.</td></tr>'; 
            return; 
          }

          res.data.forEach(r => {
            var rowHtml = '<tr class="text-center hover:bg-slate-50"><td class="py-2.5 px-2 border font-black bg-slate-100">' + r.rank + '</td><td class="py-2.5 px-3 border text-left font-bold">' + r.nama + '</td><td class="py-2.5 px-2 border">' + r.im + '</td><td class="py-2.5 px-2 border font-semibold text-slate-700">' + r.count + '</td>';
            r.catAverages.forEach(function (score) {
              rowHtml += '<td class="border text-emerald-700 font-bold">' + score + '</td>';
            });
            rowHtml += '<td class="py-2.5 px-3 border font-black bg-emerald-50">' + r.rataRata.toFixed(1) + '</td><td class="py-2.5 px-2 border font-black">' + r.predikat + '</td></tr>';
            tbody.innerHTML += rowHtml;
          });
        }

        // ==========================================
        // KELOLA USER & PENGINGAT WA
        // ==========================================
        async function loadUsersForDropdowns() {
          try { const { data } = await supaClient.from('users').select('*').eq('status', 'Aktif'); if (data) cachedUsers = data; } catch (e) { }
        }

        async function loadUsersTable(forceRefresh) {
          if (forceRefresh === false && window.isUsersLoaded) return;
          var tbody = document.getElementById('userTableBody'); if (tbody) tbody.innerHTML = '<tr><td colspan="9" class="py-10 text-center font-bold">Memuat...</td></tr>';
          try {
            const { data, error } = await supaClient.from('users').select('*').order('role', { ascending: true });
            if (error) throw error; window.isUsersLoaded = true; renderUsersTable(data);
          } catch (err) { if (tbody) tbody.innerHTML = '<tr><td colspan="9" class="py-6 text-center text-red-500">Gagal.</td></tr>'; }
        }

        function renderUsersTable(users) {
          var tbody = document.getElementById('userTableBody'); if (!tbody) return; tbody.innerHTML = '';
          if (!users.length) { tbody.innerHTML = '<tr><td colspan="9" class="py-6 text-center text-slate-400">Tidak ada data.</td></tr>'; return; }
          users.forEach(u => {
            tbody.innerHTML += '<tr class="hover:bg-slate-50"><td class="py-3 px-3 text-center">' + u.id.substring(0, 5) + '</td><td class="py-3 px-4 font-bold">' + u.nama + '</td><td class="py-3 px-3">' + u.username + '</td><td class="py-3 px-3">••••</td><td class="py-3 px-3">' + u.role + '</td><td class="py-3 px-3">' + u.im + '</td><td class="py-3 px-4">' + (u.nowa || '-') + '</td><td class="py-3 px-3 text-center">' + u.status + '</td><td class="py-3 px-4 text-center"><button onclick=\'openEditUserModal(' + JSON.stringify(u) + ')\' class="p-1 text-emerald-600"><i class="fa-solid fa-pen"></i></button> <button onclick="promptDeleteUser(\'' + u.id + '\',\'' + u.nama + '\')" class="p-1 text-red-600"><i class="fa-solid fa-trash"></i></button></td></tr>';
          });
        }

        function openUserFormModal() { document.getElementById('userFormId').value = ''; document.getElementById('userFormNama').value = ''; document.getElementById('userFormUsername').value = ''; document.getElementById('userFormPassword').value = ''; openModal('userFormModal'); }
        function openEditUserModal(u) { document.getElementById('userFormId').value = u.id; document.getElementById('userFormNama').value = u.nama; document.getElementById('userFormUsername').value = u.username; document.getElementById('userFormPassword').value = u.password; document.getElementById('userFormNoWA').value = u.nowa || ''; document.getElementById('userFormRole').value = u.role; document.getElementById('userFormIM').value = u.im; document.getElementById('userFormStatus').value = u.status; openModal('userFormModal'); }

        async function submitUserForm(e) {
          e.preventDefault(); var id = document.getElementById('userFormId').value.trim() || null;
          var payload = { nama: document.getElementById('userFormNama').value.trim(), username: document.getElementById('userFormUsername').value.trim(), password: document.getElementById('userFormPassword').value.trim(), role: document.getElementById('userFormRole').value, im: document.getElementById('userFormIM').value, nowa: document.getElementById('userFormNoWA').value.trim(), status: document.getElementById('userFormStatus').value };
          showLoading('Menyimpan...');
          try { if (id) await supaClient.from('users').update(payload).eq('id', id); else await supaClient.from('users').insert([payload]); hideLoading(); showToast('Tersimpan!', 'success'); closeModal('userFormModal'); loadUsersTable(true); } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        function promptDeleteUser(id, nm) { pendingDeleteUserId = id; document.getElementById('userDeleteConfirmName').innerText = nm; openModal('userDeleteConfirmModal'); }
        async function executeDeleteUser() {
          if (!pendingDeleteUserId) return; showLoading('Menghapus...');
          try { await supaClient.from('users').delete().eq('id', pendingDeleteUserId); hideLoading(); closeModal('userDeleteConfirmModal'); showToast('Dihapus!', 'success'); loadUsersTable(true); } catch (err) { }
        }

        function ensureOwnProfileModalExists() {
          if (document.getElementById('ownProfileModal')) return;
          var modal = document.createElement('div');
          modal.id = 'ownProfileModal';
          modal.style.display = 'none';
          modal.style.zIndex = '9999';
          modal.className = 'fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4';
          modal.innerHTML = `
            <div class="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
              <div class="flex justify-between items-center pb-3 border-b">
                <div class="flex items-center gap-2.5">
                  <div class="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center text-lg">
                    <i class="fa-solid fa-key"></i>
                  </div>
                  <div>
                    <h3 class="text-sm sm:text-base font-black text-slate-800">Ganti Password & Kontak</h3>
                    <p id="ownProfileRoleSub" class="text-[11px] text-slate-500">Perbarui kata sandi akun Anda</p>
                  </div>
                </div>
                <button type="button" onclick="closeModal('ownProfileModal')" class="text-slate-400 hover:text-slate-600 p-1">
                  <i class="fa-solid fa-xmark text-lg"></i>
                </button>
              </div>

              <form onsubmit="submitOwnProfile(event)" class="space-y-3.5 text-xs">
                <div>
                  <label class="block font-bold text-slate-500 uppercase text-[10px] mb-1">Nama Akun / Pengguna</label>
                  <input type="text" id="ownProfileNameDisplay" readonly class="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-700 cursor-not-allowed">
                </div>

                <div>
                  <label class="block font-bold text-slate-700 uppercase text-[10px] mb-1">Nomor WhatsApp Aktif</label>
                  <div class="relative">
                    <span class="absolute inset-y-0 left-0 flex items-center pl-3 text-emerald-600">
                      <i class="fa-brands fa-whatsapp text-sm"></i>
                    </span>
                    <input type="text" id="ownProfileNoWA" placeholder="0812xxxxxxxx" class="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600">
                  </div>
                </div>

                <div>
                  <label class="block font-bold text-slate-700 uppercase text-[10px] mb-1">Password Baru *</label>
                  <div class="relative">
                    <span class="absolute inset-y-0 left-0 flex items-center pl-3 text-amber-600">
                      <i class="fa-solid fa-lock text-sm"></i>
                    </span>
                    <input type="password" id="ownProfilePassword" placeholder="Ketik password baru..." class="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-amber-500">
                    <button type="button" onclick="toggleOwnNewPassVisibility()" class="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600">
                      <i id="ownPassEyeIcon" class="fa-solid fa-eye"></i>
                    </button>
                  </div>
                  <p class="text-[10px] text-slate-400 mt-1 italic">Kosongkan kolom password jika hanya ingin mengubah nomor WA.</p>
                </div>

                <div class="flex justify-end gap-2 pt-3 border-t">
                  <button type="button" onclick="closeModal('ownProfileModal')" class="px-4 py-2.5 border rounded-xl font-bold text-slate-600 hover:bg-slate-50">Batal</button>
                  <button type="submit" class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-md active:scale-95 transition flex items-center gap-1.5">
                    <i class="fa-solid fa-check"></i>
                    <span>Simpan Perubahan</span>
                  </button>
                </div>
              </form>
            </div>
          `;
          document.body.appendChild(modal);
          if (typeof ALL_MODAL_IDS !== 'undefined' && !ALL_MODAL_IDS.includes('ownProfileModal')) {
            ALL_MODAL_IDS.push('ownProfileModal');
          }
        }

        function toggleOwnNewPassVisibility() {
          var inp = document.getElementById('ownProfilePassword');
          var ic = document.getElementById('ownPassEyeIcon');
          if (!inp || !ic) return;
          if (inp.type === 'password') {
            inp.type = 'text';
            ic.className = 'fa-solid fa-eye-slash';
          } else {
            inp.type = 'password';
            ic.className = 'fa-solid fa-eye';
          }
        }

        function openOwnProfileModal() {
          if (!currentUser) return;
          ensureOwnProfileModalExists();
          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          document.getElementById('ownProfileNameDisplay').value = isWali ? (currentUser.nama_santri || currentUser.nama) : currentUser.nama;
          document.getElementById('ownProfileNoWA').value = currentUser.nowa || '';
          document.getElementById('ownProfilePassword').value = '';
          if (document.getElementById('ownProfileRoleSub')) {
            document.getElementById('ownProfileRoleSub').innerText = isWali ? 'Akun Belanja Wali Santri' : ('Akun Staf: ' + (currentUser.role || ''));
          }
          openModal('ownProfileModal');
        }

        async function submitOwnProfile(e) {
          e.preventDefault();
          if (!currentUser) return;
          var nowa = document.getElementById('ownProfileNoWA').value.trim();
          var pass = document.getElementById('ownProfilePassword').value.trim();

          if (!pass && nowa === (currentUser.nowa || '')) {
            return showToast('Masukkan password baru atau ubah nomor WA terlebih dahulu.', 'info');
          }

          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          showLoading('Menyimpan password & kontak...');

          try {
            if (isWali) {
              // Simpan ke tabel master_santri untuk Wali Santri
              var payloadSantri = { no_wa_wali: nowa };
              if (pass) payloadSantri.password = pass;
              const { error } = await supaClient.from('master_santri').update(payloadSantri).eq('id', currentUser.id);
              if (error) throw error;
            } else {
              // Simpan ke tabel users untuk semua Staf / Karyawan
              var payloadStaf = { nowa: nowa };
              if (pass) payloadStaf.password = pass;
              const { error } = await supaClient.from('users').update(payloadStaf).eq('id', currentUser.id);
              if (error) throw error;
            }

            hideLoading();
            currentUser.nowa = nowa;
            if (pass) currentUser.password = pass;
            sessionStorage.setItem('ISLAMMART_USER', JSON.stringify(currentUser));

            // Jika Wali Santri sedang di form belanja, ikut perbarui nomor WA otomatis
            if (isWali && document.getElementById('orderNoWaSupplier')) {
              document.getElementById('orderNoWaSupplier').value = nowa;
            }

            showToast(pass ? 'Password berhasil diperbarui!' : 'Nomor WA berhasil diperbarui!', 'success');
            closeModal('ownProfileModal');
          } catch (err) {
            hideLoading();
            showToast('Gagal menyimpan: ' + err.message, 'error');
          }
        }

        async function loadWaReminder(forceRefresh) {
          if (forceRefresh === false && window.isWaReminderLoaded) return;
          var tb = document.getElementById('waReminderTableBody');
          if (tb) tb.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-emerald-500 font-bold">Mengecek data...</td></tr>';

          try {
            var today = new Date().toISOString().split('T')[0];
            var curMonth = today.substring(0, 7);
            var isAdmin = isUserAdmin(currentUser);
            var roleStr = String(currentUser.role || '').toLowerCase();
            // Deteksi unit gudang (Cek dari kolom 'im' atau dari nama 'role' seperti "Gudang Banin" / "Gudang Banat")
            var myUnit = String(currentUser.im || '').toLowerCase();
            if (roleStr.includes('banin')) myUnit = 'banin';
            else if (roleStr.includes('banat')) myUnit = 'banat';

            var isKepalaAdmin = roleStr.includes('kepala administrasi');

            const { data: users, error: errUsers } = await supaClient.from('users').select('*').eq('status', 'Aktif');
            if (errUsers) throw errUsers;

            if (isKepalaAdmin) {
              // KEPALA ADMINISTRASI: Fokus ke Laporan Bulanan Excel
              const { data: reports, error: errRep } = await supaClient.from('laporan_bulanan').select('petugas').eq('periode', curMonth);
              if (errRep) throw errRep;

              var submittedUsers = reports.map(r => r.petugas);
              var targetRoles = ['gudang', 'keuangan', 'sarpras', 'permak', 'kantin daycare', 'bazar'];
              var exemptedUsers = ['iman_bzr', 'fafa_bzr']; // Pengecualian sementara agar tidak ditagih lapbul

              unsubmittedStaffList = users.filter(u => {
                var uName = String(u.username || '').toLowerCase();
                if (exemptedUsers.includes(uName)) return false; // Abaikan akun yang dikecualikan

                var uRole = String(u.role || '').toLowerCase();
                var isTarget = targetRoles.some(tr => uRole.includes(tr));
                var hasSubmitted = submittedUsers.includes(u.nama);
                return isTarget && !hasSubmitted;
              });
            } else {
              // ADMIN & GUDANG: Fokus ke Form Ceklis Harian Operasional
              const { data: checks, error: errChecks } = await supaClient.from('checklists').select('username').eq('tanggal', today);
              if (errChecks) throw errChecks;

              var filledUsernames = checks.map(c => c.username);
              unsubmittedStaffList = users.filter(u => {
                if (filledUsernames.includes(u.username)) return false;
                if (u.username === currentUser.username) return false; // Jangan masukkan diri sendiri

                var uRole = String(u.role || '').toLowerCase();
                var uUnit = String(u.im || '').toLowerCase();

                if (isAdmin) {
                  return uRole.includes('keuangan') || uRole.includes('gudang') || uRole.includes('driver purchasing') || uRole.includes('kasir');
                } else if (roleStr.includes('gudang')) {
                  if (myUnit === 'banin') {
                    // Gudang Banin: Hanya mengingatkan Kasir Banin
                    return uRole.includes('kasir') && uUnit === 'banin';
                  } else if (myUnit === 'banat') {
                    // Gudang Banat: Mengingatkan karyawan unit Banat (Kasir Banat, Permak, dll di Banat)
                    return (uUnit === 'banat' && !uRole.includes('gudang') && !uRole.includes('kepala')) || uRole.includes('permak');
                  }
                }
                return false;
              });
            }

            window.isWaReminderLoaded = true;
            renderWaReminder(today, myUnit);
          } catch (e) {
            if (tb) tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-red-500">Gagal memuat.</td></tr>';
          }
        }

        function renderWaReminder(todayStr, detectedUnit) {
          if (document.getElementById('waReminderDateDisplay')) document.getElementById('waReminderDateDisplay').innerText = todayStr;
          var isAdmin = isUserAdmin(currentUser);
          var roleStr = String(currentUser.role || '').toLowerCase();
          var isKepalaAdmin = roleStr.includes('kepala administrasi');
          var myUnit = detectedUnit || String(currentUser.im || '').toLowerCase();

          var countEl = document.getElementById('waReminderUnfilledCount');
          if (countEl) countEl.innerText = unsubmittedStaffList.length + (isKepalaAdmin ? ' Divisi' : ' Karyawan');

          // Update badge di sidebar & di pojok kanan atas Header
          var badge = document.getElementById('sidebarWaBadge');
          if (badge) { badge.innerText = unsubmittedStaffList.length; badge.style.display = unsubmittedStaffList.length > 0 ? 'inline-block' : 'none'; }

          var headerBadge = document.getElementById('headerWaBadge');
          if (headerBadge) { headerBadge.innerText = unsubmittedStaffList.length; headerBadge.style.display = unsubmittedStaffList.length > 0 ? 'inline-block' : 'none'; }

          var titleEl = document.querySelector('#tab-wa-reminder h2');
          var descEl = document.querySelector('#tab-wa-reminder p');
          if (titleEl && descEl) {
            if (isKepalaAdmin) {
              titleEl.innerText = "Pengingat Laporan Bulanan";
              descEl.innerText = "Tegur Divisi/Petugas yang belum mengunggah file Laporan Bulanan bulan ini.";
            } else if (isAdmin) {
              titleEl.innerText = "Pengingat WA (Administrator)";
              descEl.innerText = "Tegur Staf Operasional yang belum mengisi form harian.";
            } else if (myUnit === 'banat') {
              titleEl.innerText = "Pengingat WA Karyawan (IM Banat)";
              descEl.innerText = "Daftar karyawan IM Banat yang belum mengisi form ceklis hari ini.";
            } else {
              titleEl.innerText = "Pengingat WA Kasir (IM Banin)";
              descEl.innerText = "Daftar kasir IM Banin yang belum mengisi form ceklis hari ini.";
            }
          }

          var tb = document.getElementById('waReminderTableBody'); if (!tb) return; tb.innerHTML = '';
          if (!unsubmittedStaffList.length) { tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-emerald-400 font-bold"><i class="fa-solid fa-circle-check mr-1.5"></i>Alhamdulillah, semua karyawan sudah mengisi form hari ini!</td></tr>'; return; }

          unsubmittedStaffList.forEach(s => {
            var statusBadge = isKepalaAdmin ? "Belum Upload" : "Belum Isi";
            tb.innerHTML += '<tr class="hover:bg-slate-800/40"><td class="py-3 px-4 font-bold text-white">' + s.nama + '</td><td class="py-3 px-3">' + s.role + '</td><td class="py-3 px-3">' + s.im + '</td><td class="py-3 px-4 font-mono text-emerald-400">' + (s.nowa || '-') + '</td><td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300">' + statusBadge + '</span></td><td class="py-3 px-4 text-center"><button onclick="sendWaReminderSingle(\'' + s.nama + '\',\'' + (s.nowa || '') + '\',\'' + s.role + '\',\'' + s.im + '\')" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[11px] font-bold mx-auto flex items-center gap-1.5"><i class="fa-brands fa-whatsapp"></i> Ingatkan WA</button></td></tr>';
          });
        }

        function sendWaReminderSingle(nama, nowa, role, im) {
          var msg = "";
          if (String(currentUser.role || '').toLowerCase().includes('kepala administrasi')) {
            msg = "Assalamu'alaikum.\nYth. Divisi *" + role + "* (" + nama + "),\nMohon segera unggah file *Laporan Bulanan* ke sistem. Tenggat waktu pengumpulan adalah tanggal 3.\nTerima kasih.";
          } else {
            msg = "Assalamu'alaikum.\nYth. *" + nama + "*,\nMohon isi Ceklis Harian (" + role + " - IM " + im + ") untuk hari ini.\nTerima kasih.";
          }
          var phone = (nowa || '').replace(/[^0-9]/g, ''); if (phone.startsWith('0')) phone = '62' + phone.substring(1);
          window.open("https://api.whatsapp.com/send?" + (phone ? "phone=" + phone + "&" : "") + "text=" + encodeURIComponent(msg), '_blank');
        }

        function sendWaReminderAll() {
          if (!unsubmittedStaffList.length) return showToast('Semua aman!', 'info');
          var isAdmin = isUserAdmin(currentUser);
          var roleStr = String(currentUser.role || '').toLowerCase();
          var myUnit = String(currentUser.im || 'Banin').toLowerCase();

          var msg = "";
          if (roleStr.includes('kepala administrasi')) {
            msg = "Assalamu'alaikum.\nPengumuman *Administrasi Islam Mart*:\n\nDivisi berikut belum mengunggah *Laporan Bulanan* periode ini:\n";
            unsubmittedStaffList.forEach((s, i) => msg += (i + 1) + ". " + s.role + " (" + s.nama + ")\n");
          } else {
            var headerText = "Operasional Islam Mart";
            if (!isAdmin) headerText = "Operasional Islam Mart " + (myUnit === 'banat' ? 'Banat & Permak' : 'Banin');
            msg = "Assalamu'alaikum.\nPengumuman *" + headerText + "*:\n\nPetugas berikut belum menyelesaikan ceklis harian hari ini:\n";
            unsubmittedStaffList.forEach((s, i) => msg += (i + 1) + ". " + s.nama + " (" + s.role + " - " + s.im + ")\n");
          }

          window.open("https://api.whatsapp.com/send?text=" + encodeURIComponent(msg), '_blank');
        }

        // === SISTEM AUTO-INSTALL PWA ===
        var deferredPrompt;
        window.addEventListener('beforeinstallprompt', e => {
          e.preventDefault();
          deferredPrompt = e;

          // 1. Tetap munculkan tombol kecil di header
          if (document.getElementById('btnInstallPwa')) {
            document.getElementById('btnInstallPwa').style.display = 'flex';
          }

          // 2. MUNCULKAN POP-UP BESAR SECARA OTOMATIS KE LAYAR
          // Diberi jeda 1,5 detik setelah web terbuka agar terlihat natural
          setTimeout(() => {
            openModal('autoInstallModal');
          }, 1500);
        });

        function promptInstallPwa() {
          if (deferredPrompt) {
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then(c => {
              if (c.outcome === 'accepted') {
                showToast('Aplikasi berhasil dipasang!', 'success');
                closeModal('autoInstallModal');
                if (document.getElementById('btnInstallPwa')) document.getElementById('btnInstallPwa').style.display = 'none';
              }
              deferredPrompt = null;
            });
          } else {
            showToast('Gunakan menu "Tambahkan ke Layar Utama" di browser Anda.', 'info');
          }
        }

        function cetakLaporanBulanan() {
          var bulanVal = document.getElementById('filterLaporanBulan').value;
          document.getElementById('cetakLaporanBulan').innerText = bulanVal || 'Semua Waktu';
          document.getElementById('cetakNamaAdmin').innerText = currentUser.nama;

          // Langsung panggil mesin pembuat PDF A4 Otomatis
          printReport('laporanPrintArea');
        }

        // FITUR BARU: EXPORT WORD BUKU LAPORAN LENGKAP ISLAM MART (TERMASUK ISI DATA EXCEL)
        async function exportLaporanAkhirWord() {
          var bulanVal = document.getElementById('filterLaporanBulan').value;
          if (!bulanVal) return showToast('Pilih periode bulan terlebih dahulu!', 'error');

          // Pisahkan tahun dan nama bulan
          var arrBulan = bulanVal.split('-');
          var tahun = arrBulan[0];
          var namaBulan = new Date(tahun, arrBulan[1] - 1, 1).toLocaleDateString('id-ID', { month: 'long' }).toUpperCase();
          var judulBulanTahun = namaBulan + ' ' + tahun;

          showLoading('Mengumpulkan data dari seluruh divisi...');

          try {
            // 1. Ambil data staf dari database untuk memeriksa kelengkapan & menyusun tabel "Data Karyawan Aktif"
            const { data: users, error: errU } = await supaClient.from('users').select('*').eq('status', 'Aktif').order('nama', { ascending: true });
            if (errU) throw errU;

            var targetRoles = ['gudang', 'keuangan', 'sarpras', 'permak', 'kantin daycare', 'bazar'];
            var exemptedUsers = ['iman_bzr', 'fafa_bzr']; // Pengecualian wajib lapor

            var requiredStaff = users.filter(u => {
              var uName = String(u.username || '').toLowerCase();
              if (exemptedUsers.includes(uName)) return false;
              var uRole = String(u.role || '').toLowerCase();
              return targetRoles.some(tr => uRole.includes(tr));
            });

            // 2. Ambil data Laporan Bulanan yang sudah masuk
            const { data: reports, error: errR } = await supaClient.from('laporan_bulanan').select('*').eq('periode', bulanVal);
            if (errR) throw errR;

            // Deteksi staf yang belum setor
            var submittedNames = reports.map(r => r.petugas);
            var missingStaff = requiredStaff.filter(u => !submittedNames.includes(u.nama));

            if (missingStaff.length > 0) {
              hideLoading();
              var missingNames = missingStaff.map(m => m.nama).join(', ');
              return showToast('GAGAL! Laporan belum lengkap. Staf berikut belum kirim: ' + missingNames, 'error');
            }

            showLoading('Merakit buku laporan & mengekstrak data tabel...');

            // ==========================================
            // BAGIAN A: TABEL DATA KARYAWAN
            // ==========================================
            var tabelKaryawanHtml = `
              <table class="MsoNormalTable" border="1" cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; border:none; margin-bottom: 20px;">
                <thead>
                  <tr style="background:#F2F2F2;">
                    <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;"><b>No</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;"><b>Nama Karyawan</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;"><b>Divisi / Jabatan</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;"><b>Unit (IM)</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;"><b>No. WA</b></td>
                  </tr>
                </thead>
                <tbody>
            `;
            users.forEach((u, idx) => {
              tabelKaryawanHtml += `
                <tr>
                  <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;">${idx + 1}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px;">${u.nama}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px;">${u.role}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;">${u.im || 'Banin'}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;">${u.nowa || '-'}</td>
                </tr>
              `;
            });
            tabelKaryawanHtml += `</tbody></table>`;

            // ==========================================
            // BAGIAN B: TABEL INDEKS PENGUMPULAN DOKUMEN
            // ==========================================
            var tabelIndeksLaporan = `
              <table class="MsoNormalTable" border="1" cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; border:none; margin-bottom: 20px;">
                <thead>
                  <tr style="background:#F2F2F2;">
                    <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center; width:5%;"><b>No</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; width:20%;"><b>Divisi</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; width:10%;"><b>Unit</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; width:25%;"><b>Nama Petugas</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; width:25%;"><b>Jenis Laporan</b></td>
                    <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center; width:15%;"><b>Tanggal Unggah</b></td>
                  </tr>
                </thead>
                <tbody>
            `;
            reports.sort((a, b) => String(a.divisi).localeCompare(String(b.divisi))).forEach((r, idx) => {
              var tglStr = new Date(r.created_at).toLocaleDateString('id-ID');
              tabelIndeksLaporan += `
                <tr>
                  <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;">${idx + 1}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px;"><b>${r.divisi}</b></td>
                  <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;">${r.im}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px;">${r.petugas}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px;">${r.jenis}</td>
                  <td style="border:solid windowtext 1.0pt; padding:6px; text-align:center;">${tglStr}</td>
                </tr>
              `;
            });
            tabelIndeksLaporan += `</tbody></table>`;

            // ==========================================
            // BAGIAN C: EKSTRAK ISI DATA EXCEL MENJADI TABEL WORD
            // ==========================================
            var isiLaporanDivisiHtml = '';
            
            reports.sort((a, b) => String(a.jenis).localeCompare(String(b.jenis))).forEach((r) => {
              var dataJson = r.data_json;
              
              // Periksa apakah ini data tabel Excel (bukan PDF/Word base64)
              if (dataJson && !dataJson._is_document && Array.isArray(dataJson) && dataJson.length > 0) {
                var headers = Object.keys(dataJson[0]);
                
                isiLaporanDivisiHtml += `
                  <br>
                  <h3 style="color: black; margin-bottom: 5px; text-transform: uppercase;">Laporan: ${r.jenis} (${r.im})</h3>
                  <p style="margin-top: 0; font-size: 10pt; color: #555;"><i>Dilaporkan oleh: ${r.petugas} | Divisi: ${r.divisi}</i></p>
                  
                  <table class="MsoNormalTable" border="1" cellspacing="0" cellpadding="0" style="width:100%; border-collapse:collapse; border:none; margin-bottom: 20px; font-size: 9pt;">
                    <thead>
                      <tr style="background:#E2EFDA;">
                `;
                
                // Cetak Header Tabel
                headers.forEach(h => {
                  isiLaporanDivisiHtml += `<td style="border:solid windowtext 1.0pt; padding:4px; text-align:center;"><b>${h}</b></td>`;
                });
                isiLaporanDivisiHtml += `</tr></thead><tbody>`;
                
                // Cetak Isi Baris Data Excel
                dataJson.forEach(row => {
                  isiLaporanDivisiHtml += `<tr>`;
                  headers.forEach(h => {
                    var val = (row[h] !== undefined && row[h] !== null) ? row[h] : '';
                    // Coba format angka jika terlihat seperti nominal uang besar
                    if (typeof val === 'number' && val > 1000) val = val.toLocaleString('id-ID');
                    isiLaporanDivisiHtml += `<td style="border:solid windowtext 1.0pt; padding:4px;">${val}</td>`;
                  });
                  isiLaporanDivisiHtml += `</tr>`;
                });
                
                isiLaporanDivisiHtml += `</tbody></table>`;
              } 
              else if (dataJson && dataJson._is_document) {
                // Jika staf mengunggah PDF / Word
                isiLaporanDivisiHtml += `
                  <br>
                  <h3 style="color: black; margin-bottom: 5px; text-transform: uppercase;">Laporan: ${r.jenis} (${r.im})</h3>
                  <p style="margin-top: 0; font-size: 10pt; color: #555;"><i>Dilaporkan oleh: ${r.petugas} | Divisi: ${r.divisi}</i></p>
                  <p style="border: 1px dashed gray; padding: 10px; background: #f9f9f9; text-align: center; font-size: 10pt; font-style: italic;">
                    [ Laporan ini diunggah dalam format terpisah (${dataJson.filename}). Silakan unduh langsung melalui sistem. ]
                  </p>
                `;
              }
            });

            // ==========================================
            // BAGIAN D: STRUKTUR DOKUMEN HTML WORD
            // ==========================================
            var wordHtmlContent = `
              <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
              <head>
                <meta charset='utf-8'>
                <title>Laporan Akhir Islam Mart</title>
                <!-- [if gte mso 9] >
                  <xml>
                    <w:WordDocument>
                      <w:View>Print</w:View>
                      <w:Zoom>100</w:Zoom>
                      <w:DoNotOptimizeForBrowser/>
                    </w:WordDocument>
                  </xml>
                <! [endif] -->
                <style>
                  @page Section1 {
                    size: 8.27in 11.69in; /* A4 Paper */
                    margin: 1.0in 1.0in 1.0in 1.0in; /* Top Right Bottom Left */
                    mso-header-margin: .5in;
                    mso-footer-margin: .5in;
                    mso-paper-source: 0;
                  }
                  div.Section1 { page: Section1; }
                  body { 
                    font-family: 'Times New Roman', serif; 
                    font-size: 11pt; 
                    line-height: 1.15; 
                    color: black;
                  }
                  h1 { 
                    text-align: center; 
                    font-size: 26pt; 
                    font-weight: bold; 
                    text-transform: uppercase; 
                    margin-bottom: 0;
                    color: #8CC63F; /* Warna Hijau Daun ala Islam Mart */
                  }
                  h2 { 
                    text-align: center; 
                    font-size: 16pt; 
                    font-weight: bold; 
                    text-transform: uppercase; 
                    margin-top: 5px;
                    margin-bottom: 30px;
                  }
                  h3 {
                    font-size: 12pt;
                    font-weight: bold;
                    margin-top: 20px;
                    margin-bottom: 5px;
                  }
                  .paragraf-indent {
                    text-align: justify;
                    text-indent: 0.5in;
                    margin-top: 10px;
                    margin-bottom: 10px;
                  }
                  .cover-page {
                    page-break-after: always;
                  }
                  .cover-title {
                    text-align: center;
                    font-size: 36pt;
                    font-weight: bold;
                    color: #8CC63F;
                    margin-top: 3in;
                  }
                  .cover-subtitle {
                    text-align: center;
                    font-size: 24pt;
                    color: #FFC000;
                    margin-top: 20px;
                    font-weight: bold;
                  }
                  .text-center { text-align: center; }
                  .text-bold { font-weight: bold; }
                  .highlight-title {
                      color: #8CC63F; 
                      text-align: center; 
                      font-size: 32pt; 
                      font-weight: bold; 
                      margin-top: 3in; 
                      margin-bottom: 0;
                  }
                  .highlight-subtitle {
                      color: #FFC000; 
                      text-align: center; 
                      font-size: 24pt; 
                      font-weight: bold; 
                      margin-top: 10px;
                  }
                </style>
              </head>
              <body>
                <div class="Section1">
                  
                  <!-- HALAMAN 1: SAMPUL (COVER) -->
                  <div class="cover-page">
                    <h1 class="highlight-title">Islam Mart</h1>
                    <h2 class="highlight-subtitle">LAPORAN KERJA BULANAN</h2>
                    <h2 class="highlight-subtitle" style="font-size: 18pt;">${judulBulanTahun}</h2>
                  </div>

                  <!-- HALAMAN 2: LEMBAR PENGESAHAN -->
                  <div style="page-break-after: always;">
                    <h2 style="color: black;">LEMBAR PENGESAHAN</h2>
                    <p style="text-align: right; margin-bottom: 40px;">Cirebon, ...................... ${tahun}</p>
                    
                    <table style="width: 100%; border: none; text-align: center; margin-bottom: 60px;">
                      <tr>
                        <td style="width: 50%; border: none;">
                          <p style="margin: 0;">Kepala Toko & Gudang IM Banat</p>
                          <br><br><br>
                          <p style="margin: 0; text-decoration: underline; font-weight: bold;">Reza Muhammad Al-fanny</p>
                        </td>
                        <td style="width: 50%; border: none;">
                          <p style="margin: 0;">Kepala Toko & Gudang IM Banin</p>
                          <br><br><br>
                          <p style="margin: 0; text-decoration: underline; font-weight: bold;">Hilman Nurul Alfin, S.E.</p>
                        </td>
                      </tr>
                    </table>

                    <table style="width: 100%; border: none; text-align: center; margin-bottom: 60px;">
                      <tr>
                        <td style="width: 50%; border: none;">
                          <p style="margin: 0;">Akunting & Keuangan IM Banat</p>
                          <br><br><br>
                          <p style="margin: 0; text-decoration: underline; font-weight: bold;">Naday Sharfina Izzati</p>
                        </td>
                        <td style="width: 50%; border: none;">
                          <p style="margin: 0;">Akunting & Keuangan IM Banin</p>
                          <br><br><br>
                          <p style="margin: 0; text-decoration: underline; font-weight: bold;">Muhammad Akira</p>
                        </td>
                      </tr>
                    </table>

                    <table style="width: 100%; border: none; text-align: center;">
                      <tr>
                        <td style="width: 50%; border: none;">
                          <p style="margin: 0;">Mudirul Ma’had</p>
                          <br><br><br>
                          <p style="margin: 0; text-decoration: underline; font-weight: bold;">Ust. Muhammad Ibrahiem, S.Pd.I., M.Pd.</p>
                        </td>
                        <td style="width: 50%; border: none;">
                          <p style="margin: 0;">Kepala Islam Mart</p>
                          <br><br><br>
                          <p style="margin: 0; text-decoration: underline; font-weight: bold;">Ust. Eja Suteja, S.E.</p>
                        </td>
                      </tr>
                    </table>
                  </div>

                  <!-- HALAMAN 3: KATA PENGANTAR -->
                  <div style="page-break-after: always;">
                    <h2 style="color: black;">KATA PENGANTAR</h2>
                    <p class="paragraf-indent">Segala puji bagi Allah SWT yang telah melimpahkan rahmat dan karunia-Nya, sehingga kami dapat menyelesaikan Laporan Kerja Bulanan ini dengan baik, insyaa Allah. Shalawat dan salam semoga senantiasa tercurahkan kepada Nabi Muhammad SAW, keluarga beliau, para sahabat, serta semua umat yang istiqamah mengikuti petunjuk yang benar. Amma ba’du.</p>
                    <p class="paragraf-indent">Allah SWT berfirman dalam surat Al-Muddassir ayat 38: "Tiap-tiap diri bertanggung jawab atas apa yang telah diperbuatnya." Rasulullah SAW juga bersabda: "Setiap kalian adalah pemimpin, dan setiap pemimpin akan dimintai pertanggungjawaban atas kepemimpinannya."</p>
                    <p class="paragraf-indent">Sejalan dengan pesan tersebut, laporan ini kami susun sebagai bentuk pertanggungjawaban kepada Pembina Yayasan Pondok Pesantren Modern Al-Islam atas pelaksanaan kegiatan operasional Islam Mart. Penyusunan laporan ini telah kami lakukan dengan sebaik-baiknya, penuh ketelitian, dan kehati-hatian.</p>
                    <p class="paragraf-indent">Kami menyadari bahwa laporan ini masih jauh dari sempurna, baik dari segi penulisan maupun penyajian. Oleh karena itu, kami sangat mengharapkan kritik, saran, serta masukan yang membangun sebagai bahan evaluasi demi perbaikan yang berkelanjutan.</p>
                    <p class="paragraf-indent">Ucapan terima kasih kami sampaikan kepada pimpinan yang telah memberikan kepercayaan, bimbingan, dan arahan, serta kepada semua pihak yang telah berkontribusi dalam mendukung kegiatan operasional Islam Mart.</p>
                    <p class="paragraf-indent">Semoga laporan ini bermanfaat bagi semua pihak yang berkepentingan dan dapat menjadi acuan dalam pengambilan keputusan serta kebijakan pengurus manajemen operasional Islam Mart.</p>
                  </div>

                  <!-- HALAMAN 4: DAFTAR ISI -->
                  <div style="page-break-after: always;">
                    <h2 style="color: black;">DAFTAR ISI</h2>
                    <table style="width: 100%; border: none;">
                      <tr><td style="border: none;">LEMBAR PENGESAHAN</td><td style="border: none; text-align: right;">i</td></tr>
                      <tr><td style="border: none;">KATA PENGANTAR</td><td style="border: none; text-align: right;">ii</td></tr>
                      <tr><td style="border: none;">DAFTAR ISI</td><td style="border: none; text-align: right;">iii</td></tr>
                      <tr><td style="border: none;">ORGANIGRAM ISLAM MART</td><td style="border: none; text-align: right;">4</td></tr>
                      <tr><td style="border: none;">PENDAHULUAN</td><td style="border: none; text-align: right;">5</td></tr>
                      <tr><td style="border: none;">I. Data Karyawan</td><td style="border: none; text-align: right;">6</td></tr>
                      <tr><td style="border: none;">II. Indeks Penyerahan Dokumen</td><td style="border: none; text-align: right;">7</td></tr>
                      <tr><td style="border: none;">III. Rincian Laporan Data Excel per Divisi</td><td style="border: none; text-align: right;">8</td></tr>
                      <tr><td style="border: none;">V. Penutup</td><td style="border: none; text-align: right;">-</td></tr>
                    </table>
                  </div>

                  <!-- HALAMAN 5: PENDAHULUAN -->
                  <div style="page-break-after: always;">
                    <h2 style="color: black;">PENDAHULUAN</h2>
                    <p class="paragraf-indent">Islam Mart merupakan unit usaha di bawah Yayasan Alam Islam Indonesia yang bergerak dalam bidang perdagangan ritel dan jasa. Islam Mart berlokasi di Kompleks Pondok Pesantren Modern Al Islam, Jalan Raya Cirebon – Kuningan, RT 12 RW 04, Desa Kondangsari, Kecamatan Beber, Kabupaten Cirebon, Jawa Barat. Awalnya, unit usaha ini dikenal dengan nama Koperasi Al Islam Mart. Namun, pada tanggal 1 November 2018, melalui peresmian oleh Ketua Yayasan Alam Islam Indonesia, Bapak H. Komarudin, nama tersebut diubah menjadi Islam Mart.</p>
                    <p class="paragraf-indent">Pada tahun 2014, Pondok Pesantren Modern Al Islam mulai beroperasi dengan jumlah santri sebanyak 201 orang. Karena lokasinya yang jauh dari pusat perdagangan dan adanya aturan pondok yang melarang santri untuk keluar tanpa wali atau alasan mendesak, banyak pengajar memulai usaha sambilan untuk memenuhi kebutuhan santri dan warga pondok. Namun, hal ini menyebabkan beberapa pengajar kurang fokus pada tugas utama mereka, dan menarik perhatian pihak luar untuk berjualan di area pondok.</p>
                    <p class="paragraf-indent">Melihat situasi tersebut, Yayasan Alam Islam Indonesia memutuskan untuk mendirikan satu unit usaha yang dapat memenuhi kebutuhan santri dan warga pondok. Pada Januari 2015, dibentuklah unit usaha bernama Al Islam Mart. Seiring waktu, Al Islam Mart berkembang dari sebuah kantin kecil menjadi toko ritel modern bernama Islam Mart, yang berlokasi di kompleks Banin (laki-laki) dan Banat (perempuan) Pondok Pesantren Modern Al Islam, masing-masing dengan luas sekitar 100 m².</p>
                    <p class="paragraf-indent">Islam Mart menyediakan berbagai barang, seperti makanan kering, minuman siap saji, minuman seduh, produk kebersihan, perlengkapan sekolah dan kantor, perlengkapan mandi, kebutuhan dapur, perlengkapan makan, obat-obatan, serta makanan basah yang dikirim setiap hari oleh supplier. Selain itu, Islam Mart juga menawarkan layanan jasa, seperti permak pakaian dan laundry.</p>
                  </div>

                  <!-- HALAMAN 6: DATA KARYAWAN & INDEKS -->
                  <div style="page-break-after: always;">
                    <h2 style="color: black; text-align: left;">I. Data Karyawan</h2>
                    <h3>A. Karyawan Aktif Sistem</h2>
                    ${tabelKaryawanHtml}

                    <br>
                    <h2 style="color: black; text-align: left;">II. Indeks Penyerahan Dokumen Laporan (Otomatis dari Sistem)</h2>
                    ${tabelIndeksLaporan}
                  </div>

                  <!-- HALAMAN 7: ISI SELURUH TABEL EXCEL -->
                  <div style="page-break-after: always;">
                    <h2 style="color: black; text-align: left;">III. Rincian Laporan Data per Divisi</h2>
                    <p class="paragraf-indent">Berikut adalah rekapitulasi data yang diekstrak secara otomatis dari dokumen lampiran format Excel yang telah diunggah oleh setiap penanggung jawab divisi di Islam Mart.</p>
                    ${isiLaporanDivisiHtml}
                  </div>

                  <!-- HALAMAN TERAKHIR: PENUTUP -->
                  <div style="page-break-before: always;">
                    <h2 style="color: black; text-align: left;">V. Penutup</h2>
                    <p class="paragraf-indent">Demikian laporan kerja bulanan ini kami susun dengan sebaik-baiknya sebagai bentuk tanggung jawab kepada Pembina Yayasan Pondok Pesantren Modern Al-Islam. Kami menyadari bahwa laporan ini masih memiliki kekurangan, baik dari segi penyajian data maupun kelengkapan informasi. Oleh karena itu, kami senantiasa terbuka menerima kritik dan saran yang membangun demi perbaikan di masa mendatang.</p>
                    <p class="paragraf-indent">Kami mengucapkan terima kasih yang sebesar-besarnya kepada semua pihak yang telah memberikan dukungan, baik secara langsung maupun tidak langsung, sehingga kegiatan operasional Islam Mart dapat berjalan dengan lancar. Semoga laporan ini dapat bermanfaat bagi semua pihak yang berkepentingan dan menjadi acuan dalam pengambilan keputusan strategis di masa depan.</p>
                    <p class="paragraf-indent">Akhir kata, kami berharap semoga Allah SWT senantiasa memberikan keberkahan dan kemudahan dalam setiap langkah yang kita tempuh. Aamiin.</p>
                  
                    <br><br><br>
                    <table style="width: 100%; border: none;">
                      <tr style="border: none;">
                        <td style="border: none; text-align: center; width: 50%;"></td>
                        <td style="border: none; text-align: center; width: 50%;">
                          <p style="margin-bottom: 0;">Kondangsari, .................................... ${tahun}</p>
                          <p style="margin-top: 0;">Mengetahui,</p>
                          <p style="margin-top: 0;">Kepala Administrasi Islam Mart</p>
                          <br><br><br>
                          <p style="font-weight: bold; text-decoration: underline; margin-bottom: 0;">${currentUser.nama}</p>
                        </td>
                      </tr>
                    </table>
                  </div>

                </div>
              </body>
              </html>
            `;

            // 6. Eksekusi Download otomatis menjadi ekstensi .doc
            var blob = new Blob(['\ufeff', wordHtmlContent], { type: 'application/msword' });
            var url = URL.createObjectURL(blob);
            var link = document.createElement("a");
            link.href = url;
            link.download = 'Laporan_Kerja_Bulanan_IslamMart_' + bulanVal + '.doc';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            hideLoading();
            showToast('Buku Laporan Word berhasil dirakit dan diunduh!', 'success');

          } catch (err) {
            hideLoading();
            showToast('Gagal merakit Word: ' + err.message, 'error');
          }
        }

        // ==========================================
        // KELOLA DATABASE MASTER SANTRI
        // ==========================================
        var cachedSantriList = [];

        async function loadSantriTable(forceRefresh) {
          if (forceRefresh === false && window.isSantriLoaded) { filterAndRenderSantri(); return; }
          var tb = document.getElementById('santriTableBody');
          if (tb) tb.innerHTML = '<tr><td colspan="8" class="py-10 text-center text-teal-600 font-bold"><i class="fa-solid fa-circle-notch fa-spin text-2xl mb-2 block"></i>Memuat database santri...</td></tr>';
          try {
            const { data, error } = await supaClient.from('master_santri').select('id, nis, nama_santri, kelas, asrama, im, no_wa_wali, password, status').order('nama_santri', { ascending: true });
            if (error) throw error;
            cachedSantriList = data || [];
            window.isSantriLoaded = true;
            filterAndRenderSantri();
          } catch (err) {
            if (tb) tb.innerHTML = '<tr><td colspan="8" class="py-6 text-center text-red-500 font-bold">Gagal memuat: ' + err.message + '</td></tr>';
          }
        }

        function filterAndRenderSantri() {
          var q = (document.getElementById('filterSantriSearch').value || '').trim().toLowerCase();
          var im = document.getElementById('filterSantriIM').value;
          var tb = document.getElementById('santriTableBody'); if (!tb) return;

          var filtered = cachedSantriList.filter(s => {
            var matchIM = (im === 'ALL') || (s.im === im);
            var matchQ = !q || (s.nama_santri || '').toLowerCase().includes(q) || (s.nis || '').toLowerCase().includes(q) || (s.kelas || '').toLowerCase().includes(q) || (s.asrama || '').toLowerCase().includes(q);
            return matchIM && matchQ;
          });

          if (filtered.length === 0) {
            tb.innerHTML = '<tr><td colspan="8" class="py-8 text-center text-slate-400">Tidak ada data santri.</td></tr>';
            return;
          }

          var html = '';
          filtered.forEach((s, i) => {
            var safeS = JSON.stringify(s).replace(/'/g, "&apos;");
            html += '<tr class="hover:bg-slate-50">' +
              '<td class="py-3 px-3 text-center font-bold text-slate-400">' + (i + 1) + '</td>' +
              '<td class="py-3 px-3 font-mono text-slate-600">' + (s.nis || '-') + '</td>' +
              '<td class="py-3 px-4 font-black text-slate-800">' + s.nama_santri + '</td>' +
              '<td class="py-3 px-3 font-semibold text-slate-600">' + (s.kelas || '-') + (s.asrama ? ' / ' + s.asrama : '') + '</td>' +
              '<td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-bold ' + (s.im === 'Banin' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800') + '">' + s.im + '</span></td>' +
              '<td class="py-3 px-3 font-mono text-emerald-700">' + (s.no_wa_wali || '-') + '</td>' +
              '<td class="py-3 px-3 font-mono font-bold text-slate-500">' + (s.password || '123456') + '</td>' +
              '<td class="py-3 px-4 text-center"><button onclick=\'openEditSantriModal(' + safeS + ')\' class="p-1.5 text-blue-600 hover:text-blue-800"><i class="fa-solid fa-pen-to-square"></i></button><button onclick="deleteSantri(\'' + s.id + '\', \'' + s.nama_santri.replace(/'/g, "\\'") + '\')" class="p-1.5 text-rose-600 hover:text-rose-800"><i class="fa-solid fa-trash"></i></button></td>' +
              '</tr>';
          });
          tb.innerHTML = html;
        }

        function openSantriFormModal() {
          document.getElementById('santriForm').reset();
          document.getElementById('santriFormId').value = '';
          document.getElementById('santriFormPassword').value = '123456';
          document.getElementById('santriFormModalTitle').innerText = 'Tambah Data Santri';
          openModal('santriFormModal');
        }

        function openEditSantriModal(s) {
          document.getElementById('santriFormId').value = s.id;
          document.getElementById('santriFormNis').value = s.nis || '';
          document.getElementById('santriFormNama').value = s.nama_santri || '';
          document.getElementById('santriFormKelas').value = s.kelas || '';
          document.getElementById('santriFormAsrama').value = s.asrama || '';
          document.getElementById('santriFormIM').value = s.im || 'Banin';
          document.getElementById('santriFormWa').value = s.no_wa_wali || '';
          document.getElementById('santriFormPassword').value = s.password || '123456';
          document.getElementById('santriFormModalTitle').innerText = 'Edit Data Santri';
          openModal('santriFormModal');
        }

        async function submitSantriForm(e) {
          e.preventDefault();
          var id = document.getElementById('santriFormId').value.trim() || null;
          var payload = {
            nis: document.getElementById('santriFormNis').value.trim(),
            nama_santri: document.getElementById('santriFormNama').value.trim(),
            kelas: document.getElementById('santriFormKelas').value.trim(),
            asrama: document.getElementById('santriFormAsrama').value.trim(),
            im: document.getElementById('santriFormIM').value,
            no_wa_wali: document.getElementById('santriFormWa').value.trim(),
            password: document.getElementById('santriFormPassword').value.trim() || '123456',
            status: 'Aktif'
          };
          showLoading('Menyimpan data santri...');
          try {
            let err;
            if (id) { const res = await supaClient.from('master_santri').update(payload).eq('id', id); err = res.error; }
            else { const res = await supaClient.from('master_santri').insert([payload]); err = res.error; }
            hideLoading();
            if (err) throw err;
            showToast('Data santri berhasil disimpan!', 'success');
            closeModal('santriFormModal');
            loadSantriTable(true);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        async function deleteSantri(id, nama) {
          if (!confirm('Hapus data santri "' + nama + '"?')) return;
          showLoading('Menghapus...');
          try {
            const { error } = await supaClient.from('master_santri').delete().eq('id', id);
            hideLoading();
            if (error) throw error;
            showToast('Santri dihapus!', 'success');
            loadSantriTable(true);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        function openImportSantriModal() {
          document.getElementById('importSantriRawJson').value = '';
          document.getElementById('importSantriFileName').innerText = 'Klik untuk Pilih File Excel';
          openModal('importSantriModal');
        }

        function parseImportSantriExcel(e) {
          var file = e.target.files[0]; if (!file) return;
          document.getElementById('importSantriFileName').innerText = file.name;
          var r = new FileReader();
          r.onload = function (evt) {
            try {
              var wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
              var json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
              if (!json.length) throw new Error('File Excel kosong');
              document.getElementById('importSantriRawJson').value = JSON.stringify(json);
              showToast(json.length + ' baris data santri siap diimport!', 'success');
            } catch (err) { showToast('Gagal baca Excel: ' + err.message, 'error'); }
          };
          r.readAsArrayBuffer(file);
        }

        async function submitImportSantri(e) {
          e.preventDefault();
          var j = document.getElementById('importSantriRawJson').value;
          if (!j) return showToast('Pilih file Excel terlebih dahulu!', 'error');
          var unitIM = document.getElementById('importSantriIM').value;
          var raw = JSON.parse(j);

          showLoading('Mengimpor data santri...');
          try {
            var batchInsert = [];
            raw.forEach(row => {
              var nama = String(row['Nama Santri'] || row['Nama'] || row['nama_santri'] || '').trim();
              if (nama) {
                batchInsert.push({
                  nis: String(row['NIS'] || row['nis'] || '').trim(),
                  nama_santri: nama,
                  kelas: String(row['Kelas'] || row['kelas'] || '').trim(),
                  asrama: String(row['Asrama'] || row['asrama'] || '').trim(),
                  no_wa_wali: String(row['No WA'] || row['WA'] || row['no_wa_wali'] || '').trim(),
                  password: String(row['Password'] || row['password'] || '123456').trim(),
                  im: unitIM,
                  status: 'Aktif'
                });
              }
            });
            if (batchInsert.length > 0) {
              const { error } = await supaClient.from('master_santri').insert(batchInsert);
              if (error) throw error;
            }
            hideLoading();
            showToast('Berhasil mengimpor ' + batchInsert.length + ' data santri!', 'success');
            closeModal('importSantriModal');
            loadSantriTable(true);
          } catch (err) { hideLoading(); showToast('Gagal import: ' + err.message, 'error'); }
        }

        // =========================================================================
        // MODUL MANAJEMEN BAZAR BANIN & BANAT (STOK, NOTA BELI, KASIR, LABA/RUGI)
        // =========================================================================
        var cachedBazarBarang = [];
        var cachedBazarTrans = [];

        window.activeBazarSubMenu = 'DASHBOARD';

        function switchBazarSubMenu(subMenu) {
          window.activeBazarSubMenu = subMenu || 'DASHBOARD';
          var topDash = document.getElementById('bazarTopDashboardPanel');
          var dashGrid = document.getElementById('bazarDashboardMenuGrid');
          var secStok = document.getElementById('bazarSectionStok');
          var secRiw = document.getElementById('bazarSectionRiwayat');
          var btnBack = document.getElementById('btnBackToBazarDash');
          var selJenis = document.getElementById('filterBazarJenisTrans');
          var titleHeader = document.getElementById('bazarTitleHeader');
          var riwTitle = document.getElementById('bazarRiwayatSectionTitle');
          var riwDesc = document.getElementById('bazarRiwayatSectionDesc');
          var btnQuick = document.getElementById('btnBazarRiwayatQuickAdd');
          
          var dashCards = document.getElementById('bazarDashCards');
          var riwCards = document.getElementById('bazarRiwCards');

          if (topDash) topDash.style.display = (subMenu === 'STOK') ? 'none' : 'block';

          if (dashGrid) dashGrid.style.display = 'none';
          if (secStok) secStok.style.display = 'none';
          if (secRiw) secRiw.style.display = 'none';
          if (btnBack) btnBack.style.display = (subMenu === 'DASHBOARD') ? 'none' : 'flex';

          if (subMenu === 'DASHBOARD') {
            if (dashGrid) dashGrid.style.display = 'block';
            if (dashCards) dashCards.style.display = 'grid';
            if (riwCards) riwCards.style.display = 'none';
            if (titleHeader) titleHeader.innerText = 'Dashboard Operasional Bazar';
            if (selJenis) selJenis.value = 'ALL';
          } else if (subMenu === 'STOK') {
            if (secStok) secStok.style.display = 'block';
          } else if (subMenu === 'RIWAYAT_PENJUALAN') {
            if (secRiw) secRiw.style.display = 'block';
            if (dashCards) dashCards.style.display = 'none';
            if (riwCards) riwCards.style.display = 'grid';
            if (selJenis) { selJenis.style.display = 'block'; selJenis.value = 'ALL'; }
            if (titleHeader) titleHeader.innerText = 'Buku Riwayat Transaksi';
            if (riwTitle) riwTitle.innerHTML = '<i class="fa-solid fa-clock-rotate-left text-teal-600"></i><span>Seluruh Catatan Riwayat</span>';
            if (riwDesc) riwDesc.innerText = 'Pilih filter jenis catatan di ujung kanan atas untuk memisahkan data.';
            if (btnQuick) {
              btnQuick.className = 'px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow active:scale-95 transition';
              btnQuick.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i><span>+ Catat Kerugian</span>';
              btnQuick.onclick = function() { openBazarTransModal('KERUGIAN'); };
            }
          }
          
          renderAllBazarData();
          window.scrollTo(0, 0);
        }

        function changeBazarFilterType() {
          var tipe = document.getElementById('filterBazarTipeWaktu').value;
          var inputWaktu = document.getElementById('filterBazarWaktu');
          var today = new Date();
          var yyyy = today.getFullYear();
          var mm = String(today.getMonth() + 1).padStart(2, '0');
          var dd = String(today.getDate()).padStart(2, '0');

          if (tipe === 'hari') {
            inputWaktu.type = 'date';
            inputWaktu.value = yyyy + '-' + mm + '-' + dd;
          } else if (tipe === 'bulan') {
            inputWaktu.type = 'month';
            inputWaktu.value = yyyy + '-' + mm;
          } else if (tipe === 'tahun') {
            inputWaktu.type = 'number';
            inputWaktu.min = "2020";
            inputWaktu.max = "2099";
            inputWaktu.placeholder = 'Contoh: 2026';
            inputWaktu.value = yyyy;
          }
          renderAllBazarData();
        }

        function initBazarView(forceRefresh) {
          var mInput = document.getElementById('filterBazarWaktu');
          if (mInput && !mInput.value) {
            changeBazarFilterType(); // Otomatis atur form default saat dibuka
          }

          var roleStr = String(currentUser ? currentUser.role : '').toLowerCase();
          var unameStr = String(currentUser ? currentUser.username : '').toLowerCase();
          var isAdmin = isUserAdmin(currentUser) || roleStr.includes('kepala administrasi');
          var selIM = document.getElementById('filterBazarIM');
          var badge = document.getElementById('bazarUnitBadge');
          var titleHeader = document.getElementById('bazarTitleHeader');

          var isBazar = roleStr.includes('bazar') || unameStr.includes('bzr');
          var isKantin = roleStr.includes('kantin') || unameStr.includes('daycare');

          if (!isAdmin && (isBazar || isKantin)) {
            var myUnit = isKantin ? 'Kantin Daycare' : ((roleStr.includes('banat') || unameStr.includes('banat')) ? 'Banat' : 'Banin');
            if (selIM) { selIM.value = myUnit; selIM.disabled = true; }
            if (badge) badge.innerText = isKantin ? 'Unit Kantin' : ('Khusus Bazar ' + myUnit);
            if (titleHeader) titleHeader.innerText = isKantin ? 'Dashboard Kantin Daycare' : 'Dashboard Operasional Bazar';
          } else {
            if (selIM) selIM.disabled = false;
            if (badge) badge.innerText = 'Banin, Banat & Kantin';
            if (titleHeader) titleHeader.innerText = 'Dashboard Pusat Terpadu';
          }
          
          switchBazarSubMenu('DASHBOARD');
          loadBazarData(forceRefresh);
        }

        async function loadBazarData(forceRefresh) {
          if (forceRefresh === false && window.isBazarLoaded) { renderAllBazarData(); return; }
          var tbStok = document.getElementById('bazarStokTableBody');
          if (tbStok) tbStok.innerHTML = '<tr><td colspan="8" class="py-8 text-center text-amber-600 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-2"></i>Memuat data bazar...</td></tr>';

          try {
            const [resBarang, resTrans] = await Promise.all([
              supaClient.from('bazar_barang').select('*').order('nama_barang', { ascending: true }),
              supaClient.from('bazar_transaksi').select('*').order('created_at', { ascending: false }).limit(500)
            ]);
            if (resBarang.error) throw resBarang.error;
            if (resTrans.error) throw resTrans.error;

            cachedBazarBarang = resBarang.data || [];
            cachedBazarTrans = resTrans.data || [];
            window.isBazarLoaded = true;
            renderAllBazarData();
          } catch (err) {
            if (tbStok) tbStok.innerHTML = '<tr><td colspan="8" class="py-6 text-center text-rose-600 font-bold">Gagal memuat: ' + err.message + '</td></tr>';
          }
        }

        function renderAllBazarData() {
          var unit = document.getElementById('filterBazarIM') ? document.getElementById('filterBazarIM').value : 'ALL';
          var waktuFilter = document.getElementById('filterBazarWaktu') ? document.getElementById('filterBazarWaktu').value : '';
          var jenisFilter = document.getElementById('filterBazarJenisTrans') ? document.getElementById('filterBazarJenisTrans').value : 'ALL';

          // Filter Khusus untuk Master Barang Bazar (Berbeda dari Dashboard)
          var unitStok = document.getElementById('filterBazarStokIM') ? document.getElementById('filterBazarStokIM').value : 'ALL';
          var qStok = (document.getElementById('filterBazarStokSearch') ? document.getElementById('filterBazarStokSearch').value : '').trim().toLowerCase();

          // 1. Render Tabel Stok Barang Bazar
          var tbStok = document.getElementById('bazarStokTableBody');
          var filteredStok = cachedBazarBarang.filter(b => {
            var matchIM = (unitStok === 'ALL') || (b.im === unitStok);
            var matchQ = !qStok || (b.nama_barang || '').toLowerCase().includes(qStok) || (b.barcode || '').toLowerCase().includes(qStok);
            return matchIM && matchQ;
          });

          if (tbStok) {
            if (filteredStok.length === 0) {
              tbStok.innerHTML = '<tr><td colspan="10" class="py-8 text-center text-slate-400">Belum ada stok barang bazar. Klik "Tambah Barang Baru".</td></tr>';
            } else {
              var htmlStok = '';
              filteredStok.forEach((b, idx) => {
                var hBeli = Number(b.harga_beli || 0);
                var hJual = Number(b.harga_jual || 0);
                var margin = hJual - hBeli;
                var safeB = JSON.stringify(b).replace(/'/g, "&apos;");
                htmlStok += '<tr class="hover:bg-slate-50">' +
                  '<td class="py-3 px-3 text-center"><input type="checkbox" value="' + b.id + '" class="bazar-select-cb w-4 h-4 rounded text-amber-600 cursor-pointer"></td>' +
                  '<td class="py-3 px-3 text-center font-bold text-slate-400">' + (idx + 1) + '</td>' +
                  '<td class="py-3 px-3 font-mono font-bold text-slate-500">' + (b.barcode || '-') + '</td>' +
                  '<td class="py-3 px-4 font-black text-slate-800">' + b.nama_barang + '</td>' +
                  '<td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-bold ' + (b.im === 'Banin' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800') + '">Bazar ' + b.im + '</span></td>' +
                  '<td class="py-3 px-3 text-right font-mono text-slate-600">Rp ' + hBeli.toLocaleString('id-ID') + '</td>' +
                  '<td class="py-3 px-3 text-right font-mono font-black text-emerald-700">Rp ' + hJual.toLocaleString('id-ID') + '</td>' +
                  '<td class="py-3 px-3 text-right font-mono font-bold ' + (margin >= 0 ? 'text-teal-600' : 'text-rose-600') + '">+Rp ' + margin.toLocaleString('id-ID') + '</td>' +
                  '<td class="py-3 px-3 text-center font-black text-sm ' + (Number(b.stok) <= 5 ? 'text-rose-600' : 'text-slate-800') + '">' + Number(b.stok || 0) + '</td>' +
                  '<td class="py-3 px-4 text-center"><div class="flex items-center justify-center gap-1.5">' +
                  '<button onclick="quickSellBazarItem(\'' + b.id + '\')" title="Catat Ada yang Beli" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1"><i class="fa-solid fa-cart-check"></i> Beli</button>' +
                  '<button onclick=\'openEditBazarItemModal(' + safeB + ')\' title="Edit Harga & Stok" class="p-1.5 text-blue-600 hover:text-blue-800"><i class="fa-solid fa-pen-to-square"></i></button>' +
                  '<button onclick="deleteBazarItem(\'' + b.id + '\', \'' + b.nama_barang.replace(/'/g, "\\'") + '\')" title="Hapus Barang" class="p-1.5 text-rose-600 hover:text-rose-800"><i class="fa-solid fa-trash"></i></button>' +
                  '</div></td></tr>';
              });
              tbStok.innerHTML = htmlStok;
            }
          }

          // 2. Hitung Laporan Keuntungan & Kerugian (Beranda) SERTA Pembayaran (Riwayat)
          var totalOmzet = 0, totalQtyTerjual = 0, totalBelanjaNota = 0, totalUntungPenjualan = 0, totalKerugian = 0;
          var totalTunaiSantri = 0, totalTunaiUmum = 0, totalBRI = 0, totalSantri = 0;

          var transBulanIni = cachedBazarTrans.filter(t => {
            var matchIM = (unit === 'ALL') || (t.im === unit);
            var matchWaktu = !waktuFilter || String(t.tanggal || '').startsWith(waktuFilter);
            return matchIM && matchWaktu; 
          });

          transBulanIni.forEach(t => {
            var nom = Number(t.total_nominal || 0);
            var lr = Number(t.laba_rugi || 0);

            if (t.jenis === 'PENJUALAN') {
              totalOmzet += nom;
              totalQtyTerjual += Number(t.qty || 0);
              totalUntungPenjualan += lr;

              var ket = String(t.keterangan || '').toUpperCase();
              
              // Logika Pemisahan Tunai Santri dan Tunai Umum
              if (ket.includes('CASH') || ket.includes('TUNAI')) {
                if (ket.includes('UMUM')) {
                  totalTunaiUmum += nom;
                } else {
                  // Jika Cash tapi bukan Umum, masukkan ke Santri
                  totalTunaiSantri += nom;
                }
              }
              
              if (ket.includes('BRI') || ket.includes('EDC')) totalBRI += nom;
              if (ket.includes('SANTRI')) totalSantri += nom;

            } else if (t.jenis === 'NOTA_PEMBELIAN') {
              totalBelanjaNota += nom;
            } else if (t.jenis === 'KERUGIAN') {
              totalKerugian += Math.abs(lr || nom);
            }
          });

          var labaBersih = totalUntungPenjualan - totalKerugian;

          // Update Kartu Beranda (Laba / Rugi)
          if (document.getElementById('bazarStatOmzet')) document.getElementById('bazarStatOmzet').innerText = 'Rp ' + totalOmzet.toLocaleString('id-ID');
          if (document.getElementById('bazarStatQtyTerjual')) document.getElementById('bazarStatQtyTerjual').innerText = totalQtyTerjual + ' item terjual';
          if (document.getElementById('bazarStatBelanja')) document.getElementById('bazarStatBelanja').innerText = 'Rp ' + totalBelanjaNota.toLocaleString('id-ID');
          if (document.getElementById('bazarStatUntungKotor')) document.getElementById('bazarStatUntungKotor').innerText = 'Rp ' + totalUntungPenjualan.toLocaleString('id-ID');
          if (document.getElementById('bazarStatRugi')) document.getElementById('bazarStatRugi').innerText = 'Rp ' + totalKerugian.toLocaleString('id-ID');
          if (document.getElementById('bazarStatLabaBersih')) document.getElementById('bazarStatLabaBersih').innerText = (labaBersih < 0 ? '-Rp ' : 'Rp ') + Math.abs(labaBersih).toLocaleString('id-ID');
          
          var elSt = document.getElementById('bazarStatStatusLaba');
          if (elSt) {
            elSt.innerText = labaBersih >= 0 ? '✔ Status: Untung Bersih' : '⚠ Status: Mengalami Kerugian';
            elSt.className = 'text-[10px] font-bold mt-0.5 ' + (labaBersih >= 0 ? 'text-emerald-400' : 'text-rose-400');
          }

          // Update Kartu Riwayat (Pembayaran Kasir)
          if (document.getElementById('bazarStatTunaiSantri')) document.getElementById('bazarStatTunaiSantri').innerText = 'Rp ' + totalTunaiSantri.toLocaleString('id-ID');
          if (document.getElementById('bazarStatTunaiUmum')) document.getElementById('bazarStatTunaiUmum').innerText = 'Rp ' + totalTunaiUmum.toLocaleString('id-ID');
          if (document.getElementById('bazarStatBri')) document.getElementById('bazarStatBri').innerText = 'Rp ' + totalBRI.toLocaleString('id-ID');
          if (document.getElementById('bazarStatSantri')) document.getElementById('bazarStatSantri').innerText = 'Rp ' + totalSantri.toLocaleString('id-ID');

          var tbTrans = document.getElementById('bazarTransTableBody');
          var displayTrans = transBulanIni.filter(t => jenisFilter === 'ALL' || t.jenis === jenisFilter);

          if (tbTrans) {
            if (displayTrans.length === 0) {
              tbTrans.innerHTML = '<tr><td colspan="9" class="py-8 text-center text-slate-400">Belum ada catatan transaksi pada filter ini.</td></tr>';
            } else {
              var theadRiw = tbTrans.parentElement.querySelector('thead');
              
              // JIKA FILTER ADALAH NOTA PEMBELIAN -> TAMPILAN GRUP ERP
              if (jenisFilter === 'NOTA_PEMBELIAN') {
                theadRiw.innerHTML = '<tr class="bg-[#0a729d] text-white"><th class="py-2.5 px-3 border-r border-slate-400 text-left w-32">Referensi</th><th class="py-2.5 px-3 border-r border-slate-400 text-left w-28">Tanggal</th><th class="py-2.5 px-3 border-r border-slate-400 text-left">Suplier</th><th class="py-2.5 px-3 border-r border-slate-400 text-center w-20">Kurs</th><th class="py-2.5 px-3 border-r border-slate-400 text-right w-40">Nilai</th><th class="py-2.5 px-2 text-center w-24">Aksi</th></tr>';
                
                var grouped = {};
                displayTrans.forEach(t => {
                  var key = t.tanggal + '|' + t.keterangan;
                  if (!grouped[key]) grouped[key] = { tgl: t.tanggal, nota: t.keterangan, im: t.im, total: 0, items: [] };
                  grouped[key].total += Number(t.total_nominal);
                  grouped[key].items.push(t);
                });

                var htmlTr = '';
                // Urutkan dari yang terbaru
                Object.values(grouped).sort((a,b) => new Date(b.tgl) - new Date(a.tgl)).forEach((g, idx) => {
                  var bgZebra = (idx % 2 === 0) ? 'bg-[#e2e8f0]/40' : 'bg-[#f1f5f9]/70';
                  var encData = encodeURIComponent(JSON.stringify(g));
                  
                  htmlTr += '<tr class="' + bgZebra + ' hover:bg-blue-50 transition border-b border-white">' +
                    '<td class="py-2 px-3 text-slate-600">' + (g.nota.length > 12 ? g.nota.substring(0,12)+'...' : g.nota) + '</td>' +
                    '<td class="py-2 px-3 text-slate-600">' + g.tgl.split('-').reverse().join('/') + '</td>' +
                    '<td class="py-2 px-3 font-semibold text-slate-700">' + g.nota + ' <span class="text-[9px] bg-slate-200 px-1 ml-1 rounded">' + g.im + '</span></td>' +
                    '<td class="py-2 px-3 text-center text-slate-500 text-xs">IDR</td>' +
                    '<td class="py-2 px-3 text-right text-slate-700">Rp ' + g.total.toLocaleString('id-ID') + ',00 <i class="fa-solid fa-check text-slate-800 ml-1"></i></td>' +
                    '<td class="py-2 px-2 text-center"><button onclick="viewBazarNotaDetail(\'' + encData + '\')" class="px-3 py-1 bg-[#0a729d] hover:bg-[#085a7d] text-white text-[10px] rounded transition shadow-sm">Perincian</button></td>' +
                    '</tr>';
                });
                tbTrans.innerHTML = htmlTr;
              } 
              // TAMPILAN NORMAL JIKA SELAIN NOTA PEMBELIAN (PENJUALAN DLL)
              else {
                theadRiw.innerHTML = '<tr class="bg-slate-50 text-slate-600 font-bold uppercase border-b"><th class="py-3 px-3">Tanggal</th><th class="py-3 px-3">Jenis</th><th class="py-3 px-3 text-center">Unit</th><th class="py-3 px-4">Nama Barang</th><th class="py-3 px-2 text-center">Qty</th><th class="py-3 px-3 text-right">Total Nominal</th><th class="py-3 px-3 text-right">Untung / Rugi</th><th class="py-3 px-4">Keterangan / No. Nota / Pembeli</th><th class="py-3 px-3 text-center">Hapus</th></tr>';
                
                var htmlTr = '';
                displayTrans.forEach(t => {
                  // Default ke Penjualan
                  var badgeJenis = '<span class="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800">PENJUALAN</span>';
                  var lrText = '<span class="font-bold text-emerald-600">+Rp ' + Number(t.laba_rugi || 0).toLocaleString('id-ID') + '</span>';
                  
                  // Jika jenisnya adalah Pembelian / Nota Beli
                  if (t.jenis === 'NOTA_PEMBELIAN') {
                    badgeJenis = '<span class="px-2 py-0.5 rounded text-[10px] font-black bg-blue-100 text-blue-800">PEMBELIAN</span>';
                    lrText = '<span class="font-bold text-blue-600">Stok +' + t.qty + '</span>';
                  } 
                  // Jika jenisnya adalah Kerugian / Rusak
                  else if (t.jenis === 'KERUGIAN') {
                    badgeJenis = '<span class="px-2 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-800">KERUGIAN</span>';
                    lrText = '<span class="font-bold text-rose-600">-Rp ' + Math.abs(Number(t.laba_rugi || t.total_nominal || 0)).toLocaleString('id-ID') + '</span>';
                  }

                  htmlTr += '<tr class="hover:bg-slate-50">' +
                    '<td class="py-3 px-3 font-mono">' + t.tanggal + '</td>' +
                    '<td class="py-3 px-3">' + badgeJenis + '</td>' +
                    '<td class="py-3 px-3 text-center font-bold">' + t.im + '</td>' +
                    '<td class="py-3 px-4 font-bold text-slate-800">' + t.nama_barang + '</td>' +
                    '<td class="py-3 px-2 text-center font-black">' + t.qty + '</td>' +
                    '<td class="py-3 px-3 text-right font-mono font-bold">Rp ' + Number(t.total_nominal || 0).toLocaleString('id-ID') + '</td>' +
                    '<td class="py-3 px-3 text-right font-mono">' + lrText + '</td>' +
                    '<td class="py-3 px-4 text-slate-600">' + (t.keterangan || '-') + ' <span class="text-[10px] text-slate-400">(' + (t.petugas || '') + ')</span></td>' +
                    '<td class="py-3 px-3 text-center"><button onclick="deleteBazarTrans(\'' + t.id + '\')" class="p-1.5 text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash"></i></button></td>' +
                    '</tr>';
                });
                tbTrans.innerHTML = htmlTr;
              }
            }
          }
        }

        // Variabel global penyimpan data jajan santri agar mudah diekspor
        window.bazarSantriReportData = [];

        function openBazarSantriReport() {
          var unit = document.getElementById('filterBazarIM') ? document.getElementById('filterBazarIM').value : 'ALL';
          var waktuFilter = document.getElementById('filterBazarWaktu') ? document.getElementById('filterBazarWaktu').value : '';
          var tipeWaktu = document.getElementById('filterBazarTipeWaktu') ? document.getElementById('filterBazarTipeWaktu').options[document.getElementById('filterBazarTipeWaktu').selectedIndex].text : '';

          // Saring transaksi berdasarkan Unit dan Waktu
          var transBulanIni = cachedBazarTrans.filter(t => {
            var matchIM = (unit === 'ALL') || (t.im === unit);
            var matchWaktu = !waktuFilter || String(t.tanggal || '').startsWith(waktuFilter);
            return matchIM && matchWaktu; 
          });

          // Kelompokkan khusus yang mengandung tulisan SANTRI
          var grouped = {};
          transBulanIni.forEach(t => {
            if (t.jenis === 'PENJUALAN' && String(t.keterangan || '').toUpperCase().includes('SANTRI')) {
              // Ekstrak nama dengan membuang kurung siku [SANTRI - CASH]
              var namaSantri = String(t.keterangan || '').replace(/^\[.*?\]\s*/, '').trim();
              if(!namaSantri) namaSantri = "Tanpa Nama / Anonim";

              if(!grouped[namaSantri]) {
                grouped[namaSantri] = { total: 0, items: {} };
              }
              
              // Tambah total Rp
              grouped[namaSantri].total += Number(t.total_nominal || 0);
              
              // Rekap rincian kuantitas per barang (agar yang beli mie 2x digabung jadi 2x Mie)
              var namaBrg = t.nama_barang || 'Barang Lainnya';
              var qtyBrg = Number(t.qty || 1);
              if(!grouped[namaSantri].items[namaBrg]) {
                grouped[namaSantri].items[namaBrg] = 0;
              }
              grouped[namaSantri].items[namaBrg] += qtyBrg;
            }
          });

          // Ubah jadi Array agar bisa diurutkan & buat Teks Rincian
          window.bazarSantriReportData = Object.keys(grouped).map(name => {
            var rincianArr = [];
            for(var brg in grouped[name].items) {
              rincianArr.push(grouped[name].items[brg] + "x " + brg);
            }
            return {
              nama: name,
              total: grouped[name].total,
              rincianText: rincianArr.join(', ') // Contoh: "2x MIE SEDAAP, 1x DIMSUM"
            };
          });

          // Urutkan dari jajan terbanyak ke terdikit
          window.bazarSantriReportData.sort((a,b) => b.total - a.total);

          // Atur label periode
          var lblPeriode = "Semua Waktu";
          if (waktuFilter) lblPeriode = tipeWaktu + " (" + waktuFilter + ")";
          if (unit !== 'ALL') lblPeriode += " • IM " + unit;
          document.getElementById('lblBazarSantriReportPeriode').innerText = 'Periode: ' + lblPeriode;

          document.getElementById('searchBazarSantriReport').value = '';
          renderBazarSantriReportTable();
          
          openModal('bazarSantriReportModal');
        }

        function renderBazarSantriReportTable() {
          var tbody = document.getElementById('bazarSantriReportBody');
          var lblTotal = document.getElementById('valBazarSantriReportTotal');
          var q = document.getElementById('searchBazarSantriReport').value.toLowerCase().trim();

          var filteredData = window.bazarSantriReportData.filter(d => d.nama.toLowerCase().includes(q) || d.rincianText.toLowerCase().includes(q));
          
          var html = '';
          var grandTotal = 0;

          if (filteredData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3" class="py-8 text-center text-slate-400 font-bold">Tidak ada data santri ditemukan.</td></tr>';
            lblTotal.innerText = 'Rp 0';
            return;
          }

          filteredData.forEach((d, idx) => {
            grandTotal += d.total;
            html += '<tr class="hover:bg-purple-50 transition">' +
              '<td class="py-2.5 px-3 text-center text-slate-500 font-bold align-top">' + (idx + 1) + '</td>' +
              '<td class="py-2.5 px-3 align-top">' +
                '<div class="font-bold text-slate-800">' + d.nama + '</div>' +
                '<div class="text-[10px] text-slate-500 mt-0.5 leading-snug">' + d.rincianText + '</div>' +
              '</td>' +
              '<td class="py-2.5 px-3 text-right font-mono font-black text-purple-700 align-top whitespace-nowrap">Rp ' + d.total.toLocaleString('id-ID') + '</td>' +
            '</tr>';
          });

          tbody.innerHTML = html;
          lblTotal.innerText = 'Rp ' + grandTotal.toLocaleString('id-ID');
        }

        function exportBazarSantriReportToExcel() {
          if (!window.bazarSantriReportData || window.bazarSantriReportData.length === 0) {
            return showToast('Tidak ada data jajan santri untuk diekspor!', 'error');
          }
          
          var rows = window.bazarSantriReportData.map((d, i) => ({
            "No": i + 1,
            "Nama Santri": d.nama,
            "Rincian Barang": d.rincianText,
            "Total Jajan (Rp)": d.total
          }));

          var wb = XLSX.utils.book_new();
          var ws = XLSX.utils.json_to_sheet(rows);
          ws['!cols'] = [{wch: 5}, {wch: 35}, {wch: 55}, {wch: 20}]; // Kolom rincian dibuat lebih lebar
          
          XLSX.utils.book_append_sheet(wb, ws, "Rekap Santri");
          var tgl = new Date().toISOString().split('T')[0];
          XLSX.writeFile(wb, "Rekap_Jajan_Santri_" + tgl + ".xlsx");
        }

        function openBazarItemModal() {
          document.getElementById('bazarItemForm').reset();
          document.getElementById('bazarItemId').value = '';
          if(document.getElementById('bazarItemBarcode')) document.getElementById('bazarItemBarcode').value = '';
          var activeUnit = document.getElementById('filterBazarIM').value;
          document.getElementById('bazarItemIM').value = (activeUnit === 'Banat') ? 'Banat' : 'Banin';
          document.getElementById('bazarItemModalTitle').innerText = 'Tambah Barang & Harga Bazar';
          openModal('bazarItemModal');
        }

        function openEditBazarItemModal(b) {
          document.getElementById('bazarItemId').value = b.id;
          if(document.getElementById('bazarItemBarcode')) document.getElementById('bazarItemBarcode').value = b.barcode || '';
          document.getElementById('bazarItemIM').value = b.im || 'Banin';
          document.getElementById('bazarItemStok').value = b.stok || 0;
          document.getElementById('bazarItemNama').value = b.nama_barang || '';
          document.getElementById('bazarItemHargaBeli').value = b.harga_beli || 0;
          document.getElementById('bazarItemHargaJual').value = b.harga_jual || 0;
          document.getElementById('bazarItemModalTitle').innerText = 'Edit Barang & Harga Bazar';
          openModal('bazarItemModal');
        }

        async function submitBazarItemForm(e) {
          e.preventDefault();
          var id = document.getElementById('bazarItemId').value.trim() || null;
          var payload = {
            barcode: document.getElementById('bazarItemBarcode') ? document.getElementById('bazarItemBarcode').value.trim() : '',
            im: document.getElementById('bazarItemIM').value,
            stok: Number(document.getElementById('bazarItemStok').value) || 0,
            nama_barang: document.getElementById('bazarItemNama').value.trim(),
            harga_beli: Number(document.getElementById('bazarItemHargaBeli').value) || 0,
            harga_jual: Number(document.getElementById('bazarItemHargaJual').value) || 0
          };
          showLoading('Menyimpan barang bazar...');
          try {
            let err;
            if (id) { const res = await supaClient.from('bazar_barang').update(payload).eq('id', id); err = res.error; }
            else { const res = await supaClient.from('bazar_barang').insert([payload]); err = res.error; }
            hideLoading();
            if (err) throw err;
            showToast('Data barang bazar disimpan!', 'success');
            closeModal('bazarItemModal');
            loadBazarData(true);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        async function deleteBazarItem(id, nama) {
          if (!confirm('Hapus barang bazar "' + nama + '"?')) return;
          showLoading('Menghapus...');
          try {
            const { error } = await supaClient.from('bazar_barang').delete().eq('id', id);
            hideLoading();
            if (error) throw error;
            showToast('Barang dihapus!', 'success');
            loadBazarData(true);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        window.bazarCart = []; // Variabel global untuk menyimpan daftar barang di nota

        function renderBazarCart() {
          var tbody = document.getElementById('bazarTransCartBody');
          var lblTotal = document.getElementById('valBazarPreviewTotal');
          var jenis = document.getElementById('bazarTransJenis').value;
          var html = '';
          var grandTotal = 0;

          if (window.bazarCart.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="p-4 text-center text-slate-400 italic">Belum ada barang ditambahkan.</td></tr>';
            lblTotal.innerText = 'Rp 0';
            return;
          }

          window.bazarCart.forEach((item, idx) => {
            var sub = (jenis === 'PENJUALAN') ? (item.qty * item.hJual) : (item.qty * item.hBeli);
            grandTotal += sub;
            html += '<tr class="border-b hover:bg-slate-50">' +
              '<td class="p-2 font-bold text-slate-800">' + item.nama + '</td>' +
              '<td class="p-2 text-center font-black text-slate-700">' + item.qty + '</td>' +
              '<td class="p-2 text-right text-slate-500">Rp ' + ((jenis === 'PENJUALAN') ? item.hJual : item.hBeli).toLocaleString('id-ID') + '</td>' +
              '<td class="p-2 text-right font-black text-slate-800">Rp ' + sub.toLocaleString('id-ID') + '</td>' +
              '<td class="p-2 text-center"><button type="button" onclick="removeBazarItemFromCart(' + idx + ')" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash-can"></i></button></td>' +
              '</tr>';
          });
          tbody.innerHTML = html;
          lblTotal.innerText = (jenis === 'KERUGIAN' ? '-' : '') + 'Rp ' + grandTotal.toLocaleString('id-ID');
        }

        function addBazarItemToCart() {
          var jenis = document.getElementById('bazarTransJenis').value;
          var sel = document.getElementById('bazarTransBarangId');
          var id = sel.value;
          if (!id) return showToast('Pilih barang terlebih dahulu!', 'error');

          var masterItem = cachedBazarBarang.find(b => b.id === id);
          if (!masterItem) return;

          var qty = Number(document.getElementById('bazarTransQty').value) || 0;
          var hBeli = Number(document.getElementById('bazarTransHargaBeli').value) || 0;
          var hJual = Number(document.getElementById('bazarTransHargaJual').value) || 0;

          if (qty <= 0) return showToast('Jumlah (Qty) harus lebih dari 0', 'error');

          // Validasi Ekstra: Cek stok (digabungkan dengan yang sudah ada di dalam keranjang sementara)
          if (jenis === 'PENJUALAN' || jenis === 'KERUGIAN') {
            var qtyInCart = window.bazarCart.filter(x => x.id === id).reduce((s, x) => s + x.qty, 0);
            if ((qtyInCart + qty) > Number(masterItem.stok)) {
              return showToast('Stok tidak cukup! Sisa: ' + masterItem.stok + ' (Termasuk di daftar)', 'error');
            }
          }

          window.bazarCart.push({
            id: id,
            nama: masterItem.nama_barang,
            qty: qty,
            hBeli: hBeli,
            hJual: hJual,
            stokAwal: Number(masterItem.stok)
          });

          renderBazarCart();
          showToast(masterItem.nama_barang + ' ditambahkan ke daftar', 'success');

          // Reset Qty & kembalikan fokus agar input cepat
          document.getElementById('bazarTransQty').value = 1;
          sel.focus();
        }

        function removeBazarItemFromCart(index) {
          window.bazarCart.splice(index, 1);
          renderBazarCart();
        }

        function openBazarTransModal(jenis, preselectedId) {
          document.getElementById('bazarTransJenis').value = jenis;
          document.getElementById('bazarTransTanggal').value = new Date().toISOString().split('T')[0];
          document.getElementById('bazarTransKet').value = '';

          var activeUnit = document.getElementById('filterBazarIM').value;
          document.getElementById('bazarTransIM').value = (activeUnit === 'Banat') ? 'Banat' : 'Banin';

          var titleEl = document.getElementById('bazarTransModalTitle');
          var lblKet = document.getElementById('lblBazarTransKet');

          if (jenis === 'PENJUALAN') {
            titleEl.innerText = 'Penjualan';
            lblKet.innerText = 'Nama Pelanggan :';
          } else if (jenis === 'NOTA_PEMBELIAN') {
            titleEl.innerText = 'Pembelian';
            lblKet.innerText = 'Nama Pemasok :';
          } else {
            titleEl.innerText = 'Pencatatan Kerugian';
            lblKet.innerText = 'Alasan Kerugian :';
          }

          // BUAT GUDANG AUTO-COMPLETE (Mengingat Stok & Nama)
          var imTujuan = document.getElementById('bazarTransIM').value;
          var list = cachedBazarBarang.filter(b => b.im === imTujuan);
          var dataListHTML = '';
          list.forEach(b => {
            dataListHTML += '<option value="' + b.nama_barang + '">Stok: ' + b.stok + '</option>';
          });

          var existingDatalist = document.getElementById('daftarBarangNotaDatalist');
          if (!existingDatalist) {
            existingDatalist = document.createElement('datalist');
            existingDatalist.id = 'daftarBarangNotaDatalist';
            document.body.appendChild(existingDatalist);
          }
          existingDatalist.innerHTML = dataListHTML;

          var tbody = document.getElementById('bazarTransInlineBody');
          tbody.innerHTML = ''; 

          addBazarInlineRow(preselectedId); // Tambah 1 baris kosong
          calcBazarInlineTotals();
          openModal('bazarTransModal');
        }

        function quickSellBazarItem(barangId) {
          var item = cachedBazarBarang.find(b => b.id === barangId);
          if (item) {
            openBazarKasirPos();
            setTimeout(() => { addPosItemToCart(item); }, 400); // Otomatis masukkan ke keranjang kasir baru
          }
        }

        // ==========================================
        // MESIN KASIR BAZAR SCANNER (POS STYLE)
        // ==========================================
        window.posCartItems = [];
        window.posScanner = null;

        function openBazarKasirPos() {
          var listEl = document.getElementById('posRincianList');
          if (listEl) listEl.innerHTML = '<div class="text-center text-slate-400 text-[10px] mt-10 font-bold">Keranjang masih kosong</div>';
          document.getElementById('posTotalAmount').value = '0';
          document.getElementById('posInputBarcode').value = '';
          
          if(document.getElementById('posTipePelanggan')) document.getElementById('posTipePelanggan').value = 'Santri';
          if(document.getElementById('posMetodeBayar')) document.getElementById('posMetodeBayar').value = 'Cash';
          if(document.getElementById('posNoEdc')) document.getElementById('posNoEdc').value = '';
          if(document.getElementById('posCatatan')) document.getElementById('posCatatan').value = '';
          if(typeof togglePosPaymentOptions === 'function') togglePosPaymentOptions();

          // Tarik otomatis nama-nama santri dari database
          if (typeof cachedSantriList !== 'undefined' && cachedSantriList.length === 0) {
            supaClient.from('master_santri').select('nama_santri, kelas').order('nama_santri', { ascending: true })
              .then(res => {
                if(res.data) { cachedSantriList = res.data; buildPosSantriDatalist(); }
              });
          } else {
            buildPosSantriDatalist();
          }

          // Siapkan Datalist Auto-Complete Nama Barang untuk Kasir
          buildPosItemDatalist();

          window.posCartItems = [];
          openModal('bazarKasirPosModal');
          setTimeout(() => { switchPosInputMode('cam'); }, 300);
        }

        function buildPosItemDatalist() {
          var dl = document.getElementById('posKetikDatalist');
          if (!dl) return;
          var unitFilter = document.getElementById('filterBazarIM') ? document.getElementById('filterBazarIM').value : 'ALL';
          var activeUnit = unitFilter === 'ALL' ? (currentUser.im || 'Banin') : unitFilter;
          
          var html = '';
          (cachedBazarBarang || []).forEach(b => {
            if (b.im === activeUnit) {
              html += '<option value="' + b.nama_barang + '"></option>';
            }
          });
          dl.innerHTML = html;
        }

        function togglePosPaymentOptions() {
          var tipe = document.getElementById('posTipePelanggan').value;
          var method = document.getElementById('posMetodeBayar').value;
          var wrapEdc = document.getElementById('posWrapEdc');
          var inputCat = document.getElementById('posCatatan');
          
          if (wrapEdc) {
            wrapEdc.style.display = (method === 'BRI') ? 'block' : 'none';
          }

          if (inputCat) {
            if (tipe === 'Santri') {
              inputCat.placeholder = 'Ketik / Pilih Nama Santri...';
              inputCat.setAttribute('list', 'posSantriDatalist');
            } else {
              inputCat.placeholder = 'Contoh: Hamba Allah / Uang Pas...';
              inputCat.removeAttribute('list');
            }
          }
        }

        function buildPosSantriDatalist() {
          var dl = document.getElementById('posSantriDatalist');
          if (!dl) return;
          var html = '';
          (cachedSantriList || []).forEach(s => {
            var info = s.nama_santri;
            if (s.kelas) info += ' (' + s.kelas + ')';
            html += '<option value="' + s.nama_santri + '">' + info + '</option>';
          });
          dl.innerHTML = html;
        }

        function closeKasirPos() {
          if (window.posScanner) {
            window.posScanner.stop().then(() => { window.posScanner = null; }).catch(e => {});
          }
          closeModal('bazarKasirPosModal');
        }

        window.isPosScannerStarting = false; // Mencegah bentrok saat kamera sedang loading

        function stopScannerSafely() {
          if (window.posScanner) {
            try {
              var state = window.posScanner.getState();
              if (state === 2 || state === 3) { // 2 = SCANNING, 3 = PAUSED
                window.posScanner.stop().then(() => {
                  window.posScanner.clear();
                  window.posScanner = null;
                }).catch(() => { window.posScanner = null; });
              } else {
                window.posScanner.clear();
                window.posScanner = null;
              }
            } catch(err) {
              window.posScanner = null;
            }
          }
        }

        function closeKasirPos() {
          stopScannerSafely();
          closeModal('bazarKasirPosModal');
        }

        function switchPosInputMode(mode) {
          var btnCam = document.getElementById('btnPosCam');
          var btnKetik = document.getElementById('btnPosKetik');
          var wrapCam = document.getElementById('posCamWrapper');
          var wrapKetik = document.getElementById('posKetikWrapper');

          if (mode === 'cam') {
            btnCam.className = 'bg-emerald-600 text-white border-2 border-emerald-600 rounded-xl p-3 font-bold text-xs shadow-md transition flex flex-col items-center justify-center gap-1';
            btnKetik.className = 'bg-white text-slate-600 border-2 border-slate-200 hover:border-slate-300 rounded-xl p-3 font-bold text-xs shadow-sm transition flex flex-col items-center justify-center gap-1';
            wrapCam.style.display = 'block';
            wrapKetik.style.display = 'none';

            if (!window.posScanner && !window.isPosScannerStarting && typeof Html5Qrcode !== 'undefined') {
              window.isPosScannerStarting = true;
              window.posScanner = new Html5Qrcode("posReader");
              window.posScanner.start(
                { facingMode: "environment" }, 
                { fps: 10, qrbox: { width: 250, height: 250 } },
                function(decodedText) {
                  if (window.posScanner && window.posScanner.getState() === 2) {
                    window.posScanner.pause(true); 
                    processPosBarcode(decodedText);
                    setTimeout(() => { if(window.posScanner && window.posScanner.getState() === 3) window.posScanner.resume(); }, 1500); 
                  }
                }
              ).then(() => {
                window.isPosScannerStarting = false;
                if (wrapCam.style.display === 'none') stopScannerSafely();
              }).catch(err => {
                window.isPosScannerStarting = false;
                window.posScanner = null;
                showToast('Kamera tidak diizinkan atau tidak ditemukan.', 'error');
                switchPosInputMode('ketik');
              });
            }
          } else {
            btnKetik.className = 'bg-emerald-600 text-white border-2 border-emerald-600 rounded-xl p-3 font-bold text-xs shadow-md transition flex flex-col items-center justify-center gap-1';
            btnCam.className = 'bg-white text-slate-600 border-2 border-slate-200 hover:border-slate-300 rounded-xl p-3 font-bold text-xs shadow-sm transition flex flex-col items-center justify-center gap-1';
            wrapCam.style.display = 'none';
            wrapKetik.style.display = 'block';

            if (!window.isPosScannerStarting) {
              stopScannerSafely();
            }
            setTimeout(() => { var inp = document.getElementById('posInputBarcode'); if(inp) inp.focus(); }, 100);
          }
        }

        function handlePosBarcodeEnter(e) {
          if (e.key === 'Enter') {
            var code = e.target.value.trim();
            if (code) {
              processPosBarcode(code);
              e.target.value = ''; 
            }
          }
        }

        function handlePosBarcodeChange(e) {
          var code = e.target.value.trim();
          if (!code) return;
          
          var unitFilter = document.getElementById('filterBazarIM') ? document.getElementById('filterBazarIM').value : 'ALL';
          var activeUnit = unitFilter === 'ALL' ? (currentUser.im || 'Banin') : unitFilter;
          
          // Auto-masukkan ke keranjang JIKA yang diketik/dipilih benar-benar sama persis dengan nama barang
          var itemByName = cachedBazarBarang.find(b => b.im === activeUnit && String(b.nama_barang).toLowerCase() === String(code).toLowerCase());
          
          if (itemByName) {
            processPosBarcode(code);
            e.target.value = ''; 
          }
        }

        function processPosBarcode(code) {
          var unitFilter = document.getElementById('filterBazarIM') ? document.getElementById('filterBazarIM').value : 'ALL';
          var activeUnit = unitFilter === 'ALL' ? (currentUser.im || 'Banin') : unitFilter;
          
          // CARI CERDAS: Bisa pakai Barcode ATAU Nama Barang
          var item = cachedBazarBarang.find(b => 
            b.im === activeUnit && 
            (String(b.barcode).toLowerCase() === String(code).toLowerCase() || 
            String(b.nama_barang).toLowerCase() === String(code).toLowerCase())
          );

          if (item) {
            addPosItemToCart(item);
          } else {
            showToast('Barcode / Barang "' + code + '" tidak terdaftar!', 'error');
            if (navigator.vibrate) navigator.vibrate(300); 
          }
        }

        function addPosItemToCart(item) {
          var hBeli = Number(item.harga_beli) || 0;
          var hJual = Number(item.harga_jual) || 0;

          if (item.id !== 'manual') {
            var existingItem = window.posCartItems.find(x => x.id === item.id);
            var currentQty = existingItem ? existingItem.qty : 0;
            
            if (currentQty + 1 > Number(item.stok)) {
              if (navigator.vibrate) navigator.vibrate(300);
              return showToast('Stok ' + item.nama_barang + ' habis!', 'error');
            }
          }

          var existingInCart = window.posCartItems.find(x => x.id === item.id);
          
          if (existingInCart) {
            // Jika barang sudah ada di keranjang, tambah Qty-nya
            existingInCart.qty += 1;
            existingInCart.subtotal += hJual;
          } else {
            // Jika belum ada, masukkan sebagai baris baru
            window.posCartItems.push({
              id: item.id,
              nama: item.nama_barang || item.nama,
              qty: 1,
              hBeli: hBeli,
              hJual: hJual,
              subtotal: hJual,
              stokAwal: Number(item.stok) || 0
            });
          }

          updatePosUI();
          if (navigator.vibrate) navigator.vibrate([100, 50, 100]); 
        }

        function resetPosCart() {
          window.posCartItems = [];
          updatePosUI();
        }

        function changePosItemQty(itemId, delta) {
          var it = window.posCartItems.find(x => x.id === itemId);
          if (!it) return;
          
          var newQty = it.qty + delta;
          if (newQty > it.stokAwal) {
            if (navigator.vibrate) navigator.vibrate(300);
            return showToast('Stok ' + it.nama + ' sisa ' + it.stokAwal + '!', 'error');
          }
          
          if (newQty <= 0) {
            window.posCartItems = window.posCartItems.filter(x => x.id !== itemId);
          } else {
            it.qty = newQty;
            it.subtotal = it.qty * it.hJual;
          }
          updatePosUI();
        }

        function setPosItemQtyExact(itemId, val) {
          var newQty = parseInt(val, 10);
          var it = window.posCartItems.find(x => x.id === itemId);
          if (!it) return;
          
          if (isNaN(newQty) || newQty <= 0) {
            window.posCartItems = window.posCartItems.filter(x => x.id !== itemId);
          } else {
            if (newQty > it.stokAwal) {
              if (navigator.vibrate) navigator.vibrate(300);
              showToast('Stok ' + it.nama + ' sisa ' + it.stokAwal + '!', 'error');
              newQty = it.stokAwal; // Mentok di sisa stok maksimal
            }
            it.qty = newQty;
            it.subtotal = it.qty * it.hJual;
          }
          updatePosUI();
        }

        function updatePosUI() {
          var total = 0;
          var listEl = document.getElementById('posRincianList');
          var html = '';

          if (window.posCartItems.length === 0) {
            listEl.innerHTML = '<div class="text-center text-slate-400 text-[10px] mt-10 font-bold">Keranjang masih kosong</div>';
            document.getElementById('posTotalAmount').value = '0';
            return;
          }

          window.posCartItems.forEach((it) => {
            total += it.subtotal;
            
            html += '<div class="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-lg">' +
              '<div class="flex-1 min-w-0 pr-2">' +
                '<h4 class="font-bold text-slate-800 text-[11px] truncate">' + it.nama + '</h4>' +
                '<p class="text-[10px] font-black text-emerald-600 mt-0.5">Rp ' + it.subtotal.toLocaleString('id-ID') + '</p>' +
              '</div>' +
              '<div class="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg p-1 shadow-2xs shrink-0">' +
                '<button type="button" onclick="changePosItemQty(\'' + it.id + '\', -1)" class="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-black active:scale-90 transition">-</button>' +
                '<input type="number" value="' + it.qty + '" onchange="setPosItemQtyExact(\'' + it.id + '\', this.value)" onclick="this.select()" class="w-8 text-center font-black text-xs text-slate-800 border-none outline-none hide-arrows p-0 m-0 bg-transparent">' +
                '<button type="button" onclick="changePosItemQty(\'' + it.id + '\', 1)" class="w-6 h-6 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-700 font-black active:scale-90 transition">+</button>' +
              '</div>' +
            '</div>';
          });

          listEl.innerHTML = html;
          document.getElementById('posTotalAmount').value = total.toLocaleString('id-ID');
          listEl.scrollTop = listEl.scrollHeight; // Otomatis gulir ke barang terbaru
        }

        async function submitPosKasir() {
          if (window.posCartItems.length === 0) return showToast('Keranjang masih kosong!', 'error');

          // Ambil Data Pembayaran
          var tipe = document.getElementById('posTipePelanggan').value;
          var method = document.getElementById('posMetodeBayar').value;
          var noEdc = document.getElementById('posNoEdc').value.trim();
          var ctt = document.getElementById('posCatatan').value.trim();

          // Cegah simpan jika pilih BRI tapi lupa isi struk EDC
          if (method === 'BRI' && !noEdc) {
            return showToast('Nomor Struk EDC wajib diisi!', 'error');
          }

          // Format tulisan untuk disimpan di Database (Contoh: "[SANTRI - EDC BRI No.12345] Fulan")
          var finalKeterangan = '[' + tipe.toUpperCase() + ' - ' + method.toUpperCase();
          if (method === 'BRI') finalKeterangan += ' No.' + noEdc;
          finalKeterangan += ']';
          if (ctt) finalKeterangan += ' ' + ctt;

          var tgl = new Date().toISOString().split('T')[0];
          var unitFilter = document.getElementById('filterBazarIM') ? document.getElementById('filterBazarIM').value : 'ALL';
          var unitIM = unitFilter === 'ALL' ? (currentUser.im || 'Banin') : unitFilter;

          var groupedPayload = [];
          var updatesStockMap = {};

          window.posCartItems.forEach(c => {
            if (c.id !== 'manual') {
              updatesStockMap[c.id] = { id: c.id, stokAwal: c.stokAwal, qtyBerubah: -c.qty };
            }

            groupedPayload.push({
              tanggal: tgl,
              jenis: 'PENJUALAN',
              im: unitIM,
              barang_id: c.id === 'manual' ? null : c.id,
              nama_barang: c.nama,
              qty: c.qty,
              harga_beli: c.hBeli,
              harga_jual: c.hJual,
              total_nominal: c.subtotal,
              laba_rugi: c.subtotal - (c.hBeli * c.qty),
              keterangan: finalKeterangan, // Masukkan Keterangan Lengkap Disini
              petugas: currentUser ? currentUser.nama : 'Kasir'
            });
          });

          showLoading('Menyimpan Transaksi...');
          try {
            const { error: err1 } = await supaClient.from('bazar_transaksi').insert(groupedPayload);
            if (err1) throw err1;

            for (let k in updatesStockMap) {
              const { error: err2 } = await supaClient.from('bazar_barang').update({
                stok: updatesStockMap[k].stokAwal + updatesStockMap[k].qtyBerubah
              }).eq('id', k);
              if (err2) throw err2;
            }

            hideLoading();
            showToast('Transaksi Berhasil Disimpan!', 'success');
            closeKasirPos();
            loadBazarData(true);
          } catch (err) {
            hideLoading();
            showToast('Gagal: ' + err.message, 'error');
          }
        }

        function addBazarInlineRow(selectedId) {
          var tbody = document.getElementById('bazarTransInlineBody');
          var trCount = tbody.children.length + 1;
          var tr = document.createElement('div');

          // Cari nama barang untuk auto-complete jika ID sudah ada
          var valName = '';
          if (selectedId) {
            var f = cachedBazarBarang.find(x => String(x.id) === String(selectedId));
            if (f) valName = f.nama_barang;
          }
          
          tr.className = 'inline-row flex flex-col sm:grid sm:grid-cols-[40px_1fr_80px_120px_120px_140px_40px] hover:bg-slate-50 transition group border sm:border-0 border-slate-300 rounded-lg sm:rounded-none bg-white sm:border-b last:border-b-0 overflow-hidden';
          tr.innerHTML = `
            <!-- Baris Atas Mobile / Kolom 1 & 2 Desktop -->
            <div class="flex sm:contents items-center bg-slate-100 sm:bg-transparent border-b sm:border-b-0 border-slate-200 sm:border-slate-300">
              <div class="w-10 sm:w-auto p-2 sm:border-r border-slate-300 text-center text-slate-500 font-bold row-num text-xs sm:text-sm">${trCount}</div>
              <div class="flex-1 sm:w-auto p-1 sm:p-0 sm:border-r border-slate-300 relative">
                <input type="text" list="daftarBarangNotaDatalist" value="${valName}" oninput="updateBazarInlineRow(this)" onchange="updateBazarInlineRow(this)" placeholder="Ketik cari nama barang..." class="row-barang w-full p-2 bg-transparent outline-none focus:bg-blue-50 text-xs sm:text-sm font-bold sm:font-normal text-slate-800">
              </div>
              <div class="w-10 sm:hidden text-center border-l border-slate-200">
                <button type="button" onclick="removeBazarInlineRow(this)" class="text-rose-500 hover:text-rose-700 p-2"><i class="fa-solid fa-trash-can"></i></button>
              </div>
            </div>
            
            <!-- Baris Bawah Mobile / Kolom 3 sd 7 Desktop -->
            <div class="grid grid-cols-4 sm:contents bg-white sm:bg-transparent text-xs sm:text-sm">
              <div class="p-2 sm:p-0 sm:border-r border-slate-300 flex flex-col sm:block justify-center border-r border-slate-100 sm:border-0">
                <label class="sm:hidden text-[9px] font-black text-slate-400 text-center uppercase mb-1">Jumlah</label>
                <input type="number" min="1" value="1" oninput="calcBazarInlineTotals()" class="row-qty w-full p-1 sm:p-2 text-center bg-slate-50 sm:bg-transparent rounded sm:rounded-none outline-none focus:bg-blue-50 font-black text-[#0a729d] sm:text-slate-800">
              </div>
              <div class="p-2 sm:p-0 sm:border-r border-slate-300 flex flex-col sm:block justify-center border-r border-slate-100 sm:border-0">
                <label class="sm:hidden text-[9px] font-black text-slate-400 text-center uppercase mb-1">Hrg Beli</label>
                <input type="number" min="0" value="0" oninput="calcBazarInlineTotals()" class="row-beli w-full p-1 sm:p-2 text-center sm:text-right bg-transparent outline-none focus:bg-blue-50 font-semibold text-slate-600">
              </div>
              <div class="p-2 sm:p-0 sm:border-r border-slate-300 flex flex-col sm:block justify-center border-r border-slate-100 sm:border-0">
                <label class="sm:hidden text-[9px] font-black text-slate-400 text-center uppercase mb-1">Hrg Jual</label>
                <input type="number" min="0" value="0" oninput="calcBazarInlineTotals()" class="row-jual w-full p-1 sm:p-2 text-center sm:text-right bg-transparent outline-none focus:bg-blue-50 font-semibold text-slate-600">
              </div>
              <div class="p-2 sm:border-r border-slate-300 flex flex-col sm:flex-row sm:items-center justify-center sm:justify-end text-center sm:text-right bg-slate-50 sm:bg-transparent">
                <label class="sm:hidden text-[9px] font-black text-slate-400 uppercase mb-1">Subtotal</label>
                <span class="row-subtotal font-black text-emerald-600 sm:text-slate-800 w-full truncate">0</span>
              </div>
              <div class="hidden sm:flex p-2 items-center justify-center">
                <button type="button" onclick="removeBazarInlineRow(this)" class="text-rose-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition"><i class="fa-solid fa-xmark text-lg"></i></button>
              </div>
            </div>
          `;
          tbody.appendChild(tr);
          
          // Memasukkan Data ID di balik layar jika ada pilihan otomatis
          if (valName) {
            var inp = tr.querySelector('.row-barang');
            inp.setAttribute('data-id', selectedId);
            updateBazarInlineRow(inp);
          }
        }

        function updateBazarInlineRow(inputEl) {
          var tr = inputEl.closest('.inline-row');
          var namaInput = inputEl.value.trim().toLowerCase();
          if (namaInput) {
            var item = cachedBazarBarang.find(b => String(b.nama_barang).toLowerCase() === namaInput);
            if (item) {
              inputEl.setAttribute('data-id', item.id);
              tr.querySelector('.row-beli').value = item.harga_beli || 0;
              tr.querySelector('.row-jual').value = item.harga_jual || 0;
            } else {
              inputEl.removeAttribute('data-id');
            }
          } else {
            inputEl.removeAttribute('data-id');
            tr.querySelector('.row-beli').value = 0;
            tr.querySelector('.row-jual').value = 0;
          }
          calcBazarInlineTotals();
        }

        function removeBazarInlineRow(btn) {
          var tbody = document.getElementById('bazarTransInlineBody');
          btn.closest('.inline-row').remove();
          
          // Update nomor urut
          Array.from(tbody.children).forEach((row, i) => {
            row.querySelector('.row-num').innerText = i + 1;
          });

          if (tbody.children.length === 0) addBazarInlineRow();
          calcBazarInlineTotals();
        }

        function calcBazarInlineTotals() {
          var jenis = document.getElementById('bazarTransJenis').value;
          var rows = document.querySelectorAll('#bazarTransInlineBody .inline-row');
          var grandTotal = 0;

          rows.forEach(tr => {
            var id = tr.querySelector('.row-barang').getAttribute('data-id');
            if (id) {
              var qty = Number(tr.querySelector('.row-qty').value) || 0;
              var hBeli = Number(tr.querySelector('.row-beli').value) || 0;
              var hJual = Number(tr.querySelector('.row-jual').value) || 0;
              
              var sub = (jenis === 'PENJUALAN') ? (qty * hJual) : (qty * hBeli);
              tr.querySelector('.row-subtotal').innerText = sub.toLocaleString('id-ID');
              grandTotal += sub;
            } else {
              tr.querySelector('.row-subtotal').innerText = '0';
            }
          });

          document.getElementById('valBazarPreviewTotal').innerText = (jenis === 'KERUGIAN' ? '-' : '') + grandTotal.toLocaleString('id-ID');
        }

        async function submitBazarTransForm(e) {
          if(e) e.preventDefault();
          var jenis = document.getElementById('bazarTransJenis').value;
          var tgl = document.getElementById('bazarTransTanggal').value;
          var im = document.getElementById('bazarTransIM').value;
          var ket = document.getElementById('bazarTransKet').value.trim();

          if ((jenis === 'NOTA_PEMBELIAN' || jenis === 'KERUGIAN') && !ket) {
            return showToast('Nama Pemasok / Keterangan wajib diisi!', 'error');
          }

          var rows = document.querySelectorAll('#bazarTransInlineBody .inline-row');
          var payloadTrans = [];
          var updatesStockMap = {}; 
          var adaError = false;

          rows.forEach(tr => {
            var id = tr.querySelector('.row-barang').getAttribute('data-id')
            if (!id) return; // Lewati baris yang kosong

            var masterItem = cachedBazarBarang.find(b => b.id === id);
            var qty = Number(tr.querySelector('.row-qty').value) || 0;
            var hBeli = Number(tr.querySelector('.row-beli').value) || 0;
            var hJual = Number(tr.querySelector('.row-jual').value) || 0;

            if (qty <= 0) {
              showToast('Jumlah barang tidak boleh 0', 'error');
              adaError = true;
              return;
            }

            if (!updatesStockMap[id]) {
              updatesStockMap[id] = { id: id, nama: masterItem.nama_barang, hBeli: hBeli, hJual: hJual, stokAwal: Number(masterItem.stok), qtyBerubah: 0 };
            }
            updatesStockMap[id].hBeli = hBeli; 
            updatesStockMap[id].hJual = hJual; 

            var totalNom = (jenis === 'PENJUALAN') ? (qty * hJual) : (qty * hBeli);
            var labaRugi = 0;

            if (jenis === 'PENJUALAN') {
              labaRugi = qty * (hJual - hBeli);
              updatesStockMap[id].qtyBerubah -= qty;
            } else if (jenis === 'NOTA_PEMBELIAN') {
              labaRugi = 0;
              updatesStockMap[id].qtyBerubah += qty;
            } else if (jenis === 'KERUGIAN') {
              labaRugi = -(qty * hBeli);
              updatesStockMap[id].qtyBerubah -= qty;
            }

            payloadTrans.push({
              tanggal: tgl,
              jenis: jenis,
              im: im,
              barang_id: id,
              nama_barang: masterItem.nama_barang,
              qty: qty,
              harga_beli: hBeli,
              harga_jual: hJual,
              total_nominal: totalNom,
              laba_rugi: labaRugi,
              keterangan: ket,
              petugas: currentUser ? currentUser.nama : 'Petugas'
            });
          });

          if (adaError) return;
          if (payloadTrans.length === 0) return showToast('Pilih minimal 1 barang pada tabel!', 'error');

          // Validasi Stok sebelum dikirim ke database
          for (let k in updatesStockMap) {
            if ((jenis === 'PENJUALAN' || jenis === 'KERUGIAN') && (updatesStockMap[k].stokAwal + updatesStockMap[k].qtyBerubah < 0)) {
              return showToast('Stok ' + updatesStockMap[k].nama + ' tidak cukup! (Sisa: ' + updatesStockMap[k].stokAwal + ')', 'error');
            }
          }

          showLoading('Merekam ' + payloadTrans.length + ' baris transaksi...');
          try {
            const { error: err1 } = await supaClient.from('bazar_transaksi').insert(payloadTrans);
            if (err1) throw err1;

            for (let k in updatesStockMap) {
              const { error: err2 } = await supaClient.from('bazar_barang').update({
                stok: updatesStockMap[k].stokAwal + updatesStockMap[k].qtyBerubah,
                harga_beli: updatesStockMap[k].hBeli,
                harga_jual: updatesStockMap[k].hJual
              }).eq('id', k);
              if (err2) throw err2;
            }

            hideLoading();
            showToast('Transaksi berhasil direkam!', 'success');
            closeModal('bazarTransModal');
            loadBazarData(true);
          } catch (err) {
            hideLoading();
            showToast('Gagal merekam: ' + err.message, 'error');
          }
        }

        async function deleteBazarTrans(id) {
          if (!confirm('Hapus catatan transaksi bazar ini?')) return;
          showLoading('Menghapus...');
          try {
            const { error } = await supaClient.from('bazar_transaksi').delete().eq('id', id);
            hideLoading();
            if (error) throw error;
            showToast('Catatan dihapus!', 'success');
            loadBazarData(true);
          } catch (err) { hideLoading(); showToast('Gagal: ' + err.message, 'error'); }
        }

        // =========================================================================
        // FITUR TOMBOL KEMBALI HP (HARDWARE BACK) & USAP GESER KANAN (SWIPE BACK)
        // =========================================================================
        window.isHandlingPopState = false;

        // Daftar seluruh ID modal yang ada di sistem
        var ALL_MODAL_IDS = [
          'waliCheckoutModal', 'waliTransferModal', 'fotoBuktiViewerModal',
          'orderDetailModal', 'serahTerimaModal', 'priceTagModal',
          'importBarangModal', 'itemFormModal', 'criteriaModal',
          'laporanModal', 'criteriaCatModal', 'criteriaDeleteModal',
          'userFormModal', 'userDeleteConfirmModal', 'orderDeleteConfirmModal',
          'itemDeleteConfirmModal', 'bazarItemModal', 'bazarTransModal',
          'santriFormModal', 'importSantriModal', 'autoInstallModal'
        ];

        function closeAnyOpenModal() {
          var closedAny = false;
          ALL_MODAL_IDS.forEach(function (mId) {
            var el = document.getElementById(mId);
            if (el && el.style.display !== 'none' && el.style.display !== '') {
              el.style.display = 'none';
              closedAny = true;
            }
          });
          // Tutup juga sidebar mobile jika sedang terbuka
          var backdrop = document.getElementById('mobileSidebarBackdrop');
          if (backdrop && backdrop.style.display !== 'none') {
            closeMobileSidebar();
            closedAny = true;
          }
          return closedAny;
        }

        function triggerMobileBackNavigation() {
          if (!currentUser) return;

          // 1. Prioritas Utama: Jika ada pop-up modal yang sedang terbuka, tutup modalnya dulu
          if (closeAnyOpenModal()) return;

          // 2. Prioritas Kedua: Jika berada di tab selain halaman utama role masing-masing, kembali ke halaman utama
          var isWali = typeof isWaliSantri === 'function' && isWaliSantri(currentUser);
          var roleStr = String(currentUser.role || '').toLowerCase();
          var unameStr = String(currentUser.username || '').toLowerCase();
          var isBazar = roleStr.includes('bazar') || unameStr.includes('bzr') || unameStr.includes('bazar');

          var homeTab = isBazar ? 'bazar-management' : (isWali ? 'order-create' : 'dashboard');

          if (activeTab !== homeTab) {
            window.isHandlingPopState = true;
            switchTab(homeTab);
            window.isHandlingPopState = false;
            // Jaga agar state history tidak habis (mencegah keluar aplikasi tidak sengaja)
            history.pushState({ tab: homeTab, modal: null }, '', '#' + homeTab);
          } else {
            // Jika sudah di halaman paling awal (Home), tahan sekali agar tidak langsung keluar aplikasi
            history.pushState({ tab: homeTab, modal: null }, '', '#' + homeTab);
            showToast('Anda sudah di halaman utama. Tekan tombol Keluar di pojok kanan atas untuk logout.', 'info');
          }
        }

        // A. Listener saat Tombol Kembali (Back) HP diklik atau Gesture Back bawaan Android/iOS dipakai
        window.addEventListener('popstate', function (evt) {
          if (!currentUser) return;

          window.isHandlingPopState = true;
          // Jika ada modal terbuka, cukup tutup modalnya
          if (closeAnyOpenModal()) {
            window.isHandlingPopState = false;
            return;
          }

          if (evt.state && evt.state.tab && evt.state.tab !== activeTab) {
            switchTab(evt.state.tab);
          } else {
            triggerMobileBackNavigation();
          }
          window.isHandlingPopState = false;
        });

        // Pasang jangkar riwayat awal begitu halaman dimuat
        window.addEventListener('load', function () {
          history.replaceState({ tab: activeTab, modal: null }, '', '#' + activeTab);
          history.pushState({ tab: activeTab, modal: null }, '', '#' + activeTab);
        });

        // B. Sensor Usap Geser ke Kanan dari Tepi Kiri Layar (Custom Swipe-Right Gesture di HP)
        var touchStartX = 0;
        var touchStartY = 0;

        document.addEventListener('touchstart', function (e) {
          if (!e.touches || e.touches.length !== 1) return;
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }, { passive: true });

        document.addEventListener('touchend', function (e) {
          if (!e.changedTouches || e.changedTouches.length !== 1) return;
          var touchEndX = e.changedTouches[0].clientX;
          var touchEndY = e.changedTouches[0].clientY;

          var diffX = touchEndX - touchStartX;
          var diffY = Math.abs(touchEndY - touchStartY);

          // Deteksi usapan dari sisi kiri layar (mulai dari <= 45px tepi kiri) digeser ke kanan minimal 85px
          if (touchStartX <= 45 && diffX > 85 && diffY < 60) {
            triggerMobileBackNavigation();
          }
        }, { passive: true });

        // =========================================================================
        // PROFIL SANTRI DI POJOK KIRI ATAS (FOTO, NAMA, & KELAS)
        // =========================================================================
        function formatSantriPhotoUrl(rawUrl) {
          if (!rawUrl) return '';
          var gdriveMatch = String(rawUrl).match(/(?:file\/d\/|id=)([a-zA-Z0-9_-]+)/);
          if (gdriveMatch && gdriveMatch[1]) {
            return 'https://drive.google.com/thumbnail?id=' + gdriveMatch[1] + '&sz=w300';
          }
          return rawUrl;
        }

        function renderWaliHeaderSantriProfile() {
          if (!currentUser || !isWaliSantri(currentUser)) return;
          var nameEl = document.getElementById('waliHeaderSantriName');
          var classEl = document.getElementById('waliHeaderSantriClass');
          var imgEl = document.getElementById('waliHeaderSantriImg');
          var initEl = document.getElementById('waliHeaderSantriInitial');

          var namaSantri = currentUser.nama_santri || String(currentUser.nama || '').replace('Wali: ', '') || 'Santri';
          var kelasInfo = '';
          if (currentUser.kelas) {
            kelasInfo = 'Kelas ' + currentUser.kelas + (currentUser.asrama ? ' • ' + currentUser.asrama : '');
          } else if (currentUser.info_santri && currentUser.info_santri.includes(' - ')) {
            kelasInfo = currentUser.info_santri.split(' - ').slice(1).join(' - ');
          } else {
            kelasInfo = 'Santri IM ' + (currentUser.im || 'Banin');
          }

          if (nameEl) nameEl.innerText = namaSantri;
          if (classEl) classEl.innerText = kelasInfo;
          if (initEl) initEl.innerText = namaSantri.charAt(0).toUpperCase();

          var fotoUrl = formatSantriPhotoUrl(currentUser.foto);
          if (fotoUrl && imgEl) {
            imgEl.src = fotoUrl;
            imgEl.style.display = 'block';
            if (initEl) initEl.style.display = 'none';
            imgEl.onerror = function() {
              imgEl.style.display = 'none';
              if (initEl) initEl.style.display = 'block';
            };
          } else {
        if (imgEl) imgEl.style.display = 'none';
        if (initEl) initEl.style.display = 'block';
      }
    }

        function triggerWaliUploadFotoSantri() {
          if (!currentUser) return;
          var fotoUrl = formatSantriPhotoUrl(currentUser.foto);

          // Jika sudah ada foto profil, tampilkan pop-up gambar membesar dengan jelas
          if (fotoUrl) {
            openWaliSantriPhotoPreview(fotoUrl);
          } else {
            // Jika belum ada foto sama sekali, langsung buka galeri/kamera untuk upload
            pickNewWaliSantriPhoto();
          }
        }

        function pickNewWaliSantriPhoto() {
          var inp = document.getElementById('waliSantriFotoInput');
          if (inp) inp.click();
        }

        function openWaliSantriPhotoPreview(fotoUrl) {
          var modal = document.getElementById('waliSantriPhotoPreviewModal');
          if (!modal) {
            modal = document.createElement('div');
            modal.id = 'waliSantriPhotoPreviewModal';
            modal.style.display = 'none';
            modal.style.zIndex = '9999';
            modal.className = 'fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4';
            document.body.appendChild(modal);

            if (typeof ALL_MODAL_IDS !== 'undefined' && !ALL_MODAL_IDS.includes('waliSantriPhotoPreviewModal')) {
              ALL_MODAL_IDS.push('waliSantriPhotoPreviewModal');
            }
          }

          var namaSantri = currentUser.nama_santri || String(currentUser.nama || '').replace('Wali: ', '') || 'Santri';
          var kelasInfo = document.getElementById('waliHeaderSantriClass')
            ? document.getElementById('waliHeaderSantriClass').innerText
            : ('Santri IM ' + (currentUser.im || 'Banin'));

          modal.innerHTML = `
            <div class="bg-white rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-slate-200 animate-fadeIn">
              <div class="bg-gradient-to-r from-emerald-700 to-teal-800 p-4 text-white flex items-center justify-between">
                <div class="min-w-0 pr-2">
                  <h3 class="text-sm font-black truncate">${namaSantri}</h3>
                  <p class="text-[11px] text-emerald-100 font-semibold truncate">${kelasInfo}</p>
                </div>
                <button type="button" onclick="closeModal('waliSantriPhotoPreviewModal')"
                  class="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0">
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div class="p-3 bg-slate-900 flex items-center justify-center">
                <img id="waliSantriZoomImg" src="${fotoUrl}" alt="Foto Profil Santri"
                  class="w-full aspect-square max-h-[65vh] object-cover rounded-2xl shadow-lg border border-slate-700">
              </div>

              <div class="p-4 bg-white flex items-center justify-between gap-2.5">
                <button type="button" onclick="pickNewWaliSantriPhoto()"
                  class="flex-1 py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition">
                  <i class="fa-solid fa-camera text-emerald-600"></i>
                  <span>Ganti Foto</span>
                </button>
                <button type="button" onclick="closeModal('waliSantriPhotoPreviewModal')"
                  class="flex-1 py-2.5 px-3 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black uppercase tracking-wider active:scale-95 transition">
                  Tutup
                </button>
              </div>
            </div>
          `;

          openModal('waliSantriPhotoPreviewModal');
        }

        function handleUploadFotoProfilSantri(e) {
          var file = e.target.files[0];
          if (!file || !currentUser) return;

          var reader = new FileReader();
          reader.onload = function (evt) {
            var img = new Image();
            img.onload = async function () {
              // Resolusi 600x600px agar saat foto diperbesar terlihat tajam & jelas, namun tetap hemat kuota
              var canvas = document.createElement('canvas');
              var size = 600;
              canvas.width = size;
              canvas.height = size;
              var ctx = canvas.getContext('2d');

              var minSide = Math.min(img.width, img.height);
              var sx = (img.width - minSide) / 2;
              var sy = (img.height - minSide) / 2;
              ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

              var base64Foto = canvas.toDataURL('image/jpeg', 0.78);
              showLoading('Menyimpan foto profil santri...');
              try {
                const { error } = await supaClient.from('master_santri').update({ foto: base64Foto }).eq('id', currentUser.id);
                hideLoading();
                if (error) throw error;
                currentUser.foto = base64Foto;
                sessionStorage.setItem('ISLAMMART_USER', JSON.stringify(currentUser));
                renderWaliHeaderSantriProfile();

                // Jika pop-up zoom foto sedang terbuka, langsung perbarui gambarnya
                var zoomImg = document.getElementById('waliSantriZoomImg');
                if (zoomImg) zoomImg.src = base64Foto;

                showToast('Foto profil santri berhasil diperbarui!', 'success');
              } catch (err) {
                hideLoading();
                showToast('Gagal menyimpan foto: ' + err.message, 'error');
              }
            };
            img.src = evt.target.result;
          };
          reader.readAsDataURL(file);
        }

        // ==========================================
        // FUNGSI EKSEKUSI EXPORT EXCEL MASTER BARANG
        // ==========================================
        function executeExportMasterExcel() {
          if (typeof XLSX === 'undefined') {
            return showToast('Library Excel belum dimuat. Periksa koneksi internet!', 'error');
          }

          var option = document.querySelector('input[name="exportOption"]:checked').value;
          var dataToExport = [];
          
          // KUNCI UTAMA: Ambil data dari tabel yang SEDANG TAMPIL di layar saat ini 
          // (Jadi hasil cucian Zahir atau hasil pencarian akan ikut diekspor dengan akurat)
          var sumberData = (window.filteredMasterItems && window.filteredMasterItems.length > 0) 
              ? window.filteredMasterItems 
              : (typeof cachedMasterBarang !== 'undefined' ? cachedMasterBarang : []);
          
          if (option === 'ALL') {
            dataToExport = [...sumberData];
          } else if (option === 'BANIN') {
            dataToExport = sumberData.filter(it => String(it.im || '').toLowerCase().includes('banin'));
          } else if (option === 'BANAT') {
            dataToExport = sumberData.filter(it => String(it.im || '').toLowerCase().includes('banat'));
          } else if (option === 'BEDA_HARGA') {
            dataToExport = sumberData.filter(it => {
              var validBarcode = it.barcode && String(it.barcode).trim() !== '' && it.barcode !== '-';
              var kembaran = sumberData.find(x => {
                var isBedaToko = String(x.im || 'Banin').toLowerCase().trim() !== String(it.im || 'Banin').toLowerCase().trim();
                var isBarcodeSama = false;
                if (validBarcode && x.barcode) isBarcodeSama = String(x.barcode).toLowerCase().trim() === String(it.barcode).toLowerCase().trim();
                var isNamaSama = String(x.nama || '').toLowerCase().trim() === String(it.nama || '').toLowerCase().trim();
                return isBedaToko && (isBarcodeSama || isNamaSama);
              });
              if (kembaran) {
                return Number(it.harga_jual || it.hargaJual || 0) !== Number(kembaran.harga_jual || kembaran.hargaJual || 0);
              }
              return false;
            });
          }

          if (dataToExport.length === 0) {
            return showToast('Tidak ada data untuk diekspor pada pilihan ini.', 'info');
          }

          // Urutkan berdasarkan Nama Barang
          dataToExport.sort((a, b) => String(a.nama).localeCompare(String(b.nama)));

          // Header Kolom
          var wsData = [['NO', 'BARCODE', 'NAMA BARANG', 'KATEGORI', 'UNIT TOKO', 'STOK', 'HARGA BELI', 'HARGA JUAL', 'SUPPLIER']];

          dataToExport.forEach((it, idx) => {
            wsData.push([
              idx + 1,
              it.barcode || '-',
              it.nama || '-',
              it.kategori || 'Lainnya',
              it.im || 'Banin',
              Number(it.qty || 0),
              Number(it.harga_beli || it.hargaBeli || 0),
              Number(it.harga_jual || it.hargaJual || 0),
              it.supplier || '-'
            ]);
          });

          var ws = XLSX.utils.aoa_to_sheet(wsData);
          // Atur lebar kolom agar rapi saat dibuka
          ws['!cols'] = [{wch: 5}, {wch: 18}, {wch: 45}, {wch: 15}, {wch: 15}, {wch: 10}, {wch: 15}, {wch: 15}, {wch: 25}];
          
          var wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, "Master Barang");
          
          var tanggal = new Date().toISOString().split('T')[0];
          
          // Deteksi penamaan file otomatis (Jika sedang mode Zahir, nama file berubah)
          var selIM = document.getElementById('filterItemIM');
          var prefixNama = (selIM && selIM.value === 'PREVIEW_ZAHIR') ? "Zahir_Bersih_" : "IslamMart_Barang_";
          
          var filename = prefixNama + option + "_" + tanggal + ".xlsx";
          XLSX.writeFile(wb, filename);
          
          showToast('File Excel berhasil didownload!', 'success');
          closeModal('exportMasterModal');
        }

        function toggleSelectAllBazar(masterCb) {
          document.querySelectorAll('.bazar-select-cb').forEach(cb => cb.checked = masterCb.checked);
        }

        function printSelectedBazarLabels() {
          var selectedIds = [];
          document.querySelectorAll('.bazar-select-cb:checked').forEach(cb => selectedIds.push(cb.value));
          if (selectedIds.length === 0) return showToast('Centang minimal 1 barang bazar pada tabel untuk dicetak!', 'info');

          // Menyamakan format agar bisa dibaca oleh mesin Cetak Label A4 bawaan
          var itemsToPrint = cachedBazarBarang.filter(b => selectedIds.includes(b.id)).map(b => ({
            nama: b.nama_barang,
            harga_jual: b.harga_jual,
            id: b.id,
            im: b.im,
            barcode: b.barcode || (b.id || '').substring(0, 8).toUpperCase()
          }));

          renderShelfLabels(itemsToPrint);
          openModal('priceTagModal');
        }

        function openImportBazarModal() {
          if(document.getElementById('importBazarForm')) document.getElementById('importBazarForm').reset();
          document.getElementById('importBazarRawJson').value = '';
          document.getElementById('importBazarFileName').innerText = 'Klik Pilih File Excel';
          var activeUnit = document.getElementById('filterBazarStokIM').value;
          document.getElementById('importBazarIM').value = (activeUnit === 'Banat') ? 'Banat' : 'Banin';
          openModal('importBazarModal');
        }

        function parseImportBazarExcel(e) {
          var file = e.target.files[0]; if (!file) return;
          document.getElementById('importBazarFileName').innerText = file.name;
          var r = new FileReader();
          r.onload = function(evt) {
            try {
              var wb = XLSX.read(new Uint8Array(evt.target.result), {type: 'array'});
              var json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
              if (!json.length) throw new Error('File Excel kosong');
              document.getElementById('importBazarRawJson').value = JSON.stringify(json);
              showToast(json.length + ' baris data siap diimport!', 'success');
            } catch(err) { showToast('Gagal baca Excel: ' + err.message, 'error'); }
          };
          r.readAsArrayBuffer(file);
        }

        async function submitImportBazar(e) {
          e.preventDefault();
          var j = document.getElementById('importBazarRawJson').value;
          if (!j) return showToast('Pilih file Excel terlebih dahulu!', 'error');
          var unitIM = document.getElementById('importBazarIM').value;
          var raw = JSON.parse(j);

          showLoading('Mengimpor data barang bazar...');
          try {
            var batchInsert = [];

            // Mesin pembersih angka (Membuang otomatis teks Rp, koma, huruf, dan titik)
            var parseNum = function(val) {
              if (typeof val === 'number') return val;
              if (!val) return 0;
              var clean = String(val).replace(/[^0-9]/g, ''); // Hanya ambil angka murni
              var n = parseFloat(clean);
              return isNaN(n) ? 0 : n;
            };

            // Mesin pencari judul kolom kebal spasi dan huruf besar/kecil
            var getVal = function(rowObj, keywords) {
              for (let key in rowObj) {
                var lowerKey = key.toLowerCase();
                if (keywords.some(kw => lowerKey.includes(kw))) {
                  return rowObj[key];
                }
              }
              return '';
            };

            raw.forEach(r => {
            var nama = String(getVal(r, ['nama']) || '').trim();
            var barcode = String(getVal(r, ['barcode', 'kode', 'sku']) || '').trim();
            if (nama) {
              batchInsert.push({
                im: unitIM,
                barcode: barcode,
                nama_barang: nama,
                stok: parseNum(getVal(r, ['stok', 'qty'])),
                harga_beli: parseNum(getVal(r, ['beli', 'modal'])),
                harga_jual: parseNum(getVal(r, ['jual']))
              });
            }
          });

            if (batchInsert.length === 0) {
              throw new Error("Format Excel tidak sesuai. Pastikan ada kolom berjudul 'Nama'.");
            }

            // Proses kirim ke database
            const { error } = await supaClient.from('bazar_barang').insert(batchInsert);
            if (error) throw error;

            hideLoading();
            showToast('Berhasil mengimpor ' + batchInsert.length + ' barang bazar!', 'success');
            closeModal('importBazarModal');
            loadBazarData(true);
          } catch (err) { 
            hideLoading(); 
            showToast('Gagal import: ' + err.message, 'error'); 
            console.error("Detail Error Import:", err);
          }
        }

        window.viewBazarNotaDetail = function(encData) {
          var g = JSON.parse(decodeURIComponent(encData));
          document.getElementById('detNotaRef').innerText = g.nota;
          document.getElementById('detNotaTgl').innerText = g.tgl;
          document.getElementById('detNotaTotal').innerText = 'Rp ' + g.total.toLocaleString('id-ID');
          
          var html = '';
          g.items.forEach((it, idx) => {
            html += '<tr class="hover:bg-slate-100 transition">' +
              '<td class="p-2 border-r border-slate-200 text-center text-slate-400">' + (idx+1) + '</td>' +
              '<td class="p-2 border-r border-slate-200 font-bold text-slate-700">' + it.nama_barang + '</td>' +
              '<td class="p-2 border-r border-slate-200 text-center font-black">' + it.qty + '</td>' +
              '<td class="p-2 border-r border-slate-200 text-right text-slate-600">Rp ' + Number(it.harga_beli).toLocaleString('id-ID') + '</td>' +
              '<td class="p-2 text-right font-bold text-slate-800">Rp ' + Number(it.total_nominal).toLocaleString('id-ID') + '</td>' +
            '</tr>';
          });
          document.getElementById('detNotaBody').innerHTML = html;
          openModal('bazarNotaDetailModal');
        }

        // ==========================================
        // STOK BAHAN PERMAK (Tanpa Buat Tabel Baru, Memakai App Settings)
        // ==========================================
        var cachedStokPermak = [];
        window.isStokPermakLoaded = false;

        async function loadStokPermak(forceRefresh) {
          if (forceRefresh === false && window.isStokPermakLoaded) { renderStokPermak(); return; }
          var tb = document.getElementById('stokPermakTableBody');
          if (tb) tb.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-orange-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin text-3xl mb-3 block"></i>Mengambil data stok...</td></tr>';
          
          try {
            const { data, error } = await supaClient.from('app_settings').select('data').eq('id', 'stok_permak').maybeSingle();
            if (error && error.code !== 'PGRST116') throw error;
            
            cachedStokPermak = (data && data.data) ? data.data : [];
            window.isStokPermakLoaded = true;
            renderStokPermak();
          } catch (err) {
            if (tb) tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-red-500">Gagal memuat: ' + err.message + '</td></tr>';
          }
        }

        window.stokPermakCurrentPage = 1;
        window.stokPermakItemsPerPage = 50;
        window.filteredStokPermakItems = [];

        function renderStokPermak() {
          var tb = document.getElementById('stokPermakTableBody');
          if (!tb) return;

          var searchInp = document.getElementById('filterStokPermakSearch');
          var sortSel = document.getElementById('filterStokPermakSort');
          var q = searchInp ? searchInp.value.trim().toLowerCase() : '';
          var sortBy = sortSel ? sortSel.value : 'nama_asc';

          // Filter / Pencarian
          window.filteredStokPermakItems = cachedStokPermak.filter(item => {
            if (!q) return true;
            return String(item.nama || '').toLowerCase().includes(q) || String(item.ket || '').toLowerCase().includes(q);
          });

          // Sorting / Pengurutan
          window.filteredStokPermakItems.sort((a, b) => {
            if (sortBy === 'nama_asc') return String(a.nama).localeCompare(String(b.nama));
            if (sortBy === 'nama_desc') return String(b.nama).localeCompare(String(a.nama));
            if (sortBy === 'stok_asc') return (a.qty || 0) - (b.qty || 0);
            if (sortBy === 'stok_desc') return (b.qty || 0) - (a.qty || 0);
            return 0;
          });

          var totalItems = window.filteredStokPermakItems.length;
          if (totalItems === 0) {
            tb.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Tidak ada data stok bahan permak.</td></tr>';
            return;
          }

          var startIndex = (window.stokPermakCurrentPage - 1) * window.stokPermakItemsPerPage;
          var endIndex = startIndex + window.stokPermakItemsPerPage;
          var itemsToRender = window.filteredStokPermakItems.slice(startIndex, endIndex);

          var html = '';
          itemsToRender.forEach((item, i) => {
            var actualIndex = startIndex + i + 1;
            var originalIdx = cachedStokPermak.indexOf(item); // Kunci agar Edit/Hapus tidak salah sasaran
            var safeItem = JSON.stringify(item).replace(/'/g, "&apos;");
            
            html += '<tr class="hover:bg-orange-50/30 transition">' +
              '<td class="py-3 px-3 text-center font-bold text-slate-400">' + actualIndex + '</td>' +
              '<td class="py-3 px-4 font-black text-slate-800">' + item.nama + '</td>' +
              '<td class="py-3 px-3 text-center"><span class="font-black text-lg ' + (item.qty <= 2 ? 'text-red-600' : 'text-orange-600') + '">' + item.qty + '</span></td>' +
              '<td class="py-3 px-3 font-semibold text-slate-600">' + item.satuan + '</td>' +
              '<td class="py-3 px-4 text-slate-500">' + (item.ket || '-') + '</td>' +
              '<td class="py-3 px-4 text-center">' +
                '<button onclick=\'openStokPermakModal(' + safeItem + ', ' + originalIdx + ')\' class="p-1.5 text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen-to-square"></i></button>' +
                '<button onclick="deleteStokPermak(' + originalIdx + ', \'' + item.nama.replace(/'/g, "\\'") + '\')" class="p-1.5 text-rose-600 hover:text-rose-800" title="Hapus"><i class="fa-solid fa-trash"></i></button>' +
              '</td></tr>';
          });

          // Paginasi (Halaman Bawah)
          var totalPages = Math.ceil(totalItems / window.stokPermakItemsPerPage);
          if (totalPages > 1) {
            var pageOptions = '';
            for (var p = 1; p <= totalPages; p++) {
              pageOptions += '<option value="' + p + '" ' + (p === window.stokPermakCurrentPage ? 'selected' : '') + '>Hal ' + p + '</option>';
            }

            html += '<tr><td colspan="6" class="py-3 bg-white sticky left-0 border-t"><div class="flex items-center justify-between px-4">' +
              '<span class="text-[11px] font-bold text-slate-500">Tampil ' + (startIndex + 1) + '-' + Math.min(endIndex, totalItems) + ' dari total ' + totalItems + '</span>' +
              '<div class="flex items-center gap-2">' +
              '<button type="button" onclick="changeStokPermakPage(-1)" class="px-3 py-1.5 bg-orange-100 hover:bg-orange-200 text-orange-800 rounded-lg text-[11px] font-black transition disabled:opacity-40" ' + (window.stokPermakCurrentPage === 1 ? 'disabled' : '') + '><i class="fa-solid fa-chevron-left mr-1"></i> Prev</button>' +
              '<select onchange="goToStokPermakPage(this.value)" class="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-1.5 rounded-lg outline-none focus:ring-2 focus:ring-orange-600 cursor-pointer">' + pageOptions + '</select>' +
              '<span class="text-xs font-bold text-slate-500">/ ' + totalPages + '</span>' +
              '<button type="button" onclick="changeStokPermakPage(1)" class="px-3 py-1.5 bg-orange-100 hover:bg-orange-200 text-orange-800 rounded-lg text-[11px] font-black transition disabled:opacity-40" ' + (window.stokPermakCurrentPage === totalPages ? 'disabled' : '') + '>Next <i class="fa-solid fa-chevron-right ml-1"></i></button>' +
              '</div></div></td></tr>';
          }

          tb.innerHTML = html;
        }

        function changeStokPermakPage(delta) {
          var maxPage = Math.ceil(window.filteredStokPermakItems.length / window.stokPermakItemsPerPage);
          var newPage = window.stokPermakCurrentPage + delta;
          if (newPage >= 1 && newPage <= maxPage) { window.stokPermakCurrentPage = newPage; renderStokPermak(); }
        }

        function goToStokPermakPage(page) {
          var newPage = parseInt(page);
          var maxPage = Math.ceil(window.filteredStokPermakItems.length / window.stokPermakItemsPerPage);
          if (newPage >= 1 && newPage <= maxPage) {
            window.stokPermakCurrentPage = newPage;
            renderStokPermak();
          }
        }

        function openStokPermakModal(item = null, index = -1) {
          var form = document.getElementById('stokPermakForm');
          if(form) form.reset();
          
          if (item) {
            document.getElementById('stokPermakModalTitle').innerText = 'Edit Bahan Permak';
            document.getElementById('stokPermakId').value = index;
            document.getElementById('stokPermakNama').value = item.nama;
            document.getElementById('stokPermakQty').value = item.qty;
            document.getElementById('stokPermakSatuan').value = item.satuan;
            document.getElementById('stokPermakKet').value = item.ket || '';
          } else {
            document.getElementById('stokPermakModalTitle').innerText = 'Input Bahan Permak Baru';
            document.getElementById('stokPermakId').value = '';
          }
          openModal('stokPermakModal');
        }

        async function submitStokPermak(e) {
          e.preventDefault();
          var idxStr = document.getElementById('stokPermakId').value;
          var payload = {
            nama: document.getElementById('stokPermakNama').value.trim(),
            qty: parseInt(document.getElementById('stokPermakQty').value) || 0,
            satuan: document.getElementById('stokPermakSatuan').value,
            ket: document.getElementById('stokPermakKet').value.trim()
          };

          if (idxStr !== '') {
            cachedStokPermak[parseInt(idxStr)] = payload; // Mode Edit
          } else {
            cachedStokPermak.push(payload); // Mode Tambah Baru
          }

          showLoading('Menyimpan stok...');
          try {
            const { error } = await supaClient.from('app_settings').upsert({ id: 'stok_permak', data: cachedStokPermak });
            hideLoading();
            if (error) throw error;
            
            showToast('Stok berhasil disimpan!', 'success');
            closeModal('stokPermakModal');
            renderStokPermak();
          } catch (err) {
            hideLoading();
            showToast('Gagal: ' + err.message, 'error');
          }
        }

        async function deleteStokPermak(idx, nama) {
          if (!confirm('Hapus stok bahan "' + nama + '"?')) return;
          cachedStokPermak.splice(idx, 1);
          
          showLoading('Menghapus...');
          try {
            const { error } = await supaClient.from('app_settings').upsert({ id: 'stok_permak', data: cachedStokPermak });
            hideLoading();
            if (error) throw error;
            
            showToast('Barang dihapus!', 'success');
            renderStokPermak();
          } catch (err) {
            hideLoading();
            showToast('Gagal: ' + err.message, 'error');
          }
        }

        // EXPORT EXCEL STOK PERMAK
        function exportStokPermakExcel() {
          if (!cachedStokPermak || cachedStokPermak.length === 0) return showToast('Tidak ada data stok untuk diekspor!', 'error');
          
          var rows = cachedStokPermak.map((d, i) => ({
            "No": i + 1,
            "Nama Barang / Bahan": d.nama,
            "Sisa Stok": d.qty,
            "Satuan": d.satuan,
            "Keterangan / Lokasi": d.ket || '-'
          }));
          
          var wb = XLSX.utils.book_new();
          var ws = XLSX.utils.json_to_sheet(rows);
          ws['!cols'] = [{wch: 5}, {wch: 35}, {wch: 15}, {wch: 15}, {wch: 25}]; 
          
          XLSX.utils.book_append_sheet(wb, ws, "Stok Permak");
          var tgl = new Date().toISOString().split('T')[0];
          XLSX.writeFile(wb, "Data_Stok_Permak_" + tgl + ".xlsx");
        }

        // IMPORT EXCEL STOK PERMAK
        function openImportStokPermakModal() {
          if(document.getElementById('importStokPermakForm')) document.getElementById('importStokPermakForm').reset();
          document.getElementById('importStokPermakRawJson').value = '';
          document.getElementById('importStokPermakFileName').innerText = 'Klik Pilih File Excel';
          openModal('importStokPermakModal');
        }

        function parseImportStokPermakExcel(e) {
          var file = e.target.files[0]; if (!file) return;
          document.getElementById('importStokPermakFileName').innerText = file.name;
          var r = new FileReader();
          r.onload = function(evt) {
            try {
              var wb = XLSX.read(new Uint8Array(evt.target.result), {type: 'array'});
              var json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
              if (!json.length) throw new Error('File Excel kosong');
              document.getElementById('importStokPermakRawJson').value = JSON.stringify(json);
              showToast(json.length + ' baris data siap diimport!', 'success');
            } catch(err) { showToast('Gagal baca Excel: ' + err.message, 'error'); }
          };
          r.readAsArrayBuffer(file);
        }

        async function submitImportStokPermak(e) {
          e.preventDefault();
          var j = document.getElementById('importStokPermakRawJson').value;
          if (!j) return showToast('Pilih file Excel terlebih dahulu!', 'error');
          var raw = JSON.parse(j);

          showLoading('Mengimpor data stok permak...');
          try {
            var getVal = function(rowObj, keywords) {
              for (let key in rowObj) {
                var lowerKey = key.toLowerCase();
                if (keywords.some(kw => lowerKey.includes(kw))) return rowObj[key];
              }
              return '';
            };

            // Proses gabung data
            raw.forEach(r => {
              var nama = String(getVal(r, ['nama', 'barang', 'bahan']) || '').trim();
              if (nama) {
                var newQty = parseInt(String(getVal(r, ['stok', 'qty', 'jumlah']) || '0').replace(/[^0-9]/g, '')) || 0;
                var newSatuan = String(getVal(r, ['satuan']) || 'Pcs').trim();
                var newKet = String(getVal(r, ['ket', 'posisi', 'rak']) || '').trim();

                // Update jika nama sama, kalau tidak, tambah baru
                var existing = cachedStokPermak.find(x => String(x.nama).toLowerCase() === nama.toLowerCase());
                if (existing) {
                  existing.qty = newQty;
                  existing.satuan = newSatuan;
                  if (newKet) existing.ket = newKet;
                } else {
                  cachedStokPermak.push({ nama: nama, qty: newQty, satuan: newSatuan, ket: newKet });
                }
              }
            });

            const { error } = await supaClient.from('app_settings').upsert({ id: 'stok_permak', data: cachedStokPermak });
            hideLoading();
            if (error) throw error;
            
            showToast('Berhasil mengimpor data stok permak!', 'success');
            closeModal('importStokPermakModal');
            renderStokPermak();
          } catch (err) { 
            hideLoading(); 
            showToast('Gagal import: ' + err.message, 'error'); 
          }
        }

        // ==========================================
        // LAPORAN PRODUKSI & PENJUALAN PERMAK
        // ==========================================
        var cachedProduksiPermak = {};

        async function loadProduksiPermak() {
          var bulan = document.getElementById('filterBulanProdPermak').value;
          if (!bulan) return;
          
          showLoading('Memuat laporan produksi...');
          try {
            const { data, error } = await supaClient.from('app_settings').select('data').eq('id', 'laporan_produksi_permak').maybeSingle();
            if (error && error.code !== 'PGRST116') throw error;
            
            cachedProduksiPermak = (data && data.data) ? data.data : {};
            var curData = cachedProduksiPermak[bulan] || { pKaryawan: 0, pSantri: 0, pSegiempat: 0, pBergo: 0 };
            
            document.getElementById('prodPermakKaryawan').value = curData.pKaryawan || 0;
            document.getElementById('prodPermakSantri').value = curData.pSantri || 0;
            document.getElementById('prodSegiempat').value = curData.pSegiempat || 0;
            document.getElementById('prodBergo').value = curData.pBergo || 0;
            
            hideLoading();
          } catch (err) {
            hideLoading();
            showToast('Gagal memuat: ' + err.message, 'error');
          }
        }

        async function simpanProduksiPermak() {
          var bulan = document.getElementById('filterBulanProdPermak').value;
          if (!bulan) return showToast('Pilih bulan terlebih dahulu', 'error');
          
          var payload = {
            pKaryawan: parseInt(document.getElementById('prodPermakKaryawan').value) || 0,
            pSantri: parseInt(document.getElementById('prodPermakSantri').value) || 0,
            pSegiempat: parseInt(document.getElementById('prodSegiempat').value) || 0,
            pBergo: parseInt(document.getElementById('prodBergo').value) || 0
          };
          
          cachedProduksiPermak[bulan] = payload;
          
          showLoading('Menyimpan laporan...');
          try {
            const { error } = await supaClient.from('app_settings').upsert({ id: 'laporan_produksi_permak', data: cachedProduksiPermak });
            hideLoading();
            if (error) throw error;
            
            showToast('Laporan bulan ' + bulan + ' tersimpan!', 'success');
          } catch (err) {
            hideLoading();
            showToast('Gagal: ' + err.message, 'error');
          }
        }

        function exportProduksiPermak() {
          var bulan = document.getElementById('filterBulanProdPermak').value;
          var pKar = document.getElementById('prodPermakKaryawan').value;
          var pSan = document.getElementById('prodPermakSantri').value;
          var pSeg = document.getElementById('prodSegiempat').value;
          var pBer = document.getElementById('prodBergo').value;
          
          if (typeof XLSX === 'undefined') return showToast('Tunggu sistem memuat library Excel!', 'error');

          var rows = [
            ["LAPORAN PENJUALAN PERMAK DAN PRODUKSI KERUDUNG"],
            ["BULAN " + bulan],
            [],
            ["NO", "JUDUL", "JUMLAH", "KETERANGAN"],
            [1, "Permak Karyawan", parseInt(pKar) || 0, "Orang"],
            [2, "Permak Santri", parseInt(pSan) || 0, "Orang"],
            [3, "Produksi Segiempat", parseInt(pSeg) || 0, "Pcs"],
            [4, "Produksi Bergo", parseInt(pBer) || 0, "Pcs"]
          ];
          
          var wb = XLSX.utils.book_new();
          var ws = XLSX.utils.aoa_to_sheet(rows);
          
          // Gabungkan judul seperti di gambar
          ws['!merges'] = [
            { s: {r: 0, c: 0}, e: {r: 0, c: 3} },
            { s: {r: 1, c: 0}, e: {r: 1, c: 3} }
          ];
          ws['!cols'] = [{wch: 5}, {wch: 25}, {wch: 15}, {wch: 15}];
          
          XLSX.utils.book_append_sheet(wb, ws, "Produksi " + bulan);
          XLSX.writeFile(wb, "Laporan_Produksi_Permak_" + bulan + ".xlsx");
        }

        // ==========================================
        // FITUR E-NOTA & CETAK PDF WALI SANTRI
        // ==========================================
        var currentNotaHtml = '';

        function openNotaWali(orderId) {
          // Cari data pesanan dari riwayat
          var order = cachedOrdersList.find(o => String(o.id) === String(orderId)) || currentSelectedOrder;
          if(!order) return showToast('Data pesanan tidak ditemukan', 'error');

          var items = typeof order.items === 'string' ? JSON.parse(order.items) : (order.items || []);
          var total = 0;
          var tbody = '';
          
          // Rangkai daftar barang belanjaan
          items.forEach(it => {
              var harga = Number(it.harga || it.harga_jual || 0);
              var sub = (it.qty * harga);
              total += sub;
              tbody += '<tr>' +
                  '<td style="padding: 8px 0; border-bottom: 1px dashed #cbd5e1; font-weight: bold; color: #1e293b;">' + it.nama + '<br><span style="font-size: 10px; color: #64748b; font-weight: normal;">' + it.qty + ' ' + (it.satuan || 'Pcs') + ' x Rp' + harga.toLocaleString('id-ID') + '</span></td>' +
                  '<td style="padding: 8px 0; border-bottom: 1px dashed #cbd5e1; text-align: right; vertical-align: bottom; font-weight: bold; color: #1e293b;">Rp' + sub.toLocaleString('id-ID') + '</td>' +
              '</tr>';
          });

          var tglObj = new Date(order.tanggal || order.created_at || new Date());
          var tglStr = tglObj.toLocaleDateString('id-ID', {day:'2-digit', month:'long', year:'numeric'}) + ' ' + tglObj.toLocaleTimeString('id-ID', {hour:'2-digit', minute:'2-digit'});
          var noOrder = String(order.id).substring(0,8).toUpperCase();
          var statusStr = String(order.status || '').toUpperCase();

          // Desain HTML murni khusus agar rapi saat diprint ke PDF (Gaya Struk Kasir)
          currentNotaHtml = '<div style="font-family: monospace; color: #1e293b; max-width: 320px; margin: 0 auto; background: #fff; padding: 10px;">' +
              '<div style="text-align: center; margin-bottom: 20px;">' +
              '<h2 style="font-size: 20px; font-weight: 900; margin: 0 0 4px 0; letter-spacing: 1px;">ISLAM MART</h2>' +
              '<p style="font-size: 11px; color: #64748b; margin: 0 0 4px 0;">Unit: ' + (order.im || 'Banin') + '</p>' +
              '<p style="font-size: 11px; color: #64748b; border-bottom: 2px solid #1e293b; padding-bottom: 16px; margin: 0 0 16px 0;">' + tglStr + '</p>' +
              '</div>' +
              '<div style="margin-bottom: 20px; font-size: 12px; line-height: 1.6;">' +
              '<div style="display: flex; justify-content: space-between;"><span style="color: #64748b;">No. Trx:</span><strong style="color: #1e293b;">' + noOrder + '</strong></div>' +
              '<div style="display: flex; justify-content: space-between;"><span style="color: #64748b;">Wali Dari:</span><strong style="color: #1e293b;">' + (order.supplier || order.nama_santri || '-') + '</strong></div>' +
              '<div style="display: flex; justify-content: space-between;"><span style="color: #64748b;">Status:</span><strong style="color: #059669;">' + statusStr + '</strong></div>' +
              '</div>' +
              '<table style="width: 100%; font-size: 12px; margin-bottom: 20px; border-collapse: collapse;"><tbody>' + tbody + '</tbody></table>' +
              '<div style="display: flex; justify-content: space-between; font-size: 15px; font-weight: 900; border-top: 2px solid #1e293b; padding-top: 12px; margin-bottom: 24px; color: #1e293b;">' +
              '<span>TOTAL</span><span>Rp' + total.toLocaleString('id-ID') + '</span>' +
              '</div>' +
              '<div style="text-align: center; font-size: 11px; color: #64748b; font-style: italic; line-height: 1.5; border-top: 1px dashed #cbd5e1; padding-top: 16px;">' +
              '<p style="margin: 0;">Terima kasih telah berbelanja</p>' +
              '<p style="margin: 0;">Semoga rezekinya semakin berkah.</p>' +
              '</div>' +
              '</div>';

          document.getElementById('notaWaliPrintArea').innerHTML = currentNotaHtml;
          openModal('notaWaliModal');
        }

        function cetakNotaWaliPDF() {
          showToast ('Mendownload E-Nota PDF...', 'info');
          
          // Membuat bungkus sementara khusus untuk PDF
          var printWrap = document.createElement('div');
          printWrap.innerHTML = '<div style="padding: 20px; background: white; width: 100%;">' + currentNotaHtml + '</div>';
          
          var noPesananMatch = currentNotaHtml.match(/<strong[^>]*>([SNT\-A-Z0-9]+)<\/strong>/);
          var namaFile = noPesananMatch ? 'Nota_' + noPesananMatch[1] + '.pdf' : 'E-Nota_IslamMart.pdf';

          // Pengaturan cetak PDF otomatis
          var opt = {
            margin:       0.2,
            filename:     namaFile,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true },
            jsPDF:        { unit: 'in', format: 'a5', orientation: 'portrait' }
          };

          // Eksekusi download langsung menggunakan library
          html2pdf().set(opt).from(printWrap).save().then(function() {
            showToast('File PDF berhasil disimpan!', 'success');
          }).catch(function(err) {
            showToast('Gagal mendownload PDF', 'error');
          });
        }
        
        // ==========================================
        // FITUR PILIH VARIAN MAKANAN BASAH
        // ==========================================
        var var2500 = ["Cireng", "Piscok", "Tahu isi", "Buras", "Bakwan", "Moci", "Cireng geprek", "Risol ayam", "Mpek mpek", "Makaroni basah", "Pangsit isi ayam", "Martabak", "Lumpia", "Pastel", "Martabak manis", "Cimin", "Cilor", "Sotong", "Bakso mercon", "Cicos", "Snack kering"];
        var MAKANAN_BASAH_VARIANTS = {
          "makanan basah 2500": var2500,
          "tataboga 2500": ["Gabin", "Cimol bojot", "Cibay", "Pangsit", "Cihu", "Cireng"],
          "tataboga sb 2500": ["Gabin", "Cimol bojot", "Cibay", "Pangsit", "Cihu", "Cireng"],
          "makanan basah 3000": ["Roti Goreng", "Cilok kacang", "Bakso Bakar", "Bakso Ayam", "Bakso tahu", "Cikin mini", "Naget ayam"],
          "makanan basah 5000": ["Kebab"],
          "makanan basah 4000": ["Varian 4000 (Hubungi Kasir)"],
          "makanan basah 9000": ["Varian 9000 (Hubungi Kasir)"]
        };

        var currentVariantParentItem = null;

        function openVariantModal(itemStr) {
          var item = JSON.parse(decodeURIComponent(itemStr));
          currentVariantParentItem = item;
          
          // Bersihkan nama dari tanda titik agar pencocokan selalu berhasil
          var namaClean = String(item.nama || '').toLowerCase().replace(/\./g, '').trim();
          var variants = MAKANAN_BASAH_VARIANTS[namaClean];
          
          // Jika tidak ada di daftar, kasih default 1 menu
          if (!variants || variants.length === 0) variants = [item.nama];

          document.getElementById('variantModalTitle').innerText = 'Varian ' + item.nama;
          var price = (typeof isWaliSantri === 'function' && isWaliSantri(currentUser)) ? (item.harga_jual || item.hargaJual || 0) : (item.harga_beli || item.hargaBeli || 0);
          document.getElementById('variantModalPrice').innerText = 'Harga: Rp ' + Number(price).toLocaleString('id-ID') + ' / Pcs';

          var grid = document.getElementById('variantGridContainer');
          var html = '';
          
          variants.forEach(function(vName) {
            // Menggunakan entity HTML agar kebal dari error copy-paste
            var safeVName = vName.replace(/'/g, "&apos;").replace(/"/g, "&quot;");
            
            html += '<div onclick="addVariantToCart(&apos;' + safeVName + '&apos;)" class="bg-white rounded-2xl border-2 border-orange-100 overflow-hidden shadow-sm hover:shadow-md hover:border-orange-400 cursor-pointer transition active:scale-95 flex flex-col group">' +
              '<div class="w-full h-20 bg-orange-50 flex items-center justify-center text-orange-300 text-3xl group-hover:bg-orange-500 group-hover:text-white transition duration-300">' +
                '<i class="fa-solid fa-utensils"></i>' +
              '</div>' +
              '<div class="p-3 text-center flex-1 flex items-center justify-center bg-white">' +
                '<span class="font-black text-xs text-slate-800 leading-snug">' + vName + '</span>' +
              '</div>' +
            '</div>';
          });
          
          grid.innerHTML = html;
          openModal('variantSelectionModal');
        }

        function addVariantToCart(variantName) {
          if (!currentVariantParentItem) return;
          var baseItem = currentVariantParentItem;
          
          // Gandakan item dan ubah namanya agar menjadi unik di keranjang
          var variantItem = Object.assign({}, baseItem);
          variantItem.id = baseItem.id + '_' + variantName.replace(/\s+/g, '');
          variantItem.nama = baseItem.nama + ' (' + variantName + ')';
          
          closeModal('variantSelectionModal');
          addItmToCart(variantItem);
        }

        // ==========================================
        // MASTER ASET (SARPRAS)
        // ==========================================
        var cachedMasterAset = [];

        async function loadMasterAset(forceRefresh) {
          if (forceRefresh === false && window.isAsetLoaded) { renderMasterAset(); return; }
          
          var tb = document.getElementById('masterAsetTableBody');
          if (tb) tb.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-amber-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin text-3xl mb-3 block"></i>Mengambil data aset...</td></tr>';
          
          try {
            const { data, error } = await supaClient.from('master_aset').select('*').order('created_at', { ascending: false });
            if (error) throw error;
            
            cachedMasterAset = data || [];
            window.isAsetLoaded = true;
            renderMasterAset();
          } catch (err) {
            if (tb) tb.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-red-500">Gagal memuat: ' + err.message + '</td></tr>';
          }
        }

        function renderMasterAset() {
          var tb = document.getElementById('masterAsetTableBody');
          if (!tb) return;

          var q = (document.getElementById('filterAsetSearch').value || '').trim().toLowerCase();
          var kat = document.getElementById('filterAsetKategori').value;
          var kon = document.getElementById('filterAsetKondisi').value;

          var filtered = cachedMasterAset.filter(a => {
            var matchQ = !q || String(a.nama_aset || '').toLowerCase().includes(q) || String(a.id || '').toLowerCase().includes(q);
            var matchKat = (kat === 'ALL') || (a.kategori === kat);
            var matchKon = (kon === 'ALL') || (a.kondisi === kon);
            return matchQ && matchKat && matchKon;
          });

          if (filtered.length === 0) {
            tb.innerHTML = '<tr><td colspan="12" class="py-8 text-center text-slate-400">Tidak ada data aset.</td></tr>';
            return;
          }

          var html = '';
          filtered.forEach((a, i) => {
            var safeA = JSON.stringify(a).replace(/'/g, "&apos;").replace(/"/g, "&quot;");
            var safeNama = String(a.nama_aset || '').replace(/'/g, "&apos;").replace(/"/g, "&quot;");
            
            var badgeKon = 'bg-slate-100 text-slate-700';
            if (a.kondisi === 'Baik') badgeKon = 'bg-emerald-100 text-emerald-800';
            else if (a.kondisi === 'Rusak Ringan') badgeKon = 'bg-amber-100 text-amber-800';
            else if (a.kondisi === 'Rusak Berat') badgeKon = 'bg-rose-100 text-rose-800';

            var qty = a.qty || 0;
            var harga = a.harga_beli || 0;
            var jumlah = qty * harga;
            
            var fHarga = new Intl.NumberFormat('id-ID').format(harga);
            var fJumlah = new Intl.NumberFormat('id-ID').format(jumlah);

            html += '<tr class="hover:bg-slate-50 transition border-b border-slate-50">' +
              '<td class="py-3 px-2 text-center font-bold text-slate-400">' + (i + 1) + '</td>' +
              '<td class="py-3 px-3">' +
                '<div class="font-black text-slate-800">' + (a.nama_aset || '-') + '</div>' +
                '<div class="text-[9px] text-slate-400 font-mono mt-0.5">AST-' + a.id.substring(0,6).toUpperCase() + '</div>' +
              '</td>' +
              '<td class="py-3 px-3 font-semibold text-slate-600"><span class="px-2 py-0.5 rounded text-[9px] font-bold ' + (a.im === 'Banin' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800') + '">' + a.im + '</span><br>' + (a.kategori || '-') + '</td>' +
              '<td class="py-3 px-3 text-slate-700 font-medium">' + (a.merk || '-') + '</td>' +
              '<td class="py-3 px-2 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-black ' + badgeKon + '">' + a.kondisi + '</span></td>' +
              '<td class="py-3 px-2 text-center font-black text-slate-700">' + qty + '</td>' +
              '<td class="py-3 px-3 text-right font-mono text-slate-500">Rp ' + fHarga + '</td>' +
              '<td class="py-3 px-3 text-right font-mono font-black text-emerald-700">Rp ' + fJumlah + '</td>' +
              '<td class="py-3 px-2 text-center font-mono font-bold text-slate-600">' + (a.tahun || '-') + '</td>' +
              '<td class="py-3 px-3 text-xs font-mono text-slate-500">' + (a.no_account || '-') + '</td>' +
              '<td class="py-3 px-3 text-[10px] text-slate-500 max-w-[120px] truncate" title="'+(a.keterangan || '')+'">' + (a.keterangan || '-') + '</td>' +
              '<td class="py-3 px-2 text-center whitespace-nowrap">' +
                '<button onclick="openAsetFormModal(' + safeA + ')" class="p-1.5 text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen-to-square"></i></button>' +
                '<button onclick="deleteAset(\'' + a.id + '\', \'' + safeNama + '\')" class="p-1.5 text-rose-600 hover:text-rose-800" title="Hapus"><i class="fa-solid fa-trash"></i></button>' +
              '</td></tr>';
          });
          tb.innerHTML = html;
        }

        function ensureAsetModalExists() {
          if (document.getElementById('asetFormModal')) return;
          var modal = document.createElement('div');
          modal.id = 'asetFormModal';
          modal.style.display = 'none';
          modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-4';
          modal.innerHTML = `
            <div class="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
              <div class="flex justify-between items-center pb-3 border-b">
                <h3 id="asetModalTitle" class="text-sm sm:text-base font-black text-slate-800">Tambah Data Inventaris</h3>
                <button onclick="closeModal('asetFormModal')" class="text-slate-400 hover:text-slate-600"><i class="fa-solid fa-xmark text-lg"></i></button>
              </div>
              <form id="asetForm" onsubmit="submitAsetForm(event)" class="space-y-3.5 text-xs">
                <input type="hidden" id="asetFormId" value="">
                
                <div class="grid grid-cols-2 gap-2.5">
                  <div class="col-span-2 sm:col-span-1">
                    <label class="block font-bold text-slate-700 uppercase mb-1">Nama Barang *</label>
                    <input type="text" id="asetFormNama" required class="w-full p-2 bg-slate-50 border rounded-xl font-bold outline-none focus:ring-2 focus:ring-amber-500">
                  </div>
                  <div class="col-span-2 sm:col-span-1">
                    <label class="block font-bold text-slate-700 uppercase mb-1">Merk / Spesifikasi</label>
                    <input type="text" id="asetFormMerk" class="w-full p-2 bg-slate-50 border rounded-xl font-medium outline-none focus:ring-2 focus:ring-amber-500">
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2.5">
                  <div>
                    <label class="block font-bold text-slate-700 uppercase mb-1">Jenis (Kategori) *</label>
                    <select id="asetFormKategori" required class="w-full p-2 bg-slate-50 border rounded-xl font-bold text-slate-700">
                      <option value="Aset Pinjaman Pondok">Aset Pinjaman Pondok</option>
                      <option value="Aset Islam Mart">Aset Islam Mart</option>
                      <option value="Inventaris Islam Mart">Inventaris Islam Mart</option>
                    </select>
                  </div>
                  <div>
                    <label class="block font-bold text-slate-700 uppercase mb-1">Unit Toko *</label>
                    <select id="asetFormIM" required class="w-full p-2 bg-slate-50 border rounded-xl font-bold text-slate-700">
                      <option value="Banin">IM Banin</option>
                      <option value="Banat">IM Banat</option>
                    </select>
                  </div>
                </div>

                <div class="grid grid-cols-3 gap-2.5">
                  <div>
                    <label class="block font-bold text-slate-700 uppercase mb-1">Stock *</label>
                    <input type="number" id="asetFormQty" required min="1" value="1" class="w-full p-2 bg-slate-50 border rounded-xl font-black text-center">
                  </div>
                  <div class="col-span-2">
                    <label class="block font-bold text-slate-700 uppercase mb-1">Harga Satuan (Rp) *</label>
                    <input type="number" id="asetFormHarga" required min="0" value="0" class="w-full p-2 bg-slate-50 border rounded-xl font-black text-right font-mono text-emerald-700">
                  </div>
                </div>

                <div class="grid grid-cols-3 gap-2.5">
                  <div>
                    <label class="block font-bold text-slate-700 uppercase mb-1">Kondisi *</label>
                    <select id="asetFormKondisi" required class="w-full p-2 bg-slate-50 border rounded-xl font-bold text-slate-700">
                      <option value="Baik">Baik</option>
                      <option value="Rusak Ringan">Rusak Ringan</option>
                      <option value="Rusak Berat">Rusak Berat</option>
                    </select>
                  </div>
                  <div>
                    <label class="block font-bold text-slate-700 uppercase mb-1">Tahun</label>
                    <input type="text" id="asetFormTahun" placeholder="2026" class="w-full p-2 bg-slate-50 border rounded-xl font-bold text-center">
                  </div>
                  <div>
                    <label class="block font-bold text-slate-700 uppercase mb-1">No Account</label>
                    <input type="text" id="asetFormNoAcc" class="w-full p-2 bg-slate-50 border rounded-xl font-mono text-xs">
                  </div>
                </div>

                <div>
                  <label class="block font-bold text-slate-700 uppercase mb-1">Keterangan Tambahan</label>
                  <input type="text" id="asetFormKet" placeholder="Penjelasan / Lokasi / Alasan Rusak..." class="w-full p-2 bg-slate-50 border rounded-xl font-medium">
                </div>

                <div class="flex justify-end gap-2 pt-3 border-t">
                  <button type="button" onclick="closeModal('asetFormModal')" class="px-4 py-2 border rounded-xl font-bold text-slate-600">Batal</button>
                  <button type="submit" class="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-black rounded-xl shadow active:scale-95 transition">Simpan Data</button>
                </div>
              </form>
            </div>
          `;
          document.body.appendChild(modal);
          if (typeof ALL_MODAL_IDS !== 'undefined' && !ALL_MODAL_IDS.includes('asetFormModal')) ALL_MODAL_IDS.push('asetFormModal');
        }

        function openAsetFormModal(item = null) {
          ensureAsetModalExists();
          document.getElementById('asetForm').reset();
          
          if (item) {
            document.getElementById('asetModalTitle').innerText = 'Edit Inventaris';
            document.getElementById('asetFormId').value = item.id;
            document.getElementById('asetFormNama').value = item.nama_aset || '';
            document.getElementById('asetFormMerk').value = item.merk || '';
            document.getElementById('asetFormKategori').value = item.kategori || 'Aset Islam Mart';
            document.getElementById('asetFormIM').value = item.im;
            document.getElementById('asetFormQty').value = item.qty || 1;
            document.getElementById('asetFormHarga').value = item.harga_beli || 0;
            document.getElementById('asetFormKondisi').value = item.kondisi || 'Baik';
            document.getElementById('asetFormTahun').value = item.tahun || '';
            document.getElementById('asetFormNoAcc').value = item.no_account || '';
            document.getElementById('asetFormKet').value = item.keterangan || '';
          } else {
            document.getElementById('asetModalTitle').innerText = 'Tambah Inventaris Baru';
            document.getElementById('asetFormId').value = '';
            document.getElementById('asetFormIM').value = currentUser ? (currentUser.im || 'Banin') : 'Banin';
          }
          openModal('asetFormModal');
        }

        async function submitAsetForm(e) {
          e.preventDefault();
          var id = document.getElementById('asetFormId').value.trim() || null;
          var payload = {
            nama_aset: document.getElementById('asetFormNama').value.trim(),
            merk: document.getElementById('asetFormMerk').value.trim(),
            kategori: document.getElementById('asetFormKategori').value,
            im: document.getElementById('asetFormIM').value,
            qty: parseInt(document.getElementById('asetFormQty').value) || 1,
            harga_beli: parseInt(document.getElementById('asetFormHarga').value) || 0,
            kondisi: document.getElementById('asetFormKondisi').value,
            tahun: document.getElementById('asetFormTahun').value.trim(),
            no_account: document.getElementById('asetFormNoAcc').value.trim(),
            keterangan: document.getElementById('asetFormKet').value.trim()
          };

          showLoading('Menyimpan inventaris...');
          try {
            if (id) {
              const { error } = await supaClient.from('master_aset').update(payload).eq('id', id);
              if (error) throw error;
            } else {
              const { error } = await supaClient.from('master_aset').insert([payload]);
              if (error) throw error;
            }
            hideLoading();
            showToast('Data berhasil disimpan!', 'success');
            closeModal('asetFormModal');
            loadMasterAset(true);
          } catch (err) {
            hideLoading();
            showToast('Gagal menyimpan: ' + err.message, 'error');
          }
        }

        async function deleteAset(id, nama) {
          if (!confirm('Hapus data inventaris "' + nama + '"?')) return;
          showLoading('Menghapus...');
          try {
            const { error } = await supaClient.from('master_aset').delete().eq('id', id);
            if (error) throw error;
            hideLoading();
            showToast('Data dihapus!', 'success');
            loadMasterAset(true);
          } catch (err) {

            hideLoading();
            showToast('Gagal menghapus: ' + err.message, 'error');
          }
        }

        // ==========================================
        // FITUR EXPORT & IMPORT ASET
        // ==========================================
        function exportAsetExcel() {
          if (!cachedMasterAset || cachedMasterAset.length === 0) {
            showToast('Tidak ada data untuk diexport.', 'warning');
            return;
          }
          showLoading('Menyiapkan file Excel...');
          try {
            var exportData = cachedMasterAset.map((a, i) => ({
              'NO': i + 1,
              'ID ASET': a.id,
              'NAMA BARANG': a.nama_aset || '',
              'JENIS (KATEGORI)': a.kategori || '',
              'MERK': a.merk || '',
              'UNIT TOKO': a.im || '',
              'KONDISI': a.kondisi || '',
              'STOCK': a.qty || 0,
              'HARGA SATUAN': a.harga_beli || 0,
              'JUMLAH': (a.qty || 0) * (a.harga_beli || 0),
              'TAHUN': a.tahun || '',
              'NO ACCOUNT': a.no_account || '',
              'KET': a.keterangan || ''
            }));
            
            var ws = XLSX.utils.json_to_sheet(exportData);
            var wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Master_Inventaris");
            XLSX.writeFile(wb, "Data_Aset_Inventaris_" + new Date().toISOString().slice(0,10) + ".xlsx");
            
            hideLoading();
            showToast('Data berhasil diexport ke Excel!', 'success');
          } catch (err) {
            hideLoading();
            showToast('Gagal export: ' + err.message, 'error');
          }
        }

        function ensureAsetImportModalExists() {
          if (document.getElementById('asetImportModal')) return;
          var modal = document.createElement('div');
          modal.id = 'asetImportModal';
          modal.style.display = 'none';
          modal.className = 'fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-4';
          modal.innerHTML = `
            <div class="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
              <div class="flex justify-between items-center pb-3 border-b">
                <h3 class="text-sm sm:text-base font-black text-slate-800">Import Data dari Excel</h3>
                <button onclick="closeModal('asetImportModal')" class="text-slate-400 hover:text-slate-600"><i class="fa-solid fa-xmark text-lg"></i></button>
              </div>
              <div class="text-[11px] sm:text-xs text-slate-600 space-y-3">
                <p>Pastikan file Excel (.xlsx) Anda memiliki nama kolom berikut di baris paling atas (Header):</p>
                <div class="bg-slate-100 p-3 rounded-xl font-mono text-[10px] overflow-x-auto border border-slate-200">
                  NAMA BARANG, KATEGORI, UNIT, MERK, KONDISI, STOCK, HARGA, TAHUN, NO ACCOUNT, KET
                </div>
                <ul class="list-disc pl-4 text-rose-600 font-bold space-y-1 mt-2">
                  <li>Kolom <b>UNIT</b> isikan: <i>Banin</i> atau <i>Banat</i>.</li>
                  <li>Kolom <b>KATEGORI</b> isikan: <i>Aset Pinjaman Pondok</i>, <i>Aset Islam Mart</i>, atau <i>Inventaris Islam Mart</i>.</li>
                </ul>
                <div class="pt-2">
                  <label class="block font-bold text-slate-700 uppercase mb-1">Pilih File Excel *</label>
                  <input type="file" id="fileImportAset" accept=".xlsx, .xls" class="w-full p-2 bg-slate-50 border rounded-xl font-bold text-slate-700 cursor-pointer">
                </div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t mt-4">
                <button type="button" onclick="closeModal('asetImportModal')" class="px-4 py-2 border rounded-xl font-bold text-slate-600 text-xs">Batal</button>
                <button type="button" onclick="processImportAset()" class="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl text-xs shadow active:scale-95 transition flex items-center gap-1.5"><i class="fa-solid fa-cloud-arrow-up"></i> Mulai Import</button>
              </div>
            </div>
          `;
          document.body.appendChild(modal);
          if (typeof ALL_MODAL_IDS !== 'undefined' && !ALL_MODAL_IDS.includes('asetImportModal')) ALL_MODAL_IDS.push('asetImportModal');
        }

        function openImportAsetModal() {
          ensureAsetImportModalExists();
          document.getElementById('fileImportAset').value = '';
          openModal('asetImportModal');
        }

        async function processImportAset() {
          var fileInput = document.getElementById('fileImportAset');
          if (!fileInput.files || fileInput.files.length === 0) {
            showToast('Silakan pilih file Excel terlebih dahulu!', 'warning');
            return;
          }
          
          var file = fileInput.files[0];
          var reader = new FileReader();
          
          showLoading('Membaca file Excel...');
          reader.onload = async function(e) {
            try {
              var data = new Uint8Array(e.target.result);
              var workbook = XLSX.read(data, {type: 'array'});
              var worksheet = workbook.Sheets[workbook.SheetNames[0]];
              var json = XLSX.utils.sheet_to_json(worksheet, {defval: ""});
              
              if (json.length === 0) throw new Error("File Excel kosong atau format tidak sesuai.");
              
              var payloads = json.map(row => {
                var getVal = (possibleKeys) => {
                  for (let k of possibleKeys) {
                    let match = Object.keys(row).find(rk => rk.toLowerCase().trim() === k.toLowerCase());
                    if (match) return row[match];
                  }
                  return '';
                };
                
                var rawKondisi = getVal(['kondisi', 'status']);
                var validKondisi = ['Baik', 'Rusak Ringan', 'Rusak Berat'].includes(rawKondisi) ? rawKondisi : 'Baik';

                var rawKat = getVal(['kategori', 'jenis (kategori)', 'jenis']);
                var validKat = ['Aset Pinjaman Pondok', 'Aset Islam Mart', 'Inventaris Islam Mart'].includes(rawKat) ? rawKat : 'Aset Islam Mart';

                var rawIM = getVal(['im', 'unit', 'unit toko', 'toko']);
                var validIM = (String(rawIM).toLowerCase().includes('banat')) ? 'Banat' : 'Banin';

                return {
                  nama_aset: getVal(['nama barang', 'nama_aset', 'nama aset', 'barang']) || 'Tanpa Nama',
                  merk: getVal(['merk', 'spesifikasi']) || '',
                  kategori: validKat,
                  im: validIM,
                  qty: parseInt(getVal(['stock', 'qty', 'stok', 'jumlah'])) || 1,
                  harga_beli: parseInt(getVal(['harga satuan', 'harga_beli', 'harga', 'modal'])) || 0,
                  kondisi: validKondisi,
                  tahun: String(getVal(['tahun', 'thn'])) || '',
                  no_account: String(getVal(['no account', 'no_account', 'no acc'])) || '',
                  keterangan: String(getVal(['ket', 'keterangan'])) || ''
                };
              });
              
              hideLoading();
              showLoading('Menyimpan ' + payloads.length + ' baris ke database...');
              
              const { error } = await supaClient.from('master_aset').insert(payloads);
              if (error) throw error;
              
              hideLoading();
              showToast('Berhasil import ' + payloads.length + ' data!', 'success');
              closeModal('asetImportModal');
              loadMasterAset(true);
            } catch (err) {
              hideLoading();
              showToast('Gagal import: ' + err.message, 'error');
            }
          };
          
          reader.onerror = function() {
            hideLoading();
            showToast('Gagal membaca file komputer.', 'error');
          };
          
          reader.readAsArrayBuffer(file);
        }
        
        // ==========================================
        // SISTEM AUDIT LOG (JEJAK DIGITAL CCTV)
        // ==========================================
        async function recordSystemLog(aksi, detail) {
          // Jika tidak ada user login (atau sistem error), abaikan agar aplikasi tidak macet
          if (!currentUser) return; 

          var payload = {
            username: currentUser.username,
            nama_pegawai: currentUser.nama,
            role: currentUser.role,
            unit_im: currentUser.im || 'Banin',
            aksi: aksi,
            detail: detail
          };

          try {
            // Fungsi ini berjalan diam-diam tanpa memunculkan 'loading' di layar
            await supaClient.from('system_logs').insert([payload]);
          } catch (err) {
            console.error('Gagal mencatat log CCTV:', err.message);
          }
        }

        // ==========================================
        // HALAMAN LOG AKTIVITAS (CCTV)
        // ==========================================
        window.isLogsLoaded = false;
        var cachedLogsList = [];

        async function loadSystemLogs(forceRefresh) {
          if (forceRefresh === false && window.isLogsLoaded) return;
          var tb = document.getElementById('logsTableBody');
          if (tb) tb.innerHTML = '<tr><td colspan="5" class="py-10 text-center text-rose-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin text-3xl mb-3 block"></i>Mengambil rekaman CCTV...</td></tr>';
          
          try {
            const { data, error } = await supaClient.from('system_logs').select('*').order('created_at', { ascending: false }).limit(300);
            if (error) throw error;
            cachedLogsList = data || [];
            window.isLogsLoaded = true;
            renderSystemLogsTable();
          } catch (err) {
            if (tb) tb.innerHTML = '<tr><td colspan="5" class="py-6 text-center text-red-500 font-bold">Koneksi gagal: ' + err.message + '</td></tr>';
          }
        }

        function renderSystemLogsTable() {
          var tb = document.getElementById('logsTableBody');
          if (!tb) return;
          var q = (document.getElementById('filterLogSearch').value || '').trim().toLowerCase();

          var filtered = cachedLogsList.filter(l => {
            if (!q) return true;
            return String(l.nama_pegawai).toLowerCase().includes(q) || String(l.aksi).toLowerCase().includes(q) || String(l.detail).toLowerCase().includes(q);
          });

          if (filtered.length === 0) {
            tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">Tidak ada rekaman yang sesuai.</td></tr>';
            return;
          }

          var html = '';
          filtered.forEach(l => {
            var tglObj = new Date(l.created_at);
            var waktu = tglObj.toLocaleDateString('id-ID', {day:'2-digit', month:'short', year:'numeric'}) + ' ' + tglObj.toLocaleTimeString('id-ID', {hour:'2-digit', minute:'2-digit'});
            
            var badgeAksi = 'bg-slate-100 text-slate-600';
            if(String(l.aksi).includes('HAPUS')) badgeAksi = 'bg-rose-100 text-rose-700';
            else if(String(l.aksi).includes('EDIT')) badgeAksi = 'bg-amber-100 text-amber-700';
            else if(String(l.aksi).includes('TAMBAH')) badgeAksi = 'bg-emerald-100 text-emerald-700';

            html += '<tr class="hover:bg-slate-50 transition border-b border-slate-100">' +
              '<td class="py-3 px-3 text-[10px] font-mono font-bold text-slate-500">' + waktu + '</td>' +
              '<td class="py-3 px-4 font-black text-slate-800">' + (l.nama_pegawai || l.username) + '<br><span class="text-[9px] text-slate-400 font-normal">' + (l.role || '') + '</span></td>' +
              '<td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">' + (l.unit_im || '-') + '</span></td>' +
              '<td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-black ' + badgeAksi + '">' + l.aksi + '</span></td>' +
              '<td class="py-3 px-4 text-[11px] font-medium text-slate-600 leading-snug">' + l.detail + '</td>' +
            '</tr>';
          });
          tb.innerHTML = html;
        }

        // ==========================================
        // MODUL STOCK OPNAME (SO) DIGITAL
        // ==========================================
        window.currentItemSO = null;

        // ==========================================
        // FUNGSI KAMERA SCANNER HP
        // ==========================================
        let html5QrcodeScannerSO = null;
        let isCameraOpen = false;

        function playBeepSO() {
          try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            var ctx = new AudioCtx();
            var osc = ctx.createOscillator();
            var gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = 1800; // Nada beep scanner kasir
            gain.gain.value = 0.25;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            setTimeout(() => { osc.stop(); ctx.close(); }, 110);
          } catch(e) {}
        }

        function bukaKameraSO() {
          document.getElementById('soCameraModal').style.display = 'flex';
          if (!html5QrcodeScannerSO) {
            html5QrcodeScannerSO = new Html5Qrcode("so-reader");
          }
          
          const config = { fps: 10, qrbox: { width: 250, height: 150 } };
          html5QrcodeScannerSO.start({ facingMode: "environment" }, config, (decodedText) => {
            playBeepSO(); // Bunyi beep saat barcode tertangkap
            tutupKameraSO();
            document.getElementById('soBarcode').value = decodedText;
            cariBarangSO({ key: 'Enter', preventDefault: () => {} });
          }).catch(err => {
            console.warn("Menunggu kamera fokus...", err);
          });
          isCameraOpen = true;
        }

        // ==========================================
        // PENCARIAN CERDAS (BARCODE & NAMA)
        // ==========================================
      function tutupKameraSO() {
          document.getElementById('soCameraModal').style.display = 'none';
          if (html5QrcodeScannerSO && isCameraOpen) {
            try {
              html5QrcodeScannerSO.stop().then(() => { isCameraOpen = false; }).catch(() => { isCameraOpen = false; });
            } catch(e) {
              isCameraOpen = false;
            }
          }
        }

        async function cariBarangSO(e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            var bc = document.getElementById('soBarcode').value.trim();
            var unitSO = document.getElementById('soUnitToko') ? document.getElementById('soUnitToko').value : 'Banin';
            if (!bc) return;
            
            showLoading('Mencari di Master ' + unitSO + '...');
            try {
              var cleanBc = bc.replace(/,/g, ' '); 
              
              // Ambil dulu barang yang cocok barcode/namanya dari master_barang
              const { data, error } = await supaClient
                .from('master_barang')
                .select('*')
                .or(`barcode.eq.${cleanBc},nama.ilike.%${cleanBc}%`)
                .limit(30); 
                
              hideLoading();
              
              if (error) throw error;
              if (!data || data.length === 0) throw new Error('Barang tidak ditemukan di Master!');

              // Filter Unit di JavaScript (kebal nama kolom: im / unit / toko / cabang & huruf besar/kecil)
              var filtered = data.filter(b => {
                var valUnit = String(b.im || b.unit || b.toko || b.unit_toko || b.cabang || '').toLowerCase();
                return valUnit.includes(unitSO.toLowerCase());
              });

              if (filtered.length === 0) {
                throw new Error('Barang tidak ada di Master ' + unitSO + '!');
              }
              
              if (filtered.length === 1 || filtered[0].barcode === bc) {
                pilihBarangUntukSO(filtered[0]);
              } else {
                tampilkanModalPilihBarangSO(filtered);
              }
              
            } catch(err) {
              hideLoading();
              console.error('Error Cari SO:', err);
              showToast(err.message || ('Barang tidak ada di Master ' + unitSO + '!'), 'error');
              document.getElementById('soNamaBarang').innerText = '-';
              window.currentItemSO = null;
              document.getElementById('soBarcode').value = '';
            }
          }
        }

        function tampilkanModalPilihBarangSO(data) {
          const list = document.getElementById('soPilihBarangList');
          list.innerHTML = '';
          data.forEach(b => {
            const div = document.createElement('div');
            div.className = 'p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-emerald-50 active:scale-95 transition';
            div.onclick = () => {
                pilihBarangUntukSO(b);
                document.getElementById('soPilihBarangModal').style.display = 'none';
            };
            var unitLabel = b.im || b.unit || b.toko || '-';
            div.innerHTML = `<div class="font-black text-sm text-slate-800">${b.nama}</div>
                              <div class="text-[10px] text-slate-500 font-mono">${b.barcode || 'Belum ada barcode'} • <span class="font-bold text-emerald-600">${unitLabel}</span></div>`;
            list.appendChild(div);
          });
          document.getElementById('soPilihBarangModal').style.display = 'flex';
        }

        function pilihBarangUntukSO(barang) {
          window.currentItemSO = barang;
          var unitLabel = barang.im || barang.unit || barang.toko || '-';
          document.getElementById('soNamaBarang').innerText = barang.nama + ' (' + unitLabel + ')';
          document.getElementById('soBarcode').value = barang.barcode || barang.nama; 
          document.getElementById('soFisik').value = '';
          document.getElementById('soFisik').focus();
        }

        async function simpanFisikSO(e) {
    e.preventDefault();
    if (!window.currentItemSO) return showToast('Scan barcode barang dulu!', 'error');

    var fisikBaru = Number(document.getElementById('soFisik').value) || 0;
    var unitSO = document.getElementById('soUnitToko') ? document.getElementById('soUnitToko').value : 'Banin';

    var keys = Object.keys(window.currentItemSO);
    var stokKey = keys.find(k => {
      var kl = k.toLowerCase();
      return (kl.includes('stok') || kl.includes('qty') || kl.includes('jumlah') || kl.includes('sisa')) && !kl.includes('min');
    });
    var komputer = Number(
      window.currentItemSO.qty ??
      window.currentItemSO.stok ??
      (stokKey ? window.currentItemSO[stokKey] : 0)
    ) || 0;

    var modalKey = keys.find(k => {
      var kl = k.toLowerCase();
      return (kl.includes('modal') || kl.includes('beli') || kl === 'hpp') && !kl.includes('jual');
    });
    var modal = Number(
      window.currentItemSO.harga_beli ??
      window.currentItemSO.harga_modal ??
      (modalKey ? window.currentItemSO[modalKey] : 0)
    ) || 0;

    showLoading('Menyimpan hitungan...');
    try {
      // 1. Cek apakah barcode INI di UNIT INI sudah ada di daftar Pending
      const { data: existing, error: errCek } = await supaClient
        .from('riwayat_so')
        .select('*')
        .eq('barcode', window.currentItemSO.barcode)
        .eq('unit_toko', unitSO)
        .eq('status', 'Pending')
        .limit(1);

      if (errCek) throw errCek;

      if (existing && existing.length > 0) {
        var dataLama = existing[0];
        var totalFisik = Number(dataLama.stok_fisik || 0) + fisikBaru;
        var selisihBaru = totalFisik - komputer;
        var kerugianBaru = selisihBaru * modal;

        var daftarPetugas = String(dataLama.petugas || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
        if (currentUser?.nama && !daftarPetugas.includes(currentUser.nama)) {
          daftarPetugas.push(currentUser.nama);
        }

        const { error: errUpd } = await supaClient
          .from('riwayat_so')
          .update({
            nama_barang: window.currentItemSO.nama,
            stok_komputer: komputer,
            harga_modal: modal,
            stok_fisik: totalFisik,
            selisih: selisihBaru,
            total_kerugian: kerugianBaru,
            petugas: daftarPetugas.join(', ')
          })
          .eq('id', dataLama.id);

        if (errUpd) throw errUpd;
        showToast('Ditambahkan ke ' + unitSO + '! Total fisik: ' + totalFisik, 'success');
      } else {
        var selisih = fisikBaru - komputer;
        var totalKerugian = selisih * modal;

        var payload = {
          tanggal: new Date().toISOString().split('T')[0],
          unit_toko: unitSO,
          barcode: window.currentItemSO.barcode,
          nama_barang: window.currentItemSO.nama,
          stok_komputer: komputer,
          stok_fisik: fisikBaru,
          selisih: selisih,
          harga_modal: modal,
          total_kerugian: totalKerugian,
          petugas: currentUser.nama,
          status: 'Pending'
        };

        const { error: errIns } = await supaClient.from('riwayat_so').insert([payload]);
        if (errIns) throw errIns;
        showToast('Tersimpan di ' + unitSO + '! Silakan lanjut scan.', 'success');
      }

      hideLoading();

      if (document.getElementById('soFilterUnit')) {
        document.getElementById('soFilterUnit').value = unitSO;
      }

      document.getElementById('soBarcode').value = '';
      document.getElementById('soNamaBarang').innerText = '-';
      document.getElementById('soFisik').value = '';
      window.currentItemSO = null;
      document.getElementById('soBarcode').focus();
      loadLaporanSO();
    } catch (err) {
      hideLoading();
      showToast('Gagal menyimpan: ' + err.message, 'error');
    }
  }


        // ==========================================
        // HAK AKSES MANAGER SO & SUB-TAB (ANTI-LAG)
        // ==========================================
        function isSoManager() {
          if (!currentUser || !currentUser.role) return false;
          var r = String(currentUser.role).toLowerCase();
          return r.includes('admin') || r.includes('kepala') || r.includes('gudang') || r.includes('kabid');
        }

        function switchSoSubTab(mode) {
          var tabScan = document.getElementById('soSubTabScan');
          var tabLap = document.getElementById('soSubTabLaporan');
          var btnScan = document.getElementById('btnSoSubScan');
          var btnLap = document.getElementById('btnSoSubLaporan');

          if (mode === 'scan') {
            if (tabScan) tabScan.style.display = 'block';
            if (tabLap) tabLap.style.display = 'none';
            if (btnScan) btnScan.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-emerald-600 text-white shadow-sm';
            if (btnLap) btnLap.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-600 hover:bg-slate-50';
          } else {
            if (tabScan) tabScan.style.display = 'none';
            if (tabLap) tabLap.style.display = 'block';
            if (btnLap) btnLap.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 bg-blue-600 text-white shadow-sm';
            if (btnScan) btnScan.className = 'py-2.5 px-3 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 text-slate-600 hover:bg-slate-50';
            loadLaporanSO();
          }
        }

        async function loadLaporanSO() {
    var isMgr = isSoManager();
    var filterStatus = document.getElementById('soFilterStatus') ? document.getElementById('soFilterStatus').value : 'Pending';
    var isPending = (filterStatus === 'Pending');

    var elSum = document.getElementById('soSummaryCards');
    var elSel = document.getElementById('soFilterSelisih');
    var elExc = document.getElementById('btnSoExcel');
    var elTer = document.getElementById('btnSoTerapkan');
    var elBel = document.getElementById('btnSoBelum');

    if (elSum) elSum.style.display = isMgr ? 'grid' : 'none';
    if (elSel) elSel.style.display = isMgr ? 'block' : 'none';
    if (elExc) elExc.style.display = isMgr ? 'flex' : 'none';
    if (elBel) elBel.style.display = (isMgr && isPending) ? 'flex' : 'none';
    // Tombol TERAPKAN otomatis disembunyikan saat membuka Arsip (Diterapkan)
    if (elTer) elTer.style.display = (isMgr && isPending) ? 'flex' : 'none';

    document.querySelectorAll('.so-mgr-col').forEach(el => {
      el.style.display = isMgr ? '' : 'none';
    });

    var tb = document.getElementById('soReportTableBody');
    var searchInput = document.getElementById('soSearchInput');
    var keyword = searchInput ? searchInput.value.trim().toLowerCase() : '';
    var filterUnit = document.getElementById('soFilterUnit') ? document.getElementById('soFilterUnit').value : 'Banin';
    var filterSelisih = (isMgr && document.getElementById('soFilterSelisih')) ? document.getElementById('soFilterSelisih').value : 'ALL';

    // Penanda urutan request agar pencarian cepat tidak tertimpa hasil lama
    var reqId = (window._soLoadSeq = (window._soLoadSeq || 0) + 1);

    if (tb) tb.innerHTML = '<tr><td colspan="8" class="py-10 text-center font-bold text-slate-500"><i class="fa-solid fa-circle-notch fa-spin text-2xl mb-2 block"></i>Memuat...</td></tr>';

    try {
      var allData = [];
      var seenIds = {};
      var from = 0;
      var step = 1000;
      var safetyMax = 10000;

      // Ambil seluruh baris bertahap (bebas batas 1.000 baris Supabase)
      while (from < safetyMax) {
        let query = supaClient
          .from('riwayat_so')
          .select('*')
          .eq('status', filterStatus)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false });

        if (filterUnit && filterUnit !== 'ALL') {
          query = query.eq('unit_toko', filterUnit);
        }
        if (keyword) {
          query = query.ilike('nama_barang', '%' + keyword + '%');
        }
        if (filterSelisih === 'MINUS') {
          query = query.lt('selisih', 0);
        } else if (filterSelisih === 'PLUS') {
          query = query.gt('selisih', 0);
        } else if (filterSelisih === 'KLOP') {
          query = query.eq('selisih', 0);
        }

        const { data: chunk, error } = await query.range(from, from + step - 1);
        if (reqId !== window._soLoadSeq) return;
        if (error) throw error;
        if (!chunk || chunk.length === 0) break;

        // Cegah baris ganda jika ada petugas baru input tepat saat halaman sedang ditarik
        chunk.forEach(r => {
          var rid = String(r.id);
          if (!seenIds[rid]) {
            seenIds[rid] = true;
            allData.push(r);
          }
        });

        if (tb) {
          tb.innerHTML = '<tr><td colspan="8" class="py-10 text-center font-bold text-slate-500"><i class="fa-solid fa-circle-notch fa-spin text-2xl mb-2 block"></i>Memuat... (' + allData.length.toLocaleString('id-ID') + ' barang)</td></tr>';
        }

        if (chunk.length < step) break;
        from += chunk.length;
      }

      if (reqId !== window._soLoadSeq) return;

      // Hitung ringkasan dari SELURUH barang yang berhasil dimuat
      var totalKurang = 0;
      var totalLebih = 0;
      allData.forEach(r => {
        var rugi = Number(r.total_kerugian) || 0;
        if (rugi < 0) totalKurang += rugi;
        else if (rugi > 0) totalLebih += rugi;
      });

      if (document.getElementById('soSumTotalItem')) {
        document.getElementById('soSumTotalItem').innerText = allData.length.toLocaleString('id-ID') + ' Barang';
      }
      if (document.getElementById('soSumTotalKurang')) {
        document.getElementById('soSumTotalKurang').innerText = 'Rp ' + Number(totalKurang.toFixed(2)).toLocaleString('id-ID');
      }
      if (document.getElementById('soSumTotalLebih')) {
        document.getElementById('soSumTotalLebih').innerText = '+Rp ' + Number(totalLebih.toFixed(2)).toLocaleString('id-ID');
      }

      window._lastLaporanSOData = allData;
      window._lastLaporanSOMeta = { isMgr: isMgr, isPending: isPending, filterStatus: filterStatus };

      renderTabelLaporanSO(false);
    } catch (err) {
      if (reqId !== window._soLoadSeq) return;
      if (tb) tb.innerHTML = '<tr><td colspan="8" class="py-6 text-center text-red-500">Gagal: ' + err.message + '</td></tr>';
    }
  }

  function renderTabelLaporanSO(showAll) {
    var tb = document.getElementById('soReportTableBody');
    if (!tb) return;

    var data = window._lastLaporanSOData || [];
    var meta = window._lastLaporanSOMeta || {};
    var isMgr = !!meta.isMgr;
    var isPending = !!meta.isPending;
    var filterStatus = meta.filterStatus || 'Pending';

    if (data.length === 0) {
      tb.innerHTML = '<tr><td colspan="8" class="py-8 text-center text-slate-400">Belum ada data SO (' + filterStatus + ').</td></tr>';
      return;
    }

    // Tampilkan 500 baris pertama dulu agar ringan di HP; total di atas tetap menghitung semua data
    var limit = showAll ? data.length : 500;
    var slice = data.slice(0, limit);

    var html = '';
    slice.forEach((r, i) => {
      var colorSelisih = 'text-slate-600';
      if (r.selisih < 0) colorSelisih = 'text-rose-600';
      else if (r.selisih > 0) colorSelisih = 'text-emerald-600';

      var aksiHtml = '';
      if (isMgr) {
        if (isPending) {
          aksiHtml = '<td class="py-3 px-3 text-center"><div class="flex items-center justify-center gap-1.5">' +
            '<button onclick="editSO(\'' + r.id + '\', \'' + r.stok_komputer + '\', \'' + r.harga_modal + '\', \'' + r.stok_fisik + '\')" class="w-7 h-7 rounded bg-amber-100 text-amber-600 hover:bg-amber-200 flex items-center justify-center transition" title="Edit Fisik"><i class="fa-solid fa-pen text-[10px]"></i></button>' +
            '<button onclick="hapusSO(\'' + r.id + '\')" class="w-7 h-7 rounded bg-rose-100 text-rose-600 hover:bg-rose-200 flex items-center justify-center transition" title="Hapus Data"><i class="fa-solid fa-trash text-[10px]"></i></button>' +
            '</div></td>';
        } else {
          aksiHtml = '<td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">Arsip</span></td>';
        }
      }

      html += '<tr class="hover:bg-slate-50 border-b border-slate-100 transition">' +
        '<td class="py-3 px-3 text-center font-bold text-slate-400">' + (i + 1) + '</td>' +
        '<td class="py-3 px-3"><span class="font-bold text-slate-700">' + r.petugas + '</span><br><span class="text-[9px] text-slate-400">' + r.tanggal + ' • ' + (r.unit_toko || '-') + '</span></td>' +
        '<td class="py-3 px-4"><div class="font-black text-slate-800">' + r.nama_barang + '</div><div class="text-[10px] font-mono text-slate-500">' + r.barcode + '</div></td>' +
        (isMgr ? '<td class="py-3 px-3 text-center font-bold text-slate-600">' + r.stok_komputer + '</td>' : '') +
        '<td class="py-3 px-3 text-center font-black text-blue-600 bg-blue-50/50">' + r.stok_fisik + '</td>' +
        (isMgr ? '<td class="py-3 px-3 text-center font-black ' + colorSelisih + '">' + (r.selisih > 0 ? '+' : '') + r.selisih + '</td>' : '') +
        (isMgr ? '<td class="py-3 px-3 text-right font-black ' + colorSelisih + '">Rp ' + Number(r.total_kerugian).toLocaleString('id-ID') + '</td>' : '') +
        aksiHtml +
      '</tr>';
    });

    if (!showAll && data.length > limit) {
      html += '<tr><td colspan="8" class="py-4 px-3 text-center bg-slate-50">' +
        '<button type="button" onclick="renderTabelLaporanSO(true)" class="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition">' +
        'Menampilkan 500 dari ' + data.length.toLocaleString('id-ID') + ' barang — Klik untuk tampilkan semua</button>' +
        '</td></tr>';
    }

    tb.innerHTML = html;
  }


              async function exportExcelSO() {
        showLoading('Menyiapkan Excel...');
        try {
          var filterUnit = document.getElementById('soFilterUnit') ? document.getElementById('soFilterUnit').value : 'ALL';
          var filterSelisih = document.getElementById('soFilterSelisih') ? document.getElementById('soFilterSelisih').value : 'ALL';
          var filterStatus = document.getElementById('soFilterStatus') ? document.getElementById('soFilterStatus').value : 'Pending';

          // Tarik seluruh data bertahap (bebas batas 1.000 baris Supabase)
          var allData = [];
          var seenIds = {};
          var from = 0;
          var step = 1000;

          while (true) {
            let query = supaClient
              .from('riwayat_so')
              .select('*')
              .eq('status', filterStatus)
              .order('created_at', { ascending: false })
              .order('id', { ascending: false });

            if (filterUnit && filterUnit !== 'ALL') query = query.eq('unit_toko', filterUnit);
            if (filterSelisih === 'MINUS') query = query.lt('selisih', 0);
            else if (filterSelisih === 'PLUS') query = query.gt('selisih', 0);
            else if (filterSelisih === 'KLOP') query = query.eq('selisih', 0);

            const { data: chunk, error } = await query.range(from, from + step - 1);
            if (error) throw error;
            if (!chunk || chunk.length === 0) break;

            chunk.forEach(r => {
              var rid = String(r.id);
              if (!seenIds[rid]) {
                seenIds[rid] = true;
                allData.push(r);
              }
            });

            showLoading('Menyiapkan Excel... (' + allData.length.toLocaleString('id-ID') + ' barang)');
            if (chunk.length < step) break;
            from += chunk.length;
          }

          hideLoading();
          if (allData.length === 0) return showToast('Tidak ada data untuk di-export!', 'error');

          var rows = allData.map((r, index) => ({
            'No': index + 1,
            'Tanggal': r.tanggal || '-',
            'Status': r.status || '-',
            'Unit': r.unit_toko || '-',
            'Petugas': r.petugas || '-',
            'Barcode': String(r.barcode || ''),
            'Nama Barang': r.nama_barang || '-',
            'Stok Komputer': Number(r.stok_komputer) || 0,
            'Stok Fisik': Number(r.stok_fisik) || 0,
            'Selisih': Number(r.selisih) || 0,
            'Harga Modal': Number(r.harga_modal) || 0,
            'Total Selisih (Rp)': Number(r.total_kerugian) || 0
          }));

          var ws = XLSX.utils.json_to_sheet(rows);
          ws['!cols'] = [
            { wch: 5 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 25 },
            { wch: 18 }, { wch: 35 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 18 }
          ];

          var wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, "Laporan SO");

          var labelUnit = filterUnit === 'ALL' ? 'SemuaUnit' : filterUnit;
          var fileName = `Laporan_SO_${filterStatus}_${labelUnit}_${new Date().toISOString().split('T')[0]}.xlsx`;
          XLSX.writeFile(wb, fileName);
        } catch (err) {
          hideLoading();
          showToast('Gagal export: ' + err.message, 'error');
        }
      }

        // ==========================================
        // CEK DAFTAR BARANG YANG BELUM DI-SO
        // ==========================================
        window.soBelumListCache = [];

              async function bukaModalBelumSO() {
        var filterUnit = document.getElementById('soFilterUnit') ? document.getElementById('soFilterUnit').value : 'Banin';
        if (filterUnit === 'ALL') {
          return showToast('Pilih unit spesifik dulu (Khusus Banin atau Khusus Banat)!', 'error');
        }

        document.getElementById('soBelumUnitLabel').innerText = filterUnit;
        document.getElementById('soBelumSearch').value = '';
        document.getElementById('soBelumSOList').innerHTML = '<p class="text-center text-xs text-slate-400 py-8"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Membandingkan dengan Master Barang...</p>';
        document.getElementById('soBelumSOModal').style.display = 'flex';
        pasangTombolImportBelumSO();


        try {
          var limit = 1000;

          // 1. Ambil SELURUH master barang khusus unit ini (bypass limit 1000 + urutan stabil by id)
          let masterUnit = [];
          let start = 0;
          while (true) {
            const { data: batch, error: errM } = await supaClient
              .from('master_barang')
              .select('id, barcode, nama, kategori, qty, harga_beli, im')
              .ilike('im', `%${filterUnit}%`)
              .order('id', { ascending: true })
              .range(start, start + limit - 1);
            if (errM) throw errM;

            masterUnit = masterUnit.concat(batch || []);
            if (!batch || batch.length < limit) break;
            start += limit;
          }

          // 2. Ambil SELURUH daftar yang SUDAH di-SO (Pending) di unit ini (bypass limit 1000!)
          let sudahSO = [];
          let startSO = 0;
          while (true) {
            const { data: batchSO, error: errS } = await supaClient
              .from('riwayat_so')
              .select('id, barcode, nama_barang')
              .eq('status', 'Pending')
              .eq('unit_toko', filterUnit)
              .order('id', { ascending: true })
              .range(startSO, startSO + limit - 1);
            if (errS) throw errS;

            sudahSO = sudahSO.concat(batchSO || []);
            if (!batchSO || batchSO.length < limit) break;
            startSO += limit;
          }

          var setSudahBc = new Set();
          var setSudahNama = new Set();
          sudahSO.forEach(x => {
            var bc = String(x.barcode || '').trim().toLowerCase();
            var nm = String(x.nama_barang || '').trim().toLowerCase();
            if (bc) setSudahBc.add(bc);
            if (nm) setSudahNama.add(nm);
          });

          // 3. Saring barang yang BELUM ada di riwayat_so
          window.soBelumListCache = masterUnit.filter(b => {
            var bc = String(b.barcode || '').trim().toLowerCase();
            if (bc) return !setSudahBc.has(bc);
            var nm = String(b.nama || '').trim().toLowerCase();
            return !setSudahNama.has(nm);
          });

          var totalMaster = masterUnit.length;
          var totalSudah = totalMaster - window.soBelumListCache.length;
          var persen = totalMaster > 0 ? Math.round((totalSudah / totalMaster) * 100) : 0;

          document.getElementById('soBelumProgressText').innerText =
            `Progress: ${totalSudah} / ${totalMaster} barang sudah di-SO (${persen}%) • Sisa ${window.soBelumListCache.length} belum dihitung`;
          document.getElementById('soBelumProgressBar').style.width = persen + '%';

          renderListBelumSO();
        } catch (err) {
          document.getElementById('soBelumSOList').innerHTML = '<p class="text-center text-xs text-rose-500 py-8">Gagal memuat: ' + err.message + '</p>';
        }
      }


        function renderListBelumSO() {
          var container = document.getElementById('soBelumSOList');
          var q = (document.getElementById('soBelumSearch').value || '').trim().toLowerCase();
          var filtered = window.soBelumListCache.filter(b =>
            String(b.nama || '').toLowerCase().includes(q) || String(b.barcode || '').toLowerCase().includes(q)
          );

          if (filtered.length === 0) {
            container.innerHTML = '<p class="text-center text-xs text-emerald-600 font-bold py-8">Semua barang sudah di-SO / Tidak ditemukan.</p>';
            return;
          }

          // Tampilkan maksimal 100 baris di layar agar HP tetap ringan (Export Excel tetap semua)
          var sliced = filtered.slice(0, 100);
          container.innerHTML = '';

          sliced.forEach(b => {
            var keys = Object.keys(b);
            var stokKey = keys.find(k => k.toLowerCase().includes('stok') || k.toLowerCase().includes('qty') || k.toLowerCase().includes('jumlah') || k.toLowerCase().includes('sisa'));
            var stokKomp = stokKey ? Number(b[stokKey]) : 0;

            var div = document.createElement('div');
            div.className = 'p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2 hover:border-amber-400 transition';
            div.innerHTML = `
              <div class="min-w-0">
                <div class="font-black text-xs text-slate-800 truncate">${b.nama || '-'}</div>
                <div class="text-[10px] font-mono text-slate-500">${b.barcode || 'Tanpa barcode'} • Stok Komp: <b class="text-slate-700">${stokKomp}</b></div>
              </div>
              <button type="button" class="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-[10px] font-black shrink-0">
                Hitung →
              </button>
            `;
            div.querySelector('button').onclick = () => {
              var unitAktif = document.getElementById('soFilterUnit').value;
              if (document.getElementById('soUnitToko')) document.getElementById('soUnitToko').value = unitAktif;
              document.getElementById('soBelumSOModal').style.display = 'none';
              switchSoSubTab('scan');
              pilihBarangUntukSO(b);
            };
            container.appendChild(div);
          });

          if (filtered.length > 100) {
            var info = document.createElement('p');
            info.className = 'text-center text-[10px] text-slate-400 py-2';
            info.innerText = `Menampilkan 100 dari ${filtered.length} barang. Gunakan kotak pencarian atau Export Excel untuk melihat semuanya.`;
            container.appendChild(info);
          }
        }

              function pasangTombolImportBelumSO() {
        var modal = document.getElementById('soBelumSOModal');
        if (!modal || document.getElementById('btnImportBelumSO')) return;

        var btnExcel = modal.querySelector('button[onclick*="exportExcelBelumSO"]');
        if (!btnExcel || !btnExcel.parentNode) return;

        var fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.id = 'soImportBelumInput';
        fileInput.accept = '.xlsx,.xls,.csv';
        fileInput.style.display = 'none';
        fileInput.onchange = prosesImportExcelBelumSO;

        var btnImport = document.createElement('button');
        btnImport.type = 'button';
        btnImport.id = 'btnImportBelumSO';
        btnImport.onclick = function () { fileInput.click(); };
        btnImport.className = 'px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm shrink-0 active:scale-95 transition';
        btnImport.innerHTML = '<i class="fa-solid fa-file-import"></i> <span>Import SO</span>';

        btnExcel.parentNode.appendChild(fileInput);
        btnExcel.parentNode.appendChild(btnImport);
      }

      function exportExcelBelumSO() {
        if (!window.soBelumListCache || window.soBelumListCache.length === 0) {
          return showToast('Tidak ada barang tersisa!', 'info');
        }
        var unit = document.getElementById('soFilterUnit').value;

        // Urutkan per Kategori lalu Nama Barang agar mudah dicek saat dicetak
        var sorted = [...window.soBelumListCache].sort((a, b) => {
          var kA = String(a.kategori || 'ZZZ').localeCompare(String(b.kategori || 'ZZZ'));
          return kA !== 0 ? kA : String(a.nama || '').localeCompare(String(b.nama || ''));
        });

        var rows = sorted.map((b, i) => ({
          'No': i + 1,
          'Unit': unit,
          'Barcode': String(b.barcode || ''),
          'Nama Barang': b.nama || '-',
          'Kategori': b.kategori || '-',
          'Stok Komputer': Number(b.qty) || 0,
          'Stok Fisik': '' // Kosongkan: isi angka (termasuk 0) untuk barang yang dicek, biarkan kosong jika belum dicek
        }));

        var ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
          { wch: 5 }, { wch: 10 }, { wch: 18 }, { wch: 38 },
          { wch: 16 }, { wch: 14 }, { wch: 14 }
        ];
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Belum Di-SO');
        XLSX.writeFile(wb, `Belum_SO_${unit}_${new Date().toISOString().split('T')[0]}.xlsx`);
        showToast('Excel siap cetak terunduh! Isi kolom "Stok Fisik" lalu klik Import SO.', 'success');
      }

      async function prosesImportExcelBelumSO(e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;

        var filterUnit = document.getElementById('soFilterUnit') ? document.getElementById('soFilterUnit').value : 'Banin';
        if (!filterUnit || filterUnit === 'ALL') {
          e.target.value = '';
          return showToast('Pilih unit spesifik dulu (Banin / Banat)!', 'error');
        }

        showLoading('Membaca file Excel SO...');
        try {
          var buf = await file.arrayBuffer();
          var wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
          var rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });

          if (!rawRows || rawRows.length === 0) {
            throw new Error('File Excel kosong.');
          }

          // Helper ambil kolom kebal huruf besar/kecil & spasi
          var getCol = function (obj, candidates) {
            var keys = Object.keys(obj);
            for (var c = 0; c < candidates.length; c++) {
              var found = keys.find(k => k.toLowerCase().trim() === candidates[c]);
              if (found !== undefined) return obj[found];
            }
            return '';
          };

          // Ambil hanya baris yang kolom Stok Fisik-nya DIISI (termasuk 0)
          var filledRows = [];
          var skippedEmpty = 0;
          rawRows.forEach(r => {
            var fisikRaw = getCol(r, ['stok fisik', 'fisik', 'stok_fisik', 'qty fisik', 'fisik (rak)']);
            var fisikStr = String(fisikRaw).trim();
            if (fisikStr === '') {
              skippedEmpty++;
              return;
            }
            var fisikNum = Number(fisikStr.replace(/,/g, '.'));
            if (isNaN(fisikNum) || fisikNum < 0) return;

            var bc = String(getCol(r, ['barcode', 'kode', 'sku']) || '').trim();
            var nm = String(getCol(r, ['nama barang', 'nama_barang', 'nama']) || '').trim();
            if (!bc && !nm) return;

            filledRows.push({ barcode: bc, nama: nm, fisik: fisikNum });
          });

          if (filledRows.length === 0) {
            hideLoading();
            e.target.value = '';
            return showToast('Tidak ada angka di kolom "Stok Fisik". Isi minimal 1 baris dulu.', 'info');
          }

          showLoading('Mencocokkan ' + filledRows.length + ' baris dengan Master ' + filterUnit + '...');

          // Tarik Master Barang & riwayat_so Pending terbaru (bebas limit 1.000 baris)
          var limit = 1000;
          var masterList = [];
          var start = 0;
          while (true) {
            const { data: chunk, error } = await supaClient
              .from('master_barang')
              .select('id, barcode, nama, qty, harga_beli, im')
              .ilike('im', `%${filterUnit}%`)
              .order('id', { ascending: true })
              .range(start, start + limit - 1);
            if (error) throw error;
            masterList = masterList.concat(chunk || []);
            if (!chunk || chunk.length < limit) break;
            start += limit;
          }

          var pendingList = [];
          var startP = 0;
          while (true) {
            const { data: chunkP, error: errP } = await supaClient
              .from('riwayat_so')
              .select('id, barcode, nama_barang')
              .eq('status', 'Pending')
              .eq('unit_toko', filterUnit)
              .order('id', { ascending: true })
              .range(startP, startP + limit - 1);
            if (errP) throw errP;
            pendingList = pendingList.concat(chunkP || []);
            if (!chunkP || chunkP.length < limit) break;
            startP += limit;
          }

          var mbByBc = {};
          var mbByNama = {};
          masterList.forEach(m => {
            var bcKey = String(m.barcode || '').trim().toLowerCase();
            var nmKey = String(m.nama || '').trim().toLowerCase();
            if (bcKey && !mbByBc[bcKey]) mbByBc[bcKey] = m;
            if (nmKey && !mbByNama[nmKey]) mbByNama[nmKey] = m;
          });

          var setPendingBc = new Set();
          var setPendingNama = new Set();
          pendingList.forEach(p => {
            var bcKey = String(p.barcode || '').trim().toLowerCase();
            var nmKey = String(p.nama_barang || '').trim().toLowerCase();
            if (bcKey) setPendingBc.add(bcKey);
            if (nmKey) setPendingNama.add(nmKey);
          });

          var todayStr = new Date().toISOString().split('T')[0];
          var petugasNama = (currentUser && currentUser.nama ? currentUser.nama : 'Admin') + ' (Excel)';
          var toInsert = [];
          var skippedPending = 0;
          var skippedNotFound = 0;
          var seenInFile = new Set();

          filledRows.forEach(row => {
            var bcKey = row.barcode.toLowerCase();
            var nmKey = row.nama.toLowerCase();
            var mb = (bcKey && mbByBc[bcKey]) ? mbByBc[bcKey] : mbByNama[nmKey];
            if (!mb) {
              skippedNotFound++;
              return;
            }

            var realBc = String(mb.barcode || '').trim();
            var realBcKey = realBc.toLowerCase();
            var realNmKey = String(mb.nama || '').trim().toLowerCase();
            var dedupKey = realBcKey || realNmKey;

            // Lewati jika sudah ada di Pending (mencegah dobel dengan scan petugas lain) atau dobel di file
            if ((realBcKey && setPendingBc.has(realBcKey)) || (!realBcKey && setPendingNama.has(realNmKey)) || seenInFile.has(dedupKey)) {
              skippedPending++;
              return;
            }
            seenInFile.add(dedupKey);

            var komputer = Number(mb.qty) || 0;
            var modal = Number(mb.harga_beli) || 0;
            var selisih = row.fisik - komputer;
            var kerugian = selisih * modal;

            toInsert.push({
              tanggal: todayStr,
              unit_toko: filterUnit,
              barcode: realBc,
              nama_barang: mb.nama,
              stok_komputer: komputer,
              stok_fisik: row.fisik,
              selisih: selisih,
              harga_modal: modal,
              total_kerugian: kerugian,
              petugas: petugasNama,
              status: 'Pending'
            });
          });

          hideLoading();
          if (toInsert.length === 0) {
            e.target.value = '';
            return showToast('Tidak ada data baru untuk diimport (' + skippedPending + ' sudah di-SO, ' + skippedNotFound + ' tidak cocok Master).', 'info');
          }

          var konfirm = confirm(
            'Import massal hasil SO untuk unit ' + filterUnit + '?\n\n' +
            '• Siap dimasukkan: ' + toInsert.length + ' barang\n' +
            '• Baris kosong (dilewati): ' + skippedEmpty + '\n' +
            '• Sudah ada di Pending (dilewati agar tidak dobel): ' + skippedPending + '\n' +
            (skippedNotFound > 0 ? '• Tidak ketemu di Master: ' + skippedNotFound + '\n' : '')
          );
          if (!konfirm) {
            e.target.value = '';
            return;
          }

          // Kirim ke Supabase bertahap per 200 baris
          var BATCH = 200;
          for (var i = 0; i < toInsert.length; i += BATCH) {
            var slice = toInsert.slice(i, i + BATCH);
            showLoading('Menyimpan ke SO (' + Math.min(i + BATCH, toInsert.length) + ' / ' + toInsert.length + ' barang)...');
            const { error: errIns } = await supaClient.from('riwayat_so').insert(slice);
            if (errIns) throw errIns;
          }

          hideLoading();
          e.target.value = '';
          showToast('Berhasil import ' + toInsert.length + ' barang ke hasil SO ' + filterUnit + '!', 'success');
          loadLaporanSO();
          bukaModalBelumSO();
        } catch (err) {
          hideLoading();
          e.target.value = '';
          showToast('Gagal import Excel SO: ' + err.message, 'error');
        }
      }


        // ==========================================
        // TERAPKAN KE MASTER (AMAN PER UNIT)
        // ==========================================
              async function terapkanHasilSO() {
        if (!isSoManager()) return showToast('Hanya Kepala Gudang / Admin yang dapat menerapkan SO!', 'error');

        var filterUnit = document.getElementById('soFilterUnit') ? document.getElementById('soFilterUnit').value : 'ALL';
        if (filterUnit === 'ALL') {
          return showToast('Pilih unit spesifik dulu (Khusus Banin atau Khusus Banat) sebelum klik TERAPKAN!', 'error');
        }

        if (!confirm('Yakin menerapkan seluruh hasil SO Pending untuk unit ' + filterUnit + ' ke Master Barang?\nStok di Master Barang ' + filterUnit + ' akan langsung diubah mengikuti Stok Fisik.')) return;

        showLoading('Mengambil seluruh data SO Pending ' + filterUnit + '...');
        try {
          // Tarik seluruh data Pending tanpa terpotong batas 1.000 baris
          let listSO = [];
          let start = 0;
          let limit = 1000;
          while (true) {
            const { data: chunk, error } = await supaClient
              .from('riwayat_so')
              .select('*')
              .eq('status', 'Pending')
              .eq('unit_toko', filterUnit)
              .order('id', { ascending: true })
              .range(start, start + limit - 1);

            if (error) throw error;
            listSO = listSO.concat(chunk || []);
            if (!chunk || chunk.length < limit) break;
            start += limit;
          }

          if (listSO.length === 0) {
            hideLoading();
            return showToast('Tidak ada data Pending untuk ' + filterUnit + '.', 'error');
          }

          // Proses per 10 barang paralel agar cepat & tetap aman untuk ribuan SKU
          var BATCH = 10;
          var done = 0;

          for (var i = 0; i < listSO.length; i += BATCH) {
            var slice = listSO.slice(i, i + BATCH);
            await Promise.all(slice.map(async function (item) {
              const { error: errMb } = await supaClient
                .from('master_barang')
                .update({ qty: Number(item.stok_fisik) })
                .eq('barcode', item.barcode)
                .eq('im', filterUnit);
              if (errMb) throw errMb;

              const { error: errSo } = await supaClient
                .from('riwayat_so')
                .update({ status: 'Diterapkan' })
                .eq('id', item.id);
              if (errSo) throw errSo;

              if (typeof catatKartuStok === 'function') {
                await catatKartuStok({
                  unit_toko: filterUnit,
                  barcode: item.barcode,
                  nama_barang: item.nama_barang,
                  jenis_mutasi: 'STOCK OPNAME',
                  qty_perubahan: Number(item.selisih),
                  stok_akhir: Number(item.stok_fisik),
                  referensi: 'SO-' + item.tanggal
                });
              }
            }));

            done += slice.length;
            showLoading('Menerapkan stok ' + filterUnit + ' (' + done + ' / ' + listSO.length + ' barang)...');
          }

          hideLoading();
          showToast('Berhasil! ' + listSO.length + ' barang di ' + filterUnit + ' telah diperbarui.', 'success');
          loadLaporanSO();
        } catch (err) {
          hideLoading();
          showToast('Gagal menerapkan: ' + err.message, 'error');
        }
      }


        // ==========================================
        // FITUR AKSI & EXCEL SO
        // ==========================================
        async function hapusSO(id) {
          if (!confirm('Yakin ingin menghapus hitungan SO ini?')) return;
          showLoading('Menghapus...');
          try {
            const { error } = await supaClient.from('riwayat_so').delete().eq('id', id);
            hideLoading();
            if (error) throw error;
            showToast('Data berhasil dihapus', 'success');
            loadLaporanSO();
          } catch (err) {
            hideLoading();
            showToast('Gagal menghapus: ' + err.message, 'error');
          }
        }

        async function editSO(id, komputer, modal, fisikLama) {
          var fisikBaru = prompt("Masukkan jumlah FISIK RAK yang baru:", fisikLama);
          if (fisikBaru === null || fisikBaru.trim() === '') return;
          
          fisikBaru = Number(fisikBaru);
          var komp = Number(komputer);
          var hModal = Number(modal);
          
          // Komputer otomatis menghitung ulang selisih & kerugian jika fisik diubah
          var selisih = fisikBaru - komp;
          var kerugian = selisih * hModal;
          
          showLoading('Mengubah data...');
          try {
            const { error } = await supaClient.from('riwayat_so').update({
              stok_fisik: fisikBaru,
              selisih: selisih,
              total_kerugian: kerugian
            }).eq('id', id);
            
            hideLoading();
            if (error) throw error;
            showToast('Fisik SO berhasil diperbarui', 'success');
            loadLaporanSO();
          } catch (err) {
            hideLoading();
            showToast('Gagal mengubah: ' + err.message, 'error');
          }
        }

        // ==========================================
        // MENU "LAINNYA" OTOMATIS UNTUK NAVIGASI HP
        // ==========================================
        function updateMobileMoreMenu() {
          var container = document.getElementById('bottomNavMenuList');
          var btnMore = document.getElementById('btnNavBtmLainnya');
          if (!container || !btnMore) return;

          var allBtns = Array.from(container.querySelectorAll('button')).filter(b => b.id !== 'btnNavBtmLainnya');
          allBtns.forEach(b => b.classList.remove('mobile-overflow-hidden'));

          var visibleBtns = allBtns.filter(b => b.style.display !== 'none');
          var maxMobileButtons = 4; // Maksimal 4 tombol utama di HP (+ Lainnya + Isi Form)

          if (visibleBtns.length > maxMobileButtons) {
            visibleBtns.slice(maxMobileButtons).forEach(b => b.classList.add('mobile-overflow-hidden'));
            btnMore.style.display = 'flex';
          } else {
            btnMore.style.display = 'none';
          }
        }

        function openMobileMoreMenu() {
          var container = document.getElementById('bottomNavMenuList');
          var grid = document.getElementById('mobileMoreMenuGrid');
          if (!container || !grid) return;

          var hiddenBtns = Array.from(container.querySelectorAll('button.mobile-overflow-hidden'));
          grid.innerHTML = '';

          hiddenBtns.forEach(origBtn => {
            var iconEl = origBtn.querySelector('i');
            var spanEl = origBtn.querySelector('span');
            var iconClass = iconEl ? iconEl.className.replace(/text-\[.*?\]|sm:text-\w+/g, '') : 'fa-solid fa-circle';
            var labelText = spanEl ? spanEl.innerText : 'Menu';

            var card = document.createElement('button');
            card.type = 'button';
            card.className = 'p-3.5 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-2xl flex flex-col items-center justify-center gap-2 active:scale-95 transition';
            card.innerHTML = `<i class="${iconClass} text-xl text-emerald-700"></i><span class="text-[11px] font-black text-slate-700 text-center leading-tight">${labelText}</span>`;
            card.onclick = function() {
          closeModal('mobileMoreMenuModal');
          if (typeof origBtn.onclick === 'function') {
            origBtn.onclick();
          } else {
            origBtn.click();
          }
        };
            grid.appendChild(card);
          });

          openModal('mobileMoreMenuModal');
        }

        // ==========================================
    // KARTU STOK (AUDIT TRAIL) & RADAR EXPIRED
    // ==========================================
    async function catatKartuStok(data) {
      try {
        await supaClient.from('kartu_stok').insert([{
          unit_toko: data.unit_toko || 'Banin',
          barcode: data.barcode || '',
          nama_barang: data.nama_barang || '-',
          jenis_mutasi: data.jenis_mutasi || 'LAINNYA',
          qty_perubahan: Number(data.qty_perubahan) || 0,
          stok_akhir: Number(data.stok_akhir) || 0,
          referensi: data.referensi || '-',
          expired_date: data.expired_date || null,
          petugas: (currentUser && currentUser.nama) ? currentUser.nama : 'Sistem'
        }]);
      } catch (err) {
        console.error('Gagal catat kartu stok:', err.message);
      }
    }

    async function bukaKartuStok(barcode, nama, unit) {
      document.getElementById('kartuStokSubtitle').innerText = nama + ' (' + (barcode || 'Tanpa Barcode') + ') • IM ' + unit;
      var tb = document.getElementById('kartuStokTableBody');
      tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-indigo-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Memuat riwayat mutasi...</td></tr>';
      openModal('kartuStokModal');

      try {
        let q = supaClient.from('kartu_stok').select('*').eq('unit_toko', unit).order('created_at', { ascending: false }).limit(50);
        if (barcode && barcode !== '-') q = q.eq('barcode', barcode);
        else q = q.eq('nama_barang', nama);

        const { data, error } = await q;
        if (error) throw error;
        if (!data || data.length === 0) {
          tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">Belum ada riwayat mutasi tercatat untuk barang ini.</td></tr>';
          return;
        }

        tb.innerHTML = data.map(r => {
          var d = new Date(r.created_at);
          var tgl = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
          var isPlus = Number(r.qty_perubahan) >= 0;
          var badgeJenis = r.jenis_mutasi === 'PEMBELIAN' ? 'bg-blue-100 text-blue-700' : (r.jenis_mutasi === 'PENJUALAN' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800');
          return `<tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3 font-mono text-[10px] text-slate-500">${tgl}</td>
            <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded text-[10px] font-black ${badgeJenis}">${r.jenis_mutasi}</span></td>
            <td class="py-2.5 px-3 text-center font-black ${isPlus ? 'text-emerald-600' : 'text-rose-600'}">${isPlus ? '+' : ''}${r.qty_perubahan}</td>
            <td class="py-2.5 px-3 text-center font-black text-slate-800">${r.stok_akhir}</td>
            <td class="py-2.5 px-3"><div class="font-bold text-slate-700">${r.referensi || '-'}</div><div class="text-[10px] text-slate-400">${r.petugas || '-'}</div></td>
          </tr>`;
        }).join('');
      } catch (err) {
        tb.innerHTML = '<tr><td colspan="5" class="py-6 text-center text-rose-500">Gagal memuat: ' + err.message + '</td></tr>';
      }
    }

    async function bukaRadarExpired() {
      var tb = document.getElementById('radarExpiredTableBody');
      tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-orange-500 font-bold"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Memindai tanggal kedaluwarsa...</td></tr>';
      openModal('radarExpiredModal');

      try {
        var batas = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const { data, error } = await supaClient
          .from('kartu_stok')
          .select('*')
          .not('expired_date', 'is', null)
          .lte('expired_date', batas)
          .order('expired_date', { ascending: true })
          .limit(100);

        if (error) throw error;
        if (!data || data.length === 0) {
          tb.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-emerald-600 font-bold">Aman! Tidak ada barang yang mendekati expired dalam 60 hari.</td></tr>';
          return;
        }

        var now = new Date(); now.setHours(0, 0, 0, 0);
        tb.innerHTML = data.map(r => {
          var exp = new Date(r.expired_date + 'T00:00:00');
          var diffDays = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));
          var badge = diffDays <= 0
            ? '<span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">EXPIRED</span>'
            : (diffDays <= 30
              ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black">${diffDays} hari lagi</span>`
              : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">${diffDays} hari lagi</span>`);

          return `<tr class="hover:bg-orange-50/40">
            <td class="py-2.5 px-3 font-mono font-bold text-slate-800">${r.expired_date}</td>
            <td class="py-2.5 px-3 text-center">${badge}</td>
            <td class="py-2.5 px-3"><div class="font-black text-slate-800">${r.nama_barang}</div><div class="text-[10px] text-slate-400">IM ${r.unit_toko} • ${r.barcode || '-'}</div></td>
            <td class="py-2.5 px-3 text-center font-black text-slate-700">${r.qty_perubahan}</td>
            <td class="py-2.5 px-3 font-mono text-[11px] text-slate-600">${r.referensi || '-'}</td>
          </tr>`;
        }).join('');
      } catch (err) {
        tb.innerHTML = '<tr><td colspan="5" class="py-6 text-center text-rose-500">Gagal memuat: ' + err.message + '</td></tr>';
      }
    }

    // =========================================================================
  // MENU TERKELOMPOK ALA APLIKASI RITEL MODERN (PENJUALAN, PERSEDIAAN, LAPORAN)
  // =========================================================================
  function openGroupedMenu(kategori) {
    var config = {
      penjualan: {
        title: 'Menu Penjualan & Promo',
        color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
        ids: ['btnNavBtmPOS', 'btnNavBtmPromo', 'btnNavBtmPO', 'btnNavBtmRiwayatPO', 'btnNavBtmBazarKasir', 'btnNavBtmBazarRiwayat']
      },
      persediaan: {
        title: 'Menu Persediaan & Gudang',
        color: 'text-blue-600 bg-blue-50 border-blue-200',
        ids: ['btnNavBtmBarang', 'btnNavBtmPembelian', 'btnNavBtmMutasi', 'btnNavBtmStockOpname', 'btnNavBtmRetur', 'btnNavBtmBazarBarang', 'btnNavBtmBazarNota', 'btnNavBtmMasterAset', 'btnNavBtmStokPermak']
      },
      laporan: {
        title: 'Laporan, Analitik & Operasional',
        color: 'text-purple-600 bg-purple-50 border-purple-200',
        ids: ['btnNavBtmKeuangan', 'btnNavBtmAnalitik', 'btnNavBtmLapMingguan', 'btnNavBtmLapBulanan', 'btnNavBtmSystemLogs', 'btnNavBtmStaf', 'btnNavBtmSantri', 'btnNavBtmPermak', 'btnNavBtmProdPermak', 'btnNavBtmPurchasing']
      }
    };

    var cfg = config[kategori];
    if (!cfg) return;

    var modal = document.getElementById('mobileMoreMenuModal');
    var grid = document.getElementById('mobileMoreMenuGrid');
    if (!modal || !grid) return;

    // Ubah judul modal
    var titleEl = modal.querySelector('h3');
    if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-layer-group text-emerald-600"></i> ${cfg.title}`;

    // Ambil hanya tombol yang diizinkan untuk role user saat ini
    var itemsHtml = '';
    cfg.ids.forEach(id => {
      var btn = document.getElementById(id);
      if (btn && btn.style.display !== 'none') {
        var iconEl = btn.querySelector('i');
        var spanEl = btn.querySelector('span');
        var iconClass = iconEl ? iconEl.className : 'fa-solid fa-circle';
        var label = spanEl ? spanEl.innerText : id;

        itemsHtml += `
          <button type="button" onclick="closeModal('mobileMoreMenuModal'); document.getElementById('${id}').click();"
            class="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl border ${cfg.color} hover:shadow-md active:scale-95 transition text-center">
            <i class="${iconClass} text-xl"></i>
            <span class="text-[11px] font-black text-slate-800 leading-tight">${label}</span>
          </button>
        `;
      }
    });

    if (!itemsHtml) {
      return showToast('Tidak ada menu aktif di kategori ini untuk akun Anda.', 'info');
    }

    grid.innerHTML = itemsHtml;
    modal.style.display = 'flex';
  }