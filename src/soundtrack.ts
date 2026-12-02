import type { SoundCue } from "./effects";
import type { SoundSamples } from "./audio-samples";

/** Only decoded recordings are played; no oscillators, synthesized noise or backing music. */
export function playSoundtrack(
  context: BaseAudioContext,
  cue: SoundCue,
  samples: SoundSamples,
) {
  const start = context.currentTime;
  const spin = cue.kind === "drumroll";
  const reveal = spin
    ? undefined
    : samples[cue.kind as "gift" | "name" | "celebration"];
  const duration = spin
    ? cue.duration
    : Math.max(
        reveal!.duration,
        cue.kind === "celebration" ? samples.impact.duration : 0,
      );
  const end = start + duration;
  const elapsed = spin ? (cue.elapsed ?? 0) : 0;
  const voices = new Set<AudioBufferSourceNode>();
  const bus = context.createGain();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 3;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  bus.gain.value = 0.9;
  bus.gain.setValueAtTime(0.9, Math.max(start, end - 0.025));
  bus.gain.linearRampToValueAtTime(0, end);
  limiter.connect(bus).connect(context.destination);
  let stopped = false;
  function clean() {
    if (voices.size || stopped) return;
    stopped = true;
    limiter.disconnect();
    bus.disconnect();
  }
  function clip(buffer: AudioBuffer, t: number, level: number, offset = 0) {
    if (offset >= buffer.duration || t >= duration) return;
    const at = start + Math.max(0, t),
      length = Math.min(buffer.duration - offset, end - at);
    if (length <= 0) return;
    const source = context.createBufferSource(),
      gain = context.createGain();
    source.buffer = buffer;
    // Spin assets are time-stretched ahead of time; preserve their pitch here.
    source.playbackRate.value = 1;
    gain.gain.value = level;
    source.connect(gain).connect(limiter);
    voices.add(source);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      voices.delete(source);
      clean();
    };
    source.start(at, offset, length);
    source.stop(at + length);
  }
  if (spin) {
    // One complete recording, including its natural slowdown. Seeking preserves
    // the same timeline when sound is enabled halfway through a spin.
    const total = Math.round(elapsed + duration);
    const track = samples[`spin${total}` as "spin3" | "spin5" | "spin8" | "spin10"];
    if (!track) throw new Error(`Durasi spin tidak didukung: ${total}`);
    clip(track, 0, 0.9, elapsed);
  } else {
    clip(reveal!, 0, cue.kind === "celebration" ? 0.95 : 0.85);
    if (cue.kind === "celebration") clip(samples.impact, 0, 0.55);
  }
  clean();
  return {
    end,
    stop() {
      for (const source of voices) {
        try {
          source.stop();
        } catch {
          /* Already stopped. */
        }
        source.disconnect();
      }
      voices.clear();
      clean();
    },
  };
}
