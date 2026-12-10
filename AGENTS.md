# Aturan proyek

## Tiket

Tiket ada di `.scratch/<fitur>/issues/`. Setiap kali selesai mengerjakan tiket, di commit yang sama dengan kodenya:

- Centang (`- [x]`) hanya kriteria yang sudah terbukti lewat test atau dicoba di app. Kriteria yang belum terpenuhi tetap `- [ ]` dan alasannya ditulis di bawah checklist.
- Ubah `**Status:**` menjadi `in-progress` saat mulai, lalu `done` kalau semua kriteria tercentang, atau `blocked: <alasan>` kalau tertahan.
- Jangan mulai tiket yang "Blocked by"-nya belum `done`.
