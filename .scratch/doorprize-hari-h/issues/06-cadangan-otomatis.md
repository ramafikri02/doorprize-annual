# 06: Cadangan otomatis

**What to build:** Cadangan tersimpan otomatis di latar belakang tanpa panitia harus ingat mengunduh. Di Chrome/Edge, panitia memilih satu file JSON sekali, lalu file itu ditulis ulang otomatis setiap ada perubahan data. Di browser yang tidak mendukung, aplikasi menampilkan pengingat untuk mengunduh cadangan.

Batasan browser: halaman tidak boleh menulis file tanpa izin pengguna. Jadi file harus dipilih sekali, dan setelah halaman dimuat ulang izinnya perlu diberikan lagi dengan satu klik.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Di menu Cadangan dan di dialog "Mulai acara", ada tombol "Aktifkan cadangan otomatis" yang meminta panitia memilih lokasi file sekali
- [x] Setelah aktif, setiap perubahan yang tersimpan juga ditulis ke file itu tanpa dialog tambahan; penulisan tidak memperlambat atau memblokir undian
- [x] Header panel panitia menampilkan status: "Cadangan otomatis aktif · terakhir HH:MM", "Perlu izin ulang" (dengan tombol satu klik), atau "Nonaktif"
- [x] Kalau penulisan gagal (izin dicabut, disk penuh), panitia mendapat peringatan yang jelas dan data di browser tetap aman
- [x] Di browser tanpa dukungan tulis file, muncul pengingat untuk mengunduh cadangan setiap 10 kemenangan dikonfirmasi dan saat acara selesai
- [x] Jendela proyektor tidak pernah menulis file cadangan
- [x] File hasil autosave bisa dipulihkan lewat "Pulihkan cadangan"

Cadangan otomatis berjalan selama panel panitia yang sudah diberi izin tetap terbuka. Tab panitia lain bisa melanjutkan penulisan ke file yang sama lewat **Izinkan ulang**.
