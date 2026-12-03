let ctx: AudioContext | null = null;

/** Browsers only allow audio after a user gesture; call this from one. */
export function primeAudio(): void {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}

/** Three soft rising notes. Silent if audio was never primed. */
export function chime(): void {
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.05;
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = t0 + i * 0.22;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.22, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 1.4);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 1.5);
  });
}

export const notificationsSupported = 'Notification' in window;

export function notify(title: string, body: string): void {
  if (notificationsSupported && Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/pwa-192.png' });
  }
}
