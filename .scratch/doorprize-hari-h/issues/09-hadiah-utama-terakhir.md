# 09: Hadiah utama terakhir

**What to build:** Panitia bisa menandai satu atau beberapa jenis hadiah sebagai "utama". Hadiah utama baru diundi setelah semua hadiah lain habis, lalu diacak di antara sesama hadiah utama. Tanpa tanda utama, perilaku tetap seperti sekarang (semua hadiah diacak bersama).

**Blocked by:** 08 (Hadiah: wheel per jenis & tambah saat acara)

**Status:** done

- [x] Tanda "Hadiah utama" bisa diatur per jenis di Pengaturan (dan kolom opsional di template/impor Excel hadiah)
- [x] Selama masih ada unit non-utama, spin hadiah hanya memilih dari unit non-utama, dan wheel hanya menampilkan jenis non-utama
- [x] Setelah unit non-utama habis, spin hadiah memilih acak seragam di antara unit hadiah utama
- [x] Kalau peserta aktif habis sebelum hadiah utama keluar, Kesiapan acara sudah memberi peringatan sebelumnya (misalnya hadiah lebih banyak dari peserta, dan hadiah utama bisa tidak terbagi)
- [x] Mengubah tanda utama setelah acara dimulai wajib alasan, hanya di antara putaran, dan tercatat di riwayat
- [x] Layar publik tidak menampilkan label "utama" (tetap kejutan); README diperbarui
- [x] Unit test untuk urutan pemilihan, termasuk kombinasi dengan kategori masa kerja dan fallback ke umum

Diverifikasi dengan tes model, tes impor dan template Excel, serta uji Chromium dari Pengaturan hingga putaran hadiah utama. Uji browser mencakup peringatan stok, alasan koreksi, riwayat, dan tampilan proyektor.
