# 02: Rekap pemenang di proyektor

**What to build:** Operator bisa menampilkan daftar pemenang di layar proyektor kapan saja di antara putaran, dan daftar itu tampil otomatis di layar penutup saat acara selesai. Layar publik hanya menampilkan nama pemenang dan hadiah, tanpa ID, tanggal bergabung, atau kategori.

**Blocked by:** 01 (Kontrol operator)

**Status:** done

- [x] Tombol "Rekap pemenang" ada di panel panitia dan di pojok proyektor; tombol yang sama menutup rekap
- [x] Rekap hanya bisa dibuka di antara putaran, bukan saat spin atau menunggu kandidat
- [x] Rekap hanya berisi kemenangan sah (yang dibatalkan tidak tampil), urut dari yang pertama
- [x] Daftar panjang tetap terbaca di proyektor (kolom berganda atau bergulir otomatis), tanpa scrollbar manual
- [x] Layar penutup menampilkan rekap pemenang
- [x] Status buka/tutup rekap ikut tersinkron ke jendela proyektor lain dan bertahan setelah halaman dimuat ulang
- [x] Data publik untuk proyektor tetap tidak memuat field privat (diverifikasi oleh test)
