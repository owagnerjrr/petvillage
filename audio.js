// Pet Village — sons sintetizados com Web Audio (sem arquivos externos).
// Vozes com formantes (ressonâncias da boca), vibrato, sopro e aspereza; reverberação;
// e uma trilha composta (acordes, baixo, melodia e percussão suave) para dia, noite e chuva.

let ctx = null, master = null, sfxBus = null, musicBus = null, ambBus = null, verb = null, verbSend = null, noiseBuf = null;
const pref = (() => { try { return JSON.parse(localStorage.getItem('pv-audio')) || {}; } catch { return {}; } })();
// A música de fundo foi retirada a pedido do dono do jogo; os sons dos animais e efeitos continuam.
export const settings = { sound: pref.sound ?? true, music: false, ambient: pref.ambient ?? true };
function savePref() { try { localStorage.setItem('pv-audio', JSON.stringify(settings)); } catch {} }

// Inicializa num contexto (o do navegador ou um OfflineAudioContext para gravar amostras).
export function initWith(c, dest = c.destination) {
  ctx = c; master = ctx.createGain(); master.gain.value = .9;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; master.connect(comp); comp.connect(dest);
  sfxBus = ctx.createGain(); musicBus = ctx.createGain(); ambBus = ctx.createGain();
  for (const b of [sfxBus, musicBus, ambBus]) b.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // Reverberação: resposta ao impulso gerada (ruído com decaimento exponencial).
  verb = ctx.createConvolver(); const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb.buffer = ir; verbSend = ctx.createGain(); verbSend.gain.value = .28; verbSend.connect(verb); verb.connect(master);
  applySettings();
}
export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  initWith(new AC()); startMusicClock();
}
function applySettings() {
  if (!ctx) return;
  sfxBus.gain.value = settings.sound ? .55 : 0; ambBus.gain.value = settings.sound && settings.ambient ? .3 : 0; musicBus.gain.value = settings.music ? .2 : 0;
}
export function toggle(kind) { settings[kind] = !settings[kind]; savePref(); applySettings(); return settings[kind]; }
const now = () => ctx.currentTime;
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- blocos de síntese ----------
function env(g, t, a, peak, hold, rel) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(.0008, t + a + hold + rel); }
function curve(param, t, dur, pts) { const arr = new Float32Array(pts); param.cancelScheduledValues(t); param.setValueAtTime(arr[0], t); param.setValueCurveAtTime(arr, t, dur); }
function out(node, bus, wet = 0) { node.connect(bus); if (wet) { const s = ctx.createGain(); s.gain.value = wet; node.connect(s); s.connect(verbSend); } }
function noiseSrc(t, dur) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.start(t, Math.random() * 1.5); s.stop(t + dur + .1); return s; }

// Voz: fonte harmônica (dente-de-serra com vibrato) + sopro, passando por formantes que se movem.
function vocal({ t, dur, f0, formants, vol = .5, breath = .08, vib = [5.5, 6], rough = 0, wet = .15, bus = sfxBus, type = 'sawtooth' }) {
  const o = ctx.createOscillator(); o.type = type; curve(o.frequency, t, dur, f0);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = vib[0]; lg.gain.value = vib[1]; lfo.connect(lg); lg.connect(o.frequency);
  const src = ctx.createGain(); o.connect(src);
  if (rough) { const am = ctx.createOscillator(), ag = ctx.createGain(); am.frequency.value = rough; ag.gain.value = .45; am.connect(ag); ag.connect(src.gain); src.gain.value = .6; am.start(t); am.stop(t + dur + .1); }
  const n = noiseSrc(t, dur), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); nf.type = 'highpass'; nf.frequency.value = 1500; ng.gain.value = breath; n.connect(nf); nf.connect(ng);
  const mix = ctx.createGain(); env(mix, t, Math.min(.05, dur * .15), vol, dur * .55, dur * .35);
  for (const F of formants) {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = F.q || 6; curve(bp.frequency, t, dur, F.f);
    const fg = ctx.createGain(); fg.gain.value = F.g ?? 1; src.connect(bp); ng.connect(bp); bp.connect(fg); fg.connect(mix);
  }
  out(mix, bus, wet); o.start(t); lfo.start(t); o.stop(t + dur + .1); lfo.stop(t + dur + .1);
}
function whistle({ t, dur, f, vol = .2, fm = 0, fmDepth = 0, wet = .08, bus = sfxBus, harm = .15 }) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
  o.type = 'sine'; o2.type = 'sine'; curve(o.frequency, t, dur, f); curve(o2.frequency, t, dur, f.map(x => x * 2)); g2.gain.value = harm;
  if (fm) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = fm; lg.gain.value = fmDepth; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + .05); }
  env(g, t, .012, vol, dur * .6, dur * .35); o.connect(g); o2.connect(g2); g2.connect(g); out(g, bus, wet);
  o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05);
}
function burst({ t, dur, f, q = 1, vol = .3, type = 'bandpass', wet = .05, bus = sfxBus }) {
  const s = noiseSrc(t, dur), fl = ctx.createBiquadFilter(), g = ctx.createGain(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  env(g, t, .004, vol, 0, dur); s.connect(fl); fl.connect(g); out(g, bus, wet);
}
function thump(t, f0 = 120, f1 = 45, dur = .16, vol = .5, bus = sfxBus) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, .003, vol, 0, dur); o.connect(g); out(g, bus); o.start(t); o.stop(t + dur + .05); }

