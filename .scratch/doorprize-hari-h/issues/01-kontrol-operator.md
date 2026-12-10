# 01: Kontrol operator

**What to build:** Operator bisa menjalankan undian dengan aman dari layar proyektor maupun panel panitia. Klik nyasar tidak merusak momen di panggung, dan kontrol yang sebelumnya hanya ada di panel panitia juga tersedia di proyektor.

Prefactor dulu: pisahkan logika kontrol proyektor (menentukan langkah berikutnya, tombol yang tampil, aksi klik dan keyboard) dari file UI utama ke modul sendiri. Penentuan "langkah berikutnya" dibuat sebagai fungsi murni supaya bisa dites tanpa browser.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Logika langkah proyektor ada di modul sendiri dan punya unit test untuk setiap fase (idle, gift-ready, candidate, confirmed, spinning, finished, setup)
- [ ] Klik di layar dan Spasi/Enter diabaikan selama kotak hadiah terbuka (sekitar 2,6 detik) dan selama confetti berjalan setelah konfirmasi (sekitar 3,2 detik); tombol di pojok tetap bisa diklik
- [ ] Kalau peserta aktif sudah habis, tidak ada tombol atau klik layar yang menjalankan spin (tidak muncul error toast)
- [ ] Saat menunggu kandidat, pojok proyektor punya tombol timer panggilan MC 60 detik, dan countdown tampil kecil di layar
- [ ] Setelah konfirmasi, pojok proyektor punya tombol "Rayakan lagi"
- [ ] Di halaman Undian panel panitia, Spasi menjalankan tombol utama, kecuali saat fokus di input atau dialog terbuka
- [ ] Test e2e: alur spin hadiah → spin nama → konfirmasi → putaran berikutnya bisa dijalankan sepenuhnya dari proyektor, dan klik selama animasi tidak memindahkan fase
