# SPIN — Annual Meeting

Aplikasi undian doorprize berbahasa Indonesia, dengan panel panitia dan layar proyektor terpisah. Data peserta dan hasil tersimpan di browser laptop panitia (IndexedDB), bukan di server atau perangkat lain.

## Menjalankan lokal

Memerlukan Node.js 22.12 atau lebih baru.

```sh
npm ci
npm run dev
```

Buka alamat Local yang dicetak Vite. Klik **Buka layar proyektor** untuk membuka `/projector` pada browser/profil yang sama. Pindahkan jendela tersebut ke proyektor dalam mode **Extend**, kemudian klik **Layar penuh**. Layar proyektor membaca snapshot publik tanpa tanggal bergabung, kategori hadiah, atau daftar peserta yang memenuhi syarat.

## Alur operator

1. Isi nama acara, tanggal acuan masa kerja, dan durasi spin di **Persiapan**; simpan pengaturan.
2. Tambahkan **Peserta** secara manual atau impor `.xlsx`. Gunakan template yang tersedia. Kolom: `id`, `nama`, `tanggal_bergabung`, `hadir`. Tanggal menggunakan `YYYY-MM-DD` atau sel tanggal Excel; kehadiran `Ya`/`Tidak`. ID wajib unik dan disimpan sebagai teks bila memiliki nol di depan.
3. Tambahkan **Hadiah** secara manual atau impor `.xlsx`. Kolom: `nama`, `jumlah`, `kategori`. Kategori `Umum`, `3`, atau `5`. Foto PNG/JPEG/WebP opsional dapat ditambahkan secara manual, maksimal 280 KB.
4. Periksa kesiapan, unduh cadangan, lalu klik **Mulai acara & kunci data**.
5. Jalankan **Spin hadiah → Spin nama → Konfirmasi pemenang → Putaran berikutnya**.
6. Untuk kandidat yang tidak merespons, mulai timer 60 detik, lakukan tiga panggilan, lalu pilih **Tidak hadir, undi ulang**. Panitia memutuskan pembatalannya; timer tidak melakukan pembatalan otomatis.
7. Hasil bisa diekspor sebagai Excel dari **Riwayat**. Cadangan JSON dari **Cadangan** dapat dipulihkan untuk melanjutkan sesi, termasuk hasil pilihan yang animasinya belum selesai.

## Aturan yang diterapkan

- Setiap unit hadiah memiliki peluang sama untuk menentukan urutan. Semua kategori diacak bersama; tidak ada hadiah utama atau urutan khusus senior.
- Kategori umum, minimal 3 tahun, dan minimal 5 tahun dihitung tepat pada tanggal acara. Tepat di hari ulang tahun kerja sudah memenuhi syarat. Untuk tanggal bergabung 29 Februari, pada tahun nonkabisat ulang tahun kerja dihitung 1 Maret.
- Peserta yang hadir, belum dinonaktifkan, dan belum memiliki kemenangan sah dapat mengikuti undian. Senior juga ikut kategori yang lebih rendah.
- Nama yang terpilih dipilih secara acak seragam di antara peserta yang memenuhi syarat. Jika kelompok kosong, unit hadiah langsung berlaku umum.
- Semua nama peserta aktif tetap masuk tampilan wheel; tampilan tersebut tidak menyatakan peluang semua nama sama. Pada daftar besar, semua nama tersedia pada daftar di bawah wheel.
- Satu hadiah per peserta. Tidak hadir tidak menghabiskan stok; nama dikeluarkan dan hadiah yang sama diundi ulang, dengan evaluasi ulang kelayakan.
- Konfirmasi menghabiskan satu unit. Hasil tersimpan sebelum animasi dimulai dan tidak dipilih ulang saat refresh. Undian berhenti ketika stok atau peserta aktif habis.
- Setelah dimulai, penambahan/penghapusan peserta dan perubahan jumlah unit dikunci. Koreksi peserta, kategori/nama hadiah, atau tanggal acara memerlukan alasan dan hanya boleh di antara putaran. Kemenangan terdahulu tidak dihitung ulang.
- Pembatalan kemenangan tercatat, mengembalikan unit, dan opsional menonaktifkan peserta. Pembatalan dapat membuka kembali acara yang sudah selesai jika tersedia peserta dan hadiah.

## Penyimpanan dan koneksi

IndexedDB menyimpan state privat dan snapshot proyektor dalam satu transaksi. Revisi mencegah dua panel menulis hasil dari state yang sama. BroadcastChannel dan notifikasi storage memperbarui kedua jendela, dengan pemeriksaan berkala sebagai cadangan.

Gunakan satu alamat, browser, dan profil yang sama sepanjang acara. Data pada localhost tidak otomatis muncul pada alamat terbit; gunakan ekspor/pulihkan cadangan untuk berpindah. Menghapus data browser menghapus sesi serta arsip lokal. Cadangan JSON adalah salinan di luar browser.

Build produksi menyertakan service worker yang menyimpan aset aplikasi, font, dan modul Excel. Setelah cache selesai terpasang pada kunjungan online pertama, halaman dapat dimuat ulang saat offline. Service worker tidak mengirim data peserta ke server. Versi baru menunggu jendela lama ditutup agar tidak mengganti aplikasi di tengah acara.

**Buat acara baru** mengarsipkan sesi sebelumnya di browser sebelum membuat sesi kosong. **Lihat arsip lokal** memungkinkan mengunduh cadangannya. Arsip tetap terikat browser; unduh cadangan sebelum menghapus data browser.

Panel ini dirancang untuk laptop yang dikendalikan panitia. Pemisahan layar publik tidak menjadi kontrol akses terhadap orang yang memiliki akses penuh ke browser/laptop tersebut. Versi Sites diterbitkan dengan akses privat pemilik.

## Pengembangan dan pemeriksaan

```sh
npm test
npm run test:e2e
npm run build
npm run test:offline
npm run preview
```

`npm run test:e2e` menggunakan Chromium dari Playwright. Pada mesin baru, jalankan `npx playwright install chromium` jika browser belum tersedia.

- `src/model.ts`: aturan undian, validasi, koreksi, dan pemeriksaan cadangan.
- `src/store.ts`: transaksi penyimpanan serta proyeksi data publik.
- `src/main.ts`: panel panitia dan penghubung interaksi.
- `src/stage.ts`: wheel dan tampilan proyektor.
- `src/files.ts`: template/impor/ekspor Excel, foto, dan cadangan JSON.
- `scripts/offline.mjs`: keluaran rute proyektor dan cache offline produksi.

Tidak ada test fixture atau data contoh yang dimasukkan otomatis ke sesi pengguna. Tombol **Isi data contoh** hanya tersedia pada acara kosong.