// ---------- vozes dos animais ----------
const lin = (a, b, n = 6) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
const VOICES = {
  // Gato: "mi-a-u" — formantes passam de i (agudo) para a (aberto) e terminam em u (fechado).
  cat(age, t, mood) {
    const p = [1.55, 1.2, 1][age] * rnd(.94, 1.06), dur = [.42, .55, .7][age] * (mood === 'sad' ? 1.3 : 1);
    if (mood === 'happy' && Math.random() < .5) {                 // "mrrp": trinado curto de cumprimento
      vocal({ t, dur: .28, f0: [380 * p, 520 * p, 600 * p, 560 * p], rough: 28, vol: .45, formants: [{ f: [600, 900, 1000, 950], q: 5 }, { f: [1700, 1900, 2000, 1900], q: 7, g: .6 }] });
      return;
    }
    const f0 = mood === 'sad' ? [520, 600, 640, 560, 470, 420] : [480, 640, 720, 690, 560, 470];
    vocal({ t, dur, f0: f0.map(x => x * p), vol: .5, breath: .06, formants: [
      { f: [450, 850, 1050, 1000, 700, 480], q: 5 }, { f: [2400, 1900, 1650, 1400, 1100, 900], q: 7, g: .7 }, { f: [3200, 3100, 3000, 2900, 2800, 2700], q: 9, g: .25 }] });
  },
  // Cachorro: "au-au" — ataque ruidoso, corpo áspero e grave, queda rápida de altura.
  dog(age, t, mood) {
    const p = [2, 1.35, 1][age] * rnd(.93, 1.07);
    if (mood === 'sad') { whistle({ t, dur: .9, f: [700, 980, 1250, 1100, 900].map(x => x * p * .9), vol: .14, fm: 6, fmDepth: 25, harm: .35 }); return; }   // ganido
    for (const w of [0, .26 + rnd(0, .06)]) {
      burst({ t: t + w, dur: .04, f: 1400, q: .8, vol: .35 });
      vocal({ t: t + w + .01, dur: .17, f0: [430, 520, 470, 330, 260].map(x => x * p), rough: 48, vol: .55, breath: .25, vib: [0, 0], formants: [{ f: [650, 780, 700, 560, 480], q: 4 }, { f: [1500, 1700, 1500, 1200, 1000], q: 5, g: .6 }] });
    }
  },
  // Raposa: latidos agudos e nasais ("yip"), em série.
  fox(age, t) {
    const p = [1.4, 1.15, 1][age];
    for (let i = 0; i < 3; i++) vocal({ t: t + i * .16, dur: .12, f0: [800, 1100, 900, 700].map(x => x * p * rnd(.95, 1.05)), vol: .4, rough: 70, breath: .2, vib: [0, 0], formants: [{ f: [1400, 1700, 1500, 1200], q: 6 }, { f: [2800, 3000, 2700, 2400], q: 8, g: .5 }] });
  },
  // Coelho: quase silencioso — fungadas e um "ronco" baixinho de contentamento.
  rabbit(age, t) {
    for (let i = 0; i < 4; i++) burst({ t: t + i * .09, dur: .05, f: 3800, q: 2, vol: .18 });
    vocal({ t: t + .4, dur: .22, f0: [170, 190, 160], rough: 32, vol: .25, breath: .3, vib: [0, 0], formants: [{ f: [500, 600, 450], q: 3 }] });
  },
  // Hamster: guinchinhos agudos e rápidos.
  hamster(age, t) {
    for (let i = 0; i < 3; i++) whistle({ t: t + i * .085 + rnd(0, .02), dur: .06, f: [3400, 4300, 3900].map(x => x * rnd(.95, 1.08)), vol: .12, harm: .4, wet: .08 });
  },
  // Calopsita: assobios em frase, com trinados e às vezes o "fiu-fiu".
  bird(age, t, mood) {
    if (Math.random() < .35) { whistle({ t, dur: .22, f: lin(1900, 3600), vol: .2 }); whistle({ t: t + .3, dur: .42, f: [2200, 3500, 3700, 3000, 2000], vol: .2 }); return; }
    let w = 0; for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) { const a = rnd(2300, 3200), b = a * rnd(1.1, 1.4), d = rnd(.08, .16); whistle({ t: t + w, dur: d, f: [a, b, a * 1.05], vol: .16, fm: Math.random() < .4 ? 32 : 0, fmDepth: 180 }); w += d + rnd(.03, .08); }
  },
  // Morcego: estalidos agudos e rápidos.
  bat(age, t) { for (let i = 0; i < 6; i++) whistle({ t: t + i * .055, dur: .025, f: [7200, 5400], vol: .07, harm: 0, wet: .05 }); },
};
export function voice(kind, age = 2, mood = 'neutral', when = 0) { if (ctx) (VOICES[kind] || VOICES.cat)(age, now() + when, mood); }

