// audio.js — every sound is synthesised with WebAudio: no files, no
// network. A tiny note player plus noise bursts for card paper and
// clash thuds. Browsers require a user gesture, so the context is
// created lazily on the first click or key press.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { at = 0, dur = 0.16, type = 'triangle', gain = 0.12, slide = 0 } = {}) {
  const ac = audio();
  if (!ac || muted) return;
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ at = 0, dur = 0.12, gain = 0.1, lowpass = 1800 } = {}) {
  const ac = audio();
  if (!ac || muted) return;
  const t0 = ac.currentTime + at;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  click() { tone(660, { dur: 0.06, type: 'sine', gain: 0.06 }); },
  select() { tone(880, { dur: 0.07, type: 'sine', gain: 0.07 }); },
  deal() { noise({ dur: 0.09, gain: 0.08, lowpass: 3200 }); },
  play() {
    noise({ dur: 0.1, gain: 0.12, lowpass: 2400 });
    tone(196, { dur: 0.14, type: 'sine', gain: 0.16, slide: -60 });
  },
  foePlay() {
    noise({ dur: 0.1, gain: 0.1, lowpass: 1600 });
    tone(147, { dur: 0.16, type: 'sine', gain: 0.14, slide: -40 });
  },
  burn() { noise({ dur: 0.3, gain: 0.14, lowpass: 900 }); tone(98, { dur: 0.3, type: 'sawtooth', gain: 0.05, slide: -40 }); },
  heal() { tone(523, { dur: 0.18, type: 'sine', gain: 0.09 }); tone(784, { at: 0.09, dur: 0.22, type: 'sine', gain: 0.09 }); },
  clash() {
    noise({ dur: 0.22, gain: 0.2, lowpass: 700 });
    tone(73, { dur: 0.3, type: 'sine', gain: 0.24, slide: -25 });
    tone(392, { at: 0.02, dur: 0.12, type: 'square', gain: 0.04 });
  },
  hurt() { tone(220, { dur: 0.22, type: 'sawtooth', gain: 0.07, slide: -110 }); },
  draft() { [440, 554, 659].forEach((f, i) => tone(f, { at: i * 0.07, dur: 0.16, gain: 0.08 })); },
  win() {
    [392, 523, 659, 784, 1047].forEach((f, i) =>
      tone(f, { at: i * 0.13, dur: 0.34, type: 'triangle', gain: 0.13 }));
    noise({ at: 0.5, dur: 0.5, gain: 0.05, lowpass: 5000 });
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) =>
      tone(f, { at: i * 0.18, dur: 0.4, type: 'triangle', gain: 0.12 }));
  },
};
