# Spec: Kesiapan hari-H doorprize

## Masalah

Inti undian sudah solid: pemilihan acak tanpa bias, satu hadiah per orang, hasil tersimpan sebelum animasi, dua jendela tidak bisa mengundi ganda, dan cadangan divalidasi ketat. Gap-nya ada di operasional hari-H dan acara besar:

- Di mode Duplicate, klik nyasar di layar proyektor bisa memotong animasi kotak hadiah atau confetti. Timer MC dan "Rayakan lagi" juga hanya ada di panel panitia.
- Peserta yang dinonaktifkan atau ditandai tidak hadir tidak bisa diaktifkan lagi, kecuali dengan Reset undian yang menghapus semua hasil.
- Check-in kehadiran harus lewat Edit satu per satu, dan setelah acara dimulai setiap perubahan wajib diberi alasan.
- Impor ulang daftar peserta ditolak kalau ada satu saja ID yang sudah terdaftar, dan tidak ada cara mengganti daftar sekaligus.
- Data hanya ada di IndexedDB satu browser. Kalau laptop atau browser bermasalah, hasil hilang kecuali panitia ingat mengunduh cadangan.
- Wheel tidak terbaca kalau isinya lebih dari 24 potongan, dan hadiah yang sama muncul berulang (satu potongan per unit).
- Semua hadiah diacak bersama, jadi hadiah utama tidak bisa disisakan untuk akhir acara.
- Hadiah tidak bisa ditambah setelah acara dimulai (misalnya hadiah tambahan dari sponsor).
- Belum ada rekap pemenang di proyektor, dan belum ada alat untuk serah terima hadiah.

## Tujuan

Operator bisa menjalankan seluruh acara dengan aman dari panel panitia maupun dari layar proyektor (mode Duplicate). Data peserta bisa dikelola cepat di hari-H. Hasil tidak hilang walaupun browser bermasalah. Acara dengan ratusan peserta dan hadiah tetap enak ditonton.

## Aturan yang tetap berlaku

- Pemilihan pemenang tetap acak seragam di antara peserta yang memenuhi syarat. Tidak ada fitur yang memengaruhi peluang, selain urutan hadiah utama yang diatur secara eksplisit.
- Setiap koreksi setelah acara dimulai wajib punya alasan, tercatat di riwayat, dan hanya boleh di antara putaran (saat putaran belum berjalan atau sudah dikonfirmasi).
- Kemenangan yang sudah terjadi tidak dihitung ulang.
- Cadangan JSON lama tetap bisa dipulihkan. Field baru bersifat opsional.

## Keputusan

- **Hadiah utama:** boleh lebih dari satu jenis hadiah ditandai "utama". Hadiah utama baru diundi setelah semua hadiah lain habis, dan diacak di antara sesama hadiah utama.
- **Cadangan otomatis:** berjalan di latar belakang. Di Chrome/Edge, panitia memilih file JSON sekali, lalu file itu ditulis ulang otomatis setiap ada perubahan. Browser tidak mengizinkan halaman menulis file tanpa izin pengguna, jadi pemilihan file sekali di awal tidak bisa dihindari. Setelah halaman dimuat ulang, izin perlu diberikan lagi dengan satu klik. Di browser yang tidak mendukung, aplikasi menampilkan pengingat untuk mengunduh cadangan.
- **Mode Duplicate:** klik di layar hanya menjalankan langkah yang aman (spin hadiah, spin nama, putaran berikutnya). Konfirmasi pemenang dan "Tidak hadir" tetap harus lewat tombol.

## Di luar cakupan

- Undi massal (banyak pemenang dalam satu putaran).
- Mengubah durasi spin setelah acara dimulai.
- Sinkronisasi antarperangkat atau server.

## Tiket

Lihat `issues/`. Urutan blokir: 01 → 02, 03 → 04, 08 → 09. Tiket lain bisa langsung dikerjakan. Tiket 03, 04, dan 05 sama-sama mengubah halaman Peserta, jadi jangan dikerjakan bersamaan.