// Ronronar: trem de pulsos graves (~26 Hz) com ciclo de inspiração e expiração.
let purrNode = null;
export function purr(on, kind = 'cat') {
  if (!ctx) return;
  if (on && !purrNode && (kind === 'cat' || kind === 'fox' || kind === 'rabbit' || kind === 'hamster')) {
    const t = now(), o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), br = ctx.createOscillator(), bg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = kind === 'cat' ? 26 : 34; lp.type = 'lowpass'; lp.frequency.value = kind === 'cat' ? 420 : 600; lp.Q.value = 1.2;
    br.frequency.value = .62; bg.gain.value = .12; br.connect(bg); bg.connect(g.gain); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .5);
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = noiseBuf; n.loop = true; nf.type = 'lowpass'; nf.frequency.value = 300; ng.gain.value = .25; n.connect(nf); nf.connect(ng); ng.connect(lp);
    o.connect(lp); lp.connect(g); out(g, sfxBus); o.start(t); br.start(t); n.start(t); purrNode = { o, br, n, g };
  } else if (!on && purrNode) { const p = purrNode; purrNode = null; p.g.gain.setTargetAtTime(0, now(), .15); setTimeout(() => { p.o.stop(); p.br.stop(); p.n.stop(); }, 700); }
}

// ---------- efeitos da interface ----------
const sfxRaw = {
  tap: () => whistle({ t: now(), dur: .07, f: [900, 1200], vol: .12, harm: .1, wet: .1 }),
  coin: () => { const t = now(); for (const [k, f] of [[0, 1568], [.07, 2093]]) { whistle({ t: t + k, dur: .35, f: [f, f], vol: .14, harm: .35, wet: .35 }); whistle({ t: t + k, dur: .25, f: [f * 3, f * 3], vol: .03, harm: 0, wet: .3 }); } },
  eat: () => { const t = now(); for (let i = 0; i < 6; i++) burst({ t: t + i * rnd(.11, .16), dur: rnd(.03, .06), f: rnd(1800, 3500), q: 1.2, vol: .3 }); },
  drink: () => { const t = now(); for (let i = 0; i < 5; i++) whistle({ t: t + i * .17, dur: .07, f: [1100, 420], vol: .12, harm: .2, wet: .15 }); },
  ball: () => { const t = now(); thump(t, 180, 70, .12, .4); whistle({ t, dur: .05, f: [1500, 900], vol: .05, harm: 0 }); },
  clean: () => { const t = now(); for (let i = 0; i < 3; i++) burst({ t: t + i * .12, dur: .14, f: 5000, q: .6, vol: .15, type: 'highpass' }); },
  medicine: () => { const t = now(); whistle({ t, dur: .18, f: [784, 784], vol: .12, harm: .3, wet: .3 }); whistle({ t: t + .12, dur: .3, f: [1175, 1175], vol: .12, harm: .3, wet: .3 }); },
  tweet: () => { const t = now(), n = 2 + Math.floor(Math.random() * 3), f0 = rnd(2900, 3800); for (let i = 0; i < n; i++) whistle({ t: t + i * rnd(.09, .14), dur: rnd(.05, .09), f: [f0 * rnd(.95, 1.1), f0 * rnd(1.15, 1.35)], vol: .05, harm: .05, wet: .3 }); },
  buzz: () => { const t = now(); whistle({ t, dur: rnd(.5, .9), f: [rnd(560, 640), rnd(600, 700)], fm: 23, fmDepth: 25, vol: .018, harm: .9, wet: .05 }); },
  croak: () => { const t = now(); for (let i = 0; i < 2; i++) { burst({ t: t + i * .2, dur: .13, f: 420, q: 4, vol: .12 }); thump(t + i * .2, 170, 110, .12, .08); } },
  bell: () => { const t = now(); for (const [f, d] of [[2637, .5], [3520, .35]]) whistle({ t, dur: d, f: [f, f * .995], vol: .035, harm: .15, wet: .4 }); },
  snap: () => { const t = now(); burst({ t, dur: .03, f: 3200, q: 2, vol: .12 }); thump(t, 260, 120, .05, .12); },
  pop: () => { const t = now(); thump(t, 300, 90, .06, .2); burst({ t, dur: .04, f: 2500, q: 2, vol: .1 }); },
  // Corrida de kart: bipes da largada, turbo, batida e chegada.
  beep: () => whistle({ t: now(), dur: .16, f: [660, 660], vol: .1, harm: .5, wet: .1 }),
  go: () => whistle({ t: now(), dur: .42, f: [1320, 1320], vol: .12, harm: .5, wet: .15 }),
  boost: () => { const t = now(); whistle({ t, dur: .45, f: [500, 1500], vol: .07, harm: .7, wet: .1 }); burst({ t, dur: .35, f: 1200, q: .7, vol: .12 }); },
  bump: () => { const t = now(); thump(t, 140, 60, .12, .35); burst({ t, dur: .06, f: 900, q: 1.5, vol: .12 }); },
  finish: () => { const t = now(); for (const [k, f] of [[0, 784], [.12, 988], [.24, 1175], [.36, 1568]]) whistle({ t: t + k, dur: .28, f: [f, f], vol: .1, harm: .4, wet: .3 }); },
  // Itens da corrida
  itemGet: () => { const t = now(); for (const [k, f] of [[0, 880], [.06, 1175], [.12, 1568]]) whistle({ t: t + k, dur: .14, f: [f, f], vol: .09, harm: .4, wet: .2 }); },
  tick: () => whistle({ t: now(), dur: .03, f: [1800, 1800], vol: .05, harm: .2, wet: 0 }),
  splat: () => { const t = now(); burst({ t, dur: .18, f: 700, q: 1.4, vol: .25 }); thump(t, 220, 90, .12, .25); },
  throw: () => { const t = now(); burst({ t, dur: .35, f: 1800, q: .8, vol: .14, type: 'highpass' }); whistle({ t, dur: .3, f: [900, 400], vol: .05, harm: .2 }); },
  bee: () => { const t = now(); whistle({ t, dur: 1.1, f: [230, 260], fm: 28, fmDepth: 40, vol: .05, harm: .9, wet: .05 }); },
  thunder: () => { const t = now(); burst({ t, dur: .08, f: 4000, q: .5, vol: .35, type: 'highpass' }); thump(t + .02, 90, 30, .9, .7); burst({ t: t + .05, dur: 1.2, f: 220, q: .6, vol: .4, type: 'lowpass', wet: .5 }); },
  shield: () => { const t = now(); whistle({ t, dur: .35, f: [600, 1400], vol: .07, harm: .1, wet: .4 }); },
  spin: () => { const t = now(); for (let i = 0; i < 4; i++) whistle({ t: t + i * .09, dur: .08, f: [1200 - i * 150, 900 - i * 150], vol: .06, harm: .3 }); },
  miniturbo: () => { const t = now(); burst({ t, dur: .3, f: 2500, q: 2, vol: .12 }); whistle({ t, dur: .3, f: [700, 1600], vol: .06, harm: .6 }); },
  // Fogos: assobio subindo, estouro grave abafado (longe) e estalinhos caindo.
  firework: () => { const t = now(), far = rnd(.5, 1); whistle({ t, dur: .55, f: [rnd(700, 900), rnd(1900, 2400)], vol: .025 * far, harm: .1, wet: .4 });
    thump(t + .6, 110, 38, .45, .45 * far); burst({ t: t + .6, dur: .5, f: 500, q: .7, vol: .28 * far, type: 'lowpass', wet: .5 });
    for (let i = 0; i < 9; i++) burst({ t: t + .8 + i * rnd(.05, .11), dur: .025, f: rnd(3500, 6000), q: 2, vol: .05 * far, wet: .3 }); },
};
// Motor do kart: um zumbido que acompanha a velocidade (0 a 1). engine(-1) desliga.
// Sons contínuos do kart, feitos para soar orgânicos (e não "bip" de máquina):
// - motor: serras levemente desafinadas + sub, saturação suave e filtro que abre com a rotação; a rotação
//   "treme" com ruído lento (como um motor de verdade) e há um chiado de escapamento junto;
// - derrapagem: chiado de pneu (ruído em faixa) + um guincho tonal que oscila sozinho;
// - fora da pista: ronco grave de terra.
// engine(v, extra): v de 0 a 1; extra = { drift: 0..3, off, boost, near: 0..1 (derrapagem de outro kart perto) }. engine(-1) desliga.
let eng = null;
function softClip(k = 2.2) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; }
function loopNoise() { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.loopStart = Math.random(); return n; }
export function engine(v, extra = {}) {
  if (!ctx) return;
  if (v < 0) { if (eng) { const e = eng; eng = null; for (const g of [e.g, e.dg, e.sq, e.rg, e.ng]) g.gain.setTargetAtTime(0, now(), .06); setTimeout(() => { for (const n of e.nodes) try { n.stop(); } catch {} }, 600); } return; }
  if (!eng) {
    const mk = (type, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.detune.value = det; return o; };
    const o1 = mk('sawtooth', -6), o2 = mk('sawtooth', 7), o3 = mk('triangle'), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    sh.curve = softClip(); lp.type = 'lowpass'; lp.Q.value = .8; g.gain.value = 0;
    const mixA = ctx.createGain(); mixA.gain.value = .5; o1.connect(mixA); o2.connect(mixA); const sub = ctx.createGain(); sub.gain.value = .6; o3.connect(sub);
    mixA.connect(sh); sub.connect(sh); sh.connect(lp); lp.connect(g); out(g, sfxBus);
    // tremido da rotação: ruído bem lento mexendo na afinação
    const jn = loopNoise(), jf = ctx.createBiquadFilter(), jg = ctx.createGain(); jf.type = 'lowpass'; jf.frequency.value = 9; jg.gain.value = 70; jn.connect(jf); jf.connect(jg); for (const o of [o1, o2, o3]) jg.connect(o.detune);
    // pulsos de explosão: ruído filtrado modulando o volume
    const pn = loopNoise(), pf = ctx.createBiquadFilter(), pg = ctx.createGain(); pf.type = 'lowpass'; pf.frequency.value = 40; pg.gain.value = .5; pn.connect(pf); pf.connect(pg); pg.connect(g.gain);
    // escapamento: ruído em faixa que acompanha o motor
    const xn = loopNoise(), xf = ctx.createBiquadFilter(), ng = ctx.createGain(); xf.type = 'bandpass'; xf.Q.value = 1.2; ng.gain.value = 0; xn.connect(xf); xf.connect(ng); out(ng, sfxBus);
    // derrapagem: chiado (ruído) + guincho tonal com vibrato irregular
    const dn = loopNoise(), df = ctx.createBiquadFilter(), dg = ctx.createGain(); df.type = 'bandpass'; df.Q.value = 2.5; df.frequency.value = 2000; dg.gain.value = 0; dn.connect(df); df.connect(dg); out(dg, sfxBus);
    const so = mk('sine'), sq = ctx.createGain(), vn = loopNoise(), vf = ctx.createBiquadFilter(), vg = ctx.createGain(); so.frequency.value = 1050; sq.gain.value = 0; vf.type = 'lowpass'; vf.frequency.value = 14; vg.gain.value = 900; vn.connect(vf); vf.connect(vg); vg.connect(so.frequency); so.connect(sq); out(sq, sfxBus);
    // fora da pista
    const rn = loopNoise(), rf = ctx.createBiquadFilter(), rg = ctx.createGain(); rf.type = 'lowpass'; rf.frequency.value = 320; rg.gain.value = 0; rn.connect(rf); rf.connect(rg); out(rg, sfxBus);
    const nodes = [o1, o2, o3, jn, pn, xn, dn, so, vn, rn]; for (const n of nodes) n.start();
    eng = { o1, o2, o3, lp, g, xf, ng, df, dg, so, sq, rg, nodes };
  }
  const t = now(), f = 38 + v * 92 + (extra.boost ? 18 : 0);
  for (const [o, m] of [[eng.o1, 1], [eng.o2, 1], [eng.o3, .5]]) o.frequency.setTargetAtTime(f * m, t, .12);
  eng.lp.frequency.setTargetAtTime(300 + v * 1300 + (extra.boost ? 500 : 0), t, .1);
  eng.g.gain.setTargetAtTime(.045 + v * .05, t, .12);
  eng.xf.frequency.setTargetAtTime(f * 5, t, .12); eng.ng.gain.setTargetAtTime(.02 + v * .05 + (extra.boost ? .04 : 0), t, .12);
  const d = extra.drift || 0, nd = (extra.near || 0) * .5, dv = Math.max(d ? .55 + d * .15 : 0, nd);
  eng.dg.gain.setTargetAtTime(dv * .07, t, .05); eng.df.frequency.setTargetAtTime(1700 + d * 250, t, .1);
  eng.sq.gain.setTargetAtTime(dv * .012, t, .05); eng.so.frequency.setTargetAtTime(950 + d * 120, t, .1);
  eng.rg.gain.setTargetAtTime(extra.off ? .14 * Math.min(1, v * 1.5) : 0, t, .08);
}
// Efeitos nunca quebram o jogo: sem áudio liberado (ou com o som desligado), simplesmente não tocam.
export const sfx = Object.fromEntries(Object.entries(sfxRaw).map(([k, f]) => [k, () => { if (!ctx) return; try { f(); } catch {} }]));

