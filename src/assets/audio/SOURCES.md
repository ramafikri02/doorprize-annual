# Audio sources

Recordings incorporated into the doorprize application's timed soundtrack. Updated 2026-11-05.

| App asset | Source / original | Use |
| --- | --- | --- |
| spin-ins.mp3 | User-provided `spin-ins/assets/sounds/spin.mp3` (byte-identical archival copy) | Source for complete spin recordings. |
| spin-3.mp3, spin-5.mp3, spin-8.mp3, spin-10.mp3 | Entire spin-ins.mp3, tempo-adjusted with FFmpeg atempo | One full recording for both prize and name wheels, matching the selected duration. No click extraction, repeats or loops. |
| name-reveal.mp3 | User-provided `spin-ins/assets/sounds/popup1.mp3` (byte-identical copy) | Name result cue matching the reference project. |
| gift-reveal.mp3 | Mixkit, Game show intro / 943 | First 4.5 seconds, short prize jingle. |
| celebration.mp3 | Mixkit, Game show uplifting / 944 | First 8.5 seconds, longer celebration / replay. |
| celebration-impact.mp3 | Mixkit, Drum bass hit / 2294 | Drum accent under celebration. |

Reference files are used at the user's explicit request. Their original licensing information was not included in the supplied folder. The reference's clapping and baby-laughing recordings are not incorporated. Original files in `spin-ins` remain unchanged.

Mixkit source pages: https://mixkit.co/free-sound-effects/game-show/ and https://mixkit.co/free-sound-effects/drum/.

License: Mixkit Sound Effects Free License, https://mixkit.co/license/modal/sfxFree/ (checked 2026-11-05). Permits incorporation in commercial and noncommercial end products, including games and presentations. Do not distribute these files as standalone stock, an asset pack, a template, or source-file library. If sharing the application's source, omit these audio binaries and obtain them directly through the source pages; the built application uses them as part of its audiovisual experience.

Spin preparation: feed the entire original 3.68325-second recording through FFmpeg `atempo` with total factor `3.68325 / targetSeconds` (chain factors >=0.5), then `apad,atrim=duration=targetSeconds`, peak-normalize to -2 dB, 44.1 kHz stereo, 192 kbps MP3. Padding/trimming aligns encoder/filter rounding to the deadline. Natural click ordering and deceleration are retained. Playback uses one source at rate 1 and seeks by elapsed time when unmuted.

Mixkit edits: remove initial silence, select the jingle excerpts above, fade their endings (0.4s gift / 0.7s celebration), loudness-balance to -18 LUFS / -2 dBTP and encode as stereo MP3. No newly synthesized instruments or voices are added.

Download endpoints: https://mixkit.co/free-sound-effects/download/943/, https://mixkit.co/free-sound-effects/download/944/, https://mixkit.co/free-sound-effects/download/2294/.
