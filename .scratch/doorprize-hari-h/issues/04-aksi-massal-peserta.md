# 04: Aksi massal peserta

**What to build:** Panitia bisa memilih banyak peserta sekaligus (atau semua hasil filter/pencarian), lalu menandai mereka hadir atau tidak hadir dalam satu langkah. Sebelum acara dimulai, peserta yang dipilih juga bisa dihapus sekaligus.

**Blocked by:** 03 (Status peserta langsung dari tabel)

**Status:** ready-for-agent

- [ ] Checkbox per baris dan checkbox "pilih semua hasil filter" (bukan hanya halaman yang tampil); jumlah yang dipilih selalu terlihat
- [ ] Aksi "Tandai hadir" dan "Tandai tidak hadir" untuk yang dipilih; setelah acara dimulai cukup satu alasan untuk semua, tercatat di riwayat sebagai satu kejadian yang menyebut jumlah dan ID peserta
- [ ] Aksi "Hapus yang dipilih" hanya ada saat persiapan, dengan dialog konfirmasi yang menyebut jumlahnya
- [ ] Peserta yang sudah menang atau nonaktif dilewati, dan ringkasan setelah aksi menyebut berapa yang dilewati
- [ ] Pilihan direset setelah aksi selesai atau saat pindah halaman menu
- [ ] Aksi massal dijalankan sebagai satu perubahan tersimpan (tidak setengah jadi kalau gagal)
