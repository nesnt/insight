export type SoundEvent = 'start' | 'complete' | 'switch' | 'tick';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'triangle'
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playNotificationSound(
  event: SoundEvent,
  enabled = true,
  urgent = false
): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (event) {
      case 'start':
        playTone(ctx, 523.25, 0, 0.14, 0.14, 'triangle');
        playTone(ctx, 659.25, 0.11, 0.22, 0.14, 'triangle');
        break;
      case 'complete':
        playTone(ctx, 523.25, 0, 0.16, 0.16, 'triangle');
        playTone(ctx, 659.25, 0.13, 0.16, 0.16, 'triangle');
        playTone(ctx, 783.99, 0.26, 0.36, 0.18, 'triangle');
        break;
      case 'switch':
        playTone(ctx, 440, 0, 0.1, 0.11, 'sine');
        playTone(ctx, 554.37, 0.09, 0.14, 0.11, 'sine');
        break;
      case 'tick':
        playTone(ctx, urgent ? 1046.5 : 880, 0, 0.06, urgent ? 0.1 : 0.06, 'sine');
        break;
    }
  } catch {
    // Ignore audio errors when device or autoplay blocks playback
  }
}
