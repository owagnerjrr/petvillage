// Pet Village — sons sintetizados com Web Audio (sem arquivos externos).
// Vozes dos animais, efeitos da interface, ambiente (chuva, grilos, passarinhos)
// e uma musiquinha suave. Tudo começa só depois do primeiro toque do jogador.

let ctx = null, master = null, sfxBus = null, musicBus = null, ambBus = null, noiseBuf = null;
const pref = (() => { try { return JSON.parse(localStorage.getItem('pv-audio')) || {}; } catch { return {}; } })();
export const settings = { sound: pref.sound ?? true, music: pref.music ?? true };
function savePref() { try { localStorage.setItem('pv-audio', JSON.stringify(settings)); } catch {} }

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = .8; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.connect(master);
  ambBus = ctx.createGain(); ambBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applySettings();
}
function applySettings() {
  if (!ctx) return;
  sfxBus.gain.value = settings.sound ? .5 : 0; ambBus.gain.value = settings.sound ? .22 : 0; musicBus.gain.value = settings.music ? .09 : 0;
}
export function toggle(kind) { settings[kind] = !settings[kind]; savePref(); applySettings(); return settings[kind]; }

// ---------- blocos ----------
function tone(type, f0, f1, dur, vol = .3, when = 0, bus = sfxBus) {
  if (!ctx) return; const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.03, dur / 4)); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .05);
}
function noise(dur, freq, q, vol = .3, when = 0, bus = sfxBus, type = 'bandpass') {
  if (!ctx) return; const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + .05);
}
function formant(f0, f1, f2, dur, vol, formantHz, when = 0) {      // voz "miada": dente-de-serra filtrado
  if (!ctx) return; const t = ctx.currentTime + when, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + dur * .4); o.frequency.linearRampToValueAtTime(f2, t + dur);
  f.type = 'bandpass'; f.frequency.setValueAtTime(formantHz * .7, t); f.frequency.linearRampToValueAtTime(formantHz, t + dur * .5); f.Q.value = 3;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .05); g.gain.setValueAtTime(vol, t + dur * .7); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + .05);
}

// ---------- vozes ----------
const VOICES = {
  cat: (age) => { const p = age === 0 ? 1.35 : age === 1 ? 1.15 : 1; formant(560 * p, 780 * p, 520 * p, .55, .5, 1400); },
  dog: (age) => { const p = age === 0 ? 1.6 : 1; for (const w of [0, .22]) { noise(.12, 700 * p, 2, .35, w); tone('square', 320 * p, 180 * p, .13, .18, w); } },
  fox: () => { tone('square', 900, 1500, .12, .14); tone('square', 1500, 700, .18, .12, .12); },
  rabbit: () => { tone('sine', 1500, 2100, .08, .12); tone('sine', 1700, 2300, .07, .1, .12); },
  hamster: () => { for (let i = 0; i < 3; i++) tone('sine', 2400 + i * 200, 3000, .05, .1, i * .07); },
  bird: () => { for (let i = 0; i < 4; i++) tone('sine', 2600 + Math.random() * 900, 3600 + Math.random() * 600, .07, .14, i * .09); },
  bat: () => { for (let i = 0; i < 2; i++) tone('sine', 4200, 3200, .06, .08, i * .1); },
};
export function voice(kind, age = 2) { (VOICES[kind] || VOICES.cat)(age); }

let purrNode = null;
export function purr(on, kind = 'cat') {
  if (!ctx) return;
  if (on && !purrNode && (kind === 'cat' || kind === 'fox' || kind === 'rabbit' || kind === 'hamster')) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = kind === 'cat' ? 180 : 320;
    g.gain.value = 0; lfo.frequency.value = kind === 'cat' ? 24 : 12; lg.gain.value = .25; lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(); lfo.start(); purrNode = { s, lfo, g };
  } else if (!on && purrNode) { const n = purrNode; purrNode = null; n.g.gain.setTargetAtTime(0, ctx.currentTime, .1); setTimeout(() => { n.s.stop(); n.lfo.stop(); }, 400); }
}

// ---------- interface ----------
export const sfx = {
  tap: () => tone('sine', 660, 880, .08, .12),
  coin: () => { tone('square', 988, 988, .08, .1); tone('square', 1319, 1319, .25, .1, .08); },
  eat: () => { for (let i = 0; i < 4; i++) noise(.06, 2200, 1.5, .25, i * .14); },
  drink: () => { for (let i = 0; i < 3; i++) tone('sine', 500, 900, .09, .15, i * .18); },
  ball: () => { tone('sine', 220, 120, .1, .25); noise(.05, 1500, 1, .1); },
  clean: () => noise(.35, 3500, .7, .15, 0, sfxBus, 'highpass'),
  medicine: () => { tone('triangle', 784, 784, .1, .15); tone('triangle', 1047, 1047, .2, .15, .1); },
  sad: () => tone('triangle', 520, 330, .5, .12),
  pop: () => tone('sine', 400, 1200, .06, .12),
};

// ---------- ambiente e música ----------
let rainNode = null, nextAmb = 0, nextNote = 0, step = 0;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
export function ambience(now, { raining, night, inside, scene }) {
  if (!ctx) return;
  const wantRain = raining && settings.sound;
  if (wantRain && !rainNode) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
    f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = 0; g.gain.setTargetAtTime(inside ? .25 : .6, ctx.currentTime, 1);
    s.connect(f); f.connect(g); g.connect(ambBus); s.start(); rainNode = { s, g, f };
  } else if (!wantRain && rainNode) { const n = rainNode; rainNode = null; n.g.gain.setTargetAtTime(0, ctx.currentTime, .6); setTimeout(() => n.s.stop(), 2500); }
  if (rainNode) { rainNode.g.gain.setTargetAtTime(inside ? .22 : .6, ctx.currentTime, .5); rainNode.f.frequency.setTargetAtTime(inside ? 600 : 1400, ctx.currentTime, .5); }
  if (now > nextAmb && !raining && scene === 'garden') {        // passarinhos de dia, grilos à noite
    nextAmb = now + 4000 + Math.random() * 7000;
    if (night) for (let i = 0; i < 6; i++) tone('sine', 4400, 4300, .04, .05, i * .09, ambBus);
    else for (let i = 0; i < 3 + Math.random() * 3; i++) tone('sine', 3000 + Math.random() * 1500, 3800 + Math.random() * 900, .08, .07, i * .11, ambBus);
  }
  if (settings.music && now > nextNote) {                         // musiquinha: arpejo pentatônico calmo
    const base = night ? 196 : 262, n = SCALE[(step * 3 + (step >> 2)) % SCALE.length];
    tone('triangle', base * 2 ** (n / 12), base * 2 ** (n / 12), 1.6, .5, 0, musicBus);
    if (step % 4 === 0) tone('sine', base / 2 * 2 ** ([0, 5, 7, 3][(step >> 2) % 4] / 12), base / 2, 2.8, .45, 0, musicBus);
    step++; nextNote = now + (night ? 900 : 650);
  }
}
