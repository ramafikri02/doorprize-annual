import spin3Url from "./assets/audio/spin-3.mp3";
import spin5Url from "./assets/audio/spin-5.mp3";
import spin8Url from "./assets/audio/spin-8.mp3";
import spin10Url from "./assets/audio/spin-10.mp3";
import giftUrl from "./assets/audio/gift-reveal.mp3";
import nameUrl from "./assets/audio/name-reveal.mp3";
import celebrationUrl from "./assets/audio/celebration.mp3";
import impactUrl from "./assets/audio/celebration-impact.mp3";

export type SoundSamples = {
  spin3: AudioBuffer;
  spin5: AudioBuffer;
  spin8: AudioBuffer;
  spin10: AudioBuffer;
  gift: AudioBuffer;
  name: AudioBuffer;
  celebration: AudioBuffer;
  impact: AudioBuffer;
};
export const AUDIO_ASSETS = {
  spin3: spin3Url,
  spin5: spin5Url,
  spin8: spin8Url,
  spin10: spin10Url,
  gift: giftUrl,
  name: nameUrl,
  celebration: celebrationUrl,
  impact: impactUrl,
};
const loaded = new WeakMap<BaseAudioContext, Promise<SoundSamples>>();
/** Fetch local bundled assets once and decode before exposing the audio-ready state. */
export function loadSoundSamples(
  context: BaseAudioContext,
): Promise<SoundSamples> {
  let pending = loaded.get(context);
  if (!pending) {
    pending = Promise.all(
      Object.entries(AUDIO_ASSETS).map(async ([key, url]) => {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok)
          throw new Error(
            `Berkas suara ${key} gagal dimuat. Klik Siapkan audio untuk mencoba lagi.`,
          );
        const buffer = await context.decodeAudioData(
          await response.arrayBuffer(),
        );
        return [key, buffer] as const;
      }),
    )
      .then((entries) => Object.fromEntries(entries) as SoundSamples)
      .catch(() => {
        loaded.delete(context);
        throw new Error(
          "Efek suara belum berhasil dimuat. Klik Siapkan audio untuk mencoba lagi.",
        );
      });
    loaded.set(context, pending);
  }
  return pending;
}
