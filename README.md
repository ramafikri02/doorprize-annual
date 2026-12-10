# SPIN — Annual Meeting

Aplikasi undian doorprize berbahasa Indonesia, dengan panel panitia dan layar proyektor terpisah. Data peserta dan hasil tersimpan di browser laptop panitia (IndexedDB), bukan di server atau perangkat lain.

## Menjalankan lokal

Memerlukan Node.js 22.12 atau lebih baru.

```sh
npm ci
npm run dev
```

Buka alamat Local yang dicetak Vite. Klik **Buka layar proyektor** untuk membuka `/projector` pada browser/profil yang sama. Mode **Extend**: pindahkan jendela tersebut ke proyektor, lalu klik **Layar penuh**. Mode **Duplicate**: cukup **Layar penuh**; klik layar atau tekan Spasi untuk spin hadiah, spin nama, dan putaran berikutnya. Konfirmasi pemenang dan **Tidak hadir, undi ulang** ada di tombol pojok kanan bawah (muncul saat kursor diarahkan ke sana). Spin tetap selesai walau panel panitia ditutup. Layar proyektor membaca snapshot publik tanpa tanggal bergabung, kategori hadiah, atau daftar peserta yang memenuhi syarat.

## Alur operator

1. Isi nama acara, tanggal acuan masa kerja, dan durasi spin di **Persiapan**; simpan pengaturan.
2. Tambahkan **Peserta** secara manual atau impor `.xlsx`. Gunakan template yang tersedia. Kolom: `id`, `nama`, `tanggal_bergabung`, `hadir`. Tanggal menggunakan `YYYY-MM-DD` atau sel tanggal Excel; kehadiran `Ya`/`Tidak`. ID wajib unik dan disimpan sebagai teks bila memiliki nol di depan.
3. Tambahkan **Hadiah** secara manual (default Umum), lalu atur kategori dan tanda **Hadiah utama** lewat **Pengaturan**. Impor dan template Excel hadiah menyediakan kolom `nama`, `jumlah`, `kategori` (Umum, 3, atau 5), dan `utama` (opsional, isi `Ya`, `Tidak`, atau kosong).
4. Periksa kesiapan, unduh cadangan, lalu klik **Mulai acara & kunci data**.
5. Jalankan **Spin hadiah → Spin nama → Konfirmasi pemenang → Putaran berikutnya**.
6. Untuk kandidat yang tidak merespons, mulai timer 60 detik, lakukan tiga panggilan, lalu pilih **Tidak hadir, undi ulang**. Panitia memutuskan pembatalannya; timer tidak melakukan pembatalan otomatis.
7. Hasil bisa diekspor sebagai Excel dari **Riwayat**. Cadangan JSON dari **Cadangan** dapat dipulihkan untuk melanjutkan sesi, termasuk hasil pilihan yang animasinya belum selesai.

## Aturan yang diterapkan

- Wheel hadiah menampilkan satu potongan berukuran sama untuk setiap jenis yang bisa diundi. Peluang mengikuti jumlah unit tersisa. Dengan lima unit, satu jenis di wheel punya peluang lima kali jenis yang tinggal satu unit.
- Hadiah utama baru masuk undian setelah seluruh unit hadiah lain habis. Jika ada beberapa jenis hadiah utama, pemilihan tetap acak seragam per unit. Tanda hadiah utama hanya terlihat oleh panitia, dan **Kesiapan acara** memberi peringatan jika peserta aktif bisa habis sebelum semua hadiah utama dibagikan.
- Kategori umum, minimal 3 tahun, dan minimal 5 tahun dihitung tepat pada tanggal acara. Tepat di hari ulang tahun kerja sudah memenuhi syarat. Untuk tanggal bergabung 29 Februari, pada tahun nonkabisat ulang tahun kerja dihitung 1 Maret.
- Peserta yang hadir, belum dinonaktifkan, dan belum memiliki kemenangan sah dapat mengikuti undian. Senior juga ikut kategori yang lebih rendah.
- Nama yang terpilih dipilih secara acak seragam di antara peserta yang memenuhi syarat. Jika kelompok kosong, unit hadiah langsung berlaku umum.
- Spin nama memakai wheel untuk hingga 30 peserta aktif. Jika peserta aktif lebih dari 30, proyektor dan pratinjau menampilkan nama bergulir hingga berhenti di nama terpilih.
- Satu hadiah per peserta. Tidak hadir tidak menghabiskan stok; nama dikeluarkan dan hadiah yang sama diundi ulang, dengan evaluasi ulang kelayakan.
- Konfirmasi menghabiskan satu unit. Hasil tersimpan sebelum animasi dimulai dan tidak dipilih ulang saat refresh. Undian berhenti ketika stok atau peserta aktif habis.
- Setelah acara dimulai, panitia bisa menambah jenis hadiah atau menaikkan jumlah unit di menu **Hadiah**. Penambahan stok dan koreksi data memerlukan alasan, tercatat di riwayat, dan hanya bisa dilakukan di antara putaran. Jumlah unit tidak bisa dikurangi selama acara. Jika stok habis dan masih ada peserta aktif, penambahan hadiah membuka kembali undian.
- Penambahan dan penghapusan peserta hanya tersedia saat persiapan. Kemenangan terdahulu tetap berlaku setelah koreksi data.
- Pembatalan kemenangan tercatat, mengembalikan unit, dan opsional menonaktifkan peserta. Pembatalan dapat membuka kembali acara yang sudah selesai jika tersedia peserta dan hadiah.

## Pengaturan privat, identitas, dan reset