// ---------- ambiente ----------
let rainNode = null, windNode = null, nextAmb = 0, nextFrog = 0, nightAmb = false;
export function ambience(nowMs, { raining, night, inside, scene }) {
  if (!ctx) return;
  musicMood = raining ? 'rain' : night ? 'night' : 'day';
  const wantRain = raining && settings.sound;
  if (wantRain && !rainNode) {                                  // chuva: ruído rosa filtrado + gotas
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
    hp.type = 'highpass'; hp.frequency.value = 400; lp.type = 'lowpass'; lp.frequency.value = 2600; g.gain.value = 0; g.gain.setTargetAtTime(.5, now(), 1.2);
    s.connect(hp); hp.connect(lp); lp.connect(g); out(g, ambBus, .1); s.start(); rainNode = { s, g, lp };
  } else if (!wantRain && rainNode) { const n = rainNode; rainNode = null; n.g.gain.setTargetAtTime(0, now(), .8); setTimeout(() => n.s.stop(), 3500); }
  if (rainNode) {
    rainNode.lp.frequency.setTargetAtTime(inside ? 700 : 2600, now(), .5); rainNode.g.gain.setTargetAtTime(inside ? .35 : .5, now(), .5);
    if (Math.random() < .3) burst({ t: now() + rnd(0, .2), dur: .02, f: rnd(2500, 5000), q: 4, vol: inside ? .02 : .06, bus: ambBus });
  }
  // Vento leve lá fora (bem baixinho), que sobe e desce devagar.
  const wantWind = settings.sound && settings.ambient && !inside && scene === 'garden';
  if (wantWind && !windNode) { const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; lp.type = 'lowpass'; lp.frequency.value = 380; g.gain.value = 0; s.connect(lp); lp.connect(g); out(g, ambBus, 0); s.start(); windNode = { s, g, lp, next: 0 }; }
  else if (!wantWind && windNode) { const n = windNode; windNode = null; n.g.gain.setTargetAtTime(0, now(), .6); setTimeout(() => n.s.stop(), 3000); }
  if (windNode && nowMs > windNode.next) { windNode.next = nowMs + rnd(2500, 6000); windNode.g.gain.setTargetAtTime(rnd(.05, .16) * (raining ? .6 : 1), now(), 1.6); windNode.lp.frequency.setTargetAtTime(rnd(260, 520), now(), 2); }
  // Sapinhos coaxando ao longe nas noites e na chuva.
  if ((raining || night) && scene === 'garden' && nowMs > nextFrog && settings.ambient) { nextFrog = nowMs + rnd(9000, 22000); const t = now() + rnd(0, .5); for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) burst({ t: t + i * .22, dur: .1, f: rnd(380, 460), q: 5, vol: .035, bus: ambBus }); }
  if (nowMs > nextAmb && !raining && scene === 'garden') {
    nextAmb = nowMs + rnd(3500, 9000); const t = now();
    if (night) for (let k = 0; k < 2 + Math.floor(Math.random() * 3); k++) for (let i = 0; i < 3; i++) whistle({ t: t + k * .45 + i * .045, dur: .03, f: [4600, 4500], vol: .05, harm: 0, wet: .2, bus: ambBus });   // grilos
    else { let w = 0; const base = rnd(2600, 3800); for (let i = 0; i < 3 + Math.floor(Math.random() * 4); i++) { const d = rnd(.05, .12); whistle({ t: t + w, dur: d, f: [base * rnd(.9, 1.1), base * rnd(1.05, 1.35)], vol: .06, harm: .1, wet: .3, bus: ambBus }); w += d + rnd(.02, .07); } }   // passarinhos ao longe
  }
}

