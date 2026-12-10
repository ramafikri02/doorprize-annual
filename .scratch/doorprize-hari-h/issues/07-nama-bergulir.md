# 07: Nama bergulir untuk peserta banyak

**What to build:** Kalau jumlah peserta aktif terlalu banyak untuk wheel (lebih dari sekitar 30), animasi spin nama di proyektor dan pratinjau berganti ke gaya slot atau nama bergulir yang melambat lalu berhenti di nama terpilih. Durasi, suara, dan waktu reveal tetap sama dengan wheel.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Di atas ambang, spin nama memakai animasi bergulir; di bawah ambang tetap wheel
- [x] Animasi berhenti tepat di nama yang sudah terpilih dan tersimpan; hasil tidak ditentukan oleh animasi
- [x] Animasi mengikuti waktu spin yang tersimpan, jadi refresh di tengah spin melanjutkan dari posisi yang benar, dan proyektor serta pratinjau sinkron
- [x] Suara spin dan reveal nama tetap sinkron dengan akhir animasi (test sinkronisasi audio yang ada tetap lolos)
- [x] Nama panjang tidak terpotong jelek; preferensi kurangi gerakan menampilkan nama terpilih tanpa animasi
- [x] Daftar semua nama di bawah wheel untuk acara besar tidak lagi diperlukan dan dihapus

Diverifikasi di Chromium dengan 30 dan 31 peserta aktif, refresh kedua tampilan saat spin, serta nama 150 karakter pada lebar 390 piksel dengan preferensi kurangi gerakan. Tes `tests/spin-feedback.browser.mjs` lulus.
