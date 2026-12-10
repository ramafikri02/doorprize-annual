# 05: Mode impor peserta

**What to build:** Saat mengimpor Excel peserta, panitia memilih cara memproses data: menambah peserta baru saja, memperbarui peserta yang sudah ada, atau mengganti seluruh daftar. Sebelum disimpan, panitia melihat ringkasan apa yang akan berubah.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Pilihan mode: "Tambah baru saja" (ID yang sudah ada dilewati), "Tambah & perbarui" (ID yang sudah ada diperbarui), "Ganti seluruh daftar"
- [ ] Ringkasan sebelum simpan: jumlah baru, diperbarui, dilewati, dan (untuk ganti) yang akan dihapus
- [ ] "Ganti seluruh daftar" hanya tersedia saat persiapan dan meminta konfirmasi tambahan
- [ ] Setelah acara dimulai hanya mode perbarui yang tersedia, wajib alasan, tidak bisa menambah peserta baru, dan tetap mempertahankan status nonaktif peserta
- [ ] Validasi seluruh file tetap berjalan sebelum ringkasan (satu baris salah menolak seluruh file dengan pesan jelas)
- [ ] Test e2e untuk ketiga mode, termasuk file dengan ID yang sudah terdaftar