// ---------- música ----------
// Progressões e andamentos: dia (alegre, com batida suave), noite (caixinha de música) e chuva (lo-fi).
const N2F = n => 440 * 2 ** ((n - 69) / 12);
const SONGS = {
  day: { bpm: 84, swing: .12, chords: [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 55]], scale: [60, 62, 64, 67, 69, 72, 74, 76], drums: true, lead: 'keys' },
  night: { bpm: 62, swing: 0, chords: [[41, 45, 48, 52], [40, 43, 47, 50], [38, 41, 45, 48], [36, 40, 43, 47]], scale: [65, 67, 69, 72, 74, 77, 79, 81], drums: false, lead: 'bell' },
  rain: { bpm: 70, swing: .18, chords: [[45, 48, 52, 55], [41, 45, 48, 52], [36, 40, 43, 47], [43, 47, 50, 53]], scale: [57, 60, 62, 64, 67, 69, 72], drums: true, lead: 'keys' },
};
let musicMood = 'day', curMood = 'day', nextBeat = 0, beat = 0, motif = null, clock = null;
function makeMotif(song) {   // frase de 8 notas: notas do acorde nos tempos fortes, passagens nos fracos
  const m = []; for (let i = 0; i < 16; i++) m.push(Math.random() < (i % 2 ? .45 : .8) ? Math.floor(Math.random() * song.scale.length) : null); return m;
}
function keys(t, f, dur, vol, bus = musicBus) {   // piano elétrico: duas senoides com batimento leve e decaimento
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(vol * .3, t + .35); g.gain.exponentialRampToValueAtTime(.0008, t + dur + .6);
  for (const [r, a, type] of [[1, 1, 'sine'], [2.001, .25, 'sine'], [3.997, .06, 'triangle']]) { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = f * r; og.gain.value = a; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + .7); }
  lp.connect(g); out(g, bus, .45);
}
function bell(t, f, vol) {   // caixinha de música: parciais inarmônicas com decaimento longo
  for (const [r, a, d] of [[1, 1, 1.6], [2.76, .35, .7], [5.4, .12, .35]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + .005); g.gain.exponentialRampToValueAtTime(.0006, t + d); o.connect(g); out(g, musicBus, .6); o.start(t); o.stop(t + d + .05); }
}
function pad(t, notes, dur, vol) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; env(g, t, dur * .35, vol, dur * .3, dur * .5);
  for (const n of notes) for (const det of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = N2F(n + 12); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur * 1.2); }
  lp.connect(g); out(g, musicBus, .5);
}
function bass(t, n, dur, vol) { const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = N2F(n - 12); lp.type = 'lowpass'; lp.frequency.value = 500; env(g, t, .01, vol, dur * .4, dur * .5); o.connect(lp); lp.connect(g); out(g, musicBus, .1); o.start(t); o.stop(t + dur + .1); }
function drum(t, kind, vol) {
  if (kind === 'k') thump(t, 110, 42, .22, vol, musicBus);
  if (kind === 's') burst({ t, dur: .14, f: 2500, q: .7, vol: vol * .5, type: 'highpass', wet: .25, bus: musicBus });
  if (kind === 'h') burst({ t, dur: .04, f: 7000, q: .8, vol: vol * .25, type: 'highpass', bus: musicBus });
}
// Agenda as notas de um tempo (beat = colcheia). Usada ao vivo e para gravar amostras.
export let festive = false; export const setFestive = v => { festive = !!v; };
export let carnival = false; export const setCarnival = v => { carnival = !!v; };
export function scheduleBeat(t, mood, b) {
  const song = SONGS[mood], bar = Math.floor(b / 8) % 4, pos = b % 8, chord = song.chords[bar], spb = 30 / song.bpm;
  if (b % 64 === 0 || !motif) motif = makeMotif(song);
  if (pos === 0) { pad(t, chord, spb * 8, mood === 'night' ? .05 : .035); bass(t, chord[0], spb * 3, .32); }
  if (pos === 4 && mood !== 'night') bass(t, chord[mood === 'rain' ? 0 : 2], spb * 3, .24);
  if (mood !== 'night' && (pos === 2 || pos === 6)) keys(t, N2F(chord[1] + 12), spb * 1.5, .05);
  const phrase = Math.floor(b / 32) % 4, idx = motif[(b + (phrase === 2 ? 3 : 0)) % 16];   // AABA com variação na parte B
  if (idx != null && !(phrase === 3 && pos > 5)) {
    let n = song.scale[(idx + (phrase === 2 ? 2 : 0)) % song.scale.length];
    if (pos === 0) n = chord.map(x => x + 12).concat(chord.map(x => x + 24)).reduce((a, c) => Math.abs(c - n) < Math.abs(a - n) ? c : a);   // nota do acorde no tempo forte
    if (song.lead === 'bell') bell(t, N2F(n + 12), .11); else keys(t, N2F(n), spb * 1.8, .09);
  }
  if (festive && mood === 'day' && pos % 2 === 0) { burst({ t, dur: .09, f: 9000, q: 3, vol: .06, type: 'bandpass', wet: .2, bus: musicBus }); if (pos % 4 === 0) bell(t, N2F(96 + [0, 4, 7][(b >> 2) % 3]), .025); }   // guizos de Natal
  if (carnival && mood === 'day') {   // batucada de Carnaval: surdo, caixa, tamborim e apito de vez em quando
    if (pos === 0) thump(t, 70, 40, .3, .38, musicBus); if (pos === 4) thump(t, 58, 34, .35, .45, musicBus);
    burst({ t, dur: .05, f: 3800, q: 1.2, vol: pos % 2 ? .07 : .11, type: 'bandpass', wet: .15, bus: musicBus });
    if (pos === 0 || pos === 3 || pos === 6) burst({ t, dur: .03, f: 6500, q: 4, vol: .12, type: 'bandpass', bus: musicBus });
    if (b % 32 === 0) for (const k of [0, .12]) whistle({ t: t + k, dur: .09, f: [2600, 2500], vol: .02, harm: .05, wet: .2 });
  }
  if (song.drums) { if (pos === 0 || pos === 5) drum(t, 'k', .35); if (pos === 4) drum(t, 's', .35); if (mood === 'day' || pos % 2 === 0) drum(t, 'h', .3); }
  return spb * (pos % 2 ? 1 - song.swing : 1 + song.swing);
}
function startMusicClock() {   // agenda com antecedência no relógio do áudio (sem atrasos do quadro)
  clearInterval(clock); nextBeat = now() + .1;
  clock = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    if (curMood !== musicMood && beat % 8 === 0) curMood = musicMood;
    while (nextBeat < now() + .25) { if (settings.music) nextBeat += scheduleBeat(nextBeat, curMood, beat); else nextBeat += .25; beat++; }
  }, 60);
}
