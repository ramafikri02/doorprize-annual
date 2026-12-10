# 08: Hadiah: wheel per jenis & tambah saat acara

**What to build:** Wheel hadiah menampilkan satu potongan per jenis hadiah, bukan per unit, jadi tetap terbaca walaupun unitnya banyak. Peluang setiap jenis tetap sebanding dengan jumlah unit tersisa. Panitia juga bisa menambah jenis hadiah baru atau menambah unit hadiah di antara putaran setelah acara dimulai.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Wheel hadiah berisi satu potongan per jenis yang masih punya unit; label tetap terbaca
- [x] Pemilihan unit tetap acak seragam per unit (jenis dengan 5 unit 5× lebih mungkin daripada jenis dengan 1 unit); wheel berhenti di jenis unit terpilih (unit test)
- [x] Ukuran potongan tidak dibuat proporsional terhadap peluang, dan layar tidak menyiratkan peluang yang sama; README menjelaskannya
- [x] Setelah acara dimulai, panitia bisa menambah jenis hadiah baru atau menambah jumlah unit, hanya di antara putaran, wajib alasan, tercatat di riwayat
- [x] Jumlah unit tetap tidak bisa dikurangi di bawah unit yang sudah dibagikan; unit yang sudah dibagikan tidak berubah identitasnya
- [x] Menambah hadiah pada acara yang sudah selesai karena hadiah habis membuka kembali acara kalau masih ada peserta aktif
- [x] Cadangan dengan hadiah tambahan bisa dipulihkan

Diverifikasi dengan unit test peluang 5:1 dan identitas unit, serta uji Chromium untuk wheel dengan 125 unit dari satu jenis, penambahan stok saat acara, riwayat, dan pemulihan cadangan di sesi baru.
