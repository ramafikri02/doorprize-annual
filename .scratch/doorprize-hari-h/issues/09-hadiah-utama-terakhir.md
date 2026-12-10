# 09: Hadiah utama terakhir

**What to build:** Panitia bisa menandai satu atau beberapa jenis hadiah sebagai "utama". Hadiah utama baru diundi setelah semua hadiah lain habis, lalu diacak di antara sesama hadiah utama. Tanpa tanda utama, perilaku tetap seperti sekarang (semua hadiah diacak bersama).

**Blocked by:** 08 (Hadiah: wheel per jenis & tambah saat acara)

**Status:** ready-for-agent

- [ ] Tanda "Hadiah utama" bisa diatur per jenis di Pengaturan (dan kolom opsional di template/impor Excel hadiah)
- [ ] Selama masih ada unit non-utama, spin hadiah hanya memilih dari unit non-utama, dan wheel hanya menampilkan jenis non-utama
- [ ] Setelah unit non-utama habis, spin hadiah memilih acak seragam di antara unit hadiah utama
- [ ] Kalau peserta aktif habis sebelum hadiah utama keluar, Kesiapan acara sudah memberi peringatan sebelumnya (misalnya hadiah lebih banyak dari peserta, dan hadiah utama bisa tidak terbagi)
- [ ] Mengubah tanda utama setelah acara dimulai wajib alasan, hanya di antara putaran, dan tercatat di riwayat
- [ ] Layar publik tidak menampilkan label "utama" (tetap kejutan); README diperbarui
- [ ] Unit test untuk urutan pemilihan, termasuk kombinasi dengan kategori masa kerja dan fallback ke umum
