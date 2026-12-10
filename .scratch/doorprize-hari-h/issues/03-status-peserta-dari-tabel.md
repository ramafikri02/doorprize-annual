# 03: Status peserta langsung dari tabel

**What to build:** Di hari-H, panitia bisa check-in peserta dan memperbaiki status langsung dari tabel Peserta tanpa membuka dialog Edit. Peserta yang dinonaktifkan atau ditandai tidak hadir karena salah klik bisa diaktifkan kembali.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Setiap baris punya tombol Hadir/Tidak hadir. Saat persiapan langsung tersimpan; setelah acara dimulai minta alasan dan tercatat di riwayat
- [ ] Filter status: Semua / Hadir / Tidak hadir / Sudah menang / Nonaktif, dengan jumlah per status; filter bisa dikombinasikan dengan pencarian
- [ ] Peserta nonaktif (termasuk yang ditandai tidak hadir saat dipanggil) punya tombol "Aktifkan kembali" yang wajib diberi alasan dan tercatat di riwayat
- [ ] Mengaktifkan kembali dan mengubah status hadir hanya boleh di antara putaran
- [ ] Mengaktifkan kembali peserta pada acara yang sudah selesai membuka kembali acara kalau masih ada hadiah tersisa (sama seperti pembatalan kemenangan)
- [ ] Peserta yang sudah menang tidak bisa diubah status hadirnya dari tabel
- [ ] Unit test di model untuk aksi aktifkan kembali (alasan wajib, fase, pembukaan kembali acara); cadangan lama tetap bisa dipulihkan