Buka **Pengaturan**, masukkan password, lalu atur kategori setiap hadiah, impor Excel hadiah, logo/teks, atau lihat riwayat rinci. Password awal `12345`. Sebelum terbuka, halaman hanya berisi placeholder blur; data kategori tidak dirender. Akses dikunci kembali saat pindah halaman atau memuat ulang. Layar undian, daftar hadiah biasa, dan riwayat biasa tidak menampilkan rincian kategori.

Password dikonfigurasi melalui `VITE_SETTINGS_PASSWORD` di `.env` (contoh tersedia di `.env.example`). Setelah mengubahnya, build ulang; untuk mode pengembangan, mulai ulang proses Vite saat akan digunakan. Ini pengunci tampilan aplikasi lokal, bukan autentikasi server: nilai konfigurasi masuk ke bundle browser. Jangan gunakan password akun lain untuk pengunci ini.

Pada **Logo & teks**, pilih simbol teks atau unggah logo PNG/JPEG/WebP maksimal 280 KB. Teks simbol, nama identitas, dan subjudul bisa diubah. Identitas tersimpan dalam cadangan dan digunakan di header panitia serta layar pembuka/penutup proyektor. Beralih ke teks tidak menghapus logo yang sudah disimpan.

Gunakan **Cadangan → Reset undian** untuk mencoba lagi. Setelah konfirmasi, hasil dan putaran dikosongkan, stok dipulihkan, peserta yang dikeluarkan diaktifkan kembali sesuai status hadir, dan sesi kembali ke persiapan. Peserta berstatus tidak hadir tetap tidak hadir. Daftar peserta/hadiah, kategori, tanggal, identitas, serta pengaturan suara tetap sama. Sesi lama otomatis diarsipkan di browser, termasuk jika reset dilakukan ketika spin masih berjalan. Tekan **Mulai acara & kunci data** untuk mencoba undian lagi.

## Efek acara dan suara

Setelah wheel hadiah berhenti, kotak hadiah bergoyang lalu terbuka selama sekitar 2,6 detik. Nama hadiah ditampilkan besar tanpa foto dan tetap di layar sampai panitia menekan **Spin nama**. Selama pengacakan nama, hadiah ditampilkan sebagai label kecil.

Nama terpilih muncul dengan spotlight dan undangan menuju panggung. Confetti serta efek tepuk tangan hanya dimainkan setelah **Konfirmasi pemenang**. Tombol **Rayakan lagi** muncul pada putaran yang sudah dikonfirmasi; tombol ini mengulang efek tanpa mengundi ulang, mengubah pemenang, atau mengurangi stok.

Saat wheel hadiah maupun nama berputar, seluruh rekaman `spin-ins/assets/sounds/spin.mp3` diputar sekali, termasuk pola klik yang melambat di dalam rekaman. Versi 3/5/8/10 detik disiapkan dengan time-stretch tanpa mengubah nada; tidak ada potongan klik yang diulang atau loop. Wheel tetap melambat pada akhir putaran. Hadiah reveal memakai cuplikan jingle **Game show intro** (4,5 detik); nama terpilih memakai `popup1.mp3` dari project referensi; perayaan setelah konfirmasi memakai **Game show uplifting** (8,5 detik) dengan aksen drum. Ketiganya berbeda, tanpa suara penonton, tepuk tangan, sorakan, atau vokal. Tidak ada oscillator atau noise generator yang dibuat browser.

Suara awalnya nonaktif. Klik **Siapkan audio** sekali pada jendela proyektor, lalu gunakan **Suara aktif/nonaktif** di panel panitia. Tombol menyiapkan delapan file lokal, mendekodenya, dan baru menandai audio siap setelah semuanya berhasil. Jika pemuatan gagal, coba tombol itu lagi. Mute langsung menghentikan audio; unmute di tengah spin melanjutkan rekaman dari posisi putaran yang tersisa. Audio tidak diputar pada panel panitia; Web Locks membatasi satu keluaran proyektor pada browser yang mendukungnya.

Berkas audio berada di `src/assets/audio/`, ikut build Vite dan precache service worker. Tidak ada permintaan ke situs penyedia saat aplikasi berjalan. Setelah aset aplikasi tersimpan, suara dapat digunakan offline. Sumber, perubahan file, dan ketentuan penggunaan dicatat di [SOURCES.md](src/assets/audio/SOURCES.md).

Efek memakai waktu kejadian yang tersimpan, sehingga pembaruan timer atau kontrol suara tidak memulai ulang animasi. Efek yang sudah lewat tidak diputar ulang ketika membuka kembali sesi. Preferensi sistem untuk mengurangi gerakan menonaktifkan confetti dan gerakan pembukaan/spotlight.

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

`node --import tsx tests/spin-feedback.browser.mjs` memeriksa hasil render audio sepanjang durasi 3/5/8/10 detik, sinkronisasi proyektor, dan geometri serta label wheel tanpa server.

`node tests/settings.browser.mjs` menguji password, kategori, logo, reset dan arsip melalui request interception browser tanpa menyalakan server. `node --import tsx tests/effects.visual.mjs` memeriksa visual efek dan audio tanpa server.

`npm run test:e2e` menggunakan Chromium dari Playwright. Pada mesin baru, jalankan `npx playwright install chromium` jika browser belum tersedia.

- `src/model.ts`: aturan undian, validasi, koreksi, dan pemeriksaan cadangan.
- `src/store.ts`: transaksi penyimpanan serta proyeksi data publik.
- `src/main.ts`: panel panitia dan penghubung interaksi.
- `src/stage.ts`: wheel dan tampilan proyektor.
- `src/files.ts`: template/impor/ekspor Excel, foto, dan cadangan JSON.
- `scripts/offline.mjs`: keluaran rute proyektor dan cache offline produksi.

Tidak ada test fixture atau data contoh yang dimasukkan otomatis ke sesi pengguna. Tombol **Isi data contoh** hanya tersedia pada acara kosong.
