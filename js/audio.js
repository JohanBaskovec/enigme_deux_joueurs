// Small Web Audio synth. The context is created lazily on the first user
// gesture (required by mobile browsers).

let ac = null;

function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

/** Call from any tap handler to make sure sound is unlocked on iOS. */
export function unlock() {
  audio();
}

function tone(freq, { dur = 1.4, vol = 0.25, type = 'sine', delay = 0 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** A soft bell: strong fundamental plus a faint overtone. */
export function chime(freq, delay = 0) {
  tone(freq, { dur: 1.8, vol: 0.3, delay });
  tone(freq * 2, { dur: 0.6, vol: 0.05, delay });
  tone(freq * 3.01, { dur: 0.25, vol: 0.02, delay });
}

export function success() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chime(f, i * 0.11));
}

export function fail() {
  tone(140, { dur: 0.25, vol: 0.2, type: 'triangle' });
  tone(105, { dur: 0.3, vol: 0.15, type: 'triangle', delay: 0.08 });
}

/** A steady beep for `dur` seconds (lighthouse). Silent until sound is unlocked by a tap. */
export function beep(dur) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.frequency.value = 660;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
  g.gain.setValueAtTime(0.06, t + Math.max(0.03, dur - 0.04));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function click() {
  tone(880, { dur: 0.05, vol: 0.05, type: 'square' });
}
