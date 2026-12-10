# 02: Rekap pemenang di proyektor

**What to build:** Operator bisa menampilkan daftar pemenang di layar proyektor kapan saja di antara putaran, dan daftar itu tampil otomatis di layar penutup saat acara selesai. Layar publik hanya menampilkan nama pemenang dan hadiah, tanpa ID, tanggal bergabung, atau kategori.

**Blocked by:** 01 (Kontrol operator)

**Status:** ready-for-agent

- [ ] Tombol "Rekap pemenang" ada di panel panitia dan di pojok proyektor; tombol yang sama menutup rekap
- [ ] Rekap hanya bisa dibuka di antara putaran, bukan saat spin atau menunggu kandidat
- [ ] Rekap hanya berisi kemenangan sah (yang dibatalkan tidak tampil), urut dari yang pertama
- [ ] Daftar panjang tetap terbaca di proyektor (kolom berganda atau bergulir otomatis), tanpa scrollbar manual
- [ ] Layar penutup menampilkan rekap pemenang
- [ ] Status buka/tutup rekap ikut tersinkron ke jendela proyektor lain dan bertahan setelah halaman dimuat ulang
- [ ] Data publik untuk proyektor tetap tidak memuat field privat (diverifikasi oleh test)
