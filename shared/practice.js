(() => {
'use strict';
if(!document.documentElement.dataset.instrument && location.hostname==='yuri-r2.github.io'){
  const route=location.hash.slice(1),part=/^(bass|drums)(?:\/|$)/.exec(route)?.[1] || 'guitar';
  location.replace(route?part+'/'+location.search+location.hash:'apps.html');return;
}
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const z2 = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}`;
const fmtTime = s => `${Math.floor(s / 60)}:${z2(Math.floor(s % 60))}`;
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

/* ---------- music data ---------- */
const OPEN = [64, 59, 55, 50, 45, 40]; // high e .. low E
const SNAME = ['e', 'B', 'G', 'D', 'A', 'E'];
const SLONG = ['high e', 'B', 'G', 'D', 'A', 'low E'];
const N_MIX = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const N_SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const N_FL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const IVL = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
const pcOf = (s, f) => (OPEN[s] + f) % 12;
function nn(pc) { const a = S.settings.acc; return (a === 'sharps' ? N_SH : a === 'flats' ? N_FL : N_MIX)[((pc % 12) + 12) % 12]; }
const mtof = m => S.settings.a4 * Math.pow(2, (m - 69) / 12);

/* ---------- state + persistence ---------- */
const DEF = {
  v: 1, updatedAt: 0,
  settings: { goal: 20, lefty: false, acc: 'mixed', vol: 0.8, nvol: 1, cvol: 1, muted: false, a4: 440 },
  metro: { bpm: 80, num: 4, den: 4, sub: 1, accents: [3, 1, 1, 1], sound: 'click', drum: 'rock', swing: 0, countIn: false,
    trainer: { on: false, start: 70, target: 110, step: 4, every: 4 }, gap: { on: false, play: 2, mute: 2 } },
  days: {},
  fret: { cells: {}, iv: {}, all: {}, rounds: 0, opts: { strings: [true, true, true, true, true, true], range: '0-12', nat: false, ivSet: ['b3', '3', '4', '5', 'b7', '8'] } },
  ear: { deg: { lv: 1, ans: {}, recent: [] }, iv: { lv: 1, ans: {}, recent: [] }, chord: { lv: 1, ans: {}, recent: [] } },
  changes: { a: 'A', b: 'D', hist: {} },
  tempo: [ { id: 't1', name: 'Chromatic 1-2-3-4, all strings', log: [] }, { id: 't2', name: 'A minor pentatonic, box 1, 8th notes', log: [] }, { id: 't3', name: 'Alternate picking on one string, 16ths', log: [] } ],
  band: { bass: {setup:'fingers',noteNames:false,checks:{},passages:{},study:'bass-release',guide:true,tempo:{},best:{},mix:'both',click:false}, drums: {setup:'kit',checks:{},passages:{},study:'drum-inversions',guide:true,tempo:{},best:{},mix:'both',click:false} },
  riffs: [], repertoire: { saved: [] }, ex: {}, exskip: [], learn: {},
  routines: {}, rtPick: 'auto', journal: {}, exlog: [], exfav: [], practice: { resume: null, spots: [] },
  ui: { instrument:'guitar', riffLibrary: { query: '', genre: 'all', tuning: 'standard', saved: false }, exQuery: '', exMore: false, chordRef: { group: 'open', openRoot: 'all', genre: 'all', labels: 'finger', extras: false }, voBrowser: { family: 'all', style: 'all', query: '', saved: false, labels: 'degree' }, planMinutes: 0, focusEx: '', voKey: 0, fmode: 'find', emode: 'deg', xkey: 9, xscale: 'minPent', xlab: 'notes', xchord: true, xpos: 0, tuning: 0, tmode: 'pluck', tnmode: 'auto', exid: '', exlabels: 'finger', exopts: { fingers: true, loop: true, count: true, guide: true, backing: true, click: true, ladder: false, keycycle: false } }
};
function merge(def, src) {
  if (Array.isArray(def)) return Array.isArray(src) ? src : JSON.parse(JSON.stringify(def));
  if (def && typeof def === 'object') {
    const s = (src && typeof src === 'object' && !Array.isArray(src)) ? src : {};
    const o = {};
    for (const k of Object.keys(def)) o[k] = merge(def[k], s[k]);
    for (const k of Object.keys(s)) if (!(k in o)) o[k] = s[k];
    return o;
  }
  return (src === undefined || src === null) ? def : src;
}
const APP=document.documentElement.dataset.instrument || '';
const LS=APP?'pocket-rehearsal.'+APP+'.v1':'fretlab.v1';
function instrumentState(raw){
  if(!APP || !raw)return raw;
  const data=APP==='guitar'?{...raw}:{settings:raw.settings,metro:raw.metro};
  data.ui=APP==='guitar'?{...raw.ui,instrument:APP}:{instrument:APP};
  data.band=APP==='guitar'?{}:{[APP]:raw.band?.[APP]};
  data.days={};
  for(const [day,record] of Object.entries(raw.days || {})){
    const seconds=studioSeconds(record,APP);
    if(seconds)data.days[day]={s:seconds,m:Object.fromEntries(Object.entries(record.m || {}).filter(([route])=>studioOf(route)===APP))};
  }
  return data;
}
let S;
try {
  const own=localStorage.getItem(LS);
  S=merge(DEF,own?JSON.parse(own):instrumentState(JSON.parse(localStorage.getItem('fretlab.v1') || 'null')));
} catch (e) { S = merge(DEF, null); }
let saveT = null, dbRef = null, dbBusy = false, dbDirty = false;
function save() { S.updatedAt = Date.now(); clearTimeout(saveT); saveT = setTimeout(flush, 1500); }
function prune() {
  const keys = Object.keys(S.days).sort(); while (keys.length > 400) delete S.days[keys.shift()];
  for (const k of Object.keys(S.changes.hist)) if (S.changes.hist[k].length > 60) S.changes.hist[k] = S.changes.hist[k].slice(-60);
  for (const t of S.tempo) if (t.log.length > 60) t.log = t.log.slice(-60);
  const rk = Object.keys(S.routines).sort(); while (rk.length > 120) delete S.routines[rk.shift()];
}
function flush() {
  prune();
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  if (dbRef) { dbDirty = true; pumpDb(); }
}
async function pumpDb() {
  if (dbBusy || !dbDirty || !dbRef) return;
  dbBusy = true; dbDirty = false;
  try {
    await dbRef.set({ state: JSON.parse(JSON.stringify(S)), updatedAt: S.updatedAt });
    setSync(true);
  } catch (e) {
    const code = e && e.code;
    if (code === 'unavailable' || code === 'resource_exhausted') {
      dbDirty = true; dbBusy = false;
      setTimeout(pumpDb, 2000 + Math.random() * 2000); return;
    }
    dbRef = null; setSync(false);
  }
  dbBusy = false;
  if (dbDirty) pumpDb();
}
function setSync(acct) {
  const el = $('#syncStatus');
  el.classList.toggle('acct', !!acct);
  el.querySelector('span').textContent = acct ? 'Progress is saved to your account, so it follows you to other devices.' : 'Progress is saved in this browser.';
}
async function initDb() {
  try {
    if (APP || !window.claude || typeof window.claude.use !== 'function') return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id();
    if (!id) return;
    const ref = db.doc('data/users/' + id + '/progress');
    const snap = await ref.get();
    const remote = snap.exists ? snap.data() : null;
    if (remote && remote.state && (remote.updatedAt || 0) > (S.updatedAt || 0)) {
      S = merge(DEF, JSON.parse(JSON.stringify(remote.state)));
      try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
      if(!location.hash)curTab=tabFromHash();
      refreshAll();
    }
    dbRef = ref; setSync(true);
    if (S.updatedAt > 0 && (!remote || (remote.updatedAt || 0) < S.updatedAt)) { dbDirty = true; pumpDb(); }
  } catch (e) { /* stay on device storage */ }
}

/* ---------- practice time ---------- */
let lastAct = 0, curTab = 'today', tickN = 0;
const markActive = () => { lastAct = Date.now(); };
document.addEventListener('pointerdown', markActive, true);
document.addEventListener('keydown', markActive, true);
function todayRec() { const k = dayKey(); return S.days[k] || (S.days[k] = { s: 0, m: {} }); }
setInterval(() => {
  const vis = document.visibilityState === 'visible';
  const active = bandRun || M.running || P.running || (R.running && !R.paused) || (vis && Date.now() - lastAct < 45000);
  if (active) {
    const d = todayRec(); d.s++; d.m[curTab] = (d.m[curTab] || 0) + 1;
    tickN++;
    if (tickN % 5 === 0) renderHeaderStats();
    if (tickN % 30 === 0) save();
    if (curTab === 'today' && tickN % 10 === 0) renderTodayStats();
  }
  routineTick();
}, 1000);
function studioSeconds(d,part=S.ui.instrument){
  if(!d)return 0;
  const forPart=p=>Object.entries(d.m||{}).reduce((sum,[route,n])=>sum+(route===p||route.startsWith(p+'/')?n:0),0);
  return part==='guitar'?Math.max(0,(d.s||0)-forPart('bass')-forPart('drums')):forPart(part);
}
function minutesOn(k){return Math.floor(studioSeconds(S.days[k])/60);}
function streak() {
  const goal = S.settings.goal * 60; let n = 0; const d = new Date();
  const met = k => studioSeconds(S.days[k]) >= goal;
  if (!met(dayKey(d))) d.setDate(d.getDate() - 1);
  while (met(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function ringSet(el, frac) { const c = 2 * Math.PI * 15; el.setAttribute('stroke-dasharray', `${Math.min(1, frac) * c} ${c}`); }
function renderHeaderStats() {
  const m = minutesOn(dayKey());
  $('#hdrMin').textContent = m; $('#hdrGoal').textContent = S.settings.goal; $('#hdrStreak').textContent = streak();
  ringSet($('#hdrRing'), m / S.settings.goal);
}

/* ---------- audio ---------- */
const AU = { ctx: null, master: null, noise: null, ks: new Map(), pick: 0 };
function ac() {
  if (!AU.ctx || AU.ctx.state === 'closed') {
    const C = window.AudioContext || window.webkitAudioContext;
    AU.ctx = new C();
    AU.master = AU.ctx.createGain(); AU.notes = AU.ctx.createGain(); AU.click = AU.ctx.createGain();
    AU.percussion = new Map();
    AU.notes.connect(AU.master); AU.click.connect(AU.master); volApply(true);
    const comp = AU.ctx.createDynamicsCompressor();
    comp.threshold.value = -7;
    comp.knee.value = 6;
    comp.ratio.value = 8;
    comp.attack.value = 0.003;
    comp.release.value = 0.085;
    const limiter = AU.ctx.createWaveShaper();
    // Leave normal peaks untouched and round off transients the compressor cannot catch.
    limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const input = i / 1024 - 1;
      const knee = Math.max(0, (Math.abs(input) - 0.75) * 4);
      return input - Math.sign(input) * 0.0625 * knee ** 4;
    });
    AU.master.connect(comp);
    comp.connect(limiter);
    limiter.connect(AU.ctx.destination);
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const len = AU.ctx.sampleRate; const nb = AU.ctx.createBuffer(1, len, AU.ctx.sampleRate); const nd = new Float32Array(len);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    nb.copyToChannel(nd, 0);
    AU.noise = nb;
    AU.ctx.addEventListener('statechange', () => {
      if (bandRun && AU.ctx.state !== 'running') audioBlocked();
      if (AU.ctx.state === 'running') { clearTimeout(AU.check); AU.check = null; AU.blocked = false; volRender(); }
    });
  }
  audioResume();
  return AU.ctx;
}
function audioBlocked() {
  if (!AU.ctx || AU.ctx.state === 'running') return;
  if (P.running) exPause();
  if (M.running) mStop();
  bandStop();
  if (AU.blocked) return;
  AU.blocked = true;
  requestAnimationFrame(() => {
    if(!AU.blocked)return;
    $('#volPop').hidden = false; $('#volBtn').setAttribute('aria-expanded', 'true'); volRender();
  });
}
function audioResume() {
  const c = AU.ctx;
  if (!c || c.state === 'closed') return;
  if (c.state === 'running') { clearTimeout(AU.check); AU.check = null; if(AU.blocked){AU.blocked=false;volRender();} return; }
  try { c.resume().catch(() => { if (c === AU.ctx) audioBlocked(); }); } catch (e) { audioBlocked(); }
  if (!AU.check) AU.check = setTimeout(() => { AU.check = null; if (c === AU.ctx) audioBlocked(); }, 1200);
}
for (const event of ['touchend', 'click', 'keydown']) document.addEventListener(event, e => { if (e.isTrusted) audioResume(); }, { capture: true, passive: true });
function bus(parent) { const g = AU.ctx.createGain(); g.connect(parent || AU.notes); return g; }
function volApply(immediate = false) {
  if (!AU.ctx) return; const t = AU.ctx.currentTime, st = S.settings;
  const set = (node, value) => {
    node.gain.cancelScheduledValues(t);
    if (immediate) node.gain.setValueAtTime(value, t);
    else node.gain.setTargetAtTime(value, t, 0.018);
  };
  const channelGain = value => Math.pow(clamp(value ?? 1, 0, 1.5), 1.5);
  set(AU.master, st.muted ? 0 : Math.pow(clamp(st.vol, 0, 1), 1.6) * 0.82);
  set(AU.notes, channelGain(st.nvol) * 0.92);
  set(AU.click, channelGain(st.cvol));
}
function killBus(g) { if (!g || !AU.ctx) return; try { g.gain.cancelScheduledValues(0); g.gain.setValueAtTime(g.gain.value, AU.ctx.currentTime); g.gain.linearRampToValueAtTime(0, AU.ctx.currentTime + 0.03); setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 120); } catch (e) {} }
function ksBuffer(m, dur = 1.8, variant = 0) {
  const seconds = Math.max(2.2, Math.ceil((dur + 0.04) * 2) / 2);
  const c = AU.ctx, sr = c.sampleRate, f = mtof(m);
  const key = m + '@' + S.settings.a4 + ':' + sr + ':' + seconds + ':' + variant;
  if (AU.ks.has(key)) return AU.ks.get(key);
  const w = 2 * Math.PI * f / sr, damping = clamp(0.42 - (m - 40) * 0.006, 0.1, 0.42);
  const phase = Math.atan2(damping * Math.sin(w), 1 - damping + damping * Math.cos(w)) / w;
  const N = Math.max(2, Math.floor(sr / f - phase) - 1), fraction = sr / f - phase - N;
  // Compensate the damping filter's phase as well as the fractional string length.
  const eta = Math.tan(w * fraction / 2) / Math.tan(w / 2), ap = (1 - eta) / (1 + eta);
  const decay = Math.pow(0.001, 1 / (f * clamp(5.8 - (m - 40) * 0.055, 2.8, 6.2)));
  const len = Math.ceil(sr * seconds), b = c.createBuffer(1, len, sr), d = new Float32Array(len);
  const line = new Float32Array(N), noise = new Float32Array(N), position = 0.2 + variant * 0.013, pick = Math.max(1, Math.round(N * position));
  let seed = (m * 2654435761 + variant * 1013904223) >>> 0, smooth = 0, mean = 0;
  for (let i = 0; i < N; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    smooth = smooth * 0.6 + (seed / 2147483648 - 1) * 0.4; noise[i] = smooth;
  }
  for (let i = 0; i < N; i++) {
    const x = i / N, triangle = x < position ? x / position : (1 - x) / (1 - position);
    line[i] = 0.65 * (triangle * 2 - 1) + 0.35 * (noise[i] - noise[(i + N - pick) % N]); mean += line[i];
  }
  for (let i = 0; i < N; i++) line[i] -= mean / N;
  let previous = line[N - 1], apIn = 0, apOut = 0, index = 0;
  for (let i = 0; i < len; i++) {
    const value = line[index], filtered = decay * ((1 - damping) * value + damping * previous);
    const next = ap * filtered + apIn - ap * apOut;
    previous = value; apIn = filtered; apOut = next; line[index] = next;
    d[i] = value; if (++index === N) index = 0;
  }
  let peak = 0, energy = 0; const window = Math.min(len, Math.round(sr * 0.06));
  for (let i = 0; i < len; i++) { peak = Math.max(peak, Math.abs(d[i])); if (i < window) energy += d[i] * d[i]; }
  const level = Math.min(0.8 / peak, 0.24 / Math.sqrt(energy / window));
  for (let i = 0; i < len; i++) d[i] *= level;
  b.copyToChannel(d, 0);
  if (AU.ks.size >= 96) AU.ks.delete(AU.ks.keys().next().value);
  AU.ks.set(key, b);
  return b;
}
function pluck(m, t, dest, gain = 0.7, dur = 1.8) {
  const c = ac(); t = t || c.currentTime;
  const src = c.createBufferSource(); src.buffer = ksBuffer(m, dur, AU.pick++ % 3);
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 0.5;
  const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 220; body.Q.value = 0.65; body.gain.value = 1.8;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
  const f = mtof(m), strength = clamp(gain, 0.2, 1);
  lp.frequency.setValueAtTime(Math.min(c.sampleRate * 0.4, Math.max(2500, f * 6) * (0.7 + strength * 0.3)), t);
  lp.frequency.exponentialRampToValueAtTime(Math.min(c.sampleRate * 0.4, Math.max(1450, f * 3.2)), t + Math.min(0.22, dur * 0.6));
  const release = Math.min(0.18, dur * 0.45), g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.003);
  g.gain.setValueAtTime(gain, t + Math.max(0.003, dur - release)); g.gain.exponentialRampToValueAtTime(0.00001, t + dur);
  src.connect(hp); hp.connect(body); body.connect(lp); lp.connect(g); g.connect(dest || AU.notes);
  src.onended = () => { src.disconnect(); hp.disconnect(); body.disconnect(); lp.disconnect(); g.disconnect(); };
  src.start(t); src.stop(t + dur + 0.02);
}
function strum(ms, t, dest, gap = 0.028, gain = 0.5, dur = 1.6) { const level = gain * Math.min(1, Math.sqrt(3 / ms.length)); ms.forEach((m, i) => pluck(m, t + i * gap, dest, level * (1 - i * 0.025), dur)); }
const CLICK_ACCENTS = [0.58, 1, 1.15, 1.32];
const CLICK_SOUNDS = {
  click: { pitches: [1060, 1330, 1540, 1810], decay: 0.018, overtone: 2.19, color: 0.28, bend: 0.04 },
  wood: { pitches: [620, 780, 950, 1150], decay: 0.026, overtone: 2.74, color: 0.42, bend: 0.1 },
  beep: { pitches: [660, 880, 1100, 1320], decay: 0.033, overtone: 2, color: 0.12, bend: 0 }
};
function percussionBuffer(sound, accent) {
  const key = sound + ':' + accent;
  if (AU.percussion.has(key)) return AU.percussion.get(key);
  const c = AU.ctx, rate = c.sampleRate, voice = CLICK_SOUNDS[sound];
  const duration = voice ? 0.12 : { kick: 0.29, snare: 0.21, hat: 0.065, tom: 0.32, openHat: 0.23 }[sound];
  const samples = new Float32Array(Math.ceil(duration * rate));
  const attackSamples = Math.round(0.045 * rate);
  let phase = 0, noiseLow = 0, noiseMid = 0, seed = 14771, peak = 0, energy = 0;
  const lowAlpha = 1 - Math.exp(-2 * Math.PI * 1100 / rate);
  const midAlpha = 1 - Math.exp(-2 * Math.PI * 4200 / rate);
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    let sample;
    if (voice) {
      phase += 2 * Math.PI * voice.pitches[accent] * (1 + voice.bend * Math.exp(-t / 0.008)) / rate;
      sample = Math.sin(phase) * Math.exp(-t / voice.decay)
        + voice.color * Math.sin(phase * voice.overtone) * Math.exp(-t / 0.009);
    } else {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      noiseLow += lowAlpha * (noise - noiseLow);
      noiseMid += midAlpha * (noise - noiseMid);
      if (sound === 'kick') {
        const pitch = 53 + 104 * Math.exp(-t / 0.027);
        phase += 2 * Math.PI * pitch / rate;
        sample = Math.sin(phase) * Math.exp(-t / 0.068)
          + 0.18 * Math.sin(2 * phase) * Math.exp(-t / 0.027)
          + 0.13 * (noiseMid - noiseLow) * Math.exp(-t / 0.009);
      } else if (sound === 'tom') {
        phase += 2*Math.PI*(102+47*Math.exp(-t/.038))/rate;
        sample=Math.sin(phase)*Math.exp(-t/.093)+.29*Math.sin(1.52*phase)*Math.exp(-t/.046)+.13*noiseMid*Math.exp(-t/.012);
      } else if (sound === 'snare') {
        phase += 2 * Math.PI * (172 + 34 * Math.exp(-t / 0.018)) / rate;
        sample = 0.5 * Math.sin(phase) * Math.exp(-t / 0.027)
          + (noiseMid - noiseLow + 0.35 * (noise - noiseMid)) * Math.exp(-t / 0.045);
      } else {
        const shimmer = 0.75 + 0.13 * Math.sin(2 * Math.PI * 391 * t) + 0.12 * Math.sin(2 * Math.PI * 647 * t);
        sample = (noise - noiseMid) * shimmer * Math.exp(-t / (sound === 'openHat' ? 0.055 : 0.014));
      }
    }
    sample *= Math.min(1, t / 0.0015, (duration - t) / 0.012);
    samples[i] = sample;
    peak = Math.max(peak, Math.abs(sample));
    if (i < attackSamples) energy += sample * sample;
  }
  const target = voice ? 0.175 : { kick: 0.24, snare: 0.23, hat: 0.20, tom: 0.21, openHat: 0.17 }[sound];
  // Match the audible attack rather than the peak of a short transient.
  const gain = Math.min(0.74 / peak, target / Math.sqrt(energy / attackSamples));
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  const buffer = c.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  AU.percussion.set(key, buffer);
  return buffer;
}
function playPercussion(sound, t, dest, gain, accent = 0) {
  const c = AU.ctx, source = c.createBufferSource(), level = c.createGain();
  source.buffer = percussionBuffer(sound, accent);
  level.gain.value = gain;
  source.connect(level);
  level.connect(dest || AU.click);
  source.onended = () => { source.disconnect(); level.disconnect(); };
  source.start(t);
}
function playClick(sound, t, l, dest) {
  const accent = l >= 3 ? 3 : l >= 2 ? 2 : l >= 1 ? 1 : 0;
  playPercussion(sound, t, dest, CLICK_ACCENTS[accent], accent);
}
const SND = {
  click: (t, l, d) => playClick('click', t, l, d),
  wood: (t, l, d) => playClick('wood', t, l, d),
  beep: (t, l, d) => playClick('beep', t, l, d),
  kick: (t, v, d) => playPercussion('kick', t, d, v),
  tom: (t, v, d) => playPercussion('tom', t, d, v),
  snare: (t, v, d) => playPercussion('snare', t, d, v),
  hat: (t, v, d, open) => playPercussion(open ? 'openHat' : 'hat', t, d, v)
};
function tone(m, dest, type = 'warm') {
  const c = ac(); const f = mtof(m); const out = c.createGain(); out.gain.value = 0; out.connect(dest || AU.notes);
  const nodes = [];
  const add = (freq, wave, gain) => { const o = c.createOscillator(); o.type = wave; o.frequency.value = freq; const g = c.createGain(); g.gain.value = gain; o.connect(g); g.connect(out); o.start(); nodes.push(o); };
  if (type === 'pure') { add(f, 'sine', 0.5); add(f * 2, 'sine', 0.08); }
  else if (type === 'fifth') { add(f, 'triangle', 0.35); add(f * 1.5, 'triangle', 0.2); add(f / 2, 'sine', 0.25); }
  else { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; out.disconnect(); out.connect(lp); lp.connect(dest || AU.notes); add(f, 'sawtooth', 0.18); add(f * 1.003, 'sawtooth', 0.12); add(f / 2, 'sine', 0.3); }
  out.gain.linearRampToValueAtTime(0.7, c.currentTime + 0.15);
  return { stop() { const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 0.2); setTimeout(() => { nodes.forEach(o => { try { o.stop(); } catch (e) {} }); try { out.disconnect(); } catch (e) {} }, 300); } };
}
function chime() { const c = ac(); const t = c.currentTime + 0.02; pluck(76, t, null, 0.6, 1.2); pluck(83, t + 0.16, null, 0.6, 1.4); }

/* ---------- metronome engine ---------- */
const M = { running: false, beat: 0, bar: 0, next: 0, timer: null, bus: null, q: [], taps: [], changed: false };
const DRUM = {
  rock: { k: [0, 4, 5], s: [2, 6], h: [0, 1, 2, 3, 4, 5, 6, 7] },
  half: { k: [0, 3], s: [4], h: [0, 1, 2, 3, 4, 5, 6, 7] },
  four: { k: [0, 2, 4, 6], s: [2, 6], h: [1, 3, 5, 7], o: true },
  funk: { k: [0, 3, 5], s: [2, 6], h: [0, 1, 2, 3, 4, 5, 6, 7] },
  shuffle: { k: [0, 4], s: [2, 6], h: [0, 1, 2, 3, 4, 5, 6, 7] }
};
function drumHits(slot, cfg) {
  if (cfg.num === 4 && cfg.den === 4) { const p = DRUM[cfg.drum] || DRUM.rock; return { k: p.k.includes(slot), s: p.s.includes(slot), h: p.h.includes(slot), o: !!p.o }; }
  const per = cfg.den === 4 ? 2 : 1, beat = Math.floor(slot / per), on = slot % per === 0;
  let sb = cfg.accents.map((a, i) => (i > 0 && a >= 2) ? i : -1).filter(i => i >= 0);
  if (!sb.length) sb = cfg.num === 3 ? [1, 2] : [Math.floor(cfg.num / 2)];
  return { k: slot === 0, s: on && sb.includes(beat), h: true, o: false };
}
function defaultAccents(num, den) {
  if (den === 8 && num === 6) return [3, 1, 1, 2, 1, 1];
  if (den === 8 && num === 7) return [3, 1, 2, 1, 2, 1, 1];
  return Array.from({ length: num }, (_, i) => i === 0 ? 3 : 1);
}
function mStart() {
  bandStop();
  ac(); if (M.running) return;
  if (P.running) exPause();
  const cfg = S.metro;
  if (cfg.trainer.on) { cfg.bpm = cfg.trainer.start; renderBpm(); }
  M.bus = bus(AU.click); M.beat = 0; M.bar = cfg.countIn ? -1 : 0; M.next = AU.ctx.currentTime + 0.08; M.running = true; M.q.length = 0;
  M.timer = setInterval(mSched, 25); mSched(); requestAnimationFrame(mDraw); renderTransport();
}
function mStop() {
  if (!M.running) return;
  clearInterval(M.timer); killBus(M.bus); M.bus = null; M.running = false; M.q.length = 0;
  renderTransport(); clearBeatUI();
}
function mToggle() { M.running ? mStop() : mStart(); }
function mSched() {
  const c = AU.ctx;
  while (M.next < c.currentTime + 0.12) {
    mBeat(M.next);
    const cfg = S.metro; M.next += 60 / cfg.bpm; M.beat++;
    if (M.beat >= cfg.num) { M.beat = 0; M.bar++; mBarEnd(); }
  }
}
function mBarEnd() {
  const cfg = S.metro, tr = cfg.trainer;
  if (tr.on && M.bar > 0 && M.bar % Math.max(1, tr.every) === 0 && cfg.bpm < tr.target) { cfg.bpm = Math.min(tr.target, cfg.bpm + Math.max(1, tr.step)); M.changed = true; }
}
function mBeat(t) {
  const cfg = S.metro, spb = 60 / cfg.bpm, bar = M.bar, beat = M.beat, d = M.bus;
  const counting = bar < 0;
  const cyc = Math.max(1, cfg.gap.play + cfg.gap.mute);
  const muted = !counting && cfg.gap.on && (bar % cyc) >= cfg.gap.play;
  const lvl = cfg.accents[beat] ?? 1;
  const snd = cfg.sound;
  const sw = (snd === 'drums' && cfg.drum === 'shuffle') ? 1 : cfg.swing / 100;
  const off8 = 0.5 + sw / 6;
  if (counting) SND.beep(t, beat === 0 ? 3 : 1, d);
  else if (!muted && snd !== 'none') {
    if (snd === 'drums') {
      const slots = cfg.den === 4 ? [[0, 0], [1, off8]] : [[0, 0]];
      for (const [k, off] of slots) {
        const slot = cfg.den === 4 ? beat * 2 + k : beat;
        const h = drumHits(slot, cfg), tt = t + off * spb;
        if (h.k) SND.kick(tt, 0.95, d);
        if (h.s) SND.snare(tt, 0.7, d);
        if (h.h) SND.hat(tt, slot % 2 ? 0.22 : 0.32, d, h.o);
      }
    } else {
      for (let k = 0; k < cfg.sub; k++) {
        const off = (cfg.sub === 2 && k === 1) ? off8 : k / cfg.sub;
        const l = k === 0 ? lvl : 0.5;
        if (k === 0 && lvl === 0) continue;
        SND[snd](t + off * spb, l, d);
      }
    }
  }
  M.q.push({ t, beat, bar, muted, counting, lvl });
}
function mDraw() {
  if (!M.running) return;
  const now = AU.ctx.currentTime; let ev = null;
  while (M.q.length && M.q[0].t <= now) ev = M.q.shift();
  if (ev) beatUI(ev);
  if (M.changed) { M.changed = false; renderBpm(); save(); }
  requestAnimationFrame(mDraw);
}
let pulseT;
function beatUI(ev) {
  const p = $('#pulse'); p.className = 'pulse on' + (ev.beat === 0 ? ' acc' : '');
  clearTimeout(pulseT); pulseT = setTimeout(() => { p.className = 'pulse'; }, 110);
  $$('#beats .beat').forEach((b, i) => { b.classList.toggle('on', i === ev.beat); b.classList.toggle('acc', i === ev.beat && ev.beat === 0); });
  const cfg = S.metro;
  let txt = ev.counting ? `Count-in · ${ev.beat + 1}` : `Bar ${ev.bar + 1} · beat ${ev.beat + 1}`;
  if (ev.muted) txt += ' · silent, keep playing';
  if (!ev.counting && cfg.trainer.on) txt += cfg.bpm >= cfg.trainer.target ? ' · target reached' : ` · next +${cfg.trainer.step} in ${cfg.trainer.every - (ev.bar % cfg.trainer.every)} bar(s)`;
  $('#barInfo').textContent = txt;
}
function clearBeatUI() { $$('#beats .beat').forEach(b => b.classList.remove('on', 'acc')); $('#barInfo').textContent = 'Stopped'; $('#pulse').className = 'pulse'; }
function tempoName(b) { return b < 60 ? 'Largo' : b < 76 ? 'Adagio' : b < 108 ? 'Andante' : b < 120 ? 'Moderato' : b < 168 ? 'Allegro' : 'Presto'; }
function setBpm(v) { S.metro.bpm = clamp(Math.round(v), 30, 260); renderBpm(); save(); }
function renderBpm() {
  const b = S.metro.bpm;
  $('#bpmBig').textContent = b; $('#bpmSlider').value = b; $('#tempoName').textContent = tempoName(b);
  renderMini();
}
function playerVisible() { return !!P.ex && curTab === P.host && !$('#exPlayer').hidden; }
function renderMini() {
  const band=curTab==='bass' || curTab==='drums', player=playerVisible();
  const running=band?!!bandRun:player?P.running:M.running;
  const bpm=band?bandTempo(curTab,bandStudy(curTab)):player?P.bpm:S.metro.bpm;
  $('#miniContext').textContent=band?bandNames[curTab]:player?'Practice':'Metronome';
  $('#miniBpm').innerHTML=bpm+'<span class="unit">bpm</span>';
  $('#miniBpm').title=band || player?'Change exercise tempo':'Open metronome';
  $('#miniBpm').setAttribute('aria-label',(band || player?'Exercise tempo: ':'Metronome tempo: ')+bpm+' bpm');
  $('#miniIcon').setAttribute('d', running ? 'M3 2h3v10H3zM8 2h3v10H8z' : 'M3 1.5v11l9-5.5z');
  $('#miniPlay').setAttribute('aria-label', (running ? (player ? 'Pause ' : 'Stop ') : 'Start ') + (band || player ? 'exercise' : 'metronome'));
}
function renderTransport() {
  renderMini();
  $('#mPlay').textContent = M.running ? 'Stop' : 'Start';
}
function renderBeats() {
  const cfg = S.metro, w = $('#beats'); w.innerHTML = '';
  cfg.accents.forEach((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'beat'; b.dataset.l = l; b.dataset.i = i; b.setAttribute('aria-label', `Beat ${i + 1}, ${['silent', 'normal', 'medium accent', 'strong accent'][l]}`); w.appendChild(b); });
}
function renderMetro() {
  const cfg = S.metro; renderBpm(); renderBeats();
  $('#mSig').value = `${cfg.num}/${cfg.den}`;
  $$('#mSub button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === cfg.sub));
  $$('#mSound button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === cfg.sound));
  $('#mDrumWrap').hidden = cfg.sound !== 'drums'; $('#mDrum').value = cfg.drum;
  $('#mSwing').value = cfg.swing; $('#mSwingV').textContent = cfg.swing + '%';
  $('#mCount').checked = cfg.countIn;
  $('#trOn').checked = cfg.trainer.on; $('#trStart').value = cfg.trainer.start; $('#trTarget').value = cfg.trainer.target; $('#trStep').value = cfg.trainer.step; $('#trEvery').value = cfg.trainer.every;
  $('#gpOn').checked = cfg.gap.on; $('#gpPlay').value = cfg.gap.play; $('#gpMute').value = cfg.gap.mute;
  renderTempoLog(); renderTransport();
}
function sparkSvg(vals, w = 120, h = 30) {
  if (!vals.length) return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"></svg>`;
  const mn = Math.min(...vals), mx = Math.max(...vals), span = Math.max(1, mx - mn);
  const pts = vals.map((v, i) => [vals.length === 1 ? w / 2 : 4 + i * (w - 8) / (vals.length - 1), h - 5 - (v - mn) / span * (h - 10)]);
  const line = pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
  const last = pts[pts.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3" fill="var(--accent)"/></svg>`;
}
function renderTempoLog() {
  const w = $('#tlog');
  w.innerHTML = S.tempo.map(t => {
    const vals = t.log.map(e => e.bpm); const best = vals.length ? Math.max(...vals) : null;
    return `<div class="item" data-id="${esc(t.id)}"><div style="min-width:0"><div style="font-weight:500">${esc(t.name)}</div><div class="small muted">${best ? `Best ${best} bpm · last ${vals[vals.length - 1]} bpm on ${esc(t.log[t.log.length - 1].d)}` : 'No tempos logged yet'}</div></div>${sparkSvg(vals.slice(-14))}<div class="row" style="gap:4px"><button class="btn" data-act="log" type="button">Log ${S.metro.bpm}</button><button class="btn" data-act="use" type="button" title="Set the metronome to your best">${best ? 'Use best' : 'Delete'}</button></div></div>`;
  }).join('') || '<p class="small muted">Add an exercise to start tracking tempos.</p>';
}

/* ---------- fretboard renderer ---------- */
function makeBoard(host, onTap) {
  const b = { host, onTap, from: 0, to: 12, markers: [], win: null };
  host.addEventListener('click', e => { const r = e.target.closest('[data-s]'); if (!r) return; b.onTap && b.onTap(+r.dataset.s, +r.dataset.f); });
  b.draw = function (o = {}) {
    Object.assign(b, o); b.names = o.names || null;
    const lefty = S.settings.lefty, from = b.from, to = b.to, startF = Math.max(from, 1);
    const G = 18, padL = from === 0 ? 36 : 8, fw = 50, sh = 27, top = 20;
    const base = G + padL, endX = base + (to - startF + 1) * fw;
    const W = endX + 10, H = top + 5 * sh + 38;
    const X = x => lefty ? W - x : x;
    const cx = f => f === 0 ? G + padL / 2 - 1 : base + (f - startF) * fw + fw / 2;
    const y0 = top - 12, y1 = top + 5 * sh + 12;
    const rx = (a, c) => Math.min(X(a), X(c));
    let s = `<svg class="fb" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Fretboard, frets ${from} to ${to}">`;
    s += `<rect class="fb-wood" x="${rx(base, endX)}" y="${y0}" width="${endX - base}" height="${y1 - y0}" rx="3"/>`;
    if (b.win) {
      let [lo, hi] = b.win; lo = Math.max(lo, from); hi = Math.min(hi, to);
      if (hi >= lo) { const xa = lo === 0 ? G + 2 : cx(lo) - fw / 2 + 2, xb = cx(hi) + fw / 2 - 2; s += `<rect class="fb-win" x="${rx(xa, xb)}" y="${y0 - 6}" width="${Math.abs(xb - xa)}" height="${y1 - y0 + 12}" rx="9"/>`; }
    }
    for (const f of [3, 5, 7, 9, 12, 15, 17, 19]) {
      if (f < startF || f > to) continue; const x = X(cx(f));
      if (f === 12) s += `<circle class="fb-inlay" cx="${x}" cy="${top + 1.5 * sh}" r="5"/><circle class="fb-inlay" cx="${x}" cy="${top + 3.5 * sh}" r="5"/>`;
      else s += `<circle class="fb-inlay" cx="${x}" cy="${top + 2.5 * sh}" r="5"/>`;
    }
    for (let f = startF; f <= to; f++) { const x = X(base + (f - startF + 1) * fw); s += `<line class="fb-fret" x1="${x}" y1="${y0}" x2="${x}" y2="${y1}"/>`; }
    if (from === 0) s += `<rect class="fb-nut" x="${X(base) - 3}" y="${y0}" width="6" height="${y1 - y0}" rx="1"/>`;
    else s += `<line class="fb-edge" x1="${X(base)}" y1="${y0}" x2="${X(base)}" y2="${y1}"/>`;
    for (let i = 0; i < 6; i++) { const y = top + i * sh; s += `<line class="fb-str" x1="${X(from === 0 ? G + 4 : base)}" y1="${y}" x2="${X(endX)}" y2="${y}" stroke-width="${(0.7 + i * 0.38).toFixed(2)}"/><text class="fb-lab" x="${X(9)}" y="${y + 4}">${(b.names || SNAME)[i]}</text>`; }
    const nums = new Set([startF, 3, 5, 7, 9, 12, 15, 17, 19].filter(f => f >= startF && f <= to));
    if (from === 0) nums.add(0);
    nums.forEach(f => { s += `<text class="fb-num" x="${X(cx(f))}" y="${H - 9}">${f}</text>`; });
    for (const m of b.markers) {
      if (m.f < from || m.f > to) continue;
      const x = X(cx(m.f)), y = top + m.s * sh;
      s += `<g class="mk mk-${m.k}"><circle cx="${x}" cy="${y}" r="11"/>${m.l ? `<text x="${x}" y="${y}" dy="0.36em" text-anchor="middle">${esc(m.l)}</text>` : ''}${m.finger >= 1 && m.finger <= 4 ? `<text class="fb-finger" x="${x+15}" y="${y-5}">${m.finger}</text>` : ''}</g>`;
    }
    if (b.onTap) for (let i = 0; i < 6; i++) for (let f = from; f <= to; f++) {
      const xa = f === 0 ? G : cx(f) - fw / 2, xb = f === 0 ? base - 3 : cx(f) + fw / 2;
      s += `<rect class="fb-hit" data-s="${i}" data-f="${f}" x="${rx(xa, xb)}" y="${top + i * sh - sh / 2}" width="${Math.abs(xb - xa)}" height="${sh}"><title>${SLONG[i]} string, fret ${f}</title></rect>`;
    }
    s += '</svg>';
    host.innerHTML = s;
  };
  return b;
}

/* ---------- fretboard trainer ---------- */
const IVS = { b2: 1, '2': 2, b3: 3, '3': 4, '4': 5, b5: 6, '5': 7, b6: 8, '6': 9, b7: 10, '7': 11, '8': 12 };
const IVNAME = { b2: 'minor 2nd', '2': 'major 2nd', b3: 'minor 3rd', '3': 'major 3rd', '4': 'perfect 4th', b5: 'tritone', '5': 'perfect 5th', b6: 'minor 6th', '6': 'major 6th', b7: 'minor 7th', '7': 'major 7th', '8': 'octave' };
const F = { q: null, t0: 0, lock: false, round: null, recent: [], all: null, timerI: null };
const fBoard = makeBoard($('#fBoard'), (s, f) => fTap(s, f));
function fOpts() { return S.fret.opts; }
function fRange() { const [a, b] = fOpts().range.split('-').map(Number); return [a, b]; }
function fCells() {
  const [a, b] = fRange(), o = fOpts(), out = [];
  for (let s = 0; s < 6; s++) { if (!o.strings[s]) continue; for (let f = a; f <= b; f++) { const pc = pcOf(s, f); if (o.nat && !NATURAL.includes(pc)) continue; out.push([s, f]); } }
  return out;
}
const cellKey = (s, f) => s + ',' + f;
function cellStat(s, f) { return S.fret.cells[cellKey(s, f)] || { n: 0, c: 0, t: 0 }; }
function cellLevel(st) {
  if (!st.n) return 0;
  const acc = st.c / st.n, avg = st.c ? st.t / st.c : 99;
  if (st.n >= 3 && acc >= 0.85 && avg <= 3) return 3;
  if (acc >= 0.6) return 2;
  return 1;
}
function weightedPick(cells) {
  const ws = cells.map(([s, f]) => {
    const st = cellStat(s, f); let w;
    if (!st.n) w = 3; else { const acc = (st.c + 1) / (st.n + 2), avg = st.c ? st.t / st.c : 5; w = 1 + (1 - acc) * 5 + Math.min(3, avg / 2); if (cellLevel(st) === 3) w *= 0.35; }
    if (F.recent.includes(cellKey(s, f))) w *= 0.05;
    return w;
  });
  let r = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cells.length; i++) { r -= ws[i]; if (r <= 0) return cells[i]; }
  return cells[cells.length - 1];
}
function fNewRound() { F.round = { n: 0, c: 0, times: [], len: 20, mastered0: masteredCount() }; }
function masteredCount() { return Object.values(S.fret.cells).filter(st => cellLevel(st) === 3).length; }
function fSetMode(m) { S.ui.fmode = m; save(); F.q = null; F.all = null; F.lock = false; fNewRound(); renderFret(); }
function renderFretOpts() {
  const o = fOpts();
  $('#fStr').innerHTML = SNAME.map((n, i) => `<button class="chip" type="button" data-s="${i}" aria-pressed="${o.strings[i]}">${n}</button>`).join('');
  $('#fRange').value = o.range; $('#fNat').checked = o.nat;
  $('#fIvSet').innerHTML = Object.keys(IVS).map(k => `<button class="chip" type="button" data-iv="${k}" aria-pressed="${o.ivSet.includes(k)}">${k}</button>`).join('');
  $$('#fMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.ui.fmode));
  $('#fIvOpts').hidden = S.ui.fmode !== 'iv';
  $('#fOpts').style.display = S.ui.fmode === 'heat' ? 'none' : '';
}
function renderFret() {
  renderFretOpts();
  if (!F.round) fNewRound();
  const mode = S.ui.fmode;
  $('#fBelow').innerHTML = '';
  if (mode === 'heat') return renderHeat();
  if (mode === 'name') $('#fBelow').innerHTML = `<div class="notebtns" id="fNotes">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(pc => `<button type="button" data-pc="${pc}">${nn(pc)}</button>`).join('')}</div><p class="small muted" style="text-align:center;margin-top:8px">Keyboard: press a letter for natural notes.</p>`;
  if (mode === 'all') { if (F.all && !F.all.done) { clearInterval(F.timerI); F.timerI = setInterval(fAllRender, 200); fAllDraw(); fAllRender(); return; } return fAllStart(); }
  if (!F.q) fNext(); else fDrawQ();
}
function fRangeDraw(markers) { const [a, b] = fRange(); fBoard.draw({ from: a, to: Math.max(b, a + 4), markers, win: null }); }
function fNext() {
  const mode = S.ui.fmode; F.lock = false;
  if (F.round.n >= F.round.len) return fSummary();
  if (mode === 'iv') {
    const [a, b] = fRange(), o = fOpts();
    const strs = o.strings.map((v, i) => v ? i : -1).filter(i => i >= 0);
    if (!strs.length || !o.ivSet.length) { $('#fPrompt').innerHTML = '<div class="q">Pick at least one string and one interval</div>'; fRangeDraw([]); return; }
    let s, f, acc, tries = 0, iv;
    do {
      s = pick(strs); f = a + rnd(b - a + 1); iv = pick(o.ivSet);
      acc = ivTargets(s, f, iv); tries++;
    } while (!acc.length && tries < 60);
    F.q = { type: 'iv', s, f, iv, targets: acc };
  } else {
    const cells = fCells();
    if (!cells.length) { $('#fPrompt').innerHTML = '<div class="q">Pick at least one string</div>'; fRangeDraw([]); return; }
    const [s, f] = weightedPick(cells);
    F.q = { type: mode, s, f, pc: pcOf(s, f) };
  }
  F.recent.push(cellKey(F.q.s, F.q.f)); if (F.recent.length > 3) F.recent.shift();
  F.t0 = performance.now(); fDrawQ();
}
function ivTargets(s, f, iv) {
  const [a, b] = fRange(), semis = IVS[iv], rootM = OPEN[s] + f, out = [];
  for (let ss = 0; ss < 6; ss++) for (let ff = Math.max(0, a); ff <= b; ff++) {
    if (ss === s && ff === f) continue; if (Math.abs(ff - f) > 5) continue;
    const m = OPEN[ss] + ff;
    if (iv === '8') { if (Math.abs(m - rootM) === 12) out.push([ss, ff]); }
    else if ((m - rootM - semis) % 12 === 0) out.push([ss, ff]);
  }
  return out;
}
function scoreBar() {
  const r = F.round, avg = r.times.length ? (r.times.reduce((a, b) => a + b, 0) / r.times.length).toFixed(1) : '–';
  return `<div class="scorebar"><span>Question <b>${Math.min(r.n + 1, r.len)}</b> of ${r.len}</span><span>Correct <b>${r.c}</b></span><span>Avg time <b>${avg}s</b></span><span>Learned <b>${masteredCount()}</b> spots</span></div>`;
}
function fDrawQ(msg = '', cls = '') {
  const q = F.q; if (!q) return;
  let qhtml = '';
  if (q.type === 'find') qhtml = `Find <em>${nn(q.pc)}</em> on the ${SLONG[q.s]} string`;
  else if (q.type === 'name') qhtml = `Name this note`;
  else if (q.type === 'iv') qhtml = `Find the <em>${q.iv}</em> of ${nn(pcOf(q.s, q.f))}`;
  const sub = q.type === 'iv' ? `<div class="small muted">${IVNAME[q.iv]}, within 5 frets of the highlighted root</div>` : '';
  $('#fPrompt').innerHTML = `<div class="q">${qhtml}</div>${sub}<div class="fb-msg ${cls}">${msg}</div>${scoreBar()}`;
  const mk = [];
  if (q.type === 'name') mk.push({ s: q.s, f: q.f, k: 'ask', l: '?' });
  if (q.type === 'iv') mk.push({ s: q.s, f: q.f, k: 'root', l: nn(pcOf(q.s, q.f)) });
  fRangeDraw(mk);
}
function recordCell(s, f, ok, secs) {
  const k = cellKey(s, f); const st = S.fret.cells[k] || { n: 0, c: 0, t: 0 };
  st.n++; if (ok) { st.c++; st.t += Math.min(secs, 10); } st.l = Date.now(); S.fret.cells[k] = st;
}
function fAnswer(ok, secs, markers, msg, second) {
  F.lock = true; const r = F.round; r.n++; if (ok) { r.c++; r.times.push(secs); }
  save();
  const q = F.q;
  pluck(OPEN[q.s] + q.f, 0, null, 0.6, 1.4);
  if (second != null) setTimeout(() => pluck(second, 0, null, 0.6, 1.4), 280);
  fRangeDraw(markers);
  $('#fPrompt .fb-msg').className = 'fb-msg ' + (ok ? 'good' : 'bad');
  $('#fPrompt .fb-msg').textContent = msg;
  $('#fPrompt .scorebar').outerHTML = scoreBar();
  setTimeout(() => { if (F.lock && F.q === q) fNext(); }, ok ? 750 : 1700);
}
function fTap(s, f) {
  const mode = S.ui.fmode;
  if (mode === 'all') return fAllTap(s, f);
  if (mode === 'heat') { pluck(OPEN[s] + f, 0, null, 0.6, 1.4); return; }
  const q = F.q; if (!q || F.lock) return;
  const secs = (performance.now() - F.t0) / 1000;
  if (mode === 'find') {
    if (s !== q.s) { $('#fPrompt .fb-msg').className = 'fb-msg bad'; $('#fPrompt .fb-msg').textContent = `That's the ${SLONG[s]} string. Look on the ${SLONG[q.s]} string.`; return; }
    const ok = pcOf(s, f) === q.pc;
    recordCell(q.s, q.f, ok, secs);
    const mk = [{ s: q.s, f: q.f, k: 'hit', l: nn(q.pc) }];
    const [a, b] = fRange(); const alt = q.f + 12 <= b ? q.f + 12 : q.f - 12 >= a ? q.f - 12 : null;
    if (alt !== null) mk.push({ s: q.s, f: alt, k: 'hit', l: nn(q.pc) });
    if (!ok) mk.push({ s, f, k: 'miss', l: nn(pcOf(s, f)) });
    fAnswer(ok, secs, mk, ok ? `Yes, ${secs.toFixed(1)} seconds` : `That's ${nn(pcOf(s, f))}. ${nn(q.pc)} is at fret ${q.f}.`);
  } else if (mode === 'iv') {
    const ok = q.targets.some(([a, b]) => a === s && b === f);
    const st = S.fret.iv[q.iv] || { n: 0, c: 0, t: 0 }; st.n++; if (ok) { st.c++; st.t += Math.min(secs, 10); } S.fret.iv[q.iv] = st;
    const mk = [{ s: q.s, f: q.f, k: 'root', l: 'R' }].concat(q.targets.map(([a, b]) => ({ s: a, f: b, k: 'hit', l: q.iv, m: OPEN[a] + b })));
    if (ok) { const hit = mk.find(m => m.s === s && m.f === f); if (hit) { mk.splice(mk.indexOf(hit), 1); mk.push(hit); } }
    if (!ok) mk.push({ s, f, k: 'miss', l: IVL[((OPEN[s] + f - OPEN[q.s] - q.f) % 12 + 12) % 12] });
    fAnswer(ok, secs, mk, ok ? `Yes. Every green dot is a ${q.iv} you can reach from here.` : `Not quite. The green dots show every ${q.iv} nearby.`, ok ? OPEN[s] + f : (q.targets[0] ? OPEN[q.targets[0][0]] + q.targets[0][1] : null));
  }
}
function fName(pc) {
  const q = F.q; if (!q || F.lock || S.ui.fmode !== 'name') return;
  const secs = (performance.now() - F.t0) / 1000, ok = pc === q.pc;
  recordCell(q.s, q.f, ok, secs);
  $$('#fNotes button').forEach(b => { const p = +b.dataset.pc; b.classList.toggle('ok', p === q.pc); b.classList.toggle('no', !ok && p === pc); });
  setTimeout(() => $$('#fNotes button').forEach(b => b.classList.remove('ok', 'no')), ok ? 700 : 1600);
  fAnswer(ok, secs, [{ s: q.s, f: q.f, k: ok ? 'hit' : 'miss', l: nn(q.pc) }], ok ? `Yes, ${nn(q.pc)} in ${secs.toFixed(1)} seconds` : `That's ${nn(q.pc)}, not ${nn(pc)}.`);
}
function fSummary() {
  const r = F.round, acc = Math.round(100 * r.c / Math.max(1, r.n)), avg = r.times.length ? (r.times.reduce((a, b) => a + b, 0) / r.times.length).toFixed(1) : '–';
  const gained = masteredCount() - r.mastered0;
  S.fret.rounds++; save();
  $('#fPrompt').innerHTML = `<div class="q">Round complete</div><div class="summary"><div><b>${acc}%</b><span class="small muted">correct</span></div><div><b>${avg}s</b><span class="small muted">average time</span></div><div><b>${gained >= 0 ? '+' + gained : gained}</b><span class="small muted">spots learned</span></div></div><div class="row" style="justify-content:center;margin-top:8px"><button class="btn primary" type="button" id="fAgain">Next round</button><button class="btn" type="button" id="fToHeat">See progress map</button></div>`;
  fRangeDraw([]);
  $('#fAgain').onclick = () => { fNewRound(); F.q = null; fNext(); };
  $('#fToHeat').onclick = () => fSetMode('heat');
}
function fAllStart(pcPick) {
  const cells = fCells();
  if (!cells.length) { $('#fPrompt').innerHTML = '<div class="q">Pick at least one string</div>'; fRangeDraw([]); return; }
  const pcs = [...new Set(cells.map(([s, f]) => pcOf(s, f)))];
  const pc = pcPick ?? pick(pcs);
  const targets = cells.filter(([s, f]) => pcOf(s, f) === pc).map(([s, f]) => cellKey(s, f));
  F.all = { pc, targets: new Set(targets), found: new Set(), misses: [], t0: performance.now(), done: false };
  clearInterval(F.timerI); F.timerI = setInterval(fAllRender, 200);
  fAllDraw(); fAllRender();
}
function fAllRender() {
  const A = F.all; if (!A) return;
  if (S.ui.fmode !== 'all' || curTab !== 'fretboard') { clearInterval(F.timerI); return; }
  const secs = A.done ? A.time : (performance.now() - A.t0) / 1000;
  const best = S.fret.all[fOpts().range];
  $('#fPrompt').innerHTML = `<div class="q">Find every <em>${nn(A.pc)}</em></div><div class="fb-msg ${A.done ? 'good' : ''}">${A.done ? `All ${A.targets.size} found in ${secs.toFixed(1)} seconds${A.misses.length ? `, ${A.misses.length} wrong tap(s)` : ''}.` : ''}</div><div class="scorebar"><span>Found <b>${A.found.size}</b> of ${A.targets.size}</span><span>Time <b>${secs.toFixed(1)}s</b></span><span>Best for these frets <b>${best ? best.toFixed(1) + 's' : '–'}</b></span></div>${A.done ? '<div class="row" style="justify-content:center;margin-top:8px"><button class="btn primary" type="button" id="fAllNext">Next note</button></div>' : ''}`;
  if (A.done) { $('#fAllNext').onclick = () => fAllStart(); clearInterval(F.timerI); }
}
function fAllDraw() {
  const A = F.all; const mk = [...A.found].map(k => { const [s, f] = k.split(',').map(Number); return { s, f, k: 'hit', l: nn(A.pc) }; });
  A.misses.slice(-3).forEach(([s, f]) => mk.push({ s, f, k: 'miss', l: nn(pcOf(s, f)) }));
  fRangeDraw(mk);
}
function fAllTap(s, f) {
  const A = F.all; if (!A || A.done) return;
  const k = cellKey(s, f);
  pluck(OPEN[s] + f, 0, null, 0.55, 1.2);
  if (A.targets.has(k)) { A.found.add(k); recordCell(s, f, true, 2); }
  else if (!A.found.has(k)) { A.misses.push([s, f]); }
  if (A.found.size === A.targets.size) {
    A.done = true; A.time = (performance.now() - A.t0) / 1000;
    const r = fOpts().range; if (!S.fret.all[r] || A.time < S.fret.all[r]) { S.fret.all[r] = A.time; toast('New best time'); }
    save();
  }
  fAllDraw(); fAllRender();
}
function renderHeat() {
  const mk = []; let counts = [0, 0, 0, 0]; const per = [0, 0, 0, 0, 0, 0];
  for (let s = 0; s < 6; s++) for (let f = 0; f <= 12; f++) { const lv = cellLevel(cellStat(s, f)); counts[lv]++; if (lv === 3) per[s]++; mk.push({ s, f, k: 'h' + lv, l: nn(pcOf(s, f)) }); }
  fBoard.draw({ from: 0, to: 12, markers: mk, win: null });
  $('#fPrompt').innerHTML = `<div class="q">${counts[3]} of 78 spots learned</div><div class="small muted">Frets 0 to 12, all strings. Tap a note to hear it.</div>`;
  $('#fBelow').innerHTML = `<div class="grid" style="margin-top:8px"><div class="legend"><span><i style="background:var(--good)"></i>Learned (${counts[3]})</span><span><i style="background:var(--warn)"></i>Getting there (${counts[2]})</span><span><i style="background:var(--bad)"></i>Needs work (${counts[1]})</span><span><i style="background:var(--surface-2);border:1px solid var(--fret)"></i>Not tried (${counts[0]})</span></div><div class="bars">${per.map((n, s) => `<div class="b"><span>${SLONG[s]}</span><span class="t"><i style="width:${Math.round(n / 13 * 100)}%"></i></span><span class="mono">${n}/13</span></div>`).join('')}</div></div>`;
}

/* ---------- ear trainer ---------- */
const SOLF = { 0: 'do', 1: 'ra', 2: 're', 3: 'me', 4: 'mi', 5: 'fa', 6: 'fi', 7: 'sol', 8: 'le', 9: 'la', 10: 'te', 11: 'ti' };
const DEGL = { 0: '1', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4', 6: '#4', 7: '5', 8: 'b6', 9: '6', 10: 'b7', 11: '7' };
const IVSHORT = ['', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];
const IVLONG = ['', 'minor 2nd', 'major 2nd', 'minor 3rd', 'major 3rd', 'perfect 4th', 'tritone', 'perfect 5th', 'minor 6th', 'major 6th', 'minor 7th', 'major 7th', 'octave'];
const CHQ = { maj: { n: 'Major', iv: [0, 4, 7, 12] }, min: { n: 'Minor', iv: [0, 3, 7, 12] }, '7': { n: 'Dominant 7', iv: [0, 4, 7, 10] }, maj7: { n: 'Major 7', iv: [0, 4, 7, 11] }, m7: { n: 'Minor 7', iv: [0, 3, 7, 10] }, dim: { n: 'Diminished', iv: [0, 3, 6, 12] }, sus4: { n: 'Sus4', iv: [0, 5, 7, 12] }, sus2: { n: 'Sus2', iv: [0, 2, 7, 12] } };
const ELV = {
  deg: [ { n: '1 · 3 · 5', set: [0, 4, 7] }, { n: '1 to 5', set: [0, 2, 4, 5, 7] }, { n: 'All 7, major key', set: [0, 2, 4, 5, 7, 9, 11] }, { n: 'All 7, minor key', set: [0, 2, 3, 5, 7, 8, 10], minor: true }, { n: 'All 12 (chromatic)', set: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] } ],
  iv: [ { n: 'M3 · P5 · P8', set: [4, 7, 12] }, { n: 'Add m3 and P4', set: [3, 4, 5, 7, 12] }, { n: 'All, going up', set: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }, { n: 'All, up, down or together', set: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], dir: true } ],
  chord: [ { n: 'Major or minor', set: ['maj', 'min'] }, { n: 'Add dominant 7', set: ['maj', 'min', '7'] }, { n: 'Sevenths', set: ['maj', 'min', '7', 'maj7', 'm7'] }, { n: 'Everything', set: ['maj', 'min', '7', 'maj7', 'm7', 'dim', 'sus4', 'sus2'] } ]
};
const E = { q: null, tonic: 55, keyLeft: 0, bus: null, answered: false, nextT: null };
function eS() { return S.ear[S.ui.emode]; }
function eLevel() { const m = S.ui.emode; return ELV[m][clamp(eS().lv, 1, ELV[m].length) - 1]; }
function eAnswers() {
  const m = S.ui.emode, L = eLevel();
  if (m === 'deg') return L.set.map(v => ({ v, label: DEGL[v], sub: SOLF[v] }));
  if (m === 'iv') return L.set.map(v => ({ v, label: IVSHORT[v], sub: IVLONG[v] }));
  return L.set.map(v => ({ v, label: CHQ[v].n, sub: '' }));
}
function renderEar() {
  const m = S.ui.emode;
  $$('#eMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === m));
  $('#eLevel').innerHTML = ELV[m].map((l, i) => `<option value="${i + 1}">${i + 1}. ${esc(l.n)}</option>`).join('');
  $('#eLevel').value = clamp(eS().lv, 1, ELV[m].length);
  $('#eCad').hidden = m !== 'deg';
  $('#eAns').innerHTML = eAnswers().map((a, i) => `<button type="button" data-i="${i}">${esc(a.label)}${a.sub ? `<small>${esc(a.sub)}</small>` : ''}</button>`).join('');
  if (!E.q) { $('#eQ').textContent = 'Press Play to start'; $('#eMsg').textContent = ''; }
  renderEarScore(); renderEarStats();
}
function renderEarScore() {
  const r = eS().recent; const acc = r.length ? Math.round(100 * r.reduce((a, b) => a + b, 0) / r.length) : 0;
  $('#eScore').innerHTML = `<span>Last ${r.length} <b>${r.length ? acc + '%' : '–'}</b></span><span>Level <b>${eS().lv}</b> of ${ELV[S.ui.emode].length}</span>${S.ui.emode === 'deg' ? `<span>Key <b>${nn(E.tonic % 12)}${eLevel().minor ? ' minor' : ' major'}</b></span>` : ''}`;
  const lu = $('#eLevelUp');
  if (r.length >= 20 && acc >= 90 && eS().lv < ELV[S.ui.emode].length) lu.innerHTML = `<div class="row" style="justify-content:center"><span class="good" style="font-weight:500">90% or better over 20 questions.</span><button class="btn primary" type="button" id="eUp">Go to level ${eS().lv + 1}</button></div>`;
  else lu.innerHTML = '';
  const up = $('#eUp'); if (up) up.onclick = () => { eS().lv++; eS().recent = []; save(); E.q = null; renderEar(); eNew(); };
}
function renderEarStats() {
  const ans = eS().ans, list = eAnswers();
  $('#eStats').innerHTML = list.map(a => { const st = ans[a.v] || { n: 0, c: 0 }; const p = st.n ? Math.round(100 * st.c / st.n) : 0; return `<div class="b"><span>${esc(a.label)}</span><span class="t"><i style="width:${p}%;background:${p >= 85 ? 'var(--good)' : p >= 60 ? 'var(--warn)' : 'var(--bad)'}"></i></span><span class="mono">${st.n ? p + '%' : '–'}</span></div>`; }).join('');
}
function eNewKey() { E.tonic = 52 + rnd(8); E.keyLeft = 8; }
function cadence(t, d) {
  const T = E.tonic, minor = eLevel().minor;
  const I = minor ? [T - 12, T + 3, T + 7, T + 12] : [T - 12, T + 4, T + 7, T + 12];
  const IV = minor ? [T - 7, T + 5, T + 8, T + 12] : [T - 7, T + 5, T + 9, T + 12];
  const V = [T - 5, T + 2, T + 7, T + 11];
  [I, IV, V, I].forEach((ch, i) => strum(ch, t + i * 0.55, d, 0.022, 0.42, 0.9));
  return t + 4 * 0.55 + 0.25;
}
function ePlayQ(withCad = true) {
  ac(); killBus(E.bus); E.bus = bus(); const d = E.bus; const q = E.q; let t = AU.ctx.currentTime + 0.05;
  if (q.mode === 'deg') { if (withCad) t = cadence(t, d); pluck(E.tonic + q.v, t, d, 0.75, 1.6); }
  else if (q.mode === 'iv') {
    if (q.dir === 'down') { pluck(q.root + q.v, t, d, 0.7, 1.2); pluck(q.root, t + 0.7, d, 0.7, 1.4); }
    else if (q.dir === 'harm') { pluck(q.root, t, d, 0.6, 1.8); pluck(q.root + q.v, t, d, 0.6, 1.8); }
    else { pluck(q.root, t, d, 0.7, 1.2); pluck(q.root + q.v, t + 0.7, d, 0.7, 1.4); }
  } else {
    const ivs = CHQ[q.v].iv; strum(ivs.map(i => q.root + i), t, d, 0.03, 0.5, 1.6);
    ivs.forEach((i, k) => pluck(q.root + i, t + 1.4 + k * 0.28, d, 0.55, 1.0));
  }
}
function eNew() {
  clearTimeout(E.nextT);
  const m = S.ui.emode, L = eLevel();
  if (m === 'deg') { if (E.keyLeft <= 0) eNewKey(); E.keyLeft--; }
  let q = { mode: m, v: pick(L.set) };
  if (E.q && E.q.mode === m && L.set.length > 1 && q.v === E.q.v && Math.random() < 0.6) q.v = pick(L.set);
  if (m === 'iv') { q.root = 48 + rnd(12); q.dir = L.dir ? pick(['up', 'down', 'harm']) : 'up'; }
  if (m === 'chord') q.root = 45 + rnd(10);
  E.q = q; E.answered = false;
  $('#eQ').textContent = m === 'deg' ? 'Which scale degree?' : m === 'iv' ? (q.dir === 'down' ? 'Which interval? (going down)' : q.dir === 'harm' ? 'Which interval? (played together)' : 'Which interval?') : 'Which chord type?';
  $('#eMsg').textContent = ''; $('#eMsg').className = 'fb-msg';
  $$('#eAns button').forEach(b => b.classList.remove('ok', 'no'));
  renderEarScore();
  ePlayQ(true);
}
function eAnswer(i) {
  if (!E.q) { eNew(); return; }
  if (E.answered) return;
  const list = eAnswers(), a = list[i]; if (!a) return;
  const q = E.q, ok = a.v === q.v; E.answered = true;
  const st = eS().ans[q.v] || { n: 0, c: 0 }; st.n++; if (ok) st.c++; eS().ans[q.v] = st;
  eS().recent.push(ok ? 1 : 0); if (eS().recent.length > 20) eS().recent.shift();
  save();
  const ci = list.findIndex(x => x.v === q.v);
  $$('#eAns button').forEach((b, k) => { b.classList.toggle('ok', k === ci); b.classList.toggle('no', !ok && k === i); });
  const right = list[ci];
  $('#eMsg').className = 'fb-msg ' + (ok ? 'good' : 'bad');
  $('#eMsg').textContent = ok ? `Yes, ${right.label}${right.sub ? ' (' + right.sub + ')' : ''}` : `That was ${right.label}${right.sub ? ' (' + right.sub + ')' : ''}`;
  let wait = ok ? 900 : 1500;
  if (q.mode === 'deg') wait += eResolve() * 1000;
  renderEarScore(); renderEarStats();
  if ($('#eAuto').checked) E.nextT = setTimeout(() => { if (curTab === 'ear' && E.answered) eNew(); }, wait);
}
function eResolve() {
  const q = E.q, L = eLevel(); killBus(E.bus); E.bus = bus(); const d = E.bus;
  const scale = (L.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]);
  let seq;
  if (q.v === 0) seq = [0];
  else if (q.v <= 6) seq = [q.v, ...scale.filter(x => x < q.v).reverse()];
  else seq = [q.v, ...scale.filter(x => x > q.v), 12];
  if (seq[seq.length - 1] !== 0 && seq[seq.length - 1] !== 12) seq.push(0);
  let t = AU.ctx.currentTime + 0.25;
  seq.forEach((v, k) => pluck(E.tonic + v, t + k * 0.32, d, 0.6, k === seq.length - 1 ? 1.2 : 0.5));
  return 0.25 + seq.length * 0.32;
}

/* ---------- scale explorer ---------- */
const SCALES = {
  majPent: { n: 'Major pentatonic', iv: [0, 2, 4, 7, 9], t: 'maj' }, minPent: { n: 'Minor pentatonic', iv: [0, 3, 5, 7, 10], t: 'min' },
  blues: { n: 'Blues', iv: [0, 3, 5, 6, 7, 10], t: 'min' }, major: { n: 'Major (Ionian)', iv: [0, 2, 4, 5, 7, 9, 11], t: 'maj' },
  minor: { n: 'Natural minor (Aeolian)', iv: [0, 2, 3, 5, 7, 8, 10], t: 'min' }, dorian: { n: 'Dorian', iv: [0, 2, 3, 5, 7, 9, 10], t: 'min' },
  mixolydian: { n: 'Mixolydian', iv: [0, 2, 4, 5, 7, 9, 10], t: 'maj' }, phrygian: { n: 'Phrygian', iv: [0, 1, 3, 5, 7, 8, 10], t: 'min' },
  lydian: { n: 'Lydian', iv: [0, 2, 4, 6, 7, 9, 11], t: 'maj' }, harmMinor: { n: 'Harmonic minor', iv: [0, 2, 3, 5, 7, 8, 11], t: 'min' }
};
const POS = [ { a: -1, b: 3, c: 'G shape' }, { a: 2, b: 5, c: 'E shape' }, { a: 4, b: 8, c: 'D shape' }, { a: 7, b: 10, c: 'C shape' }, { a: 9, b: 12, c: 'A shape' } ];
const X = { bus: null, drone: null };
const xBoard = makeBoard($('#xBoard'), (s, f) => { pluck(OPEN[s] + f, 0, null, 0.65, 1.5); });
const XMAX = 15;
function xWindow(i) {
  const sc = SCALES[S.ui.xscale], key = S.ui.xkey;
  const minorPc = sc.t === 'maj' ? (key + 9) % 12 : key;
  const r = (minorPc - 4 + 12) % 12, p = POS[i];
  for (const o of [0, 12, -12]) { const lo = r + p.a + o, hi = r + p.b + o; if (lo >= -1 && hi <= XMAX) return [Math.max(0, lo), hi]; }
  return [Math.max(0, r + p.a), Math.min(XMAX, r + p.b)];
}
function xLabel(rel) { if (S.ui.xscale === 'lydian' && rel === 6) return '#4'; return IVL[rel]; }
function renderXPractice() {
  const id = S.ui.xscale, list = (SC_EX[id] || []).map(x => EX.find(e => e.id === x)).filter(e => e && !exSkipped(e.id));
  $('#xPracTitle').textContent = `Practice ${nn(S.ui.xkey)} ${SCALES[id].n}`;
  $('#xEx').innerHTML = list.map(exCard).join('');
}
function renderExplorer() {
  if (P.ex && P.host === 'explorer' && !$('#exPlayer').hidden) { renderExPlayer(); return; }
  $('#xMain').hidden = false; if (P.host !== 'explorer') { const pl = $('#exPlayer'); if (pl.parentElement === $('#view-explorer')) pl.hidden = true; }
  $('#xKey').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(pc => `<option value="${pc}">${nn(pc)}</option>`).join('');
  $('#xScale').innerHTML = Object.entries(SCALES).map(([k, v]) => `<option value="${k}">${v.n}</option>`).join('');
  $('#xKey').value = S.ui.xkey; $('#xScale').value = S.ui.xscale; $('#xLab').value = S.ui.xlab; $('#xChord').checked = S.ui.xchord;
  $('#xPos').innerHTML = `<button type="button" data-p="0" aria-pressed="${S.ui.xpos === 0}">Whole neck</button>` + POS.map((p, i) => { const w = xWindow(i); return `<button type="button" data-p="${i + 1}" aria-pressed="${S.ui.xpos === i + 1}">Pos ${i + 1} · ${p.c} · ${w[0]}–${w[1]}</button>`; }).join('');
  drawExplorer(); renderXPractice();
}
function xNotes() {
  const sc = SCALES[S.ui.xscale], key = S.ui.xkey, win = S.ui.xpos ? xWindow(S.ui.xpos - 1) : null, out = [];
  const third = sc.t === 'maj' ? 4 : 3;
  for (let s = 0; s < 6; s++) for (let f = 0; f <= XMAX; f++) {
    const rel = (pcOf(s, f) - key + 12) % 12; if (!sc.iv.includes(rel)) continue;
    const inWin = !win || (f >= win[0] && f <= win[1]);
    out.push({ s, f, rel, inWin, m: OPEN[s] + f, chord: rel === third || rel === 7 });
  }
  return { list: out, win };
}
function drawExplorer(playing) {
  const { list, win } = xNotes();
  const mk = list.map(n => {
    let k = n.rel === 0 ? 'root' : S.ui.xchord ? degKind(n.rel) : 'note';
    if (!n.inWin) k = 'dim';
    if (playing && playing.s === n.s && playing.f === n.f) k = 'play';
    const l = S.ui.xlab === 'notes' ? nn(n.m % 12) : S.ui.xlab === 'iv' ? xLabel(n.rel) : '';
    return { s: n.s, f: n.f, k, l };
  });
  xBoard.draw({ from: 0, to: XMAX, markers: mk, win });
  const sc = SCALES[S.ui.xscale];
  const notes = sc.iv.map(i => nn((S.ui.xkey + i) % 12)).join(' ');
  const form = sc.iv.map(i => xLabel(i)).join(' ');
  $('#xInfo').innerHTML = `<b>${nn(S.ui.xkey)} ${esc(sc.n)}</b> · ${notes} · formula ${form}${S.ui.xpos ? ` · position ${S.ui.xpos} sits around the ${POS[S.ui.xpos - 1].c} of ${nn(sc.t === 'maj' ? S.ui.xkey : (S.ui.xkey + 3) % 12)} major` : ''}`;
}
function xPlay() {
  ac();
  if (X.bus) { killBus(X.bus); X.bus = null; $('#xPlay').textContent = 'Play this position'; drawExplorer(); return; }
  const { list } = xNotes(); const win = S.ui.xpos ? null : xWindow(0);
  let notes = list.filter(n => n.inWin && (!win || (n.f >= win[0] && n.f <= win[1])));
  notes.sort((a, b) => a.m - b.m || b.s - a.s);
  const seen = new Set(); notes = notes.filter(n => { if (seen.has(n.m)) return false; seen.add(n.m); return true; });
  const seq = notes.concat(notes.slice(0, -1).reverse());
  X.bus = bus(); const myBus = X.bus; const step = 60 / S.metro.bpm / 2; const t0 = AU.ctx.currentTime + 0.1;
  seq.forEach((n, i) => { pluck(n.m, t0 + i * step, myBus, 0.65, Math.max(0.4, step * 1.8)); setTimeout(() => { if (X.bus === myBus) drawExplorer(n); }, (0.1 + i * step) * 1000); });
  $('#xPlay').textContent = 'Stop';
  setTimeout(() => { if (X.bus === myBus) { X.bus = null; $('#xPlay').textContent = 'Play this position'; drawExplorer(); } }, (0.3 + seq.length * step) * 1000 + 400);
}
function xDrone() {
  if (X.drone) { X.drone.stop(); X.drone = null; $('#xDrone').textContent = 'Root drone'; return; }
  X.drone = tone(36 + S.ui.xkey + (S.ui.xkey < 4 ? 12 : 0), null, 'fifth'); $('#xDrone').textContent = 'Stop drone';
}

/* ---------- tuner ----------
   Pitch detection and the gauge are adapted from KotoLab (https://github.com/yuri-r2/kotolab),
   MIT License, Copyright (c) 2026 yuri-r2. */
const TUNINGS = [ ['Standard (E A D G B E)', [40, 45, 50, 55, 59, 64]], ['Drop D', [38, 45, 50, 55, 59, 64]], ['Half step down (Eb)', [39, 44, 49, 54, 58, 63]], ['Whole step down (D)', [38, 43, 48, 53, 57, 62]], ['DADGAD', [38, 45, 50, 55, 57, 62]], ['Open G', [38, 43, 50, 55, 59, 62]], ['Open D', [38, 45, 50, 54, 57, 62]], ['FACGCE (midwest emo)', [41, 45, 48, 55, 60, 64]] ];
const PAGES_URL = 'https://yuri-r2.github.io/fretlab/#tuner';
const T = { drone: null, refTone: null, listening: false, stream: null, src: null, an: null, buf: null, hist: [], timer: null, sel: 0, done: new Set(), holdMs: 0, lastTs: 0, gauge: null, wake: null, advT: null, celebrated: false };
function detectPitch(buf, sampleRate, minHz = 38, maxHz = 1400) {
  const n = buf.length; let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n); if (rms < 0.008) return null;
  const minLag = Math.floor(sampleRate / maxHz), maxLag = Math.min(Math.floor(sampleRate / minHz), Math.floor(n / 2)), size = n - maxLag;
  const corr = new Float32Array(maxLag + 2); let e0 = 0;
  for (let i = 0; i < size; i++) e0 += buf[i] * buf[i];
  for (let lag = minLag; lag <= maxLag + 1; lag++) { let sum = 0, en = 0; for (let i = 0; i < size; i++) { sum += buf[i] * buf[i + lag]; en += buf[i + lag] * buf[i + lag]; } corr[lag] = sum / Math.sqrt(e0 * en || 1); }
  let best = -1, bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) if (corr[lag] > best) { best = corr[lag]; bestLag = lag; }
  if (best < 0.8) return null;
  const th = best * 0.92;
  for (let lag = minLag + 1; lag <= maxLag; lag++) if (corr[lag] >= th && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) { bestLag = lag; break; }
  const a = corr[bestLag - 1] || 0, b = corr[bestLag], c = corr[bestLag + 1] || 0, sh = (a - c) / (2 * (a - 2 * b + c) || 1);
  return sampleRate / (bestLag + (Number.isFinite(sh) ? sh : 0));
}
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(name, attrs = {}, parent) { const node = document.createElementNS(SVGNS, name); for (const [k, v] of Object.entries(attrs)) { if (v == null) continue; if (k === 'text') node.textContent = v; else node.setAttribute(k, v); } if (parent) parent.appendChild(node); return node; }
const G_CX = 160, G_CY = 150, G_R = 118, G_SPAN = 62;
const gAngle = c => (Math.max(-50, Math.min(50, c)) / 50) * G_SPAN;
const gPolar = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [G_CX + r * Math.cos(a), G_CY + r * Math.sin(a)]; };
const gArc = (from, to, r) => { const [x1, y1] = gPolar(from, r), [x2, y2] = gPolar(to, r); return `M ${x1} ${y1} A ${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
class TunerGauge {
  constructor(container, tolerance = 5) { this.c = container; this.tol = tolerance; this.angle = 0; this.vel = 0; this.target = 0; this.active = false; this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; this.build(); }
  build() {
    this.c.innerHTML = '';
    const svg = svgEl('svg', { class: 'gauge-svg', viewBox: '0 0 320 214', role: 'img', 'aria-label': 'Tuning meter' }, this.c);
    const tol = gAngle(this.tol), amb = gAngle(20);
    svgEl('path', { d: gArc(-G_SPAN, -amb, G_R), class: 'g-zone g-far' }, svg); svgEl('path', { d: gArc(-amb, -tol, G_R), class: 'g-zone g-near' }, svg);
    svgEl('path', { d: gArc(-tol, tol, G_R), class: 'g-zone g-in' }, svg);
    svgEl('path', { d: gArc(tol, amb, G_R), class: 'g-zone g-near' }, svg); svgEl('path', { d: gArc(amb, G_SPAN, G_R), class: 'g-zone g-far' }, svg);
    for (let c = -50; c <= 50; c += 5) { const a = gAngle(c), major = c % 25 === 0; const [x1, y1] = gPolar(a, G_R - 14), [x2, y2] = gPolar(a, G_R - (major ? 30 : c % 10 === 0 ? 24 : 19)); svgEl('line', { x1, y1, x2, y2, class: 'g-tick' + (major ? ' major' : '') }, svg); }
    const lab = (c, t) => { const [x, y] = gPolar(gAngle(c), G_R + 14); svgEl('text', { x, y: y + 4, class: 'g-scale', 'text-anchor': 'middle', text: t }, svg); };
    lab(-50, '−50'); lab(-25, '−25'); lab(0, '0'); lab(25, '+25'); lab(50, '+50');
    svgEl('text', { x: G_CX - G_R + 6, y: G_CY + 30, class: 'g-side', 'text-anchor': 'start', text: '♭ low' }, svg);
    svgEl('text', { x: G_CX + G_R - 6, y: G_CY + 30, class: 'g-side', 'text-anchor': 'end', text: 'high ♯' }, svg);
    this.needle = svgEl('g', { class: 'g-needle' }, svg);
    svgEl('line', { x1: G_CX, y1: G_CY, x2: G_CX, y2: G_CY - G_R + 8, class: 'g-needle-line' }, this.needle);
    svgEl('circle', { cx: G_CX, cy: G_CY - G_R + 8, r: 4, class: 'g-needle-tip' }, this.needle);
    svgEl('circle', { cx: G_CX, cy: G_CY, r: 40, class: 'g-ring-bg' }, svg);
    this.ring = svgEl('circle', { cx: G_CX, cy: G_CY, r: 40, class: 'g-ring', transform: `rotate(-90 ${G_CX} ${G_CY})` }, svg);
    this.ringLen = 2 * Math.PI * 40; this.ring.setAttribute('stroke-dasharray', `${this.ringLen}`); this.ring.setAttribute('stroke-dashoffset', `${this.ringLen}`);
    svgEl('circle', { cx: G_CX, cy: G_CY, r: 34, class: 'g-hub' }, svg);
    this.note = svgEl('text', { x: G_CX, y: G_CY + 2, class: 'g-note', 'text-anchor': 'middle', text: '' }, svg);
    this.cents = svgEl('text', { x: G_CX, y: G_CY + 20, class: 'g-cents', 'text-anchor': 'middle', text: '' }, svg);
    svgEl('path', { d: `M ${G_CX - 15} ${G_CY + 1} l 10 10 l 20 -22`, class: 'g-check' }, svg);
    this.svg = svg; this.setState('idle');
  }
  setState(s) { this.svg.dataset.state = s; }
  setTarget(label) { this.targetLabel = label; this.reset(); }
  reset() { this.active = false; this.target = 0; this.note.textContent = this.targetLabel || ''; this.cents.textContent = 'target'; this.setHold(0); this.setState('idle'); this.kick(); }
  update(r) {
    if (!r) { if (this.active) { this.active = false; this.setState('idle'); this.note.textContent = this.targetLabel || ''; this.cents.textContent = 'target'; } this.target = 0; this.kick(); return; }
    this.active = true; const { cents, heard, wrong } = r, abs = Math.abs(cents);
    this.target = wrong ? (cents < 0 ? -G_SPAN - 6 : G_SPAN + 6) : gAngle(cents);
    this.note.textContent = heard; const rc = Math.round(cents);
    this.cents.textContent = wrong ? (cents < 0 ? 'way low' : 'way high') : `${rc > 0 ? '+' : rc < 0 ? '−' : '±'}${Math.abs(rc)}¢`;
    this.setState(wrong ? 'far' : abs <= this.tol ? 'in' : abs <= 20 ? 'near' : 'far'); this.kick();
  }
  setHold(f) { f = Math.max(0, Math.min(1, f)); this.ring.setAttribute('stroke-dashoffset', `${this.ringLen * (1 - f)}`); }
  celebrate() { this.setHold(1); this.target = 0; this.cents.textContent = ''; this.setState('done'); this.kick(); }
  kick() {
    if (this.raf) return;
    const step = () => {
      if (this.reduced) { this.angle = this.target; this.vel = 0; } else { this.vel += (this.target - this.angle) * 0.18; this.vel *= 0.62; this.angle += this.vel; }
      this.needle.setAttribute('transform', `rotate(${this.angle.toFixed(2)} ${G_CX} ${G_CY})`);
      if (Math.abs(this.target - this.angle) > 0.05 || Math.abs(this.vel) > 0.05) this.raf = requestAnimationFrame(step); else this.raf = null;
    };
    this.raf = requestAnimationFrame(step);
  }
}
const tnMs = () => TUNINGS[S.ui.tuning][1];
const tnLabel = (m) => nn(m % 12) + (Math.floor(m / 12) - 1);
function renderHeadstock() {
  const ms = tnMs(), pos = [[0, 2], [0, 1], [0, 0], [1, 0], [1, 1], [1, 2]];
  const W = 280, H = 300, post = i => { const [side, row] = pos[i]; return [side ? 186 : 94, 70 + (side ? row : 2 - row) * 62]; }, peg = i => { const [side, row] = pos[i]; return [side ? 246 : 34, 70 + (side ? row : 2 - row) * 62]; };
  let s = `<svg viewBox="0 0 ${W} ${H}" class="headstock" role="group" aria-label="Strings">`;
  s += `<path d="M 80 290 L 72 40 Q 70 18 96 14 L 184 14 Q 210 18 208 40 L 200 290 Z" fill="var(--wood)"/><rect x="104" y="284" width="72" height="8" rx="2" fill="var(--inlay)"/>`;
  for (let i = 0; i < 6; i++) { const [px, py] = post(i), nx = 112 + i * 11.2; s += `<line x1="${px}" y1="${py}" x2="${nx}" y2="288" stroke="var(--string)" stroke-width="${(2.4 - i * 0.3).toFixed(1)}"/><circle cx="${px}" cy="${py}" r="7" fill="var(--fret)"/>`; }
  for (let i = 0; i < 6; i++) {
    const [x, y] = peg(i), [px, py] = post(i), done = T.done.has(i), selected = T.sel === i;
    s += `<line x1="${x}" y1="${y}" x2="${px}" y2="${py}" stroke="var(--fret)" stroke-width="5"/>`;
    s += `<g class="peg ${done ? 'done' : ''} ${selected ? 'sel' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="String ${6 - i}, ${nn(ms[i] % 12)}${done ? ', in tune' : ''}"><circle cx="${x}" cy="${y}" r="25"/><text x="${x}" y="${done ? y + 1 : y - 3}" class="peg-n" text-anchor="middle" dominant-baseline="central">${done ? '✓' : nn(ms[i] % 12)}</text>${done ? '' : `<text x="${x}" y="${y + 17}" class="peg-s" text-anchor="middle">${6 - i}</text>`}</g>`;
  }
  return s + '</svg>';
}
function renderTuner() {
  $('#tTuning').innerHTML = TUNINGS.map((t, i) => `<option value="${i}">${t[0]}</option>`).join('');
  $('#tTuning').value = S.ui.tuning;
  $$('#tnMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.ui.tnmode));
  $('#tnHead').innerHTML = renderHeadstock();
  if (!T.gauge) T.gauge = new TunerGauge($('#tnGauge'));
  tnSetTarget();
  $('#tnListen').textContent = T.listening ? 'Stop listening' : 'Start listening';
  $('#tnListen').classList.toggle('primary', !T.listening);
  $('#tnRef').textContent = T.refTone ? 'Stop reference' : `Play reference (${tnLabel(tnMs()[T.sel])})`;
  $('#tnProgress').textContent = S.ui.tnmode === 'chromatic' ? 'Chromatic: any note' : `${T.done.size} of 6 strings in tune`;
  const curDr = $('#drNote').dataset.set ? $('#drNote').value : '9';
  $('#drNote').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(pc => `<option value="${pc}">${nn(pc)}</option>`).join('');
  $('#drNote').value = curDr; $('#drNote').dataset.set = '1';
}
function tnSetTarget() { if (!T.gauge) return; T.gauge.setTarget(S.ui.tnmode === 'chromatic' ? '' : nn(tnMs()[T.sel] % 12)); T.holdMs = 0; T.celebrated = false; }
function tnRead(text, state) { const r = $('#tnRead'); r.textContent = text; r.dataset.state = state || ''; }
async function tnStart() {
  if (T.listening) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { tnMicHelp(); return; }
  try {
    const ctx = ac();
    T.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    T.src = ctx.createMediaStreamSource(T.stream); T.an = ctx.createAnalyser(); T.an.fftSize = 4096; T.src.connect(T.an);
    T.buf = new Float32Array(T.an.fftSize); T.listening = true; T.hist = []; T.lastTs = performance.now();
    $('#tnMic').hidden = true; tnRead('Play a string', '');
    try { T.wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
    tnLoop(); renderTuner();
  } catch (e) { tnMicHelp(); }
}
function tnMicHelp() {
  $('#tnMic').hidden = false;
  $('#tnMic').innerHTML = `<b>The microphone isn't available here.</b> Open Pocket Rehearsal on its own page to tune by listening: <a href="${PAGES_URL}" target="_blank" rel="noopener">${PAGES_URL.replace('https://', '')}</a>. Allow microphone access when the browser asks. Until then, tap a peg to hear its reference note and tune by ear.`;
}
function tnStop() {
  T.listening = false; clearTimeout(T.timer);
  try { T.src && T.src.disconnect(); } catch (e) {}
  if (T.stream) T.stream.getTracks().forEach(t => t.stop());
  T.stream = null; T.hist = [];
  try { T.wake && T.wake.release(); } catch (e) {} T.wake = null;
  if (T.gauge) T.gauge.reset();
  tnRead('', ''); if (curTab === 'tuner') renderTuner();
}
function tnLoop() {
  if (!T.listening) return;
  T.an.getFloatTimeDomainData(T.buf);
  const f = detectPitch(T.buf, AU.ctx.sampleRate);
  if (f) { const last = T.hist[T.hist.length - 1]; if (last && Math.abs(1200 * Math.log2(f / last)) > 60) T.hist = []; T.hist.push(f); if (T.hist.length > 5) T.hist.shift(); const sorted = T.hist.slice().sort((a, b) => a - b); tnPitch(sorted[Math.floor(sorted.length / 2)]); }
  else { T.hist = []; tnPitch(null); }
  T.timer = setTimeout(tnLoop, 50);
}
function tnPitch(f) {
  const now = performance.now(), dt = now - T.lastTs; T.lastTs = now;
  if (!f) { if (!T.celebrated) { T.gauge.update(null); T.holdMs = 0; T.gauge.setHold(0); } $('#tnHz').textContent = ''; return; }
  $('#tnHz').textContent = `${f.toFixed(1)} Hz`;
  const mf = 69 + 12 * Math.log2(f / S.settings.a4), ms = tnMs();
  let target, label, idx = T.sel;
  if (S.ui.tnmode === 'chromatic') { target = Math.round(mf); label = tnLabel(target); }
  else {
    if (S.ui.tnmode === 'auto') { idx = ms.reduce((bi, m, i) => Math.abs(mf - m) < Math.abs(mf - ms[bi]) ? i : bi, 0); if (idx !== T.sel) { T.sel = idx; T.holdMs = 0; T.celebrated = false; T.gauge.setTarget(nn(ms[idx] % 12)); $('#tnHead').innerHTML = renderHeadstock(); $('#tnRef').textContent = `Play reference (${tnLabel(ms[idx])})`; } }
    target = ms[idx]; label = nn(target % 12);
    if (Math.abs(mf - target) > 9 && Math.abs(mf - 12 - target) < Math.abs(mf - target)) target += 12;
    if (Math.abs(mf - target) > 9 && Math.abs(mf + 12 - target) < Math.abs(mf - target)) target -= 12;
  }
  const cents = (mf - target) * 100, wrong = Math.abs(cents) > 60;
  if (T.celebrated && Math.abs(cents) <= 12) return;
  T.celebrated = false;
  T.gauge.update({ cents, heard: label, wrong });
  if (Math.abs(cents) <= 5) {
    T.holdMs += dt; T.gauge.setHold(T.holdMs / 900); tnRead('In tune. Hold it…', 'in');
    if (T.holdMs >= 900) {
      T.celebrated = true; T.gauge.celebrate(); tnRead(S.ui.tnmode === 'chromatic' ? `${label} is in tune` : `String ${6 - idx} (${label}) is in tune`, 'done');
      if (S.ui.tnmode !== 'chromatic') {
        T.done.add(idx); $('#tnHead').innerHTML = renderHeadstock(); $('#tnProgress').textContent = `${T.done.size} of 6 strings in tune`;
        if (T.done.size === 6) { tnRead('All six strings are in tune', 'done'); chime(); }
        else if (S.ui.tnmode === 'manual') { clearTimeout(T.advT); T.advT = setTimeout(() => { const next = [0, 1, 2, 3, 4, 5].find(i => !T.done.has(i)); if (next != null) { T.sel = next; tnSetTarget(); renderTuner(); tnRead(`Now string ${6 - next} (${nn(ms[next] % 12)})`, ''); } }, 900); }
      }
    }
  } else {
    T.holdMs = 0; T.gauge.setHold(0);
    tnRead(wrong ? (cents < 0 ? 'Way too low: tune up' : 'Way too high: tune down') : cents < 0 ? `Tune up ↑ (${Math.round(-cents)}¢ flat)` : `Tune down ↓ (${Math.round(cents)}¢ sharp)`, wrong ? 'far' : Math.abs(cents) <= 20 ? 'near' : 'far');
  }
}
function tnRefToggle() {
  if (T.refTone) { clearInterval(T.refTone); T.refTone = null; renderTuner(); return; }
  const m = tnMs()[T.sel]; pluck(m, 0, null, 0.85, 2.2); T.refTone = setInterval(() => pluck(m, 0, null, 0.85, 2.2), 2300); renderTuner();
}
function tnPeg(i) {
  T.sel = i; tnSetTarget();
  if (S.ui.tnmode === 'auto' && !T.listening) S.ui.tnmode = 'manual';
  if (T.refTone) { clearInterval(T.refTone); T.refTone = null; }
  pluck(tnMs()[i], 0, null, 0.85, 2.2); renderTuner();
}
function drToggle() {
  if (T.drone) { T.drone.stop(); T.drone = null; $('#drGo').textContent = 'Start drone'; return; }
  const pc = +$('#drNote').value, oct = +$('#drOct').value;
  T.drone = tone(12 * (oct + 1) + pc, null, $('#drType').value); $('#drGo').textContent = 'Stop drone';
}

/* ---------- guided exercises: data ---------- */
const nt = (s, f, fg) => ({ s, f, fg: fg || 0 });
const rev = a => a.slice().reverse();
function seq(list, d, pick = 'alt') {
  let t = 0, pd = 'D'; const ev = [];
  for (const it of list) {
    const e = Array.isArray(it) ? { n: [nt(it[0], it[1], it[2])], x: it[3] || '' } : Object.assign({}, it, { n: it.n.map(n => Object.assign({}, n)) });
    e.t = t; e.d = e.d || d; t += e.d;
    if (e.x === undefined) e.x = '';
    if (e.p === undefined) {
      if (e.x === 'h' || e.x === 'p' || e.x === '/') e.p = '';
      else if (pick === 'down') e.p = 'D';
      else if (pick === 'alt') { e.p = pd; pd = pd === 'D' ? 'U' : 'D'; }
      else e.p = '';
    }
    ev.push(e);
  }
  return { ev, len: t };
}
function pad(r, mult = 4) { const L = Math.ceil(r.len / mult - 1e-6) * mult; if (L > r.len + 1e-6 && r.ev.length) r.ev[r.ev.length - 1].d += L - r.len; return { ev: r.ev, L }; }
const MAJ = [0, 2, 4, 5, 7, 9, 11];
const MINP = [0, 3, 5, 7, 10];
const QUAL3 = ['', 'm', 'm', '', '', 'm', 'dim'];
const pcsOf = (key, ivs) => ivs.map(i => ((key + i) % 12 + 12) % 12);
const loopUD = a => a.length < 3 ? a.slice() : a.concat(rev(a).slice(1, a.length - 1));
const zigUp = lists => lists.flatMap((l, i) => i % 2 ? rev(l) : l);
const zigDown = lists => lists.flatMap((l, i) => i % 2 ? l : rev(l));
function fit(arr, n) { if (!arr.length) return []; const cyc = arr.length > 2 ? arr.concat(rev(arr).slice(1, -1)) : arr; const out = []; for (let i = 0; i < n; i++) out.push(cyc[i % cyc.length]); return out; }
function fingerFor(f, lo, hi) { if (f === 0) return 0; const base = lo <= 0 ? 1 : (hi - lo >= 4 ? lo + 1 : lo); return clamp(f - base + 1, 1, 4); }
function winNotes(lo, hi, pcs) {
  const out = [];
  for (let s = 5; s >= 0; s--) for (let f = Math.max(0, lo); f <= hi; f++) if (pcs.includes((OPEN[s] + f) % 12)) out.push({ s, f, m: OPEN[s] + f });
  out.sort((a, b) => a.m - b.m || b.s - a.s);
  const seen = new Set(), res = [];
  for (const n of out) { if (seen.has(n.m)) continue; seen.add(n.m); res.push([n.s, n.f, fingerFor(n.f, lo, hi)]); }
  return res;
}
function cagedWins(key, ton) {
  const minorPc = ton === 'maj' ? (key + 9) % 12 : key, r = (minorPc - 4 + 12) % 12;
  return POS.map((p, i) => {
    let w = null;
    for (const o of [0, 12, -12]) { const lo = r + p.a + o, hi = r + p.b + o; if (lo >= -1 && hi <= 15) { w = { lo: Math.max(0, lo), hi }; break; } }
    if (!w) w = { lo: Math.max(0, r + p.a), hi: Math.min(15, r + p.b) };
    return Object.assign(w, { i, c: p.c });
  });
}
const sortedWins = (key, ton) => cagedWins(key, ton).slice().sort((a, b) => a.lo - b.lo);
function npsFingers(list) {
  const by = new Map(); list.forEach(n => { if (!by.has(n.s)) by.set(n.s, []); by.get(n.s).push(n); });
  by.forEach(g => {
    g.sort((a, b) => a.f - b.f);
    if (g.length === 3) { const d1 = g[1].f - g[0].f, d2 = g[2].f - g[1].f; const fs = d1 === 1 ? [1, 2, 4] : d2 === 1 ? [1, 3, 4] : [1, 2, 4]; g.forEach((n, k) => { n.fg = n.f === 0 ? 0 : fs[k]; }); }
    else g.forEach((n, k) => { n.fg = n.f === 0 ? 0 : [1, 3, 4, 4][k]; });
  });
}
function nps(key, scale, startPc, strings, per) {
  const first = npsRaw(key, scale, startPc, strings, per);
  if (Math.max(...first.map(n => n[1])) <= 17) return first;
  const pcs = pcsOf(key, scale).slice().sort((x, y) => ((x - 4 + 12) % 12) - ((y - 4 + 12) % 12));
  for (const pc of pcs) { const alt = npsRaw(key, scale, pc, strings, per); if (Math.max(...alt.map(n => n[1])) <= 17) return alt; }
  return first;
}
function npsRaw(key, scale, startPc, strings, per) {
  const pcs = pcsOf(key, scale);
  let f0 = ((startPc - 4) % 12 + 12) % 12;
  let m = OPEN[5] + f0; const out = [];
  for (const s of strings) for (let k = 0; k < per; k++) { out.push({ s, f: m - OPEN[s], m }); do { m++; } while (!pcs.includes(m % 12)); }
  if (out.some(n => n.f < 0)) out.forEach(n => { n.f += 12; });
  npsFingers(out);
  return out.map(n => [n.s, n.f, n.fg]);
}
function chordPcs3(key, deg) { return [0, 2, 4].map(k => (key + MAJ[(deg + k) % 7]) % 12); }
const chordName3 = (key, deg) => nn((key + MAJ[deg]) % 12) + QUAL3[deg];
const SETS = { gbe: [2, 1, 0], dgb: [3, 2, 1], adg: [4, 3, 2], ead: [5, 4, 3] };
function voicings(set, pcs) {
  const out = [];
  for (let a = 0; a <= 15; a++) for (let b = 0; b <= 15; b++) for (let c = 0; c <= 15; c++) {
    const fr = [a, b, c], ps = fr.map((f, i) => (OPEN[set[i]] + f) % 12);
    if (new Set(ps).size !== 3 || !ps.every(p => pcs.includes(p))) continue;
    const nz = fr.filter(f => f > 0);
    if (nz.length && Math.max(...nz) - Math.min(...nz) > 3) continue;
    if (fr.includes(0) && nz.length && Math.max(...nz) > 4) continue;
    out.push(fr);
  }
  out.sort((x, y) => Math.max(...x) - Math.max(...y) || Math.min(...x) - Math.min(...y));
  return out;
}
function voicingEvents(set, fr, name) {
  const nz = fr.filter(f => f > 0), mn = nz.length ? Math.min(...nz) : 0;
  const N = fr.map((f, i) => nt(set[i], f, f === 0 ? 0 : clamp(f - mn + 1, 1, 4)));
  const l = [{ n: N, d: 1, p: 'D', chord: name }];
  [0, 1, 2, 1, 0, 1].forEach(i => l.push({ n: [N[i]], chord: name }));
  return l;
}
function triadNeck(key, set) { const v = voicings(set, chordPcs3(key, 0)), name = chordName3(key, 0); return pad(seq(v.flatMap(fr => voicingEvents(set, fr, name)), 0.5)); }
function triadProgVL(key, set, degs) {
  let prev = null; const l = [];
  degs.forEach(deg => {
    const vs = voicings(set, chordPcs3(key, deg)); if (!vs.length) return;
    let pickV;
    if (!prev) pickV = vs.find(v => Math.min(...v) >= 3) || vs[0];
    else pickV = vs.slice().sort((a, b) => a.reduce((t, f, i) => t + Math.abs(f - prev[i]), 0) - b.reduce((t, f, i) => t + Math.abs(f - prev[i]), 0))[0];
    prev = pickV; l.push(...voicingEvents(set, pickV, chordName3(key, deg)));
  });
  return pad(seq(l, 0.5));
}
const rep = (a, n) => Array.from({ length: n }, () => a).flat();
const CYC4 = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];
function onStr(s, pc) { let f = ((pc - OPEN[s]) % 12 + 12) % 12; if (f === 0) f = 12; return [s, f, 0]; }
function inWindow(pc, lo, hi) { for (let s = 5; s >= 0; s--) for (let f = lo; f <= hi; f++) if ((OPEN[s] + f) % 12 === pc) return [s, f, clamp(f - lo + 1, 1, 4)]; return null; }
function allPos(pc, maxF = 15) { const o = []; for (let f = 0; f <= maxF; f++) for (let s = 5; s >= 0; s--) if ((OPEN[s] + f) % 12 === pc) o.push([s, f, 0]); return o; }
function octavePairs(pc) {
  const l = [];
  allPos(pc, 15).filter(([s]) => s >= 2).forEach(([s, f]) => { const of = f + (s >= 4 ? 2 : 3); if (of <= 17) l.push([s, f, 1], [s - 2, of, s >= 4 ? 3 : 4]); });
  return l;
}
function powerShapes(pc) { return allPos(pc, 15).filter(([s]) => s >= 3).map(([s, f]) => ({ n: [nt(s, f, f ? 1 : 0), nt(s - 1, f + 2, f ? 3 : 2)] })); }
function oneStr(key, s) { const pcs = pcsOf(key, MAJ), l = []; for (let f = 0; f <= 14; f++) if (pcs.includes((OPEN[s] + f) % 12)) l.push([s, f, 0]); return l; }
function legato3(list) {
  const up = list.map((n, i) => { const first = i === 0 || list[i - 1][0] !== n[0]; return [n[0], n[1], n[2], first ? '' : 'h']; });
  const d = rev(list);
  const dn = d.map((n, i) => { const first = i === 0 || d[i - 1][0] !== n[0]; return [n[0], n[1], n[2], first ? '' : 'p']; });
  return up.concat(dn);
}
const pentBox = (key, i) => { const w = cagedWins(key, 'min')[i]; return winNotes(w.lo, w.hi, pcsOf(key, MINP)); };
const triTones = (key, w, ivs) => winNotes(w.lo, w.hi, pcsOf(key, ivs));
const QUAL7 = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'];
function seqPattern(N, offs) {
  const mx = Math.max(...offs), up = [], dn = [];
  for (let i = 0; i + mx < N.length; i++) offs.forEach(o => up.push(N[i + o]));
  for (let i = N.length - 1; i - mx >= 0; i--) offs.forEach(o => dn.push(N[i - o]));
  return up.concat(dn);
}
function chordPcs7(key, deg) { return [0, 2, 4, 6].map(k => (key + MAJ[(deg + k) % 7]) % 12); }
const chordName7 = (key, deg) => nn((key + MAJ[deg]) % 12) + QUAL7[deg];
function arpBar(key, deg, w, dir) {
  const tones = winNotes(w.lo, w.hi, chordPcs7(key, deg)), name = chordName7(key, deg);
  return fit(dir === 'down' ? rev(tones) : tones, 8).map(([s, f, fg]) => ({ n: [nt(s, f, fg)], chord: name }));
}
function guideLine(key, w) {
  const steps = [[1, 2], [1, 6], [4, 2], [4, 6], [0, 2], [0, 6], [0, 0]];
  let prev = null; const out = [];
  steps.forEach(([deg, k], i) => {
    const pc = (key + MAJ[(deg + k) % 7]) % 12;
    const cands = winNotes(w.lo, w.hi, [pc]);
    let best = cands[0];
    if (cands.length) {
      if (prev == null) best = cands.slice().sort((a, b) => Math.abs(a[0] - 2.5) - Math.abs(b[0] - 2.5))[0];
      else best = cands.slice().sort((a, b) => Math.abs(OPEN[a[0]] + a[1] - prev) - Math.abs(OPEN[b[0]] + b[1] - prev))[0];
      prev = OPEN[best[0]] + best[1];
      out.push({ n: [nt(best[0], best[1], best[2])], d: i === 6 ? 4 : 2, chord: chordName7(key, deg) });
    }
  });
  return out;
}
function transposeShape(list, key, ref) {
  const o0 = ((key - ref) % 12 + 12) % 12;
  const cands = [o0, o0 - 12].map(o => ({ o, fr: list.map(it => it[1] + o) }));
  const ok = cands.filter(c => Math.min(...c.fr) >= 1 && Math.max(...c.fr) <= 17);
  const best = (ok.length ? ok : cands).sort((a, b) => Math.abs(a.o) - Math.abs(b.o))[0];
  return list.map(it => [it[0], it[1] + best.o, it[2], it[3], it[4]]);
}
const withPicks = list => list.map(([s, f, fg, x, p]) => ({ n: [nt(s, f, fg)], x: x || '', p: p || '' }));
const SW3m = [[2, 14, 3, '', 'D'], [1, 13, 2, '', 'D'], [0, 12, 1, '', 'D'], [1, 13, 2, '', 'U']];
const SW3M = [[2, 14, 3, '', 'D'], [1, 14, 4, '', 'D'], [0, 12, 1, '', 'D'], [1, 14, 4, '', 'U']];
const SW5m = [[4, 12, 1, '', 'D'], [3, 14, 3, '', 'D'], [2, 14, 3, '', 'D'], [1, 13, 2, '', 'D'], [0, 12, 1, '', 'D'], [1, 13, 2, '', 'U'], [2, 14, 3, '', 'U'], [3, 14, 3, '', 'U']];
const SW5M = [[4, 12, 1, '', 'D'], [3, 14, 3, '', 'D'], [2, 14, 3, '', 'D'], [1, 14, 4, '', 'D'], [0, 12, 1, '', 'D'], [1, 14, 4, '', 'U'], [2, 14, 3, '', 'U'], [3, 14, 3, '', 'U']];
const sweep = (shape, key, n) => pad(seq(withPicks(rep(transposeShape(shape, key, 9), n)), 0.25));
function slideLink(k, a, b, s) {
  const A = pentBox(k, a), B = pentBox(k, b), As = A.filter(n => n[0] === s), Bs = B.filter(n => n[0] === s);
  const aTop = As[As.length - 1], bTop = Bs[Bs.length - 1];
  const up = A.filter(n => n[0] > s).concat([As[0], aTop, [s, bTop[1], aTop[2], '/']], B.filter(n => n[0] < s));
  const dn = rev(B.filter(n => n[0] < s)).slice(1).concat([[s, bTop[1], aTop[2]], [s, aTop[1], aTop[2], '/'], As[0]], rev(A.filter(n => n[0] > s)));
  return up.concat(dn);
}
function octRun(k, wins, strs) {
  const off = s => (s >= 4 ? 2 : 3), out = [];
  wins.forEach(w => winNotes(w.lo, w.hi, pcsOf(k, MINP)).filter(n => strs.includes(n[0])).forEach(n => out.push({ n: [nt(n[0], n[1], 1), nt(n[0] - 2, n[1] + off(n[0]), 3)] })));
  return out;
}
function dyadLine(k, lo, hi, step) {
  const sc = pcsOf(k, MAJ), d = OPEN[lo] - OPEN[hi], L = [];
  for (let f = 0; f <= 14; f++) { const pc = (OPEN[lo] + f) % 12; if (!sc.includes(pc)) continue; const i = sc.indexOf(pc), up = sc[(i + step) % 7], iv = ((up - pc) % 12 + 12) % 12, f2 = f + iv + d; if (f2 >= 0 && f2 <= 16) L.push([f, f2]); }
  let st = L.findIndex(([f]) => (OPEN[lo] + f) % 12 === k); if (st < 0 || st + 8 > L.length) st = Math.max(0, L.length - 8);
  return L.slice(st, st + 8).map(([f, f2]) => ({ n: [nt(lo, f, 0), nt(hi, f2, 0)] }));
}
function pedalFor(k, f) {
  for (const pc of [k, (k + 7) % 12]) for (const s of [5, 4, 3]) if (OPEN[s] % 12 === pc) return nt(s, 0, 0);
  const c = allPos(k, 17).concat(allPos((k + 7) % 12, 17)).filter(([s, ff]) => s >= 4 && ff > 0);
  c.sort((a, b) => Math.abs(a[1] - f) - Math.abs(b[1] - f)); return nt(c[0][0], c[0][1], 1);
}
const EXCATS = ['Fretboard fluency', 'Arpeggios and chords', 'Technique', 'Riff building'];
/* ---------- fretboard songs and studies ---------- */
// Each bar carries its own harmony. The player and the path previews read the same events.
const NECK_PAIRS = ['Move a riff', 'Connect positions', 'Build chord melodies', 'Play the changes'];
const neckMod = n => (n % 12 + 12) % 12;
const neckFret = (s, pc, low = 1) => low + neckMod(pc - OPEN[s] - low);
const neckHit = (notes, d, x = '') => ({n:[notes].flat(), d, x});
function neckBar(root, minor, hits) {
  const chord = nn(root) + (minor ? 'm' : '');
  const bass = 36 + neckMod(root - 36);
  return hits.map((hit,i) => ({
    ...hit, chord, harmony:i ? null : [bass,bass+7,bass+(minor?15:16)],
    n:hit.n.map(n=>({...n,lab:IVL[neckMod(OPEN[n.s]+n.f-root)]}))
  }));
}
function neckScore(bars) {
  const score=seq(bars.flat(),1,'none');
  return {ev:score.ev,L:score.len};
}
const minorLoop = [[0,true],[8,false],[3,false],[10,false]];
const majorLoop = [[0,false],[7,false],[9,true],[5,false]];
function octaveHook(k,v) {
  return neckScore(minorLoop.map(([offset,m],i)=>{
    const root=k+offset,s=[[5,5,4,5],[4,3,3,4],[5,4,3,2]][v][i];
    const f=neckFret(s,root,1), a=nt(s,f,1), b=nt(s-2,f+(s<4?3:2),s<4?4:3);
    const pair=[a,b], h=neckHit;
    // Leave room for the jump back to the opening root.
    if(i===3&&v===0)return neckBar(root,m,[h(a,.5,'PM'),h(a,.5,'PM'),h(b,.5),h(pair,2.5)]);
    if(i===3&&v===2)return neckBar(root,m,[h(pair,.75),h(a,.25,'PM'),h(b,.5),h(pair,2.5)]);
    return neckBar(root,m,[
      [h(a,1),h(b,.5),h(pair,1.5),h(b,1)],
      [h(pair,1.5),h(a,.5),h(b,1),h(pair,1)],
      [h(pair,.75),h(a,.25,'PM'),h(b,.5),h(pair,1),h(a,.5,'PM'),h(b,1)]
    ][v]);
  }));
}
function twinHook(k,v) {
  // Both positions sound at the exact same register, including the B-string adjustment.
  const base=56+neckMod(k-56), h=neckHit;
  return neckScore([0,0,0,0].map((_,i)=>{
    const s=v===0?3:v===1?2:[3,2,3,2][i];
    const note=iv=>{const str=iv<5?s:s-1;return nt(str,base+iv-OPEN[str],iv===0?1:iv===3?4:iv===5?(s===3?1:2):(s===3?3:4));};
    const hit=(iv,d)=>h(note(iv),d);
    return neckBar(k,true,i<2
      ? [hit(0,1),hit(3,.5),hit(5,.5),hit(7,1.5),hit(5,.5)]
      : [hit(3,.5),hit(0,1),hit(5,.5),hit(3,.5),hit(0,1.5)]);
  }));
}
function pentSlide(k,v) {
  const s=v===0?2:1, f=neckFret(s,k), h=neckHit;
  const pick=(iv,d,slide=false)=>{
    const upper=iv>=7, str=upper?s-1:s;
    return h(nt(str,OPEN[s]+f+iv-OPEN[str]),d,slide?'/':'');
  };
  const a=[pick(0,1),pick(3,.5),pick(5,.5,true),pick(7,1.5),pick(5,.5)];
  const b=[pick(7,.5),pick(10,1),pick(12,.5,true),pick(10,.5),pick(7,1.5)];
  const c=[pick(12,1.5),pick(10,.5,true),pick(7,.5),pick(5,.5),pick(3,1,true)];
  const d=[pick(5,.5),pick(3,.5,true),pick(0,1),pick(3,.5),pick(0,1.5)];
  return neckScore([a,v?b:d,v===2?c:a,d].map((line,i)=>neckBar(k+(i===1||i===2?3:0),i===0||i===3,line)));
}
function sixthHook(k,v) {
  const top=v===1?1:0, base=neckFret(top,k), h=neckHit;
  const pair=i=>{
    const a=base+MAJ[i], b=OPEN[top]+base+MAJ[i+2]-12-OPEN[top+2];
    return [nt(top+2,b,2),nt(top,a,1)];
  };
  return neckScore([[0,1,2],[3,2,1],[4,3,2],[1,2,0]].map(([i,j,l],bar)=>{
    const [a,b,c]=[i,j,l].map(pair);
    return neckBar(k+[0,5,9,0][bar],bar===2,v===2
      ? [h(a[0],.5),h(a[1],1),h(b,.5),h(c[0],.5),h(c[1],.5),h(c,1)]
      : [h(a,1.5),h(b,.5),h(c,2)]);
  }));
}
// Close three-part voicings in pitch order. Choose by actual motion across all voices.
function neckGrips(root,m,s) {
  const pitches=[0,m?3:4,7], out=[];
  for(let f=1;f<=18;f++){
    const low=OPEN[s]+f, inv=pitches.indexOf(neckMod(low-root));
    if(inv<0)continue;
    const grip=[0,1,2].map(j=>nt(s-j,low+neckMod(pitches[(inv+j)%3]-pitches[inv])-OPEN[s-j]));
    if(grip.every(n=>n.f>=1&&n.f<=18))out.push(grip);
  }
  return out;
}
function neckChanges(k,s,progression,anchor) {
  let prior=[anchor,anchor,anchor];
  return progression.map(([offset,m])=>{
    const cost=grip=>grip.reduce((a,n,i)=>a+Math.abs(n.f-prior[i]),0);
    const grip=neckGrips(k+offset,m,s).sort((a,b)=>cost(a)-cost(b))[0];
    prior=grip.map(n=>n.f);
    return grip;
  });
}
function inversionHook(k,v) {
  const s=v===1?3:2, h=neckHit, grips=neckGrips(k,false,s);
  const start=Math.max(0,Math.min(grips.length-3,grips.findIndex(g=>g[0].f>=4)));
  return neckScore([0,1,2,1].map((which,i)=>{
    const g=grips[start+which], [a,b,c]=g;
    return neckBar(k,false,v===2
      ? [h(c,.5),h(b,.5),h(a,.5),h([b,c],1),h(a,.5),h(g,1)]
      : [h(a,.5),h(b,.5),h(c,1),h(g,2)]);
  }));
}
function shimmerHook(k,v) {
  // I – vi – IV – Vsus4 resolving to V. Preserve the tonic as the highest voice until the resolution.
  const s=v===1?1:0, f=neckFret(s,k,3), high=OPEN[s]+f, h=neckHit;
  return neckScore([[0,false,-8,-5],[9,true,-8,-3],[5,false,-7,-3],[7,false,-10,-5]].map(([off,m,x,y],i)=>{
    const a=nt(s+2,high+x-OPEN[s+2]),b=nt(s+1,high+y-OPEN[s+1]),c=nt(s,f),end=nt(s,f-(i===3?1:0));
    const ring=(n,hold)=>({...n,hold});
    const bar=neckBar(k+off,m,v===2
      ? [h([a,c],.75),h(b,.25),h(c,.5),h(a,.5),h(b,.5),h([a,end],1),h(b,.5)]
      : [h(ring(a,2),.5),h(ring(b,1.5),.5),h(c,1),h([a,b,end],2)]);
    if(i===3)bar.forEach((e,j)=>{if(j<(v===2?5:3))e.chord+='sus4';});
    // Keep the backing third out of the suspension.
    if(i===3)bar[0].harmony.pop();
    return bar;
  }));
}
function targetHook(k,v) {
  const h=neckHit, s=v===1?3:2, grips=neckChanges(k,s,majorLoop,v===1?9:5);
  return neckScore(majorLoop.map(([off,m],i)=>{
    const g=grips[i], find=iv=>g.find(n=>neckMod(OPEN[n.s]+n.f-k-off)===iv);
    const t=find(m?3:4), r=find(0), p=find(7);
    const next=grips[(i+1)%4], [nOff,nMin]=majorLoop[(i+1)%4];
    const dest=next.find(n=>neckMod(OPEN[n.s]+n.f-k-nOff)===(nMin?3:4));
    const approach=nt(dest.s,dest.f+(dest.f>1?-1:1));
    return neckBar(k+off,m,v===2
      ? [h(t,1.5),h(p,.5),h(r,.5),h(t,1),h(approach,.5)]
      : [h(t,1.5),h(r,.5),h(p,1),h(t,1)]);
  }));
}
function chorusHook(k,v) {
  const h=neckHit, progression=[[0,true],[3,false],[10,false],[8,false]];
  const a=neckChanges(k,3,progression,6), b=neckChanges(k,2,progression,10);
  return neckScore(progression.map(([off,m],i)=>{
    const g=(v===1||v===2&&i%2?b:a)[i], [lo,mid,hi]=g;
    const s=4, f=neckFret(s,k+off,Math.min(7,Math.max(1,lo.f-6))), octave=[nt(s,f,1),nt(s-2,f+2,3)];
    return neckBar(k+off,m,[
      [h(g,1.5),h(mid,.5),h(hi,1),h([lo,mid],1)],
      [h([lo,hi],1),h(mid,.5),h(hi,.5),h(g,1.5),h(hi,.5)],
      [h(octave,1.5),h(lo,.5),h(hi,.5),h(mid,.5),h([lo,hi],1)]
    ][v]);
  }));
}
function neckStudy(id,title,why,tip,key0,minor,labels,unit,build,steps) {
  return {id:'neck_'+id,cat:'Fretboard fluency',title,about:why,tip,key0,keyed:minor?'min':'maj',labels,unit,
    steps:steps.map(([n,d,bpm,listen],i)=>({
      n,d,bpm,goal:bpm+10,listen,criteria:listen+' Play two steady loops at the goal, including the jump back to bar one.',
      build:k=>build(k,i)
    }))};
}
const NECK = [
  neckStudy('octaves','Octaves with a backbeat','Carry a bass line up the neck and turn it into a punchy octave riff.',
    'Fret the lower note first. Brush the middle string with your index finger to silence it. Across the B string, reach one fret farther.',9,true,'note','u2',octaveHook,[
    ['Bass and answer','Play the root on one and its octave on two. Hit both on the “and” of two. Double the bass in bar four.',72,'The two notes should fuse into one strong attack.'],
    ['Higher roots','Start with the octave pair. Move the bass part onto the A and D strings and let the higher note cut through.',76,'Keep the offbeat bass pickup short and clear.'],
    ['Across all six','Climb one string pair per bar. Mute the short bass hits and let the octave stabs ring.',80,'The last high note should drop cleanly into the opening bass note.']]),
  neckStudy('twins','One hook, two positions','Move a minor riff to another string set without changing a single pitch.',
    'Compare the first notes on D and G. The G to B crossing changes the shape by one fret. Listen for the brighter attack on thinner strings.',9,true,'note','u3',twinHook,[
    ['Thick strings','Play the question twice on D and G. Let the long note lean into the answer in bars three and four.',76,'Both repetitions should have the same accent.'],
    ['Thin strings','Play those exact pitches on G and B. Compare the first two bars with the first version.',76,'Keep the melody identical as its tone changes.'],
    ['Trade places','Switch positions every bar. Look at the next starting fret while the long note rings.',82,'Make the position change hard to hear.']]),
  neckStudy('slides','Slide out of the box','Connect minor pentatonic positions with a slide that carries the melody.',
    'Pick before each slide. Keep the fingertip down and arrive at the new fret on the written beat.',9,true,'degree','u5',pentSlide,[
    ['Short answer','Slide from the flat third to the fourth on G. Let the fifth hang on B before answering down low.',70,'The destination should sound on time without a second pick attack.'],
    ['Reach the octave','Start on B. Climb to the high root in bar two, then bring the opening phrase back.',74,'Give the upper root a clear arrival.'],
    ['Long descent','Connect the high answer to the low root through two descending slides in bar three.',80,'Keep the descent as loud as the climb.']]),
  neckStudy('sixths','A melody in sixths','Give a single-note line a second voice, with a string of space between them.',
    'Pinch the two strings with pick and middle finger or thumb and index. The gap alternates between eight and nine semitones.',7,false,'degree','u6',sixthHook,[
    ['Top line','Play G and high e together. Follow the upper melody and let the last pair in each bar ring for two beats.',68,'Both notes should begin together.'],
    ['Middle strings','Move the same contour to D and B. Watch where the fingers line up and where they split.',72,'Keep the unused G string silent.'],
    ['Roll and pinch','Separate the two voices on beats one and three. Bring them together on the offbeat and the last beat.',76,'Keep the top line audible through every pinch.']]),
  neckStudy('inversions','Three views of one chord','Climb through three triad inversions and make the highest note sing.',
    'Use Chord tones to track the root as it changes strings. Release pressure between shapes so the shift stays quiet.',0,false,'chord','u7',inversionHook,[
    ['Top three','Pick low to high, then hit all three together. Move up twice and come back one shape.',70,'The top voice should change while the harmony stays still.'],
    ['Middle three','Play the same idea on D, G and B. Find the root in each shape before you move.',74,'Let every chord ring evenly for two beats.'],
    ['Reverse the roll','Lead with the top note. Answer the descending roll with two notes on the “and” of two.',80,'The syncopated answer should stand out from the roll.']]),
  neckStudy('shimmer','A ringing note over moving chords','Keep a high note floating above four chords, then resolve it by a half step.',
    'Let the upper finger stay put until the last chord changes from suspended to major. Lift the lower fingers only as the harmony moves.',2,false,'chord','u9',shimmerHook,[
    ['High pedal','Let the picked notes overlap. Pinch the full grip on beat three and listen for the final half-step drop.',66,'The top note should stay at the same pitch until the final pinch.'],
    ['Warmer register','Rebuild the line with the B string on top. Keep the D and G strings ringing under it.',70,'The inner voices should change without cutting the top note short.'],
    ['Broken accents','Pinch the outside voices, catch the middle note late on beat one, then bring the pair back on the “and” of three.',74,'Keep the short pickup lighter than the opening pinch.']]),
  neckStudy('thirds','Land on the third','Make a lead line follow the chords by hitting each new third on beat one.',
    'The third tells you when the progression turns minor. Leave the backing chords on and mute Notes to hear how your line fits.',7,false,'chord','u8',targetHook,[
    ['Outline the change','Start each bar on 3 or b3, visit the root and fifth, then return to the third.',70,'The minor third in bar three should sound settled against the backing.'],
    ['New register','Track the same four targets on the middle strings. Let the first note breathe before the two shorter notes.',74,'Keep the four downbeats equally strong.'],
    ['Approach tones','Catch the next third from one fret away on the “and” of four. Loop bars three and four to hear the turn.',80,'Each brief clash should resolve exactly on the next downbeat.']]),
  neckStudy('chorus','Turn a riff into a chorus','Alternate octave punches and ringing triads across two registers.',
    'Learn bars one and two as a pair. Keep your eyes on the next landing fret during the long opening hit of each bar.',4,true,'chord','u4',chorusHook,[
    ['Low guitar','Play a short chord part on D, G and B. Echo the middle note on the “and” of two, then lift out the melody.',74,'Keep the chord change clear without making the inner notes disappear.'],
    ['High guitar','Play the second guitar part on G, B and high e. Start with a pinch and let the full chord bloom on beat three.',78,'Give the high note a voice of its own.'],
    ['Both parts','Punch the root in octaves, then jump to a broken triad. Alternate the low and high guitar parts every bar.',82,'The octave attack and the answer should sound like two players in time.']])
];
const ESSENTIALS = NECK.map((e,i)=>{
  e.lvl=['Groove','Movement','Harmony','Lead & rhythm'][Math.floor(i/2)];
  return {id:e.id,why:e.about};
});
const ESS_IX = Object.fromEntries(ESSENTIALS.map((x, i) => [x.id, i]));
function isEss(id) { return Object.prototype.hasOwnProperty.call(ESS_IX, id); }
function essList() { return ESSENTIALS.map(x => ({ ...x, e: EX.find(e => e.id === x.id) })).filter(x => x.e && !exSkipped(x.id)); }
function exComplete(e) { const st = exStat(e.id); return e.steps.every((_, i) => st.done[i]); }
function exSkipped(id) { return S.exskip.includes(id); }
function essNext() { return essList().find(x => !exComplete(x.e) && !exSkipped(x.id)) || null; }
const EX = [...NECK,
  { id: 'pentall', cat: 'Positions and scales', title: 'Minor pentatonic: all five boxes', keyed: 'min', key0: 9, labels: 'degree', lvl: 'Intermediate', about: 'Link the five pentatonic boxes until the whole neck feels like one scale. Works in any key.', tip: 'Shift on the string where the boxes overlap. Watch the scale-degree labels: know where every root (1) and b3 is.', steps: [
    { n: 'Boxes 1 and 2', d: 'Up box 1, down box 2, in 8th notes.', bpm: 70, goal: 130, build: k => pad(seq(pentBox(k, 0).concat(rev(pentBox(k, 1))), 0.5)) },
    { n: 'Boxes 2 and 3', d: 'Up box 2, down box 3.', bpm: 70, goal: 130, build: k => pad(seq(pentBox(k, 1).concat(rev(pentBox(k, 2))), 0.5)) },
    { n: 'Boxes 3, 4 and 5', d: 'Up 3, down 4, up 5, down 5.', bpm: 70, goal: 130, build: k => pad(seq(pentBox(k, 2).concat(rev(pentBox(k, 3)), pentBox(k, 4), rev(pentBox(k, 4))), 0.5)) },
    { n: 'All five, climbing', d: 'Up one box, down the next, all the way up the neck and back down.', bpm: 70, goal: 130, build: k => { const l = sortedWins(k, 'min').map(w => winNotes(w.lo, w.hi, pcsOf(k, MINP))); return pad(seq(zigUp(l).concat(zigDown(rev(l))), 0.5)); } },
    { n: 'Diagonal, three notes per string', d: 'Three notes on each string climbs the neck on a diagonal. Up four strings and back, in triplets.', bpm: 60, goal: 120, build: k => { const l = nps(k, MINP, k, [5, 4, 3, 2], 3); return pad(seq(l.concat(rev(l)), 1 / 3)); } } ] },
  { id: 'majcaged', cat: 'Positions and scales', title: 'Major scale in five positions', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Intermediate', about: 'The major scale in each CAGED position, then connected across the neck.', tip: 'Before each run, find the root (1) in the position and say its name. Positions overlap by a fret or two.', steps: [
    ...[0, 1, 2, 3, 4].map(i => ({ n: `Position ${i + 1} (${POS[i].c})`, d: 'Up and down in 8th notes.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[i]; return pad(seq(loopUD(winNotes(w.lo, w.hi, pcsOf(k, MAJ))), 0.5)); } })),
    { n: 'All five, climbing', d: 'Up one position, down the next, up the neck and back.', bpm: 70, goal: 130, build: k => { const l = sortedWins(k, 'maj').map(w => winNotes(w.lo, w.hi, pcsOf(k, MAJ))); return pad(seq(zigUp(l).concat(zigDown(rev(l))), 0.5)); } } ] },
  { id: 'nps3', cat: 'Positions and scales', title: 'Major scale, three notes per string', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Intermediate to advanced', about: 'Three notes on every string gives even picking and legato patterns that move diagonally across the neck.', tip: 'Fingers 1-2-4 for whole steps, 1-3-4 when there is a half step at the top. Keep the thumb behind the neck for the stretches.', steps: [
    { n: 'Pattern from the root', d: 'Six strings up and back, in triplets.', bpm: 60, goal: 120, build: k => pad(seq(loopUD(nps(k, MAJ, k, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) },
    { n: 'Pattern from the 3rd', d: 'Start on the 3rd of the key.', bpm: 60, goal: 120, build: k => pad(seq(loopUD(nps(k, MAJ, (k + 4) % 12, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) },
    { n: 'Pattern from the 5th', d: 'Start on the 5th of the key.', bpm: 60, goal: 120, build: k => pad(seq(loopUD(nps(k, MAJ, (k + 7) % 12, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) },
    { n: 'Legato', d: 'Pick only the first note on each string. Hammer up, pull off down.', bpm: 60, goal: 120, build: k => pad(seq(legato3(nps(k, MAJ, k, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) },
    { n: 'Groups of six', d: 'Two strings at a time, moving across: strings 6-5, 5-4, 4-3, 3-2, 2-1. 16th notes.', bpm: 60, goal: 120, build: k => { const u = nps(k, MAJ, k, [5, 4, 3, 2, 1, 0], 3), l = []; for (let i = 0; i < 5; i++) l.push(...u.slice(i * 3, i * 3 + 6)); return pad(seq(l, 0.25)); } } ] },
  { id: 'seqs', cat: 'Positions and scales', title: 'Scale sequences', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Intermediate to advanced', about: 'Sequences break the up-and-down habit and make scales sound like music. All in the E-shape position of the key.', tip: 'Say the pattern in your head ("1-2-3, 2-3-4"). Sequences are where your picking hand learns to cross strings on both strokes.', steps: [
    { n: 'Groups of three', d: '1-2-3, 2-3-4 and so on, up and back, in triplets.', bpm: 60, goal: 120, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq(seqPattern(winNotes(w.lo, w.hi, pcsOf(k, MAJ)), [0, 1, 2]), 1 / 3)); } },
    { n: 'Groups of four', d: '1-2-3-4, 2-3-4-5, in 16th notes.', bpm: 60, goal: 110, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq(seqPattern(winNotes(w.lo, w.hi, pcsOf(k, MAJ)), [0, 1, 2, 3]), 0.25)); } },
    { n: 'Descending fours', d: '4-3-2-1, 5-4-3-2, climbing up. 16th notes.', bpm: 60, goal: 110, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq(seqPattern(winNotes(w.lo, w.hi, pcsOf(k, MAJ)), [3, 2, 1, 0]), 0.25)); } },
    { n: 'Thirds', d: '1-3, 2-4, 3-5, in 8th notes.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq(seqPattern(winNotes(w.lo, w.hi, pcsOf(k, MAJ)), [0, 2]), 0.5)); } },
    { n: 'Fourths', d: '1-4, 2-5, 3-6. Wider leaps, a modern sound.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq(seqPattern(winNotes(w.lo, w.hi, pcsOf(k, MAJ)), [0, 3]), 0.5)); } } ] },
  { id: 'cagedarp', cat: 'Arpeggios and chords', title: 'CAGED arpeggios', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Intermediate', about: 'The tonic chord as an arpeggio in all five CAGED shapes. These are the notes riffs and melodies land on, and the 3rd is the one that sets the mood.', tip: 'Watch the 3rds. They tell the listener whether a chord is major or minor, so know exactly where they are in every shape.', steps: [
    { n: 'E shape', d: 'Root, 3rd and 5th in the E-shape position, up and down.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(triTones(k, cagedWins(k, 'maj')[1], [0, 4, 7])), 0.5)) },
    { n: 'A shape', d: 'The same chord in the A-shape position.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(triTones(k, cagedWins(k, 'maj')[4], [0, 4, 7])), 0.5)) },
    { n: 'Two shapes linked', d: 'Up the lowest shape, down the next one.', bpm: 70, goal: 130, build: k => { const s = sortedWins(k, 'maj'); return pad(seq(triTones(k, s[0], [0, 4, 7]).concat(rev(triTones(k, s[1], [0, 4, 7]))), 0.5)); } },
    { n: 'All five, climbing', d: 'Up one shape, down the next, all the way up and back.', bpm: 70, goal: 130, build: k => { const l = sortedWins(k, 'maj').map(w => triTones(k, w, [0, 4, 7])); return pad(seq(zigUp(l).concat(zigDown(rev(l))), 0.5)); } },
    { n: 'Major 7, all five', d: 'Add the 7th, a half step below the root. That is the dreamy maj7 sound of emo and indie chords.', bpm: 70, goal: 130, build: k => { const l = sortedWins(k, 'maj').map(w => triTones(k, w, [0, 4, 7, 11])); return pad(seq(zigUp(l), 0.5)); } } ] },
  { id: 'dia7', cat: 'Arpeggios and chords', title: 'Diatonic 7th arpeggios', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Advanced', about: 'Every 7th chord in the key, arpeggiated in one position. Seeing all seven chords inside one shape is how you play over changes without moving around.', tip: 'Chord names show above the tab. Labels show each note\'s scale degree in the key, so you can see which chord tones the arpeggios share.', steps: [
    { n: 'I to IV in the E shape', d: 'Imaj7, ii7, iii7, IVmaj7. One bar each, up.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq([0, 1, 2, 3].flatMap(d => arpBar(k, d, w, 'up')), 0.5)); } },
    { n: 'V to I in the E shape', d: 'V7, vi7, viim7b5, back to Imaj7.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq([4, 5, 6, 0].flatMap(d => arpBar(k, d, w, 'up')), 0.5)); } },
    { n: 'All seven, up and down', d: 'Up one chord, down the next, through the whole key.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq([0, 1, 2, 3, 4, 5, 6, 0].flatMap((d, i) => arpBar(k, d, w, i % 2 ? 'down' : 'up')), 0.5)); } },
    { n: 'All seven in the A shape', d: 'The same idea in a different position.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[4]; return pad(seq([0, 1, 2, 3, 4, 5, 6, 0].flatMap((d, i) => arpBar(k, d, w, i % 2 ? 'down' : 'up')), 0.5)); } } ] },
  { id: 'twofive', cat: 'Arpeggios and chords', title: 'ii–V–I arpeggios and guide tones', keyed: 'maj', key0: 0, labels: 'degree', lvl: 'Advanced', about: 'The most important progression in jazz and much of pop. Outline each chord, then connect them with guide tones: the 3rds and 7ths.', tip: 'In the guide-tone step, notice how the 7th of each chord falls by a half step to the 3rd of the next. That move is the sound of a chord change.', steps: [
    { n: 'Arpeggios in the E shape', d: 'ii7, V7, Imaj7, one bar each.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[1]; return pad(seq([...arpBar(k, 1, w, 'up'), ...arpBar(k, 4, w, 'up'), ...arpBar(k, 0, w, 'up'), ...arpBar(k, 0, w, 'down')], 0.5)); } },
    { n: 'Guide tones', d: 'Only the 3rd and 7th of each chord, in half notes, moving to the nearest note each time.', bpm: 70, goal: 120, build: k => pad(seq(guideLine(k, cagedWins(k, 'maj')[1]), 2)) },
    { n: 'Arpeggios in the A shape', d: 'Same progression, new position.', bpm: 70, goal: 130, build: k => { const w = cagedWins(k, 'maj')[4]; return pad(seq([...arpBar(k, 1, w, 'up'), ...arpBar(k, 4, w, 'up'), ...arpBar(k, 0, w, 'up'), ...arpBar(k, 0, w, 'down')], 0.5)); } },
    { n: 'Up ii, down V, up I', d: 'Alternate direction so each chord connects smoothly to the next.', bpm: 70, goal: 140, build: k => { const w = cagedWins(k, 'maj')[1]; const root = winNotes(w.lo, w.hi, [k])[0]; return pad(seq([...arpBar(k, 1, w, 'up'), ...arpBar(k, 4, w, 'down'), ...arpBar(k, 0, w, 'up'), { n: [nt(root[0], root[1], root[2])], d: 4, chord: chordName7(k, 0) }], 0.5)); } } ] },
  { id: 'triads', cat: 'Arpeggios and chords', title: 'Triad inversions on every string set', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Intermediate to advanced', about: 'Every inversion of the tonic triad on each group of three strings, then real progressions where each chord moves to the closest shape.', tip: 'Each shape has the root (1) in a different place. Learn to spot it instantly; that\'s what makes these usable in a band.', steps: [
    { n: 'G-B-e strings', d: 'Every inversion up the neck: strum, then pick.', bpm: 60, goal: 110, build: k => triadNeck(k, SETS.gbe) },
    { n: 'D-G-B strings', d: 'Same chord, next string set down.', bpm: 60, goal: 110, build: k => triadNeck(k, SETS.dgb) },
    { n: 'A-D-G strings', d: 'Middle strings. Fuller sound.', bpm: 60, goal: 110, build: k => triadNeck(k, SETS.adg) },
    { n: 'E-A-D strings', d: 'Low strings. Useful for riffs.', bpm: 60, goal: 110, build: k => triadNeck(k, SETS.ead) },
    { n: 'I–vi–IV–V on G-B-e', d: 'Each chord takes the nearest shape, so your hand barely moves.', bpm: 60, goal: 110, build: k => triadProgVL(k, SETS.gbe, [0, 5, 3, 4]) },
    { n: 'I–V–vi–IV on D-G-B', d: 'The most common progression in pop and alternative, voice-led on the next set down.', bpm: 60, goal: 110, build: k => triadProgVL(k, SETS.dgb, [0, 4, 5, 3]) } ] },
  { id: 'sweeps', cat: 'Technique', title: 'Sweep-picked arpeggios', keyed: 'min', key0: 9, labels: 'degree', lvl: 'Advanced', about: 'One continuous pick motion across the strings, like a slow strum where each note sounds separately.', tip: 'Let the pick fall through the strings in one motion. Lift each fretting finger as soon as its note has sounded, so notes don\'t ring together.', steps: [
    { n: '3-string minor', d: 'Down-down-down, up. Minor triad on the G, B and high e strings.', bpm: 50, goal: 110, build: k => sweep(SW3m, k, 4) },
    { n: '3-string major', d: 'The same motion, major triad.', bpm: 50, goal: 110, build: k => sweep(SW3M, k, 4) },
    { n: '5-string minor', d: 'From the A string to the high e and back.', bpm: 50, goal: 100, build: k => sweep(SW5m, k, 2) },
    { n: '5-string major', d: 'Same shape with a major 3rd.', bpm: 50, goal: 100, build: k => sweep(SW5M, k, 2) },
    { n: 'Minor to major', d: 'One bar minor, one bar major. Only the 3rd moves.', bpm: 50, goal: 100, build: k => pad(seq(withPicks(rep(transposeShape(SW5m, k, 9), 2).concat(rep(transposeShape(SW5M, k, 9), 2))), 0.25)) } ] },
  { id: 'legato', cat: 'Riff building', title: 'Hammer-ons, pull-offs and slides', keyed: 'min', key0: 9, labels: 'degree', lvl: 'Intermediate · warm-up', about: 'Legato and slides inside the pentatonic boxes: a musical warm-up and the ornaments that make riffs sing. The slides also teach you how one box connects to the next.', tip: 'Pick only the first note on each string. Hammer hard enough that the second note is as loud as the first.', steps: [
    { n: 'Box 1 legato', d: 'Hammer up each string, pull off on the way down. 8th notes.', bpm: 70, goal: 130, build: k => pad(seq(legato3(pentBox(k, 0)), 0.5)) },
    { n: 'Box 2 legato', d: 'The same in the next box up.', bpm: 70, goal: 130, build: k => pad(seq(legato3(pentBox(k, 1)), 0.5)) },
    { n: 'Slide from box 1 to box 2', d: 'Up box 1, slide on the G string into box 2, finish on top. Then back down with a slide.', bpm: 70, goal: 130, build: k => pad(seq(slideLink(k, 0, 1, 2), 0.5)) },
    { n: 'Slide from box 2 to box 3', d: 'The same move one box higher, sliding on the B string.', bpm: 70, goal: 130, build: k => pad(seq(slideLink(k, 1, 2, 1), 0.5)) } ] },
  { id: 'octaves', cat: 'Riff building', title: 'Octave riffs through the key', keyed: 'min', key0: 9, labels: 'degree', lvl: 'Intermediate · any key', about: 'Two notes an octave apart, the big alternative and shoegaze lead sound. Played through the pentatonic boxes, it also drills where every scale note lives.', tip: 'Fret the low note with your first finger and the octave with your third or fourth. Let the first finger lightly touch the string in between so it stays muted, then strum through all three.', steps: [
    { n: 'Box 1, low strings', d: 'Every scale note on the low E and A strings, with its octave two strings up.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(octRun(k, [cagedWins(k, 'min')[0]], [5, 4])), 0.5, 'down')) },
    { n: 'Box 2, low strings', d: 'The same in the next box up.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(octRun(k, [cagedWins(k, 'min')[1]], [5, 4])), 0.5, 'down')) },
    { n: 'Middle strings', d: 'Root on the D and G strings, octave on the B and high e. The shape stretches one fret wider.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(octRun(k, [cagedWins(k, 'min')[0]], [3, 2])), 0.5, 'down')) },
    { n: 'Up the neck', d: 'Climb through all five boxes on the low strings. Slide into each new position.', bpm: 70, goal: 120, build: k => pad(seq(octRun(k, sortedWins(k, 'min'), [5, 4]), 0.5, 'down')) } ] },
  { id: 'dstops', cat: 'Riff building', title: '3rds and 6ths: two-note riffs', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Intermediate · any key', about: 'Pairs of notes from the scale, a 3rd or a 6th apart. They are behind countless emo, indie and alternative riffs, and they map the key along each string pair.', tip: 'Both notes always come from the key, so the shape changes between major and minor as you move. Watch the degree labels and you will see why.', steps: [
    { n: '3rds on the G and B strings', d: 'One octave of the key in 3rds, up and back.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(dyadLine(k, 2, 1, 2)), 0.5)) },
    { n: '3rds on the B and high e', d: 'The same, one string pair higher.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(dyadLine(k, 1, 0, 2)), 0.5)) },
    { n: '6ths on the D and B strings', d: 'Skip the G string. Pick the low note and pluck the high one with a finger, or mute the middle string.', bpm: 70, goal: 120, build: k => pad(seq(loopUD(dyadLine(k, 3, 1, 5)), 0.5)) },
    { n: '6ths on the G and high e', d: 'The same shape one string higher.', bpm: 70, goal: 120, build: k => pad(seq(loopUD(dyadLine(k, 2, 0, 5)), 0.5)) },
    { n: 'Riff: 3rds over an open string', d: 'A bass note from the key (open when the key allows) between every pair of 3rds. This pedal-tone pattern is a riff on its own.', bpm: 70, goal: 130, build: k => { const l = loopUD(dyadLine(k, 2, 1, 2)).flatMap(e => [{ n: [pedalFor(k, e.n[0].f)] }, e]); return pad(seq(l, 0.5, 'down')); } } ] },
  { id: 'cycle4', cat: 'Fretboard fluency', title: 'Cycle of fourths on every string', labels: 'note', lvl: 'Intermediate', about: 'Play all 12 notes in the order musicians use most: C, F, Bb, Eb and so on. One string at a time, then across strings.', tip: 'Say each note name before you play it. Aim to know where it is before the click, not after.', steps: [
    ...[5, 4, 3, 2, 1, 0].map(s => ({ n: `${SLONG[s][0].toUpperCase() + SLONG[s].slice(1)} string`, d: 'All 12 notes in cycle-of-fourths order, one per beat.', bpm: 50, goal: 100, build: () => pad(seq(CYC4.map(pc => onStr(s, pc)), 1)) })),
    { n: 'Low E and A together', d: 'Each note on the low E, then on the A string.', bpm: 50, goal: 100, build: () => pad(seq(CYC4.flatMap(pc => [onStr(5, pc), onStr(4, pc)]), 0.5)) },
    { n: 'One position, frets 5 to 9', d: 'Find each note without leaving the position.', bpm: 50, goal: 100, build: () => pad(seq(CYC4.map(pc => inWindow(pc, 5, 9)), 1)) } ] },
  { id: 'notemap', cat: 'Fretboard fluency', title: 'One note, the whole neck', keyed: 'note', key0: 9, labels: 'note', lvl: 'Intermediate', about: 'Every place one note lives, from the nut to fret 15. Change the key to drill any note.', tip: 'Connect them with octave shapes. Two strings up, two frets higher, with a three-fret jump when you cross onto the B string.', steps: [
    { n: 'Every occurrence', d: 'Left to right across the neck and back.', bpm: 50, goal: 100, build: k => pad(seq(loopUD(allPos(k, 15)), 1)) },
    { n: 'With octave shapes', d: 'Each note, then its octave two strings up.', bpm: 60, goal: 110, build: k => pad(seq(octavePairs(k), 0.5)) },
    { n: 'Every 5th', d: 'Every place the 5th of the note lives.', bpm: 50, goal: 100, build: k => pad(seq(loopUD(allPos((k + 7) % 12, 15)), 1)) },
    { n: 'Power-chord shapes', d: 'Root and 5th together, everywhere on the low strings.', bpm: 60, goal: 110, build: k => pad(seq(powerShapes(k), 1, 'down')) } ] },
  { id: 'onestring', cat: 'Fretboard fluency', title: 'Scales on one string', keyed: 'maj', key0: 7, labels: 'degree', lvl: 'Intermediate', about: 'The major scale along a single string. This is how you see the scale as a line of whole and half steps instead of a box.', tip: 'Half steps fall between 3-4 and 7-1. Watch the degree labels and you will see the pattern repeat on every string.', steps: [5, 4, 3, 2, 1].map(s => ({ n: `${SLONG[s][0].toUpperCase() + SLONG[s].slice(1)} string`, d: 'Up to fret 14 and back, in 8th notes. Shift with your first finger.', bpm: 60, goal: 110, build: k => pad(seq(loopUD(oneStr(k, s)), 0.5)) })) }
];
['pentall', 'majcaged', 'nps3', 'seqs', 'onestring'].forEach(id => { const e = EX.find(x => x.id === id); e.cat = 'Scales'; e.scale = id === 'pentall' ? 'minPent' : 'major'; });
const SC_COLOR = { major: [5, 11], minor: [3, 8], dorian: [3, 9], mixolydian: [4, 10], lydian: [6, 11], phrygian: [1, 3], harmMinor: [8, 11], blues: [3, 6], minPent: [3, 10], majPent: [4, 9] };
const SC_FEEL = { major: 'bright and settled', minor: 'dark and sad', dorian: 'minor but hopeful, thanks to the natural 6', mixolydian: 'major with a rock edge from the b7', lydian: 'dreamy and floating, from the #4', phrygian: 'dark and tense, from the b2 right above the root', harmMinor: 'dramatic, from the 7 a half step below the root', blues: 'gritty, from the b5 blue note', minPent: 'the core rock and blues sound', majPent: 'open and sweet, with no half steps' };
const scName = id => SCALES[id].n.replace(/ \(.*\)$/, '');
function scaleExs(id) {
  const sc = SCALES[id], iv = sc.iv, ton = sc.t, nm = scName(id), seven = iv.length === 7, pcs = k => pcsOf(k, iv);
  const base = { cat: 'Scales', scale: id, keyed: 'scale', scaleName: nm, key0: ton === 'min' ? 9 : 7, labels: 'degree' };
  const win = (k, i) => cagedWins(k, ton)[i], notes = (k, w) => winNotes(w.lo, w.hi, pcs(k));
  const line = (k, s) => { const l = []; for (let f = 0; f <= 14; f++) if (pcs(k).includes((OPEN[s] + f) % 12)) l.push([s, f, 0]); return l; };
  const color = (SC_COLOR[id] || []).map(c => IVL[c]).join(' and ');
  const out = [];
  if (!['minPent', 'major'].includes(id)) {
    out.push({ ...base, id: `sc_${id}_pos`, title: 'Five positions', lvl: 'Positions', about: `${nm} in each of the five CAGED positions, then linked up the neck. Each position is one hand shape anchored on the root.`, tip: 'Find the root (1) in each position and say its name before you start.', steps: [
      ...[0, 1, 2, 3, 4].map(i => ({ n: `Position ${i + 1} (${POS[i].c})`, d: 'Up and down in 8th notes.', bpm: 70, goal: 130, build: k => pad(seq(loopUD(notes(k, win(k, i))), 0.5)) })),
      { n: 'All five, climbing', d: 'Up one position, down the next, up the neck and back.', bpm: 70, goal: 130, build: k => { const l = sortedWins(k, ton).map(w => notes(k, w)); return pad(seq(zigUp(l).concat(zigDown(rev(l))), 0.5)); } } ] });
    out.push(seven ? { ...base, id: `sc_${id}_3nps`, title: 'Three notes per string', lvl: 'Connecting positions', about: `Three notes on every string climbs the neck diagonally and links the positions of ${nm}. Even picking and fast legato both get easier.`, tip: 'Fingers 1-2-4 for whole steps, 1-3-4 when there is a half step at the top.', steps: [
      { n: 'Pattern from the root', d: 'Six strings up and back, in triplets.', bpm: 60, goal: 120, build: k => pad(seq(loopUD(nps(k, iv, k, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) },
      { n: 'Pattern from the 3rd', d: 'Start on the 3rd of the scale.', bpm: 60, goal: 120, build: k => pad(seq(loopUD(nps(k, iv, (k + iv[2]) % 12, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) },
      { n: 'Pattern from the 5th', d: 'Start on the 5th of the scale.', bpm: 60, goal: 120, build: k => pad(seq(loopUD(nps(k, iv, (k + iv[4]) % 12, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) },
      { n: 'Legato', d: 'Pick only the first note on each string. Hammer up, pull off down.', bpm: 60, goal: 120, build: k => pad(seq(legato3(nps(k, iv, k, [5, 4, 3, 2, 1, 0], 3)), 1 / 3)) } ] }
    : { ...base, id: `sc_${id}_diag`, title: 'Diagonal patterns', lvl: 'Connecting positions', about: `Three notes per string moves ${nm} diagonally across the boxes, so you stop getting stuck in one position.`, tip: 'Shift with your first finger as you cross to the next string pair.', steps: [
      { n: 'Diagonal from the root', d: 'Up four strings and back, in triplets.', bpm: 60, goal: 120, build: k => { const l = nps(k, iv, k, [5, 4, 3, 2], 3); return pad(seq(l.concat(rev(l)), 1 / 3)); } },
      { n: 'Diagonal legato', d: 'Pick the first note on each string, hammer the rest.', bpm: 60, goal: 120, build: k => pad(seq(legato3(nps(k, iv, k, [5, 4, 3, 2], 3)), 1 / 3)) },
      { n: 'High strings diagonal', d: 'The same idea on the top four strings.', bpm: 60, goal: 120, build: k => { const l = nps(k, iv, (k + iv[2]) % 12, [3, 2, 1, 0], 3); return pad(seq(l.concat(rev(l)), 1 / 3)); } } ] });
  }
  if (id !== 'major') {
    out.push({ ...base, id: `sc_${id}_seq`, title: 'Sequences', lvl: 'Making it musical', about: `Patterns that break the up-and-down habit and make ${nm} sound like music. All in the E-shape position.`, tip: 'Say the pattern in your head ("1-2-3, 2-3-4") and keep the picking strictly alternate.', steps: [
      { n: 'Groups of three', d: 'Up and back, in triplets.', bpm: 60, goal: 120, build: k => pad(seq(seqPattern(notes(k, win(k, 1)), [0, 1, 2]), 1 / 3)) },
      { n: 'Groups of four', d: 'In 16th notes.', bpm: 60, goal: 110, build: k => pad(seq(seqPattern(notes(k, win(k, 1)), [0, 1, 2, 3]), 0.25)) },
      { n: 'Skipping (3rds)', d: 'Every other scale note, in 8ths.', bpm: 70, goal: 130, build: k => pad(seq(seqPattern(notes(k, win(k, 1)), [0, 2]), 0.5)) },
      { n: 'Wider skips', d: 'Leap over two notes each time. A modern, open sound.', bpm: 70, goal: 130, build: k => pad(seq(seqPattern(notes(k, win(k, 1)), [0, 3]), 0.5)) } ] });
    out.push({ ...base, id: `sc_${id}_line`, title: 'Along one string', lvl: 'Seeing it as a line', about: `${nm} along a single string, so you see it as a pattern of steps instead of a box, and can slide between positions.`, tip: 'Shift with your first finger. Watch where the half steps (and wider gaps) fall.', steps: [5, 4, 3, 2, 1].map(st => ({ n: `${SLONG[st][0].toUpperCase() + SLONG[st].slice(1)} string`, d: 'Up to fret 14 and back, in 8th notes.', bpm: 60, goal: 110, build: k => pad(seq(loopUD(line(k, st)), 0.5)) })) });
  }
  out.push({ ...base, id: `sc_${id}_drone`, title: 'Hear it over a drone', lvl: 'Ear and feel', about: `A held root note plays underneath, so you can hear what each note does. ${nm} sounds ${SC_FEEL[id] || 'like itself'}${color ? `; the notes that give it that sound are the ${color}` : ''}.`, tip: 'Go slowly and listen to each note against the drone: which ones feel at rest, and which ones pull somewhere.', steps: [
    { n: 'One octave over the root', d: 'Root to root and back in quarter notes, with the drone underneath.', drone: true, bpm: 60, goal: 100, build: k => { const n = notes(k, win(k, 1)); let i = n.findIndex(([st, f]) => (OPEN[st] + f) % 12 === k); if (i < 0) i = 0; const o = n.slice(i, i + iv.length + 1); return pad(seq(loopUD(o.length > 3 ? o : n), 1)); } },
    { n: 'Lean on the color notes', d: `Up and down the position in 8ths, holding the ${color || 'characteristic notes'} for a full beat.`, drone: true, bpm: 60, goal: 110, build: k => pad(seq(loopUD(notes(k, win(k, 1))).map(([st, f, fg]) => ({ n: [nt(st, f, fg)], d: (SC_COLOR[id] || []).includes(((OPEN[st] + f - k) % 12 + 12) % 12) ? 1 : 0.5 })), 0.5)) },
    { n: 'Whole position over the drone', d: 'Another position, steady 8ths. Keep hearing every note against the root.', drone: true, bpm: 70, goal: 130, build: k => pad(seq(loopUD(notes(k, win(k, 4))), 0.5)) } ] });
  return out;
}
const SC_EX = {};
Object.keys(SCALES).forEach(id => { const g = scaleExs(id); EX.push(...g); SC_EX[id] = (id === 'minPent' ? ['pentall'] : id === 'major' ? ['majcaged', 'nps3', 'seqs', 'onestring'] : []).concat(g.map(e => e.id)); });
function scaleOf(e) { return e && e.scale; }

/* ---------- rhythm ---------- */
// Chord shapes are written low E to high e ('x' = muted); notes use string index 0 = high e.
const RCH = { Em: '022000', C: 'x32010', G: '320033', D: 'xx0232', A: 'x02220', E: '022100', Am: 'x02210', Asus2: 'x02200', E5: '022xxx', G5: '355xxx', A5: '577xxx', C5: 'x355xx', D5: 'x577xx' };
function rch(name) { return [...RCH[name]].map((c, i) => c === 'x' ? null : nt(5 - i, +c, 0)).filter(Boolean); }
const CNT = { 1: ['1', '2', '3', '4', '5', '6', '7'], 2: ['&'], 3: ['trip', 'let'], 4: ['e', '&', 'a'] };
function cntFor(i, per) { const b = Math.floor(i / per), r = i % per; return r === 0 ? String(b + 1) : (CNT[per] || [''])[r - 1] || ''; }
// One bar of strums from a pattern: D/U = strum, d/u = air strum (hand moves, misses), X/x = muted chuck, - = hold.
// Uppercase accent with '>' after the letter, e.g. 'D>'.
function strumBar(pattern, chord, per, t0, opt = {}) {
  const toks = pattern.match(/[DUdurXx\-][>]?/g), ev = [], step = 1 / per;
  toks.forEach((tk, i) => {
    const c = tk[0], acc = tk[1] === '>';
    if (c === '-') { if (ev.length) ev[ev.length - 1].d += step; return; }
    const down = c === 'D' || c === 'd' || c === 'X', air = c === 'd' || c === 'u', mute = c === 'X' || c === 'x';
    const n = air ? [] : chord.map(m => Object.assign({}, m));
    ev.push({ t: t0 + i * step, d: step, n, strum: true, p: down ? 'D' : 'U', air, mute, acc, x: opt.pm && !air && !mute && !acc ? 'PM' : '', chord: opt.name, cnt: cntFor(i, per) });
  });
  return ev;
}
function strumProg(pattern, names, per, opt = {}) {
  const ev = []; names.forEach((nm, b) => ev.push(...strumBar(typeof pattern === 'function' ? pattern(b) : pattern, rch(nm), per, b * 4, Object.assign({ name: nm }, opt)))); return { ev, L: names.length * 4 };
}
// Single-note or dyad rhythms: durations in beats; returns evenly picked events with counts.
function noteRhythm(bars, note, opt = {}) {
  const ev = []; let t = 0;
  bars.forEach(b => {
    const per = b.per || 2, n = b.n || note; let i = 0;
    for (let k = 0; k < (b.count || 4 * per); k++) {
      const acc = b.acc ? b.acc.includes(k) : false;
      ev.push({ t, d: 1 / per, n: [].concat(n).map(m => Object.assign({}, m)), p: b.down || opt.down ? 'D' : (i % 2 ? 'U' : 'D'), x: (b.pm ?? opt.pm) && !acc ? 'PM' : '', acc, cnt: cntFor(k, per) });
      t += 1 / per; i++;
    }
  });
  return { ev, L: Math.ceil(t - 1e-6) };
}
function gallopBar(t0, low, chordHit, reverse) {
  const ev = [];
  for (let b = 0; b < 4; b++) {
    const t = t0 + b, ds = reverse ? [0.25, 0.25, 0.5] : [0.5, 0.25, 0.25], cn = reverse ? ['' + (b + 1), 'e', '&'] : ['' + (b + 1), '&', 'a'];
    let tt = t; ds.forEach((d, k) => { const hit = chordHit && b === 0 && k === 0; ev.push({ t: tt, d, n: (hit ? chordHit : [low]).map(m => Object.assign({}, m)), p: 'D', x: hit ? '' : 'PM', acc: hit, cnt: cn[k] }); tt += d; });
  }
  return ev;
}
const LOWE = nt(5, 0, 0);
const RX = [
  { id: 'rh_sub', cat: 'Rhythm', title: 'Subdivision ladder', lvl: 'Timing', about: 'One muted note, four ways to divide the beat: quarters, 8ths, triplets and 16ths. Feeling the smaller notes inside each beat is what keeps your timing steady, especially at slow tempos.', tip: 'Count out loud with the labels under the tab. Keep your picking hand moving at the speed of the smallest note, even when you are not playing it.', steps: [
    { n: 'Quarter notes', d: 'Four downstrokes per bar on the palm-muted low E. Count "1 2 3 4".', bpm: 70, goal: 140, build: () => noteRhythm([{ per: 1, down: true }, { per: 1, down: true }], LOWE, { pm: true }) },
    { n: '8th notes', d: 'Down on the beat, up on the "&".', bpm: 70, goal: 140, build: () => noteRhythm([{ per: 2 }, { per: 2 }], LOWE, { pm: true }) },
    { n: 'Triplets', d: 'Three even notes per beat. The pick direction flips on every beat.', bpm: 60, goal: 120, build: () => noteRhythm([{ per: 3 }, { per: 3 }], LOWE, { pm: true }) },
    { n: '16th notes', d: 'Four per beat: "1 e & a". Keep the motion small.', bpm: 60, goal: 120, build: () => noteRhythm([{ per: 4 }, { per: 4 }], LOWE, { pm: true }) },
    { n: 'The ladder', d: 'One bar each: quarters, 8ths, triplets, 16ths. Change exactly on beat 1.', bpm: 60, goal: 110, build: () => noteRhythm([{ per: 1, down: true }, { per: 2 }, { per: 3 }, { per: 4 }], LOWE, { pm: true }) },
    { n: 'Ladder, click on 2 and 4', d: 'The click only sounds on beats 2 and 4, like a snare drum. You supply beats 1 and 3.', bpm: 60, goal: 110, click: 'backbeat', build: () => noteRhythm([{ per: 1, down: true }, { per: 2 }, { per: 3 }, { per: 4 }], LOWE, { pm: true }) } ] },
  { id: 'rh_pend', cat: 'Rhythm', title: 'Pendulum strumming', lvl: 'Strumming', about: 'Your strumming hand never stops: down on every beat, up on every "&". Rhythms come from which strokes hit the strings and which ones pass over them. Faint arrows are air strums: move, but miss.', tip: 'Strum from the wrist, not the elbow, and keep the swing even whether you hit the strings or not. Em, C, G and D, one bar each.', steps: [
    { n: 'Steady 8ths', d: 'Every stroke hits: D U D U D U D U.', bpm: 70, goal: 130, build: () => strumProg('DUDUDUDU', ['Em', 'C', 'G', 'D'], 2) },
    { n: 'Downbeats only', d: 'Hit the downstrokes, miss the upstrokes. The hand still moves up.', bpm: 70, goal: 130, build: () => strumProg('DuDuDuDu', ['Em', 'C', 'G', 'D'], 2) },
    { n: 'The classic: D DU UDU', d: 'Miss the downstroke on beat 3. Probably the most used strum in rock and pop.', bpm: 70, goal: 130, build: () => strumProg('DuDUdUDU', ['Em', 'C', 'G', 'D'], 2) },
    { n: 'Accent the backbeat', d: 'Same pattern, but dig in on beats 2 and 4.', bpm: 70, goal: 130, build: () => strumProg('DuD>UdUD>U', ['Em', 'C', 'G', 'D'], 2) },
    { n: '16th pendulum', d: 'Four strokes per beat. Accents on 2 and 4; the rest stay light.', bpm: 60, goal: 100, build: () => strumProg('DUDUD>UDUDUDUD>UDU', ['Em', 'C', 'G', 'D'], 4) },
    { n: 'Click drops out', d: 'The click plays every other bar. Keep the pendulum going through the silent bars.', bpm: 70, goal: 120, click: 'gap', build: () => strumProg('DuDUdUDU', ['Em', 'C', 'G', 'D'], 2) } ] },
  { id: 'rh_chuck', cat: 'Rhythm', title: 'Muted chucks and the backbeat', lvl: 'Strumming', about: 'A chuck is a strum with the fretting hand relaxed so the strings are muted: a percussive scratch instead of a chord. On beats 2 and 4 it acts like the snare drum in your strumming.', tip: 'To chuck, loosen the fretting hand just enough that the strings stop ringing, or slap the strings with the side of your strumming hand.', steps: [
    { n: 'Chuck on 2 and 4', d: 'Chord on 1 and 3, muted chuck on 2 and 4.', bpm: 70, goal: 130, build: () => strumProg('DuXuDuXu', ['G', 'C', 'Em', 'D'], 2) },
    { n: '8ths with chucks', d: 'Fill in the upstrokes: D U X U D U X U.', bpm: 70, goal: 130, build: () => strumProg('DUXUDUXU', ['G', 'C', 'Em', 'D'], 2) },
    { n: 'Push and chuck', d: 'Chords land on the "&" before each chuck.', bpm: 70, goal: 120, build: () => strumProg('DUXUdUXU', ['G', 'C', 'Em', 'D'], 2) },
    { n: 'Upstrokes only', d: 'Hit only the "&"s with short upstrokes; the downstrokes miss. The offbeat feel of ska and a lot of indie.', bpm: 80, goal: 140, build: () => strumProg('dUdUdUdU', ['G', 'C', 'Em', 'D'], 2) } ] },
  { id: 'rh_chug', cat: 'Rhythm', title: 'Palm-muted chugs and gallops', lvl: 'Rock rhythm', about: 'Downpicked, palm-muted 8ths are the engine of rock, punk and grunge riffs. Open chord hits and accents give them shape; gallops add drive.', tip: 'Rest the edge of your picking hand on the strings right by the bridge. Further forward mutes more; find the spot where the note still has pitch.', steps: [
    { n: 'Downpicked 8ths', d: 'All downstrokes on the muted low E, with an open accent on beat 1.', bpm: 90, goal: 170, build: () => noteRhythm([{ per: 2, down: true, pm: true, acc: [0] }, { per: 2, down: true, pm: true, acc: [0] }], LOWE) },
    { n: 'Chugs and stabs', d: 'Muted 8ths with an E5 hit on beat 1 and the "&" of 2.', bpm: 90, goal: 160, build: () => { const e5 = rch('E5'), r = noteRhythm([{ per: 2, down: true, pm: true, acc: [0, 3] }, { per: 2, down: true, pm: true, acc: [0, 3] }], LOWE); r.ev.forEach(e => { if (e.acc) Object.assign(e, { n: e5.map(m => Object.assign({}, m)), chord: 'E5', x: '' }); }); return r; } },
    { n: 'Gallop', d: 'An 8th and two 16ths on every beat: "1 & a". All downstrokes or down-down-up.', bpm: 80, goal: 150, build: () => ({ ev: gallopBar(0, LOWE, rch('E5')).concat(gallopBar(4, LOWE, rch('E5'))), L: 8 }) },
    { n: 'Reverse gallop', d: 'Two 16ths and an 8th: "1 e &".', bpm: 80, goal: 150, build: () => ({ ev: gallopBar(0, LOWE, rch('E5'), true).concat(gallopBar(4, LOWE, rch('E5'), true)), L: 8 }) },
    { n: 'Punk 8ths', d: 'Driving downstrokes through E5, G5, A5, C5, one bar each. Lift the palm mute on beat 1.', bpm: 100, goal: 180, build: () => strumProg('D>DDDDDDD', ['E5', 'G5', 'A5', 'C5'], 2, { pm: true }) } ] },
  { id: 'rh_sync', cat: 'Rhythm', title: 'Syncopation and pushes', lvl: 'Feel', about: 'Syncopation puts the strong notes off the beat. The 3-3-2 rhythm and chords that arrive half a beat early are all over rock, emo and indie riffs.', tip: 'Count the 8ths steadily ("1 & 2 & 3 & 4 &") and say the accented counts louder.', steps: [
    { n: '3-3-2', d: 'Accents on 1, the "&" of 2, and 4: dotted quarter, dotted quarter, quarter.', bpm: 70, goal: 130, build: () => strumProg('D>--U>--D>-', ['Em', 'C', 'G', 'D'], 2) },
    { n: '3-3-2 with fill', d: 'The same accents, with muted chucks filling the gaps.', bpm: 70, goal: 120, build: () => strumProg('D>xXU>XxD>x', ['Em', 'C', 'G', 'D'], 2) },
    { n: 'Push the change', d: 'Each new chord arrives on the "&" of 4 of the bar before, half a beat early.', bpm: 70, goal: 120, build: () => { const names = ['Em', 'C', 'G', 'D'], ev = []; names.forEach((nm, b) => { const nx = names[(b + 1) % 4]; strumBar('DuDUdUD', rch(nm), 2, b * 4, { name: nm }).forEach(e => ev.push(e)); strumBar('U>', rch(nx), 2, b * 4 + 3.5, { name: nx }).forEach(e => { e.cnt = '&'; ev.push(e); }); }); return { ev, L: 16 }; } },
    { n: 'Offbeat accents', d: 'Steady 8ths with every "&" accented.', bpm: 70, goal: 130, build: () => strumProg('DU>DU>DU>DU>', ['Em', 'C', 'G', 'D'], 2) } ] },
  { id: 'rh_odd', cat: 'Rhythm', title: 'Odd meters: 7/8, 5/4 and 6/8', lvl: 'Math rock and emo', about: 'Odd meters feel natural when you group the beats into 2s and 3s instead of counting to seven. The click accents the start of each group.', tip: 'Say the groups, not the numbers: "1 2, 1 2, 1 2 3". In 7/8 and 6/8 the tempo counts 8th notes.', steps: [
    { n: '7/8 as 2+2+3', d: 'Seven 8ths per bar, accents on 1, 3 and 5. Em, then C.', bpm: 140, goal: 240, bar: 7, groups: [2, 2, 3], build: () => { const ev = []; ['Em', 'C'].forEach((nm, b) => [...'DUDUDUD'].forEach((p, i) => ev.push({ t: b * 7 + i, d: 1, n: rch(nm), strum: true, p, acc: [0, 2, 4].includes(i), chord: nm, cnt: ['1', '2', '1', '2', '1', '2', '3'][i] }))); return { ev, L: 14 }; } },
    { n: '7/8 as 3+2+2', d: 'Same seven 8ths, now grouped 3 first: accents on 1, 4 and 6.', bpm: 140, goal: 240, bar: 7, groups: [3, 2, 2], build: () => { const ev = []; ['G', 'D'].forEach((nm, b) => [...'DUDDUDU'].forEach((p, i) => ev.push({ t: b * 7 + i, d: 1, n: rch(nm), strum: true, p, acc: [0, 3, 5].includes(i), chord: nm, cnt: ['1', '2', '3', '1', '2', '1', '2'][i] }))); return { ev, L: 14 }; } },
    { n: '5/4 as 3+2', d: 'Five beats per bar in 8ths, accents on 1 and 4.', bpm: 70, goal: 130, bar: 5, groups: [3, 2], build: () => { const ev = []; ['Am', 'G'].forEach((nm, b) => strumBar('DUDUDUDUDU', rch(nm), 2, b * 5, { name: nm }).forEach((e, i) => { e.acc = i === 0 || i === 6; e.cnt = cntFor(i, 2); ev.push(e); })); return { ev, L: 10 }; } },
    { n: '6/8 arpeggio', d: 'Two groups of three 8ths per bar, picked across an open chord. Felt as two big beats.', bpm: 120, goal: 200, bar: 6, groups: [3, 3], build: () => { const ev = [], pick = { Em: [5, 3, 2, 1, 2, 3], C: [4, 3, 2, 1, 2, 3] }; ['Em', 'C'].forEach((nm, b) => { const ch = rch(nm); pick[nm].forEach((s, i) => { const n = ch.find(m => m.s === s); ev.push({ t: b * 6 + i, d: 1, n: [Object.assign({}, n)], p: i % 3 === 0 ? 'D' : '', acc: i % 3 === 0, chord: nm, cnt: ['1', '2', '3', '1', '2', '3'][i] }); }); }); return { ev, L: 12 }; } } ] },
  { id: 'rh_echo', cat: 'Rhythm', title: 'Dotted-8th echo', lvl: 'Shoegaze and post-rock', about: 'Set a delay to a dotted 8th and play straight notes: each echo lands halfway between them, so simple 8ths turn into a shimmering 16th-note pattern. The faint notes on the tab show where the echoes fall.', tip: 'Delay time in milliseconds = 45000 ÷ tempo. At 120 bpm that is 375 ms. Use one or two repeats with the echo nearly as loud as the note.', steps: [
    { n: 'Quarter notes', d: 'One note per beat. With the echo it becomes a gallop.', bpm: 80, goal: 130, echo: 0.75, build: () => noteRhythm([{ per: 1, down: true }, { per: 1, down: true }], nt(2, 2, 2)) },
    { n: '8th notes', d: 'Straight 8ths on one note. The echoes fill in the 16ths.', bpm: 80, goal: 130, echo: 0.75, build: () => noteRhythm([{ per: 2 }, { per: 2 }], nt(2, 2, 2)) },
    { n: 'Two strings', d: 'Alternate the G and B strings in 8ths. The echo weaves them together.', bpm: 80, goal: 130, echo: 0.75, build: () => { const a = nt(2, 2, 2), c = nt(1, 0, 0), ev = []; for (let i = 0; i < 16; i++) ev.push({ t: i / 2, d: 0.5, n: [Object.assign({}, i % 2 ? c : a)], p: i % 2 ? 'U' : 'D', cnt: cntFor(i % 8, 2) }); return { ev, L: 8 }; } },
    { n: 'Chord shape', d: 'Pick through Asus2 and Em in 8ths and let the echo blur them.', bpm: 80, goal: 120, echo: 0.75, build: () => { const ev = [], pick = { Asus2: [4, 2, 1, 3, 1, 2, 0, 1], Em: [5, 2, 1, 3, 1, 2, 0, 1] }; ['Asus2', 'Asus2', 'Em', 'Em'].forEach((nm, b) => { const ch = rch(nm); pick[nm].forEach((s, i) => { const n = ch.find(m => m.s === s); ev.push({ t: b * 4 + i / 2, d: 0.5, n: [Object.assign({}, n)], p: i % 2 ? 'U' : 'D', chord: nm, cnt: cntFor(i, 2) }); }); }); return { ev, L: 16 }; } } ] },
  { id: 'rh_swing', cat: 'Rhythm', title: 'Triplets and shuffle', lvl: 'Feel', about: 'Straight 8ths split the beat in half; a shuffle splits it long-short, using the first and last note of a triplet. Blues rock and a lot of classic rock riffs live on this feel.', tip: 'Feel the triplet underneath: "1 trip let" with the middle note silent.', steps: [
    { n: 'Straight 8ths', d: 'Even 8ths on A5. Listen to the evenness first.', bpm: 80, goal: 140, build: () => strumProg('DUDUDUDU', ['A5', 'A5'], 2, { pm: true }) },
    { n: 'Shuffle 8ths', d: 'The same strums, long-short.', bpm: 80, goal: 140, swing: 1, build: () => strumProg('DUDUDUDU', ['A5', 'A5'], 2, { pm: true }) },
    { n: 'Triplet strums', d: 'Three strums per beat. The direction flips each beat: D U D, U D U.', bpm: 60, goal: 110, build: () => strumProg('DUDUDUDUDUDU', ['E', 'A'], 3) },
    { n: 'Shuffle boogie', d: 'A5 to A6 and back, shuffled: the classic rock-and-roll riff.', bpm: 80, goal: 140, swing: 1, build: () => { const ev = [], five = [nt(4, 0, 0), nt(3, 2, 1)], six = [nt(4, 0, 0), nt(3, 4, 3)]; for (let b = 0; b < 2; b++) for (let i = 0; i < 8; i++) ev.push({ t: b * 4 + i / 2, d: 0.5, n: (Math.floor(i / 2) % 2 ? six : five).map(m => Object.assign({}, m)), p: 'D', x: 'PM', chord: 'A5', cnt: cntFor(i, 2) }); return { ev, L: 8 }; } } ] }
];
EX.push(...RX);
function chuck(t, dest, up) {
  const c = AU.ctx, n = c.createBufferSource(); n.buffer = AU.noise;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = up ? 2600 : 1800; bp.Q.value = 0.9;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(up ? 0.32 : 0.45, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  n.connect(bp); bp.connect(g); g.connect(dest); n.start(t, Math.random() * 0.5); n.stop(t + 0.09);
}
function renderRhythm() {
  if (P.ex && P.host === 'rhythm' && !$('#exPlayer').hidden) { renderExPlayer(); return; }
  $('#rMain').hidden = false; const pl = $('#exPlayer'); if (pl.parentElement === $('#view-rhythm')) pl.hidden = true;
  const sec = (lab, xs) => xs.length ? `<div class="stack" style="gap:8px"><span class="label">${lab}</span><div class="excards">${xs.map(exCard).join('')}</div></div>` : '';
  const featuredRhythm=e=>['rh_odd','rh_echo'].includes(e.id);
  const rhythm = EX.filter(e=>e.cat === 'Rhythm' && !exSkipped(e.id));
  $('#rEx').innerHTML = sec('Featured studies', rhythm.filter(featuredRhythm)) + sec('More rhythm', rhythm.filter(e => !featuredRhythm(e)));
}

/* ---------- guided exercises: player ---------- */
const typeStyle = getComputedStyle(document.documentElement), MONO = typeStyle.getPropertyValue('--font-mono').trim(), SANS = typeStyle.getPropertyValue('--font-body').trim(), DISP = SANS;
/* ---------- spacing and review (research-based) ---------- */
const REV_IV = [1, 3, 7, 16, 35, 75];
function dayAdd(n, from) { const d = from ? new Date(from + 'T12:00:00') : new Date(); d.setDate(d.getDate() + n); return dayKey(d); }
function dayDiff(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function exRevOf(e, i, key) {
  const st = exStat(e.id, key); if (!st.done[i] || e.steps[i].observe || e.steps[i].create) return null;
  st.rev = st.rev || {};
  if (!st.rev[i]) st.rev[i] = { k: 1, due: dayAdd(1 + (i + e.id.length) % 6) };
  return st.rev[i];
}
function exDueList() {
  const t = dayKey(), out = [];
  for (const e of EX) {
    if (exSkipped(e.id)) continue;
    exStat(e.id);
    const keys = e.keyed ? Object.keys(S.ex[e.id].contexts).map(Number) : [null];
    for (const key of keys) e.steps.forEach((_, i) => { const r = exRevOf(e, i, key); if (r && r.due <= t) out.push({ e, i, key, due: r.due }); });
  }
  return out.sort((a, b) => isEss(b.e.id) - isEss(a.e.id) || a.due.localeCompare(b.due));
}
const FOCUS = {
  'Technique': 'one smooth sound per pick direction, like a slow strum that happens to be one note at a time.',
  'Riff building': 'both notes of each pair (or each hammer-on) sounding as loud and clear as a picked note, right on the click.',
  'Positions and scales': 'an even string of notes, like beads of the same size. No note louder or longer than the others.',
  'Arpeggios and chords': 'each chord tone ringing clearly on its own, then the next one taking over without a gap.',
  'Fretboard fluency': 'the note name in your head just before it sounds. Say it, then play it.',
  'Chord Shapes': 'the open strings ringing under the moving notes. Keep that shimmer going between shapes.'
};
function focusCue(e, sd) {
  if (sd.listen) return sd.listen;
  if (sd.create) return 'a riff you would want to play again. Keep the tempo steady and let the chord on beat 1 anchor each bar.';
  if (e.voicing && e.id.startsWith('v_shape_')) return e.id === 'v_shape_triads' ? 'the same chord tones in a new order. Follow the bass and top note through each inversion.' : e.id === 'v_shape_shells' ? 'the 3rd and 7th changing the chord quality. Keep each note clear and the changes unhurried.' : 'the one note that changes the chord quality. Keep the other notes steady and listen to that difference.';
  if (sd.drone) return `how each note feels against the drone. ${SC_COLOR[e.scale] ? `The ${SC_COLOR[e.scale].map(c => IVL[c]).join(' and ')} are what make it sound like ${scName(e.scale)}.` : ''}`;
  return FOCUS[e.cat] || FOCUS['Positions and scales'];
}
const P = { ex: null, step: 0, ev: [], L: 4, bpm: 60, swing: 0, running: false, bus: null, timer: null, startT: 0, endBeat: Infinity, cursor: 0, viewPos: 0, lastIdx: -2, ppb: 100, bf: 0, bt: 12, labels: 'finger', status: '', loopQueue: [], loops: 0, audio: null, frame: null, startBeat: 0, countUntil: 0, countBeats: 0, passStart: 0 };
const pBoard = makeBoard($('#pBoard'), (s, f) => pluck((P.tun || OPEN)[s] + f, 0, null, 0.65, 1.4));
function exStat(id, key) {
  const st = S.ex[id] || (S.ex[id] = { done: [], best: {}, bpm: {}, last: '' }), e = EX.find(e => e.id === id);
  if (!e || !e.keyed) return st;
  const fields = ['done','best','bpm','last','streak','rated','rev','prepared'];
  if (!st.contexts) {
    const prior = {}; fields.forEach(k => { if (st[k] != null) prior[k] = st[k]; });
    st.contexts = { [st.key ?? e.key0]: prior };
  }
  const k = key ?? st.key ?? e.key0;
  const ctx = st.contexts[k] || (st.contexts[k] = { done: [], best: {}, bpm: {}, last: '' });
  return new Proxy(st, {
    get(target, prop) { return fields.includes(prop) ? ctx[prop] : target[prop]; },
    set(target, prop, value) { if (fields.includes(prop)) ctx[prop] = value; else target[prop] = value; return true; }
  });
}
function nextStep(e) { const st = exStat(e.id); const i = e.steps.findIndex((_, k) => !st.done[k]); return i < 0 ? e.steps.length - 1 : i; }
function swingT(t, amount = P.swing) { if (!amount) return t; const b = Math.floor(t), fr = t - b, split = 0.5 + amount / 6; return b + (fr <= 0.5 ? fr * 2 * split : split + (fr - 0.5) * 2 * (1 - split)); }
function unswingT(t, amount = P.swing) { if (!amount) return t; const b = Math.floor(t), fr = t - b, split = 0.5 + amount / 6; return b + (fr <= split ? fr / (2 * split) : 0.5 + (fr - split) / (2 * (1 - split))); }
function evIndexAt(w) { let lo = 0; for (let i = 0; i < P.ev.length; i++) { if (P.ev[i].t <= w + 1e-6) lo = i; else break; } return lo; }
function exBounds(data = P) { return data.range || [0,data.L]; }
function exHostOf(e) { return e && e.cat === 'Scales' ? 'explorer' : e && e.cat === 'Rhythm' ? 'rhythm' : 'exercises'; }
function exOpen(id, step, origin) {
  const e = EX.find(x => x.id === id); if (!e) return;
  if (exSkipped(id)) { openSkippedExercises(); return; }
  routineRemember();
  P.origin = origin || (curTab === P.host && !$('#exPlayer').hidden ? P.origin : curTab);
  exStop(); if (X.bus) { killBus(X.bus); X.bus = null; } if (X.drone) { X.drone.stop(); X.drone = null; }
  const host = exHostOf(e); P.host = host; P.ex = null;
  if (curTab !== host) switchTab(host);
  P.ex = e; S.ui.exid = id;
  P.recall=false; P.labels = e.labels || 'finger';
  exLoad(step == null ? nextStep(e) : step);
  const hostEl = $('#view-' + host); if ($('#exPlayer').parentElement !== hostEl) hostEl.appendChild($('#exPlayer'));
  $('#exLib').hidden = host === 'exercises'; $('#xMain').hidden = host === 'explorer'; $('#rMain').hidden = host === 'rhythm';
  $('#pBack').textContent = P.origin === 'voicings' ? '← Back to chord shape' : P.origin === 'learn' ? (LN.unit?'← Back to lesson':'← Fretboard fluency') : P.origin === 'today' ? '← Back to Today' : P.origin === 'progress' ? '← Back to progress' : P.origin === 'library' ? '← Library' : P.origin === 'exercises' ? '← All exercises' : host === 'explorer' ? `← ${scName(e.scale)}` : host === 'rhythm' ? '← Rhythm' : '← All exercises';
  $('#exPlayer').hidden = false; $('#libraryNav').hidden = true;
  renderExPlayer();
  window.scrollTo({ top: 0 });
}
function exKey() { const e = P.ex; if (!e || !e.keyed) return 0; const st = exStat(e.id); return st.key != null ? st.key : e.key0; }
function keyName(pc, e) { e = e || P.ex; const t = e && e.keyed; return nn(pc) + (t === 'maj' ? ' major' : t === 'min' ? ' minor' : t === 'scale' ? ' ' + e.scaleName.toLowerCase().replace(/^(dorian|mixolydian|lydian|phrygian)/, m => m[0].toUpperCase() + m.slice(1)) : ''); }
function exLoad(i) {
  exStop();
  const e = P.ex; P.step = clamp(i, 0, e.steps.length - 1);
  P.range = null; P.tabView = null; P.tabAnchor = null; P.tabDrag = null; P.barAnchor = null; P.spotClean = 0;
  P.reviewCold = false;
  exRebuild();
  P.bpm = exStat(e.id).bpm[P.step] || e.steps[P.step].bpm;
  P.cursor = 0; P.viewPos = 0; P.lastIdx = -2;
}
function exGrip(notes, name) {
  const strings = new Map();
  for (const n of notes) {
    if (strings.has(n.s) && strings.get(n.s).f !== n.f) return null;
    strings.set(n.s,n);
  }
  if (strings.size < 2) return null;
  const fretted = [...strings.values()].map(n=>n.f).filter(f=>f>0);
  if (fretted.length && Math.max(...fretted)-Math.min(...fretted)>4) return null;
  const f = Array(6).fill(null), fingers = Array(6).fill(0);
  strings.forEach(n=>{f[5-n.s]=n.f;fingers[5-n.s]=n.fg || 0;});
  return {name:name || 'Fretting shape',f,fingers};
}
function exWithGrips(events,splitBars=false) {
  const ev = []; let previous = '', gripAt = -1;
  for (let start=0;start<events.length;) {
    const name=events[start].chord; let end=start+1;
    if(name)while(end<events.length && (!splitBars || events[end].t%4!==0) && events[end].chord===name && !(events[end].n.length>1 && !events[end].mute && !events[end].air))end++;
    const inferred=exGrip(events.slice(start,end).filter(e=>!e.air&&!e.mute).flatMap(e=>e.n),name);
    for(let i=start;i<end;i++) {
      const e=events[i],authored=e.grip && (e.n.length<2 || e.n.every(n=>e.grip.f[5-n.s]===n.f));
      const grip=authored ? e.grip : inferred, signature=grip ? JSON.stringify([grip.name,grip.f,grip.fingers,grip.barre,grip.barres]) : '';
      if(signature!==previous)gripAt=i;
      ev.push({...e,grip,gripAt,gripStart:!!signature && signature!==previous}); previous=signature;
    }
    start=end;
  }
  return ev;
}
function exData(keyPc) {
  const sd = P.ex.steps[P.step], b = sd.build(keyPc), bar = sd.bar || 4;
  const ev = exWithGrips(b.ev,isEss(P.ex.id)), L = b.L;
  const tk = sd.tuning || P.ex.tuning || 'std';
  let gap = 1; for (let k = 1; k < ev.length; k++) { const g = ev[k].t - ev[k - 1].t; if (g > 1e-6 && g < gap) gap = g; }
  const frets = ev.flatMap(x => x.n.map(n => n.f)), nz = frets.filter(f => f > 0);
  const mn = nz.length ? Math.min(...nz) : 0, mx = Math.max(0, ...frets), bf = (frets.includes(0) || mn <= 3) ? 0 : mn - 1;
  const range = P.range ? [Math.min(P.range[0],Math.max(0,L-Math.min(P.range[1]-P.range[0],L))),Math.min(P.range[1],L)] : null;
  return { keyPc, ev, L, bar, range, echo: sd.echo || 0, groups: sd.groups || (bar === 7 ? [2, 2, 3] : null), click: sd.click || '', hasCnt: ev.some(e => e.cnt), swing: sd.swing || 0, tun: TUNE[tk].m, names: tuneNames(tk), tuneKey: tk, ppb: clamp(42 / gap, 90, 190), bf, bt: Math.min(20, Math.max(bf + 5, mx + 1)) };
}
function exRebuild() { P.previous = null; P.forecast = null; Object.assign(P, exData(exKey())); }
function exPlayEv(e, t, spb, dest, tuning) {
  const d = dest || P.bus, tun = tuning || P.tun;
  if (e.air) return;
  if (e.mute) { chuck(t, d, e.p === 'U'); return; }
  const acc = e.acc ? 1.35 : 1;
  if (e.roll) {
    const ns = e.n.map(n => tun[n.s] + n.f).sort((a, b) => a - b), order = e.p === 'U' ? rev(ns) : ns;
    strum(order, t, d, e.p === 'U' ? 0.013 : 0.018, e.p === 'U' ? 0.36 : 0.48, e.x === 'PM' ? 0.2 : Math.min(2.6, Math.max(0.3, e.d * spb * 1.15)));
    return;
  }
  if (e.strum) {
    const ns = e.n.map(n => tun[n.s] + n.f).sort((a, b) => a - b);
    const order = e.p === 'U' ? rev(ns).slice(0, 4) : ns;
    strum(order, t, d, e.p === 'U' ? 0.012 : 0.018, (e.p === 'U' ? 0.32 : 0.48) * acc, e.x === 'PM' ? 0.18 : Math.min(1.3, Math.max(0.3, e.d * spb * 1.2)));
    return;
  }
  const dur = e.x === 'PM' ? 0.16 : Math.min(1.6, Math.max(0.28, e.d * spb * 1.15));
  const gain = (e.x === 'h' || e.x === 'p' || e.x === '/') ? 0.5 : 0.72;
  e.n.forEach(n => pluck(tun[n.s] + n.f, t, d, gain * acc / (e.n.length > 1 ? 1.35 : 1), n.hold ? Math.min(4, Math.max(dur,n.hold*spb*1.05)) : dur));
}
function exDrone() {
  if (P.droneTone) { try { P.droneTone.stop(); } catch (x) {} P.droneTone = null; }
  const sd = P.ex && P.ex.steps[P.step]; if (!P.running || !sd || !sd.drone || !P.bus) return;
  P.droneTone = tone(36 + P.keyPc + (P.keyPc < 4 ? 12 : 0), P.bus, 'warm');
}
function exClickSnd() { const s = S.metro.sound; return (s === 'drums' || s === 'none') ? 'wood' : s; }
function exCycleOn() { const sd = P.ex && P.ex.steps[P.step]; return !!(P.ex && P.ex.keyed && sd && !sd.observe && !sd.create && S.ui.exopts.keycycle && !P.preview); }
function exCount() { return P.running ? Math.min(P.countBeats, Math.max(0, (P.countUntil - AU.ctx.currentTime) * P.bpm / 60)) : 0; }
function exSegment(data, bpm, startT, startBeat, passStart) {
  let i = data.ev.findIndex(e => e.t >= Math.max(startBeat,exBounds(data)[0]) - 1e-6); if (i < 0) i = data.ev.length;
  return { data, bpm, startT, startBeat, entryT:startT+swingT(startBeat,data.swing)*60/bpm, passStart, i, cb: Math.ceil(startBeat - 1e-6) };
}
function exSync() {
  while (P.running && P.loopQueue.length && P.loopQueue[0].entryT <= AU.ctx.currentTime) exLoopEnd(P.loopQueue.shift());
}
function exStart(preview = false) {
  if (!P.ex) return;
  ac(); if (M.running) mStop();
  if (P.running) exPause();
  P.preview = preview;
  P.tabView = null;
  const [from,to]=exBounds();
  if (P.viewPos >= to - 1e-6 || P.viewPos < from) { P.viewPos = from; P.passStart = from; }
  if (!preview && S.ui.exopts.count) { P.viewPos = Math.floor(P.viewPos + 1e-6); P.passStart = Math.min(P.passStart, P.viewPos); P.cursor = evIndexAt(P.viewPos); }
  const st = exStat(P.ex.id); st.prepared = st.prepared || {};
  if (P.viewPos === 0) P.reviewCold = st.prepared[P.step] !== dayKey();
  st.prepared[P.step] = dayKey(); save();
  P.bus = bus(AU.notes); P.cbus = bus(AU.click);
  const spb = 60 / P.bpm, now = AU.ctx.currentTime + 0.1, ci = !preview && S.ui.exopts.count ? 4 : 0;
  P.countBeats = ci; P.startBeat = P.viewPos; P.countUntil = now + ci * spb; P.startT = P.countUntil - swingT(P.startBeat) * spb;
  for (let j = 0; j < ci; j++) SND.beep(now + j * spb, j === 0 ? 3 : 1, P.cbus);
  P.audio = exSegment(exData(P.keyPc), P.bpm, P.startT, P.startBeat, P.passStart); P.loopQueue = []; P.completed = false; P.endBeat = !P.preview && S.ui.exopts.loop ? Infinity : to;
  P.running = true; P.lastIdx = -2;
  P.timer = setInterval(exSched, 25); exSched(); exDrone(); wakeSync();
  P.frame = requestAnimationFrame(exFrame); renderExTransport();
  if(isEss(P.ex.id)&&innerWidth<1100){
    requestAnimationFrame(()=>{
      if(!playerVisible()||!P.running)return;
      const score=$('#pCanvas').getBoundingClientRect(),controls=$('.practice-stage .ptrans').getBoundingClientRect();
      const top=$('.tabs').getBoundingClientRect().bottom+6;
      if(score.bottom>innerHeight||score.top<top)window.scrollBy(0,Math.max(controls.top-top,score.bottom-innerHeight+10));
    });
  }
  practiceRemember();
}
function exPause() {
  const pos = exPos();
  if (P.droneTone) { try { P.droneTone.stop(); } catch (x) {} P.droneTone = null; }
  clearInterval(P.timer); cancelAnimationFrame(P.frame);
  killBus(P.bus); killBus(P.cbus); P.bus = null; P.cbus = null;
  P.viewPos = clamp(pos, 0, exBounds()[1]);
  P.running = false; P.preview = false; P.countUntil = 0; P.countBeats = 0; P.lastIdx = -2; P.audio = null; P.loopQueue = [];
  P.cursor = evIndexAt(Math.min(P.viewPos, P.L - 1e-6));
  setTimeout(wakeSync, 0);
  if (P.ev.length && !$('#exPlayer').hidden) { exDraw(P.viewPos); exBoard(P.cursor); exStatus(P.viewPos, true); }
  renderExTransport(); practiceRemember();
}
function exStop() {
  P.previous = null; exPause(); P.tabView = null; P.viewPos = exBounds()[0]; P.cursor = evIndexAt(P.viewPos); P.passStart = P.viewPos; P.loops = 0; P.reviewCold = false;
  if (P.ev.length && !$('#exPlayer').hidden) { exDraw(P.viewPos); exBoard(P.cursor); exStatus(P.viewPos, true); }
  renderExTransport();
}
function exSeek(pos) {
  if (!P.ex) return;
  if (P.running) exPause();
  P.previous = null; P.tabView = null; P.viewPos = clamp(pos, 0, P.L); P.passStart = P.viewPos; P.reviewCold = false;
  P.cursor = evIndexAt(Math.min(P.viewPos, P.L - 1e-6)); P.lastIdx = -2;
  exDraw(P.viewPos); exBoard(P.cursor); exStatus(P.viewPos, true); renderExTransport(); practiceRemember();
}
function exToggle() { P.running ? exPause() : exStart(); }
function exListen() {
  if (!P.ex) return; if (P.running) { exPause(); return; }
  exStop();
  exStart(true);
  P.reviewCold = false;
  P.endBeat = exBounds()[1]; renderExTransport();
}
function exSelectionInfo() {
  const at=t=>{const bar=Math.floor((t+1e-7)/P.bar)+1,beat=Math.round((t%P.bar+1)*1000)/1000;return `bar ${bar}, beat ${beat}`;};
  const touch=exTabTouch(),text=P.range ? `Selected ${at(P.range[0])} → ${at(P.range[1])}${touch?'':' · drag an edge to resize · Esc to clear'}` : '';
  const node=$('#pSelection');if(node.textContent!==text)node.textContent=text;
  $('#pClearSelection').hidden=!P.range;
  $('#pTabHint').textContent=touch?'Tap bars to jump · hold a bar to select it':'Click bars to jump · drag in the tab to select · Space play / pause';
}
function exBarButtons(pos) {
  const count=Math.ceil(P.L/P.bar),strip=$('#pBars'),stamp=P.ex.id+':'+P.step+':'+count;
  if(strip.dataset.step!==stamp){
    strip.dataset.step=stamp;delete strip.dataset.range;strip.innerHTML=Array.from({length:count},(_,i)=>`<button type="button" data-bar="${i}" aria-label="Go to bar ${i+1}" title="Bar ${i+1}; drag or Shift-click to select bars">${i+1}</button>`).join('');strip.scrollLeft=0;
  }
  const selected=P.range?.join('-')||'';
  if(strip.dataset.range!==selected){strip.dataset.range=selected;$$('#pBars button').forEach(b=>b.classList.toggle('selected',!!P.range&&+b.dataset.bar*P.bar<P.range[1]&&(+b.dataset.bar+1)*P.bar>P.range[0]));}
  const index=Math.min(count-1,Math.floor(pos/P.bar)),current=strip.querySelector('[aria-current="true"]'),next=strip.querySelector(`[data-bar="${index}"]`);
  if(current===next)return;if(current)current.removeAttribute('aria-current');if(next){
    next.setAttribute('aria-current','true');
    if(!P.barDrag&&(!P.running||!(P.barBrowseUntil>Date.now())&&!strip.contains(document.activeElement))){
      const left=next.offsetLeft-strip.offsetLeft;if(left<strip.scrollLeft||left+next.offsetWidth>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=left-strip.clientWidth/2;
    }
  }
}
function exJumpBar(index,extend=false){
  if(P.running)exPause();const bar=clamp(index,0,Math.ceil(P.L/P.bar)-1);
  if(extend&&P.barAnchor!=null)exSetSelection(exTabBars(P.barAnchor,bar));
  else{P.barAnchor=bar;const pos=bar*P.bar;if(P.range&&(pos<P.range[0]||pos>=P.range[1]))exSetSelection(null);exSeek(pos);}
}
function exTabTouch() { return !!P.tabTouch||matchMedia('(pointer:coarse)').matches; }
function exTabInset(t) { return Math.abs(t/P.bar-Math.round(t/P.bar))<1e-6 ? 0 : 14; }
function exTabSnap(beat,touch,fine) {
  const boundary=clamp(Math.round(beat/P.bar)*P.bar,0,P.L);
  return !fine&&Math.abs(beat-boundary)*P.ppb<=(touch?22:14)?boundary:null;
}
function exTabBars(a,b) { return [Math.min(a,b)*P.bar,Math.min(P.L,(Math.max(a,b)+1)*P.bar)]; }
function exSetSelection(range, keepView = false) {
  if (!P.ex) return;
  if (P.running) exPause();
  const view=P.tabView??P.viewPos, position=P.viewPos;
  P.range=range ? [clamp(range[0],0,P.L),clamp(range[1],0,P.L)] : null;
  if(P.range && P.range[1]-P.range[0]<1e-6)P.range=null;
  P.previous=null;P.forecast=null;P.spotClean=0;P.reviewCold=false;
  P.viewPos=P.range?P.range[0]:position;P.passStart=P.viewPos;P.cursor=evIndexAt(Math.min(P.viewPos,P.L-1e-6));
  P.tabView=keepView?view:null;P.lastIdx=-2;
  exSelectionInfo();renderExTransport();exDraw(P.viewPos);exBoard(P.cursor);exStatus(P.viewPos,true);practiceRemember();
}
function exTabIndex(beat) {
  let index=0;
  for(let i=1;i<P.ev.length;i++)if(Math.abs(P.ev[i].t-beat)<Math.abs(P.ev[index].t-beat))index=i;
  return index;
}
function exTabRange(a,b) {
  const first=Math.min(a,b),last=Math.max(a,b);
  return [P.ev[first].t,P.ev[last+1]?.t??P.L];
}
function exTabBeat(x) {
  const ph=Math.round(Math.min($('#pCanvas').clientWidth*.28,190));
  return (P.tabView??(P.running?exPos():P.viewPos))+(x-ph)/P.ppb;
}
function exTabAdopt(x, playing = false) {
  let beat=exTabBeat(x);
  const boundary=P.range?P.range[1]:P.L;
  if(beat>=boundary && S.ui.exopts.loop && (!P.range||playing)){
    let start=boundary;
    for(const next of exForecast()){
      const [from,to]=P.range?exBounds(next.data):[0,next.data.L],offset=start-from;
      if(beat<start+to-from){
        const view=(P.tabView??P.viewPos)-offset;
        Object.assign(P,next.data);P.previous=null;P.forecast=null;P.bpm=next.bpm;P.loops=0;
        if(P.ex.keyed)exStat(P.ex.id).key=P.keyPc;
        beat-=offset;P.viewPos=clamp(beat,0,P.L);P.passStart=P.viewPos;P.tabView=view;
        save();renderExPlayer();break;
      }
      start+=to-from;
    }
  }
  return clamp(beat,0,P.L);
}
function exTabEdge(t) { const ph=Math.round(Math.min($('#pCanvas').clientWidth*.28,190));return ph+(t-(P.tabView??P.viewPos))*P.ppb-exTabInset(t); }
function exTabReveal(t) {
  const x=exTabEdge(t),width=$('#pCanvas').clientWidth,visible=clamp(x,28,width-8);
  if(x!==visible){P.tabView=(P.tabView??P.viewPos)+(x-visible)/P.ppb;exDraw(P.viewPos);}
}
function barRange(spot) { return spot[0] === spot[1] ? `Bar ${spot[0] + 1}` : `Bars ${spot[0] + 1}–${spot[1] + 1}`; }
function exSetSpot(v) {
  const bars=v?v.split('-').map(Number):null;
  exSetSelection(bars?[bars[0]*P.bar,(bars[1]+1)*P.bar]:null);
}
function practiceExercise(x) { return x && EX.find(e => e.id === x.id && !exSkipped(e.id) && Number.isInteger(x.step) && e.steps[x.step]); }
function practiceContext() {
  if (!P.ex) return null;
  const pos=clamp(P.running ? exPos() % P.L : P.viewPos,0,P.L);
  return { id:P.ex.id, step:P.step, key:P.ex.keyed ? P.keyPc : null, bpm:P.bpm, range:P.range?.slice()||null, pos, end:pos>=exBounds()[1], labels:P.labels, recall:P.recall, t:Date.now() };
}
function practiceRemember() {
  if (!P.ex || !playerVisible() || exSkipped(P.ex.id)) return;
  S.practice.resume = practiceContext(); save();
}
function practiceDescription(x, e) {
  const bar = e.steps[x.step].bar || 4, at = (x.spot?.[0] || 0) + Math.floor((x.pos || 0) / bar) + 1;
  return [`Step ${x.step + 1}: ${e.steps[x.step].n}`, e.keyed ? keyName(x.key ?? e.key0,e) : '', x.range ? `Selection from bar ${Math.floor(x.range[0]/bar)+1}` : x.spot ? barRange(x.spot) : x.end ? 'End of step' : `Bar ${at}`, `${x.bpm} bpm`].filter(Boolean).join(' · ');
}
function practiceRestore(context) {
  const x = context && {...context, spot:context.spot?.slice() || null}, e = practiceExercise(x); if (!e) return;
  if (e.keyed && Number.isInteger(x.key)) exStat(e.id).key = clamp(x.key,0,11);
  exOpen(e.id,x.step); P.recall=!!x.recall&&isEss(e.id);
  let pos=x.pos||0;
  if (x.range?.length===2)exSetSelection(x.range);
  else if (x.spot && x.spot.every(Number.isInteger) && x.spot[0] >= 0 && x.spot[1] >= x.spot[0] && (x.spot[1] + 1) * P.bar <= P.L) {exSetSelection([x.spot[0]*P.bar,(x.spot[1]+1)*P.bar]);pos+=x.spot[0]*P.bar;}
  P.bpm = clamp(x.bpm || e.steps[x.step].bpm,30,260);
  if (['finger','degree','chord','note'].includes(x.labels)) P.labels = x.labels;
  exSeek(pos); renderExPlayer();
}
function practiceSpotRows(items, titles = true) {
  return items.map(({x,e,index}) => `<div class="practice-spot"><button class="practice-spot-open" type="button" data-spot-open="${index}"><b>${esc(titles ? e.title : barRange(x.spot))}</b><span>${esc(practiceDescription(x,e))}</span></button><button class="btn sm spot-remove" type="button" data-spot-remove="${index}" aria-label="Remove saved ${esc(barRange(x.spot).toLowerCase())} from ${esc(e.title)}" title="Remove saved spot">×</button></div>`).join('');
}
function renderPracticePlaces() {
  const items = S.practice.spots.map((x,index) => ({x,index,e:practiceExercise(x)})).filter(q => q.e && Array.isArray(q.x.spot));
  $('#savedPractice').hidden = !items.length;
  $('#savedPracticeCount').textContent = `(${items.length})`;
  $('#savedPracticeList').innerHTML = $('#savedPractice').open ? practiceSpotRows(items) : '';
  const x = S.practice.resume, e = practiceExercise(x), box = $('#practiceResume');
  box.hidden = !e;
  box.innerHTML = e ? `<div class="stack"><span class="label">Continue practicing</span><b>${esc(e.title)}</b><span class="small muted">${esc(practiceDescription(x,e))}</span></div><button class="btn" id="practiceResumeOpen" type="button">Resume practice →</button>` : '';
}
function clickLevel(d, cb) {
  const bi = Math.floor(cb / d.bar), beat = cb % d.bar;
  if (d.click === 'gap' && bi % 2 === 1) return 0;
  if (d.click === 'backbeat' && d.bar === 4) return beat === 1 || beat === 3 ? 2 : 0;
  if (cb === 0) return 3;
  if (beat === 0) return 2;
  if (d.groups) { let a = 0; for (const g of d.groups) { if (beat === a) return 2; a += g; } }
  return 1;
}
function echoBus() {
  if (!P.echoG || P.echoG._b !== P.bus) { P.echoG = AU.ctx.createGain(); P.echoG.gain.value = 0.55; P.echoG.connect(P.bus); P.echoG._b = P.bus; }
  return P.echoG;
}
function exSched() {
  if (!P.running || !P.audio) return;
  const c = AU.ctx, hz = c.currentTime + 0.15, cs = exClickSnd();
  for (let guard = 0; guard < 16; guard++) {
    const seg = P.audio, d = seg.data, spb = 60 / seg.bpm, [from,to]=exBounds(d);
    while (seg.i < d.ev.length && d.ev[seg.i].t < to - 1e-6) {
      const e = d.ev[seg.i], tt = seg.startT + swingT(e.t,d.swing) * spb;
      if (tt > hz) break;
      if(tt>=c.currentTime-.03 && S.ui.exopts.backing && e.harmony)neckBacking(e,tt,spb,P.bus,Math.min(4,to-e.t));
      if (tt >= c.currentTime - 0.03 && (P.preview || (S.ui.exopts.guide && !P.recall && !d.click))) { const played=d.range?{...e,d:Math.min(e.d,to-e.t)}:e; exPlayEv(played, tt, spb, P.bus, d.tun); if (d.echo && !e.air) exPlayEv(played, tt + d.echo * spb, spb, echoBus(), d.tun); }
      seg.i++;
    }
    while (seg.cb < to - 1e-6) {
      const tt = seg.startT + seg.cb * spb; if (tt > hz) break;
      const lv = clickLevel(d, seg.cb); if (S.ui.exopts.click && lv && tt >= c.currentTime - 0.03) SND[cs](tt, lv, P.cbus);
      seg.cb++;
    }
    const boundary = seg.startT + swingT(to,d.swing) * spb;
    if (boundary > hz || !S.ui.exopts.loop || P.preview) break;
    const plan = exNextLoop(d,seg.bpm,seg.passStart<=from+1e-6);
    const nextFrom=exBounds(plan.data)[0],next = exSegment(plan.data,plan.bpm,boundary-swingT(nextFrom,plan.data.swing)*60/plan.bpm,nextFrom,nextFrom);
    P.loopQueue.push(next); P.audio = next;
  }
}
function exPos() {
  if (!P.running) return P.viewPos;
  exSync(); return Math.max(P.startBeat, unswingT((AU.ctx.currentTime - P.startT) * P.bpm / 60));
}
function exReanchor(nb) {
  nb = clamp(Math.round(nb), 30, 260);
  if (!P.running) { P.bpm = nb; renderExMeta(); return; }
  const pos = exPos(), count = exCount();
  killBus(P.bus); killBus(P.cbus); P.bus = bus(AU.notes); P.cbus = bus(AU.click); P.bpm = nb; exDrone();
  const spb = 60 / nb, now = AU.ctx.currentTime + 0.05;
  P.startBeat = pos; P.countUntil = now + count * spb; P.startT = P.countUntil - swingT(pos) * spb;
  for (let j = Math.floor(count + 1e-6); j >= 1; j--) SND.beep(P.countUntil - j * spb, j === 4 ? 3 : 1, P.cbus);
  P.audio = exSegment(exData(P.keyPc), nb, P.startT, pos, P.passStart); P.loopQueue = []; exSched(); renderExMeta();
}
function exFrame() {
  if (!P.running) return;
  const pos = exPos();
  if (pos >= P.endBeat) {
    if (!P.completed && !P.preview && P.passStart === 0) { logRun('played', P.bpm); setTimeout(renderExHistPanel, 0); }
    P.completed = true; const pv = P.preview; exPause();
    toast(pv ? 'Now you play it. Press Play.' : 'Done. Rate how it went, then play it again.'); return;
  }
  exDraw(pos);
  const idx = evIndexAt(Math.min(pos, P.L - 1e-6));
  if (idx !== P.lastIdx) { P.lastIdx = idx; exBoard(idx, exCount() > 0); }
  exStatus(pos);
  P.frame = requestAnimationFrame(exFrame);
}
function exLoopEnd(next) {
  P.previous = {ev:P.ev,L:P.L,bar:P.bar,keyPc:P.keyPc,tun:P.tun,names:P.names,echo:P.echo,hasCnt:P.hasCnt};
  if (!P.preview && P.passStart === 0) { logRun('played', P.bpm); setTimeout(renderExHistPanel, 0); }
  const keyChange = next.data.keyPc !== P.keyPc, tempoChange = next.bpm !== P.bpm;
  Object.assign(P, next.data); P.bpm = next.bpm; P.startT = next.startT; P.startBeat = next.startBeat; P.countUntil = 0; P.countBeats = 0; P.passStart = next.passStart; P.loops++; P.lastIdx = -2;
  if (keyChange) {
    exStat(P.ex.id).key = P.keyPc;
    const st = exStat(P.ex.id); st.prepared = st.prepared || {}; st.prepared[P.step] = dayKey(); P.reviewCold = false; save();
    exDrone(); renderExKey(); renderExSteps(); exSelectionInfo();
  }
  if (keyChange || tempoChange) renderExMeta();
}
function exStatus(pos, force) {
  const w = Math.min(P.L - 1e-6, Math.max(0, pos % P.L)), bar = Math.floor(w / P.bar) + 1, beat = Math.floor(w % P.bar) + 1, total = Math.ceil(P.L / P.bar);
  let s;
  if (P.running && exCount() > 0) s = 'Count-in…';
  else if (P.running && P.preview) s = 'Listening: watch the tab and fretboard, hear the sound you are aiming for';
  else if (!P.running) s = P.viewPos >= exBounds()[1] ? P.range ? 'Selection complete · Play again or Esc to clear' : 'Pass complete · Play again or scroll to a spot' : `${P.viewPos > 0 ? 'Paused' : 'Ready'} · bar ${bar} of ${total} · beat ${beat} · ${P.viewPos > 0 ? 'Resume from here' : 'Play or choose a starting point'}`;
  else s = `${P.range ? 'Selection · ' : ''}${P.ex.keyed ? keyName(P.keyPc) + ' · ' : ''}${S.ui.exopts.loop && !exCycleOn() ? `Loop ${P.loops + 1} · ` : ''}bar ${bar} of ${total} · ${P.bar === 7 ? '8th' : 'beat'} ${beat}`;
  if (s !== P.status || force) { P.status = s; $('#pStatus').textContent = s; }
}
function exStepNote(dir) {
  if (!P.ev.length) return;
  if (P.running) exPause();
  const st = exStat(P.ex.id); st.prepared = st.prepared || {}; st.prepared[P.step] = dayKey(); P.reviewCold = false; save();
  ac();
  if(P.range){P.range=null;P.forecast=null;exSelectionInfo();}
  P.cursor = ((P.cursor + dir) % P.ev.length + P.ev.length) % P.ev.length;
  P.tabAnchor=P.cursor;P.tabFocus=P.cursor;
  P.tabView = null; P.viewPos = P.ev[P.cursor].t; P.passStart = P.viewPos;
  exPlayEv(P.ev[P.cursor], AU.ctx.currentTime + 0.01, 60 / P.bpm, AU.notes);
  exDraw(P.viewPos); P.lastIdx = -2; exBoard(P.cursor); renderExTransport();
  const s = `Note ${P.cursor + 1} of ${P.ev.length} · step-through mode`; P.status = s; $('#pStatus').textContent = s;
}
function exLabel(n, data = P) { const pc = (data.tun[n.s] + n.f) % 12; if (P.labels === 'chord') return n.lab || nn(pc); if (P.labels === 'note' || (P.labels === 'degree' && !P.ex.keyed)) return nn(pc); if (P.labels === 'degree') return IVL[(pc - data.keyPc + 12) % 12]; return ''; }
function exBoard(idx, preview) {
  if(P.recall&&!P.preview){
    $('#pCanvas').setAttribute('aria-label','Recall by string and pitch. '+P.ev[idx].n.map(n=>SLONG[n.s]+' string, '+nn(pcOf(n.s,n.f))).join(', '));
    return;
  }
  const map = new Map(); const key = n => n.s + ',' + n.f;
  P.ev.forEach(e => e.n.forEach(n => { if (!map.has(key(n))) map.set(key(n), { s: n.s, f: n.f, k: 'dim', l: '' }); }));
  if(P.range){const first=P.ev.findIndex(e=>e.t>=P.range[0]),last=P.ev.findLastIndex(e=>e.t<P.range[1]);if(first<0||last<first)preview=true;else{if(idx<first)preview=true;idx=clamp(idx,first,last);}}
  const cur = P.ev[idx];let nx=P.ev[(idx+1)%P.ev.length],nextData=P;
  if(P.range && (idx===P.ev.length-1 || nx.t>=P.range[1])){
    nextData=S.ui.exopts.loop&&!P.preview?exForecast()[0]?.data:null;
    nx=nextData?.ev.find(e=>e.t>=exBounds(nextData)[0]);
  }
  if (preview) { cur.n.forEach(n => map.set(key(n), { s: n.s, f: n.f, k: 'note', l: exLabel(n), finger: S.ui.exopts.fingers && n.f > 0 ? n.fg : 0 })); }
  else {
    if (nx && nx !== cur && !nx.strum) nx.n.forEach(n => map.set(key(n), { s: n.s, f: n.f, k: 'note', l: exLabel(n,nextData), finger: S.ui.exopts.fingers && n.f > 0 ? n.fg : 0 }));
    cur.n.forEach(n => { const k = key(n); map.delete(k); map.set(k, { s: n.s, f: n.f, k: cur.strum ? 'chord' : 'play', l: exLabel(n), finger: S.ui.exopts.fingers && n.f > 0 ? n.fg : 0 }); });
  }
  pBoard.draw({ from: P.bf, to: P.bt, markers: [...map.values()], win: null, names: P.names });
  const grip=cur.grip, description=grip ? `${grip.name}. ${TUNE[P.tuneKey].name} tuning. Low to high: ${grip.f.map((f,i)=>f==null ? 'skip' : f===0 ? 'open' : 'fret '+f+(S.ui.exopts.fingers && grip.fingers?.[i] ? ', finger '+grip.fingers[i] : '')).join('; ')}. ` : '';
  const label='Exercise tab. '+description+(P.inlineCue?'Next loop: '+P.inlineCue+'. ':'')+(exTabTouch()?'Tap a note or a bar button to start there. Hold a bar button to select it.':'Click a note to start there. Drag to select a passage; drag either edge to resize. Escape clears the selection.')+' Use the position slider to move through the exercise.', canvas=$('#pCanvas');
  if(canvas.getAttribute('aria-label')!==label)canvas.setAttribute('aria-label',label);
}
let exC = null, exCF = 0;
function exColors(force) {
  if (exC && !force && (exCF++ % 120)) return exC;
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  exC = { bg: v('--surface'), ink: v('--ink'), muted: v('--muted'), line: v('--line'), warn: v('--warn'), onSem: v('--warn-ink'), accent: v('--accent') };
  return exC;
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function drawPick(g, x, y, p, col) {
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.6; g.beginPath();
  if (p === 'D') { g.moveTo(x - 5, y + 5); g.lineTo(x - 5, y - 4); g.lineTo(x + 5, y - 4); g.lineTo(x + 5, y + 5); g.stroke(); g.fillRect(x - 5, y - 5.5, 10, 2.6); }
  else { g.moveTo(x - 5, y - 5); g.lineTo(x, y + 5); g.lineTo(x + 5, y - 5); g.stroke(); }
}
function exNextLoop(data, bpm, full) {
  const sd=P.ex.steps[P.step],technical=!sd.observe&&!sd.create;
  const key=full&&exCycleOn()?(data.keyPc+5)%12:data.keyPc;
  const goal=exStat(P.ex.id,data.keyPc).done[P.step]?260:sd.goal;
  const tempo=full&&technical&&S.ui.exopts.ladder&&bpm<goal?Math.min(goal,bpm+4):bpm;
  return {data:key===data.keyPc?data:exData(key),bpm:tempo};
}
function exForecast() {
  if (!P.ex || !P.ex.steps[P.step] || !S.ui.exopts.loop || P.preview) return [];
  const o=S.ui.exopts,sd=P.ex.steps[P.step];
  const signature=[P.ex.id,P.step,P.keyPc,P.bpm,sd.goal,P.passStart,P.range?.join('-'),o.keycycle,o.ladder,exStat(P.ex.id,P.keyPc).done[P.step],exStat(P.ex.id,(P.keyPc+5)%12).done[P.step]].join('|');
  if(P.forecast?.signature===signature)return P.forecast.loops;
  const loops=[];let data=exData(P.keyPc),bpm=P.bpm;
  for(let i=0;i<2;i++){
    const next=exNextLoop(data,bpm,i>0||P.passStart<=exBounds(data)[0]+1e-6);
    loops.push(next);data=next.data;bpm=next.bpm;
  }
  P.forecast={signature,loops};return loops;
}
function exUpcoming(pos, forecast) {
  const next=forecast[0];if(!next || next.data.keyPc===P.keyPc && next.bpm===P.bpm)return null;
  const remaining=Math.max(1,Math.ceil(swingT(exBounds()[1])-swingT(Math.max(0,pos))-1e-6));
  return {next,remaining,text:`↻ ${P.ex.keyed?keyName(next.data.keyPc,P.ex)+' · ':''}${next.bpm} bpm · in ${remaining} ${P.bar===7?'eighths':'beats'}`,shortText:`↻ ${P.ex.keyed?nn(next.data.keyPc)+' · ':''}${next.bpm} bpm · ${remaining} beats`};
}

function drawTabGrip(g, move, x, color) {
  const frets=move.f.filter(f=>f!=null && f>0), base=frets.length && Math.max(...frets)>5 ? Math.min(...frets) : 1;
  const rows=Math.max(5,frets.length ? Math.max(...frets)-base+1 : 5);
  if(rows>7)return;
  const left=x-15, top=29, height=28, row=height/rows, string=i=>left+(S.settings.lefty ? 5-i : i)*6;
  g.strokeStyle=color; g.fillStyle=color; g.lineWidth=.7;
  for(let i=0;i<6;i++){g.beginPath();g.moveTo(left+i*6,top);g.lineTo(left+i*6,top+height);g.stroke();}
  for(let j=0;j<=rows;j++){g.lineWidth=j===0 && base===1 ? 1.8 : .7;g.beginPath();g.moveTo(left,top+j*row);g.lineTo(left+30,top+j*row);g.stroke();}
  if(base>1){g.font='500 7px '+MONO;g.textAlign='right';g.fillText(String(base),left-4,top+row/2);}
  for(const [a,b,f] of move.barres || (move.barre ? [move.barre] : [])){
    const y=top+(f-base+.5)*row;g.lineWidth=4;g.lineCap='round';g.beginPath();g.moveTo(string(a),y);g.lineTo(string(b),y);g.stroke();g.lineCap='butt';
  }
  move.f.forEach((f,i)=>{
    const sx=string(i);g.lineWidth=.9;
    if(f==null){g.beginPath();g.moveTo(sx-1.8,top-8.8);g.lineTo(sx+1.8,top-5.2);g.moveTo(sx+1.8,top-8.8);g.lineTo(sx-1.8,top-5.2);g.stroke();}
    else if(f===0){g.beginPath();g.arc(sx,top-7,2,0,Math.PI*2);g.stroke();}
    else {g.beginPath();g.arc(sx,top+(f-base+.5)*row,2.4,0,Math.PI*2);g.fill();}
    if(S.ui.exopts.fingers && f>0 && move.fingers?.[i]){g.font='600 7px '+MONO;g.textAlign='center';g.fillText(String(move.fingers[i]),sx,top+height+7);}
  });
}
function exDraw(pos) {
  const cv = $('#pCanvas'); if (!cv || !P.ev.length || $('#exPlayer').hidden) return;
  const playPos=pos;pos=P.tabView??pos;
  const recall=P.recall&&!P.preview,hasGrips=!recall&&P.ev.some(e=>e.grip); cv.classList.toggle('has-chords',hasGrips);
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const C = exColors();
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const forecast=exForecast(),upcoming=exUpcoming(playPos,forecast);P.inlineCue=upcoming?.text||'';
  const segments=[];if(P.previous&&!P.range)segments.push({data:P.previous,start:-P.previous.L,current:false});
  segments.push({data:P,start:0,current:true,limit:P.range&&P.running&&!P.tabDrag?[0,P.range[1]]:null});
  let end=P.range?P.range[1]:P.L;
  if(S.ui.exopts.loop&&(!P.range||P.running&&!P.tabDrag))for(let i=0;i<2;i++){
    const data=forecast[i]?.data||P,[from,to]=P.range?exBounds(data):[0,data.L];
    segments.push({data,start:end-from,current:false,limit:P.range?[from,to]:null,entry:end});end+=to-from;
  }
  const local = playPos >= P.L && !P.running ? P.L : Math.max(0, playPos % P.L);
  const scroll = $('#pScroll'); scroll.max = P.L; scroll.value = P.tabView??local;
  const offset = 0, location = local >= P.L ? 'End' : `Bar ${Math.floor(local / P.bar) + offset + 1} · beat ${Math.floor(local % P.bar) + 1}`;
  const viewed=clamp(P.tabView??local,0,P.L),viewLocation=viewed>=P.L?'End':`Bar ${Math.floor(viewed/P.bar)+1} · beat ${Math.floor(viewed%P.bar)+1}`;
  scroll.setAttribute('aria-valuetext', viewLocation); $('#pPosition').textContent = location + ` / ${Math.ceil(P.L / P.bar)} bars`;
  exBarButtons(local);
  const extra=hasGrips ? 58 : 0;
  const top = 70+extra, sh = 27, left = 24, bot = top + 5 * sh, ph = Math.round(Math.min(W * 0.28, 190)), ppb = P.ppb;
  const selected=P.tabDrag?.range||P.range,barLabels=[],touch=exTabTouch();
  if(selected){const a=ph+(selected[0]-pos)*ppb-exTabInset(selected[0]),b=ph+(selected[1]-pos)*ppb-exTabInset(selected[1]);g.save();g.beginPath();g.rect(left,top-18,W-left,bot-top+38);g.clip();g.fillStyle=C.accent;g.globalAlpha=.12;g.fillRect(a,top-18,b-a,bot-top+38);g.restore();}
  g.textBaseline = 'middle';
  for(const segment of segments){
    const data=segment.data,[from,to]=segment.limit||[0,data.L];
    const lo=Math.max(Math.ceil(from),Math.floor(pos-ph/ppb-segment.start)-1),hi=Math.min(to,Math.ceil(pos+(W-ph)/ppb-segment.start)+1);
    for(let b=lo;b<=hi;b++){
      const x=ph+(segment.start+b-pos)*ppb;if(x<left||x>W)continue;
      if(b>=to-1e-6)continue;
      const bar=b%data.bar===0;g.strokeStyle=bar?C.muted:C.line;g.lineWidth=bar?1.4:1;g.globalAlpha=bar?.6:1;
      g.beginPath();g.moveTo(x,top-10);g.lineTo(x,bot+10);g.stroke();g.globalAlpha=1;
      if(bar&&!data.hasCnt){const loop=segment.entry!=null&&Math.abs(b-from)<1e-6||b===0&&S.ui.exopts.loop;barLabels.push({text:(loop?'↻ ':'')+String(b/data.bar+1),x:x+4,loop});}
    }
  }
  for (let s = 0; s < 6; s++) {
    const y = top + s * sh; g.strokeStyle = C.muted; g.globalAlpha = 0.45; g.lineWidth = 0.8 + s * 0.3;
    g.beginPath(); g.moveTo(left, y); g.lineTo(W, y); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = C.muted; g.font = '500 11px ' + MONO; g.textAlign = 'center'; g.fillText(P.names[s], 10, y);
  }
  if(selected){
    g.save();g.beginPath();g.rect(left,top-24,W-left,bot-top+48);g.clip();g.strokeStyle=C.accent;g.fillStyle=C.accent;g.lineWidth=2;
    for(const t of selected){
      const x=ph+(t-pos)*ppb-exTabInset(t);g.beginPath();g.moveTo(x,top-16);g.lineTo(x,bot+14);g.stroke();
      if(!touch){rrect(g,x-3,top-20,6,12,2);g.fill();rrect(g,x-3,bot+5,6,12,2);g.fill();}
    }
    g.restore();
  }
  const playhead=ph+(local-pos)*ppb;
  if(playhead>=left&&playhead<W){
    g.strokeStyle=C.warn;g.lineWidth=2;g.beginPath();g.moveTo(playhead,top-16);g.lineTo(playhead,bot+12);g.stroke();
    g.fillStyle=C.warn;g.beginPath();g.moveTo(playhead-6,top-22);g.lineTo(playhead+6,top-22);g.lineTo(playhead,top-14);g.closePath();g.fill();
  }
  let curK = -1, curIdx = -1, currentGripVisible = false;
  if (playPos >= 0) { curK = Math.floor(playPos / P.L); curIdx = evIndexAt(playPos - curK * P.L); }
  for (const segment of segments) {
    const data=segment.data;
    if(segment.start>0){
      const edge=ph+((segment.entry??segment.start)-pos)*ppb;
      if(edge>=left&&edge<W){g.strokeStyle=C.accent;g.lineWidth=2;g.beginPath();g.moveTo(edge,top-16);g.lineTo(edge,bot+10);g.stroke();}
      if(segment.limit&&!data.hasCnt&&Math.abs(segment.limit[0]%data.bar)>1e-6&&edge>=left&&edge<W)barLabels.push({text:'↻ '+(Math.floor(segment.limit[0]/data.bar)+1),x:edge+4,loop:true});
    }
    data.ev.forEach((e, idx) => {
      if(segment.limit&&(e.t<segment.limit[0]-1e-6||e.t>=segment.limit[1]-1e-6))return;
      const opening=idx===0||segment.limit&&Math.abs(e.t-segment.limit[0])<1e-6;
      const st = segment.start + e.t, x = ph + (st - pos) * ppb;
      if (x < left - 30 || x > W + 40) return;
      const cur = segment.current && curK === 0 && idx === curIdx && (!P.range || e.t>=P.range[0] && e.t<P.range[1]), past = !cur && st < local;
      g.globalAlpha = past ? 0.32 : 1;
      const prev = data.ev[(idx - 1 + data.ev.length) % data.ev.length];
      const chordMark=e.chord && (opening || prev.chord !== e.chord || (Math.abs(e.t % P.bar) < 1e-6 && P.L > 2 * P.bar));
      if(chordMark || !recall && e.grip && (opening || e.gripStart)) {
        const activeGrip=!recall && segment.current && curK===0 && e.grip && e.gripAt===data.ev[curIdx]?.gripAt;
        if(!activeGrip || x>=left+24) {
          g.globalAlpha=activeGrip ? 1 : past ? .32 : 1;
          g.fillStyle=cur || activeGrip ? C.warn : C.ink;g.font='600 13px '+DISP;g.textAlign='center';if(e.chord)g.fillText(e.chord,x,12);
          if(!recall&&e.grip)drawTabGrip(g,e.grip,x,cur || activeGrip ? C.warn : C.ink);
          if(activeGrip)currentGripVisible=true;
        }
        g.globalAlpha=past ? .32 : 1;
      }
      const col = cur ? C.warn : C.ink;
      if (e.cnt) { const beatN = /^\d/.test(e.cnt); g.fillStyle = cur ? C.warn : beatN ? C.ink : C.muted; g.font = (beatN ? '700 12px ' : '500 11px ') + SANS; g.textAlign = 'center'; g.fillText(e.cnt, x, bot + 22); }
      if (e.acc) { g.fillStyle = cur ? C.warn : C.ink; g.font = '700 15px ' + SANS; g.textAlign = 'center'; g.fillText('>', x, (e.x ? 18 : 30)+extra); }
      if (e.strum) {
        if (e.air) { g.globalAlpha = past ? 0.15 : 0.3; g.setLineDash([4, 4]); }
        g.strokeStyle = col; g.fillStyle = col; g.lineWidth = cur ? 4 : 3; g.lineCap = 'round';
        const ya = top - 4, yb = bot + 4; g.beginPath(); g.moveTo(x, ya); g.lineTo(x, yb); g.stroke(); g.setLineDash([]);
        g.beginPath(); if (e.p === 'D') { g.moveTo(x - 7, yb - 9); g.lineTo(x, yb + 3); g.lineTo(x + 7, yb - 9); } else { g.moveTo(x - 7, ya + 9); g.lineTo(x, ya - 3); g.lineTo(x + 7, ya + 9); } g.closePath(); g.fill(); g.lineCap = 'butt';
        if (e.mute) { g.fillStyle = C.bg; g.beginPath(); g.arc(x, (ya + yb) / 2, 10, 0, Math.PI * 2); g.fill(); g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); const m = (ya + yb) / 2; g.moveTo(x - 6, m - 6); g.lineTo(x + 6, m + 6); g.moveTo(x + 6, m - 6); g.lineTo(x - 6, m + 6); g.stroke(); }
        g.fillStyle = col; g.font = '600 11px ' + SANS; g.textAlign = 'center'; g.fillText(e.p === 'D' ? '↓' : '↑', x, 44+extra);
        if (e.x === 'PM') { g.font = '600 10.5px ' + SANS; g.fillText('PM', x, 30+extra); }
      } else {
        e.n.forEach(n => {
          const y = top + n.s * sh, txt = recall ? nn(pcOf(n.s,n.f)) : String(n.f), w = txt.length > 1 ? 24 : 19;
          rrect(g, x - w / 2, y - 10, w, 20, 6); g.fillStyle = cur ? C.warn : C.bg; g.fill();
          g.lineWidth = 1.5; g.strokeStyle = cur ? C.warn : C.ink; g.stroke();
          g.fillStyle = cur ? C.onSem : C.ink; g.font = '600 12px ' + MONO; g.textAlign = 'center'; g.fillText(txt, x, y + 0.5);
          const sub = P.labels === 'finger' || (recall&&P.labels==='note') ? '' : exLabel(n,data);
          if (sub) { g.font = '500 11px ' + SANS; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = C.bg; g.strokeText(sub, x + w / 2 + 3, y + 8); g.fillStyle = cur ? C.warn : C.muted; g.fillText(sub, x + w / 2 + 3, y + 8); }
          if (!recall && S.ui.exopts.fingers && n.f > 0 && n.fg >= 1 && n.fg <= 4) {
            g.font = '600 11px ' + SANS; g.textAlign = 'right';
            g.lineWidth = 3; g.strokeStyle = C.bg; g.strokeText(String(n.fg), x - w / 2 - 5, y - 5);
            g.fillStyle = cur ? C.warn : C.accent; g.fillText(String(n.fg), x - w / 2 - 5, y - 5);
          }
        });
        if (e.p) drawPick(g, x, 44+extra, e.p, cur ? C.warn : C.muted);
        if (data.echo && !past) e.n.forEach(n => { const ex = x + data.echo * ppb, y = top + n.s * sh; if (ex > W + 20) return; g.globalAlpha = 0.3; g.setLineDash([3, 3]); rrect(g, ex - 9.5, y - 10, 19, 20, 6); g.strokeStyle = C.ink; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]); g.fillStyle = C.muted; g.font = '600 11px ' + MONO; g.textAlign = 'center'; g.fillText(String(n.f), ex, y + 0.5); g.globalAlpha = 1; });
        if (e.x) { g.fillStyle = cur ? C.warn : C.muted; g.font = '600 10.5px ' + SANS; g.textAlign = 'center'; g.fillText(e.x === '/' ? 'sl' : e.x, x, 30+extra); }
      }
      g.globalAlpha = 1;
    });
  }
  const currentGrip=!recall&&curK===0 && P.ev[curIdx]?.grip;
  if(currentGrip && !currentGripVisible) {
    g.fillStyle=C.bg;g.fillRect(left-2,0,70,82);
    g.fillStyle=C.warn;g.font='600 13px '+DISP;g.textAlign='center';if(P.ev[curIdx].chord)g.fillText(P.ev[curIdx].chord,left+24,12);
    drawTabGrip(g,currentGrip,left+24,C.warn);
  }
  g.font='500 11px '+MONO;g.textAlign='left';g.textBaseline='middle';
  const labels=[];
  barLabels.sort((a,b)=>Number(b.loop)-Number(a.loop)||Math.abs(a.x-ph)-Math.abs(b.x-ph)).forEach(label=>{
    const end=label.x+g.measureText(label.text).width;
    if(label.x<left||end>W-4||labels.some(other=>label.x<other.end+8&&end+8>other.x))return;
    labels.push({...label,end});
  });
  labels.forEach(label=>{g.fillStyle=label.loop?C.accent:C.muted;g.fillText(label.text,label.x,bot+22);});
  if(upcoming){
    g.font='600 11px '+SANS;g.textAlign='left';g.textBaseline='middle';
    const text=W<420?upcoming.shortText:upcoming.text,width=g.measureText(text).width+14,edge=ph+(exBounds()[1]-pos)*ppb;
    const x=Math.max(left,Math.min(edge+5,W-width-5));g.fillStyle=C.bg;g.fillRect(x-4,H-19,width+4,18);g.fillStyle=C.accent;g.fillText(text,x+3,H-10);
  }
  if (exCount() > 0) { g.fillStyle = C.warn; g.font = '700 60px ' + DISP; g.textAlign = 'center'; g.fillText(String(Math.max(1, Math.ceil(exCount() - 1e-6))), ph + (W - ph) / 2, top + 2.5 * sh); }
}
/* ---------- exercise history ---------- */
const RLAB = { clean: 'Clean', almost: 'Almost', messy: 'Messy', played: 'Played' };
function ago(t) {
  const sec = (Date.now() - t) / 1000; if (sec < 60) return 'just now'; if (sec < 3600) return Math.round(sec / 60) + ' min ago';
  if (sec < 86400) return Math.round(sec / 3600) + ' h ago'; const d = dayDiff(dayKey(new Date(t)), dayKey());
  return d <= 1 ? 'yesterday' : d < 7 ? d + ' days ago' : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function logRun(r, bpm) {
  if (!P.ex || P.range || P.preview) return;
  const L = S.exlog, now = Date.now(), k = P.ex.keyed ? exKey() : null, last = L[L.length - 1];
  if (last && last.id === P.ex.id && last.s === P.step && last.k === k && last.r === 'played' && r !== 'played' && now - last.t < 15 * 60e3) { last.r = r; last.b = bpm; last.t = now; }
  else if (!(r === 'played' && last && last.id === P.ex.id && last.s === P.step && now - last.t < 60e3)) L.push({ id: P.ex.id, s: P.step, k, b: bpm, r, t: now });
  if (L.length > 600) L.splice(0, L.length - 600);
  save();
}
function exResume(id, step, k) {
  const e = EX.find(x => x.id === id); if (!e) return;
  if (k != null && k !== '' && e.keyed) { exStat(id).key = +k; save(); }
  exOpen(id, step == null || step === '' ? undefined : +step);
}
function resAttr(x) { return `data-res="${x.id}" data-step="${x.s}" data-key="${x.k == null ? '' : x.k}"`; }
function runLine(x, e) { return [e.keyed && x.k != null ? keyName(x.k, e) : '', x.b ? x.b + ' bpm' : ''].filter(Boolean).join(' · '); }
function recentRuns(n) {
  const seen = new Set(), out = [];
  for (let i = S.exlog.length - 1; i >= 0 && out.length < n; i--) { const x = S.exlog[i], e = EX.find(q => q.id === x.id); if (!e || exSkipped(e.id) || !e.steps[x.s]) continue; const k = x.id + ':' + x.s; if (seen.has(k)) continue; seen.add(k); out.push({ x, e }); }
  return out;
}
function rcard(x, e) { return `<button class="rcard" type="button" ${resAttr(x)}><b>${esc(e.title)}</b><span class="small">Step ${x.s + 1}: ${esc(e.steps[x.s].n)}</span><span class="small muted">${esc(runLine(x, e))}${runLine(x, e) ? ' · ' : ''}<span class="rchip ${x.r}">${RLAB[x.r]}</span> · ${ago(x.t)}</span><span class="go">Resume →</span></button>`; }
function renderExRecent() {
  const rec = recentRuns(4), favs = S.exfav.map(id => EX.find(e => e.id === id)).filter(e => e && !exSkipped(e.id));
  let h = '';
  if (rec.length) h += `<div class="stack" style="gap:8px"><span class="label">Pick up where you left off</span><div class="rstrip">${rec.map(({ x, e }) => rcard(x, e)).join('')}</div></div>`;
  if (favs.length) h += `<div class="stack" style="gap:8px"><span class="label">Favorites</span><div class="rstrip">${favs.map(e => { const ns = nextStep(e), st = exStat(e.id); return `<button class="rcard" type="button" data-ex="${e.id}"><b>★ ${esc(e.title)}</b><span class="small">Step ${ns + 1}: ${esc(e.steps[ns].n)}</span><span class="small muted">${e.keyed ? esc(keyName(st.key != null ? st.key : e.key0, e)) + ' · ' : ''}${st.bpm[ns] || e.steps[ns].bpm} bpm</span><span class="go">Open →</span></button>`; }).join('')}</div></div>`;
  $('#exRecent').innerHTML = h;
  const days = new Set(S.exlog.map(x => dayKey(new Date(x.t))));
  $('#exHistSum').textContent = `Run history: ${S.exlog.length} run${S.exlog.length === 1 ? '' : 's'} over ${days.size} day${days.size === 1 ? '' : 's'} →`; $('#exHistSum').parentElement.hidden = !S.exlog.length;
}
function renderExHist() {
  const f = exSkipped(S.ui.histFilter) ? '' : S.ui.histFilter || '', L = S.exlog.filter(x => !exSkipped(x.id) && (!f || x.id === f) && EX.some(e => e.id === x.id));
  const ids = [...new Set(S.exlog.map(x => x.id))].map(id => EX.find(e => e.id === id)).filter(e => e && !exSkipped(e.id));
  let h = `<label class="f" style="flex-direction:row;align-items:center;gap:8px;max-width:420px"><span>Show</span><select id="exHistFilter"><option value="">All exercises</option>${ids.map(e => `<option value="${e.id}" ${f === e.id ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</select></label>`;
  if (!L.length) { $('#exHist').innerHTML = h + '<p class="small muted">Nothing yet. Every run you play or rate is saved here with its step, key and tempo, so you can jump straight back to it.</p>'; return; }
  const groups = new Map();
  for (let i = L.length - 1; i >= 0; i--) { const d = dayKey(new Date(L[i].t)); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(L[i]); }
  let n = 0;
  for (const [d, rows] of groups) {
    if (n++ >= 45) break;
    const dd = dayDiff(d, dayKey()), lbl = dd === 0 ? 'Today' : dd === 1 ? 'Yesterday' : new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    const clean = rows.filter(x => x.r === 'clean').length, exs = new Set(rows.map(x => x.id)).size;
    h += `<div class="stack" style="gap:2px"><div class="hday"><b>${lbl}</b><span class="small muted">${rows.length} run${rows.length > 1 ? 's' : ''} · ${exs} exercise${exs > 1 ? 's' : ''}${clean ? ` · ${clean} clean` : ''}</span></div>` +
      rows.map(x => { const e = EX.find(q => q.id === x.id), st = e.steps[x.s]; return `<button class="hrow" type="button" ${resAttr(x)} title="Resume this step"><span class="t">${new Date(x.t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span><span class="m"><div><b>${esc(e.title)}</b></div><div class="small muted">Step ${x.s + 1}${st ? ': ' + esc(st.n) : ''}${runLine(x, e) ? ' · ' + esc(runLine(x, e)) : ''}</div></span><span class="rchip ${x.r}">${RLAB[x.r]}</span></button>`; }).join('') + '</div>';
  }
  $('#exHist').innerHTML = h;
}
function setExView(v) {
  S.ui.exview = 'lib';
  $$('#exView button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === 'lib'));
  $('#exList').hidden = false; $('#exRecent').hidden = false;
  renderExRecent();
}
function spark(vals, rs, goal) {
  if (!vals.length) return '<svg width="120" height="26"></svg>';
  const W = 120, H = 26, mx = Math.max(goal, ...vals), mn = Math.min(...vals, goal) - 5, x = i => vals.length === 1 ? W / 2 : 4 + i * (W - 8) / (vals.length - 1), y = v => H - 4 - (v - mn) / (mx - mn || 1) * (H - 8);
  const col = { clean: 'var(--good)', almost: 'var(--warn)', messy: 'var(--bad)', played: 'var(--muted)' };
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tempo over the last ${vals.length} runs"><line x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}" stroke="var(--accent)" stroke-dasharray="3 3" stroke-width="1"/><polyline fill="none" stroke="var(--muted)" stroke-width="1.5" points="${vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>${vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="2.6" fill="${col[rs[i]]}"/>`).join('')}</svg>`;
}
function renderExHistPanel() {
  const e = P.ex; if (!e) return; const st = exStat(e.id), L = S.exlog.filter(x => x.id === e.id);
  $('#pFav').setAttribute('aria-pressed', S.exfav.includes(e.id)); $('#pFav').textContent = S.exfav.includes(e.id) ? '★ Favorite' : '☆ Favorite';
  $('#pHistSum').textContent = L.length ? `${L.length} run${L.length > 1 ? 's' : ''} · last ${ago(L[L.length - 1].t)}` : 'no runs yet';
  $('#pHistWrap').open = S.ui.histOpen === true && L.length > 0;
  $('#pHist').innerHTML = e.steps.map((sd, i) => {
    const R = L.filter(x => x.s === i), last = R[R.length - 1], tail = R.filter(x => x.b).slice(-14);
    const keys = [...new Set(R.filter(x => x.k != null).map(x => x.k))];
    return `<div class="psrow"><div style="min-width:0"><div><b>${st.done[i] ? '✓ ' : ''}Step ${i + 1}</b> <span class="small">${esc(sd.n)}</span></div><div class="small muted">${last ? `${ago(last.t)} · ${R.length} run${R.length > 1 ? 's' : ''}${st.best[i] ? ` · best ${st.best[i]} bpm` : ''}${e.keyed && keys.length ? ` · ${keys.length} key${keys.length > 1 ? 's' : ''}` : ''}` : 'not played yet'}</div></div>${spark(tail.map(x => x.b), tail.map(x => x.r), sd.goal)}<button class="btn" type="button" data-gostep="${i}" ${i === P.step ? 'disabled' : ''}>${i === P.step ? 'Here' : 'Go'}</button></div>`;
  }).join('');
}
function renderExLib() {
  setExView(S.ui.exview || 'lib');
  const query = S.ui.exQuery.toLowerCase().trim();
  if ($('#exSearch').value !== S.ui.exQuery) $('#exSearch').value = S.ui.exQuery;
  $('#exRecent').hidden = !!query;
  const hit = e => !query || [e.title, e.about, e.cat, ...e.steps.map(s=>s.n), isEss(e.id) ? 'featured study ' + ESSENTIALS[ESS_IX[e.id]].why : ''].join(' ').toLowerCase().includes(query);
  const cats = skip => [...new Set(EX.map(e=>e.cat))].map(cat => {
    const items = EX.filter(e => e.cat === cat && !exSkipped(e.id) && hit(e) && !(skip && isEss(e.id))).sort((a, b) => isEss(b.id) - isEss(a.id)); if (!items.length) return '';
    return `<div class="stack" style="gap:8px"><span class="label">${esc(cat)}</span><div class="excards">${items.map(exCard).join('')}</div></div>`;
  }).join('');
  if (!query) {
    const ess = essList(), done = ess.filter(x => exComplete(x.e)).length, rest = EX.filter(e => !exSkipped(e.id) && !isEss(e.id)).length;
    $('#exList').innerHTML = `<div class="stack" style="gap:8px"><div class="row" style="justify-content:space-between;align-items:baseline"><span class="label">Fretboard fluency</span><span class="small muted">${done} of ${ess.length} complete</span></div><p class="small muted" style="margin:0">Choose a riff, chord part or lead line. Each has three versions. Use Learn to hear them before you play.</p><div class="excards">${ess.map(x => exCard(x.e)).join('')}</div></div>` +
      `<details class="more" id="exMore"${S.ui.exMore ? ' open' : ''}><summary>All studies &amp; foundations (${rest})</summary><div class="stack" style="gap:18px;margin-top:14px">${cats(true)}</div></details>`;
    return;
  }
  $('#exList').innerHTML = cats(false) || '<div class="vo-empty"><h3>No matching exercises</h3><p class="small muted">Try a sound or skill such as Lydian, inner voice, motif or legato.</p><button class="btn" id="exClearSearch" type="button">Clear search</button></div>';
}
function exCard(e) {
  if (exSkipped(e.id)) return '';
  {
      const st = exStat(e.id), done = e.steps.filter((_, i) => st.done[i]).length, ns = nextStep(e), bests = Object.values(st.best), best = bests.length ? Math.max(...bests) : 0;
      const lr = S.exlog.findLast ? S.exlog.findLast(x => x.id === e.id) : [...S.exlog].reverse().find(x => x.id === e.id);
      const ess = isEss(e.id) ? ESSENTIALS[ESS_IX[e.id]] : null;
      return `<button class="excard${ess ? ' isess' : ''}" type="button" data-ex="${e.id}"><span class="exrow"><b>${esc(e.title)}</b><span class="small muted">${esc(e.lvl)}${e.keyed && !/any key/.test(e.lvl) ? ' · any key' : ''}</span></span>${ess ? `<span class="small"><span class="tag ess">Study ${ESS_IX[e.id] + 1}</span>${esc(ess.why)}</span>` : `<span class="small muted">${esc(e.about)}</span>`}<span class="prog" aria-hidden="true"><i style="width:${Math.round(done / e.steps.length * 100)}%"></i></span><span class="small">${done === e.steps.length ? 'All steps done. Keep it warm.' : `Step ${ns + 1} of ${e.steps.length}: ${esc(e.steps[ns].n)}`}${best ? ` · best ${best} bpm` : ''}${lr ? ` · ${ago(lr.t)}` : ''}</span></button>`;
  }
}
function renderExTransport() {
  const b = $('#pPlay'); if (!b) return;
  b.textContent = P.running ? 'Pause' : P.viewPos >= exBounds()[1] ? 'Play again' : P.viewPos > exBounds()[0] ? 'Resume' : 'Play';
  $('#pListen').textContent = P.running && P.preview ? 'Pause' : 'Listen first';
  $('#pRestart').title=P.range?'Return to the beginning of the selection':'Return to the beginning of this step';
  $('#pFingers').checked = !!S.ui.exopts.fingers;
  const study=P.ex&&isEss(P.ex.id),hidden=P.recall&&!P.preview;
  $('#pHarmonyChip').hidden=$('#pRecallChip').hidden=!study;
  $('#pHarmony').checked=S.ui.exopts.backing;
  $('#pRecall').checked=!!P.recall;
  $('#pRecallHint').hidden=!hidden;
  $('#pBoard').parentElement.hidden=!!hidden;
  $('#pFingers').disabled=!!hidden;
  const fingerless=study&&!P.ev.some(hit=>hit.n.some(n=>n.fg));
  $('#pFingers').parentElement.hidden=!!fingerless;
  $('#pGuide').disabled=!!(P.click||P.recall);
  $('#pGuide').checked=!P.recall&&S.ui.exopts.guide;
  $('#pFingerHint').hidden = hidden || fingerless || !S.ui.exopts.fingers;
  $('#pFingerHint').innerHTML = P.ev.some(e => e.n.some(n => n.fg)) ? fingerLegend() + '<span class="finger-reading">Small numbers = fingers · large tab numbers = frets</span>' : 'No finger suggestions for this step. Tab numbers show frets.';
  if(P.ex&&!P.running)exDraw(P.viewPos);
  renderMini();
}
function renderExMeta() {
  if (!P.ex) return;
  const sd = P.ex.steps[P.step], st = exStat(P.ex.id);
  $('#pBpm').textContent = P.bpm; $('#pGoal').textContent = sd.goal; const cg = !!((st.goal || {})[P.step]); $('#pGoal').classList.toggle('custom', cg); $('#pGoal').title = cg ? `Your goal (default ${sd.goal0}). Tap to change.` : 'Tap to change the goal tempo';
  const best = st.best[P.step];
  $('#pBest').textContent = best ? `Best clean run on this step: ${best} bpm` : 'No clean runs logged on this step yet.';
  $('#pTempoBar').style.width = Math.min(100, Math.round(P.bpm / sd.goal * 100)) + '%'; $('#pTempoBar').parentElement.classList.toggle('over', P.bpm > sd.goal);
  $('#pOver').textContent = P.bpm > sd.goal ? ` · +${P.bpm - sd.goal} over` : '';
  const free = sd.observe || sd.create;
  $('#pGoal').parentElement.hidden = !!free; $('#pTempoBar').parentElement.hidden = !!free;
  if (free) $('#pBest').textContent = st.done[P.step] ? sd.observe ? 'Sound explored' : 'A riff worth keeping' : 'Use a comfortable tempo';
  if(!P.running)exUpcoming(P.viewPos,exForecast());
  renderMini();
}
function renderExSteps() {
  const e = P.ex, st = exStat(e.id), next = nextStep(e), names = ['Hear', 'Practice', 'Variation', 'Your riff'];
  $('#pSteps').innerHTML = e.steps.map((step, i) => `<button type="button" data-step="${i}" title="${esc(step.n)}" aria-label="Step ${i + 1}: ${esc(step.n)}" aria-pressed="${i === P.step}" class="${st.done[i] ? 'done' : ''} ${i === next && !st.done[i] ? 'next' : ''}">${st.done[i] ? '✓' : i + 1}<span>${esc(e.voicing ? names[i] : step.n)}</span></button>`).join('');
}
function layoutNeckPlayer(study){
  const player=$('#exPlayer');
  if(player.classList.contains('neck-player')===study)return;
  player.classList.toggle('neck-player',study);
  $('#neckTitle').hidden=!study;
  if(study){
    $('#neckTitle').append($('#pTitle'),$('#pKeyRow'));
    $('.tab-bar-nav').append($('#pHarmonyChip'),$('#pRecallChip'));
    $('.tab-selection').after($('#pCtl'));
  }else{
    $('#neckTitle').after($('#pTitle'));
    $('#pSteps').before($('#pKeyRow'));
    $('#pRecallHint').before($('#pCtl'));
    $('#pGuideChip').after($('#pHarmonyChip'));
    $('#pLab').after($('#pRecallChip'));
  }
}
function renderExPlayer() {
  const e = P.ex; if (!e) return; const st = exStat(e.id), sd = e.steps[P.step];
  layoutNeckPlayer(isEss(e.id));
  $('#pCat').textContent = `${isEss(e.id) ? `Study ${ESS_IX[e.id] + 1} of ${ESSENTIALS.length} · ` : ''}${e.cat} · ${e.lvl}`;
  $('#pSkip').setAttribute('aria-pressed',exSkipped(e.id)); $('#pSkip').textContent = 'Too easy — skip';
  $('#pTitle').textContent = e.title; $('#pAbout').textContent = e.about;
  const focused = S.ui.focusEx === e.id; $('#pFocusPick').classList.add('focus-choice'); $('#pFocusPick').setAttribute('aria-pressed', focused); $('#pFocusPick').textContent = focused ? '✓ Current focus' : 'Make my focus';
  renderExSteps();
  if(isEss(e.id)){
    const strip=$('#pSteps'),current=strip.querySelector('[aria-pressed=true]');
    strip.scrollLeft=current.offsetLeft-strip.firstElementChild.offsetLeft-(strip.clientWidth-current.offsetWidth)/2;
  }
  $('#pStepName').textContent = `Step ${P.step + 1}: ${sd.n}.`; $('#pStepDesc').textContent = sd.d + (sd.swing ? ' Swing feel.' : '') + (sd.click ? ' Only the click plays here, so you keep the time; Listen first plays the notes once.' : '');
  $('#pClean').textContent = sd.observe ? 'Heard it' : sd.create ? 'Good take' : 'Clean';
  $('#pCriteriaTitle').textContent = sd.observe ? 'What to listen for' : sd.create ? 'What makes a good take?' : 'What counts as clean?';
  $('#pNextStep').hidden = !(st.done[P.step] && P.step < e.steps.length - 1);
  $('#pCrit').textContent = sd.criteria || (sd.observe ? 'Listen to each note and the whole chord. Mark Heard it when you can recognize the sound.' : sd.create ? 'Keep the pulse, use the shapes deliberately, and play your phrase twice without stopping. Mark Good take when both passes are clear and steady.' : 'Clean: keep going with clear notes and a steady pulse. Almost: a few notes or changes need work. Messy: stopped or lost the beat. Two clean runs suggest a higher tempo.');
  $('#pLadder').disabled = !!(sd.observe || sd.create);
  $('#pTip').textContent = e.tip;
  const fresh = !st.done[P.step] && !st.bpm[P.step] && !sd.create, rv = exRevOf(e, P.step), due = rv && rv.due <= dayKey() && (st.rated || {})[P.step] !== dayKey();
  $('#pFocus').innerHTML = due ? `<span class="pnew"><b>Review, cold:</b> play it once before warming up and rate that first run honestly. That's the real test of what stuck.</span>`
    : fresh ? `<span class="pnew"><b>New step:</b> press Listen first to hear and watch one pass, then play along.</span>`
    : `<b>Listen for</b> ${esc(focusCue(e, sd))}`;
  exSelectionInfo(); renderExHistPanel(); $('#pGoalEd').hidden = true;
  const un = EX_UNIT[e.id] && UNITS.find(x => x.id === EX_UNIT[e.id]);
  $('#pLesson').innerHTML = un ? `<span class="lessonlink">Concept behind this: <button class="btn" type="button" data-openunit="${un.id}">Unit ${UNITS.indexOf(un) + 1} · ${esc(un.title)}</button></span>` : '';
  const o = S.ui.exopts;
  $('#pLoop').checked = o.loop; $('#pCount').checked = o.count; $('#pGuide').checked = o.guide; $('#pClick').checked = o.click; $('#pLadder').checked = o.ladder;
  $('#pLab').value = P.labels; $$('#pLabSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === P.labels)); renderExKey();
  const selfTime = !!P.click; $('#pGuide').disabled = selfTime; $('#pGuideChip').title = selfTime ? 'Notes stay silent in this step so you keep the time. Listen first plays them once.' : '';
  renderExMeta(); renderExTransport();
  practiceRemember(); renderPracticePlaces();
  requestAnimationFrame(() => { const pos = exPos(), idx = P.running ? evIndexAt(pos) : P.cursor; exColors(true); exDraw(pos); exBoard(idx); exStatus(pos, true); });
}
function renderExKey() {
  const e = P.ex, row = $('#pKeyRow'); if (!e) return;
  row.hidden = !e.keyed; $('#pKeyCycleChip').hidden = !e.keyed; if (!e.keyed) return;
  $('#pKey').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(pc => `<option value="${pc}">${esc(keyName(pc))}</option>`).join('');
  $('#pKey').value = exKey(); $('#pKeyCycle').checked = !!S.ui.exopts.keycycle; $('#pKeyCycle').disabled = !!(e.steps[P.step].observe || e.steps[P.step].create);
}
function renderExercises() { if (P.ex && P.host === 'exercises' && !$('#exPlayer').hidden) renderExPlayer(); else { $('#exLib').hidden = false; renderExLib(); } }
function exFeedback(kind) {
  if (!P.ex) return;
  const sd = P.ex.steps[P.step], st = exStat(P.ex.id), was = P.bpm, i = P.step, t = dayKey();
  st.streak = st.streak || {}; st.rated = st.rated || {};
  if (P.range) {
    if (kind === 'clean') { P.spotClean = (P.spotClean || 0) + 1; if (P.spotClean >= 3) toast('Try it in context: press Esc to clear the selection.'); else { exReanchor(Math.min(260,was+4)); toast(`Clean (${P.spotClean} of 3). Up to ${P.bpm} bpm.`); } }
    else if (kind === 'messy') { P.spotClean = 0; exReanchor(Math.max(40, Math.round(was * 0.9))); toast(`Slowed to ${P.bpm} bpm. Slow enough that it comes out right.`); }
    else { P.spotClean = 0; toast('Stay at this tempo until it comes out clean.'); }
    return;
  }
  logRun(kind, was);
  if (sd.observe || sd.create) {
    if (kind === 'clean') { st.done[i] = true; st.last = t; save(); if (i < P.ex.steps.length - 1) $('#pNextStep').hidden = false; toast(sd.create ? 'A riff worth keeping. Try it again another day.' : 'Sound explored. Next, compare the shapes at a comfortable tempo.'); }
    else toast('Take your time. Listen again or simplify the idea.');
    renderExPlayer(); return;
  }
  const rv = exRevOf(P.ex, i), due = rv && rv.due <= t && st.rated[i] !== t, review = due && P.reviewCold;
  if (due && !review) rv.due = dayAdd(1);
  st.rated[i] = t;
  if (review) {
    if (kind === 'clean') { rv.k = Math.min(REV_IV.length - 1, (rv.k || 0) + 1); rv.due = dayAdd(REV_IV[rv.k]); toast(`Clean on a cold run. It stuck. Next check in ${REV_IV[rv.k]} days.`); }
    else if (kind === 'almost') { rv.due = dayAdd(1); toast('Close. Warm it up now; it comes back tomorrow.'); }
    else { rv.k = 0; rv.due = dayAdd(1); exReanchor(Math.max(40, Math.round(was * 0.9))); toast(`Some of it faded since last time, which is normal. Slowed to ${P.bpm} bpm; it comes back tomorrow.`); }
  } else if (kind === 'clean') {
    st.best[i] = Math.max(st.best[i] || 0, was);
    const n = st.streak[i] = (st.streak[i] || 0) + 1, last = i === P.ex.steps.length - 1;
    if (was >= sd.goal) {
      if (st.done[i]) { if (n >= 2) { const nb = Math.min(260, was + 5); st.streak[i] = 0; exReanchor(nb); toast(`Two clean runs in a row at ${was}. Pushing past the goal: ${nb} bpm.`); } else toast(`Clean at ${was} bpm. One more clean run in a row and the tempo goes up again.`); if (!last) $('#pNextStep').hidden = false; }
      else if (n >= 2) {
        st.done[i] = true; st.streak[i] = 0; st.rev = st.rev || {}; st.rev[i] = { k: 0, due: dayAdd(1) };
        if (!last) { toast(`Step ${i + 1} locked in. Step ${i + 2} is next, or keep going here: two more clean runs push it past the goal.`); $('#pNextStep').hidden = false; }
        else toast(exComplete(P.ex)?'Study complete. Try another key or choose your next study.':'Part complete. Try an unfinished part next.');
      } else toast('Clean at goal tempo. One more clean run in a row locks it in.');
    } else if (n >= 2) { const nb = Math.min(sd.goal, was + 5); st.streak[i] = 0; exReanchor(nb); toast(`Two clean runs in a row at ${was}. Moving up to ${nb} bpm.`); }
    else toast(`Clean at ${was} bpm. One more clean run in a row and the tempo goes up.`);
  } else if (kind === 'messy') { st.streak[i] = 0; const nb = Math.max(40, Math.min(was - 5, Math.round(was * 0.9))); exReanchor(nb); toast(`Slowed to ${nb} bpm. If one spot keeps breaking, drag over those notes to practice a selection.`); }
  else { st.streak[i] = 0; toast(`Stay at ${was} bpm. Aim for two clean runs in a row.`); }
  st.bpm[i] = P.bpm; st.last = t; save(); renderExMeta(); renderExHistPanel();
  renderExSteps();
  if (review || kind === 'clean') { const e = P.ex; requestAnimationFrame(() => { if (P.ex === e) { const f = $('#pFocus'); if (f.querySelector('.pnew')) renderExPlayerFocus(); } }); }
}
function renderExPlayerFocus() { const e = P.ex, sd = e.steps[P.step]; $('#pFocus').innerHTML = `<b>Listen for</b> ${esc(focusCue(e, sd))}`; }
function renderDue() {
  const ex = exDueList(), lu = lnDue();
  let h = '';
  if (lu.length) h += `<div class="duecard"><div><b>Mixed review</b><div class="small muted">${lu.length} unit${lu.length > 1 ? 's' : ''} due: ${esc(lu.map(u => u.title).join(', '))}</div></div><button class="btn primary" type="button" data-review="1">Start review</button></div>`;
  if (ex.length) h += `<div class="duecard"><div><b>Cold checks</b><div class="small muted">${ex.length} finished step${ex.length > 1 ? 's' : ''} due: ${esc(ex.slice(0, 3).map(x => `${x.e.title} step ${x.i + 1}`).join(', '))}${ex.length > 3 ? '…' : ''}</div></div><button class="btn" type="button" data-cold="0">Start</button></div>`;
  $('#dueBox').innerHTML = h ? '<div class="hr"></div><h3>Due for review</h3>' + h : '';
}
function renderUpNext() {
  const ess = essList(), essOpen = ess.filter(x => !exComplete(x.e) && !exSkipped(x.id)).map(x => ({ e: x.e }));
  const others = EX.map(e => ({ e, st: exStat(e.id) })).filter(x => !isEss(x.e.id) && !exSkipped(x.e.id) && x.st.last && x.e.steps.some((_, i) => !x.st.done[i])).sort((a, b) => (a.st.last || '').localeCompare(b.st.last || ''));
  const current=focusEx(),list = essOpen.filter(x=>x.e!==current).slice(0,3).concat(others).slice(0,3);
  $('#upNextSum').textContent = `Featured studies: ${ess.filter(x=>exComplete(x.e)).length} complete · ${ess.length} available`;
  const rr = recentRuns(20).find(x=>!exSkipped(x.e.id)), resume = rr && Date.now() - rr.x.t < 14 * 864e5 ? `<div class="weak"><div><div style="font-weight:500">Last time: ${esc(rr.e.title)}</div><div class="small muted">Step ${rr.x.s + 1}: ${esc(rr.e.steps[rr.x.s].n)}${runLine(rr.x, rr.e) ? ' · ' + esc(runLine(rr.x, rr.e)) : ''} · ${ago(rr.x.t)}</div></div><button class="btn primary" type="button" ${resAttr(rr.x)}>Resume</button></div>` : '';
  $('#upNext').innerHTML = resume + (list.length ? list.map(({ e }) => { const ns = nextStep(e); return `<div class="weak"><div><div style="font-weight:500">${isEss(e.id) ? `<span class="tag ess">Study ${ESS_IX[e.id] + 1}</span>` : ''}${esc(e.title)}</div><div class="small muted">Step ${ns + 1}: ${esc(e.steps[ns].n)} · goal ${e.steps[ns].goal} bpm</div></div><button class="btn" type="button" data-openex="${e.id}">Practice</button></div>`; }).join('') : '<p class="small muted">Choose another part in Learn or restore a skipped study in Library.</p>');
}

/* ---------- learn path: helpers ---------- */
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
function degKind(rel) { return rel === 0 ? 'root' : (rel === 3 || rel === 4) ? 'd3' : rel === 7 ? 'd5' : (rel === 10 || rel === 11) ? 'd7' : 'note'; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function mcOpts(correct, distractors, n = 4) {
  const pool = [...new Set(distractors.filter(d => d !== correct))];
  const opts = shuffle([correct, ...shuffle(pool).slice(0, n - 1)]);
  return { options: opts, answer: opts.indexOf(correct) };
}
function rangeOf(cells, minSpan = 5) {
  const fs = cells.map(c => c.f), nz = fs.filter(f => f > 0);
  const mn = nz.length ? Math.min(...nz) : 0, mx = Math.max(0, ...fs);
  const from = (fs.includes(0) || mn <= 3) ? 0 : mn - 1;
  return { from, to: Math.min(17, Math.max(from + minSpan, mx + 1)) };
}
function degCells(key, pcs, lo, hi, strings = [0, 1, 2, 3, 4, 5], lab = 'deg') {
  const out = [];
  for (const s of strings) for (let f = lo; f <= hi; f++) { const pc = (OPEN[s] + f) % 12; if (!pcs.includes(pc)) continue; const rel = (pc - key + 12) % 12; out.push({ s, f, k: degKind(rel), l: lab === 'deg' ? IVL[rel] : lab === 'note' ? nn(pc) : '' }); }
  return out;
}
const mk = (s, f, k, l) => ({ s, f, k, l: l == null ? nn((OPEN[s] + f) % 12) : l });
function board(markers, extra = {}) { return Object.assign(rangeOf(markers), { markers }, extra); }
const LANDMARKS = [0, 5, 7, 12];
function anchorHint(s, f) {
  const L = LANDMARKS.slice().sort((a, b) => Math.abs(a - f) - Math.abs(b - f))[0], d = f - L, note = nn((OPEN[s] + f) % 12), ln = nn((OPEN[s] + L) % 12);
  if (d === 0) return `Fret ${f} on the ${SLONG[s]} string is a landmark: ${note}.`;
  return `${L === 0 ? `The open ${SLONG[s]} string is ${ln}` : `Fret ${L} on the ${SLONG[s]} string is ${ln}`}, so fret ${f} is ${Math.abs(d)} fret${Math.abs(d) > 1 ? 's' : ''} ${d > 0 ? 'higher' : 'lower'}: ${note}.`;
}
function shapeDesc(rs, rf, s, f) {
  const ds = rs - s, df = f - rf;
  const strs = ds === 0 ? 'same string' : `${ds} string${ds > 1 ? 's' : ''} up`;
  const frs = df === 0 ? 'same fret' : `${Math.abs(df)} fret${Math.abs(df) > 1 ? 's' : ''} ${df > 0 ? 'higher' : 'lower'}`;
  const bshift = rs >= 2 && s <= 1 ? ' (one extra fret because the shape crosses onto the B string)' : '';
  return `${strs}, ${frs}${bshift}`;
}
const CAGED_SHAPES = { C: { rs: 4, off: [null, 0, -1, -3, -2, -3], need: 3 }, A: { rs: 4, off: [null, 0, 2, 2, 2, 0], need: 0 }, G: { rs: 5, off: [0, -1, -3, -3, -3, 0], need: 3 }, E: { rs: 5, off: [0, 2, 2, 1, 0, 0], need: 0 }, D: { rs: 3, off: [null, null, 0, 2, 3, 2], need: 0 } };
function cagedChord(key, shape) {
  const sh = CAGED_SHAPES[shape];
  let r = ((key - OPEN[sh.rs]) % 12 + 12) % 12; if (r < sh.need) r += 12;
  let fr = sh.off.map(o => o == null ? null : r + o);
  if (Math.max(...fr.filter(x => x != null)) > 15 && Math.min(...fr.filter(x => x != null)) >= 12) fr = fr.map(x => x == null ? null : x - 12);
  return fr.map((f, i) => f == null ? null : { s: 5 - i, f }).filter(Boolean);
}
const ROOT_STR = { C: 'A string', A: 'A string', G: 'low E string', E: 'low E string', D: 'D string' };

/* ---------- learn path: question generators ---------- */
function qNameNote(strings, lo, hi, nat) {
  let s, f, pc;
  do { s = pick(strings); f = lo + rnd(hi - lo + 1); pc = pcOf(s, f); } while (nat && !NATURAL.includes(pc));
  const names = nat ? NATURAL : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const options = names.map(p => nn(p));
  return { type: 'mc', prompt: 'Name the note marked ?', board: { from: Math.min(lo, 0), to: Math.max(hi, 5), markers: [mk(s, f, 'ask', '?')] }, options, answer: names.indexOf(pc), explain: anchorHint(s, f), reveal: [mk(s, f, 'hit')], sound: [OPEN[s] + f] };
}
function qFindNote(strings, lo, hi, nat) {
  let s, f, pc;
  do { s = pick(strings); f = lo + rnd(hi - lo + 1); pc = pcOf(s, f); } while (nat && !NATURAL.includes(pc));
  const spots = []; for (let ff = lo; ff <= hi; ff++) if (pcOf(s, ff) === pc) spots.push(ff);
  return { type: 'tap', prompt: `Tap <em>${nn(pc)}</em> on the ${SLONG[s]} string`, board: { from: Math.min(lo, 0), to: Math.max(hi, 5), markers: [] }, accept: (ts, tf) => ts === s && pcOf(ts, tf) === pc, explain: anchorHint(s, spots[0]), reveal: spots.map(ff => mk(s, ff, 'hit')), sound: [OPEN[s] + spots[0]] };
}
function qEvery(pc, lo = 0, hi = 12) {
  const targets = []; for (let s = 0; s < 6; s++) for (let f = lo; f <= hi; f++) if (pcOf(s, f) === pc) targets.push([s, f]);
  return { type: 'every', prompt: `Tap every <em>${nn(pc)}</em> from fret ${lo} to ${hi}`, board: { from: lo, to: hi, markers: [] }, targets, explain: `There are ${targets.length}. Use octave shapes: two strings up and two frets higher (three when you cross onto the B string), and the 12th fret repeats the open strings.`, reveal: targets.map(([s, f]) => mk(s, f, 'hit')), sound: [OPEN[targets[0][0]] + targets[0][1]] };
}
function qOctave() {
  const s = 2 + rnd(4), f = 1 + rnd(9), pc = pcOf(s, f), up = s - 2, of = f + (s >= 4 ? 2 : 3);
  return { type: 'tap', prompt: `Tap the octave of this ${nn(pc)}, two strings higher`, board: { from: 0, to: 14, markers: [mk(s, f, 'root')] }, accept: (ts, tf) => ts === up && tf === of, explain: `From the ${SLONG[s]} string the octave is ${shapeDesc(s, f, up, of)}.`, reveal: [mk(s, f, 'root'), mk(up, of, 'hit')], sound: [OPEN[s] + f, OPEN[up] + of] };
}
const IVSEMI = { b3: 3, '3': 4, '4': 5, '5': 7, b7: 10, '8': 12, '2': 2, '6': 9, '7': 11 };
function ivTarget(rs, rf, iv) {
  const rm = OPEN[rs] + rf, tm = rm + IVSEMI[iv], c = [];
  for (let s = rs; s >= Math.max(0, rs - 2); s--) { const f = tm - OPEN[s]; if (f >= 0 && f <= 17) c.push({ s, f }); }
  c.sort((a, b) => Math.abs(a.f - rf) - Math.abs(b.f - rf));
  return c[0];
}
function qNameInterval(set) {
  const rs = 2 + rnd(4), rf = 2 + rnd(7), iv = pick(set), t = ivTarget(rs, rf, iv);
  const { options, answer } = mcOpts(iv, set);
  return { type: 'mc', prompt: 'What interval is the note marked ? above the root R?', board: { from: 0, to: 14, markers: [mk(rs, rf, 'root', 'R'), mk(t.s, t.f, 'd3', '?')] }, options, answer, explain: `${IVNAME[iv] ? IVNAME[iv][0].toUpperCase() + IVNAME[iv].slice(1) : iv} (${iv}): ${shapeDesc(rs, rf, t.s, t.f)}.`, reveal: [mk(rs, rf, 'root', 'R'), mk(t.s, t.f, 'hit', iv)], sound: [OPEN[rs] + rf, OPEN[t.s] + t.f] };
}
function qFindInterval(set) {
  const rs = 2 + rnd(4), rf = 2 + rnd(7), iv = pick(set), rm = OPEN[rs] + rf, sem = IVSEMI[iv];
  const ok = []; for (let s = 0; s < 6; s++) for (let f = Math.max(0, rf - 5); f <= rf + 5; f++) { const m = OPEN[s] + f; if (iv === '8' ? Math.abs(m - rm) === 12 : ((m - rm - sem) % 12 + 12) % 12 === 0 && !(s === rs && f === rf)) ok.push([s, f]); }
  const t = ivTarget(rs, rf, iv);
  return { type: 'tap', prompt: `Tap a <em>${iv}</em> (${IVNAME[iv]}) of the root marked R, within 5 frets`, board: { from: 0, to: 14, markers: [mk(rs, rf, 'root', 'R')] }, accept: (s, f) => ok.some(([a, b]) => a === s && b === f), explain: `The closest one is ${shapeDesc(rs, rf, t.s, t.f)}. The answer dots show every ${iv} nearby.`, reveal: [mk(rs, rf, 'root', 'R'), ...ok.map(([s, f]) => mk(s, f, 'hit', iv))], sound: [rm, OPEN[t.s] + t.f] };
}
function qCagedShape() {
  const key = rnd(12), shape = pick(['C', 'A', 'G', 'E', 'D']), cells = cagedChord(key, shape);
  const { options, answer } = mcOpts(shape, ['C', 'A', 'G', 'E', 'D'], 5);
  return { type: 'mc', prompt: 'Which CAGED shape is this chord?', board: board(cells.map(c => mk(c.s, c.f, 'note', ''))), options: options.map(o => o + ' shape'), answer, explain: `It's the ${shape} shape (${nn(key)} major). The root sits on the ${ROOT_STR[shape]}, and the grip looks like an open ${shape} chord moved up the neck.`, reveal: cells.map(c => mk(c.s, c.f, degKind((pcOf(c.s, c.f) - key + 12) % 12), IVL[(pcOf(c.s, c.f) - key + 12) % 12])), sound: cells.map(c => OPEN[c.s] + c.f).sort((a, b) => a - b), strum: true };
}
function qFindRoot() {
  const key = rnd(12), shape = pick(['C', 'A', 'G', 'E', 'D']), cells = cagedChord(key, shape);
  return { type: 'tap', prompt: `This is a major chord. Tap a root.`, board: board(cells.map(c => mk(c.s, c.f, 'note', ''))), accept: (s, f) => cells.some(c => c.s === s && c.f === f) && pcOf(s, f) === key, explain: `${shape} shape, so the main root is on the ${ROOT_STR[shape]}. The roots are ${nn(key)}, which makes this ${nn(key)} major.`, reveal: cells.map(c => mk(c.s, c.f, degKind((pcOf(c.s, c.f) - key + 12) % 12), IVL[(pcOf(c.s, c.f) - key + 12) % 12])), sound: cells.map(c => OPEN[c.s] + c.f).sort((a, b) => a - b), strum: true };
}
function qChordName() {
  const key = rnd(12), shape = pick(['E', 'A']), cells = cagedChord(key, shape), root = cells.find(c => c.s === CAGED_SHAPES[shape].rs);
  const { options, answer } = mcOpts(nn(key), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(nn));
  return { type: 'mc', prompt: `Name this ${shape}-shape major chord`, board: board(cells.map(c => mk(c.s, c.f, 'note', ''))), options: options.map(o => o + ' major'), answer, explain: `The root is on the ${ROOT_STR[shape]} at fret ${root.f}. ${anchorHint(root.s, root.f)}`, reveal: cells.map(c => mk(c.s, c.f, degKind((pcOf(c.s, c.f) - key + 12) % 12), IVL[(pcOf(c.s, c.f) - key + 12) % 12])), sound: cells.map(c => OPEN[c.s] + c.f).sort((a, b) => a - b), strum: true };
}
function qDegree(ton) {
  const key = rnd(12), scale = ton === 'min' ? MINP : MAJ, w = pick(cagedWins(key, ton)), pcs = pcsOf(key, scale);
  const cells = degCells(key, pcs, w.lo, w.hi, [0, 1, 2, 3, 4, 5], ''), pool = cells.filter(c => c.f > 0), t = pick(pool.length ? pool : cells), rel = (pcOf(t.s, t.f) - key + 12) % 12;
  const opts = scale.map(i => IVL[i]);
  return { type: 'mc', prompt: `${nn(key)} ${ton === 'min' ? 'minor pentatonic' : 'major scale'}. Which degree is the note marked ?`, board: Object.assign(rangeOf(cells), { markers: cells.map(c => c.s === t.s && c.f === t.f ? mk(c.s, c.f, 'ask', '?') : mk(c.s, c.f, pcOf(c.s, c.f) === key ? 'root' : 'note', pcOf(c.s, c.f) === key ? '1' : '')), win: [w.lo, w.hi] }), options: opts, answer: opts.indexOf(IVL[rel]), explain: `It's ${nn(pcOf(t.s, t.f))}, the ${IVL[rel]} of ${nn(key)}. Count from the nearest root marked 1.`, reveal: degCells(key, pcs, w.lo, w.hi), sound: [OPEN[t.s] + t.f] };
}
function qFindDegree(ton, degs) {
  const key = rnd(12), scale = ton === 'min' ? MINP : MAJ, w = pick(cagedWins(key, ton)), pcs = pcsOf(key, scale), d = pick(degs), pc = (key + IVSEMI[d] % 12) % 12;
  const cells = degCells(key, pcs, w.lo, w.hi, [0, 1, 2, 3, 4, 5], '');
  return { type: 'tap', prompt: `${nn(key)} ${ton === 'min' ? 'minor pentatonic' : 'major'}: tap a <em>${d}</em> inside the box`, board: Object.assign(rangeOf(cells), { markers: cells.map(c => mk(c.s, c.f, pcOf(c.s, c.f) === key ? 'root' : 'dim', pcOf(c.s, c.f) === key ? '1' : '')), win: [w.lo, w.hi] }), accept: (s, f) => f >= w.lo && f <= w.hi && pcOf(s, f) === pc, explain: `The ${d} of ${nn(key)} is ${nn(pc)}. Find it relative to the roots: ${d === 'b3' ? 'three frets above a root, or one string up and two frets lower' : d === '5' ? 'one string up and two frets higher than a root' : d === 'b7' ? 'two frets below a root, or two strings up at the same fret' : d === '3' ? 'one string up and one fret lower than a root' : d === '4' ? 'one string up at the same fret as a root' : d === '7' ? 'one fret below a root' : 'count up from the nearest root'}.`, reveal: degCells(key, pcs, w.lo, w.hi), sound: [key + 48] };
}
function qInversion() {
  const key = rnd(12), v = pick(voicings(SETS.gbe, chordPcs3(key, 0))), rel = (pcOf(2, v[0]) - key + 12) % 12;
  const ans = rel === 0 ? 'Root position' : rel === 4 ? '1st inversion' : '2nd inversion';
  const opts = ['Root position', '1st inversion', '2nd inversion'];
  const cells = v.map((f, i) => ({ s: SETS.gbe[i], f }));
  return { type: 'mc', prompt: `${nn(key)} major on the G, B and high e strings. Which inversion?`, board: board(cells.map(c => mk(c.s, c.f, 'note', ''))), options: opts, answer: opts.indexOf(ans), explain: `The lowest note (on the G string) is the ${IVL[rel] === '1' ? 'root' : IVL[rel] === '3' ? '3rd' : '5th'}, so it's ${ans.toLowerCase()}.`, reveal: cells.map(c => mk(c.s, c.f, degKind((pcOf(c.s, c.f) - key + 12) % 12), IVL[(pcOf(c.s, c.f) - key + 12) % 12])), sound: cells.map(c => OPEN[c.s] + c.f).sort((a, b) => a - b) };
}
function qTriadQuality() {
  const key = rnd(12), minor = Math.random() < 0.5, pcs = pcsOf(key, minor ? [0, 3, 7] : [0, 4, 7]);
  const set = pick([SETS.gbe, SETS.dgb]), v = pick(voicings(set, pcs)), cells = v.map((f, i) => ({ s: set[i], f }));
  const opts = ['Major', 'Minor'];
  return { type: 'mc', prompt: 'The note marked R is the root. Major or minor?', board: board(cells.map(c => pcOf(c.s, c.f) === key ? mk(c.s, c.f, 'root', 'R') : mk(c.s, c.f, 'note', ''))), options: opts, answer: minor ? 1 : 0, explain: `The 3rd is ${minor ? '3' : '4'} half steps above the root (${minor ? 'minor' : 'major'} 3rd), so this is ${nn(key)} ${minor ? 'minor' : 'major'}.`, reveal: cells.map(c => { const rel = (pcOf(c.s, c.f) - key + 12) % 12; return mk(c.s, c.f, degKind(rel), IVL[rel]); }), sound: cells.map(c => OPEN[c.s] + c.f).sort((a, b) => a - b) };
}
function qTriadRoot() {
  const key = rnd(12), set = pick([SETS.gbe, SETS.dgb]), v = pick(voicings(set, chordPcs3(key, 0))), cells = v.map((f, i) => ({ s: set[i], f }));
  return { type: 'tap', prompt: `This is ${nn(key)} major. Tap the root.`, board: board(cells.map(c => mk(c.s, c.f, 'note', ''))), accept: (s, f) => cells.some(c => c.s === s && c.f === f) && pcOf(s, f) === key, explain: `The root is ${nn(key)}. Look for the note a 4th above the 5th, or a major 3rd below the 3rd.`, reveal: cells.map(c => { const rel = (pcOf(c.s, c.f) - key + 12) % 12; return mk(c.s, c.f, degKind(rel), IVL[rel]); }), sound: cells.map(c => OPEN[c.s] + c.f).sort((a, b) => a - b) };
}
function qRelative() {
  const k = rnd(12), ans = nn((k + 3) % 12);
  const { options, answer } = mcOpts(ans, [nn((k + 7) % 12), nn((k + 5) % 12), nn((k + 9) % 12), nn((k + 2) % 12)]);
  return { type: 'mc', prompt: `${nn(k)} minor pentatonic has the same five notes as which major pentatonic?`, options: options.map(o => o + ' major'), answer, explain: `The relative major is three half steps (a minor 3rd) above the minor root: ${nn(k)} to ${ans}.` };
}
function qScaleNote() {
  const k = rnd(12), d = 1 + rnd(6), ans = nn((k + MAJ[d]) % 12);
  const { options, answer } = mcOpts(ans, MAJ.map(i => nn((k + i) % 12)).concat([nn((k + MAJ[d] + 1) % 12), nn((k + MAJ[d] + 11) % 12)]));
  return { type: 'mc', prompt: `What is the ${ORD[d]} note of ${nn(k)} major?`, options, answer, explain: `${nn(k)} major: ${MAJ.map(i => nn((k + i) % 12)).join(' ')}. The ${ORD[d]} note is ${ans}.` };
}
function qQuality() {
  const k = rnd(12), d = rnd(7), opts = ['maj7', 'm7', '7', 'm7b5'];
  return { type: 'mc', prompt: `In ${nn(k)} major, what kind of 7th chord is built on the ${ORD[d]} degree (${nn((k + MAJ[d]) % 12)})?`, options: opts, answer: opts.indexOf(QUAL7[d]), explain: `The chords of ${nn(k)} major are ${[0, 1, 2, 3, 4, 5, 6].map(i => chordName7(k, i)).join(', ')}.` };
}
function qChordIn() {
  const k = rnd(12), d = pick([1, 4, 5, 3]), rn = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii'][d], ans = chordName7(k, d);
  const { options, answer } = mcOpts(ans, [0, 1, 2, 3, 4, 5, 6].filter(i => i !== d).map(i => chordName7(k, i)));
  return { type: 'mc', prompt: `What is the ${rn} chord in ${nn(k)} major?`, options, answer, explain: `Count up the ${nn(k)} major scale to the ${ORD[d]} note (${nn((k + MAJ[d]) % 12)}). Built from the scale, it's ${ans}.` };
}
function qGuide() {
  const k = rnd(12), d = pick([1, 4, 0]), pcs = chordPcs7(k, d), name = chordName7(k, d);
  const pair = (a, b) => `${nn(pcs[a])} and ${nn(pcs[b])}`;
  const { options, answer } = mcOpts(pair(1, 3), [pair(0, 2), pair(1, 2), pair(0, 3), pair(0, 1)]);
  return { type: 'mc', prompt: `Which two notes are the guide tones (3rd and 7th) of ${name}?`, options, answer, explain: `${name} is ${pcs.map(nn).join(' ')} (1, 3, 5, 7). The 3rd and 7th are ${pair(1, 3)}. They decide the chord's quality.` };
}
const TRI_RN = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
function triName(k, d) { const r = (k + MAJ[d]) % 12; return nn(r) + (d === 6 ? '°' : [1, 2, 5].includes(d) ? 'm' : ''); }
function qChordIn3() {
  const k = pick([7, 0, 2, 9, 4, 5]), d = pick([1, 2, 3, 4, 5]), ans = triName(k, d);
  const { options, answer } = mcOpts(ans, [0, 1, 2, 3, 4, 5, 6].filter(i => i !== d).map(i => triName(k, i)).concat([nn((k + MAJ[d]) % 12) + ([1, 2, 5].includes(d) ? '' : 'm')]));
  return { type: 'mc', prompt: `What is the ${TRI_RN[d]} chord in ${nn(k)} major?`, options, answer, explain: `Count up the ${nn(k)} major scale to the ${ORD[d]} note (${nn((k + MAJ[d]) % 12)}). Using only notes from the key, that chord is ${ans}. The chords of ${nn(k)} major are ${[0, 1, 2, 3, 4, 5, 6].map(i => triName(k, i)).join(', ')}.` };
}
const PROGS = [['I–V–vi–IV', [0, 4, 5, 3]], ['vi–IV–I–V', [5, 3, 0, 4]], ['I–IV–vi–V', [0, 3, 5, 4]], ['I–iii–IV', [0, 2, 3]], ['IV–I–V–vi', [3, 0, 4, 5]]];
function qProg() {
  const k = pick([7, 0, 2, 9, 4, 5]), [rn, ds] = pick(PROGS), show = l => l.map(d => triName(k, d)).join(' – '), ans = show(ds);
  const wrong = [show(ds.map(d => (d + 1) % 7)), show(rev(ds)), show(ds.map(d => d === 5 ? 3 : d === 3 ? 5 : d)), show(ds.map(d => (d + 3) % 7))];
  const { options, answer } = mcOpts(ans, wrong);
  return { type: 'mc', prompt: `In ${nn(k)} major, ${rn} is…`, options, answer, explain: `Number the chords of ${nn(k)} major: ${[0, 1, 2, 3, 4, 5, 6].map(i => `${TRI_RN[i]} ${triName(k, i)}`).join(', ')}. So ${rn} is ${ans}.` };
}
function qBorrow() {
  const k = pick([7, 0, 2, 9, 4, 5]), t = pick([['iv', 5, 'm', 'the IV chord made minor'], ['bVII', 10, '', 'a major chord a whole step below the root'], ['bVI', 8, '', 'a major chord a major 3rd below the root']]);
  const ans = nn((k + t[1]) % 12) + t[2];
  const { options, answer } = mcOpts(ans, [nn((k + 5) % 12), nn((k + 5) % 12) + 'm', nn((k + 10) % 12), nn((k + 8) % 12), nn((k + 11) % 12) + '°', nn((k + 9) % 12) + 'm'].filter(x => x !== ans));
  return { type: 'mc', prompt: `In ${nn(k)} major, which chord is the borrowed <b>${t[0]}</b>?`, options, answer, explain: `${t[0]} is ${t[3]}: in ${nn(k)} major that's ${ans}. It comes from ${nn(k)} minor, which is why it sounds darker than the chords of the key.` };
}
const rep10 = (gens) => shuffle(gens.flatMap(([g, n]) => Array.from({ length: n }, () => g()))).slice(0, 10);

/* ---------- learn path: units ---------- */
const UNITS = [
  { id: 'u1', title: 'Notes on the low strings', sum: 'The musical alphabet, half steps and landmark frets on the low E and A strings.',
    cards: [
      { t: 'Twelve notes, then it repeats', body: ['Music uses 12 notes. Each fret raises a note by one half step, and two frets make a whole step.', 'The natural notes are A B C D E F G. Most pairs have a sharp or flat between them (A# is the same note as Bb). Two pairs don\'t: <b>E to F</b> and <b>B to C</b> are only one fret apart.', 'Know those two half steps and you can work out any fret from any note you already know.'],
        show: () => board([...Array(13).keys()].map(f => { const pc = pcOf(5, f); return mk(5, f, [4, 5, 11, 0].includes(pc) ? 'd3' : NATURAL.includes(pc) ? 'note' : 'dim'); })), legend: [['d3', 'Half-step pairs (E–F, B–C)'], ['note', 'Other natural notes'], ['dim', 'Sharps and flats']] },
      { t: 'Learn landmarks, not every fret', body: ['Counting up from the nut every time is slow. Memorize a few landmarks instead.', 'On the low E string: open E, fret 3 G, fret 5 A, fret 7 B, fret 8 C, fret 12 E. On the A string: open A, fret 3 C, fret 5 D, fret 7 E, fret 8 F, fret 12 A.', 'Frets 5, 7 and 12 sit under the fret markers, so you can see them without counting. From any landmark, count a fret or two.'],
        show: () => board([5, 4].flatMap(s => [0, 3, 5, 7, 8, 12].map(f => mk(s, f, [0, 5, 7, 12].includes(f) ? 'root' : 'note')))), legend: [['root', 'Landmarks under the fret markers'], ['note', 'Extra landmarks']] },
      { t: 'Why these two strings first', body: ['Almost every movable shape has its root on the low E or A string: barre chords, power chords and scale boxes.', 'If you can name those two strings instantly, you can play any of those shapes in any key. Here is C major as an E-shape barre (root on the low E, fret 8) and an A-shape barre (root on the A string, fret 3).'],
        show: () => board(cagedChord(0, 'E').concat(cagedChord(0, 'A')).map(c => mk(c.s, c.f, pcOf(c.s, c.f) === 0 ? 'root' : 'note', pcOf(c.s, c.f) === 0 ? 'C' : ''))), legend: [['root', 'Root (C)'], ['note', 'Other chord tones']] } ],
    quiz: () => rep10([[() => qNameNote([5, 4], 0, 12, true), 4], [() => qFindNote([5, 4], 0, 12, true), 3], [() => qNameNote([5, 4], 0, 12, false), 3]]),
    practice: [{ l: 'Fretboard trainer: find the note', d: 'Low E and A strings, natural notes.', a: () => presetFret('find', [false, false, false, false, true, true], '0-12', true) }, { l: 'Exercise: cycle of fourths on the low E', d: 'All 12 notes in time.', ex: 'cycle4', a: () => openEx('cycle4', 0) }, { l: 'Exercise: cycle of fourths on the A string', d: 'Same drill, A string.', ex: 'cycle4', a: () => openEx('cycle4', 1) }] },
  { id: 'u2', title: 'Octaves: one note, many places', sum: 'Octave shapes and the B-string shift connect every note across all six strings.',
    cards: [
      { t: 'The octave shape', body: ['From a note on the low E or A string, the same note an octave higher is <b>two strings up and two frets higher</b>. Mute the string in between and you have the classic octave shape.', 'Here: A on the low E at fret 5 and its octave on the D string at fret 7. C on the A string at fret 3 and its octave on the G string at fret 5.'],
        show: () => board([mk(5, 5, 'root'), mk(3, 7, 'root'), mk(4, 3, 'd3'), mk(2, 5, 'd3')]), legend: [['root', 'A and its octave'], ['d3', 'C and its octave']] },
      { t: 'The B-string shift', body: ['Every pair of neighboring strings is tuned a 4th apart except G to B, which is a major 3rd. So any shape that crosses onto the B string moves <b>one fret higher</b>.', 'From the D or G string, the octave is two strings up and <b>three</b> frets higher. Here: A on the D string (fret 7) to the B string (fret 10), and D on the G string (fret 7) to the high e (fret 10).'],
        show: () => board([mk(3, 7, 'root'), mk(1, 10, 'root'), mk(2, 7, 'd3'), mk(0, 10, 'd3')]), legend: [['root', 'A and its octave'], ['d3', 'D and its octave']] },
      { t: 'Chain them together', body: ['Combine octave shapes with unisons: the same pitch on the next string down is five frets higher (four when moving from the B to the G string).', 'Chained together, every note connects across the neck. Learn the low E and A strings first, then find notes on the D, G, B and high e strings by octave.', 'Here is every A from the nut to fret 15.'],
        show: () => board(allPos(9, 15).map(([s, f]) => mk(s, f, 'root'))), legend: [['root', 'Every A']] } ],
    quiz: () => rep10([[() => qEvery(pick(NATURAL)), 3], [() => qOctave(), 4], [() => qNameNote([3, 2, 1, 0], 0, 12, true), 3]]),
    practice: [{ l: 'Fretboard trainer: find them all', d: 'Every place a note lives, timed.', a: () => presetFret('all', [true, true, true, true, true, true], '0-12', false) }, { l: 'Exercise: one note, the whole neck', d: 'With octave shapes, in any key.', ex: 'notemap', a: () => openEx('notemap', 1) }, { l: 'Fretboard trainer: name the note', d: 'D, G, B and high e strings.', a: () => presetFret('name', [true, true, true, true, false, false], '0-12', true) }] },
  { id: 'u3', title: 'Intervals as shapes', sum: 'Every interval is a fixed shape, so it works from any root.',
    cards: [
      { t: 'Intervals are shapes', body: ['An interval is the distance between two notes. On guitar each interval is a fixed shape, so once you know it from one root, you know it from every root.', 'Here are the most important ones from a C on the A string (fret 3).'],
        show: () => board([mk(4, 3, 'root', 'R'), mk(4, 6, 'd3', 'b3'), mk(3, 2, 'd3', '3'), mk(3, 3, 'note', '4'), mk(3, 5, 'd5', '5'), mk(2, 3, 'd7', 'b7'), mk(2, 5, 'root', '8')]), legend: [['root', 'Root and octave'], ['d3', '3rds'], ['d5', '5th'], ['d7', 'b7'], ['note', '4th']] },
      { t: 'The shapes to know', body: ['From a root on the low E, A or D string:', '<b>Minor 3rd (b3):</b> 3 frets up on the same string. <b>Major 3rd (3):</b> next string, 1 fret lower. <b>Perfect 4th:</b> next string, same fret. <b>Perfect 5th:</b> next string, 2 frets higher (the power chord). <b>Minor 7th (b7):</b> two strings up, same fret. <b>Octave:</b> two strings up, 2 frets higher.', 'Here they are from an A on the low E string.'],
        show: () => board([mk(5, 5, 'root', 'R'), mk(5, 8, 'd3', 'b3'), mk(4, 4, 'd3', '3'), mk(4, 5, 'note', '4'), mk(4, 7, 'd5', '5'), mk(3, 5, 'd7', 'b7'), mk(3, 7, 'root', '8')]), legend: [['root', 'Root and octave'], ['d3', '3rds'], ['d5', '5th'], ['d7', 'b7'], ['note', '4th']] },
      { t: 'Watch the B string', body: ['Any shape that crosses from the G string onto the B string needs <b>one extra fret</b>.', 'From a C on the G string (fret 5), the major 3rd is on the B string at the <b>same</b> fret, not one lower. The 5th is three frets higher, not two. The octave on the high e is three frets higher.'],
        show: () => board([mk(2, 5, 'root', 'R'), mk(1, 5, 'd3', '3'), mk(1, 8, 'd5', '5'), mk(0, 8, 'root', '8')]), legend: [['root', 'Root and octave'], ['d3', 'Major 3rd'], ['d5', '5th']] } ],
    quiz: () => rep10([[() => qNameInterval(['b3', '3', '4', '5', 'b7', '8']), 6], [() => qFindInterval(['b3', '3', '5', 'b7']), 4]]),
    practice: [{ l: 'Fretboard trainer: intervals', d: 'Find any interval from a random root.', a: () => presetFret('iv', [true, true, true, true, true, true], '0-12', false) }, { l: 'Ear trainer: intervals', d: 'Hear the same intervals.', a: () => { switchTab('ear'); S.ui.emode = 'iv'; save(); renderEar(); } }] },
  { id: 'u4', title: 'The CAGED system', sum: 'Five chord shapes that tile the whole neck in every key.',
    cards: [
      { t: 'Five shapes, one chord', body: ['The common open C, A, G, E and D shapes form the CAGED framework. Move these shapes or practical fragments up the neck; open strings need a barre or a different fingering.', 'Played together, the five shapes cover the whole neck. Here is every C, E and G (the notes of C major) from the nut to fret 15, colored by role in the chord.'],
        show: () => board(degCells(0, [0, 4, 7], 0, 15)), legend: [['root', 'Root (1)'], ['d3', '3rd'], ['d5', '5th']] },
      { t: 'Find the root', body: ['Each shape is named after the open chord it comes from. The chord\'s name comes from its root.', '<b>E and G shapes:</b> root on the low E string. <b>A and C shapes:</b> root on the A string. <b>D shape:</b> root on the D string.', 'Move a shape until its root sits on the note you want. Here is the E shape as A major at the 5th fret, with roots on the low E, D and high e strings.'],
        show: () => board(cagedChord(9, 'E').map(c => { const rel = (pcOf(c.s, c.f) - 9 + 12) % 12; return mk(c.s, c.f, degKind(rel), IVL[rel]); })), legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th']] },
      { t: 'The order repeats', body: ['Moving up the neck, the shapes always follow the same order: <b>C, A, G, E, D</b>, then C again an octave higher. Start from any shape and continue the cycle.', 'Neighboring shapes share notes, so you can shift from one to the next without losing your place. The shaded area is the E shape of C major (frets 7 to 10). The D shape starts right where it ends.'],
        show: () => { const w = cagedWins(0, 'maj'); return Object.assign(board(degCells(0, [0, 4, 7], w[1].lo, w[2].hi)), { win: [w[1].lo, w[1].hi] }); }, legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th']] } ],
    quiz: () => rep10([[qCagedShape, 4], [qFindRoot, 3], [qChordName, 3]]),
    practice: [{ l: 'Exercise: CAGED arpeggios', d: 'All five shapes, any key.', ex: 'cagedarp', a: () => openEx('cagedarp') }, { l: 'Scales explorer', d: 'Step through the five positions.', a: () => switchTab('explorer') }] },
  { id: 'u5', title: 'Pentatonic boxes', sum: 'The five-note scale behind most rock and blues, and how its boxes fit CAGED.',
    cards: [
      { t: 'Five notes', body: ['Minor pentatonic uses the <b>1, b3, 4, 5 and b7</b> of the minor scale. Major pentatonic uses 1, 2, 3, 5 and 6.', 'A minor pentatonic and C major pentatonic share all five notes. Only the home note changes. That pairing is called <b>relative</b> minor and major; the relative major is three frets above the minor root.', 'Here is A minor pentatonic across the neck, colored by degree.'],
        show: () => board(degCells(9, pcsOf(9, MINP), 0, 15)), legend: [['root', 'Root'], ['d3', 'b3'], ['d5', '5th'], ['d7', 'b7'], ['note', '4th']] },
      { t: 'Five boxes, five CAGED shapes', body: ['The pentatonic boxes are the CAGED shapes with notes removed. Box 1 in A minor sits around the 5th fret, inside the G shape of C major (the same area as the A minor barre chord).', 'Learn each box by its roots first. Then link neighboring boxes the same way CAGED shapes link.'],
        show: () => { const w = cagedWins(9, 'min')[0]; return Object.assign(board(degCells(9, pcsOf(9, MINP), w.lo, w.hi)), { win: [w.lo, w.hi] }); }, legend: [['root', 'Root'], ['d3', 'b3'], ['d5', '5th'], ['d7', 'b7'], ['note', '4th']] },
      { t: 'Play the targets', body: ['The root sounds resolved. The b3 says minor. The b7 gives the bluesy pull. The 5th is strong and stable.', 'When you improvise, aim phrases at those colored notes instead of running the box up and down. Over a chord change, move your target to that chord\'s root or 3rd.'],
        show: () => { const w = cagedWins(9, 'min')[1]; return Object.assign(board(degCells(9, pcsOf(9, MINP), w.lo, w.hi)), { win: [w.lo, w.hi] }); }, legend: [['root', 'Root'], ['d3', 'b3'], ['d5', '5th'], ['d7', 'b7'], ['note', '4th']] } ],
    quiz: () => rep10([[() => qDegree('min'), 4], [() => qFindDegree('min', ['b3', '5', 'b7']), 4], [qRelative, 2]]),
    practice: [{ l: 'Exercise: all five pentatonic boxes', d: 'Linked boxes, any key.', ex: 'pentall', a: () => openEx('pentall') }, { l: 'Scales explorer: minor pentatonic', d: 'See each box with degree colors.', a: () => { S.ui.xscale = 'minPent'; S.ui.xchord = true; S.ui.xlab = 'iv'; save(); switchTab('explorer'); } }] },
  { id: 'u6', title: 'The major scale', sum: 'The formula, five positions, three-notes-per-string patterns, and the scale as a line along the strings.',
    cards: [
      { t: 'The formula', body: ['The major scale is <b>whole, whole, half, whole, whole, whole, half</b>. On one string that\'s 2, 2, 1, 2, 2, 2, 1 frets.', 'The half steps fall between degrees 3 and 4, and 7 and 1. Every other scale and mode is described by how it differs from this one.', 'Here is G major along the low E string.'],
        show: () => board(degCells(7, pcsOf(7, MAJ), 0, 15, [5])), legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th'], ['d7', '7th'], ['note', '2, 4, 6']] },
      { t: 'Five positions', body: ['Inside each CAGED shape, the major scale fits in one hand position of four or five frets.', 'Learn one position at a time by its roots. The shaded area is the E-shape position of G major (frets 2 to 5).'],
        show: () => { const w = cagedWins(7, 'maj')[1]; return Object.assign(board(degCells(7, pcsOf(7, MAJ), w.lo, w.hi)), { win: [w.lo, w.hi] }); }, legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th'], ['d7', '7th'], ['note', '2, 4, 6']] },
      { t: 'Three notes per string', body: ['Another way to arrange the same notes: exactly three on every string. These patterns climb diagonally, which makes even picking and fast legato easier.', 'There are seven, one starting on each scale degree. Here is the one starting on the root of G major.'],
        show: () => board(nps(7, MAJ, 7, [5, 4, 3, 2, 1, 0], 3).map(([s, f]) => { const rel = (pcOf(s, f) - 7 + 12) % 12; return mk(s, f, degKind(rel), IVL[rel]); })), legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th'], ['d7', '7th'], ['note', '2, 4, 6']] },
      { t: 'Lines, not just boxes', body: ['Boxes keep your hand in one place. Riffs and melodies often run along one or two strings instead, sliding between positions.', 'Here is G major across the whole neck on the G and B strings. Follow it up one string and you can link all five positions. The same pairs of strings carry the 3rds you\'ll play in the two-note riff exercise.'],
        show: () => board(degCells(7, pcsOf(7, MAJ), 0, 15, [2, 1])), legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th'], ['d7', '7th'], ['note', '2, 4, 6']] } ],
    quiz: () => rep10([[() => qDegree('maj'), 4], [() => qFindDegree('maj', ['3', '4', '5', '7']), 3], [qScaleNote, 3]]),
    practice: [{ l: 'Exercise: major scale in five positions', d: 'Any key.', ex: 'majcaged', a: () => openEx('majcaged') }, { l: 'Exercise: three notes per string', d: 'Patterns, legato and sixes.', ex: 'nps3', a: () => openEx('nps3') }, { l: 'Exercise: scale sequences', d: 'Threes, fours, 3rds and 4ths.', ex: 'seqs', a: () => openEx('seqs') }, { l: 'Exercise: scales on one string', d: 'See the formula along the neck.', ex: 'onestring', a: () => openEx('onestring') }, { l: 'Exercise: 3rds and 6ths', d: 'The scale in pairs, the basis of two-note riffs.', ex: 'dstops', a: () => openEx('dstops') }] },
  { id: 'u7', title: 'Triads and inversions', sum: 'Three-note chords on each string set, and how to move between them smoothly.',
    cards: [
      { t: 'Three notes', body: ['A triad is the <b>root, 3rd and 5th</b>. Major has a major 3rd (4 half steps above the root). Minor has a minor 3rd (3 half steps). Every bigger chord is a triad with notes added.', 'Here is every G major triad on the G, B and high e strings.'],
        show: () => board(voicings(SETS.gbe, chordPcs3(7, 0)).flatMap(v => v.map((f, i) => { const s = SETS.gbe[i], rel = (pcOf(s, f) - 7 + 12) % 12; return mk(s, f, degKind(rel), IVL[rel]); }))), legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th']] },
      { t: 'Inversions', body: ['The lowest note decides the inversion. <b>Root position:</b> root on the bottom. <b>1st inversion:</b> 3rd on the bottom. <b>2nd inversion:</b> 5th on the bottom.', 'On three neighboring strings each triad has three shapes, one per inversion, and the cycle repeats every 12 frets. Here are the G major triads on the D, G and B strings. Read the label on the D string (the lowest note) of each shape to name its inversion.'],
        show: () => board(voicings(SETS.dgb, chordPcs3(7, 0)).flatMap(v => v.map((f, i) => { const s = SETS.dgb[i], rel = (pcOf(s, f) - 7 + 12) % 12; return mk(s, f, degKind(rel), IVL[rel]); }))), legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th']] },
      { t: 'Voice leading', body: ['When the chord changes, move each note to the nearest note of the next chord. With triads on one string set, a whole progression can stay inside four frets.', 'Here: G major (frets 7-8-7) moves to C major (frets 9-8-8). The G on the B string stays put; the other two notes move one or two frets.'],
        show: () => board([mk(2, 7, 'd5', 'D'), mk(1, 8, 'root', 'G'), mk(0, 7, 'd3', 'B'), mk(2, 9, 'd7', 'E'), mk(0, 8, 'd7', 'C')]), legend: [['root', 'Common tone (G)'], ['d5', 'G chord'], ['d3', 'G chord'], ['d7', 'C chord: notes that move']] } ],
    quiz: () => rep10([[qInversion, 5], [qTriadQuality, 3], [qTriadRoot, 2]]),
    practice: [{ l: 'Exercise: triad inversions', d: 'Every string set, voice-led progressions.', ex: 'triads', a: () => openEx('triads') }, { l: 'Ear trainer: chord types', d: 'Hear major vs minor.', a: () => { switchTab('ear'); S.ui.emode = 'chord'; save(); renderEar(); } }] },
  { id: 'u8', title: 'Chords in a key', sum: 'The chords of a key, the progressions songs lean on, borrowed chords, the ii–V–I and guide tones.',
    cards: [
      { t: 'Chords from the scale', body: ['Build a chord on each note of the major scale using only notes from the key and you get <b>I, ii, iii, IV, V, vi and vii°</b>. Uppercase is major, lowercase is minor.', 'In G that\'s G, Am, Bm, C, D, Em and F#°. Add one more scale note on top and I and IV become <b>maj7</b> chords, the soft, open color of emo and indie.', 'All of these chords live inside every scale position. Here is the E-shape position of G major.'],
        show: () => { const w = cagedWins(7, 'maj')[1]; return Object.assign(board(degCells(7, pcsOf(7, MAJ), w.lo, w.hi)), { win: [w.lo, w.hi] }); }, legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th'], ['d7', '7th'], ['note', '2, 4, 6']] },
      { t: 'Progressions that carry songs', body: ['A handful of progressions show up again and again: <b>I–V–vi–IV</b> (G, D, Em, C), <b>vi–IV–I–V</b> (Em, C, G, D), and the two-chord sway <b>Imaj7–IVmaj7</b> (Gmaj7, Cmaj7).', 'Because they\'re numbers, they work in any key. Here are the roots of I, V, vi and IV in G, all within reach of one hand.'],
        show: () => board([mk(5, 3, 'root', 'I'), mk(4, 5, 'd5', 'V'), mk(4, 7, 'd3', 'vi'), mk(4, 3, 'd7', 'IV')]), legend: [['root', 'I (G)'], ['d5', 'V (D)'], ['d3', 'vi (Em)'], ['d7', 'IV (C)']] },
      { t: 'Borrowed chords', body: ['Alternative, emo and shoegaze songs often borrow chords from the minor key with the same root. The three most common are <b>iv</b> (the IV chord made minor), <b>bVII</b> and <b>bVI</b>.', 'In G: Cm, F and Eb. Going from C to Cm before landing on G is the classic bittersweet move. Here are their roots next to the home chord.'],
        show: () => board([mk(5, 3, 'root', 'I'), mk(4, 3, 'd7', 'iv'), mk(5, 1, 'd5', 'bVII'), mk(4, 6, 'd3', 'bVI')]), legend: [['root', 'I (G)'], ['d7', 'iv (Cm)'], ['d5', 'bVII (F)'], ['d3', 'bVI (Eb)']] },
      { t: 'The ii–V–I', body: ['ii–V–I is the most common progression in jazz, and V to I is the strongest resolution in Western music. In C it\'s Dm7, G7, Cmaj7.', 'Here is G7, the V chord, inside the same position, colored by its own chord tones. Its 3rd (B) and 7th (F) are the tension that wants to resolve to C.'],
        show: () => { const w = cagedWins(0, 'maj')[1]; return Object.assign(board(degCells(7, pcsOf(7, [0, 4, 7, 10]), w.lo, w.hi)), { win: [w.lo, w.hi] }); }, legend: [['root', 'G (root)'], ['d3', 'B (3rd)'], ['d5', 'D (5th)'], ['d7', 'F (b7)']] },
      { t: 'Guide tones', body: ['The 3rd and 7th of each chord carry its sound. In a ii–V–I, the 7th of each chord falls a half step to the 3rd of the next.', 'In C: C (7th of Dm7) falls to B (3rd of G7), and F (7th of G7) falls to E (3rd of Cmaj7). Play only those notes and the changes are clear even without a band.'],
        show: () => board([mk(3, 10, 'd7', 'C'), mk(3, 9, 'd3', 'B'), mk(2, 10, 'd7', 'F'), mk(2, 9, 'd3', 'E')]), legend: [['d7', '7th of the chord'], ['d3', '3rd of the next chord']] } ],
    quiz: () => rep10([[qChordIn3, 2], [qProg, 2], [qBorrow, 2], [qQuality, 2], [qGuide, 2]]),
    practice: [{ l: 'Exercise: triad progressions', d: 'I–vi–IV–V and I–V–vi–IV, voice-led.', ex: 'triads', a: () => openEx('triads', 4) }, { l: 'Exercise: CAGED arpeggios with maj7', d: 'The maj7 sound in all five shapes.', ex: 'cagedarp', a: () => openEx('cagedarp', 4) }, { l: 'Exercise: diatonic 7th arpeggios', d: 'All seven chords in one position.', ex: 'dia7', a: () => openEx('dia7') }, { l: 'Exercise: ii–V–I and guide tones', d: 'Arpeggios, then the guide-tone line.', ex: 'twofive', a: () => openEx('twofive') }, { l: 'Voicings', d: 'Real riff shapes built from these chords.', a: () => switchTab('voicings') }] }
];
const EX_UNIT = { ...Object.fromEntries(NECK.map(e=>[e.id,e.unit])), nps3: 'u6', seqs: 'u6', dia7: 'u8', twofive: 'u8', sweeps: 'u7', pentall: 'u5', legato: 'u5', octaves: 'u2', majcaged: 'u6', onestring: 'u6', dstops: 'u6', cagedarp: 'u4', triads: 'u7', cycle4: 'u1', notemap: 'u2' };

/* ---------- learn path: UI ---------- */
const LN = { unit: null, card: 0, tab: 'lesson' };
const QZ = { qs: [], i: 0, score: 0, answered: false, found: null, wrong: 0, done: false };
const lBoard = makeBoard($('#lnBoard'), (s, f) => pluck(OPEN[s] + f, 0, null, 0.6, 1.3));
const qBoard = makeBoard($('#qzBoard'), (s, f) => qzTap(s, f));
function lnStat(id) { return S.learn[id] || (S.learn[id] = { card: 0, best: 0, passed: false, last: '' }); }
function lnRevOf(u) { const st = lnStat(u.id); if (!st.passed) return null; if (!st.rev) st.rev = { k: 1, due: dayAdd(1 + UNITS.indexOf(u) % 3) }; return st.rev; }
function lnDue() { const t = dayKey(); return UNITS.filter(u => { const r = lnRevOf(u); return r && r.due <= t; }).sort((a, b) => lnRevOf(a).due.localeCompare(lnRevOf(b).due)); }
function tagQ(q, u) { q._u = u.id; q.prompt = `<span class="qtag">From unit ${UNITS.indexOf(u) + 1} · ${esc(u.title)}</span>` + q.prompt; return q; }
function mixedQs(units, n) {
  const pools = units.map(u => ({ u, qs: u.quiz() })), out = [];
  for (let r = 0; out.length < n && r < 10; r++) for (const p of pools) { if (out.length >= n) break; if (p.qs[r]) out.push(tagQ(p.qs[r], p.u)); }
  return shuffle(out);
}
const REVIEW_UNIT = { id: 'review', title: 'Mixed review', sum: 'Questions from the units that are due, shuffled together. Pulling them from memory, with growing gaps between reviews, is what makes them stick.', cards: [], practice: [],
  quiz() { let us = lnDue().slice(0, 5); if (!us.length) us = UNITS.filter(u => lnStat(u.id).passed); return mixedQs(us, 10); } };
function openReview() {
  if (!UNITS.some(u => lnStat(u.id).passed)) { toast('Pass a unit check first. Reviews start the day after.'); return; }
  switchTab('learn'); LN.unit = REVIEW_UNIT; $('#lnPath').hidden = true; $('#lnUnit').hidden = false; setLnTab('quiz'); window.scrollTo({ top: 0 });
}
function renderLnReview() {
  const due = lnDue(), passed = UNITS.filter(u => lnStat(u.id).passed);
  if (!passed.length) { $('#lnReview').innerHTML = ''; return; }
  const nx = passed.map(u => ({ u, d: lnRevOf(u).due })).sort((a, b) => a.d.localeCompare(b.d))[0];
  $('#lnReview').innerHTML = due.length
    ? `<div class="duecard"><div><b>${due.length} unit${due.length > 1 ? 's' : ''} due for review</b><div class="small muted">${esc(due.map(u => u.title).join(', '))}. Ten mixed questions, about five minutes.</div></div><button class="btn primary" type="button" data-review="1">Start mixed review</button></div>`
    : `<div class="duecard"><div><b>No reviews due</b><div class="small muted">Next: ${esc(nx.u.title)} in ${Math.max(1, dayDiff(dayKey(), nx.d))} day${dayDiff(dayKey(), nx.d) > 1 ? 's' : ''}. You can still review early; it won't change the schedule.</div></div><button class="btn" type="button" data-review="1">Review now</button></div>`;
}
function nextUnit() { return UNITS.find(u => !lnStat(u.id).passed) || UNITS[UNITS.length - 1]; }
function openEx(id, step) { exOpen(id, step); }
function presetFret(mode, strings, range, nat) { const o = S.fret.opts; o.strings = strings; o.range = range; o.nat = nat; save(); switchTab('fretboard'); fSetMode(mode); }
function legendHtml(items) { const col = { root: 'var(--root)', d3: 'var(--d3)', d5: 'var(--d5)', d7: 'var(--d7)', note: 'var(--surface)', dim: 'var(--wood-2)', hit: 'var(--good)' }; return items.map(([k, t]) => `<span><i style="background:${col[k]};${k === 'note' ? 'border:1.5px solid var(--ink)' : ''}"></i>${esc(t)}</span>`).join(''); }
function renderPath() {
  renderNeckPath();
  renderLnReview();
  const nu = nextUnit();
  $('#lnUnits').innerHTML = UNITS.map((u, i) => {
    const st = lnStat(u.id), cur = u === nu && !st.passed;
    return `<li class="${st.passed ? 'done' : ''} ${cur ? 'cur' : ''}"><button type="button" class="pnode" data-unit="${u.id}"><span class="pnum">${st.passed ? '✓' : i + 1}</span><span class="ptext"><b>${esc(u.title)}</b><span class="small muted">${esc(u.sum)}</span><span class="small">${st.passed ? `Passed · best ${st.best}/10` : st.best ? `Best check ${st.best}/10 · 8 to pass` : cur ? 'Next theory unit' : `${u.cards.length} lesson cards · 10-question check`}</span></span></button></li>`;
  }).join('');
}
function openUnit(id, tab) {
  const u = UNITS.find(x => x.id === id); if (!u) return;
  const st = lnStat(id);
  stopNeckDemo(); LN.unit = u; LN.card = clamp(st.lastCard ?? st.card, 0, u.cards.length - 1); $('#lnPath').hidden = true; $('#lnUnit').hidden = false;
  setLnTab(tab || 'lesson'); window.scrollTo({ top: 0 });
}
function setLnTab(t) {
  LN.tab = t; const u = LN.unit, i = UNITS.indexOf(u);
  $('#lnUnitNo').textContent = i < 0 ? 'Spaced review' : `Unit ${i + 1} of ${UNITS.length}`;
  $('#lnTabs').hidden = i < 0; $('#lnTitle').textContent = u.title; $('#lnSum').textContent = u.sum;
  $$('#lnTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === t));
  $('#lnLesson').hidden = t !== 'lesson'; $('#lnQuiz').hidden = t !== 'quiz'; $('#lnPractice').hidden = t !== 'practice';
  if (t === 'lesson') renderCard();
  if (t === 'quiz') qzStart();
  if (t === 'practice') renderPractice();
}
function renderCard() {
  const u = LN.unit, c = u.cards[LN.card];
  $('#lnCardNo').textContent = `Lesson ${LN.card + 1} of ${u.cards.length}`;
  $('#lnDots').innerHTML = u.cards.map((_, i) => `<i class="${i === LN.card ? 'on' : i < LN.card ? 'seen' : ''}"></i>`).join('');
  $('#lnCardTitle').textContent = c.t;
  $('#lnCardBody').innerHTML = c.body.map(p => `<p>${p}</p>`).join('');
  const b = c.show(); lBoard.draw({ from: b.from, to: b.to, markers: b.markers, win: b.win || null, names: b.names });
  $('#lnLegend').innerHTML = legendHtml(c.legend || []) + '<span class="muted">Tap any dot to hear it.</span>';
  $('#lnPrev').disabled = LN.card === 0;
  $('#lnNext').textContent = LN.card === u.cards.length - 1 ? 'Take the check →' : 'Next';
  const st = lnStat(u.id); st.card = Math.max(st.card, LN.card); st.lastCard = LN.card; save();
}
function renderPractice() {
  const u = LN.unit;
  $('#lnPractice').innerHTML = `<p class="small muted">Lessons explain it, the check tests it, practice makes it automatic. Spend a few minutes on each of these, then come back to the next unit.</p>` + u.practice.map((p, i) => p.ex && exSkipped(p.ex) ? '' : `<div class="weak"><div><div style="font-weight:500">${esc(p.l)}</div><div class="small muted">${esc(p.d)}</div></div><button class="btn" type="button" data-prac="${i}">Go</button></div>`).join('');
}
function qzStart() {
  const u = LN.unit, i = UNITS.indexOf(u); QZ.res = [];
  if (i < 0) QZ.qs = u.quiz();
  else {
    QZ.qs = u.quiz(); const prev = UNITS.slice(0, i).filter(x => lnStat(x.id).passed);
    if (prev.length) { const old = mixedQs(shuffle(prev).slice(0, 2), 2); QZ.qs.splice(3, 1, old[0]); if (old[1]) QZ.qs.splice(7, 1, old[1]); }
  }
  QZ.i = 0; QZ.score = 0; QZ.done = false; qzShow();
}
function qzShow() {
  const q = QZ.qs[QZ.i]; QZ.answered = false; QZ.found = new Set(); QZ.wrong = 0;
  $('#qzQ').innerHTML = q.prompt;
  $('#qzScore').innerHTML = `<span>Question <b>${QZ.i + 1}</b> of ${QZ.qs.length}</span><span>Correct <b>${QZ.score}</b></span><span>Pass mark <b>8</b></span>`;
  $('#qzFb').innerHTML = ''; $('#qzFb').className = 'qzfb';
  $('#qzBoardWrap').hidden = !q.board;
  if (q.board) qBoard.draw({ from: q.board.from, to: q.board.to, markers: q.board.markers, win: q.board.win || null, names: q.board.names });
  $('#qzAns').innerHTML = q.type === 'mc' ? q.options.map((o, i) => `<button type="button" data-i="${i}">${esc(o)}</button>`).join('') : '';
  $('#qzHint').textContent = q.type === 'tap' ? 'Tap the fretboard.' : q.type === 'every' ? `Tap every one you can find. ${q.targets.length} to find.` : '';
  $('#qzNext').hidden = true; $('#qzSkip').hidden = false; $('#qzEndBtns').innerHTML = '';
}
function qzPlay(q) { if (!q.sound) return; ac(); const t = AU.ctx.currentTime + 0.05; if (q.strum) strum(q.sound, t, null, 0.03, 0.5, 1.5); else q.sound.forEach((m, i) => pluck(m, t + i * 0.45, null, 0.65, 1.3)); }
function qzFinish(ok, extraMarkers) {
  const q = QZ.qs[QZ.i]; QZ.answered = true; if (ok) QZ.score++; (QZ.res = QZ.res || []).push({ u: q._u, ok });
  $('#qzFb').className = 'qzfb ' + (ok ? 'ok' : 'no');
  $('#qzFb').innerHTML = `<b>${ok ? 'Correct.' : 'Not quite.'}</b> ${q.explain}`;
  if (q.board && q.reveal) qBoard.draw({ from: q.board.from, to: q.board.to, markers: q.reveal.concat(extraMarkers || []), win: q.board.win || null, names: q.board.names });
  qzPlay(q);
  $('#qzScore').innerHTML = `<span>Question <b>${QZ.i + 1}</b> of ${QZ.qs.length}</span><span>Correct <b>${QZ.score}</b></span><span>Pass mark <b>8</b></span>`;
  $('#qzNext').hidden = false; $('#qzSkip').hidden = true; $('#qzNext').textContent = QZ.i === QZ.qs.length - 1 ? 'See result' : 'Next question';
  $('#qzNext').focus();
}
function qzTap(s, f) {
  const q = QZ.qs[QZ.i]; if (!q || QZ.answered || QZ.done) { pluck(OPEN[s] + f, 0, null, 0.55, 1.1); return; }
  if (q.type === 'tap') { const ok = q.accept(s, f); qzFinish(ok, ok ? [] : [mk(s, f, 'miss')]); }
  else if (q.type === 'every') {
    pluck(OPEN[s] + f, 0, null, 0.55, 1.1);
    const k = s + ',' + f, isT = q.targets.some(([a, b]) => a === s && b === f);
    if (isT) QZ.found.add(k); else QZ.wrong++;
    const marks = [...QZ.found].map(x => { const [a, b] = x.split(',').map(Number); return mk(a, b, 'hit'); });
    if (!isT) marks.push(mk(s, f, 'miss'));
    qBoard.draw({ from: q.board.from, to: q.board.to, markers: marks, win: null });
    $('#qzHint').textContent = `${QZ.found.size} of ${q.targets.length} found${QZ.wrong ? ` · ${QZ.wrong} wrong tap${QZ.wrong > 1 ? 's' : ''}` : ''}`;
    if (QZ.found.size === q.targets.length) qzFinish(QZ.wrong <= 1, []);
  } else pluck(OPEN[s] + f, 0, null, 0.55, 1.1);
}
function qzAnswer(i) {
  const q = QZ.qs[QZ.i]; if (!q || q.type !== 'mc' || QZ.answered) return;
  const ok = i === q.answer;
  $$('#qzAns button').forEach((b, k) => { b.classList.toggle('ok', k === q.answer); b.classList.toggle('no', !ok && k === i); });
  qzFinish(ok);
}
function qzNext() { if (!QZ.answered) return; QZ.i++; if (QZ.i >= QZ.qs.length) qzEnd(); else qzShow(); }
function qzEndReview() {
  QZ.done = true; const by = {}, t = dayKey();
  QZ.res.forEach(r => { if (!r.u) return; const b = by[r.u] || (by[r.u] = { n: 0, c: 0 }); b.n++; if (r.ok) b.c++; });
  const rows = Object.entries(by).map(([id, b]) => {
    const u = UNITS.find(x => x.id === id), rv = lnRevOf(u), wasDue = rv.due <= t; let note;
    if (!wasDue) note = 'early review, schedule unchanged';
    else if (b.c === b.n) { rv.k = Math.min(REV_IV.length - 1, (rv.k || 0) + 1); rv.due = dayAdd(REV_IV[rv.k]); note = `next review in ${REV_IV[rv.k]} days`; }
    else { rv.k = 0; rv.due = dayAdd(1); note = 'back tomorrow'; }
    return `<li><b>${esc(u.title)}</b>: ${b.c} of ${b.n} · ${note}</li>`;
  });
  save();
  $('#qzQ').innerHTML = `${QZ.score} out of ${QZ.qs.length}.`;
  $('#qzScore').innerHTML = ''; $('#qzAns').innerHTML = ''; $('#qzBoardWrap').hidden = true; $('#qzHint').textContent = '';
  $('#qzFb').className = 'qzfb ' + (QZ.score >= 8 ? 'ok' : '');
  $('#qzFb').innerHTML = `Units you got fully right come back later; anything you missed comes back tomorrow. Missing a few is normal and useful: the effort of recalling is what strengthens the memory.<ul class="revres">${rows.join('')}</ul>`;
  $('#qzNext').hidden = true; $('#qzSkip').hidden = true;
  $('#qzEndBtns').innerHTML = `<button class="btn primary" type="button" data-qz="path">Back to the path</button>`;
  chime();
}
function qzEnd() {
  if (LN.unit === REVIEW_UNIT) { qzEndReview(); return; }
  QZ.done = true; const u = LN.unit, st = lnStat(u.id), pass = QZ.score >= 8, first = pass && !st.passed;
  st.best = Math.max(st.best, QZ.score); if (pass) { st.passed = true; if (first) st.rev = { k: 0, due: dayAdd(1) }; } st.last = dayKey(); save();
  const idx = UNITS.indexOf(u), nxt = UNITS[idx + 1];
  $('#qzQ').innerHTML = pass ? `${QZ.score} out of 10. Unit passed.` : `${QZ.score} out of 10. You need 8 to pass.`;
  $('#qzScore').innerHTML = ''; $('#qzAns').innerHTML = ''; $('#qzBoardWrap').hidden = true; $('#qzHint').textContent = '';
  $('#qzFb').className = 'qzfb ' + (pass ? 'ok' : '');
  $('#qzFb').innerHTML = pass ? `${first ? 'Nice work. ' : ''}Now make it automatic with the practice drills, then move on. This unit comes back tomorrow as part of a short mixed review.` : 'Reread the lesson cards for the questions you missed, then try again. New questions are generated each time.';
  $('#qzNext').hidden = true; $('#qzSkip').hidden = true;
  $('#qzEndBtns').innerHTML = `<button class="btn" type="button" data-qz="retry">Try again</button><button class="btn" type="button" data-qz="lesson">Review lesson</button><button class="btn ${pass ? '' : 'primary'}" type="button" data-qz="practice">Practice</button>${pass && nxt ? `<button class="btn primary" type="button" data-qz="next">Next unit: ${esc(nxt.title)} →</button>` : ''}`;
  if (pass) chime();
}
function renderLearn() { if (LN.unit === REVIEW_UNIT && QZ.done) { $('#lnBack').click(); return; } if (!LN.unit || $('#lnUnit').hidden) renderPath(); }
function renderContinue() {
  const u = nextUnit(), st = lnStat(u.id), i = UNITS.indexOf(u), done = UNITS.filter(x => lnStat(x.id).passed).length;
  $('#continueLearn').innerHTML = `<div class="row" style="justify-content:space-between;align-items:flex-start"><div class="stack" style="gap:2px"><span class="label">Unit ${i + 1} of ${UNITS.length} · ${done} passed</span><b>${esc(u.title)}</b><span class="small muted">${esc(u.sum)}</span></div><button class="btn primary" type="button" data-openunit="${u.id}">${st.card || st.best ? 'Continue' : 'Start'}</button></div><span class="prog" aria-hidden="true"><i style="width:${Math.round(done / UNITS.length * 100)}%"></i></span>`;
}

/* ---------- voicings: data ---------- */
const TUNE = {
  std: { name: 'Standard', m: [64, 59, 55, 50, 45, 40] },
  dropd: { name: 'Drop D', m: [64, 59, 55, 50, 45, 38] },
  facgce: { name: 'FACGCE', m: [64, 60, 55, 48, 45, 41] },
  opend: { name: 'Open D', m: [62, 57, 54, 50, 45, 38] },
  openg: { name: 'Open G', m: [62, 59, 55, 50, 43, 38] },
  dadgad: { name: 'DADGAD', m: [62, 57, 55, 50, 45, 38] }
};
const tuneNames = k => TUNE[k].m.map(x => nn(x % 12));
const tuneLowHigh = k => tuneNames(k).slice().reverse().join(' ');
const VLAB = ['1', 'b9', '9', 'b3', '3', '11', '#11', '5', 'b6', '6', 'b7', '7'];
const STYLE_NAME = { study: 'Shape study', rock: 'Rock', alt: 'Alternative', emo: 'Midwest emo', gaze: 'Shoegaze' };
const NX = null;
const VOICINGS = [
  { id: 'shape_a', family: 'foundations', style: 'study', keyed: true, tune: 'std', name: 'A-string major, minor and sus shapes', pats: ['strum', 'arp'], bpm: [50, 80],
    why: 'Keep the root on the A string. The note on the B string decides the color: 3, b3, 4 or 2. Compare one pair slowly before moving the whole family to a new root. Mute the low E; your index finger barres the top five strings.',
    ideas: ['Alternate major and minor and listen to the changing 3rd.', 'Resolve sus4 to major, keeping the other notes still.', 'Choose two shapes and write a two-bar rhythm.'],
    moves: [
      { name: 'C', quality: '', root: 0, f: [NX,3,5,5,5,3], fingers: [0,1,3,3,3,1], barre: [1,5,3] },
      { name: 'Cm', quality: 'm', root: 0, f: [NX,3,5,5,4,3], fingers: [0,1,3,4,2,1], barre: [1,5,3] },
      { name: 'Csus4', quality: 'sus4', root: 0, f: [NX,3,5,5,6,3], fingers: [0,1,3,3,4,1], barre: [1,5,3] },
      { name: 'Csus2', quality: 'sus2', root: 0, f: [NX,3,5,5,3,3], fingers: [0,1,3,4,1,1], barre: [1,5,3] } ] },
  { id: 'shape_e', family: 'foundations', style: 'study', keyed: true, tune: 'std', name: 'Low-E major and minor shapes', pats: ['strum', 'arp'], bpm: [50, 80],
    why: 'The lowest note names the chord. Major and minor differ by one fret on the G string; sus4 raises that note instead. Start with clear, slow strums and release excess pressure between attempts.',
    ideas: ['Name the root before forming the grip.', 'Compare major with minor without changing the bass.', 'Use the sus4 as a brief movement inside a major chord.'],
    moves: [
      { name: 'C', quality: '', root: 0, f: [8,10,10,9,8,8], fingers: [1,3,4,2,1,1], barre: [0,5,8] },
      { name: 'Cm', quality: 'm', root: 0, f: [8,10,10,8,8,8], fingers: [1,3,4,1,1,1], barre: [0,5,8] },
      { name: 'Csus4', quality: 'sus4', root: 0, f: [8,10,10,10,8,8], fingers: [1,3,3,3,1,1], barre: [0,5,8] },
      { name: 'C', quality: '', root: 0, f: [8,10,10,9,8,8], fingers: [1,3,4,2,1,1], barre: [0,5,8] } ] },
  { id: 'shape_triads', family: 'triads', style: 'study', keyed: true, tune: 'std', name: 'One major triad, three inversions', pats: ['arp', 'strum'], bpm: [50, 80],
    why: 'These grips all contain the same three notes: root, 3rd and 5th. Changing the lowest note changes the inversion. Find the root in each grip, then listen to the bass and top note. The triad workout connects these ideas to progressions on every string set.',
    ideas: ['Say the bass note before each grip.', 'Play a simple melody with the top notes.', 'Use the existing triad progressions to connect nearby inversions.'],
    moves: [
      { name: 'C', quality: '', root: 0, f: [NX,NX,NX,5,5,3], fingers: [0,0,0,3,4,1] },
      { name: 'C/E', quality: '', root: 0, bass: 4, f: [NX,NX,NX,9,8,8], fingers: [0,0,0,2,1,1], barre: [4,5,8] },
      { name: 'C/G', quality: '', root: 0, bass: 7, f: [NX,NX,NX,12,13,12], fingers: [0,0,0,1,2,1], barre: [3,5,12] },
      { name: 'C', quality: '', root: 0, f: [NX,NX,NX,5,5,3], fingers: [0,0,0,3,4,1] } ] },
  { id: 'shape_shells', family: 'sevenths', style: 'study', keyed: true, tune: 'std', name: 'Three-note shells on the A string', pats: ['arp', 'strum'], bpm: [50, 80],
    why: 'Root, 3rd and 7th carry the chord quality without a large grip. These shapes omit the 5th. Compare maj7, m7 and dominant 7, then replace the 7th with the 6th for a gentler color. Pick only the three sounding strings.',
    ideas: ['Listen to the 7th fall a semitone from maj7 to dominant 7.', 'Compare m7 and dominant 7: only the 3rd changes.', 'Keep one top note ringing when connecting two chords.'],
    moves: [
      { name: 'Cmaj7 (no 5th)', quality: 'maj7 (no 5th)', root: 0, f: [NX,3,2,4,NX,NX], fingers: [0,2,1,3,0,0] },
      { name: 'Cm7 (no 5th)', quality: 'm7 (no 5th)', root: 0, f: [NX,3,1,3,NX,NX], fingers: [0,2,1,3,0,0] },
      { name: 'C7 (no 5th)', quality: '7 (no 5th)', root: 0, f: [NX,3,2,3,NX,NX], fingers: [0,2,1,3,0,0] },
      { name: 'C6 (no 5th)', quality: '6 (no 5th)', root: 0, f: [NX,3,2,2,NX,NX], fingers: [0,2,1,1,0,0], barre: [2,3,2] } ] },

  { id: 'alt_emdrone', style: 'alt', tune: 'std', name: 'Two-finger shape over open strings', pats: ['chug', 'strum'], bpm: [90, 130],
    why: 'Two fretted notes on the A and D strings move while the open G, B and high E ring on top. Each move changes the chord\'s color with almost no new fingering. This open-string drone sound is all over 90s alternative rock.',
    ideas: ['Chug the open low E with palm mutes between shape changes.', 'Hold one shape for a bar, then slide into the next on beat 4 so the change lands early.', 'Pick the fretted pair, then let the open strings ring out on the "and".'],
    moves: [{ name: 'Em(add9)', root: 4, f: [0, 2, 4, 0, 0, 0] }, { name: 'Cmaj7/E', root: 0, f: [0, 3, 5, 0, 0, 0] }, { name: 'Em7(add11)', root: 4, f: [0, 5, 7, 0, 0, 0] }, { name: 'Em', root: 4, f: [0, 7, 9, 0, 0, 0] }] },
  { id: 'alt_dropd', style: 'alt', tune: 'dropd', name: 'Drop D one-finger power chords', pats: ['chug', 'strum8'], bpm: [100, 150],
    why: 'Tuning the low E down to D turns the bottom three strings into a power chord. One finger across all three plays any power chord, so riffs can jump around fast, and the open D works as a heavy drone between them.',
    ideas: ['Alternate open D chugs with one quick chord stab.', 'Return to the open D between every chord so the riff never stops sounding.', 'Moving up three frets (D to F) gives a dark, minor feel. Up five (D to G) sounds bigger and brighter.'],
    moves: [{ name: 'D5', root: 2, f: [0, 0, 0, NX, NX, NX] }, { name: 'F5', root: 5, f: [3, 3, 3, NX, NX, NX] }, { name: 'G5', root: 7, f: [5, 5, 5, NX, NX, NX] }, { name: 'C5', root: 0, f: [10, 10, 10, NX, NX, NX] }] },
  { id: 'alt_sus2', style: 'alt', tune: 'std', name: 'Sus2 chords with open strings', pats: ['strum', 'arp'], bpm: [80, 120],
    why: 'A sus2 chord swaps the 3rd for the 2nd, so it is neither major nor minor. It sounds open and unresolved, which suits big choruses and lets the same riff work under a major or minor melody.',
    ideas: ['Strum on beat 1, then pick the top two strings as a hook.', 'Keep the open D and G ringing through every change.', 'Use the same sus2 sound over a new bass note to change the mood without changing the riff.'],
    moves: [{ name: 'Csus2', root: 0, f: [NX, 3, 0, 0, 3, 3] }, { name: 'Asus2', root: 9, f: [NX, 0, 2, 2, 0, 0] }, { name: 'Gsus2', root: 7, f: [3, 0, 0, 0, 3, 3] }, { name: 'Dsus2', root: 2, f: [NX, NX, 0, 2, 3, 0] }] },
  { id: 'alt_octdrone', style: 'alt', tune: 'std', name: 'Octaves over open B and E', pats: ['drone', 'strum8'], bpm: [80, 130],
    why: 'An octave shape on the A and G strings (mute the D string with your index finger) carries the melody while the open B and high E drone on top. The open strings rub against each new octave and give every note its own chord color.',
    ideas: ['Play a simple melody in octaves; the open strings make it sound like a full band.', 'Slide into each octave from a fret below.', 'Rake across the open B and E after each octave for a ringing tail.'],
    moves: [{ name: 'E5', root: 4, f: [NX, 7, NX, 9, 0, 0] }, { name: 'D6/9 (no 3rd)', root: 2, f: [NX, 5, NX, 7, 0, 0] }, { name: 'Cmaj7', root: 0, f: [NX, 3, NX, 5, 0, 0] }, { name: 'Bsus4 (no 5th)', root: 11, f: [NX, 2, NX, 4, 0, 0] }] },
  { id: 'emo_cmaj7', style: 'emo', tune: 'std', name: 'Major 7ths with open strings', pats: ['twinkle', 'odd7'], bpm: [80, 120],
    why: 'A major 7th adds the note a half step below the root. It sounds bittersweet, happy and sad at once, which is the core of the midwest emo sound. Open strings keep ringing between chords so the arpeggios blur together.',
    ideas: ['Fingerpick: thumb on the bass, fingers on the open strings.', 'Hold each chord for a bar of continuous 8th notes and let the notes overlap.', 'Play the same pattern in 7/8 by dropping the last 8th note of each bar.'],
    moves: [{ name: 'Cmaj7', root: 0, f: [NX, 3, 2, 0, 0, 0] }, { name: 'Am7', root: 9, f: [NX, 0, 2, 0, 1, 0] }, { name: 'Fmaj7', root: 5, f: [NX, NX, 3, 2, 1, 0] }, { name: 'G6', root: 7, f: [3, 2, 0, 0, 0, 0] }] },
  { id: 'emo_moving', style: 'emo', tune: 'std', name: 'Moving shape under open B and E', pats: ['hammer', 'odd7'], bpm: [80, 120],
    why: 'Only two fingers move, on the D and G strings. The open B and high E stay put, but against each new bass note they become a new interval: the 9th of A, the 3rd and 6th of G, the 11th and b7 of F#m. That is how emo players get rich chords from tiny shapes.',
    ideas: ['Hammer onto the G-string note instead of picking it.', 'Keep the open B and E as a steady 8th-note pulse.', 'Walk the bass note down one scale step at a time.'],
    moves: [{ name: 'Aadd9', root: 9, f: [NX, NX, 7, 6, 0, 0] }, { name: 'G6', root: 7, f: [NX, NX, 5, 4, 0, 0] }, { name: 'F#m11', root: 6, f: [NX, NX, 4, 2, 0, 0] }, { name: 'E', root: 4, f: [NX, NX, 2, 1, 0, 0] }] },
  { id: 'emo_facgce', style: 'emo', tune: 'facgce', name: 'FACGCE: Fmaj9 on open strings', pats: ['twinkle', 'odd7'], bpm: [80, 120],
    why: 'In FACGCE tuning the open strings already form a lush Fmaj9 chord. Barring two strings with one finger and letting the rest ring gives a family of related chords. This tuning is closely tied to the twinkly midwest emo sound.',
    ideas: ['Start with all six open strings, then barre frets 5, 7 and 2 on the middle strings.', 'Pick in a rolling pattern: bass, middle, top, middle.', 'Add a tapped note on the high E at fret 12 for sparkle.'],
    moves: [{ name: 'Fmaj9', root: 5, f: [0, 0, 0, 0, 0, 0] }, { name: 'Fmaj7/A', root: 5, f: [NX, 0, 5, 5, 0, 0] }, { name: 'Cadd9/G', root: 0, f: [NX, NX, 7, 7, 0, 0] }, { name: 'Dm9/F', root: 2, f: [0, 0, 2, 2, 0, 0] }] },
  { id: 'gaze_bloom', style: 'gaze', tune: 'std', name: 'A drone with a sliding shape', pats: ['glide', 'strum8'], bpm: [70, 100],
    why: 'The open A string holds the bass while a two-note shape slides along the D and G strings. Every stop is a different color of A: the #11 shimmers, the 9 floats, the b7 pulls. Strum slowly with lots of reverb.',
    ideas: ['Strum once per bar and let it ring; move the shape on beat 4.', 'If your guitar has a tremolo arm, rest your hand on it and dip it gently as you strum (the "glide" sound).', 'Play a slow melody on the G string while the rest of the chord rings.'],
    moves: [{ name: 'Aadd9(#11, no 3rd)', root: 9, f: [NX, 0, 9, 8, 0, 0] }, { name: 'Aadd9', root: 9, f: [NX, 0, 7, 6, 0, 0] }, { name: 'A7sus2', root: 9, f: [NX, 0, 5, 4, 0, 0] }, { name: 'Amaj7sus2', root: 9, f: [NX, 0, 2, 1, 0, 0] }] },
  { id: 'gaze_3rds', style: 'gaze', tune: 'std', name: 'Drone 3rds over open E', pats: ['drone', 'glide'], bpm: [70, 110],
    why: 'Parallel 3rds on the G and B strings move down the E major scale while the open high E rings over everything. The drone glues the shapes into one wash of sound, the basis of a lot of shoegaze and dream-pop guitar.',
    ideas: ['Pick the 3rd shape on the beat and the open E in between.', 'Slide between shapes instead of lifting off.', 'Tremolo-pick the 3rds with lots of reverb for a wall of sound.'],
    moves: [{ name: 'E', root: 4, f: [NX, NX, NX, 9, 9, 0] }, { name: 'C#m', root: 1, f: [NX, NX, NX, 6, 5, 0] }, { name: 'Badd11', root: 11, f: [NX, NX, NX, 4, 4, 0] }, { name: 'A', root: 9, f: [NX, NX, NX, 2, 2, 0] }] },
  { id: 'gaze_opend', style: 'gaze', tune: 'opend', name: 'Open D shimmer', pats: ['glide', 'strum8'], bpm: [70, 100],
    why: 'Open D tuning (D A D F# A D) rings a full D major chord on the open strings. Fret two neighboring strings and everything else keeps droning, so even tiny shapes sound huge. Good for slow, wide, reverb-soaked parts.',
    ideas: ['Strum the open strings, then fret only the F# and A strings.', 'Keep the low D ringing as a drone under everything.', 'Use only downstrokes for a heavy, even wash.'],
    moves: [{ name: 'D', root: 2, f: [0, 0, 0, 0, 0, 0] }, { name: 'Dmaj9 (no 3rd)', root: 2, f: [0, 0, 0, 7, 7, 0] }, { name: 'D6 (no 3rd)', root: 2, f: [0, 0, 0, 5, 5, 0] }, { name: 'Dsus4(add9)', root: 2, f: [0, 0, 0, 10, 10, 0] }] },
  { id: 'gaze_unison', style: 'gaze', tune: 'std', name: 'Unison shimmer', pats: ['strum8', 'glide'], bpm: [70, 110],
    why: 'The same E on three strings (G string fret 9, B string fret 5, open high E) sounds slightly different on each. Strummed together they shimmer against each other like a 12-string. Change only the bass note to move the chord.',
    ideas: ['Strum the four strings together and let the unisons beat against each other.', 'Change only the bass note: E, A, C, D.', 'Add a slow tremolo-arm dip on every strum.'],
    moves: [{ name: 'E octaves / unisons', root: 4, f: [0, NX, NX, 9, 5, 0] }, { name: 'A5', root: 9, f: [NX, 0, NX, 9, 5, 0] }, { name: 'C(no 5th)', root: 0, f: [NX, 3, NX, 9, 5, 0] }, { name: 'Dsus2 (no 5th)', root: 2, f: [NX, NX, 0, 9, 5, 0] }] },
  { id: 'rock_power', style: 'rock', tune: 'std', name: 'Power chords with the octave', pats: ['chug', 'strum8'], bpm: [90, 140],
    why: 'Root, 5th and the root an octave up: no 3rd, so it is neither major nor minor and stays clear under heavy distortion. The same shape moves anywhere, with the root on the low E or the A string. This is the backbone of rock, punk and grunge riffs.',
    ideas: ['Palm-mute the open low E between chord hits, then let one chord ring open.', 'Slide into a shape from a fret below for attitude.', 'Drop the top octave note for a tighter, punchier sound.'],
    moves: [{ name: 'E5', root: 4, f: [0, 2, 2, NX, NX, NX] }, { name: 'G5', root: 7, f: [3, 5, 5, NX, NX, NX] }, { name: 'A5', root: 9, f: [5, 7, 7, NX, NX, NX] }, { name: 'C5', root: 0, f: [NX, 3, 5, 5, NX, NX] }] },
  { id: 'rock_anchor', style: 'rock', tune: 'std', name: 'Anchored G, Cadd9, Dsus4, Em7', pats: ['strum8', 'arp'], bpm: [80, 130],
    why: 'Your ring and pinky stay on fret 3 of the B and high E strings for all four chords; only the bass fingers move. The shared top notes ring through every change, which gives the big, full acoustic rock and Britpop sound.',
    ideas: ['Keep the two anchor fingers down the whole time and strum through.', 'Accent beats 2 and 4 with a sharper upstroke.', 'Try the order Em7, G, Dsus4, Cadd9 for a sadder version.'],
    moves: [{ name: 'G', root: 7, f: [3, 2, 0, 0, 3, 3] }, { name: 'Cadd9', root: 0, f: [NX, 3, 2, 0, 3, 3] }, { name: 'Dsus4', root: 2, f: [NX, NX, 0, 2, 3, 3] }, { name: 'Em7', root: 4, f: [0, 2, 2, 0, 3, 3] }] },
  { id: 'rock_sus', style: 'rock', tune: 'std', name: 'Sus4 moves on open A and D', pats: ['strum8', 'hammer'], bpm: [80, 130],
    why: 'Swap the 3rd for the 4th and back again, and a plain chord starts to move. A to Asus4 and D to Dsus4 is one finger lifting or dropping. Classic rock and heartland songs build whole riffs out of this.',
    ideas: ['Strum the chord, hammer the sus4 on beat 2, release it on beat 3.', 'Alternate Dsus4 and D in a quick rhythm, then land on A.', 'Mix in Asus2 (lift the B-string finger) for a third color.'],
    moves: [{ name: 'A', root: 9, f: [NX, 0, 2, 2, 2, 0] }, { name: 'Asus4', root: 9, f: [NX, 0, 2, 2, 3, 0] }, { name: 'D', root: 2, f: [NX, NX, 0, 2, 3, 2] }, { name: 'Dsus4', root: 2, f: [NX, NX, 0, 2, 3, 3] }] },
  { id: 'rock_boogie', style: 'rock', tune: 'std', name: '5–6 boogie shuffle', pats: ['boogie', 'chug'], bpm: [90, 150],
    why: 'A two-note power chord where the top note rocks up two frets, from the 5th to the 6th and back. It is the engine of early rock and roll, blues rock and a lot of boogie riffs, and it moves through a whole progression on two strings.',
    ideas: ['Play it with a swing feel: long-short, long-short.', 'Add the b7 (four frets above the root on the same string) on the last beat of the bar.', 'Palm-mute lightly and dig in harder on the 6th.'],
    moves: [{ name: 'A5', root: 9, f: [NX, 0, 2, NX, NX, NX] }, { name: 'D5', root: 2, f: [NX, NX, 0, 2, NX, NX] }, { name: 'A5', root: 9, f: [NX, 0, 2, NX, NX, NX] }, { name: 'E5', root: 4, f: [0, 2, NX, NX, NX, NX] }] },
  { id: 'rock_hendrix', style: 'rock', tune: 'std', name: 'The 7#9 "Hendrix" chord', pats: ['strum', 'chug'], bpm: [80, 130],
    why: 'A dominant 7 with both a major and a minor 3rd: the major 3rd sits in the chord and the minor 3rd (the #9) bites on top. Over an open low E it turns a power-chord riff instantly into psychedelic and funk rock.',
    ideas: ['Hit the 7#9 as short, sharp stabs and mute between them.', 'Answer it with G5 and A5 power chords.', 'Bend the top note a little for extra grit.'],
    moves: [{ name: 'E7#9', root: 4, f: [0, 7, 6, 7, 8, NX], roles: ['1','1','3','b7','#9',null] }, { name: 'G5', root: 7, f: [3, 5, 5, NX, NX, NX] }, { name: 'A5', root: 9, f: [5, 7, 7, NX, NX, NX] }, { name: 'E5', root: 4, f: [0, 2, 2, NX, NX, NX] }] },
  { id: 'rock_openg', style: 'rock', tune: 'openg', name: 'Open G, five strings', pats: ['strum8', 'hammer'], bpm: [80, 120],
    why: 'In open G the strings already ring a G chord, and one finger barred across the top four strings plays the other chords. Skip the low string and you get the classic five-string open G rhythm sound behind decades of rock riffs.',
    ideas: ['Barre fret 5 for C, then hammer the sus4 on the B string.', 'Let the open G string drone under every change.', 'Move the barre to fret 10 (F) for a bigger, darker lift.'],
    moves: [{ name: 'G', root: 7, f: [NX, 0, 0, 0, 0, 0] }, { name: 'C/G', root: 0, f: [NX, 0, 5, 5, 5, 5] }, { name: 'Gsus4', root: 7, f: [NX, 0, 0, 0, 1, 0] }, { name: 'F/G', root: 5, f: [NX, 0, 10, 10, 10, 10] }] },
  { id: 'alt_5add9', style: 'alt', tune: 'std', name: 'Power chord with the 9th', pats: ['chug', 'strum8'], bpm: [80, 130],
    why: 'Stack root, 5th and 9th on the low strings: still no 3rd, but the 9th adds a wide, unsettled color. Heavy alternative and post-hardcore riffs use it for a sound that is huge but not plain.',
    ideas: ['Alternate the add9 shape with a plain power chord on the same root.', 'Let it ring with a little feedback before you change.', 'Pick the three notes separately as a slow arpeggio.'],
    moves: [{ name: 'E5(add9)', root: 4, f: [0, 2, 4, NX, NX, NX] }, { name: 'G5(add9)', root: 7, f: [3, 5, 7, NX, NX, NX] }, { name: 'A5(add9)', root: 9, f: [5, 7, 9, NX, NX, NX] }, { name: 'C5(add9)', root: 0, f: [8, 10, 12, NX, NX, NX] }] },
  { id: 'alt_minbarre', style: 'alt', tune: 'std', name: 'Minor barre over open B and E', pats: ['strum8', 'twinkle'], bpm: [80, 130],
    why: 'Play an E-shape minor barre but leave the B and high E strings open. As the shape moves, the open strings turn into new colors: an 11th, a 9th, a 7th. One shape gives a whole indie and alternative progression.',
    ideas: ['Strum all six strings and let the open ones ring between changes.', 'Arpeggio from the low root up to the open high E.', 'Try F#m11 to Am(add9) back and forth as a verse.'],
    moves: [{ name: 'F#m11', root: 6, f: [2, 4, 4, 2, 0, 0] }, { name: 'Am(add9)', root: 9, f: [5, 7, 7, 5, 0, 0] }, { name: 'Bm(add11)', root: 11, f: [7, 9, 9, 7, 0, 0] }, { name: 'C#m7', root: 1, f: [9, 11, 11, 9, 0, 0] }] },
  { id: 'emo_maj9', style: 'emo', tune: 'std', name: 'Sliding maj9 shape', pats: ['twinkle', 'odd7'], bpm: [80, 120],
    why: 'A compact four-note maj9 shape with the root on the A string: root, 3rd, 7th and 9th, no 5th. It sounds warm and wistful, and sliding the same shape to new roots is a signature move in emo and indie.',
    ideas: ['Slide the whole shape into the next chord instead of lifting.', 'Pick it as a rolling arpeggio, low to high.', 'Drop the root and let the bass player have it.'],
    moves: [{ name: 'Cmaj9', root: 0, f: [NX, 3, 2, 4, 3, NX] }, { name: 'Dmaj9', root: 2, f: [NX, 5, 4, 6, 5, NX] }, { name: 'Bbmaj9', root: 10, f: [NX, 1, 0, 2, 1, NX] }, { name: 'Fmaj9', root: 5, f: [NX, 8, 7, 9, 8, NX] }] },
  { id: 'emo_dadgad', style: 'emo', tune: 'dadgad', name: 'DADGAD drones', pats: ['twinkle', 'hammer'], bpm: [80, 120],
    why: 'DADGAD tuning rings a Dsus4 chord when strummed open, with two D strings and two A strings humming together. Small two-finger shapes over that drone turn into lush, ringing chords, a favorite in emo and folk-influenced indie.',
    ideas: ['Keep the low D ringing under every shape.', 'Hammer onto the shape from the open strings.', 'Fingerpick: thumb on the low D, fingers on the top three strings.'],
    moves: [{ name: 'Dsus4', root: 2, f: [0, 0, 0, 0, 0, 0] }, { name: 'D', root: 2, f: [0, 0, 4, 2, 0, 0] }, { name: 'G/D', root: 7, f: [0, 2, 0, 0, 2, 0] }, { name: 'Em11/D', root: 4, f: [0, 2, 2, 0, 0, 0] }] },
  { id: 'gaze_add9', style: 'gaze', tune: 'std', name: 'Big open add9 chords', pats: ['glide', 'strum8'], bpm: [70, 110],
    why: 'Open chords with the 9th added and open strings left ringing. The 9th sits right next to the root and the 3rd, so the chord blurs into a soft cloud, especially with reverb and fuzz. Shoegaze and dream pop live on these.',
    ideas: ['Strum slowly and let every chord sustain into the next.', 'Dip the tremolo arm gently on each change.', 'Play the same progression with heavy fuzz, then clean with reverb.'],
    moves: [{ name: 'Cadd9', root: 0, f: [NX, 3, 2, 0, 3, 0] }, { name: 'Gadd9', root: 7, f: [3, NX, 0, 2, 0, 3] }, { name: 'Am(add9)', root: 9, f: [NX, 0, 2, 4, 1, 0] }, { name: 'Dadd9', root: 2, f: [NX, 5, 4, 2, 3, 0] }] }
];
const VFAMILIES = { all: 'All families', foundations: 'Movable foundations', triads: 'Triads and inversions', sevenths: 'Sevenths and shells', color: 'Sus and added-note colors', drones: 'Open-string drones', tunings: 'Alternate tunings' };
VOICINGS.forEach(v => { if (!v.family) v.family = v.tune !== 'std' ? 'tunings' : ['rock_power','rock_anchor','rock_boogie'].includes(v.id) ? 'foundations' : ['alt_sus2','rock_sus','rock_hendrix','alt_5add9','emo_maj9','gaze_add9','emo_cmaj7'].includes(v.id) ? 'color' : 'drones'; });
function vCurrent(v, key = S.ui.voKey || 0) {
  if (!v.keyed) return v;
  const shift = ((key - v.moves[0].root) % 12 + 12) % 12;
  return { ...v, moves: v.moves.map(m => {
    const delta = Math.max(...m.f.filter(f => f != null)) + shift > 20 ? shift - 12 : shift;
    return { ...m, root: (m.root + delta + 12) % 12, name: nn(m.root + delta) + m.quality + (m.bass == null ? '' : '/' + nn(m.bass + delta)), f: m.f.map(f => f == null ? null : f + delta), barre: m.barre && [m.barre[0],m.barre[1],m.barre[2] + delta] };
  }) };
}
function vKind(lab) { return lab === '1' ? 'root' : ['3','b3'].includes(lab) ? 'd3' : lab === '5' ? 'd5' : ['7','b7'].includes(lab) ? 'd7' : 'note'; }
function vNotes(move, tune) {
  const m = TUNE[tune].m, out = [];
  move.f.forEach((f, i) => { if (f == null) return; const s = 5 - i, midi = m[s] + f; out.push({ s, f, fg: move.fingers ? move.fingers[i] : 0, lab: move.roles && move.roles[i] || VLAB[((midi - move.root) % 12 + 12) % 12], midi }); });
  return out.sort((a, b) => a.midi - b.midi || b.s - a.s);
}
const cleanN = N => N.map(({ s, f, fg, lab }) => ({ s, f, fg, lab }));
const blk = (N, p, d, x) => ({ n: cleanN(N), p, d, roll: true, x: x || '' });
const one = (n, x, p) => ({ n: cleanN([n]), x: x || '', p });
function twinkleIdx(k) { return k >= 5 ? [0, 2, 1, 3, 2, 4, 3, k - 1] : k === 4 ? [0, 2, 1, 3, 0, 2, 1, 3] : k === 3 ? [0, 1, 2, 1, 0, 1, 2, 1] : [0, 1, 0, 1, 0, 1, 0, 1]; }
const VPAT = {
  arp: N => { const up = N, dn = N.slice(1, -1).reverse(), l = up.concat(dn); const out = []; for (let i = 0; i < 8; i++) out.push(one(l[i % l.length], '', i % 2 ? 'U' : 'D')); out.forEach(e => e.d = 0.5); return out; },
  twinkle: N => twinkleIdx(N.length).map((i, k) => Object.assign(one(N[Math.min(i, N.length - 1)], '', k % 2 ? 'U' : 'D'), { d: 0.5 })),
  hammer: N => {
    const fr = N.filter(n => n.f > 0), op = N.filter(n => n.f === 0);
    if (!fr.length || !op.length) return VPAT.twinkle(N);
    const tgt = fr[fr.length - 1], src = Object.assign({}, tgt, { f: Math.max(0, tgt.f - 2), lab: '' }), low = fr[0], a = op[0], z = op[op.length - 1];
    return [one(low, '', 'D'), one(src, '', 'U'), one(tgt, 'h', ''), one(a, '', 'U'), one(z, '', 'D'), one(a, '', 'U'), one(tgt, '', 'D'), one(src, 'p', '')].map(e => Object.assign(e, { d: 0.5 }));
  },
  odd7: N => twinkleIdx(N.length).slice(0, 7).map((i, k) => Object.assign(one(N[Math.min(i, N.length - 1)], '', k % 2 ? 'U' : 'D'), { d: 1 })),
  strum: N => [blk(N, 'D', 2), blk(N, 'D', 1.5), blk(N, 'U', 0.5)],
  strum8: N => Array.from({ length: 8 }, (_, k) => blk(N, k % 2 ? 'U' : 'D', 0.5)),
  glide: N => [blk(N, 'D', 2, '~'), blk(N, 'D', 1, '~'), blk(N, 'U', 1)],
  chug: N => { const L = N[0]; const C = N; return [one(L, 'PM', 'D'), one(L, 'PM', 'D'), blk(C, 'D', 0.5), one(L, 'PM', 'D'), one(L, 'PM', 'D'), blk(C, 'D', 0.5), one(L, 'PM', 'D'), blk(C, 'D', 0.5)].map(e => Object.assign(e, { d: e.d || 0.5 })); },
  boogie: N => { const lo = N.slice(0, -1), hi = N[N.length - 1], N6 = lo.concat([Object.assign({}, hi, { f: hi.f + 2, lab: '6' })]); return [N, N, N6, N6, N, N, N6, N6].map((c, k) => blk(c, 'D', 0.5, k % 2 ? 'PM' : '')); },
  drone: N => { const fr = N.filter(n => n.f > 0), op = N.filter(n => n.f === 0); if (!fr.length || !op.length) return VPAT.strum8(N); return Array.from({ length: 8 }, (_, k) => k % 2 ? blk(op, 'U', 0.5) : blk(fr, 'D', 0.5)); }
};
const PATNAME = { arp: 'arpeggio', twinkle: 'twinkly 8th-note arpeggio', hammer: 'hammer-on arpeggio', odd7: 'arpeggio in 7/8', strum: 'big strums', strum8: '8th-note strumming', glide: 'slow glide strums', chug: 'palm-muted chugs with chord stabs', drone: 'shape and drone, alternating', boogie: '5–6 boogie shuffle' };
function vMoveEvents(v, pat) { return v.moves.flatMap(mv => { const N = vNotes(mv, v.tune); return VPAT[pat](N).map(e => Object.assign(e, { chord: mv.name, grip: mv })); }); }
function vToEx(v) {
  const [b0, g0] = v.bpm, main = v.pats[0], alt = v.pats[1];
  const tuneTxt = v.tune === 'std' ? '' : ` Tuning: ${TUNE[v.tune].name} (${tuneLowHigh(v.tune)}, low to high).`;
  const step = (n, d, pat, bpm, goal) => ({ n, d: d + tuneTxt, bpm, goal, tuning: v.tune, bar: pat === 'odd7' ? 7 : 4, build: key => pad(seq(vMoveEvents(vCurrent(v, key), pat), 0.5, 'none'), pat === 'odd7' ? 7 : 4) });
  return {
    id: 'v_' + v.id, cat: 'Chord Shapes', title: v.name, keyed: v.keyed ? 'note' : undefined, key0: 0, lvl: STYLE_NAME[v.style], labels: 'chord', tuning: v.tune, voicing: v.id,
    about: v.why, tip: v.ideas.join(' '),
    steps: [
      { n: 'Hear the shape', observe: true, d: `The first shape in your chosen root, one string at a time, then strummed. Labels show each note's role in the chord.` + tuneTxt, bpm: b0, goal: g0, tuning: v.tune, bar: 4,
        build: key => { const first = vCurrent(v, key).moves[0], N = vNotes(first, v.tune); const l = N.concat(N.slice(1, -1).reverse()).map((n, i) => Object.assign(one(n, '', i % 2 ? 'U' : 'D'), { d: 0.5, chord: first.name, grip: first })); l.push(Object.assign(blk(N, 'D', 2), { chord: first.name, grip: first })); return pad(seq(l, 0.5, 'none')); } },
      step('Riff: move the shape', `Compare the four shapes with a ${PATNAME[main]}. One bar each. For movable studies, all shapes follow your chosen root.`, main, b0, g0),
      step('Variation', `The same moves as ${PATNAME[alt]}.${alt === 'odd7' ? ' The tempo counts 8th notes, grouped 2 + 2 + 3.' : ''}${alt === 'glide' ? ' The ~ mark means a gentle tremolo-arm dip while the chord rings (or a slow vibrato if your guitar has no arm).' : ''}`, alt, alt === 'odd7' ? b0 * 2 : b0, alt === 'odd7' ? g0 * 2 : g0),
      { n: 'Your riff', create: true, bpm: b0, goal: b0, tuning: v.tune, bar: 4,
        get d() { return `Make up your own riff with these shapes. Today's constraint: ${vConstraint(v)}. Each chord sounds once on beat 1 as a cue; fill the rest of the bar yourself. Play your phrase twice without stopping. Mark Good take when both passes are clear and steady.` + tuneTxt; },
        build: key => pad(seq(vCurrent(v, key).moves.map(m => Object.assign(blk(vNotes(m, v.tune), 'D', 4), { chord: m.name, grip: m })), 4, 'none')) }
    ]
  };
}
const V_CONSTRAINTS = ['use only two of the four shapes', 'keep at least one open string ringing the whole time', 'start every bar on the same note', 'play the same rhythm in every bar and change only the notes', 'no more than four notes in each bar', 'end the riff on a note that is not the root', 'repeat a three-note group so it lands on a different beat each time', 'leave a full beat of silence in every bar', 'only move one finger between shapes', 'play bar 1 twice, then change only its last two notes'];
function vConstraint(v) { const d = new Date(), k = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate(); const choices = V_CONSTRAINTS.filter(c => !c.includes('only move one finger') && (!c.includes('open string') || v.moves.every(m => m.f.includes(0)))); return choices[(k + v.id.length * 7) % choices.length]; }
const VEX = VOICINGS.map(vToEx);
EX.push(...VEX); EXCATS.push('Chord Shapes');
VEX.forEach(e => { EX_UNIT[e.id] = e.id === 'v_shape_triads' ? 'u7' : e.id === 'v_shape_shells' ? 'u8' : e.id.startsWith('v_shape_') ? 'u4' : 'u9'; });

/* ---------- voicings: chord diagram ---------- */
function fingerLegend() { return '<span>Fretting hand</span>' + ['Index','Middle','Ring','Little'].map((name,i)=>`<span class="finger-key"><b>${i+1}</b>${name}</span>`).join('') + '<span class="finger-open">O = open string</span>'; }
function vBox(move, tune, big, labels = 'degree') {
  const N = vNotes(move,tune), fr = move.f.filter(f=>f != null && f > 0);
  const mn = fr.length ? Math.min(...fr) : 1, mx = fr.length ? Math.max(...fr) : 1;
  const base = mx <= 5 ? 1 : mn, rows = Math.max(5,mx-base+1);
  const sp = big ? 26 : 20, fs = big ? 26 : 20, left = big ? 30 : 24, top = big ? 34 : 28, W = left*2+sp*5, H = top+rows*fs+58;
  const stringX = i => left+(S.settings.lefty ? 5-i : i)*sp;
  const col = {root:'var(--root)',d3:'var(--d3)',d5:'var(--d5)',d7:'var(--d7)',note:'var(--ink)'};
  const description = move.f.map((f,i)=>f == null ? 'skip' : f === 0 ? 'open' : `fret ${f}${move.fingers && move.fingers[i] ? ', finger '+move.fingers[i] : ''}`).join('; ');
  let s = `<svg class="vbox" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(move.name)}. Low to high: ${esc(description)}"><title>${esc(move.name)}: ${esc(description)}</title>`;
  for (let i=0;i<6;i++) s += `<line x1="${left+i*sp}" y1="${top}" x2="${left+i*sp}" y2="${top+rows*fs}" stroke="var(--muted)" stroke-width="1"/>`;
  for (let j=0;j<=rows;j++) s += `<line x1="${left}" y1="${top+j*fs}" x2="${left+5*sp}" y2="${top+j*fs}" stroke="var(--muted)" stroke-width="${j === 0 && base === 1 ? 4 : 1}"/>`;
  if (base > 1) s += `<text x="${left-8}" y="${top+fs/2+4}" text-anchor="end" font-size="11" fill="var(--muted)" font-family="var(--font-mono)">${base}</text>`;
  for (const [a,b,f] of move.barres || (move.barre ? [move.barre] : [])) {
    const y = top+(f-base)*fs+fs/2, finger = move.fingers && move.fingers[a];
    s += `<line class="chord-barre" x1="${stringX(a)}" x2="${stringX(b)}" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-width="11" stroke-linecap="round"><title>Barre${finger ? ' with finger '+finger : ''} at fret ${f}</title></line>`;
  }
  const names = tuneNames(tune).slice().reverse();
  move.f.forEach((f,i)=>{
    const x = stringX(i), n = N.find(q=>q.s === 5-i);
    if (f == null) s += `<text x="${x}" y="${top-9}" text-anchor="middle" font-size="14" fill="var(--muted)">×</text>`;
    else if (f === 0) s += `<circle class="chord-open" cx="${x}" cy="${top-12}" r="6" fill="none" stroke="${col[vKind(n.lab)]}" stroke-width="2"><title>Open ${esc(names[i])} string</title></circle>`;
    else {
      const y = top+(f-base)*fs+fs/2, kind = vKind(n.lab), label = labels === 'finger' ? n.fg || '' : labels === 'note' ? nn(n.midi%12) : n.lab;
      s += `<circle cx="${x}" cy="${y}" r="10" fill="${col[kind]}"/>`;
      if (label) s += `<text class="chord-dot-label" x="${x}" y="${y+4}" text-anchor="middle" font-size="11" font-weight="600" fill="${kind === 'note' ? 'var(--surface)' : `var(--${kind}-ink)`}" font-family="var(--font-mono)">${esc(label)}</text>`;
    }
    s += `<text class="chord-fret-label" x="${x}" y="${top+rows*fs+19}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink)" font-family="var(--font-mono)">${f == null ? '×' : f}</text>`;
    s += `<text x="${x}" y="${top+rows*fs+36}" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="var(--font-mono)">${esc(names[i])}</text>`;
  });
  return s+'</svg>';
}

/* ---------- chord reference ---------- */
const CHORD_QUALITIES = {
  "maj9":{"suffix":"maj9","iv":[0,4,7,11,2],"roles":["1","3","5","7","9"]},
  "madd9":{"suffix":"m(add9)","iv":[0,3,7,2],"roles":["1","b3","5","9"]},
  "maj7sharp11":{"suffix":"maj7#11","iv":[0,4,7,11,6],"roles":["1","3","5","7","#11"]},
  "add9add11":{"suffix":"add9(add11)","iv":[0,4,7,2,5],"roles":["1","3","5","9","11"]},
  "m11":{"suffix":"m11","iv":[0,3,7,10,2,5],"roles":["1","b3","5","b7","9","11"]},
  "69":{"suffix":"6/9","iv":[0,4,7,9,2],"roles":["1","3","5","6","9"]},
  "m9":{"suffix":"m9","iv":[0,3,7,10,2],"roles":["1","b3","5","b7","9"]},
  "maj13sharp11":{"suffix":"maj13#11","iv":[0,4,7,11,2,6,9],"roles":["1","3","5","7","9","#11","13"]},
  "13":{"suffix":"13","iv":[0,4,7,10,2,9],"roles":["1","3","5","b7","9","13"]},
  "7flat9":{"suffix":"7b9","iv":[0,4,7,10,1],"roles":["1","3","5","b7","b9"]},
  "m69":{"suffix":"m6/9","iv":[0,3,7,9,2],"roles":["1","b3","5","6","9"]},
  "7sus4":{"suffix":"7sus4","iv":[0,5,7,10],"roles":["1","4","5","b7"]},
  "mmaj9":{"suffix":"m(maj9)","iv":[0,3,7,11,2],"roles":["1","b3","5","7","9"]},
  "7sharp11":{"suffix":"7#11","iv":[0,4,7,10,6],"roles":["1","3","5","b7","#11"]},
  major:{suffix:'',iv:[0,4,7],roles:['1','3','5']}, minor:{suffix:'m',iv:[0,3,7],roles:['1','b3','5']},
  '5':{suffix:'5',iv:[0,7],roles:['1','5']}, '7':{suffix:'7',iv:[0,4,7,10],roles:['1','3','5','b7']},
  m7:{suffix:'m7',iv:[0,3,7,10],roles:['1','b3','5','b7']}, maj7:{suffix:'maj7',iv:[0,4,7,11],roles:['1','3','5','7']},
  sus2:{suffix:'sus2',iv:[0,2,7],roles:['1','2','5']}, sus4:{suffix:'sus4',iv:[0,5,7],roles:['1','4','5']},
  add9:{suffix:'add9',iv:[0,4,7,2],roles:['1','3','5','9']}, '7sharp9':{suffix:'7#9',iv:[0,4,7,10,3],roles:['1','3','5','b7','#9']}
};
const CHORD_GENRES = {all:'All genres',rock:'Rock',alternative:'Alternative',blues:'Blues',emo:'Midwest emo',shoegaze:'Shoegaze',funk:'Funk',jazz:'Jazz',metal:'Metal'};
const CHORD_GRIPS = [
  {"id":"open-emaj9","group":"open","root":4,"quality":"maj9","f":[0,2,4,1,4,0],"fingers":[0,2,3,1,4,0],"genres":["alternative","emo"],"use":"F-sharp and D-sharp make the 9th/major-7th shimmer. Compare with the minor add9 below.","form":"Major-9 shimmer","lesson":"adv_pedals","core":true},
  {"id":"open-emadd9","group":"open","root":4,"quality":"madd9","f":[0,2,4,0,0,0],"fingers":[0,1,3,0,0,0],"genres":["alternative","shoegaze"],"use":"The low F-sharp rubs against the open G. Pick them slowly before adding reverb.","form":"Close-second rub","lesson":"adv_pedals","core":true},
  {"id":"open-amaj9","group":"open","root":9,"quality":"maj9","f":[null,0,6,6,0,0],"fingers":[0,0,2,3,0,0],"genres":["emo","shoegaze"],"use":"The open B and E sit above a compact major-7/3rd pair. Let the top notes outlast the bass.","form":"Open-string halo","lesson":"adv_pedals","core":true},
  {"id":"open-cmaj9","group":"open","root":0,"quality":"maj9","f":[null,3,2,4,3,0],"fingers":[0,2,1,4,3,0],"genres":["emo","alternative","jazz"],"use":"Keep C and D still; move the B on the G string down to A for C6/9.","form":"Moving inner voice","lesson":"adv_inner","core":true,"omit":[7]},
  {"id":"open-flydian","group":"open","root":5,"quality":"maj7sharp11","f":[null,null,3,2,0,0],"fingers":[0,0,2,1,0,0],"genres":["shoegaze","emo"],"use":"The open B is the sharp 11. Compare it with B-flat to hear Lydian brightness become a suspension.","form":"Lydian open strings","lesson":"adv_pedals","core":true,"omit":[7]},
  {"id":"open-dcluster","group":"open","root":2,"quality":"add9add11","f":[null,5,4,0,3,0],"fingers":[0,3,2,0,1,0],"genres":["alternative","shoegaze"],"use":"F-sharp and G sit a semitone apart. Pick the inner pair, then let the open E hang above it.","form":"Major-third / fourth cluster","lesson":"adv_pedals","core":true,"omit":[7]},
  {"id":"open-bm11","group":"open","root":11,"quality":"m11","f":[null,2,0,2,3,0],"fingers":[0,1,0,2,3,0],"genres":["emo","shoegaze"],"use":"Open D and E supply the minor third and 11th. Connect to Amaj9 without silencing the high E.","form":"Minor-11 pedal","lesson":"adv_pedals","core":true,"omit":[7,2]},
  {"id":"open-dlydian","group":"open","root":2,"quality":"maj7sharp11","f":[null,null,0,1,2,2],"fingers":[0,0,0,1,2,3],"genres":["alternative","emo"],"use":"G-sharp, C-sharp and F-sharp float over the open D. Resolve G-sharp up to A.","form":"Compact Lydian tension","lesson":"adv_pedals","core":true,"omit":[7]},
  {"id":"open-c69","group":"open","root":0,"quality":"69","f":[null,3,2,2,3,0],"fingers":[0,3,1,1,4,0],"genres":["emo","jazz"],"use":"Keep the top D as a melody; raise A on the G string to B to return to Cmaj9.","form":"6/9 with a shared top note","lesson":"adv_inner","core":false,"omit":[7],"barres":[[2,3,2]]},
  {"id":"open-am9","group":"open","root":9,"quality":"m9","f":[null,0,5,5,0,0],"fingers":[0,0,2,3,0,0],"genres":["emo","funk","jazz"],"use":"Open B adds the 9th while G and C make a minor-7th shell. Alternate bass and upper notes.","form":"Minor-9 halo","lesson":"adv_pedals","core":false},
  {"id":"open-e69","group":"open","root":4,"quality":"69","f":[0,4,4,1,0,0],"fingers":[0,3,4,1,0,0],"genres":["alternative","emo"],"use":"C-sharp and F-sharp add the 6th and 9th around an open E/B frame. Keep the G-sharp clear.","form":"6/9 across open strings","lesson":"adv_pedals","core":false},
  {"id":"open-glydian","group":"open","root":7,"quality":"maj13sharp11","f":[3,null,4,4,2,0],"fingers":[2,0,3,4,1,0],"genres":["shoegaze","jazz"],"use":"C-sharp and open E add sharp-11/13 color. Let that E become the root of the next chord.","form":"Lydian with a common-tone E","lesson":"adv_pedals","core":false,"omit":[7,2]},
  {"id":"color-maj9","group":"movable","root":0,"quality":"maj9","f":[null,3,2,4,3,null],"fingers":[0,2,1,4,3,0],"genres":["alternative","emo","jazz"],"use":"Hold the bass and top 9th still. Lower the inner major seventh to the sixth for the next color.","form":"Compact major 9","lesson":"adv_inner","core":true,"omit":[7]},
  {"id":"color-m9","group":"movable","root":0,"quality":"m9","f":[null,3,1,3,3,null],"fingers":[0,2,1,3,4,0],"genres":["emo","funk","jazz"],"use":"Minor third, flat seventh and 9th make a complete character without the fifth. Try sparse offbeats.","form":"Compact minor 9","lesson":"adv_inner","core":true,"omit":[7]},
  {"id":"color-69","group":"movable","root":0,"quality":"69","f":[null,3,2,2,3,3],"fingers":[0,2,1,1,3,4],"genres":["alternative","emo","jazz"],"use":"Use the 6th instead of a seventh for a suspended sense of rest. Keep the upper notes light.","form":"6/9 fan","lesson":"adv_inner","core":true,"barres":[[2,3,2]]},
  {"id":"color-lydian","group":"movable","root":0,"quality":"maj7sharp11","f":[null,3,4,4,5,null],"fingers":[0,1,2,3,4,0],"genres":["shoegaze","emo","jazz"],"use":"The sharp 11 sits beside the major seventh. Arpeggiate before adding a slow glide strum.","form":"Lydian four-note grip","lesson":"adv_quartal","core":true,"omit":[7]},
  {"id":"color-m11","group":"movable","root":0,"quality":"m11","f":[8,null,8,8,6,null],"fingers":[2,0,3,4,1,0],"genres":["alternative","emo","jazz"],"use":"Put the 11th on top for a small melody. Move that note down two frets to the minor third.","form":"Minor 11 on top","lesson":"adv_quartal","core":true,"omit":[7,2]},
  {"id":"color-13","group":"movable","root":0,"quality":"13","f":[null,3,2,3,5,5],"fingers":[0,2,1,3,4,4],"genres":["funk","jazz","alternative"],"use":"The 13th softens a dominant chord. Hear the third and flat seventh pull into a new tonic.","form":"Dominant 13","lesson":"adv_inner","core":true,"omit":[7,2],"barres":[[4,5,5]]},
  {"id":"color-add9","group":"movable","root":0,"quality":"add9","f":[null,null,10,9,8,10],"fingers":[0,0,3,2,1,4],"genres":["alternative","emo","shoegaze"],"use":"The top 9th turns a closed triad into a melodic hook. Move only that top note when writing a part.","form":"High-string add9","lesson":"adv_motif","core":true},
  {"id":"color-quartal","group":"movable","root":0,"quality":"7sus4","f":[null,3,3,3,6,null],"fingers":[0,1,1,1,4,0],"genres":["alternative","shoegaze","jazz"],"use":"Root, fourth and flat seventh form stacked fourths. Keep the third out and let the bass supply direction.","form":"Stacked-fourth suspension","lesson":"adv_quartal","core":true,"omit":[7],"barres":[[1,3,3]]},
  {"id":"color-flat9","group":"movable","root":0,"quality":"7flat9","f":[null,3,2,3,2,null],"fingers":[0,3,1,4,2,0],"genres":["jazz","alternative"],"use":"The flat 9 wants to fall into the fifth of a minor tonic. Play it briefly before resolving.","form":"Dominant flat 9","lesson":"adv_inner","core":false,"omit":[7]},
  {"id":"color-m69","group":"movable","root":0,"quality":"m69","f":[8,null,7,8,8,10],"fingers":[2,0,1,3,3,4],"genres":["jazz","emo"],"use":"The natural sixth separates this from minor 7. Use the top 9th as a quiet melody.","form":"Minor 6/9 spread","lesson":"adv_quartal","core":false,"barres":[[3,4,8]]},
  {"id":"color-minormaj9","group":"movable","root":0,"quality":"mmaj9","f":[null,3,1,4,3,null],"fingers":[0,2,1,4,3,0],"genres":["alternative","shoegaze","jazz"],"use":"Minor third against major seventh gives film-like tension. Lower that seventh for a minor-9 release.","form":"Minor / major-seventh tension","lesson":"adv_inner","core":false,"omit":[7]},
  {"id":"color-domlydian","group":"movable","root":0,"quality":"7sharp11","f":[null,3,4,3,5,null],"fingers":[0,1,2,1,3,0],"genres":["funk","jazz","alternative"],"use":"Keep the sharp 11 while lowering the major seventh by one fret. Compare directly with the Lydian grip.","form":"Lydian dominant","lesson":"adv_quartal","core":false,"omit":[7],"barres":[[1,3,3]]}
];
function chordCatalog(group, root = null) {
  return CHORD_GRIPS.filter(g=>g.group === group && (group === 'movable' || root == null || g.root === root)).map(g=>{
    const key = group === 'movable' ? root ?? 0 : g.root, quality = CHORD_QUALITIES[g.quality];
    let shift = group === 'movable' ? (key-g.root+12)%12 : 0;
    if (group === 'movable' && Math.min(...g.f.filter(f=>f != null))+shift > 12) shift -= 12;
    const f = g.f.map(f=>f == null ? null : f+shift), barres = (g.barres || []).map(([a,b,f])=>[a,b,f+shift]);
    const roles = f.map((f,i)=>f == null ? '' : quality.roles[quality.iv.indexOf((TUNE.std.m[5-i]+f-key+120)%12)]);
    const move = {root:key,f,fingers:g.fingers,barres,roles};
    const notes = vNotes(move,'std'), bass = notes[0].midi%12, omitted = quality.iv.filter(iv=>!notes.some(n=>(n.midi-key+120)%12 === iv)).map(iv=>quality.roles[quality.iv.indexOf(iv)]);
    move.name = nn(key)+quality.suffix+(bass === key ? '' : '/'+nn(bass));
    const held = f.filter(f=>f>0);
    return {...g,root:key,move,omitted,low:held.length ? Math.min(...held) : 0,high:Math.max(0,...held)};
  });
}
const VO = {bus:null,timer:null,preview:null,results:[]};
function voStop() { clearTimeout(VO.timer); killBus(VO.bus); VO.bus = null; VO.preview = null; voPreviewState(); }
function voPreviewState() { $$('#chordCards [data-chord-sound]').forEach(b=>{ const active = VO.preview === b.dataset.chordSound; b.setAttribute('aria-pressed',active); b.textContent = active ? '■ Stop' : b.dataset.mode === 'arp' ? 'Arpeggio' : '▶ Hear'; }); }
function vSound(v, mv, mode) {
  voStop(); ac(); VO.bus = bus(AU.notes);
  const N = vNotes(mv,v.tune), t = AU.ctx.currentTime+0.05;
  if (mode === 'arp') { N.forEach((n,i)=>pluck(n.midi,t+i*0.24,VO.bus,0.62,1.6)); VO.timer = setTimeout(voStop,N.length*240+1700); }
  else { strum(N.map(n=>n.midi),t,VO.bus,0.035,0.5,2.4); VO.timer = setTimeout(voStop,2800); }
}
function renderVoicings() {
  const o = S.ui.chordRef, open = o.group === 'open', root = open && o.openRoot === 'all' ? null : open ? +o.openRoot : S.ui.voKey || 0;
  $$('#chordGroup [data-group]').forEach(b=>{ b.setAttribute('aria-pressed', b.dataset.group === o.group); b.tabIndex = b.dataset.group === o.group ? 0 : -1; });
  $('#chordGroupHint').textContent = open ? 'Ringing pedals, close seconds and modal colors. Open strings give each grip a fixed root.' : 'Compact extensions, clusters and stacked fourths. Every sounding string is fretted; move the whole grip to a new root.';
  $('#chordRoot').innerHTML = (open ? '<option value="all">All open chords</option>' : '') + Array.from({length:12},(_,k)=>`<option value="${k}">${esc(nn(k))}</option>`).join('');
  $('#chordRoot').value = root == null ? 'all' : root;
  if(o.genre !== 'all' && !CHORD_GRIPS.some(g=>g.genres.includes(o.genre)))o.genre = 'all';
  $('#chordGenre').innerHTML = Object.entries(CHORD_GENRES).filter(([id])=>id === 'all'||CHORD_GRIPS.some(g=>g.genres.includes(id))).map(([id,name])=>`<option value="${id}">${name}</option>`).join(''); $('#chordGenre').value = o.genre;
  $('#chordLabels').value = o.labels;
  VO.results = chordCatalog(o.group,root).filter(g=>o.genre === 'all' || g.genres.includes(o.genre));
  const core = VO.results.filter(g=>g.core), extra = VO.results.filter(g=>!g.core), filtered = o.genre !== 'all' || open && root != null;
  $('#chordName').textContent = open ? root == null ? 'Open-string discoveries' : nn(root)+' open chords' : nn(root)+' movable shapes';
  $('#chordCount').textContent = filtered ? `${VO.results.length} hand-picked grips` : `${core.length} featured colors${extra.length ? ' · '+extra.length+' more when you need them' : ''}`;
  $('#chordLegend').innerHTML = o.labels === 'finger' ? fingerLegend() : o.labels === 'note' ? 'Dots show note names. The row below each diagram shows fret numbers.' : 'Dots show chord degrees. The row below each diagram shows fret numbers.';
  const card = g=>{
    const i = VO.results.indexOf(g);
    return `<article class="chord-card" data-grip="${g.id}"><div class="chord-card-heading"><b>${esc(g.move.name)}</b><span class="small muted">${open ? 'Open chord' : `Frets ${g.low}–${g.high}`}</span></div>${g.form ? `<span class="chord-form small">${esc(g.form)}</span>` : ''}${vBox(g.move,'std',true,o.labels)}<div class="chord-tags">${g.genres.map(id=>`<span class="tag">${CHORD_GENRES[id]}</span>`).join('')}</div><p class="chord-use small">${esc(g.use)}</p><span class="small muted chord-formula">${vNotes(g.move,'std').map(n=>n.lab).join(' · ')}${g.omitted.length ? ' · omits '+g.omitted.join(', ') : ''}</span><div class="row chord-audio"><button class="btn" type="button" data-chord-sound="${i}:strum" data-index="${i}" data-mode="strum" aria-pressed="false" aria-label="Hear ${esc(g.move.name)}, ${esc(g.form || 'open chord')}">▶ Hear</button><button class="btn" type="button" data-chord-sound="${i}:arp" data-index="${i}" data-mode="arp" aria-pressed="false" aria-label="Arpeggiate ${esc(g.move.name)}, ${esc(g.form || 'open chord')}">Arpeggio</button></div>${exSkipped(g.lesson) ? '' : `<button class="btn chord-study" type="button" data-study="${g.lesson}" data-index="${i}">Related study →</button>`}</article>`;
  };
  $('#chordGrid').innerHTML = core.map(card).join('');
  $('#chordGrid').hidden = !core.length;
  $('#chordExtras').hidden = !extra.length;
  $('#chordExtras').open = !!(o.extras || filtered || !core.length);
  $('#chordExtrasSummary').textContent = open ? `More open-string colors · ${extra.length}` : `More tensions & resolutions · ${extra.length}`;
  $('#chordExtraGrid').innerHTML = extra.map(card).join('');
  const noOpen = open && root != null && !chordCatalog('open',root).length;
  $('#chordEmpty').hidden = !!VO.results.length;
  $('#chordEmpty').innerHTML = `<h3>${noOpen ? `No selected open grips for ${esc(nn(root))}` : 'No grips match this genre'}</h3><p class="small muted">${noOpen ? 'Open strings give these chords fixed keys. Use a movable grip for this root.' : 'Choose All genres to see this small set of practical shapes.'}</p><button class="btn" type="button" id="chordReset" data-movable="${noOpen}">${noOpen ? 'See movable shapes' : 'All genres'}</button>`;
  voPreviewState();
}

/* ---------- advanced studies: hear, isolate, develop ---------- */
function studyGrips(ids, key) {
  return ids.map(id => {
    const g = CHORD_GRIPS.find(g=>g.id === id);
    return chordCatalog(g.group,g.group === 'movable' ? key : g.root).find(x=>x.id === id).move;
  });
}
function studyCycle(moves, mode = 'arp') {
  const ev = [];
  moves.forEach((m,b)=>{
    const N = vNotes(m,'std');
    const notes = mode === 'hold' ? [blk(N,'D',4)] : mode === 'space' ? [blk(N,'D',1),{n:[],d:3}] : mode === 'sync' ? null : VPAT.twinkle(N);
    if (notes) { let t = b*4; notes.forEach(e=>{ev.push({...e,t,chord:m.name,grip:m});t+=e.d;}); }
    else ev.push(...strumBar('D>--U>--D>-',cleanN(N),2,b*4,{name:m.name}).map(e=>({...e,grip:m})));
  });
  return {ev,L:moves.length*4};
}
function studyShift(move, key, ref = 0) {
  let delta = (key-ref+12)%12;
  if (Math.max(...move.f.filter(f=>f!=null))+delta>20) delta-=12;
  return {...move,root:key,name:nn(key)+move.suffix,f:move.f.map(f=>f==null?null:f+delta)};
}
function pedalSyncopation() {
  const ev = [];
  studyGrips(['open-cmaj9','open-amaj9','open-flydian','open-bm11']).forEach((m,b)=>{
    const N = vNotes(m,'std'), bass = N[0], high = N.find(n=>n.s===0), middle = s=>N.find(n=>n.s===s);
    const strokes = [
      [0,2,[bass,high]], [2,1,[middle(3)]], [3,1,[middle(2)]], [4,2,[middle(1)]],
      [6,2,[bass,high]], [8,1,[middle(2)]], [9,1,[middle(3)]], [10,2,[middle(1)]],
      [12,4,N.filter(n=>n.s<=2)]
    ];
    strokes.forEach(([tick,d,notes])=>ev.push({t:b*4+tick/4,d:d/4,n:cleanN(notes).map(n=>n.s===0?{...n,hold:tick===12?1:1.5}:n),chord:m.name,grip:m,acc:[0,6,12].includes(tick),cnt:cntFor(tick,4)}));
  });
  return {ev,L:16};
}
function innerMoves(key) {
  return [
    {suffix:'maj9',f:[null,3,2,4,3,null],fingers:[0,2,1,4,3,0]},
    {suffix:'6/9',f:[null,3,2,2,3,null],fingers:[0,3,1,1,4,0]},
    {suffix:'m6/9',f:[null,3,1,2,3,null],fingers:[0,3,1,2,4,0]},
    {suffix:'m9',f:[null,3,1,3,3,null],fingers:[0,2,1,3,4,0]}
  ].map(m=>studyShift(m,key));
}
function quartalMoves(key) {
  return [
    {suffix:'m11 (no root)',f:[null,null,5,5,6,null],fingers:[0,0,1,2,3,0]},
    {suffix:'sus4',f:[null,null,7,7,8,null],fingers:[0,0,1,2,3,0]},
    {suffix:'6/9 (no 3rd)',f:[null,null,9,9,10,null],fingers:[0,0,1,2,3,0]},
    {suffix:'sus4',f:[null,null,7,7,8,null],fingers:[0,0,1,2,3,0]}
  ].map(m=>studyShift(m,key,2));
}
function motifHarmony(key) {
  return [['color-maj9',0],['color-m9',9],['color-lydian',5],['color-13',7]].map(([id,offset])=>studyGrips([id],(key+offset)%12)[0]);
}
function motifLine(key, mode) {
  const phrases = [
    [[1,5,3],[1,3,1],[0,3,1],[1,5,3],[1,4,2],[1,5,3]],
    [[1,1,1],[2,4,3],[1,5,4],[1,1,1],[2,1,1],[2,2,2]],
    [[0,5,3],[0,3,1],[2,4,2],[0,5,3],[1,5,3],[0,1,1]],
    [[2,4,2],[2,2,1],[1,5,3],[1,3,1],[2,2,1],[2,0,0]]
  ];
  const ev=[],harmony=motifHarmony(key);
  phrases.forEach((phrase,b)=>{
    let t=b*4;
    if(mode==='displaced'){ev.push({t,d:.5,n:[],chord:harmony[b].name,grip:harmony[b]});t+=.5;}
    const notes=mode==='approach'?phrase:phrase.slice(0,3),dur=mode==='approach'?[.5,.5,1,.5,.5,1]:[.5,.5,1];
    notes.forEach(([string,fret,finger],i)=>{ev.push({t,d:dur[i],n:[nt(string,fret+key,fret+key===0?0:finger||1)],chord:harmony[b].name,grip:harmony[b],p:i%2?'U':'D'});t+=dur[i];});
    if(t<(b+1)*4)ev.push({t,d:(b+1)*4-t,n:[],chord:harmony[b].name,grip:harmony[b]});
  });return {ev,L:16};
}
function displacedCell(key, per) {
  const cell=[[2,5,3],[1,3,1],[0,3,1]],count=12*per;
  return {L:12,ev:Array.from({length:count},(_,i)=>{const [string,fret,finger]=cell[i%3];return {t:i/per,d:1/per,n:[nt(string,fret+key,finger)],p:i%2?'U':'D',acc:i%3===0,cnt:cntFor(i%(4*per),per),chord:nn(key)+'sus2'};})};
}
const ADVANCED_STUDIES = [
  {id:'adv_pedals',cat:'Sound studies',title:'Open strings, changing harmony',lvl:'Advanced · alternative / emo / shoegaze',labels:'chord',about:'Compare major-9 shimmer, minor-second friction and Lydian color. Open strings become a melody that survives the changes.',tip:'Start clean. Use effects after you can hear the two notes making the tension. Let the top strings sustain; mute only the strings outside the grip.',steps:[
    {n:'Hear the rub',observe:true,d:'Compare Emaj9 with Em(add9). Listen to the close F-sharp/G pair in the minor shape and the D-sharp in the major shape.',bpm:60,goal:60,build:()=>studyCycle(studyGrips(['open-emaj9','open-emadd9','open-emaj9','open-emadd9']),'hold')},
    {n:'A common-tone phrase',d:'Cmaj9, Amaj9, Fmaj7#11, Bm11. Keep the open high E ringing as its role changes: third, fifth, major seventh, then 11th.',bpm:65,goal:90,listen:'the high E staying present while the bass changes its meaning.',criteria:'Keep the high E connected, make every inner note clear, and land each new bass exactly on beat 1.',build:()=>studyCycle(studyGrips(['open-cmaj9','open-amaj9','open-flydian','open-bm11']))},
    {n:'Leave a hole',d:'Use the same harmony in 3–3–2 accents. Let the held notes fill the spaces; avoid an extra strum to cover a shaky change.',bpm:65,goal:90,build:()=>studyCycle(studyGrips(['open-cmaj9','open-amaj9','open-flydian','open-bm11']),'sync')},
    {n:'Syncopated string skips',d:'Play the written four-bar study over Cmaj9 → Amaj9 → Fmaj7#11 → Bm11. Pinch the bass and open high E together on beat 1 and the & of 2. Fit the short sixteenth-note runs between them, then pluck G, B and high E together on beat 4. Use fingerstyle or a pick with your free fingers; let the high E ring through the inner notes.',bpm:55,goal:100,listen:'the 3–3–2 accents staying clear beneath the sixteenth-note runs, with no gap in the high E.',criteria:'Land the pinches on 1 and the & of 2, and the upper chord on 4. Keep the sixteenths even, the high E ringing, and each new bass on beat 1. Work on one bar, then join all four without a pause.',build:pedalSyncopation}
  ]},
  {id:'adv_inner',cat:'Sound studies',title:'One inner voice changes the mood',keyed:'maj',key0:0,lvl:'Advanced · voice leading',labels:'chord',about:'Major 9 → 6/9 → minor 6/9 → minor 9. The bass and top ninth stay fixed while one inner voice moves at each of the first three changes.',tip:'Follow the inner melody B–A–A–B-flat in C. Then follow the third E–E–E-flat–E-flat. Use a light touch to keep the two outer voices connected.',steps:[
    {n:'Hear the inner line',observe:true,d:'Four colors of one root. Listen for the one voice that moves at each change; the return to the start resets two voices.',bpm:60,goal:60,build:k=>studyCycle(innerMoves(k),'hold')},
    {n:'Keep the outside still',d:'Pick the same four-note texture in eighths. Let bass and top ninth sustain while the two inner strings change.',bpm:60,goal:90,criteria:'Hold the outer voices, hear the inner melody, and make each change without a gap. Tempo is secondary to the connected sound.',build:k=>studyCycle(innerMoves(k))},
    {n:'Displace the accents',d:'Use 3–3–2 chord accents. The inner melody must remain audible even though the changes feel less square.',bpm:65,goal:95,build:k=>studyCycle(innerMoves(k),'sync')},
    {n:'Write an inner melody',create:true,d:'Keep the bass and top ninth. Make a new order from the four grips; change only an inner note at a time. Sing that line before playing it.',bpm:65,goal:65,criteria:'A listener should hear an intentional inner melody while the outer notes stay still.',build:k=>studyCycle(innerMoves(k),'space')}
  ]},
  {id:'adv_motif',cat:'Sound studies',title:'Make a motif survive the changes',keyed:'maj',key0:0,lvl:'Advanced · melody / phrasing',labels:'note',about:'A short question repeats over Imaj9, vi minor9, IVmaj7#11 and V13. Change its target notes and rhythm instead of running another scale shape.',tip:'Sing the phrase first. The silence is part of it. Keep the same contour recognizable when the harmony changes.',steps:[
    {n:'Question and space',d:'Play a three-note cell in each bar, then leave two beats of space. Hear the target note as part of the named chord.',bpm:70,goal:100,criteria:'Keep the three-note question recognizable and leave the whole written rest. Make every target note sound deliberate.',build:k=>motifLine(k,'simple')},
    {n:'Start on the and',d:'Move the same question half a beat later. Feel beat 1 without filling it with a note.',bpm:70,goal:100,build:k=>motifLine(k,'displaced')},
    {n:'Approach and release',d:'Add a chromatic approach into the first two answers. In the third bar, let the sharp 11 ring briefly before releasing it.',bpm:65,goal:95,build:k=>motifLine(k,'approach')},
    {n:'A phrase with an ending',create:true,d:'The guide sounds each chord on beat 1. Invent a three-note question, repeat its rhythm through the changes, then give bar 4 a clear ending. Play it twice with the same ending before changing keys.',bpm:70,goal:70,criteria:'A recognizable motif, intentional rests, and a final phrase that sounds like an answer rather than a scale run.',build:k=>studyCycle(motifHarmony(k),'space')}
  ]},
  {id:'adv_displace',cat:'Rhythm',title:'Three-note cells across 4/4',keyed:'maj',key0:0,lvl:'Advanced · math rock',labels:'degree',about:'Repeat a three-note sus2 cell while your foot keeps four beats. The accent moves across bar lines and meets beat 1 again after three bars.',tip:'The meter stays 4/4. Accent every third note, not every new beat. Let the line cross the bar instead of restarting it there.',steps:[
    {n:'Three across eighths',d:'Three bars of eighth notes. Accents repeat every three notes; count four beats underneath them.',bpm:70,goal:110,criteria:'Keep four steady beats under the moving three-note accents and arrive back on beat 1 after three bars.',build:k=>displacedCell(k,2)},
    {n:'Three across sixteenths',d:'The same three-note cell in sixteenths. Keep accents distinct and the other notes light.',bpm:55,goal:95,build:k=>displacedCell(k,4)},
    {n:'Own the pulse',d:'The click drops out every other bar. Keep the cell going and meet the returning click without resetting the phrase.',bpm:55,goal:90,click:'gap',build:k=>displacedCell(k,4)},
    {n:'Keep the accent, change the phrase',create:true,d:'The tab gives the rhythmic frame. Keep every-third-note accents, replace the cell with three notes of your own, and add a deliberate ending after three bars.',bpm:65,goal:65,criteria:'The three-note accent cycle and four-beat pulse remain clear; the ending lands intentionally on the returning beat 1.',build:k=>displacedCell(k,2)}
  ]},
  {id:'adv_quartal',cat:'Sound studies',title:'Stacked fourths over one bass',keyed:'scale',scale:'dorian',scaleName:'Dorian',key0:2,lvl:'Advanced · modal texture',labels:'chord',about:'Three-note fourth stacks change color against a fixed Dorian root: minor 11, suspended fourth, then 6/9. Hear the bass create the chord identity.',tip:'Use the built-in drone, or ask a bass player to hold the root. Play only the D, G and B strings; these small voicings leave space for another guitar.',steps:[
    {n:'Hear the bass decide',observe:true,drone:true,d:'Listen to the three upper voices against the root drone. Some shapes omit the root or third; the bass supplies the context.',bpm:60,goal:60,build:k=>studyCycle(quartalMoves(k),'hold')},
    {n:'Three notes, three colors',drone:true,d:'Arpeggiate the four grips. Hear the natural sixth brighten the Dorian sound without turning the line into a major scale exercise.',bpm:65,goal:95,criteria:'Let the drone stay audible, keep the three voices balanced, and hear each tension as a color against the bass.',build:k=>studyCycle(quartalMoves(k))},
    {n:'A floating rhythm part',drone:true,d:'Short 3–3–2 accents over the steady bass. Release pressure between the stabs so the texture has air.',bpm:65,goal:95,build:k=>studyCycle(quartalMoves(k),'sync')},
    {n:'Write above the drone',drone:true,create:true,d:'Choose two grips and make a two-bar question/answer. Keep the root drone and use a top-note change as the hook.',bpm:65,goal:65,criteria:'The top note makes a singable hook and the sustained bass remains the center of the phrase.',build:k=>studyCycle(quartalMoves(k),'space')}
  ]}
];
EX.push(...ADVANCED_STUDIES); EXCATS.push('Sound studies');
ADVANCED_STUDIES.forEach(e=>{if(e.id!=='adv_displace')EX_UNIT[e.id]=e.id==='adv_inner'?'u8':'u9';});

/* ---------- voicings: learn unit ---------- */
const QUALS = [{ q: 'maj7', iv: [0, 4, 7, 11], f: '1 3 5 7' }, { q: 'add9', iv: [0, 4, 7, 2], f: '1 3 5 9' }, { q: 'sus2', iv: [0, 2, 7], f: '1 2 5' }, { q: '6', iv: [0, 4, 7, 9], f: '1 3 5 6' }, { q: 'm7', iv: [0, 3, 7, 10], f: '1 b3 5 b7' }, { q: 'm9', iv: [0, 3, 7, 10, 2], f: '1 b3 5 b7 9' }, { q: 'maj7#11', iv: [0, 4, 7, 11, 6], f: '1 3 5 7 #11' }];
function qChordColor() {
  const r = rnd(12), Q = pick(QUALS), name = nn(r) + Q.q;
  const { options, answer } = mcOpts(name, QUALS.map(x => nn(r) + x.q));
  return { type: 'mc', prompt: `Which chord is spelled ${Q.iv.map(i => nn(r + i)).join(' – ')}?`, options, answer, explain: `${name} is ${Q.f}. ${Q.q === 'maj7' ? 'The 7th sits a half step below the root.' : Q.q === 'add9' ? 'A major triad plus the 9th (the 2nd, an octave up).' : Q.q === 'sus2' ? 'The 2nd replaces the 3rd, so it is neither major nor minor.' : Q.q === '6' ? 'A major triad plus the 6th.' : Q.q === 'm7' ? 'A minor triad plus the b7.' : Q.q === 'm9' ? 'A minor 7th plus the 9th.' : 'A major 7th plus the #11, the bright, floating Lydian note.'}` };
}
function qVoicingTone() {
  const v = pick(VOICINGS), mv = pick(v.moves), N = vNotes(mv, v.tune), t = pick(N.filter(n => n.lab !== '1').length ? N.filter(n => n.lab !== '1') : N);
  const labs = [...new Set(N.map(n => n.lab))];
  const { options, answer } = mcOpts(t.lab, labs.concat(['3', 'b3', '5', '9', '7', 'b7', '6', '11', '#11']));
  const markers = N.map(n => n === t ? mk(n.s, n.f, 'ask', '?') : mk(n.s, n.f, vKind(n.lab), n.lab));
  return { type: 'mc', prompt: `${mv.name}${v.tune !== 'std' ? ` in ${TUNE[v.tune].name} tuning` : ''}. What is the role of the note marked ? in the chord?`, board: Object.assign(board(markers), { names: tuneNames(v.tune) }), options, answer, explain: `It's ${nn(t.midi % 12)}, the ${t.lab} of ${nn(mv.root)}. ${t.f === 0 ? 'It is an open string, so it stays the same while the shape moves; against a different root it becomes a different interval.' : ''}`, reveal: N.map(n => mk(n.s, n.f, vKind(n.lab), n.lab)), sound: N.map(n => n.midi), strum: true };
}
const VPOOL = [
  ['What chord do the open strings of FACGCE tuning make?', ['Fmaj9', 'Cadd9', 'F6', 'Am7'], 'F A C G C E contains F, A, C, E and G: the root, 3rd, 5th, 7th and 9th of F.'],
  ['In Open D tuning (D A D F# A D), what do the open strings play?', ['D major', 'D minor', 'Dsus2', 'D7'], 'D, F# and A are the root, 3rd and 5th of D major.'],
  ['How do you play a power chord in Drop D?', ['One finger across the bottom three strings', 'Fingers two frets apart on the A and D strings', 'Open strings only', 'A full barre across all six strings'], 'The bottom three strings are tuned D A D, a power chord, so one finger across them at any fret plays a power chord.'],
  ['A bar of 7/8 is most often counted as…', ['2 + 2 + 3', '4 + 4', '3 + 3 + 3', '1 + 6'], 'Seven 8th notes are usually grouped 2 + 2 + 3 (or 3 + 2 + 2), which gives the stumbling, forward-leaning feel heard in math rock and emo.'],
  ['What does a sus2 chord replace?', ['The 3rd with the 2nd', 'The 5th with the 6th', 'The root with the 9th', 'The 7th with the 6th'], 'Without a 3rd, a sus2 chord is neither major nor minor, so it sounds open and unresolved.'],
  ['What creates the "glide guitar" sound?', ['Pressing the tremolo arm gently while strumming', 'Sliding one finger along a string', 'Using a capo', 'Playing only open strings'], 'Kevin Shields of My Bloody Valentine held the tremolo arm while strumming, bending whole chords slightly. Reverb smears the bends into a wash.'],
  ['Why do open strings make a moving shape sound rich?', ['They stay the same while the bass changes, so they become new intervals', 'Open strings are louder', 'They are always the root', 'They remove the 3rd'], 'An open B over A is the 9th; over G it is the 3rd; over F#m it is the 11th. Same note, new color.'],
  ['Which note gives a major 7th chord its bittersweet sound?', ['The note a half step below the root', 'The 4th', 'The b3', 'The b7'], 'The major 7th sits a half step below the root and pulls toward it, which gives the chord its longing sound.']
];
const qVPool = () => { const [p, opts, ex] = pick(VPOOL); const o = shuffle(opts); return { type: 'mc', prompt: p, options: o, answer: o.indexOf(opts[0]), explain: ex }; };
UNITS.push({ id: 'u9', title: 'Chord shapes for riffs', sum: 'Color tones, open-string drones and alternate tunings: the raw material for alternative, midwest emo and shoegaze riffs.',
  cards: [
    { t: 'Color tones', body: ['Plain major and minor chords use the root, 3rd and 5th. Adding or swapping one note changes the mood: the <b>9th</b> (add9) floats, the <b>sus2</b> sounds open and unresolved, the <b>major 7th</b> is bittersweet, the <b>6th</b> is warm, and the <b>#11</b> shimmers.', 'These colors are the harmonic signature of midwest emo and shoegaze. Here is Cmaj7 with open strings: the open B is the 7th and the open high E is the 3rd.'],
      show: () => { const v = VOICINGS.find(x => x.id === 'emo_cmaj7'); return board(vNotes(v.moves[0], v.tune).map(n => mk(n.s, n.f, degKind(VLAB.indexOf(n.lab)), n.lab))); }, legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th'], ['d7', '7th']] },
    { t: 'Open strings as drones', body: ['Fret two or three notes and let open strings ring with them. When you move the fretted shape, the open strings stay the same, but against a new bass note they become a new interval.', 'Here the open B and high E ring over A on the D string: they are the 9th and the 5th. Move the shape down to G and the same open strings become the 3rd and 6th.'],
      show: () => { const v = VOICINGS.find(x => x.id === 'emo_moving'); return board(vNotes(v.moves[0], v.tune).map(n => mk(n.s, n.f, degKind(VLAB.indexOf(n.lab)), n.lab))); }, legend: [['root', 'Root'], ['d3', '3rd'], ['d5', '5th'], ['note', '9th']] },
    { t: 'Alternate tunings', body: ['Changing the tuning changes which notes ring open. <b>Drop D</b> (D A D G B E) makes the bottom three strings a power chord. <b>FACGCE</b> rings an Fmaj9, a favorite of midwest emo. <b>Open D</b> (D A D F# A D) rings a D major chord for big, droning shoegaze parts.', 'The diagram shows FACGCE: every open string is part of Fmaj9. The string names on the left follow the tuning.'],
      show: () => Object.assign(board([0, 1, 2, 3, 4, 5].map(s => { const m = TUNE.facgce.m[s], rel = (m - 5 + 120) % 12; return mk(s, 0, degKind(rel), VLAB[rel]); })), { names: tuneNames('facgce'), to: 5 }), legend: [['root', 'F (root)'], ['d3', 'A (3rd)'], ['d5', 'C (5th)'], ['d7', 'E (7th)'], ['note', 'G (9th)']] },
    { t: 'From voicing to riff', body: ['A voicing becomes a riff when you give it movement and rhythm. Three tools cover most of it:', '<b>Pattern:</b> arpeggiate it (twinkly 8ths, hammer-ons onto one note, a rolling bass-middle-top pattern). <b>Movement:</b> slide the fretted part to two or three other spots while open strings ring. <b>Rhythm:</b> chug the bass with palm mutes and stab the chord, strum it slowly with a tremolo-arm glide, or play it in 7/8.', 'Each collection in Chord Shapes has a four-step play-along: hear it, compare the shapes, try a variation and make a riff.'],
      show: () => { const v = VOICINGS.find(x => x.id === 'gaze_bloom'); return board(vNotes(v.moves[0], v.tune).map(n => mk(n.s, n.f, degKind(VLAB.indexOf(n.lab)), n.lab))); }, legend: [['root', 'Root'], ['d5', '5th'], ['note', '9th'], ['dim', '#11']] } ],
  quiz: () => rep10([[qChordColor, 4], [qVoicingTone, 3], [qVPool, 3]]),
  practice: [{ l: 'Browse Chord Shapes', d: 'Compare chord types, shapes and inversions in any key.', a: () => switchTab('voicings') }, { l: 'Play along: major 7ths with open strings', d: 'Midwest emo twinkle and 7/8.', ex: 'v_emo_cmaj7', a: () => openEx('v_emo_cmaj7') }, { l: 'Play along: two-finger shape over open strings', d: 'Alternative chugs and strums.', ex: 'v_alt_emdrone', a: () => openEx('v_alt_emdrone') }, { l: 'Play along: A drone with a sliding shape', d: 'Shoegaze glide strums.', ex: 'v_gaze_bloom', a: () => openEx('v_gaze_bloom') }] });

/* ---------- fretboard path ---------- */
const neckDemo = { bus:null, button:null, timer:null, frame:null };
function stopNeckDemo(){
  const p=neckDemo;
  if(!p.bus)return;
  clearTimeout(p.timer);cancelAnimationFrame(p.frame);killBus(p.bus);
  p.button.textContent='▶ Listen';p.button.setAttribute('aria-pressed','false');
  p.bus=p.button=null;
  if(curTab==='today')drawNeckPreview(0);
}
function neckBacking(e,t,spb,dest,beats){
  if(!e.harmony)return;
  e.harmony.forEach((pitch,i)=>pluck(pitch,t+.012*i,dest,i ? .21 : .31,Math.min(beats*spb,2.3)));
}
function previewNeck(button){
  const same=neckDemo.button===button;stopNeckDemo();if(same)return;
  const e=NECK.find(e=>e.id===button.dataset.demo);if(!e||exSkipped(e.id))return;
  if(M.running)mStop();
  ac();
  const sd=e.steps[+button.dataset.version], score=sd.build(exStat(e.id).key??e.key0);
  const p=neckDemo,spb=60/(exStat(e.id).bpm[+button.dataset.version]||sd.bpm);
  p.bus=bus();p.button=button;
  button.textContent='■ Stop';button.setAttribute('aria-pressed','true');
  const start=AU.ctx.currentTime+.12;
  for(const hit of score.ev){
    const t=start+hit.t*spb;
    if(S.ui.exopts.backing)neckBacking(hit,t,spb,p.bus,4);
    exPlayEv(hit,t,spb,p.bus,OPEN);
  }
  if(curTab==='today'){
    let last=-1;
    function follow(){
      const bar=clamp(Math.floor((AU.ctx.currentTime-start)/spb/4),0,3);
      if(bar!==last){drawNeckPreview(bar);last=bar;}
      p.frame=requestAnimationFrame(follow);
    }
    follow();
  }
  p.timer=setTimeout(stopNeckDemo,(score.L*spb+.4)*1000);
}
function neckPlayButton(e,i){
  return '<button type="button" class="btn neck-demo" aria-label="Preview '+esc(e.title)+'" aria-pressed="false" data-demo="'+e.id+'" data-version="'+i+'">▶ Listen</button>';
}
function neckInfo(e,i){
  const k=exStat(e.id).key??e.key0, sd=e.steps[i], {ev}=sd.build(k);
  return {ev, key:keyName(k,e), chords:ev.filter(n=>n.harmony).map(n=>n.chord), sd};
}
function drawNeckPreview(bar){
  const target=$('#neckBoard');if(!target)return;
  const info=neckInfo(NECK.find(e=>e.id===target.dataset.id),+target.dataset.version);
  const notes=info.ev.filter(hit=>Math.floor(hit.t/4)===bar).flatMap(hit=>hit.n);
  const markers=[...new Map(notes.map(n=>[cellKey(n.s,n.f),{s:n.s,f:n.f,k:n.lab==='1'?'chord':'note',l:nn(pcOf(n.s,n.f))}])).values()];
  const lo=Math.min(...notes.map(n=>n.f)),hi=Math.max(...notes.map(n=>n.f)),from=Math.max(1,Math.min(15,lo-1));
  const board=target.board||(target.board=makeBoard(target));
  board.draw({from,to:Math.max(from+5,hi),markers});
  $$('#neckBars button').forEach((b,i)=>b.setAttribute('aria-pressed',i===bar));
}
function renderNeckToday(){
  stopNeckDemo();
  const hero=$('#neckToday'),e=focusEx();
  hero.hidden=!e||!isEss(e.id);
  if(hero.hidden){hero.innerHTML='';return;}
  const i=nextStep(e),{key,chords,sd}=neckInfo(e,i);
  hero.innerHTML=`<div class="stack"><span class="label">Study ${ESS_IX[e.id]+1} · ${key} · ${exStat(e.id).bpm[i]||sd.bpm} bpm</span>
    <h2>${esc(e.title)}</h2><p>${esc(e.about)}</p>
    <div class="row"><button class="btn primary" data-openex="${e.id}">Play study</button>${neckPlayButton(e,i)}</div>
    <div><button class="linkbtn" data-neck-path>Browse studies →</button></div></div>
    <div class="neck-example"><div id="neckBars" role="group" aria-label="Show the notes in a bar">${chords.map((c,j)=>`<button type="button" data-neck-bar="${j}" aria-label="Bar ${j+1}, ${c}"><small>${j+1}</small> ${c}</button>`).join('')}</div>
    <div id="neckBoard" data-id="${e.id}" data-version="${i}"></div></div>`;
  drawNeckPreview(0);
}
function renderNeckPath(){
  stopNeckDemo();
  const list=essList(), next=essNext(), count=list.reduce((n,{e})=>n+e.steps.filter((_,i)=>exStat(e.id).done[i]).length,0);
  $('#neckCount').textContent=list.length?count+' of '+list.length*3+' parts complete':'All studies skipped';
  $('#neckPath').innerHTML=NECK_PAIRS.map((title,group)=>{
    const pair=list.filter(x=>Math.floor(ESS_IX[x.id]/2)===group);
    if(!pair.length)return '';
    return `<section class="neck-section"><h3>${title}</h3><div class="neck-pair">${pair.map(({e})=>{
      const st=exStat(e.id), i=nextStep(e), info=neckInfo(e,i), ix=ESS_IX[e.id];
      return `<article class="card stack neck-card">
        <div class="row"><span class="label">0${ix+1} · ${info.key}</span>${next?.id===e.id?'<span class="tag ess">Up next</span>':''}${neckPlayButton(e,i)}</div>
        <h3>${esc(e.title)}</h3><p class="muted">${esc(e.about)}</p>
        <div class="neck-parts">${e.steps.map((s,j)=>`<button data-neck="${e.id}" data-version="${j}" type="button" class="${j===i&&!st.done[j]?'current':''}"><span>${st.done[j]?'✓':j+1}</span><b>${esc(s.n)}</b><small>${st.bpm[j]||s.bpm} bpm</small><span aria-hidden="true">›</span></button>`).join('')}</div>
      </article>`;
    }).join('')}</div></section>`;
  }).join('')||'<button class="btn" data-show-skipped>Restore skipped studies</button>';
}
function renderNeckProgress(){
  const list=essList();
  $('#neckProgress').hidden=!list.length;
  $('#neckProgress').innerHTML='<h3>Fretboard fluency</h3><p class="small muted">Completed parts in each key. Pick a study to return to its last key.</p>'+list.map(({e})=>{
    const st=exStat(e.id), keys=Object.entries(st.contexts).filter(([,x])=>x.done.some(Boolean));
    return `<button class="neck-progress" data-neck="${e.id}" data-version="${nextStep(e)}"><b>${esc(e.title)}</b><span>${keys.length?keys.map(([k,x])=>nn(+k)+' '+x.done.filter(Boolean).length+'/3').join(' · '):'Start in '+keyName(st.key??e.key0,e)} ›</span></button>`;
  }).join('');
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-neck-path')){if(LN.unit)$('#lnBack').click();switchTab('learn');}
  if(b.dataset.neck)exOpen(b.dataset.neck,+b.dataset.version,curTab);
  if(b.dataset.demo)previewNeck(b);
  if(b.dataset.neckBar){stopNeckDemo();drawNeckPreview(+b.dataset.neckBar);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopNeckDemo();});

/* ---------- routines ---------- */
const ROUTINES = {
  auto: { n: "Today's plan", auto: true, blocks: [] },
  quick: { n: 'Quick · 15', blocks: [
    {tool:'exercises',ex:'neck_octaves',m:4,t:'Octave groove',d:'Lock the high answer to the bass.'},
    {tool:'exercises',ex:'neck_twins',m:5,t:'Move the hook',d:'Match the pitches on two pairs of strings.'},
    {tool:'exercises',ex:'neck_slides',m:6,t:'Slide into the next position',d:'Arrive on the beat without picking twice.'}] },
  deep: { n: 'Deep · 45', blocks: [
    {tool:'exercises',ex:'neck_sixths',m:7,t:'Two voices',d:'Bring the upper voice forward.'},
    {tool:'exercises',ex:'neck_inversions',m:8,t:'Triad inversions',d:'Track the root in each shape.'},
    {tool:'exercises',ex:'neck_shimmer',m:8,t:'Hold a pedal tone',d:'Keep the top note ringing.'},
    {tool:'exercises',ex:'neck_thirds',m:10,t:'Target the thirds',d:'Let the third settle over each change.'},
    {tool:'exercises',ex:'neck_chorus',m:12,t:'Build the chorus',d:'Switch registers without dropping the beat.'}] },
  writer: { n: 'Riff writer · 20', blocks: [
    { tool: 'voicings', m: 3, t: 'Choose a voicing', d: 'Compare a few shapes in one key. Listen for the bass and top notes.' },
    { tool: 'exercises', ex: () => 'adv_inner', step: 1, m: 5, t: 'Play-along: move the shape', d: 'Two clean runs in a row, then try the variation.' },
    { tool: 'exercises', ex: () => 'adv_inner', step: 3, m: 7, t: 'Your inner melody', d: 'Keep the outer voices still and make a new order of the four grips.' },
    { tool: 'exercises', ex: () => 'adv_motif', step: 3, m: 5, t: 'Develop a motif', d: 'Repeat a short question through the changes, then give the final bar a clear ending.' } ] }
};
function focusEx() {
  const chosen = EX.find(e => e.id === S.ui.focusEx && !exSkipped(e.id)); if (chosen) return chosen;
  const open = EX.filter(e => !exSkipped(e.id) && e.id !== 'legato' && (!e.id.startsWith('sc_') || exStat(e.id).last) && e.steps.some((_, i) => !exStat(e.id).done[i]));
  const recent = open.filter(e => isEss(e.id) && exStat(e.id).last && dayDiff(exStat(e.id).last, dayKey()) <= 7).sort((a, b) => exStat(b.id).last.localeCompare(exStat(a.id).last));
  if (recent.length) return recent[0];
  const en = essNext(); if (en) return en.e;
  const advanced = open.find(e=>/advanced/i.test(e.lvl)); if(advanced)return advanced;
  const nu = nextUnit(), linked = open.find(e => EX_UNIT[e.id] === nu.id);
  return linked || open[0] || null;
}
function autoBlocks() {
  const minutes = clamp(Math.round(S.ui.planMinutes || S.settings.goal), 5, 90), f = focusEx(), b = [];
  if(f&&isEss(f.id)){
    const step=nextStep(f),key=exStat(f.id).key??f.key0;
    const reviews=exDueList().filter(x=>isEss(x.e.id)&&!(x.e===f&&x.i===step&&x.key===key)).slice(0,minutes>=20?2:minutes>=10?1:0);
    reviews.forEach(x=>b.push({tool:'exercises',ex:x.e.id,step:x.i,key:x.key,m:2,t:'Review · '+x.e.title,d:'Try one pass without fret numbers.',recall:true}));
    // Short blocks move from a hook to a variation and back to a cold pass on the hook.
    const left=minutes-2*reviews.length, finish=Math.min(5,Math.max(1,Math.round(left/4)));
    const work=left-finish, blocks=Math.ceil(work/6);
    const pool=[f,...essList().map(x=>x.e).filter(e=>e!==f&&!exComplete(e))];
    for(let i=0;i<blocks;i++){
      const ix=Math.floor(i/3),e=pool[ix%pool.length],part=(nextStep(e)+i%3)%3;
      const transpose=5*Math.floor(ix/pool.length), k=neckMod((exStat(e.id).key??e.key0)+transpose);
      const m=Math.floor(work/blocks)+(i<work%blocks?1:0);
      b.push({tool:'exercises',ex:e.id,step:part,key:k,m,t:e.title+' · '+e.steps[part].n,d:e.steps[part].d});
    }
    b.push({tool:'exercises',ex:f.id,step,key,m:finish,t:'Play from memory',d:'Return to the opening line with the frets hidden. Use Listen first if you get stuck.',recall:true});
    return b;
  }
  if (minutes >= 15 && !exSkipped('legato') && (!f || !f.tuning || f.tuning === 'std')) b.push({ tool: 'exercises', ex: 'legato', m: 2, t: 'Warm-up', d: 'Relaxed hands and an even sound. Save the review material for its first attempt.' });
  const due = exDueList().slice(0, minutes >= 20 ? 3 : minutes >= 10 ? 1 : 0);
  due.forEach(x => b.push({ tool: 'exercises', ex: x.e.id, step: x.i, key: x.key, m: 1, t: `Review: ${x.e.title}${x.key == null ? '' : ' · ' + keyName(x.key, x.e)}`, d: 'Try the first run before listening or rehearsing.' }));
  if (minutes >= 20) {
    if (lnDue().length) b.push({tool:'learn',review:true,m:3,t:'Mixed review',d:'Recall the concepts before revealing an answer.'});
    else if(f && f.steps.some(s=>s.observe)) b.push({tool:'exercises',ex:f.id,step:f.steps.findIndex(s=>s.observe),key:f.keyed?exStat(f.id).key??f.key0:null,m:3,t:'Hear & map the sound',d:'Hear the color and locate the voice that gives it its character.'});
  }
  const spare = minutes - b.reduce((n, x) => n + x.m, 0), apply = Math.max(1, Math.floor(spare * 0.3));
  if (f) {
    const next = nextStep(f), heard = b.some(x=>x.ex === f.id && f.steps[x.step]?.observe), practice = f.steps.findIndex((s,i)=>i>=next && !s.observe && !s.create), step = heard && practice>=0 ? practice : next, creative = f.steps.findIndex(x => x.create), key = f.keyed ? exStat(f.id).key ?? f.key0 : null;
    b.push({ tool: 'exercises', ex: f.id, step, key, m: spare - apply, t: `Focus: ${f.title}`, d: 'Listen if it is unfamiliar. Work on one change or phrase until it feels comfortable.' });
    b.push({ tool: 'exercises', ex: f.id, step: creative >= 0 ? creative : step, key, m: apply, t: creative >= 0 ? 'Apply: your own riff' : 'Apply: play with less help', d: creative >= 0 ? 'Use the same shapes to make a short riff worth keeping.' : 'Turn off the guide notes, then try a short phrase from memory. Keep the musical pulse.' });
  } else b.push({ tool: 'ear', m: spare, t: 'Hear and sing', d: 'Hear the scale degree, sing it back, then find it on your guitar.' });
  return b;
}
function rtBlocks(key) { const r = ROUTINES[key]; const blocks=r.auto ? autoBlocks() : r.blocks.filter(b => !exSkipped(typeof b.ex === 'function' ? b.ex() : b.ex)); return blocks.length?blocks:autoBlocks(); }
const R = { key: null, idx: 0, rem: 0, running: false, paused: false };
function routineStart() {
  const key = S.rtPick; R.key = key; R.blocks = rtBlocks(key); R.idx = 0; R.running = true; R.paused = false; R.waiting = false; routineBlock(); renderRoutine();
}
function routineBlock() {
  const b = R.blocks[R.idx]; R.rem = b.m * 60; R.resume = null;
  R.activeEx = typeof b.ex === 'function' ? b.ex() : b.ex; R.player = null; R.unit = null;
  if (b.key != null && R.activeEx) exStat(R.activeEx).key = b.key;
  if (b.review) { openReview(); }
  else { switchTab(b.tool); if (R.activeEx) exOpen(R.activeEx, b.step, 'today'); if (b.tool === 'learn') { openUnit(nextUnit().id); R.unit = LN.unit.id; } }
  if(b.recall&&R.activeEx)setNeckRecall(true);
  if (b.setup) b.setup(); R.player = null;
  toast(`${b.t}: ${b.d}`); renderPill();
}
function routineRemember() {
  if(!R.running || !R.activeEx || P.ex?.id !== R.activeEx || $('#exPlayer').hidden)return;
  const pos=P.running?exPos():P.viewPos;
  R.player={id:P.ex.id,step:P.step,key:P.keyPc,pos,bpm:P.bpm,range:P.range?.slice()||null,labels:P.labels,recall:P.recall};
}
function routineOpenCurrent() {
  if(!R.running)return;
  const b=R.blocks[R.idx],id=R.activeEx;
  if(id){
    if(P.ex?.id===id && !$('#exPlayer').hidden)switchTab(P.host);
    else {
      const saved=R.player;
      if(saved && EX.find(e=>e.id===id)?.keyed)exStat(id).key=saved.key;
      exOpen(id,saved?.step??b.step,'today');if(!saved&&b.recall)setNeckRecall(true);
      if(saved){P.range=saved.range||null;exRebuild();P.bpm=saved.bpm;P.labels=saved.labels;P.recall=!!saved.recall;exSeek(saved.pos);renderExPlayer();}
    }
  } else if(b.review){if(LN.unit===REVIEW_UNIT)switchTab('learn');else openReview();}
  else if(b.tool==='learn' && R.unit && LN.unit?.id!==R.unit){switchTab('learn');openUnit(R.unit);}
  else switchTab(b.tool);
  window.scrollTo({top:0});
}
function routineNext() {
  if (!R.running) return;
  if (P.running) exPause(); if (M.running) mStop(); R.resume = null;
  R.waiting = false; R.paused = false; R.idx++;
  if (R.idx >= R.blocks.length) {
    const k = dayKey(); (S.routines[k] = S.routines[k] || []).push(R.key); save();
    R.running = false; R.reflect = true; exStop(); renderPill(); renderRoutine(); switchTab('today');
    toast('Session complete. What improved, and what will you try next time?'); return;
  }
  routineBlock();
}
function routineTick() {
  if (!R.running || R.paused || R.waiting) return;
  R.rem = Math.max(0, R.rem - 1);
  if (!R.rem) { R.waiting = true; chime(); toast('Time is up. Finish your phrase, then choose Next block.'); }
  renderPill(); if (curTab === 'today') renderRoutine();
}
function routinePause() {
  if (!R.running || R.waiting) return;
  if (!R.paused) {
    const playing = P.running, preview = P.preview, metro = M.running;
    if (playing) exPause();
    if (metro) mStop();
    R.resume = { ex: playing ? { id: P.ex.id, step: P.step, key: P.keyPc, pos: P.viewPos, range:JSON.stringify(P.range), preview } : null, metro };
  } else {
    const saved = R.resume;
    if (saved?.ex && !P.running && playerVisible() && P.ex?.id === saved.ex.id && P.step === saved.ex.step && P.keyPc === saved.ex.key && Math.abs(P.viewPos - saved.ex.pos) < 1e-6 && JSON.stringify(P.range)===saved.ex.range) exStart(saved.ex.preview);
    else if (saved?.metro && curTab === 'metronome' && !M.running && !P.running) mStart();
    R.resume = null;
  }
  R.paused = !R.paused; renderPill();
}
function routineStop() { if (P.running) exPause(); if (M.running) mStop(); R.running = false; R.resume = null; renderPill(); renderRoutine(); }
function renderPill() {
  const p = $('#routinePill');
  if (!R.running || S.ui.instrument!=='guitar') { p.hidden = true; updateHdrH(); return; }
  const b = R.blocks[R.idx];
  p.hidden = false; $('#rpText').textContent = `${R.idx + 1}/${R.blocks.length} · ${b.t}`;
  $('#rpTime').textContent = R.waiting ? 'Ready' : fmtTime(Math.max(0,R.rem));
  $('#rpOpen').setAttribute('aria-label',`Open current block: ${b.t}`);
  $('#rpPause').textContent = R.paused ? 'Resume' : 'Pause'; $('#rpPause').disabled = !!R.waiting;
  $('#rpSkip').textContent = R.idx === R.blocks.length - 1 ? 'Finish session' : 'Next block';

  updateHdrH();
}
function renderRoutine() {
  renderNeckToday();
  $('#rtMinutes').value = S.ui.planMinutes || S.settings.goal; $('#rtMinutes').disabled = R.running || S.rtPick !== 'auto';
  const fOpt = e => `<option value="${e.id}" ${e.id === S.ui.focusEx ? 'selected' : ''}>${esc(e.title)}</option>`;
  $('#rtFocus').innerHTML = '<option value="">Recommend a focus</option>' + `<optgroup label="Featured studies">${essList().map(x => fOpt(x.e)).join('')}</optgroup><optgroup label="Everything else">${EX.filter(e => !e.id.startsWith('sc_') && !exSkipped(e.id) && !isEss(e.id)).map(fOpt).join('')}</optgroup>`; $('#rtFocus').disabled = R.running || S.rtPick !== 'auto';
  if (!ROUTINES[S.rtPick]) S.rtPick = 'auto';
  $('#rtSeg').innerHTML = Object.entries(ROUTINES).map(([k, r]) => `<button type="button" data-k="${k}" aria-pressed="${S.rtPick === k}">${r.auto ? r.n : r.n + ' min'}</button>`).join('');
  const key = R.running ? R.key : S.rtPick, r = { n: ROUTINES[key].n, blocks: R.running ? R.blocks : rtBlocks(key) };
  const toolName = { learn: 'Learn', exercises: 'Exercise', metronome: 'Metronome', fretboard: 'Fretboard', ear: 'Ear', voicings: 'Chord Shapes', explorer: 'Scales' };
  $('#rtBlocks').innerHTML = r.blocks.map((b, i) => `<li class="${R.running && i === R.idx ? 'cur' : ''} ${R.running && i < R.idx ? 'done' : ''}"><span class="m">${R.running && i === R.idx ? fmtTime(R.rem) : b.m + ' min'}</span><div><div style="font-weight:500">${esc(b.t)} <span class="tool">· ${toolName[b.tool]}</span></div><div class="small muted">${esc(b.d)}</div></div><span></span></li>`).join('');
  $('#rtStart').textContent = R.running ? 'Go to current block' : 'Start my session';
  $('#rtHint').textContent = R.running ? 'Running. Use the bar at the top to pause or skip.' : `${r.blocks.reduce((a, b) => a + b.m, 0)} minutes, ${r.blocks.length} blocks`;
  const done = S.routines[dayKey()] || [];
  $('#rtDone').textContent = done.length ? `Done today: ${done.map(k => ROUTINES[k]?.n.split(' ·')[0] || k).join(', ')}` : '';
  renderJournal(); renderDue();
}
function renderJournal() {
  const days = Object.keys(S.journal || {}).sort(), lastK = days[days.length - 1], t = dayKey();
  let h = '';
  if (R.reflect || (S.routines[t] && !S.journal[t])) h += `<label class="f"><span>Before you go: what improved, and what will you fix next time?</span><textarea class="jnote" id="jNote" placeholder="e.g. Pentatonic box 2 clean at 96. Bar 3 shift still late."></textarea></label><div><button class="btn" type="button" id="jSave">Save note</button></div>`;
  else if (lastK) h += `<p class="small"><b>Your note from ${lastK === t ? 'today' : esc(new Date(lastK + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long' }))}:</b> ${esc(S.journal[lastK])}</p>`;
  $('#jBox').innerHTML = h;
}

/* ---------- today ---------- */
function renderTodayStats() {
  const now = new Date(); $('#todayDate').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const m = minutesOn(dayKey()); $('#stToday').textContent = m; ringSet($('#bigRing'), m / S.settings.goal);
  $('#stStreak').textContent = streak();
  let wk = 0; const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d); const mm = minutesOn(k); wk += mm; days.push({ k, m: mm, lbl: d.toLocaleDateString(undefined, { weekday: 'short' }) }); }
  $('#stWeek').textContent = wk;
  const tot = Object.values(S.days).reduce((a, d) => a + studioSeconds(d), 0); $('#stTotal').textContent = (tot / 3600).toFixed(1);
  const W = 320, H = 150, goal = S.settings.goal, mx = Math.max(goal * 1.25, ...days.map(d => d.m), 10), bw = (W - 20) / 7;
  const y = v => H - 24 - v / mx * (H - 44);
  let s = `<line x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}" stroke="var(--accent)" stroke-dasharray="4 4"/><text x="${W - 2}" y="${y(goal) - 5}" text-anchor="end" font-size="10.5" fill="var(--accent)" font-family="var(--font-mono)">goal ${goal}m</text>`;
  days.forEach((d, i) => { const x = 10 + i * bw + 6, h = Math.max(2, H - 24 - y(d.m)); const met = d.m >= goal; s += `<rect x="${x}" y="${H - 24 - h}" width="${bw - 12}" height="${h}" rx="4" fill="${met ? 'var(--accent)' : 'var(--surface-2)'}" stroke="${met ? 'none' : 'var(--fret)'}" stroke-width="1"/><text x="${x + (bw - 12) / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--muted)">${d.lbl}</text>${d.m ? `<text x="${x + (bw - 12) / 2}" y="${H - 28 - h}" text-anchor="middle" font-size="10.5" fill="var(--ink)" font-family="var(--font-mono)">${d.m}</text>` : ''}`; });
  $('#weekChart').innerHTML = s;
}
function renderWeak() {
  const items = [];
  const cells = Object.entries(S.fret.cells).filter(([, st]) => st.n >= 2).map(([k, st]) => { const [s, f] = k.split(',').map(Number); const acc = st.c / st.n, avg = st.c ? st.t / st.c : 9; return { s, f, acc, avg, score: acc - avg / 20 }; }).sort((a, b) => a.score - b.score).slice(0, 3);
  if (cells.length) items.push({ t: 'Fretboard', d: cells.map(c => `${nn(pcOf(c.s, c.f))} on ${SLONG[c.s]} (${Math.round(c.acc * 100)}%, ${c.avg.toFixed(1)}s)`).join(' · '), tab: 'fretboard' });
  else items.push({ t: 'Fretboard', d: 'No data yet. One round shows where your gaps are.', tab: 'fretboard' });
  const ea = S.ear.deg.ans; const worst = Object.entries(ea).filter(([, v]) => v.n >= 3).sort((a, b) => a[1].c / a[1].n - b[1].c / b[1].n)[0];
  items.push({ t: 'Ear', d: worst ? `Scale degree ${DEGL[worst[0]]} is your weakest (${Math.round(100 * worst[1].c / worst[1].n)}%).` : `Level ${S.ear.deg.lv} scale degrees. Try 20 questions.`, tab: 'ear' });
  const tl = S.tempo.find(t => !t.log.length) || S.tempo.slice().sort((a, b) => (a.log[a.log.length - 1]?.d || '').localeCompare(b.log[b.log.length - 1]?.d || ''))[0];
  if (tl) items.push({ t: 'Tempo', d: tl.log.length ? `${tl.name}: best ${Math.max(...tl.log.map(e => e.bpm))} bpm. Try 4 bpm faster.` : `${tl.name}: find your clean tempo and log it.`, tab: 'metronome' });
  $('#weakList').innerHTML = items.map(i => `<div class="weak"><div><div style="font-weight:500">${i.t}</div><div class="small muted">${esc(i.d)}</div></div><button class="btn" type="button" data-go="${i.tab}">Practice</button></div>`).join('');
}
function renderSkippedExercises() {
  const skipped = EX.filter(e => exSkipped(e.id));
  $('#skippedCount').textContent = `(${skipped.length})`;
  $('#skippedList').innerHTML = !$('#skippedExercises').open ? '' : skipped.length ? `<p class="small muted">Restore an exercise to show it in your library again. Your progress is kept.</p>` + skipped.map(e => `<div class="weak" data-skipped-ex="${e.id}"><div><b>${esc(e.title)}</b><div class="small muted">${esc(e.cat)} · ${esc(e.lvl)}</div></div><button class="btn sm" type="button" data-skipex="${e.id}" aria-label="Restore ${esc(e.title)}">Restore</button></div>`).join('') : '<p class="small muted">No skipped exercises.</p>';
}
function openSkippedExercises() {
  switchTab('library'); $('#skippedExercises').open = true; renderSkippedExercises();
  $('#skippedExercises').scrollIntoView({block:'center'}); $('#skippedExercises summary').focus();
}
function renderLibrary() {
  const ess = essList(), done = ess.filter(x => exComplete(x.e)).length, nx = essNext();
  const pill = x => `<button class="esspill${exComplete(x.e) ? ' done' : ''}${nx && nx.id === x.id ? ' next' : ''}" type="button" data-openex="${x.id}" title="${esc(x.e.title)}">${exComplete(x.e) ? '✓' : ESS_IX[x.id] + 1}</button>`;
  $('#essCard').innerHTML = `<div class="row" style="justify-content:space-between;align-items:baseline"><h3>Fretboard fluency</h3><span class="small muted">${done} complete · ${ess.length} studies</span></div>
    <p class="small muted" style="margin:0">Follow a riff across strings, connect positions and play through chord changes.</p>
    <div class="esspills">${ess.map(pill).join('')}</div>
    ${nx ? `<div class="weak"><div><div style="font-weight:500">Next: ${esc(nx.e.title)}</div><div class="small muted">${esc(nx.why)}</div></div><div class="ess-actions"><button class="btn primary" type="button" data-openex="${nx.id}">Practice</button><button class="btn sm" type="button" data-skipex="${nx.id}" aria-label="Too easy? Skip ${esc(nx.e.title)}" title="Move to Skipped exercises">Skip</button></div></div>` : ess.length ? '<p class="small">All available featured studies complete. Revisit them in another key, or build a new phrase from one sound.</p>' : '<p class="small">All featured studies are skipped. <button class="linkbtn" type="button" data-show-skipped>Open Skipped exercises</button> to restore one.</p>'}
    <div><button class="btn" type="button" data-go="exercises">See all studies</button> <button class="btn" type="button" data-neck-path>Listen in Learn</button></div>`;
  renderSkippedExercises(); renderPracticePlaces();
}
function renderToday() { if(!$('#guitarSetup').firstChild)$('#guitarSetup').innerHTML=studioSetup('guitar'); renderTodayStats(); renderRoutine(); renderWeak(); renderUpNext(); renderContinue(); renderPracticePlaces(); }

/* ---------- song riff library ---------- */
const RIFF_GENRES = {all:'All genres',emo:'Emo / math rock',shoegaze:'Shoegaze',indie:'Indie / post-punk',alternative:'Alternative / grunge'};
const RIFF_TUNINGS = {"standard":{"name":"E standard","notes":"E A D G B E","m":[64,59,55,50,45,40]},"eb-standard":{"name":"E♭ standard","notes":"E♭ A♭ D♭ G♭ B♭ E♭","m":[63,58,54,49,44,39]},"d-standard":{"name":"D standard","notes":"D G C F A D","m":[62,57,53,48,43,38]},"drop-d":{"name":"Drop D","notes":"D A D G B E","m":[64,59,55,50,45,38]},"drop-cs":{"name":"Drop C♯","notes":"C♯ G♯ C♯ F♯ A♯ D♯","m":[63,58,54,49,44,37]},"open-d":{"name":"Open D","notes":"D A D F♯ A D","m":[62,57,54,50,45,38]},"open-e":{"name":"Open E","notes":"E B E G♯ B E","m":[64,59,56,52,47,40]},"facgce":{"name":"FACGCE","notes":"F A C G C E","m":[64,60,55,48,45,41]},"t63-59-55-50-43-40":{"name":"E G D G B E♭","notes":"E G D G B E♭","m":[63,59,55,50,43,40]},"fs-standard":{"name":"F♯ standard","notes":"F♯ B E A C♯ F♯","m":[66,61,57,52,47,42]},"dadacse":{"name":"D A D A C♯ E","notes":"D A D A C♯ E","m":[64,61,57,50,45,38]},"t63-59-54-47-44-40":{"name":"E G♯ B F♯ B D♯","notes":"E G♯ B F♯ B D♯","m":[63,59,54,47,44,40]},"t66-61-54-54-42-42":{"name":"F♯ F♯ F♯ F♯ C♯ F♯","notes":"F♯ F♯ F♯ F♯ C♯ F♯","m":[66,61,54,54,42,42]},"t62-59-55-50-43-36":{"name":"C G D G B D","notes":"C G D G B D","m":[62,59,55,50,43,36]},"t62-58-54-46-46-39":{"name":"E♭ B♭ B♭ G♭ B♭ D","notes":"E♭ B♭ B♭ G♭ B♭ D","m":[62,58,54,46,46,39]}};
const SONG_RIFFS = [
  {"id":"song-547733","title":"Honestly?","artist":"American Football","genre":"emo","tuning":"dadacse","part":"Mike Kinsella · Lead Guitar","focus":"Open-tuning melodic movement","url":"https://www.songsterr.com/a/wsa/american-football-honestly-tab-s547733t2/r8843472"},
  {"id":"song-25202","title":"Never Meant","artist":"American Football","genre":"emo","tuning":"facgce","part":"Steve Holmes · Lead Guitar","focus":"Open strings and interlocking lines","url":"https://www.songsterr.com/a/wsa/american-football-never-meant-tab-s25202t1/r9605025"},
  {"id":"song-3412267","title":"A Dozen Roses.","artist":"Braid","genre":"emo","tuning":"standard","part":"Chris Broach (Distortion Lead)","focus":"Interlocking, angular guitar lines","url":"https://www.songsterr.com/a/wsa/braid-a-dozen-roses-tab-s3412267t1/r4488475"},
  {"id":"song-437023","title":"Killing a Camera","artist":"Braid","genre":"emo","tuning":"standard","part":"Guitar 1","focus":"Accented, driving guitar figures","url":"https://www.songsterr.com/a/wsa/braid-killing-a-camera-tab-s437023t0/r7450182"},
  {"id":"song-10230","title":"Bleed American","artist":"Jimmy Eat World","genre":"emo","tuning":"drop-d","part":"Jim Adkins · Lead Guitar 1","focus":"Tight muted rhythm","url":"https://www.songsterr.com/a/wsa/jimmy-eat-world-bleed-american-tab-s10230t0/r8916892"},
  {"id":"song-10654","title":"Sweetness","artist":"Jimmy Eat World","genre":"emo","tuning":"drop-d","part":"Jim Adkins · Lead Guitar","focus":"Drop-D rhythm and control","url":"https://www.songsterr.com/a/wsa/jimmy-eat-world-sweetness-tab-s10654t2/r9214110"},
  {"id":"song-220705","title":"Five. Eight and Ten","artist":"Mineral","genre":"emo","tuning":"standard","part":"Selected guitar part","focus":"Ringing chords and clear transitions","url":"https://www.songsterr.com/a/wsa/mineral-five-eight-and-ten-tab-s220705t0/r8136508"},
  {"id":"song-454810","title":"Gloria","artist":"Mineral","genre":"emo","tuning":"standard","part":"Scott McCarver · Distortion Guitar","focus":"Open chords and changing dynamics","url":"https://www.songsterr.com/a/wsa/mineral-gloria-tab-s454810t2/r8135290"},
  {"id":"song-637071","title":"Parking Lot","artist":"Mineral","genre":"emo","tuning":"drop-d","part":"Scott McCarver · Lead Guitar","focus":"Drop-D chord movement","url":"https://www.songsterr.com/a/wsa/mineral-parking-lot-tab-s637071t1/r8461024"},
  {"id":"song-389307","title":"Your Graduation","artist":"Modern Baseball","genre":"emo","tuning":"standard","part":"Lead Guitar · Jake Ewald","focus":"Chord changes with a moving melody","url":"https://www.songsterr.com/a/wsa/modern-baseball-your-graduation-tab-s389307t3/r9272270"},
  {"id":"song-80058","title":"In Circles","artist":"Sunny Day Real Estate","genre":"emo","tuning":"d-standard","part":"Dan Hoerner · Lead Guitar","focus":"Ringing, shifting chord shapes","url":"https://www.songsterr.com/a/wsa/sunny-day-real-estate-in-circles-tab-s80058t3/r9270162"},
  {"id":"song-55160","title":"Seven","artist":"Sunny Day Real Estate","genre":"emo","tuning":"d-standard","part":"Dan Hoerner · Lead Guitar","focus":"Angular rhythm and dynamics","url":"https://www.songsterr.com/a/wsa/sunny-day-real-estate-seven-tab-s55160t1/r10183474"},
  {"id":"song-541854","title":"Song About An Angel","artist":"Sunny Day Real Estate","genre":"emo","tuning":"d-standard","part":"Selected guitar part","focus":"Quiet-to-loud guitar textures","url":"https://www.songsterr.com/a/wsa/sunny-day-real-estate-song-about-an-angel-tab-s541854t1/r9976496"},
  {"id":"song-268996","title":"26 Is Dancier Than 4","artist":"This Town Needs Guns","genre":"emo","tuning":"t62-59-55-50-43-36","part":"Tim Guitar","focus":"Intricate open-tuning picking","url":"https://www.songsterr.com/a/wsa/this-town-needs-guns-26-is-dancier-than-4-tab-s268996t2/r7537194"},
  {"id":"song-627156","title":"Chlorine","artist":"Title Fight","genre":"emo","tuning":"standard","part":"Lead · Jamie Rhoden","focus":"Atmospheric, repeating guitar figures","url":"https://www.songsterr.com/a/wsa/title-fight-chlorine-tab-s627156t1/r8628302"},
  {"id":"song-379336","title":"Head In The Ceiling Fan","artist":"Title Fight","genre":"emo","tuning":"standard","part":"Jamie Rhoden · Lead Guitar","focus":"Slow, sustained chord texture","url":"https://www.songsterr.com/a/wsa/title-fight-head-in-the-ceiling-fan-tab-s379336t1/r9683215"},
  {"id":"song-545361","title":"Goodbye","artist":"Toe","genre":"emo","tuning":"standard","part":"Clean Guitar","focus":"Clean fingerstyle and voice separation","url":"https://www.songsterr.com/a/wsa/toe-goodbye-tab-s545361t0/r7945966"},
  {"id":"song-82969","title":"Two Moons","artist":"Toe","genre":"emo","tuning":"t63-59-54-47-44-40","part":"Mino Takaaki","focus":"A repeating alternate-tuning figure","url":"https://www.songsterr.com/a/wsa/toe-two-moons-tab-s82969t0/r7890895"},
  {"id":"song-736918","title":"Cutting My Fingers Off","artist":"Turnover","genre":"emo","tuning":"standard","part":"Selected guitar part","focus":"Ringing, melodic chord fragments","url":"https://www.songsterr.com/a/wsa/turnover-cutting-my-fingers-off-tab-s736918t0/r1471110"},
  {"id":"song-719477","title":"Dizzy On The Comedown","artist":"Turnover","genre":"emo","tuning":"standard","part":"Selected guitar part","focus":"A clean, repeating melodic hook","url":"https://www.songsterr.com/a/wsa/turnover-dizzy-on-the-comedown-tab-s719477t0/r1328591"},
  {"id":"song-13996","title":"Be Quiet And Drive (Far Away)","artist":"Deftones","genre":"shoegaze","tuning":"drop-cs","part":"Stephen Carpenter · Lead Guitar","focus":"Wide voicings and controlled sustain","url":"https://www.songsterr.com/a/wsa/deftones-be-quiet-and-drive-far-away-tab-s13996t1/r9833907"},
  {"id":"song-496078","title":"My Own Summer","artist":"Deftones","genre":"shoegaze","tuning":"drop-cs","part":"Stephen Carpenter · Guitar L","focus":"Muted lower-string groove","url":"https://www.songsterr.com/a/wsa/deftones-my-own-summer-tab-s496078t1/r2829121"},
  {"id":"song-3345163","title":"Dopamine","artist":"DIIV","genre":"shoegaze","tuning":"standard","part":"Selected guitar part","focus":"Layered, repeating guitar lines","url":"https://www.songsterr.com/a/wsa/diiv-dopamine-tab-s3345163t0/r4389815"},
  {"id":"song-754076","title":"Doused","artist":"DIIV","genre":"shoegaze","tuning":"standard","part":"Overdriven Guitar","focus":"Fast, repeating melodic picking","url":"https://www.songsterr.com/a/wsa/diiv-doused-tab-s754076t1/r7922501"},
  {"id":"song-453389","title":"Stars","artist":"Hum","genre":"shoegaze","tuning":"drop-d","part":"Matt Talbott · Guitar","focus":"Clean-to-heavy drop-D dynamics","url":"https://www.songsterr.com/a/wsa/hum-stars-tab-s453389t2/r10130958"},
  {"id":"song-1149074","title":"Sweetness and Light","artist":"Lush","genre":"shoegaze","tuning":"standard","part":"Selected guitar part","focus":"Bright, sustained chord texture","url":"https://www.songsterr.com/a/wsa/lush-sweetness-and-light-tab-s1149074t0/r5465743"},
  {"id":"song-12757","title":"Only Shallow","artist":"My Bloody Valentine","genre":"shoegaze","tuning":"open-e","part":"Kevin Shields · Lead Guitar","focus":"Open-tuned glide texture","url":"https://www.songsterr.com/a/wsa/my-bloody-valentine-only-shallow-tab-s12757t1/r7603007"},
  {"id":"song-48057","title":"Soon","artist":"My Bloody Valentine","genre":"shoegaze","tuning":"t66-61-54-54-42-42","part":"Guitar 1","focus":"An open-tuned, repeating groove","url":"https://www.songsterr.com/a/wsa/my-bloody-valentine-soon-tab-s48057t2/r9207527"},
  {"id":"song-13618","title":"When You Sleep","artist":"My Bloody Valentine","genre":"shoegaze","tuning":"eb-standard","part":"Kevin Shields · Rhythm Guitar","focus":"Ringing rhythm-guitar chords","url":"https://www.songsterr.com/a/wsa/my-bloody-valentine-when-you-sleep-tab-s13618t2/r8000051"},
  {"id":"song-4780696","title":"\"Dig\"","artist":"Nothing","genre":"shoegaze","tuning":"drop-d","part":"Lead Guitar","focus":"Drop-D chord texture","url":"https://www.songsterr.com/a/wsa/nothing-dig-tab-s4780696t0/r6319766"},
  {"id":"song-52063","title":"Vapour Trail","artist":"Ride","genre":"shoegaze","tuning":"standard","part":"Guitar 1 · Andy Bell","focus":"Moving chords with a common top voice","url":"https://www.songsterr.com/a/wsa/ride-vapour-trail-tab-s52063t0/r1144716"},
  {"id":"song-627717","title":"40 Days","artist":"Slowdive","genre":"shoegaze","tuning":"standard","part":"Neil Halstead · Rhythm Guitar","focus":"Sustained rhythm-guitar texture","url":"https://www.songsterr.com/a/wsa/slowdive-40-days-tab-s627717t2/r8605468"},
  {"id":"song-674731","title":"Alison","artist":"Slowdive","genre":"shoegaze","tuning":"standard","part":"Neil Halstead · Lead Guitar","focus":"Layered clean-guitar texture","url":"https://www.songsterr.com/a/wsa/slowdive-alison-tab-s674731t1/r9820763"},
  {"id":"song-545069","title":"Souvlaki Space Station","artist":"Slowdive","genre":"shoegaze","tuning":"standard","part":"Main Guitar","focus":"A steady part beneath delay","url":"https://www.songsterr.com/a/wsa/slowdive-souvlaki-space-station-tab-s545069t0/r568256"},
  {"id":"song-597806","title":"Sugar for the Pill","artist":"Slowdive","genre":"shoegaze","tuning":"standard","part":"Selected guitar part","focus":"Space between melodic phrases","url":"https://www.songsterr.com/a/wsa/slowdive-sugar-for-the-pill-tab-s597806t0/r6328745"},
  {"id":"song-435990","title":"When The Sun Hits","artist":"Slowdive","genre":"shoegaze","tuning":"standard","part":"Neil Halstead · Lead Guitar","focus":"A clear melody through distortion","url":"https://www.songsterr.com/a/wsa/slowdive-when-the-sun-hits-tab-s435990t1/r9704527"},
  {"id":"song-528452","title":"Ease","artist":"Whirr","genre":"shoegaze","tuning":"standard","part":"Nick Bassett","focus":"Sustain and restrained chord changes","url":"https://www.songsterr.com/a/wsa/whirr-ease-tab-s528452t0/r9637894"},
  {"id":"song-3532","title":"Banquet","artist":"Bloc Party","genre":"indie","tuning":"standard","part":"Russell Lissack · Lead Guitar","focus":"Syncopated upper-string picking","url":"https://www.songsterr.com/a/wsa/bloc-party-banquet-tab-s3532t2/r10004714"},
  {"id":"song-3257","title":"Helicopter","artist":"Bloc Party","genre":"indie","tuning":"standard","part":"Left Guitar (Kele Okereke)","focus":"Fast, tightly muted attacks","url":"https://www.songsterr.com/a/wsa/bloc-party-helicopter-tab-s3257t2/r9180949"},
  {"id":"song-9606","title":"Evil","artist":"Interpol","genre":"indie","tuning":"standard","part":"Daniel Kessler · Lead Guitar","focus":"Short, rhythmic chord stabs","url":"https://www.songsterr.com/a/wsa/interpol-evil-tab-s9606t2/r9006564"},
  {"id":"song-92807","title":"Obstacle 1","artist":"Interpol","genre":"indie","tuning":"standard","part":"Daniel Kessler · Lead Guitar","focus":"Sparse, repeating guitar figures","url":"https://www.songsterr.com/a/wsa/interpol-obstacle-1-tab-s92807t2/r9305630"},
  {"id":"song-9742","title":"PDA","artist":"Interpol","genre":"indie","tuning":"standard","part":"Paul Banks · Lead Guitar","focus":"A layered, repeating guitar part","url":"https://www.songsterr.com/a/wsa/interpol-pda-tab-s9742t2/r8824213"},
  {"id":"song-13348","title":"Dramamine","artist":"Modest Mouse","genre":"indie","tuning":"standard","part":"Isaac Brock · Lead Guitar","focus":"A repeating string-crossing motif","url":"https://www.songsterr.com/a/wsa/modest-mouse-dramamine-tab-s13348t0/r6244982"},
  {"id":"song-394","title":"Float On","artist":"Modest Mouse","genre":"indie","tuning":"standard","part":"Isaac Brock · Lead Guitar","focus":"Clipped chords and a short hook","url":"https://www.songsterr.com/a/wsa/modest-mouse-float-on-tab-s394t3/r8454690"},
  {"id":"song-84813","title":"A Forest","artist":"The Cure","genre":"indie","tuning":"standard","part":"Robert Smith · Lead Guitar","focus":"A repeating melodic figure","url":"https://www.songsterr.com/a/wsa/cure-a-forest-tab-s84813t0/r7934120"},
  {"id":"song-92","title":"Boys Don't Cry","artist":"The Cure","genre":"indie","tuning":"standard","part":"Robert Smith · Lead Guitar","focus":"Compact chords and a melodic hook","url":"https://www.songsterr.com/a/wsa/cure-boys-dont-cry-tab-s92t1/r10169787"},
  {"id":"song-6738","title":"Just Like Heaven","artist":"The Cure","genre":"indie","tuning":"standard","part":"Porl Thompson · Lead Guitar","focus":"A singing upper-register hook","url":"https://www.songsterr.com/a/wsa/cure-just-like-heaven-tab-s6738t3/r9899988"},
  {"id":"song-18218","title":"How Soon Is Now?","artist":"The Smiths","genre":"indie","tuning":"standard","part":"Johnny Marr · Guitar (Heavy Tremolo)","focus":"Tremolo pulse and sustained texture","url":"https://www.songsterr.com/a/wsa/smiths-how-soon-is-now-tab-s18218t4/r10224341"},
  {"id":"song-17973","title":"This Charming Man","artist":"The Smiths","genre":"indie","tuning":"fs-standard","part":"Johnny Marr · Lead Guitar","focus":"Jangling chord fragments","url":"https://www.songsterr.com/a/wsa/smiths-this-charming-man-tab-s17973t2/r6441694"},
  {"id":"song-19390","title":"Last Nite","artist":"The Strokes","genre":"indie","tuning":"standard","part":"Albert Hammond Jr. · Lead Guitar","focus":"Clipped rhythm and chord changes","url":"https://www.songsterr.com/a/wsa/strokes-last-nite-tab-s19390t1/r8733718"},
  {"id":"song-648336","title":"Reptilia","artist":"The Strokes","genre":"indie","tuning":"standard","part":"Nick Valensi · Lead Guitar","focus":"Tight alternate picking","url":"https://www.songsterr.com/a/wsa/strokes-reptilia-tab-s648336t1/r9303939"},
  {"id":"song-24322","title":"Someday","artist":"The Strokes","genre":"indie","tuning":"standard","part":"Albert Hammond Jr. · Lead Guitar","focus":"Interlocking guitar rhythm","url":"https://www.songsterr.com/a/wsa/strokes-someday-tab-s24322t1/r10158070"},
  {"id":"song-464897","title":"The Adults Are Talking","artist":"The Strokes","genre":"indie","tuning":"standard","part":"Nick Valensi · Lead Guitar","focus":"Interlocking melodic parts","url":"https://www.songsterr.com/a/wsa/strokes-the-adults-are-talking-tab-s464897t1/r10159064"},
  {"id":"song-30028","title":"Feel The Pain","artist":"Dinosaur Jr.","genre":"alternative","tuning":"standard","part":"Lead · J Mascis","focus":"Clean articulation and dynamics","url":"https://www.songsterr.com/a/wsa/dinosaur-jr-feel-the-pain-tab-s30028t1/r7638769"},
  {"id":"song-69946","title":"Freak Scene","artist":"Dinosaur Jr.","genre":"alternative","tuning":"standard","part":"J Mascis · Fender Jazzmaster","focus":"Ringing chords with a moving melody","url":"https://www.songsterr.com/a/wsa/dinosaur-jr-freak-scene-tab-s69946t1/r8858590"},
  {"id":"song-1368","title":"Plug In Baby","artist":"Muse","genre":"alternative","tuning":"standard","part":"Matt Bellamy · Guitar","focus":"Fast single-note picking","url":"https://www.songsterr.com/a/wsa/muse-plug-in-baby-tab-s1368t4/r10124669"},
  {"id":"song-295","title":"In Bloom","artist":"Nirvana","genre":"alternative","tuning":"standard","part":"Kurt Cobain · Guitar","focus":"Wide chord jumps","url":"https://www.songsterr.com/a/wsa/nirvana-in-bloom-tab-s295t3/r9493416"},
  {"id":"song-269","title":"Smells Like Teen Spirit","artist":"Nirvana","genre":"alternative","tuning":"standard","part":"Kurt Cobain · Main Guitar","focus":"Muted chord attacks","url":"https://www.songsterr.com/a/wsa/nirvana-smells-like-teen-spirit-tab-s269t3/r9984500"},
  {"id":"song-489","title":"Alive","artist":"Pearl Jam","genre":"alternative","tuning":"standard","part":"Stone Gossard · Rhythm Guitar","focus":"A melodic lower-string riff","url":"https://www.songsterr.com/a/wsa/pearl-jam-alive-tab-s489t0/r9108861"},
  {"id":"song-384","title":"Even Flow","artist":"Pearl Jam","genre":"alternative","tuning":"open-d","part":"Stone Gossard · Rhythm Guitar","focus":"Open-tuning groove","url":"https://www.songsterr.com/a/wsa/pearl-jam-even-flow-tab-s384t3/r8485675"},
  {"id":"song-489706","title":"Debaser","artist":"Pixies","genre":"alternative","tuning":"standard","part":"Joey Santiago · Lead Guitar","focus":"A lead hook over driving chords","url":"https://www.songsterr.com/a/wsa/pixies-debaser-tab-s489706t2/r9729433"},
  {"id":"song-6736","title":"Here Comes Your Man","artist":"Pixies","genre":"alternative","tuning":"standard","part":"Joey Santiago · Lead Guitar","focus":"Bright, articulate string crossing","url":"https://www.songsterr.com/a/wsa/pixies-here-comes-your-man-tab-s6736t2/r10171552"},
  {"id":"song-14912","title":"Where Is My Mind?","artist":"Pixies","genre":"alternative","tuning":"standard","part":"Joey Santiago · Lead Guitar (Left)","focus":"A clear upper-string hook","url":"https://www.songsterr.com/a/wsa/pixies-where-is-my-mind-tab-s14912t3/r9196509"},
  {"id":"song-51299","title":"Airbag","artist":"Radiohead","genre":"alternative","tuning":"standard","part":"Jonny Greenwood · Lead Guitar","focus":"Octave melody and sustain","url":"https://www.songsterr.com/a/wsa/radiohead-airbag-tab-s51299t1/r9646786"},
  {"id":"song-97","title":"Creep","artist":"Radiohead","genre":"alternative","tuning":"standard","part":"Jonny Greenwood · Lead Guitar","focus":"Clean-to-distorted dynamics","url":"https://www.songsterr.com/a/wsa/radiohead-creep-tab-s97t1/r10083019"},
  {"id":"song-51255","title":"Just","artist":"Radiohead","genre":"alternative","tuning":"standard","part":"Jonny Greenwood · Lead Guitar","focus":"Chromatic chord movement","url":"https://www.songsterr.com/a/wsa/radiohead-just-tab-s51255t4/r9394648"},
  {"id":"song-1367","title":"My Iron Lung","artist":"Radiohead","genre":"alternative","tuning":"t63-59-55-50-43-40","part":"Jonny Greenwood · Lead Guitar","focus":"Clean, angular picking","url":"https://www.songsterr.com/a/wsa/radiohead-my-iron-lung-tab-s1367t1/r10236872"},
  {"id":"song-16501","title":"Paranoid Android","artist":"Radiohead","genre":"alternative","tuning":"standard","part":"Thom Yorke · Rhythm Guitar","focus":"Arpeggios and string crossing","url":"https://www.songsterr.com/a/wsa/radiohead-paranoid-android-tab-s16501t5/r10261973"},
  {"id":"song-18072","title":"Cherub Rock","artist":"Smashing Pumpkins","genre":"alternative","tuning":"standard","part":"Billy Corgan · Lead Guitar","focus":"Octaves over an open-string drone","url":"https://www.songsterr.com/a/wsa/smashing-pumpkins-cherub-rock-tab-s18072t2/r10150731"},
  {"id":"song-17399","title":"Mayonaise","artist":"Smashing Pumpkins","genre":"alternative","tuning":"t62-58-54-46-46-39","part":"James Iha · Acoustic Guitar","focus":"Open-string chord color","url":"https://www.songsterr.com/a/wsa/smashing-pumpkins-mayonaise-tab-s17399t1/r10063747"},
  {"id":"song-47403","title":"Today","artist":"Smashing Pumpkins","genre":"alternative","tuning":"standard","part":"James Iha · Lead Guitar","focus":"A high-register opening hook","url":"https://www.songsterr.com/a/wsa/smashing-pumpkins-today-tab-s47403t1/r10036587"},
  {"id":"song-457","title":"My Name Is Jonas","artist":"Weezer","genre":"alternative","tuning":"eb-standard","part":"Rivers Cuomo · Lead Guitar","focus":"Rolling acoustic picking","url":"https://www.songsterr.com/a/wsa/weezer-my-name-is-jonas-tab-s457t5/r7586290"},
  {"id":"song-10122","title":"Say It Ain't So","artist":"Weezer","genre":"alternative","tuning":"eb-standard","part":"Rivers Cuomo · Lead Guitar","focus":"Clean voicings and muted accents","url":"https://www.songsterr.com/a/wsa/weezer-say-it-aint-so-tab-s10122t3/r10184978"}
];
function riffResults() {
  const o=S.ui.riffLibrary,query=o.query.trim().toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/\s+/).filter(Boolean);
  return SONG_RIFFS.filter(r=>{
    const hay=[r.title,r.artist,r.focus,r.part,RIFF_GENRES[r.genre]].join(' ').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    return (o.tuning==='all'||r.tuning===o.tuning)&&(o.genre==='all'||r.genre===o.genre)&&(!o.saved||S.repertoire.saved.includes(r.id))&&query.every(q=>hay.includes(q));
  });
}
function renderRiffs() {
  const o=S.ui.riffLibrary;
  if(!RIFF_TUNINGS[o.tuning]&&o.tuning!=='all')o.tuning='standard';
  if(!RIFF_GENRES[o.genre])o.genre='all';
  $('#riffSearch').value=o.query;
  $('#riffTuning').innerHTML='<option value="all">All tunings</option>'+Object.entries(RIFF_TUNINGS).map(([id,t])=>`<option value="${id}">${esc(t.name)} · ${SONG_RIFFS.filter(r=>r.tuning===id).length}</option>`).join('');
  $('#riffTuning').value=o.tuning;
  $('#riffSaved').setAttribute('aria-pressed',String(o.saved));
  $('#riffSavedCount').textContent=SONG_RIFFS.filter(r=>S.repertoire.saved.includes(r.id)).length;
  $('#riffGenres').innerHTML=Object.entries(RIFF_GENRES).map(([id,name])=>`<button class="btn" type="button" data-riff-genre="${id}" aria-pressed="${o.genre===id}">${esc(name)}</button>`).join('');
  const results=riffResults();
  $('#riffCount').textContent=`${results.length}${o.saved?' saved':results.length===SONG_RIFFS.length?'':' of '+SONG_RIFFS.length} riff${results.length===1?'':'s'}${o.tuning==='all'?' · all tunings':' · '+RIFF_TUNINGS[o.tuning].name}`;
  $('#riffReset').hidden=!o.query&&o.genre==='all'&&o.tuning==='standard'&&!o.saved;
  $('#riffList').innerHTML=results.map(r=>{
    const saved=S.repertoire.saved.includes(r.id),t=RIFF_TUNINGS[r.tuning];
    return `<article class="riff-row" data-riff="${r.id}"><div class="riff-title"><span class="small muted">${esc(r.artist)} · ${RIFF_GENRES[r.genre]}</span><h3>${esc(r.title)}</h3><p class="riff-cue">${esc(r.focus)}</p><span class="small muted">${esc(r.part)}</span></div><div class="riff-tuning"><b>${esc(t.name)}</b><code aria-label="Strings, low to high: ${esc(t.notes)}">${esc(t.notes)}</code></div><div class="riff-actions"><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(r.title)} by ${esc(r.artist)} on Songsterr, new tab">Open tab ↗</a><button class="btn riff-save" type="button" data-save-riff="${r.id}" aria-pressed="${saved}" aria-label="${saved?'Remove':'Save'} ${esc(r.title)} ${saved?'from':'to'} your saved riffs" title="${saved?'Remove from saved':'Save for practice'}">${saved?'★':'☆'}</button></div></article>`;
  }).join('');
  $('#riffList').hidden=!results.length;
  $('#riffEmpty').hidden=!!results.length;
  const savedCount=SONG_RIFFS.filter(r=>S.repertoire.saved.includes(r.id)).length;
  $('#riffEmptyTitle').textContent=o.saved&&!savedCount?'Your next riffs start here':'No riffs match these filters';
  $('#riffEmptyText').textContent=o.saved&&!savedCount?'Use the star beside a song to keep it here for practice.':'Try a different tuning or genre, or clear your search.';
  $('#riffShowAll').textContent=o.saved&&!savedCount?'Browse E standard':'Clear filters · all tunings';
}
$('#riffSearch').oninput=e=>{S.ui.riffLibrary.query=e.target.value;save();renderRiffs();};
$('#riffTuning').onchange=e=>{S.ui.riffLibrary.tuning=e.target.value;save();renderRiffs();};
$('#riffSaved').onclick=()=>{S.ui.riffLibrary.saved=!S.ui.riffLibrary.saved;save();renderRiffs();};
$('#riffGenres').onclick=e=>{
  const b=e.target.closest('[data-riff-genre]');if(!b)return;
  S.ui.riffLibrary.genre=b.dataset.riffGenre;save();renderRiffs();$(`#riffGenres [data-riff-genre="${S.ui.riffLibrary.genre}"]`).focus({preventScroll:true});
};
$('#riffReset').onclick=()=>{Object.assign(S.ui.riffLibrary,{query:'',genre:'all',tuning:'standard',saved:false});save();renderRiffs();$('#riffSearch').focus({preventScroll:true});};
$('#riffShowAll').onclick=()=>{
  const o=S.ui.riffLibrary,emptySaved=o.saved&&!SONG_RIFFS.some(r=>S.repertoire.saved.includes(r.id));
  Object.assign(o,{query:'',genre:'all',tuning:emptySaved?'standard':'all',saved:emptySaved?false:o.saved});save();renderRiffs();$('#riffSearch').focus({preventScroll:true});
};
$('#riffList').onclick=e=>{
  const b=e.target.closest('[data-save-riff]');if(!b)return;
  const id=b.dataset.saveRiff,visible=$$('#riffList [data-save-riff]'),index=visible.indexOf(b),saved=S.repertoire.saved;
  if(saved.includes(id))S.repertoire.saved=saved.filter(x=>x!==id);else saved.push(id);
  save();renderRiffs();
  const next=$(`#riffList [data-save-riff="${id}"]`)||$$('#riffList [data-save-riff]')[index]||$$('#riffList [data-save-riff]').at(-1)||$('#riffSaved');
  next.focus({preventScroll:true});
};

/* ---------- tabs ---------- */
const PRIMARY_TABS = ['today', 'learn', 'library', 'progress'];
const LIBRARY_TABS = ['library', 'bass', 'drums', 'songs', 'exercises', 'voicings', 'fretboard', 'ear', 'explorer', 'rhythm'];
const TABS = [...PRIMARY_TABS, ...LIBRARY_TABS.filter(t => t !== 'library'), 'metronome', 'tuner'];
const scopedPages=[...PRIMARY_TABS,'metronome','tools'];
function validRoute(t){const [part,page,...rest]=t.split('/');return TABS.includes(t) || (!rest.length && ['bass','drums'].includes(part) && scopedPages.includes(page));}
function tabFromHash(){let t=location.hash.slice(1);
  if(APP && APP!=='guitar' && scopedPages.includes(t))t=studioRoute(APP,t);
  if(APP && (!validRoute(t) && t!=='riffs' || studioOf(t)!==APP))return studioRoute(APP,'today');
  return t==='riffs'?'voicings':validRoute(t)?t:studioRoute(['bass','drums'].includes(S.ui.instrument)?S.ui.instrument:'guitar','today');}
function navTo(page){switchTab(studioRoute(S.ui.instrument,page));}
function switchTab(t, fromHash) {
  if(!validRoute(t) || APP && APP!==studioOf(t))t=studioRoute(APP || 'guitar','today');
  const part=studioOf(t), section=t.includes('/')?t.split('/')[1]:t;
  const dashboard=t.includes('/') && (PRIMARY_TABS.includes(section) || section==='tools');
  const primary=dashboard?section:(['bass','drums'].includes(t)?(BAND.includes(bandStudy(part))?'library':'learn'):LIBRARY_TABS.includes(t)?'library':section);
  stopReference();stopNeckDemo();
  if(part!==S.ui.instrument){
    if(R.running && !R.waiting && !R.paused)routinePause();
    if(M.running)mStop();
    if(X.drone)xDrone();
    if(T.drone)drToggle();
    S.ui.instrument=part;save();
  }
  if (bandRun) bandStop();
  if (curTab === 'voicings' && t !== 'voicings') voStop();
  if (curTab === 'ear' && t !== 'ear') { clearTimeout(E.nextT); killBus(E.bus); }
  if (curTab === (P.host || 'exercises') && t !== curTab) { routineRemember(); if(P.running)exPause(); else practiceRemember(); }
  if (curTab === 'tuner' && t !== 'tuner') { if (T.listening) tnStop(); if (T.refTone) { clearInterval(T.refTone); T.refTone = null; } }
  if (curTab === 'explorer' && t !== 'explorer' && X.bus) { killBus(X.bus); X.bus = null; $('#xPlay').textContent = 'Play this position'; }
  curTab=t;
  $('#studioPicker').value=part;$('#studioDesc').textContent=STUDIOS[part].subtitle;
  $('#routinePill').hidden=part!=='guitar' || !R.running;
  $('.toolbtn[data-go="tuner"]').hidden=part!=='guitar';
  $('#sLefty').closest('label').hidden=part!=='guitar';$('#sAcc').closest('label').hidden=part==='drums';$('#sA4').closest('label').hidden=part==='drums';
  $$('.toolbtn').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.go===section));
  $$('.tab').forEach(btn=>{const active=btn.dataset.tab===primary;btn.setAttribute('aria-selected',active);btn.tabIndex=active || (!PRIMARY_TABS.includes(primary) && btn.dataset.tab==='today')?0:-1;});
  TABS.forEach(n=>{$('#view-'+n).hidden=dashboard || n!==section;});
  $('#studioPage').hidden=!dashboard;
  if(!fromHash && location.hash!=='#'+t){try{history.pushState(null,'','#'+t);}catch(e){location.hash=t;}}
  if(dashboard)$('#studioPage').innerHTML=studioPage(part,section);
  else ({bass:()=>renderBand('bass'),drums:()=>renderBand('drums'),songs:renderRiffs,library:renderLibrary,progress:renderProgress,today:renderToday,learn:renderLearn,exercises:renderExercises,metronome:renderMetro,fretboard:renderFret,ear:renderEar,voicings:renderVoicings,explorer:renderExplorer,rhythm:renderRhythm,tuner:renderTuner})[section]();
  $('#libraryNav').hidden=part!=='guitar' || !LIBRARY_TABS.includes(t) || playerVisible();
  $$('#libraryNav [data-go]').forEach(btn=>btn.setAttribute('aria-current',btn.dataset.go===t?'page':'false'));
  if(!$('#libraryNav').hidden)$('#libraryNav [aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  renderHeaderStats();renderMini();
  $('.tab[aria-selected="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function renderProgress(){ renderNeckProgress(); $('#bandProgress').hidden=true;renderTodayStats();$('#progressHistory').appendChild($('#exHist'));$('#exHist').hidden=false;renderExHist(); }
function refreshAll() { renderHeaderStats(); renderBpm(); switchTab(curTab, true); applySettingsUI(); }
function updateHdrH() { const h = $('#top').offsetHeight; document.documentElement.style.setProperty('--hdr-h', h + 'px'); }

/* ---------- settings ---------- */
function applySettingsUI() {
  $('#sGoal').value = S.settings.goal; $('#sAcc').value = S.settings.acc; $('#sLefty').checked = S.settings.lefty;
  $('#sA4').value = S.settings.a4;
}
function closeSettings() { $('#settings').hidden = true; $('#openSettings').focus(); }
document.addEventListener('keydown', e => {
  if ($('#settings').hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeSettings(); return; }
  if (e.key !== 'Tab') return;
  const fields = $$('#settings button, #settings input, #settings select').filter(n => !n.disabled && !n.hidden && n.offsetParent !== null);
  const first = fields[0], last = fields[fields.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/* ---------- events ---------- */
$$('.tab').forEach(b => b.addEventListener('click', () => navTo(b.dataset.tab)));
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; if(b.dataset.go==='metronome')navTo('metronome');else switchTab(b.dataset.go); if (b.dataset.drone) $('#drGo').scrollIntoView({ block: 'center' }); });
window.addEventListener('hashchange', () => { const h = tabFromHash(); if (h !== curTab) switchTab(h, true); });
function navOrientation() { $('.tabs .inner').setAttribute('aria-orientation', matchMedia('(min-width:1100px)').matches ? 'vertical' : 'horizontal'); }
navOrientation();
window.addEventListener('resize', () => { updateHdrH(); navOrientation(); });
function bandField(name){return (curTab==='bass'||curTab==='drums')?$('#view-'+curTab+' [data-band="'+name+'"]'):null;}
$('#miniPlay').onclick=()=>{const b=bandField('play');if(b)b.click();else if(playerVisible())exToggle();else mToggle();};
$('#mPlay').onclick=mToggle;
function adjustMiniTempo(delta){
  const input=bandField('tempo');
  if(input){input.value=clamp(Number(input.value)+delta,35,200);input.dispatchEvent(new Event('change',{bubbles:true}));}
  else if(playerVisible())exSetBpm(P.bpm+delta);
  else setBpm(S.metro.bpm+delta);
}
$('#miniMinus').onclick=()=>adjustMiniTempo(-1);$('#miniPlus').onclick=()=>adjustMiniTempo(1);
$('#miniBpm').onclick=()=>{const input=bandField('tempo');if(input){input.focus();input.select();}else if(playerVisible())$('#pBpm').click();else navTo('metronome');};
$('#mMinus').onclick = () => setBpm(S.metro.bpm - 1); $('#mPlus').onclick = () => setBpm(S.metro.bpm + 1);
$('#mMinus5').onclick = () => setBpm(S.metro.bpm - 5); $('#mPlus5').onclick = () => setBpm(S.metro.bpm + 5);
$('#bpmSlider').oninput = e => setBpm(+e.target.value);
$('#mTap').onclick = () => {
  const now = performance.now(); if (M.taps.length && now - M.taps[M.taps.length - 1] > 2000) M.taps = [];
  M.taps.push(now); if (M.taps.length > 6) M.taps.shift();
  if (M.taps.length >= 2) { const iv = []; for (let i = 1; i < M.taps.length; i++) iv.push(M.taps[i] - M.taps[i - 1]); setBpm(60000 / (iv.reduce((a, b) => a + b, 0) / iv.length)); }
};
$('#beats').addEventListener('click', e => { const b = e.target.closest('.beat'); if (!b) return; const i = +b.dataset.i; const order = [3, 2, 1, 0]; const cur = S.metro.accents[i]; S.metro.accents[i] = order[(order.indexOf(cur) + 1) % 4]; save(); renderBeats(); });
$('#mSig').onchange = e => { const [n, d] = e.target.value.split('/').map(Number); S.metro.num = n; S.metro.den = d; S.metro.accents = defaultAccents(n, d); if (M.beat >= n) M.beat = 0; save(); renderMetro(); if (d === 8) toast('In 6/8 and 7/8 the tempo counts 8th notes.'); };
$('#mSub').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.metro.sub = +b.dataset.v; save(); renderMetro(); });
$('#mSound').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.metro.sound = b.dataset.v; save(); renderMetro(); });
$('#mDrum').onchange = e => { S.metro.drum = e.target.value; save(); };
$('#mSwing').oninput = e => { S.metro.swing = +e.target.value; $('#mSwingV').textContent = S.metro.swing + '%'; save(); };
$('#mCount').onchange = e => { S.metro.countIn = e.target.checked; save(); };
const numIn = (id, obj, key, a, b) => { $(id).onchange = e => { obj()[key] = clamp(Math.round(+e.target.value || a), a, b); e.target.value = obj()[key]; save(); }; };
$('#trOn').onchange = e => { S.metro.trainer.on = e.target.checked; save(); if (e.target.checked) toast('Speed trainer on. It starts from your From tempo when you press Start.'); };
numIn('#trStart', () => S.metro.trainer, 'start', 30, 260); numIn('#trTarget', () => S.metro.trainer, 'target', 30, 260);
numIn('#trStep', () => S.metro.trainer, 'step', 1, 20); numIn('#trEvery', () => S.metro.trainer, 'every', 1, 32);
$('#gpOn').onchange = e => { S.metro.gap.on = e.target.checked; save(); };
numIn('#gpPlay', () => S.metro.gap, 'play', 1, 16); numIn('#gpMute', () => S.metro.gap, 'mute', 1, 16);
$('#tlAdd').onclick = () => { const v = $('#tlNew').value.trim(); if (!v) { $('#tlNew').focus(); toast('Type an exercise name first'); return; } S.tempo.push({ id: 't' + Date.now(), name: v.slice(0, 80), log: [] }); $('#tlNew').value = ''; save(); renderTempoLog(); };
$('#tlog').addEventListener('click', e => {
  const btn = e.target.closest('button'); if (!btn) return; const id = btn.closest('.item').dataset.id; const t = S.tempo.find(x => x.id === id); if (!t) return;
  if (btn.dataset.act === 'log') { const prev = t.log.length ? Math.max(...t.log.map(x => x.bpm)) : 0; const today = dayKey(); const ex = t.log.find(x => x.d === today); if (ex) ex.bpm = Math.max(ex.bpm, S.metro.bpm); else t.log.push({ d: today, bpm: S.metro.bpm }); save(); renderTempoLog(); toast(S.metro.bpm > prev ? (prev ? `New best for ${t.name}: ${S.metro.bpm} bpm` : `Logged ${S.metro.bpm} bpm`) : `Logged ${S.metro.bpm} bpm`); }
  else { if (t.log.length) setBpm(Math.max(...t.log.map(x => x.bpm))); else { S.tempo = S.tempo.filter(x => x.id !== id); save(); renderTempoLog(); } }
});
// fretboard
$('#fMode').addEventListener('click', e => { const b = e.target.closest('button'); if (b) fSetMode(b.dataset.v); });
$('#fStr').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const o = fOpts(); o.strings[+b.dataset.s] = !o.strings[+b.dataset.s]; save(); F.q = null; F.all = null; fNewRound(); renderFret(); });
$('#fIvSet').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const o = fOpts(); const k = b.dataset.iv; o.ivSet = o.ivSet.includes(k) ? o.ivSet.filter(x => x !== k) : o.ivSet.concat(k); save(); F.q = null; renderFret(); });
$('#fRange').onchange = e => { fOpts().range = e.target.value; save(); F.q = null; F.all = null; fNewRound(); renderFret(); };
$('#fNat').onchange = e => { fOpts().nat = e.target.checked; save(); F.q = null; F.all = null; fNewRound(); renderFret(); };
$('#fBelow').addEventListener('click', e => { const b = e.target.closest('[data-pc]'); if (b) fName(+b.dataset.pc); });
// ear
$('#eMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.ui.emode = b.dataset.v; save(); E.q = null; clearTimeout(E.nextT); killBus(E.bus); renderEar(); });
$('#eLevel').onchange = e => { eS().lv = +e.target.value; eS().recent = []; save(); E.q = null; renderEar(); };
$('#eAns').addEventListener('click', e => { const b = e.target.closest('button'); if (b) eAnswer(+b.dataset.i); });
$('#ePlay').onclick = () => eNew();
$('#eNext').onclick = () => eNew();
$('#eReplay').onclick = () => { if (E.q) ePlayQ(false); else eNew(); };
$('#eCad').onclick = () => { ac(); killBus(E.bus); E.bus = bus(); cadence(AU.ctx.currentTime + 0.05, E.bus); };
// changes
// explorer
$('#xKey').onchange = e => { S.ui.xkey = +e.target.value; save(); renderExplorer(); };
$('#xScale').onchange = e => { S.ui.xscale = e.target.value; save(); renderExplorer(); };
$('#xLab').onchange = e => { S.ui.xlab = e.target.value; save(); drawExplorer(); };
$('#xChord').onchange = e => { S.ui.xchord = e.target.checked; save(); drawExplorer(); };
$('#rEx').addEventListener('click', e => { const c = e.target.closest('[data-ex]'); if (c) exOpen(c.dataset.ex); });
$('#xEx').addEventListener('click', e => { const c = e.target.closest('[data-ex]'); if (!c) return; const x = EX.find(q => q.id === c.dataset.ex); if (x && x.keyed) { exStat(x.id).key = S.ui.xkey; save(); } exOpen(c.dataset.ex); });
$('#xPos').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.ui.xpos = +b.dataset.p; save(); renderExplorer(); });
$('#xPlay').onclick = xPlay; $('#xDrone').onclick = xDrone;
// chord reference
$('#chordRoot').onchange = e => {
  const value = e.target.value; voStop();
  if (S.ui.chordRef.group === 'open') S.ui.chordRef.openRoot = value;
  if (value !== 'all') S.ui.voKey = +value;
  save(); renderVoicings(); $('#chordRoot').focus({preventScroll:true});
};
$('#chordGroup').addEventListener('click', e => {
  const b = e.target.closest('[data-group]'); if (!b) return;
  const group = b.dataset.group; voStop(); S.ui.chordRef.group = group; save(); renderVoicings();
  $(`#chordGroup [data-group="${group}"]`).focus({preventScroll:true});
});
$('#chordGroup').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault(); $(`#chordGroup [data-group="${S.ui.chordRef.group === 'open' ? 'movable' : 'open'}"]`).click();
});
[['#chordGenre','genre'],['#chordLabels','labels']].forEach(([id,key])=>{ $(id).onchange = e => { voStop(); S.ui.chordRef[key] = e.target.value; save(); renderVoicings(); }; });
$('#chordExtrasSummary').addEventListener('click', () => { S.ui.chordRef.extras = !$('#chordExtras').open; save(); });
$('#chordCards').addEventListener('click', e => {
  const reset = e.target.closest('#chordReset');
  if (reset) { voStop(); if (reset.dataset.movable === 'true') S.ui.chordRef.group = 'movable'; S.ui.chordRef.genre = 'all'; save(); renderVoicings(); $('#chordRoot').focus({preventScroll:true}); return; }
  const study = e.target.closest('[data-study]');
  if (study) { const shape = VO.results[+study.dataset.index], lesson = EX.find(x=>x.id === study.dataset.study); voStop(); if (lesson.keyed) exStat(lesson.id).key = shape.root; exOpen(lesson.id,0,'voicings'); return; }
  const b = e.target.closest('[data-chord-sound]'); if (!b) return;
  if (VO.preview === b.dataset.chordSound) { voStop(); return; }
  const shape = VO.results[+b.dataset.index]; vSound({tune:'std'},shape.move,b.dataset.mode); VO.preview = b.dataset.chordSound; voPreviewState();
});
// learn
$('#lnUnits').addEventListener('click', e => { const b = e.target.closest('[data-unit]'); if (b) openUnit(b.dataset.unit); });
$('#lnBack').onclick = () => { $('#lnUnit').hidden = true; $('#lnPath').hidden = false; LN.unit = null; renderPath(); };
$('#lnTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLnTab(b.dataset.v); });
$('#lnPrev').onclick = () => { if (LN.card > 0) { LN.card--; renderCard(); } };
$('#lnNext').onclick = () => { if (LN.card < LN.unit.cards.length - 1) { LN.card++; renderCard(); } else setLnTab('quiz'); };
$('#qzAns').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) qzAnswer(+b.dataset.i); });
$('#qzNext').onclick = qzNext;
$('#qzSkip').onclick = () => { if (!QZ.answered && !QZ.done) { const q = QZ.qs[QZ.i]; if (q.type === 'mc') $$('#qzAns button').forEach((b, k) => b.classList.toggle('ok', k === q.answer)); qzFinish(false); } };
$('#qzEndBtns').addEventListener('click', e => { const b = e.target.closest('[data-qz]'); if (!b) return; const a = b.dataset.qz; if (a === 'retry') qzStart(); else if (a === 'lesson') { LN.card = 0; setLnTab('lesson'); } else if (a === 'practice') setLnTab('practice'); else if (a === 'next') { const i = UNITS.indexOf(LN.unit); openUnit(UNITS[i + 1].id); } else if (a === 'path') { $('#lnBack').click(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-review]'); if (b) { openReview(); return; } const c = e.target.closest('[data-cold]'); if (c) { const x = exDueList()[0]; if (x) exResume(x.e.id, x.i, x.key); } });
$('#lnPractice').addEventListener('click', e => { const b = e.target.closest('[data-prac]'); if (b) LN.unit.practice[+b.dataset.prac].a(); });
document.addEventListener('click', e => { const b = e.target.closest('[data-openunit]'); if (!b) return; switchTab('learn'); openUnit(b.dataset.openunit); });
// exercises
$('#exSearch').oninput = e => { S.ui.exQuery = e.target.value; save(); renderExLib(); };
$('#exList').addEventListener('toggle', e => { if (e.target.id === 'exMore') { S.ui.exMore = e.target.open; save(); } }, true);
$('#exList').addEventListener('click', e => { if (e.target.closest('#exClearSearch')) { S.ui.exQuery = ''; save(); renderExLib(); $('#exSearch').focus(); return; } const c = e.target.closest('[data-ex]'); if (c) exOpen(c.dataset.ex); });
$('#exRecent').addEventListener('click', e => { const c = e.target.closest('[data-ex]'); if (c) exOpen(c.dataset.ex); });
$('#exHist').addEventListener('change', e => { if (e.target.id === 'exHistFilter') { S.ui.histFilter = e.target.value; save(); renderExHist(); } });
document.addEventListener('click', e => { const r = e.target.closest('[data-res]'); if (r) { e.stopPropagation(); exResume(r.dataset.res, r.dataset.step, r.dataset.key); } }, true);
$('#pFav').onclick = () => { const id = P.ex && P.ex.id; if (!id) return; const i = S.exfav.indexOf(id); if (i >= 0) S.exfav.splice(i, 1); else S.exfav.unshift(id); save(); renderExHistPanel(); toast(i >= 0 ? 'Removed from favorites.' : 'Added to favorites. It shows at the top of the library.'); };
$('#pHist').addEventListener('click', e => { const b = e.target.closest('[data-gostep]'); if (!b) return; exLoad(+b.dataset.gostep); renderExPlayer(); });
$('#pHistWrap').addEventListener('toggle', () => { S.ui.histOpen = $('#pHistWrap').open; save(); });
$('#pBack').onclick = () => {
  routineRemember();
  const origin = P.origin, e = P.ex; exStop(); $('#exPlayer').hidden = true;
  if (origin === 'voicings' && e.voicing && e.keyed) { S.ui.voKey = exKey(); save(); }
  if (P.host === 'explorer') { if (e && e.scale) { S.ui.xscale = e.scale; if (e.keyed) S.ui.xkey = exKey(); save(); } $('#xMain').hidden = false; }
  if (P.host === 'rhythm') $('#rMain').hidden = false;
  $('#exLib').hidden = false;
  switchTab(TABS.includes(origin) ? origin : P.host || 'exercises'); window.scrollTo({ top: 0 });
};
function skipExercise(id) {
  const skipped = exSkipped(id), selected = P.ex?.id === id && !$('#exPlayer').hidden;
  S.exskip = skipped ? S.exskip.filter(x=>x!==id) : [...S.exskip,id];
  if (!skipped && S.ui.focusEx === id) S.ui.focusEx = '';
  save();
  if (!skipped && selected) {
    if (playerVisible()) $('#pBack').click();
    else {
      exStop(); $('#exPlayer').hidden = true;
      $('#exLib').hidden = false; $('#xMain').hidden = false; $('#rMain').hidden = false;
    }
  }
  if (!skipped && R.running) {
    const keep = b => (typeof b.ex === 'function' ? b.ex() : b.ex) !== id, active = R.activeEx === id;
    R.idx = R.blocks.slice(0,R.idx).filter(keep).length; R.blocks = R.blocks.filter(keep);
    if (active) { R.idx--; routineNext(); } else renderPill();
  }
  renderLibrary();
  if (!P.running) {
    if (curTab === 'today') renderToday();
    else if (curTab === 'exercises' && $('#exPlayer').hidden) renderExLib();
    else if (curTab === 'rhythm' && $('#exPlayer').hidden) renderRhythm();
    else if (curTab === 'explorer' && $('#exPlayer').hidden) renderExplorer();
    else if (curTab === 'voicings') renderVoicings();
    else if (curTab === 'progress') renderProgress();
  }
  if (curTab === 'library') {
    const next = skipped ? $('#skippedList [data-skipex]') || $('#skippedExercises summary') : $('#essCard .ess-actions [data-openex]') || $('#skippedExercises summary');
    next.focus();
  }
  toast(skipped ? 'Exercise restored.' : 'Moved to Skipped exercises.');
}
$('#skippedExercises').addEventListener('toggle', renderSkippedExercises);
document.addEventListener('click',e=>{if(e.target.closest('[data-show-skipped]'))openSkippedExercises();});
$('#pSkip').onclick = () => skipExercise(P.ex.id);
document.addEventListener('click',e=>{const b=e.target.closest('[data-skipex]');if(b)skipExercise(b.dataset.skipex);});
$('#pFocusPick').onclick = () => { S.ui.focusEx = S.ui.focusEx === P.ex.id ? '' : P.ex.id; if(S.ui.focusEx)S.exskip=S.exskip.filter(id=>id!==P.ex.id); save(); renderExPlayer(); toast(S.ui.focusEx ? 'Your next session will focus on this exercise.' : 'Automatic practice recommendations restored.'); };
$('#pSteps').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (!b) return; exLoad(+b.dataset.step); $('#pNextStep').hidden = true; renderExPlayer(); });
$('#pFingers').onchange = e => { S.ui.exopts.fingers = e.target.checked; save(); renderExTransport(); exDraw(exPos()); exBoard(P.running ? evIndexAt(Math.min(exPos(), P.L - 1e-6)) : P.cursor); };
$('#pPlay').onclick = exToggle;
$('#pClearSelection').onclick = () => { exSetSelection(null,true);$('#pCanvas').focus({preventScroll:true}); };
$('#pRestart').onclick = () => { const run = P.running, preview = P.preview; exStop(); if (run) exStart(preview); else practiceRemember(); };
$('#savedPractice').addEventListener('toggle',renderPracticePlaces);
document.addEventListener('click',e=>{
  const open=e.target.closest('[data-spot-open]'),remove=e.target.closest('[data-spot-remove]');
  if(open)practiceRestore(S.practice.spots[+open.dataset.spotOpen]);
  if(remove){S.practice.spots.splice(+remove.dataset.spotRemove,1);save();renderPracticePlaces();}
  if(e.target.closest('#practiceResumeOpen'))practiceRestore(S.practice.resume);
});
function exBarCancel(){clearTimeout(P.barHold);P.barDrag=null;$$('#pBars .selecting').forEach(b=>b.classList.remove('selecting'));}
$('#pBars').addEventListener('click',e=>{if(P.barSuppressClick&&e.detail)return;const b=e.target.closest('[data-bar]');if(b)exJumpBar(+b.dataset.bar,e.shiftKey);});
$('#pBars').addEventListener('keydown',e=>{
  const b=e.target.closest('[data-bar]');if(!b)return;
  if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
    e.preventDefault();e.stopPropagation();const max=Math.ceil(P.L/P.bar)-1,index=e.key==='Home'?0:e.key==='End'?max:clamp(+b.dataset.bar+(e.key==='ArrowRight'?1:-1),0,max);
    $(`#pBars [data-bar="${index}"]`).focus();
  }
});
$('#pBars').addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-bar]');if(!b||e.button||e.isPrimary===false)return;
  exBarCancel();P.barBrowseUntil=Date.now()+5000;P.barSuppressClick=false;
  const d=P.barDrag={id:e.pointerId,start:+b.dataset.bar,end:+b.dataset.bar,x:e.clientX,y:e.clientY,touch:e.pointerType==='touch',moved:false};
  if(d.touch)P.barHold=setTimeout(()=>{
    if(P.barDrag!==d)return;d.moved=true;P.barSuppressClick=true;P.barAnchor=d.start;exSetSelection(exTabBars(d.start,d.start));
  },350);
});
$('#pBars').addEventListener('pointermove',e=>{
  const d=P.barDrag;if(!d||d.id!==e.pointerId)return;
  if(d.touch){if(!d.moved&&(Math.abs(e.clientX-d.x)>8||Math.abs(e.clientY-d.y)>8))exBarCancel();return;}
  if(Math.abs(e.clientX-d.x)<6)return;
  const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('#pBars [data-bar]');if(!b)return;
  if(!d.moved){d.moved=true;P.barSuppressClick=true;$('#pBars').setPointerCapture(e.pointerId);}
  const index=+b.dataset.bar;if(index===d.end&&P.range)return;d.end=index;P.barAnchor=d.start;exSetSelection(exTabBars(d.start,index));
});
function exBarEnd(){const moved=P.barDrag?.moved;exBarCancel();if(moved){P.barSuppressClick=true;setTimeout(()=>{P.barSuppressClick=false;},350);}}
$('#pBars').addEventListener('pointerup',e=>{
  const d=P.barDrag;
  // A tap that stops touch scrolling may never generate a click.
  if(d?.touch&&d.id===e.pointerId&&!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<9){
    d.moved=true;
    exJumpBar(d.start,false);
  }
  exBarEnd();
});
window.addEventListener('pointerup',exBarEnd);
$('#pBars').addEventListener('pointercancel',exBarEnd);
$('#pBars').addEventListener('lostpointercapture',exBarCancel);
$('#pBars').addEventListener('wheel',()=>{P.barBrowseUntil=Date.now()+5000;},{passive:true});
$('#pBars').addEventListener('contextmenu',e=>{if(P.barDrag?.moved)e.preventDefault();});
window.addEventListener('blur',exBarCancel);
$('#pScroll').addEventListener('input', e => exSeek(+e.target.value));
$('#pScroll').addEventListener('keydown', e => {
  const moves = { ArrowLeft: -1, ArrowRight: 1, PageUp: -P.bar, PageDown: P.bar };
  if (e.key in moves || e.key === 'Home' || e.key === 'End') {
    e.preventDefault(); e.stopPropagation();
    exSeek(e.key === 'Home' ? 0 : e.key === 'End' ? P.L : (P.running ? exPos() : P.viewPos) + moves[e.key]);
  }
});
$('#pCanvas').addEventListener('wheel', e => {
  const delta = e.deltaX || (e.shiftKey ? e.deltaY : 0); if (!delta) return;
  e.preventDefault(); const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? $('#pCanvas').clientWidth : 1;
  exSeek((P.running ? exPos() % P.L : P.viewPos) + delta * scale / P.ppb);
}, { passive: false });
function exTabCancel() {
  P.tabTap=null;
  const d=P.tabDrag;if(!d)return;
  cancelAnimationFrame(P.tabAuto);P.tabDrag=null;P.tabView=d.originalView;
  exDraw(P.running?exPos():P.viewPos);
}
function exTabUpdate(d,x) {
  const beat=clamp(exTabBeat(x),0,P.L),index=exTabIndex(beat),snap=exTabSnap(beat,d.type==='touch',d.fine);
  if(d.edge){
    const boundaries=[...new Set([...P.ev.map(e=>e.t),0,P.L,...d.originalRange,...Array.from({length:Math.floor(P.L/P.bar)+1},(_,i)=>i*P.bar)])].sort((a,b)=>a-b);
    const target=snap??clamp(exTabBeat(x+14),0,P.L);let near=0;
    for(let i=1;i<boundaries.length;i++)if(Math.abs(boundaries[i]-target)<Math.abs(boundaries[near]-target))near=i;
    d.range=d.originalRange.slice();
    if(d.edge==='start')d.range[0]=Math.min(boundaries[near],boundaries[Math.max(0,boundaries.indexOf(d.range[1])-1)]);
    else d.range[1]=Math.max(boundaries[near],boundaries[boundaries.indexOf(d.range[0])+1]??P.L);
  }else if(d.bars){
    d.range=exTabBars(d.anchorBar,clamp(Math.floor(beat/P.bar),0,Math.ceil(P.L/P.bar)-1));
  }else{
    d.range=exTabRange(d.anchor,index);
    const forward=beat>=(d.anchorSnap??P.ev[d.anchor].t);
    if(d.anchorSnap!=null)d.range[forward?0:1]=d.anchorSnap;
    if(snap!=null)d.range[forward?1:0]=snap;
    if(d.range[1]-d.range[0]<1e-6)d.range=exTabRange(d.anchor,index);
  }
  d.focus=index;exDraw(P.viewPos);
}
function exTabAuto(time) {
  const d=P.tabDrag;if(!d?.moved)return;
  const width=$('#pCanvas').clientWidth,x=d.x,edge=42;
  const speed=x<edge?-Math.min(18,(edge-x)*.45):x>width-edge?Math.min(18,(x-width+edge)*.45):0;
  const dt=Math.min(2,(time-(d.time||time))/16.667);d.time=time;
  if(speed){P.tabView=clamp((P.tabView??P.viewPos)+speed*dt/P.ppb,0,P.L);exTabUpdate(d,clamp(x,24,width-4));}
  P.tabAuto=requestAnimationFrame(exTabAuto);
}
$('#pCanvas').addEventListener('pointerdown',e=>{
  if(e.button || e.isPrimary===false || !P.ev.length)return;
  const cv=$('#pCanvas'),rect=cv.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const mouse=e.pointerType!=='touch',playing=P.running;P.tabTouch=!mouse;exSelectionInfo();
  if(!mouse){P.tabTap={id:e.pointerId,x:e.clientX,y:e.clientY,playing,moved:false};return;}
  if(mouse){e.preventDefault();if(P.running)exPause();cv.focus({preventScroll:true});}
  const originalView=P.tabView,beat=mouse?exTabAdopt(x,playing):clamp(exTabBeat(x),0,P.L),index=exTabIndex(beat);
  const top=cv.classList.contains('has-chords')?128:70;
  const bars=y>=top+5*27+18,radius=mouse?10:22;let edge=null;
  if(P.range&&!bars&&y>=top-28&&y<=top+5*27+18){
    if(Math.abs(x-exTabEdge(P.range[0]))<=radius)edge='start';
    else if(Math.abs(x-exTabEdge(P.range[1]))<=radius)edge='end';
  }
  P.tabDrag={id:e.pointerId,type:e.pointerType,playing,bars,anchorBar:clamp(Math.floor(beat/P.bar),0,Math.ceil(P.L/P.bar)-1),fine:e.altKey,anchorSnap:exTabSnap(beat,!mouse,e.altKey),anchor:e.shiftKey?(P.tabAnchor??P.cursor):index,focus:index,x,startX:x,startY:y,edge,shift:e.shiftKey,originalView,originalRange:P.range?.slice()||null,range:P.range?.slice()||null,moved:false};
  if(mouse)cv.setPointerCapture(e.pointerId);
});
$('#pCanvas').addEventListener('pointermove',e=>{
  const tap=P.tabTap;
  if(tap&&tap.id===e.pointerId){if(Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>8)tap.moved=true;return;}
  const cv=$('#pCanvas'),rect=cv.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,d=P.tabDrag;
  if(!d){const top=cv.classList.contains('has-chords')?128:70,barBand=y>=top+5*27+18;cv.style.cursor=barBand?'cell':P.range&&y>=top-28&&y<=top+5*27+18&&P.range.some(t=>Math.abs(x-exTabEdge(t))<=10)?'ew-resize':'crosshair';return;}
  if(d.id!==e.pointerId)return;
  const dx=Math.abs(x-d.startX);
  if(!d.moved){
    if(dx<5)return;
    if(P.running)exPause();d.moved=true;P.tabView=P.tabView??P.viewPos;cv.setPointerCapture(e.pointerId);cv.focus({preventScroll:true});
    P.tabAuto=requestAnimationFrame(exTabAuto);
  }
  e.preventDefault();d.x=x;exTabUpdate(d,clamp(x,24,cv.clientWidth-4));
});
$('#pCanvas').addEventListener('pointerup',e=>{
  const tap=P.tabTap;
  if(tap&&tap.id===e.pointerId){
    P.tabTap=null;if(tap.moved)return;
    if(P.running)exPause();
    const x=e.clientX-$('#pCanvas').getBoundingClientRect().left,beat=exTabAdopt(x,tap.playing),index=exTabIndex(beat);
    if(P.range&&(P.ev[index].t<P.range[0]||P.ev[index].t>=P.range[1]))exSetSelection(null,true);
    P.tabAnchor=index;P.tabFocus=index;exSeek(P.ev[index].t);return;
  }
  const d=P.tabDrag;if(!d||d.id!==e.pointerId)return;
  cancelAnimationFrame(P.tabAuto);P.tabDrag=null;
  if(d.edge&&!d.moved){exDraw(P.viewPos);return;}
  if(d.moved){P.tabAnchor=d.anchor;P.tabFocus=d.focus;exSetSelection(d.range,true);exTabReveal(d.edge==='start'?d.range[0]:d.range[1]);}
  else {
    if(P.running)exPause();
    const x=e.clientX-$('#pCanvas').getBoundingClientRect().left,beat=exTabAdopt(x,d.type==='touch'&&d.playing),index=exTabIndex(beat);
    if(d.bars){const bar=clamp(Math.floor(beat/P.bar),0,Math.ceil(P.L/P.bar)-1);exSetSelection(exTabBars(d.anchorBar,bar),true);}
    else if(d.shift){P.tabFocus=index;exSetSelection(exTabRange(d.anchor,index),true);}
    else {
      P.tabAnchor=index;P.tabFocus=index;
      if(P.range&&(P.ev[index].t<P.range[0]||P.ev[index].t>=P.range[1]))exSetSelection(null,true);
      exSeek(P.ev[index].t);
    }
  }
});
$('#pCanvas').addEventListener('pointercancel',exTabCancel);
$('#pCanvas').addEventListener('lostpointercapture',()=>{if(P.tabDrag)exTabCancel();});
window.addEventListener('blur',exTabCancel);
$('#pCanvas').addEventListener('dblclick',e=>{
  if(exTabTouch())return;
  const beat=clamp(exTabBeat(e.clientX-$('#pCanvas').getBoundingClientRect().left),0,P.L-1e-6),start=Math.floor(beat/P.bar)*P.bar;
  exSetSelection([start,Math.min(P.L,start+P.bar)],true);
});
$('#pCanvas').addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='a'){e.preventDefault();e.stopPropagation();P.tabAnchor=0;P.tabFocus=P.ev.length-1;exSetSelection([0,P.L],true);}
  else if(e.shiftKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='Home'||e.key==='End')){
    e.preventDefault();e.stopPropagation();const anchor=P.range?(P.tabAnchor??P.cursor):P.cursor;
    const index=e.key==='Home'?0:e.key==='End'?P.ev.length-1:clamp((P.range?(P.tabFocus??P.cursor):P.cursor)+(e.key==='ArrowRight'?1:-1),0,P.ev.length-1);
    P.tabAnchor=anchor;P.tabFocus=index;exSetSelection(exTabRange(anchor,index),true);
  }
});
$('#pPrev').onclick = () => exStepNote(-1); $('#pNext').onclick = () => exStepNote(1);
function exSetBpm(v) { if (!P.ex) return; exReanchor(clamp(Math.round(v), 30, 260)); exStat(P.ex.id).bpm[P.step] = P.bpm; save(); }
function holdRepeat(btn, d) {
  let t = null, n = 0;
  const stop = () => { clearTimeout(t); t = null; };
  btn.addEventListener('pointerdown', e => { if (e.button) return; try { btn.setPointerCapture(e.pointerId); } catch (x) {} n = 0; exSetBpm(P.bpm + d); const go = () => { n++; exSetBpm(P.bpm + d * (n > 12 ? 5 : 1)); t = setTimeout(go, n > 4 ? 70 : 140); }; t = setTimeout(go, 420); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); exSetBpm(P.bpm + d); } });
}
holdRepeat($('#pSlower'), -2); holdRepeat($('#pFaster'), 2);
$('#pBpm').onclick = () => { const i = $('#pBpmIn'); i.value = P.bpm; $('#pBpm').hidden = true; i.hidden = false; i.focus(); i.select(); };
const bpmDone = ok => { const i = $('#pBpmIn'); if (i.hidden) return; if (ok && i.value) exSetBpm(+i.value); i.hidden = true; $('#pBpm').hidden = false; renderExMeta(); };
$('#pBpmIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); bpmDone(true); } else if (e.key === 'Escape') { e.preventDefault(); bpmDone(false); } });
$('#pBpmIn').addEventListener('blur', () => bpmDone(true));
[['#pLoop', 'loop'], ['#pCount', 'count'], ['#pGuide', 'guide'], ['#pClick', 'click'], ['#pLadder', 'ladder']].forEach(([id, k]) => { $(id).onchange = e => { S.ui.exopts[k] = e.target.checked; save(); if (k === 'loop') { if (!S.ui.exopts.loop) { S.ui.exopts.keycycle = false; $('#pKeyCycle').checked = false; } if (P.running) { P.endBeat = !P.preview && S.ui.exopts.loop ? Infinity : exBounds()[1]; exReanchor(P.bpm); } save(); } renderExTransport(); exDraw(exPos()); }; });
$('#pLabSeg').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; const s = $('#pLab'); s.value = b.dataset.v; s.dispatchEvent(new Event('change')); $$('#pLabSeg button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
$('#pLab').onchange = e => { P.labels = e.target.value; S.ui.exlabels = e.target.value; save(); exDraw(exPos()); P.lastIdx = -2; exBoard(Math.max(0, P.running ? evIndexAt(Math.max(0, exPos()) % P.L) : P.cursor)); };
function setNeckRecall(on){
  P.recall=on&&isEss(P.ex.id);
  if(P.running&&!P.preview)exReanchor(P.bpm);
  renderExTransport();exDraw(exPos());exBoard(P.running?evIndexAt(exPos()):P.cursor);
  practiceRemember();
}
$('#pRecall').onchange=e=>setNeckRecall(e.target.checked);
$('#pHarmony').onchange=e=>{S.ui.exopts.backing=e.target.checked;save();if(P.running)exReanchor(P.bpm);};
$('#pListen').onclick = exListen;
$('#pClean').onclick = () => exFeedback('clean'); $('#pAlmost').onclick = () => exFeedback('almost'); $('#pMessy').onclick = () => exFeedback('messy');
$('#pKey').onchange = e => { exStat(P.ex.id).key = +e.target.value; save(); exLoad(P.step); renderExPlayer(); };
$('#pRandKey').onclick = () => { const cur = exKey(); let k = rnd(11); if (k >= cur) k++; exStat(P.ex.id).key = k; save(); exLoad(P.step); renderExPlayer(); toast(`Key: ${keyName(k)}`); };
$('#pKeyCycle').onchange = e => { S.ui.exopts.keycycle = e.target.checked; save(); if (e.target.checked && !S.ui.exopts.loop) { S.ui.exopts.loop = true; $('#pLoop').checked = true; if (P.running) { P.endBeat = P.preview ? exBounds()[1] : Infinity; exReanchor(P.bpm); } } renderExTransport(); exDraw(P.running?exPos():P.viewPos); };
$('#pNextStep').onclick = () => { $('#pNextStep').hidden = true; exLoad(P.step + 1); renderExPlayer(); };
if (window.ResizeObserver) new ResizeObserver(() => { if (!P.running) exDraw(P.viewPos); }).observe($('#pCanvas'));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { exColors(true); if (P.ex && !$('#exPlayer').hidden) exDraw(exPos()); });
// tuner
$('#tTuning').onchange = e => { S.ui.tuning = +e.target.value; T.done.clear(); T.sel = 0; if (T.refTone) { clearInterval(T.refTone); T.refTone = null; } save(); renderTuner(); };
$('#tnMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.ui.tnmode = b.dataset.v; save(); renderTuner(); });
$('#tnHead').addEventListener('click', e => { const g = e.target.closest('[data-i]'); if (g) tnPeg(+g.dataset.i); });
$('#tnHead').addEventListener('keydown', e => { const g = e.target.closest('[data-i]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); tnPeg(+g.dataset.i); } });
$('#tnListen').onclick = () => { T.listening ? tnStop() : tnStart(); };
$('#tnRef').onclick = tnRefToggle;
$('#tnReset').onclick = () => { T.done.clear(); T.sel = 0; tnSetTarget(); renderTuner(); tnRead('', ''); };
$('#drGo').onclick = drToggle;
['#drNote', '#drOct', '#drType'].forEach(id => $(id).addEventListener('change', () => { if (T.drone) { drToggle(); drToggle(); } }));
// today
$('#jBox').addEventListener('click', e => { if (!e.target.closest('#jSave')) return; const v = $('#jNote').value.trim(); if (!v) return; S.journal[dayKey()] = v.slice(0, 400); R.reflect = false; save(); renderRoutine(); toast('Saved. You will see it at the start of your next session.'); });
$('#rtSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || R.running) return; S.rtPick = b.dataset.k; save(); renderRoutine(); });
$('#rtStart').onclick = () => { if (R.running) routineOpenCurrent(); else routineStart(); };
$('#rpOpen').onclick = routineOpenCurrent;


$('#view-today').addEventListener('click', e => { const o = e.target.closest('[data-openex]'); if (o) exOpen(o.dataset.openex, undefined, 'today'); });
$('#essCard').addEventListener('click', e => { const o = e.target.closest('[data-openex]'); if (o) exOpen(o.dataset.openex); });
$('#rpPause').onclick = routinePause;
$('#rpSkip').onclick = routineNext;
$('#rtMinutes').onchange = e => { S.ui.planMinutes = clamp(Math.round(+e.target.value || S.settings.goal), 5, 90); save(); renderRoutine(); };
$('#rtFocus').onchange = e => { S.ui.focusEx = e.target.value; save(); renderRoutine(); };
$('#rpStop').onclick = routineStop;
// settings
$('#openSettings').onclick = () => { applySettingsUI(); $('#settings').hidden = false; $('#sGoal').focus(); };
$('#closeSettings').onclick = closeSettings;
$('#settings').addEventListener('click', e => { if (e.target.id === 'settings') closeSettings(); });
$('#sGoal').onchange = e => { S.settings.goal = clamp(Math.round(+e.target.value || 20), 5, 180); e.target.value = S.settings.goal; save(); renderHeaderStats(); if (curTab === 'today') renderToday(); };
$('#sAcc').onchange = e => { S.settings.acc = e.target.value; save(); switchTab(curTab, true); };
$('#sLefty').onchange = e => { S.settings.lefty = e.target.checked; save(); switchTab(curTab, true); };
$('#sSound').onclick = e => { e.stopPropagation();closeSettings();volOpen(); };
$('#sA4').onchange = e => { S.settings.a4 = +e.target.value; save(); if (curTab === 'tuner') renderTuner(); };
let resetArm = false;
$('#sReset').onclick = () => {
  if (!resetArm) { resetArm = true; $('#sReset').textContent = 'Click again to erase everything'; $('#sResetMsg').textContent = 'This erases your stats, logs and saved riffs.'; setTimeout(() => { resetArm = false; $('#sReset').textContent = 'Reset all progress'; $('#sResetMsg').textContent = ''; }, 4000); return; }
  resetArm = false; const keepSettings = S.settings; S = merge(DEF, null); S.settings = keepSettings; flush(); $('#sReset').textContent = 'Reset all progress'; $('#sResetMsg').textContent = ''; refreshAll(); toast('Progress reset');
};
document.addEventListener('keydown', e => {
  if (!$('#settings').hidden) return;
  if (!$('#volPop').hidden) return;
  if (e.target.closest('input, select, textarea')) return;
  if(e.key==='Escape'&&playerVisible()&&(P.tabDrag||P.range)){e.preventDefault();if(P.tabDrag)exTabCancel();else exSetSelection(null,true);return;}
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Space' && !e.target.closest('button, summary, [role="tab"]')) {
    e.preventDefault();
    if (curTab === (P.host || 'exercises') && P.ex && !$('#exPlayer').hidden) { exToggle(); return; }
    if(curTab==='bass' || curTab==='drums'){bandRun?bandStop():bandStart(curTab);return;}
    mToggle(); return;
  }
  if (playerVisible() && e.key === 'Home') { e.preventDefault(); $('#pRestart').click(); return; }
  if (curTab === (P.host || 'exercises') && P.ex && !$('#exPlayer').hidden && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); exStepNote(e.key === 'ArrowRight' ? 1 : -1); return; }
  if (curTab === 'learn' && LN.unit && LN.tab === 'quiz') { if (/^[1-9]$/.test(e.key)) { qzAnswer(+e.key - 1); return; } if (e.key === 'Enter' && QZ.answered) { e.preventDefault(); qzNext(); return; } }
  if (curTab === 'ear' && /^[1-9]$/.test(e.key)) { eAnswer(+e.key - 1); return; }
  if (curTab === 'ear' && e.key === '0') { eAnswer(9); return; }
  if (curTab === 'fretboard' && S.ui.fmode === 'name') { const m = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[e.key.toLowerCase()]; if (m !== undefined) fName(m); }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { stopReference();bandStop(); practiceRemember(); flush(); } });
window.addEventListener('pagehide',()=>{practiceRemember();flush();});

/* ---------- keyboard: tabs and rating ---------- */
$('.tabs .inner').addEventListener('keydown', e => {
  const tabs = $$('.tab'), i = tabs.indexOf(document.activeElement), vertical = matchMedia('(min-width:1100px)').matches; if (i < 0) return;
  let j = null; if (e.key === 'ArrowRight' || (vertical && e.key === 'ArrowDown')) j = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft' || (vertical && e.key === 'ArrowUp')) j = (i - 1 + tabs.length) % tabs.length; else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
  if (j == null) return; e.preventDefault(); e.stopPropagation(); navTo(tabs[j].dataset.tab); tabs[j].focus();
});
document.addEventListener('keydown', e => {
  if (!$('#settings').hidden || !$('#volPop').hidden || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, select, textarea') || !P.ex || $('#exPlayer').hidden || curTab !== (P.host || 'exercises')) return;
  const k = { '1': 'clean', '2': 'almost', '3': 'messy' }[e.key];
  if (k) { e.preventDefault(); exFeedback(k); const b = $(k === 'clean' ? '#pClean' : k === 'almost' ? '#pAlmost' : '#pMessy'); b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 250); }
  else if (e.key === 'l' || e.key === 'L') { e.preventDefault(); exListen(); }
});

/* ---------- volume mixer ---------- */
function volRender(force=false) {
  const st = S.settings, v = { master: Math.round(st.vol * 100), notes: Math.round((st.nvol ?? 1) * 100), click: Math.round((st.cvol ?? 1) * 100) };
  $$('.vctl').forEach(r => { if (force || document.activeElement !== r) r.value = v[r.dataset.ch]; r.title = `${r.getAttribute('aria-label')}: ${v[r.dataset.ch]}%`; r.setAttribute('aria-valuetext',v[r.dataset.ch]+' percent');r.style.setProperty('--level',clamp(v[r.dataset.ch]/+r.max*100,0,100)+'%'); });
  $$('.vval').forEach(b => { b.textContent = v[b.dataset.ch] + '%'; });
  const b = $('#volBtn'); b.classList.toggle('muted', !!st.muted || st.vol === 0); b.classList.toggle('low', !st.muted && st.vol > 0 && st.vol < 0.4);
  b.setAttribute('aria-label', st.muted ? 'Volume (muted)' : `Volume ${v.master}%`);
  $('#vMute').setAttribute('aria-pressed', !!st.muted); $('#vMute').textContent = st.muted ? 'Unmute' : 'Mute';
  $('#vTest').textContent = AU.blocked ? 'Enable sound' : st.muted || st.vol === 0 ? 'Unmute and test sound' : 'Test mix';
  const quiet=[['notes','Notes'],['click','Click']].filter(([ch])=>v[ch]<=10).map(([ch,name])=>`${name} at ${v[ch]}%`).join(' · ');
  $('#vSoundStatus').textContent = AU.blocked ? 'Sound could not start. Tap Enable sound. If it stays silent, allow Sound for this site in your browser settings and check your phone’s media volume.' : st.muted || v.master===0 ? 'Master is silent. Unmute or raise Master to hear playback.' : quiet ? quiet+'. Raise the quiet levels or use Reset levels.' : 'Test mix plays a guitar note and your metronome sound at the current levels.';
}
let volTestT = 0;
function volTest(ch, recovering = false) {
  const now = Date.now();
  if (now < volTestT) return;
  volTestT = now + (ch === 'master' ? 750 : 250);
  const t = ac().currentTime + 0.02;
  if (recovering) {
    pluck(57, t, AU.master, 0.7, 0.38);
    return;
  }
  if (ch !== 'click') pluck(57, t, AU.notes, 0.7, 0.38);
  if (ch === 'notes') return;
  const beat = ch === 'click' ? t : t + 0.45;
  if (S.metro.sound === 'drums') {
    SND.kick(beat, 0.95, AU.click);
    SND.snare(beat + 0.24, 0.7, AU.click);
  } else SND[exClickSnd()](beat, 1, AU.click);
}
function volSet(ch, pct) {
  const st = S.settings, v = Math.max(0, pct) / 100;
  if (ch === 'master') { st.vol = v; if (v > 0) st.muted = false; } else if (ch === 'notes') st.nvol = v; else st.cvol = v;
  volApply(); volRender(); save();
}
function volMute(m) { S.settings.muted = m == null ? !S.settings.muted : m; volApply(); volRender(); save(); toast(S.settings.muted ? 'Muted. Press M to unmute.' : 'Sound on.'); }
function volOpen() {
  $('#volPop').hidden=false;$('#volBtn').setAttribute('aria-expanded','true');volRender();
  $('#volPop .vctl[data-ch="master"]').focus({preventScroll:true});
}
function volClose(restore=false) {
  $('#volPop').hidden=true;$('#volBtn').setAttribute('aria-expanded','false');
  if(restore)$('#volBtn').focus({preventScroll:true});
}
document.addEventListener('input', e => { const r = e.target.closest && e.target.closest('.vctl'); if (r) volSet(r.dataset.ch, +r.value); });
document.addEventListener('change', e => { const r = e.target.closest && e.target.closest('.vctl'); if (r && !(P.running || M.running)) volTest(r.dataset.ch); });
$('#volBtn').onclick = e => { e.stopPropagation();$('#volPop').hidden?volOpen():volClose(); };
$('#vMute').onclick = () => volMute();
$('#vClose').onclick = () => volClose(true);
$('#vReset').onclick = () => { Object.assign(S.settings,{vol:DEF.settings.vol,nvol:DEF.settings.nvol,cvol:DEF.settings.cvol,muted:false});volApply();volRender(true);save();toast('Levels reset: Master 80% · Notes 100% · Click 100%.'); };
$('#vTest').onclick = async () => {
  const recovering = AU.blocked || S.settings.muted || S.settings.vol === 0;
  if(S.settings.muted || S.settings.vol===0){S.settings.muted=false;if(S.settings.vol===0)S.settings.vol=0.8;volApply();volRender();save();}
  try { const c=ac();if(c.state!=='running')await c.resume();if(c===AU.ctx&&c.state==='running')volTest('master', recovering); } catch(e) { audioBlocked(); }
};
document.addEventListener('click', e => { if (!$('#volPop').hidden && !e.target.closest('#volPop,#volBtn')) volClose(); });
document.addEventListener('keydown', e => {
  if (!$('#settings').hidden) return;
  if (e.key === 'Escape' && !$('#volPop').hidden) { e.preventDefault();volClose(true);return; }
  if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest('input, select, textarea')) volMute();
});
volRender();

/* ---------- keep the screen awake while playing ---------- */
const WK = { lock: null, busy: false };
async function wakeSync() {
  const want = (bandRun || P.running || M.running) && document.visibilityState === 'visible';
  if (want && !WK.lock && !WK.busy && navigator.wakeLock) { WK.busy = true; try { WK.lock = await navigator.wakeLock.request('screen'); WK.lock.addEventListener('release', () => { WK.lock = null; }); } catch (e) {} WK.busy = false; }
  else if (!want && WK.lock) { try { await WK.lock.release(); } catch (e) {} WK.lock = null; }
}
document.addEventListener('visibilitychange', () => setTimeout(wakeSync, 50));
setInterval(wakeSync, 2000);

/* ---------- tab bar scroll hints ---------- */
function tabFade() { const el = $('.tabs .inner'); if (!el) return; el.classList.toggle('more-l', el.scrollLeft > 4); el.classList.toggle('more-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 4); }
$('.tabs .inner').addEventListener('scroll', tabFade, { passive: true }); window.addEventListener('resize', tabFade); setTimeout(tabFade, 0);

/* ---------- backup and restore ---------- */
$('#sExport').onclick = async () => {
  const filename = `pocket-rehearsal-${APP?APP+'-':''}backup-${dayKey()}.json`, data = JSON.stringify({ app: 'fretlab', instrument: APP, version: 1, exported: new Date().toISOString(), state: S }, null, 1);
  if (window.claude && typeof window.claude.use === 'function') {
    $('#sBackupMsg').textContent = 'Preparing…';
    const dl = await window.claude.use('downloads').catch(() => null);
    if (dl) {
      try { await dl.save({ filename, data }); $('#sBackupMsg').textContent = 'Backup saved.'; }
      catch (e) { $('#sBackupMsg').textContent = e && e.code === 'declined' ? 'Backup not saved.' : e && e.code === 'rate_limited' ? 'A save prompt is already open.' : 'Saving files is not available here. Open Pocket Rehearsal on its GitHub page to back up.'; }
      return;
    }
  }
  try {
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    $('#sBackupMsg').textContent = 'Backup downloaded.';
  } catch (e) { $('#sBackupMsg').textContent = 'Downloads are blocked here. Open Pocket Rehearsal on its GitHub page to back up.'; }
};
$('#sImport').onchange = async e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text()), st = d && d.app === 'fretlab' ? d.state : d;
    if (!st || typeof st !== 'object' || !st.settings || !st.ex) throw new Error('not a backup');
    if(APP && d.instrument && APP!==d.instrument){$('#sBackupMsg').textContent='Open the '+d.instrument+' app to restore this backup.';return;}
    S = merge(DEF, APP && !d.instrument?instrumentState(st):st); S.updatedAt = Date.now(); flush(); refreshAll();
    $('#sBackupMsg').textContent = `Restored the backup from ${d.exported ? new Date(d.exported).toLocaleDateString() : 'file'}.`; toast('Progress restored.');
  } catch (x) { $('#sBackupMsg').textContent = "That file isn't a Pocket Rehearsal backup."; }
  e.target.value = '';
};

/* ---------- offline support on the GitHub Pages copy ---------- */
if ('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) { window.addEventListener('load', () => { navigator.serviceWorker.register(APP?'../sw.js':'sw.js').catch(() => {}); }); }

/* ---------- adjustable goal tempo ---------- */
EX.forEach(e => e.steps.forEach((sd, i) => { const g0 = sd.goal; Object.defineProperty(sd, 'goal0', { value: g0 }); Object.defineProperty(sd, 'goal', { get() { const g = S.ex[e.id] && S.ex[e.id].goal && S.ex[e.id].goal[i]; return g || g0; }, configurable: true }); }));
function goalEdOpen() {
  if (!P.ex) return; const sd = P.ex.steps[P.step];
  $('#pGoalIn').value = sd.goal; $('#pGoalAll').checked = false; $('#pGoalEd').hidden = false;
  $('#pGoalNote').textContent = `Default for this step: ${sd.goal0} bpm.`; $('#pGoalIn').focus(); $('#pGoalIn').select();
}
function goalSet(v) {
  const e = P.ex; if (!e) return; const st = exStat(e.id); st.goal = st.goal || {};
  const steps = $('#pGoalAll').checked ? e.steps.map((_, i) => i) : [P.step];
  steps.forEach(i => { if (v == null || v === e.steps[i].goal0) delete st.goal[i]; else st.goal[i] = v; });
  save(); $('#pGoalEd').hidden = true; renderExMeta(); renderExHistPanel();
  toast(v == null ? `Goal back to the default${steps.length > 1 ? ' on every step' : ''}.` : `Goal set to ${v} bpm${steps.length > 1 ? ' on every step' : ''}. Two clean runs at ${v} lock the step in.`);
}
$('#pGoal').onclick = goalEdOpen;
$('#pGoalSave').onclick = () => { const v = Math.round(+$('#pGoalIn').value); if (!(v >= 40 && v <= 260)) { $('#pGoalNote').textContent = 'Pick a goal between 40 and 260 bpm.'; return; } goalSet(v); };
$('#pGoalReset').onclick = () => goalSet(null);
$('#pGoalCancel').onclick = () => { $('#pGoalEd').hidden = true; };
$('#pGoalIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#pGoalSave').click(); } else if (e.key === 'Escape') { e.preventDefault(); $('#pGoalEd').hidden = true; } });

/* ---------- bass and drums ---------- */
// Times and lengths use the study's displayed subdivisions. String indices are high to low.
const BASS_OPEN = [43, 38, 33, 28];
const BAND = [
  {id:'release', title:'Leave room for the snare', bpm:68, div:2,
    bass:'Play open E with the kick. In bar one, touch the E string to silence it as the snare lands. In bar two, shorten each note to one eighth. Listen for the extra space.',
    drums:'Close the hi-hat with your foot. Play quarters with your lead hand, kick on one and three, and snare on two and four. Strike vertically aligned hits together.',
    notes:[[0,3,0,2],[4,3,0,2],[8,3,0,1],[12,3,0,1]],
    hat:[0,2,4,6,8,10,12,14], kick:[0,4,8,12], snare:[2,6,10,14]},
  {id:'fifths', title:'Roots under a changing riff', bpm:76, div:2,
    bass:'Outline G in bar one and C in bar two. Alternate root and fifth. Release the lower string as you cross so that only one pitch rings.',
    drums:'Keep eight even hi-hat strokes in each bar. Make the snare on two and four louder than the hats. Listen for the bass changing root while your beat stays steady.',
    notes:[[0,3,3,2],[2,2,5,2],[4,3,3,2],[6,2,5,2],[8,2,3,2],[10,1,5,2],[12,2,3,2],[14,1,5,2]],
    hat:Array.from({length:16},(_,i)=>i), kick:[0,4,8,12], snare:[2,6,10,14]},
  {id:'offbeat', title:'Catch the offbeat kick', bpm:72, div:2,
    bass:'Alternate index and middle fingers on A. Catch the kick on the “and” of two, then stop together. Leave the last eighth of each bar empty.',
    drums:'Keep the hats even and the backbeat steady. Move the second kick to the “and” of two. Bar two adds a kick on three without moving the snare.',
    notes:[[0,2,0,2],[3,2,0,1],[5,2,3,2],[8,2,0,2],[11,2,0,1],[12,2,0,1],[13,2,3,2]],
    hat:Array.from({length:16},(_,i)=>i), kick:[0,3,8,11,12], snare:[2,6,10,14]},
  {id:'octaves', title:'Octaves over a half-time beat', bpm:86, div:2,
    bass:'Move from low G to its octave on the D string. Let the fretting hand brush the unused A string. Keep the octave short, then sustain C into the half-time snare in bar two.',
    drums:'Place one broad snare on beat three of each bar. Keep counting four quarters as the hi-hat plays eighths. In bar two, let the high bass note pass without adding a snare.',
    notes:[[0,3,3,3],[3,1,5,1],[4,3,3,2],[7,1,5,1],[8,2,3,5],[13,0,5,1],[14,2,3,2]],
    hat:Array.from({length:16},(_,i)=>i), kick:[0,3,7,8,14], snare:[4,12]},
  {id:'ghost', title:'A quiet answer to the backbeat', bpm:64, div:4,
    bass:'Start each bar on low D. In bar two, use C on the “and” of three and C♯ on the “and” of four to lead back to D. Keep the approach notes short.',
    drums:'Drop the stick from close to the snare for each parenthesized tap. Keep the backbeats strong. Listen for the soft tap just before beat three in both bars.',
    notes:[[0,2,5,6],[8,2,5,4],[14,2,3,2],[16,2,5,8],[24,2,5,2],[26,2,3,2],[30,2,4,2]],
    hat:Array.from({length:16},(_,i)=>i*2), kick:[0,8,14,16,24,30], snare:[4,12,20,28], ghost:[7,19,23]},
  {id:'turnaround', title:'A fill that brings the riff back', bpm:74, div:4,
    bass:'Count eight eighth notes as groups of three, three and two. Attack E, B and D at the start of each group. In bar two, cut the final D short and let the drum fill lead you back to E.',
    drums:'Anchor the three bass attacks with your kick. Keep two and four on snare in bar one. In bar two, leave the hat on beat four and play four even snare singles R L R L, then land the next one with the bass.',
    notes:[[0,3,0,6],[6,2,2,6],[12,1,0,4],[16,3,0,6],[22,2,2,6],[28,1,0,1]],
    hat:Array.from({length:14},(_,i)=>i*2), kick:[0,6,12,16,22,28], snare:[4,12,20,28,29,30,31]}
];
// Dedicated lessons have one performed voice. Ensemble studies also carry the partner score.
const PLAY_PATH = {
  bass: [
    {id:'bass-release',title:'Stop an open string on cue',bpm:60,div:2,
      bass:'Play open E with your index finger. Touch the string on the first empty count to end the sound. In bar two, repeat on A and use your thumb to keep the E string quiet. Listen for complete silence between attacks.',
      notes:[[0,3,0,2],[4,3,0,1],[6,3,0,1],[8,2,0,2],[12,2,0,1],[14,2,0,1]]},
    {id:'bass-alternate',title:'Keep two plucking fingers even',bpm:66,div:2,
      bass:'Alternate index and middle for every attack, including after a rest. Play the first bar on A and the second on D. Match the volume of the two fingers and end each string cleanly before crossing.',
      notes:[0,1,2,4,5,6,8,9,10,12,13,14].map(t=>[t,t<8?2:1,0,1])},
    {id:'bass-map',title:'Find C in two registers',bpm:68,div:2,
      bass:'Start at fret three on the A string. Say C, D, E, G as you play bar one. In bar two, climb to the higher C on the G string. Hear the octave and release it before returning to the low C.',
      notes:[[0,2,3,2],[2,1,0,2],[4,1,2,2],[6,0,0,2],[8,2,3,2],[10,1,2,2],[12,0,0,2],[14,0,5,1]]},
    {id:'bass-thirds',title:'Make a chord change with one fret',bpm:74,div:2,
      bass:'Play A, C♯, E, A in the first bar. Lower C♯ to C in the second. Sing the third on each pass. Listen for the move from major to minor while the root and fifth stay fixed.',
      notes:[[0,2,0,2],[2,2,4,2],[4,1,2,2],[6,0,2,2],[8,2,0,2],[10,2,3,2],[12,1,2,2],[14,0,2,2]]},
    {id:'bass-pedal',title:'Answer a low pedal note',bpm:78,div:2,
      bass:'Return to open E between upper notes. Answer first with G and A, then B and D. Cut D short so the final low E speaks clearly. Keep the low pedal equally clear after every crossing.',
      notes:[[0,3,0,2],[2,3,3,1],[3,3,0,1],[4,2,0,2],[6,3,0,2],[8,3,0,2],[10,2,2,1],[11,3,0,1],[12,1,0,1],[14,3,0,1]]}
  ],
  drums: [
    {id:'drum-hands',title:'Match the two hands',bpm:60,div:2,
      drums:'On the snare, play the written right and left strokes. In each bar, play four eighths, rest a beat, then play two more. Start the second bar with your left hand. Listen for equal spacing and tone.',
      snare:[0,1,2,3,6,7,8,9,10,11,14,15],hands:'RLRL  RLLRLR  LR'},
    {id:'drum-doubles',title:'Control the second stroke',bpm:64,div:2,
      drums:'Use singles in the first half of each bar and doubles in the second. R and L name your hands. Let the stick rebound, then guide the second stroke so both notes in each pair have the same volume.',
      snare:Array.from({length:16},(_,i)=>i),hands:'RLRLRRLLLRLRLLRR'},
    {id:'drum-accents',title:'Move the accent between hands',bpm:62,div:2,
      drums:'Alternate hands on the snare. Play the marked accents with a fuller stroke and keep the other notes low. Bar two shifts the accents onto your left hand while the eighth-note pulse stays even.',
      snare:Array.from({length:16},(_,i)=>i),hands:'RLRLRLRLRLRLRLRL',accents:[0,4,9,13]},
    {id:'drum-foot',title:'Move the foot under steady hands',bpm:70,div:2,
      drums:'Play quarter notes on closed hat and snare on two and four. The kick begins on beat one. In bar two it moves between the hand strokes. First say the kick counts aloud, then play the whole grid.',
      hat:[0,2,4,6,8,10,12,14],snare:[2,6,10,14],kick:[0,4,8,11,13]},
    {id:'drum-paradiddle',title:'Orchestrate a paradiddle',bpm:66,div:2,
      drums:'Play R L R R, then L R L L on snare. In bar two keep that sticking but move the right hand to closed hi-hat. Place kick on one and three. The hand pattern should sound continuous across the change.',
      snare:[0,1,2,3,4,5,6,7,9,12,14,15],hat:[8,10,11,13],kick:[8,12],hands:'RLRRLRLLRLRRLRLL'}
  ]
};
const PATH_RESOURCES = {
  bass:[['StudyBass · open-string muting','https://www.studybass.com/lessons/bass-technique/open-string-muting/'],['Hal Leonard · Bass Method, Book 1','https://reader.halleonard.com/viewbook_v2/Hal-Leonard-Bass-Method-Book-1?isml=1'],['BassBuzz · course outline','https://www.bassbuzz.com/beginner-to-badass/lessons-overview'],['Yousician · bass learning path','https://support.yousician.com/hc/en-us/articles/115005190525-How-the-bass-learning-path-works']],
  drums:[['Ted Reed · Progressive Steps to Syncopation','https://www.alfred.com/products/progressive-steps-to-syncopation-for-the-modern-drummer-00-17308'],['Gary Chester · The New Breed','https://www.halleonard.com/product/6620100/the-new-breed'],['Gary Chaffee · Time Functioning Patterns','https://www.alfred.com/products/patterns-time-functioning-patterns-00-el03586cd'],['Berklee Online · Drum Set Performance 101','https://online.berklee.edu/courses/drum-set-performance-101']]
};
function bandCatalog(part){return [...PLAY_PATH[part],...BAND];}

let bandRun = null;
const bandNames = {bass:'Bass guitar', drums:'Drums'};
function bandStudy(part) { return bandCatalog(part).find(s=>s.id===S.band[part].study && playable(part,s)) || studioLessons(part)[0]; }
function bandTempo(part,study) { return clamp(Number(S.band[part].tempo[study.id]) || study.bpm, 35, 200); }
function bandPassage(part,study){
  const value=S.band[part].passages[study.id];
  return bandRanges(study).some(([id])=>id===value)?value:'both';
}
function bandRanges(study){
  const bars=study.bars || 2;
  const choices=[['both',bars===2?'Both bars':'Full phrase · 4 bars',0,bars]];
  for(let i=0;i<bars;i++)choices.push([String(i+1),'Bar '+(i+1),i,1]);
  if(bars>2)for(let i=0;i<bars-1;i++)choices.push([(i+1)+'-'+(i+2),'Bars '+(i+1)+'–'+(i+2),i,2]);
  if(bars>2)choices.push(['wrap','Turnaround · bar '+bars+' → bar 1',bars-1,2]);
  return choices;
}
function bandScore(study, part) {
  const {div,notes} = study, bass = part==='bass';
  const pad=!bass && S.band.drums.setup==='pad';
  const lanes = bass ? ['G','D','A','E'] : pad?['Pad']:['Hi-hat','Snare','Kick'];
  if(!bass && study.tom?.length)lanes.push('Tom');
  if(!bass && study.hands)lanes.push('Hand');
  const counts = div===2 ? ['', '&'] : div===3 ? ['', 'trip','let'] : ['', 'e', '&', 'a'];
  function mark(row,t) {
    if (!bass) {
      if(lanes[row]==='Hand')return study.hands[t].trim();
      if(lanes[row]==='Tom')return study.tom.includes(t)?'●':'';
      if(pad)row=1;
      if(row===1 && study.accents?.includes(t))return '>';
      if (row===1 && study.ghost?.includes(t)) return '(●)';
      return study[['hat','snare','kick'][row]]?.includes(t) ? (row===0?'×':'●') : '';
    }
    const n=notes.find(([at,string,,length])=>row===string && at<=t && t<at+length);
    return n ? (t===n[0]?String(n[2]):'–') : '';
  }
  const width=div===2?8:div*2;
  return Array.from({length:(study.bars || 2)*4*div/width},(_,block)=>{
    const offset=block*width,bar=Math.floor(offset/(4*div));
    let html='<table class="band-score'+(bass?' bass-tab':'')+'" data-bar="'+(bar+1)+'"><caption>Bar '+(bar+1)+(div>2?' · beats '+(block%2?'3–4':'1–2'):'')+'</caption><thead><tr><th scope="col">Count</th>';
    const cell=(t,v,row)=>{
      const mark=bass && v ? '<span class="'+(v==='–'?'tab-hold':'tab-fret')+'">'+v+'</span>' : v;
      const pitch=bass && v && v!=='–'?'<small class="tab-pitch">'+nn(BASS_OPEN[row]+Number(v))+'</small>':'';
      return '<td data-pulse="'+t+'" class="'+(t%div===0?'down':'')+'">'+mark+pitch+'</td>';
    };
    for(let i=0;i<width;i++) html+='<th scope="col" data-pulse="'+(offset+i)+'">'+(counts[i%div] || (1+Math.floor((offset+i)/div)%4))+'</th>';
    html+='</tr></thead><tbody>';
    lanes.forEach((label,row)=>{
      html+='<tr><th scope="row">'+label+'</th>';
      for(let i=0;i<width;i++){const t=offset+i;html+=cell(t,mark(row,t),row);}
      html+='</tr>';
    });
    return html+'</tbody></table>';
  }).join('');
}
function bandRecord(part, study) {
  const best=S.band[part].best[study.id];
  return best ? 'Clean at '+best+' BPM' : 'No clean take logged yet';
}
function renderBand(part) {
  const root=$('#view-'+part), study=bandStudy(part), bass=part==='bass', other=bass?'drums':'bass';
  const solo=PLAY_PATH[part].includes(study);
  const group=(label,list)=>'<optgroup label="'+label+'">'+list.map((s,i)=>'<option value="'+s.id+'" '+(s===study?'selected':'')+'>'+(i+1)+'. '+s.title+'</option>').join('')+'</optgroup>';
  const lessons=studioLessons(part);
  const archived=part==='drums' && solo && !lessons.includes(study);
  const layers=study.bars?[['all','Full score'],...['hat','snare','kick','tom'].filter(k=>study[k]?.length).map(k=>[k,{hat:'Closed hat',snare:'Snare and ghosts',kick:'Kick',tom:'Tom'}[k]])]:[];
  const opts=archived?group('Earlier studies',PLAY_PATH.drums.filter(s=>!s.bars && playable(part,s))):solo?group(bandNames[part]+' lessons',lessons):group('Ensemble grooves',BAND);
  root.innerHTML='<div class="vhead"><div><span class="label">'+bandNames[part]+'</span><h2>'+study.title+'</h2></div><p class="small muted">'+(bass?'Four-string bass · E A D G':S.band.drums.setup==='pad'?'Practice pad':study.tom?.length?'Kit · kick, snare, hat and tom':'Kit · kick, snare and hat')+'</p></div>'+
    '<div class="stack band-room"><div><button class="btn" data-go="'+studioRoute(part,solo && !archived?'learn':'library')+'">← '+(solo && !archived?'Course':'Library')+'</button></div><label class="f"><span>'+(solo?'Course lesson':'Ensemble groove')+'</span><select data-band="study">'+opts+'</select></label>'+
    (solo && !study.fix?'<p>'+LESSON_COACH[study.id][0]+'</p>':'')+'<p>'+bandInstruction(part,study)+'</p><div class="row"><label class="f"><span>Tempo (BPM)</span><input type="number" min="35" max="200" data-band="tempo" value="'+bandTempo(part,study)+'"></label>'+
    (solo?'<label><input type="checkbox" data-band="guide" '+(S.band[part].guide?'checked':'')+'> Play guide (off for click only)</label>':
    '<label class="f"><span>Backing</span><select data-band="mix"><option value="both">Full band</option><option value="partner">'+(bass?'Drums only':'Bass only')+'</option><option value="self">'+bandNames[part]+' only</option></select></label>')+
    (layers.length>2?'<label class="f"><span>Guide part</span><select data-band="layer">'+layers.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')+'</select></label>':'')+
    '<label><input type="checkbox" data-band="click" '+(S.band[part].click?'checked':'')+'> Click</label></div>'+
    '<div class="row"><label class="f"><span>Practice passage</span><select data-band="passage">'+bandRanges(study).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select></label></div>'+
    '<div class="row"><button class="btn primary big" data-band="play">Play loop</button><button class="btn" data-band="listen">Hear once</button><span data-band="position" class="small muted">4/4 · one-bar count-in</span></div>'+
    (bass?'<label><input type="checkbox" data-band="names" '+(S.band.bass.noteNames?'checked':'')+'> Show note names on tab</label>':'')+'<div class="band-bars '+(bass && S.band.bass.noteNames?'with-pitches':'')+'">'+bandScore(study,part)+'</div><p class="small muted">'+(bass?'Read left to right with G on top and low E on the bottom. Play the numbered fret (0 = open). Hold through each dash, then mute when the column is empty.':'Read each column together. × is a closed hat, ● a drum hit, and (●) a quiet snare ghost note. R and L show sticking when specified. &gt; marks an accented snare. Empty cells are silent.')+'</p>'+
    (study.fix?'<p><strong>Isolate the transition.</strong> '+study.isolate+'</p><p><strong>If the phrase slips.</strong> '+study.fix+'</p>':'')+
    (bass && solo?'<details class="studio-unit"><summary>Work through this lesson</summary><p><strong>Isolate the part.</strong> '+BASS_WORK[study.id][0]+'</p><p><strong>Fix a missed note.</strong> '+BASS_WORK[study.id][1]+'</p><p>Return to both bars and turn off the guide. Listen for the checkpoint below before logging a clean take.</p></details>':'')+
    (solo?'<p><strong>Listen for this.</strong> '+LESSON_COACH[study.id][1]+'</p>':'')+'<div class="row"><button class="btn" data-band="log">Log clean take</button><span role="status" class="small muted" data-band="best">'+bandRecord(part,study)+'</span></div>'+
    (solo && !archived && lessons.indexOf(study)<lessons.length-1?'<div><button class="btn" data-piece="'+lessons[lessons.indexOf(study)+1].id+'">Next '+(bass?'bass':'drum')+' lesson</button></div>':'')+
    (APP || solo || !playable(other,study)?'': '<div><button class="btn" data-band="swap">Play the '+(bass?'drum':'bass')+' part</button></div>')+'</div>';
  function showPassage(){
    const passage=bandPassage(part,study), log=root.querySelector('[data-band="log"]');
    root.querySelector('[data-band="passage"]').value=passage;
    const [, ,start,count]=bandRanges(study).find(([id])=>id===passage);
    const bars=study.bars || 2, grid=root.querySelector('.band-bars');
    const tables=Array.from(grid.querySelectorAll('[data-bar]'));
    const distance=table=>(Number(table.dataset.bar)-1-start+bars)%bars;
    if(study.bars)tables.sort((a,b)=>distance(a)-distance(b));
    for(const table of tables){
      const inside=distance(table)<count;
      table.dataset.selected=String(passage!=='both' && inside);
      table.hidden=!!study.bars && !inside;
      if(study.bars)grid.appendChild(table);
    }
    log.disabled=passage!=='both';
    log.textContent=log.disabled?(study.bars?'Log take after full phrase':'Log take after both bars'):'Log clean take';
  }
  showPassage();
  if(!solo)root.querySelector('[data-band="mix"]').value=S.band[part].mix;
  root.onchange=e=>{
    const control=e.target.dataset.band, settings=S.band[part];
    if(control==='study'){bandStop();settings.study=e.target.value;switchTab(part,true);root.querySelector('[data-band="study"]').focus();}
    if(control==='passage'){bandStop();settings.passages[study.id]=e.target.value;showPassage();}
    if(control==='tempo'){bandStop();settings.tempo[study.id]=clamp(Math.round(Number(e.target.value)||study.bpm),35,200);e.target.value=settings.tempo[study.id];renderMini();}
    if(control==='names'){settings.noteNames=e.target.checked;root.querySelector('.band-bars').classList.toggle('with-pitches',settings.noteNames);}
    if(control==='click')settings.click=e.target.checked;
    if(control==='guide')settings.guide=e.target.checked;
    if(control==='mix')settings.mix=e.target.value;
    save();
  };
  root.onclick=e=>{
    const action=e.target.closest('button')?.dataset.band;
    if(action==='play')bandRun?bandStop():bandStart(part);
    if(action==='listen'){bandStop();bandStart(part,true);}
    if(action==='swap')choosePiece(other,study.id);
    if(action==='log'){
      const best=S.band[part].best,bpm=bandTempo(part,study);
      best[study.id]=Math.max(best[study.id]||0,bpm);save();
      root.querySelector('[data-band="best"]').textContent='Logged '+bpm+' BPM · best '+best[study.id]+' BPM';
    }
  };
}
function bandStop() {
  if(!bandRun)return;
  const r=bandRun;bandRun=null;
  clearInterval(r.timer);killBus(r.notes);killBus(r.drums);
  r.root.querySelectorAll('.playing').forEach(c=>c.classList.remove('playing'));
  r.root.querySelector('[data-band="play"]').textContent='Play loop';
  r.root.querySelector('[data-band="position"]').textContent='4/4 · one-bar count-in';renderMini();
}
function bandStart(part,preview=false) {
  if(M.running)mStop();
  if(P.running)exPause();
  if(R.running && !R.paused && !R.waiting)routinePause();
  const ctx=ac(), study=bandStudy(part), div=study.div, sec=60/bandTempo(part,study)/div;
  const solo=PLAY_PATH[part].includes(study);
  const [, ,firstBar,barCount]=bandRanges(study).find(([id])=>id===bandPassage(part,study));
  const offset=firstBar*4*div, length=barCount*4*div, root=$('#view-'+part);
  const totalCells=(study.bars || 2)*4*div;
  const scoreCell=elapsedCell=>(offset+elapsedCell%length)%totalCells;
  const layerControl=root.querySelector('[data-band="layer"]');
  const r=bandRun={root,notes:bus(AU.notes),drums:bus(AU.click),timer:null};
  const first=ctx.currentTime+0.08, start=preview?0:-4*div;
  let next=start, last=null;
  root.querySelector('[data-band="play"]').textContent='Stop';
  function tick(){
    if(ctx.state!=='running')return;
    const now=ctx.currentTime, elapsed=(now-first)/sec+start;
    if(preview && elapsed>=length){bandStop();return;}
    next=Math.max(next,Math.ceil(elapsed-0.02));
    while((!preview || next<length) && first+(next-start)*sec<now+0.12){
      const t=first+(next-start)*sec, i=scoreCell(next), {mix,click}=S.band[part];
      if(next%div===0 && (next<0 || click || (solo && !preview && !S.band[part].guide)))SND.click(t,next%(4*div)===0?3:1,r.drums);
      if(next>=0){
        const layer=layerControl?.value || 'all';
        const audible=voice=>preview ? (!solo || voice===part) : solo ? voice===part && S.band[part].guide : mix==='both' || (mix==='self' ? part===voice : part!==voice);
        if(audible('bass')){
          const n=study.notes?.find(n=>n[0]===i);
          if(n)pluck(BASS_OPEN[n[1]]+n[2],t,r.notes,0.85,Math.min(n[3],length-next%length)*sec);
        }
        if(audible('drums')){
          for(const [key,level] of [['kick',0.94],['snare',0.83],['hat',0.52],['tom',0.82],['ghost',0.22]]){
            if(study[key]?.includes(i) && (layer==='all' || (key==='ghost'?'snare':key)===layer))SND[key==='ghost'?'snare':key](t,key==='snare' && study.accents ? (study.accents.includes(i)?1:0.36) : level,r.drums);
          }
        }
      }
      next++;
    }
    const pos=Math.floor(elapsed);
    if(pos===last || pos<start)return;
    last=pos;
    root.querySelectorAll('.playing').forEach(c=>c.classList.remove('playing'));
    const scorePos=scoreCell(pos);
    if(pos>=0)root.querySelectorAll('[data-pulse="'+scorePos+'"]').forEach(c=>c.classList.add('playing'));
    root.querySelector('[data-band="position"]').textContent=pos<0?'Count in · '+(5+Math.floor(pos/div)):'Bar '+(1+Math.floor(scorePos/div/4))+' · beat '+(1+Math.floor(pos/div)%4);
  }
  tick();r.timer=setInterval(tick,25);renderMini();
}

/* ---------- instrument workspaces ---------- */
const STUDIOS = {
  guitar:{name:'Guitar', subtitle:'Fretboard, voicings and riff writing'},
  bass:{name:'Bass guitar', subtitle:'Four-string electric bass · E A D G', chapters:[
    {title:'Touch and release', cue:'Keep the attack even and the space after each note silent.', ids:['bass-release','bass-alternate','bass-gates']},
    {title:'Build a line from the chord', cue:'Hear the root, third and fifth before connecting two chords.',ids:['bass-map','bass-thirds','bass-roots']},
    {title:'Give the riff direction',cue:'Use a pedal, a pickup and an approach note to lead into the next bar.',ids:['bass-pedal','bass-pickup','bass-walk']}]},
  drums:{name:'Drums',subtitle:'Intermediate–advanced drum set and pad',chapters:[
    {title:'Sticking and accent control',cue:'Change the sticking, accent position and subdivision without disturbing the quarter note.',ids:['drum-inversions','drum-triplet-doubles','drum-five-across']},
    {title:'Read against the pulse',cue:'Read a moving line against steady time. Preserve silent subdivisions and separate the snare dynamics.',ids:['drum-read-through','drum-kick-reader','drum-ghost-grid']},
    {title:'Independence and orchestration',cue:'Coordinate the shuffle, pass a linear line between limbs, then move doubles around the kit.',ids:['drum-halfshuffle','drum-linear-relay','drum-orchestrate']},
    {title:'Fills and phrase resolution',cue:'Carry a fill across one, change feel after a triplet break, then perform a four-bar groove from memory.',ids:['drum-fill-return','drum-triplet-break','drum-phrase-test']}]}
};
PLAY_PATH.bass.push(
  {id:'bass-gates',title:'Release on the offbeat',bpm:68,div:2,bass:'Fret G on low E. Play each downbeat. In bar one lift pressure on every “and”, keeping contact with the string. In bar two sustain the first and third G into the next eighth. The pitch stays the same while the groove changes.',notes:[[0,3,3,1],[2,3,3,1],[4,3,3,1],[6,3,3,1],[8,3,3,2],[10,3,3,1],[12,3,3,2],[14,3,3,1]]},
  {id:'bass-roots',title:'Connect two roots with a common tone',bpm:72,div:2,bass:'Outline C with C, G and E. Hold E across the bar line. Hear it change from the third of C to the fifth of A minor, then land on A. Keep contact with the strings you leave behind.',notes:[[0,2,3,3],[3,1,5,2],[5,1,2,5],[10,2,0,3],[13,2,3,1],[14,1,2,2]]},
  {id:'bass-pickup',title:'Anticipate the chord change',bpm:78,div:2,bass:'Play E and B. Bring A in on the “and” of four and hold it across the bar line. Resist attacking again on one. At the end of bar two, mute on four to make room for the next E.',notes:[[0,3,0,3],[4,2,2,2],[7,2,0,4],[12,1,2,2]]},
  {id:'bass-walk',title:'Walk into the next root',bpm:84,div:2,bass:'Play G, B, D and D♭ in quarters. Let D♭ fall to C on the next one. Walk C, E, G and F♯ so the loop resolves back to G. Sing each target root just before you land.',notes:[[0,3,3,2],[2,2,2,2],[4,2,5,2],[6,2,4,2],[8,2,3,2],[10,1,2,2],[12,1,5,2],[14,1,4,2]]}
);
PLAY_PATH.drums.push(
  {id:'drum-rests',title:'Keep counting through a missing stroke',bpm:64,div:2,drums:'Count all eight subdivisions aloud. Leave the blank counts silent. Follow the hand row as the pattern moves to the offbeats in bar two. Listen for the next downbeat after the rests.',snare:[0,2,3,4,7,9,11,13,15],hands:'R LRL  R L R L R'},
  {id:'drum-burst',title:'Fit a sixteenth burst inside one beat',bpm:60,div:4,drums:'Tap quarters for three beats. On beat four play four alternating singles, saying “four e and a”. Lead the second burst with the other hand. Both bursts should land back on one without a gap.',snare:[0,4,8,12,13,14,15,16,20,24,28,29,30,31],hands:'R   L   R   RLRLL   R   L   LRLR'},
  {id:'drum-displace',title:'Slide a kick past the backbeat',bpm:74,div:4,drums:'Play eighths on closed hat and snare on two and four. Kick on one and the last sixteenth of two. In bar two shift that second kick to the “e” of three. Keep both backbeats in the same place.',hat:Array.from({length:16},(_,i)=>i*2),snare:[4,12,20,28],kick:[0,7,16,25]},
  {id:'drum-return',title:'Leave the fill on time',bpm:78,div:4,drums:'Play a bar of backbeat. In bar two take both hands to the snare on beat three for four sixteenths. Resume hat and snare together on beat four. Listen for the quarter-note pulse through the fill.',hat:[0,2,4,6,8,10,12,14,16,18,20,22,28,30],snare:[4,12,20,24,25,26,27,28],kick:[0,8,16,24]}
);
// A lesson has a musical reason and an audible performance checkpoint in addition to its score.
const LESSON_COACH = {
  'bass-release':['Stopping the string sets the rhythm just as clearly as starting it. The same E can fill two eighths or leave the second eighth empty.','On the short notes, hear a whole empty eighth before the next attack.'],
  'bass-alternate':['An odd number of attacks changes which finger or pick direction starts the next group. A rest gives you time but does not count as a stroke.','Play both bars twice with the same attack volume on A and D.'],
  'bass-gates':['A bass line can change feel without changing pitch. The rests in bar one make the downbeats separate; the longer notes in bar two connect them.','With the guide muted, make the difference between bars audible on one pitch.'],
  'bass-map':['Fret three on A and fret five on G are both C. The higher C vibrates an octave above the lower one. The E and G between them belong to a C-major triad.','Name each pitch while playing and land on the high C without the A string ringing beneath it.'],
  'bass-thirds':['The root tells you this is an A chord. The third tells you its quality. Moving the third down one fret changes major to minor.','Play the two bars and sing the note that changed. Keep the fifth identical.'],
  'bass-roots':['E belongs to C major and A minor. Holding it through the bar line lets the harmony change under a single note.','Play through the bar line without a new attack on one. Land the next A cleanly.'],
  'bass-pedal':['A pedal is a recurring anchor. Here open E gives the ear a home while G, A, B and D answer it in a higher register.','Give each return to E the same weight, including the one after the highest answer.'],
  'bass-pickup':['An anticipation places the next harmony before its expected downbeat. The written hold carries the early A past one.','Keep counting out loud through the held A. The pulse should continue even though your hand is still.'],
  'bass-walk':['A chromatic approach sits one fret from its target. D♭ falls to C in the middle; F♯ rises to G across the repeat.','Hear both resolutions on one. Keep the approach notes the same length as the other quarters.'],
  'drum-hands':['Different stick heights can make one hand sound like an accent. Alternating the leading hand exposes an imbalance that speed can hide.','Listen through two loops. The lead should change hands without a change in loudness.'],
  'drum-doubles':['Two strokes from one hand still occupy two equal subdivisions. A rebound that arrives early compresses the second half of a pair.','Keep counting eighths when the singles become doubles. Each second stroke should land on its own count.'],
  'drum-accents':['An accent is a change in loudness. The hands keep moving at the same rate while the louder stroke moves from the right side to the left.','Play the marked accents above the taps while keeping the taps audible and even.'],
  'drum-rests':['The space between two hits is part of the rhythm. Counting every eighth keeps the offbeat in place when the downbeat falls silent.','Count one-and through bar two. Hear the strokes fall between the numbers.'],
  'drum-burst':['Four sixteenths take exactly as long as one quarter. The last stroke of a burst leaves one sixteenth before the next downbeat.','Play two loops without speeding up the quarter note immediately after either burst.'],
  'drum-foot':['When the foot moves between the hands, your hat supplies a reference pulse. A kick can sound alone between two hat attacks.','Listen for a clear lone kick on each written offbeat in bar two.'],
  'drum-paradiddle':['The doubled stroke changes which hand leads the next group. Moving one hand to the hat reveals the sticking as a melody between surfaces.','Hear the same rhythm across both bars after the right hand moves to the hat.'],
  'drum-displace':['Moving the kick by a few sixteenths changes how it pulls against a steady backbeat. The hi-hat remains a ruler for both bars.','Count the late kick in each bar and keep both snare backbeats in place.'],
  'drum-return':['A fill can end inside a bar. Here the hands leave the groove for one beat, then return to the backbeat before the next bar begins.','Return to hat and snare together on four, then land on the kick at the top of the loop.']
};

const CHECKS = {
  bass:[
    ['When should a short note end?', ['At the next attack','On its written release'],1,'Listen to the space from the release to the next attack.'],
    ['Which pitch changes A major into A minor in the thirds study?', ['C♯ moves to C','E moves to E♭'],0,'The third defines the major or minor sound here.'],
    ['A pickup is held across beat one. What happens on one?', ['Play the root again','Keep the note ringing'],1,'The attack came before the bar line. The new bar starts under the sustain.']],
  drums:[
    ['A five-stroke accent group crosses beat one. What keeps the meter audible?', ['Keep the quarter pulse independent','Restart the accent group on every beat'],0,'The group moves over the underlying quarters. Only the phrase repeat resets it.'],
    ['How do the written snare ghosts relate to the backbeat?', ['They add extra beats','They occupy their own subdivisions at a lower dynamic'],1,'The soft notes fit between the main snare attacks.'],
    ['How many kit voices attack together in the linear relay?', ['One per sixteenth','Two whenever the foot enters'],0,'Each limb hands the next slot to the following voice.'],
    ['In the cross-bar fill, what marks one before the backbeat returns?', ['A closed hat alone','Kick together with the tom'],1,'The foot marks one while the hands continue the fill to beat two.']]
};
PLAY_PATH.bass.push(
 {id:'bass-firstfrets',title:'Find F and G on the low string',bpm:60,div:2,bass:'Play E, F, G, F in quarters on the lowest string. Zero means open. Set your fingertip just behind fret one for F and fret three for G. In bar two leave a full beat of silence after each G.',notes:[[0,3,0,2],[2,3,1,2],[4,3,3,2],[6,3,1,2],[8,3,3,2],[12,3,3,2]]},
 {id:'bass-octave-engine',title:'Displace a low–high octave',bpm:80,div:4,bass:'Play low G at fret three on E and high G at fret five on D. Alternate registers on the written sixteenths. Let the unused A string touch a resting finger. The high note moves earlier in bar two.',notes:[[0,3,3,2],[3,1,5,1],[4,3,3,2],[7,1,5,1],[8,3,3,2],[11,1,5,1],[12,3,3,2],[15,1,5,1],[16,3,3,1],[18,1,5,1],[20,3,3,1],[22,1,5,1],[24,3,3,1],[26,1,5,1],[28,3,3,1],[30,1,5,1]]},
 {id:'bass-burst',title:'Keep a pedal under sixteenth-note bursts',bpm:84,div:4,bass:'Anchor each beat on open E. On beats two and four, fit G, A and B after that E. Reverse the three upper notes in bar two. Count all four syllables through each burst.',notes:Array.from({length:8},(_,beat)=>beat%2===0?[[beat*4,3,0,3]]:[[beat*4,3,0,1],...(beat<4?[[3,3],[2,0],[2,2]]:[[2,2],[2,0],[3,3]]).map(([s,f],i)=>[beat*4+i+1,s,f,1])]).flat()},
 {id:'bass-target',title:'Resolve the approach across a position shift',bpm:88,div:4,bass:'Outline C major in bar one and A minor in bar two. Play B♭ then G♯ on the last two sixteenths before A. Approach C from D♭ then B at the end of bar two. Land both target roots without sliding into them.',notes:[[0,2,3,3],[4,1,2,2],[7,1,5,1],[8,0,5,4],[12,1,5,2],[14,1,8,1],[15,1,6,1],[16,1,7,3],[20,0,5,2],[23,0,9,1],[24,1,7,4],[28,0,5,2],[30,0,6,1],[31,0,4,1]]}
);
PLAY_PATH.drums.push({id:'drum-crossaccent',title:'Carry a three-stroke accent across the bar',bpm:76,div:4,drums:'Play alternating sixteenths on the snare or pad. Accent every third stroke through both bars. The first accent of bar two is on the “and” of one. Reset the phrase on the next bar one.',snare:Array.from({length:32},(_,i)=>i),accents:Array.from({length:11},(_,i)=>i*3),hands:'RL'.repeat(16)});

LESSON_COACH['drum-crossaccent']=['Four notes fill each beat while accents arrive in groups of three. The accent alternates hands and moves to a new subdivision each time.','Keep the unaccented taps even through beat one of bar two and land the accent on its “and”.'];
STUDIOS.bass.chapters[0].ids.splice(1,0,'bass-firstfrets');
STUDIOS.bass.chapters.push({title:'Performance studies',cue:'Combine subdivision, register changes and harmonic targets. Begin at a tempo where the return to beat one is clear.',ids:['bass-octave-engine','bass-burst','bass-target']});
Object.assign(LESSON_COACH,{
 'bass-firstfrets':['One fret raises the open string by one semitone. E to F takes one fret. F to G takes two.','Hear E, F and G clearly, followed by two distinct rests in the second bar.'],
 'bass-octave-engine':['An octave keeps the pitch name and changes the register. The high G falls on the last sixteenth of each beat in bar one and on the offbeat in bar two.','Make the timing change obvious without an extra sound from the A string.'],
 'bass-burst':['A four-note burst fits inside the same beat as one long note. The low E gives the ear a reference for when the next beat arrives.','Keep the space between the last B or G and the next open E exactly one sixteenth.'],
 'bass-target':['Two chromatic approach notes can enclose a root from opposite sides. Their tension resolves when the bass reaches the target on one.','Sing A before the shift in bar one and C before the repeat. Both roots should land with the click.']
});
CHECKS.bass.push(['In the final study, what makes the two fast approach notes resolve?',['Landing on the next root on one','Playing both notes louder'],0,'Keep the approach short enough for the root to arrive on the downbeat.']);
const BASS_WORK = {
 'bass-release':['Play bar one on open E. Keep your fretting hand near the string and touch it at the first empty count.','If the string rings into the gap, repeat bar one and say “stop” on the release.'],
 'bass-firstfrets':['Play bar one slowly enough to say each fret number before moving. Keep the fingertip near the metal fret on the nut side.','If F buzzes, reset just behind fret one, sound F by itself, then rejoin E–F–G.'],
 'bass-alternate':['Count the three attacks and the rest in each group. Keep alternating across the silence, so the next group begins with the opposite stroke.','If the second group sounds heavier, play it at the volume of the first attack, then reconnect both groups.'],
 'bass-gates':['Speak “one and two and” through bar one. Release on every “and” while your fingertip still touches the string.','If muting produces another pitched note, lift only enough to stop the vibration. Compare the longer G in bar two.'],
 'bass-map':['In bar two, locate frets 3 on A, 2 on D, open G and 5 on G before playing C–E–G–C.','If you overshoot the high C, rehearse the final open G to fret five, then restore the whole bar.'],
 'bass-thirds':['Play the second note of each bar in isolation: fret four then fret three on A. Sing each pitch against open A.','If the change is hard to hear, play A–C♯–A, then A–C–A, before restoring the written fifths.'],
 'bass-roots':['Locate E at fret two on D. Keep it fretted from the “and” of three in bar one through beat one of bar two.','If you pluck the tied E on one, say “hold” there and move only when the tab shows open A.'],
 'bass-pedal':['In bar two, move from open D back to open E. Stop D before attacking E.','If you hear two pitches on the return, rehearse just those two notes, then play from the start of bar two.'],
 'bass-pickup':['Count “four and one and” across the bar line. Start open A on the “and” of four and keep it ringing on one.','If the early A drifts onto one, clap the pickup against the demo before fretting the line again.'],
 'bass-walk':['On the last beat of each bar, say the name of the next root while playing its approach note.','If the loop back to G feels late, repeat F♯ on D fret four to G on E fret three by itself.'],
 'bass-octave-engine':['Loop bar one and say “one e and A” as the high G lands on the final syllable. Compare bar two, where it lands on “and”.','If the octave pulls the next low note early, practice the high G and the following low G as a pair.'],
 'bass-burst':['Loop bar one at half the starting tempo. Count “two e and a” over E–G–A–B. Restore the long E on three.','If the string crossing clips A, play G–A–B evenly in isolation before adding open E.'],
 'bass-target':['Find frets eight, six and seven on D. Play B♭–G♯–A, then place the first two notes on the “and” and “a” of four.','If the repeat falters, rehearse D♭–B on G into C on A, then rejoin the last beat of bar two to bar one.']
};
// Uppercase strokes are accented; lowercase strokes are taps. Each string is one bar.
function drumRows(bars){
  const text=bars.join('').replace(/ /g,'');
  const hits=[],accents=[];
  for(let i=0;i<text.length;i++){
    if(text[i]==='.')continue;
    hits.push(i);
    if(/[RL]/.test(text[i]))accents.push(i);
  }
  return {snare:hits,accents,hands:text.toUpperCase().replace(/\./g,' ')};
}
function drumLane(...bars){
  const hits=[];
  bars.join('').replace(/ /g,'').split('').forEach((symbol,i)=>{if(symbol==='x')hits.push(i);});
  return hits;
}
const eighthHat='x.x. x.x. x.x. x.x.', backbeat='.... x... .... x...';
const shuffleHat='x.x x.x x.x x.x', halfSnare='... ... x.. ...';
const DRUM_COURSE=[
 {id:'drum-inversions',title:'Turn a paradiddle inside out',bpm:82,div:4,
  ...drumRows(['Rlrr Lrll Rlrr Lrll','rLlr lRrl rLlr lRrl','rrLr llRl rrLr llRl','rllR lrrL rllR lrrL']),
  drums:'Read the four sticking variations down the page. Keep the doubles quiet. The accent moves from the number to e, &, then a in successive bars.',
  isolate:'Loop bars 3–4. Say each accented subdivision aloud while keeping both sticks close to the pad between accents.',
  fix:'If a double turns into an accent, stop on its second stroke. Replay the group softly before adding the marked accent.',
  check:'Hear one accent per beat move through all four positions, then return to one without a pause.'},
 {id:'drum-triplet-doubles',title:'Move doubles through a triplet grid',bpm:88,div:3,
  ...drumRows(['Rrl Lrr Llr Rll','rRl lRr lLr rLl','rrL lrR llR rlL','Rlr Lrl Rrl Lrr']),
  drums:'Count each beat “one trip let”. Follow the hand row as the doubles straddle the beat. Move the loud stroke from the first to the second to the last triplet, then release into singles.',
  isolate:'Use bar 2. Play its first six strokes and accent the middle syllable of both beats.',
  fix:'If a double shortens, sing all three syllables at equal length and tap only the accents before filling the quiet notes back in.',
  check:'The click and the loud stroke separate in bars two and three. Bar four lands back on the click.'},
 {id:'drum-five-across',title:'Carry a five-note cell across 4/4',bpm:80,div:4,
  ...drumRows(Array.from({length:4},(_,bar)=>Array.from({length:16},(_,j)=>{const i=bar*16+j;const h='rl'[i%2];return i%5===0?h.toUpperCase():h;}).join(''))),
  drums:'Alternate uninterrupted sixteenths. Accent every fifth attack across the bar lines. Bars two, three and four begin inside the group. Reset the grouping at the repeat.',
  isolate:'Loop bars 1–2 and count the quarter notes with your foot. The second bar first accents beat two, not one.',
  fix:'If your foot follows the loud hand, play only the quarter-note foot pulse and recite the marked accents from the grid.',
  check:'Keep the underlying pulse steady through the shortened final group and restart with the right hand.'},
 {id:'drum-read-through',title:'Read the accent line through rests',bpm:84,div:4,
  ...drumRows(['R.lr .Lr. l.Rl .rL.','r.Lr l..R .lrL r.l.','R.lr .Lr. l.Rl .rL.','r.L. lR.l .rLr l..R']),
  drums:'Play each marked hand at its written subdivision. Let the unmarked cells pass in silence. Bar three recalls the opening line before the last bar changes its answer.',
  isolate:'Speak the counts of the loud strokes in bar two. Add the low taps without filling any blank cells.',
  fix:'If a rest pulls the next tap early, loop the bar and keep the stick poised until its count arrives.',
  check:'Bars one and three sound alike. The last accent of bar four and the new downbeat remain two separate attacks.'},
 {id:'drum-kick-reader',title:'Read a displaced kick under eighths',bpm:84,div:4,
  hat:drumLane(...Array(4).fill(eighthHat)),snare:drumLane(...Array(4).fill(backbeat)),
  kick:drumLane('x..x ..x. x... ...x','..x. .x.. x..x ..x.','x..x ..x. x... ...x','..x. .x.. .x.x ...x'),
  drums:'Keep closed-hat eighths and snare backbeats. Read the kick as a separate line. On the repeat, the final a of four runs directly into the kick on one.',
  isolate:'Loop bar four. Count e and a continuously while playing only kick and hats, then restore the backbeats.',
  fix:'If the snare follows the foot onto an offbeat, sing “two, four” while playing the kick line.',
  check:'The hands repeat identically across all four bars. Only the kick changes.'},
 {id:'drum-ghost-grid',title:'Thread ghost notes around the backbeat',bpm:86,div:4,
  hat:drumLane(...Array(4).fill(eighthHat)),snare:drumLane(...Array(4).fill(backbeat)),
  ghost:drumLane('.x.. ..x. .x.x ...x','..xx .x.. ...x .x..','.x.. ..x. .x.x ...x','...x .xx. .x.. ..xx'),
  kick:drumLane('x... ..x. x..x ....','x..x .... ..x. ...x','x... ..x. x..x ....','x..x .... ..x. ....'),
  drums:'Keep the hat even and play the parenthesized snare notes low. Give beats two and four full backbeats, including after a quiet stroke on the preceding sixteenth.',
  isolate:'In bar two, play only the snare lane. Compare the two quiet notes before beat two with the loud stroke on two.',
  fix:'If a ghost swells before the backbeat, practice that quiet-to-loud pair alone, then add the hats.',
  check:'The backbeat remains easy to follow even with your eyes off the score.'},
 {id:'drum-halfshuffle',title:'Balance a half-time shuffle',bpm:82,div:3,
  hat:drumLane(...Array(4).fill(shuffleHat)),snare:drumLane(...Array(4).fill(halfSnare)),
  kick:drumLane('x.. ..x ... ..x','x.x ... ..x .x.','x.. ..x ... ..x','x.. .x. ..x ..x'),
  ghost:drumLane('.x. .x. .x. .x.','.x. .x. ... .x.','.x. .x. .x. .x.','.x. ... .x. .x.'),
  drums:'Play the first and last triplet on the hat, quiet snare on the marked middle triplets, and the main snare on three. Fit the kick into the same triplet grid.',
  isolate:'Play hats and ghost notes in bar one. Hear three equal slots to each beat before adding kick and the half-time backbeat.',
  fix:'If the groove straightens, sing all three triplets while tapping just the two hat notes.',
  check:'Beat three stays broad and centered while the kick and quiet snare fill different triplet slots.'},
 {id:'drum-linear-relay',title:'Split a linear phrase between hands and foot',bpm:88,div:4,
  linear:['hskh skhs khsk hssk','khsk hskh skhs kksh','hskh skhs khsk hssk','khsk htkt sktt kssh'],
  drums:'Each cell has just one attack. Use your right hand on hat, left on snare, and foot on kick. In bar four let the right hand travel to the tom.',
  isolate:'Loop bar two. Say the voices aloud, then play only the foot notes while continuing to mouth the whole phrase.',
  fix:'If a hat and kick sound together, slow down until you can hear a clean handoff between them.',
  check:'Every sixteenth has exactly one voice, even through the consecutive kicks and the tom answer.'},
 {id:'drum-orchestrate',title:'Orchestrate doubles against a kick ostinato',bpm:86,div:4,
  sticking:['rlrr lrll rlrr lrll','rllr lrrl rllr lrrl','rrlr llrl rrlr llrl','rllr lrrl rlrr lrll'],
  kick:drumLane(...Array(4).fill('x... ..x. x... ..x.')),
  drums:'Play the written sticking. Put R on closed hat for bars one and two, then on tom for bars three and four. L stays on snare. Keep the foot on one, the & of two, three and the & of four.',
  isolate:'Loop bars two and three separately. Locate every right-hand double before moving its surface.',
  fix:'If the kick chases a double, keep the foot pattern and play only the first hand note of each beat. Restore the inner notes.',
  check:'The timbre changes on bar three while the foot pattern and the sixteenth-note spacing stay intact.'},
 {id:'drum-fill-return',title:'Cross the bar line and recover the backbeat',bpm:92,div:4,
  hat:drumLane(eighthHat,'x.x. x.x. x... ....','.... x.x. x.x. x.x.',eighthHat),
  snare:drumLane(backbeat,'.... x... .x.. x..x','..x. x... .... x...',backbeat),
  tom:drumLane('.... .... .... ....','.... .... ..xx .xx.','xx.x .... .... ....','.... .... .... ....'),
  kick:drumLane('x... ..x. x... ...x','x... ..x. x... ....','x... .... x..x ....','x... ..x. x... ...x'),
  drums:'Start the fill after beat three of bar two. Keep moving between snare and tom over the next bar line. The kick marks one under the tom. Rejoin hat and snare together on two.',
  isolate:'Hear bars 2–3 together. Say “one” on the first tom of bar three and “two” on the returning backbeat.',
  fix:'If you restart the hats on one, loop bar three and keep the hat hand over the tom until beat two.',
  check:'The fill crosses one, the kick still lands on one, and the full backbeat returns exactly on two.'},
 {id:'drum-triplet-break',title:'Turn shuffle time into a linear triplet fill',bpm:94,div:3,
  hat:drumLane(shuffleHat,shuffleHat,'x.x x.x ... ...','... x.x x.x x.x'),
  snare:drumLane(halfSnare,halfSnare,'... ... x.. .x.','.x. x.. ... x..'),
  tom:drumLane('... ... ... ...','... ... ... ...','... ... .x. x..','x.. ... ... ...'),
  kick:drumLane('x.. ..x ... ..x','x.. .x. ..x ...','x.. ..x ..x ..x','..x ... x.. ..x'),
  drums:'Establish half-time shuffle for two bars. Start a snare–tom–kick triplet on three of bar three. Carry the fill through one of bar four and switch to a backbeat on two and four.',
  isolate:'Take bars 3–4. Sing the three syllables evenly through the switch from shuffle hats to the fill.',
  fix:'If the triplets rush, play only each beat’s first voice, then add the middle and last strokes.',
  check:'The quarter-note tempo stays fixed when the fill ends and the snare moves from half time to two and four.'},
 {id:'drum-phrase-test',title:'Perform a four-bar groove with a displaced ending',bpm:96,div:4,
  hat:drumLane(eighthHat,eighthHat,'x..x ..x. .x.. x..x','..x. .x.. .... ....'),
  snare:drumLane(backbeat,backbeat,'.... x... .... x...','.... x... x..x ..x.'),
  ghost:drumLane('.x.. .... ...x ....','...x .x.. .... ..x.','.... .... .... ....','.... .... .... ....'),
  tom:drumLane('.... .... .... ....','.... .... .... ....','.... .... .... ....','.... .... .x.. x..x'),
  kick:drumLane('x... ..x. x..x ....','x..x .... ..x. ...x','x... ..x. x..x ....','x... ..x. ..x. .x..'),
  drums:'Play two bars of ghosted groove. In bar three the hat starts a three-sixteenth cycle that carries into bar four. Keep the backbeats in place until the final two beats split between hands and foot.',
  isolate:'Rehearse bars 3–4. Count the hat accents across the bar line, then speak the last eight voices: snare, tom, kick, snare, tom, kick, snare, tom.',
  fix:'If the repeat feels early, keep counting through the last tom on a of four and land the first kick with the hat.',
  check:'With the guide off, make all three textures audible and land the new one without changing tempo.'}
];
for(const study of DRUM_COURSE){
  study.bars=4;
  if(study.linear){
    const phrase=study.linear.join('').replace(/ /g,'');
    for(const [key,symbol] of [['hat','h'],['snare','s'],['tom','t'],['kick','k']])
      study[key]=Array.from(phrase,(ch,i)=>ch===symbol?i:-1).filter(i=>i>=0);
  }
  if(study.sticking){
    study.hands=study.sticking.join('').replace(/ /g,'').toUpperCase();
    study.hat=[];study.snare=[];study.tom=[];
    [...study.hands].forEach((hand,i)=>study[hand==='L'?'snare':i<32?'hat':'tom'].push(i));
  }
  LESSON_COACH[study.id]=[study.isolate,study.check];
}
PLAY_PATH.drums.push(...DRUM_COURSE);

const PART_SONGS={
 bass:[
 ['Queen','Another One Bites the Dust','Match the silence between repeated notes in the opening groove.','queen-another-one-bites-the-dust-bass-tab-s371','bass-release'],
 ['Nirvana','Come As You Are','E-standard arrangement. Follow the string crossings through one complete riff.','nirvana-come-as-you-are-bass-e-standard-bass-tab-s3813913','bass-alternate'],
 ['Muse','Hysteria','Isolate a short run and check that its last subdivision lands before the next downbeat.','muse-hysteria-bass-tab-s872817','bass-burst']],
 drums:[
 ['Fleetwood Mac','Dreams','Follow the hi-hat pulse through one verse groove.','fleetwood-mac-dreams-drum-tab-s23726','drum-kick-reader'],
 ['Led Zeppelin','When the Levee Breaks','Count aloud through the bass-drum placements while keeping the backbeat steady.','led-zeppelin-when-the-levee-breaks-drum-tab-s11512','drum-ghost-grid'],
 ['Rush','Tom Sawyer','Choose a kit fill and identify the first groove attack after it. Practice that landing with the last beat of the fill.','rush-tom-sawyer-drum-tab-s287','drum-fill-return'],
 ['Tool','Schism','Count the recurring phrase aloud and mark each restart before adding the drum part.','tool-schism-drum-tab-s6700','drum-five-across']]
};
function songShelf(part){
 return '<section class="stack studio-unit" data-song-shelf><h3>Song tabs</h3>'+PART_SONGS[part].map(([artist,title,cue,slug,id])=>'<article><a href="https://www.songsterr.com/a/wsa/'+slug+'" target="_blank" rel="noopener">'+artist+' · '+title+' ↗</a><p>'+cue+'</p>'+(playable(part,bandCatalog(part).find(s=>s.id===id))?'<button class="btn sm" data-piece="'+id+'">Practice the related study</button>':'')+'</article>').join('')+'</section>';
}
const toolState={root:0,minor:false,pattern:'Paradiddle',left:false,accent:0};
const STICKINGS={Paradiddle:'RLRRLRLL',Inverted:'RLLRLRRL',Delayed:'RRLRLLRL'};
function strokes(){return [...STICKINGS[toolState.pattern].repeat(2)].map(h=>toolState.left?(h==='R'?'L':'R'):h);}
function instrumentTools(part){
 if(part==='drums')return '<h2>Rudiment trainer</h2><p>Play one bar of sixteenths. Keep the sticking constant and move the accent to a different position in each beat. Change the lead hand and repeat.</p><div class="row"><label>Sticking <select data-tool="pattern">'+Object.keys(STICKINGS).map(p=>'<option '+(p===toolState.pattern?'selected':'')+'>'+p+'</option>').join('')+'</select></label><label>Accent on <select data-tool="accent">'+['Beat','e','&amp;','a'].map((label,i)=>'<option value="'+i+'" '+(i===toolState.accent?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label><input type="checkbox" data-tool="left" '+(toolState.left?'checked':'')+'> Lead with the left</label></div><p class="mono">'+strokes().map((h,i)=>(i%4===toolState.accent?'&gt;':'')+h).join(' · ')+'</p><button class="btn" data-tool-play>Hear one bar at '+S.metro.bpm+' BPM</button><p>Set the tempo in the metronome.</p>'+studyButton(PLAY_PATH.drums.find(s=>s.id==='drum-inversions'),part);
 const intervals=[0,toolState.minor?3:4,7],roles=['Root','Third','Fifth'];
 const map=BASS_OPEN.map((open,row)=>Array.from({length:6},(_,f)=>{
  const m=open+f,name=nn(m),role=roles[intervals.indexOf((m-toolState.root+12)%12)] || '';
  return '<button class="btn '+(role?'chord-tone':'')+'" data-bass-tone="'+m+'" aria-label="'+['G','D','A','E'][row]+' string, fret '+f+', '+name+' '+role+'"><strong>'+name+'</strong><small>'+f+(role?' · '+['R','3','5'][roles.indexOf(role)]:'')+'</small></button>';
 }).join('')).join('');
 return '<h2>Bass chord-tone finder</h2><p>Choose a chord, then play its root, third and fifth. Listen to what happens to the third when you switch from major to minor.</p><div class="row"><label>Root <select data-tool="root">'+Array.from({length:12},(_,i)=>'<option value="'+i+'" '+(i===toolState.root?'selected':'')+'>'+nn(i)+'</option>').join('')+'</select></label><label><input type="checkbox" data-tool="minor" '+(toolState.minor?'checked':'')+'> Minor chord</label></div><p>G, D, A, E from top to bottom · frets 0–5. R = root, 3 = third, 5 = fifth.</p><div class="bass-map">'+map+'</div><p role="status" data-tone-readout></p>'+studyButton(PLAY_PATH.bass.find(s=>s.id==='bass-thirds'),part);
}
document.addEventListener('change',e=>{
 const key=e.target.dataset.tool;if(!key)return;
 toolState[key]=(key==='root' || key==='accent')?Number(e.target.value):key==='pattern'?e.target.value:e.target.checked;
 stopReference();$('#studioPage').innerHTML=instrumentTools(S.ui.instrument);$('#studioPage [data-tool="'+key+'"]').focus();
});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-bass-tone],[data-tool-play]');if(!b)return;
 const ctx=ac();stopReference();
 if(b.hasAttribute('data-bass-tone')){referenceBus=bus(AU.notes);pluck(Number(b.dataset.bassTone),ctx.currentTime+.02,referenceBus,.85,1);$('#studioPage [data-tone-readout]').textContent=b.getAttribute('aria-label');}
 else{if(M.running)mStop();referenceBus=bus(AU.click);strokes().forEach((h,i)=>SND.snare(ctx.currentTime+.06+i*15/S.metro.bpm,i%4===toolState.accent?.94:.42,referenceBus));}
});

function studioOf(route){return /^(bass|drums)(?:\/|$)/.exec(route)?.[1] || 'guitar';}
function studioRoute(part,page){return part==='guitar'?page:part+'/'+page;}
function padLesson(s){return !s.hat?.length && !s.kick?.length && !s.tom?.length;}
function playable(part,s){return part!=='drums' || S.band.drums.setup!=='pad' || padLesson(s);}
function studioLessons(part){return STUDIOS[part].chapters.flatMap(ch=>ch.ids.map(id=>PLAY_PATH[part].find(s=>s.id===id))).filter(s=>playable(part,s));}
function studioSetup(part){
  if(part==='guitar')return '<details class="studio-setup"><summary>Guitar setup</summary><p>Use the tuner to check your open strings. Set handedness in Settings to mirror guitar diagrams.</p><div class="row"><button class="btn" data-go="tuner">Tune guitar</button><button class="btn" data-studio-settings>Guitar settings</button></div></details>';
  const bass=part==='bass', settings=S.band[part], choices=bass?[['fingers','Fingerstyle'],['pick','Pick']]:[['kit','Drum kit'],['pad','Practice pad']];
  const radios=choices.map(([v,title])=>'<option value="'+v+'" '+(settings.setup===v?'selected':'')+'>'+title+'</option>').join('');
  const refs=bass?'<p>Match your open strings from lowest to highest.</p><div class="row">'+['E1','A1','D2','G2'].map((label,i)=>'<button class="btn" data-reference="'+(3-i)+'" aria-label="Play '+label+' reference">'+label+'</button>').join('')+'</div>':'<p>'+(settings.setup==='pad'?'Place the pad at snare height. Use the Hand row to follow right and left strokes. Your path shows studies playable on one surface.':'Close the hi-hat with your foot. Set the snare and hat within easy reach, then check kick, snare and hat individually.')+'</p>';
  return '<details class="studio-setup"><summary>'+STUDIOS[part].name+' setup</summary><label class="f"><span>'+(bass?'Plucking technique':'Playing surface')+'</span><select data-studio-setup>'+radios+'</select></label>'+refs+(!bass && settings.setup==='kit'?'<div class="row">'+['kick','snare','hat','tom'].map(v=>'<button class="btn" data-kit-voice="'+v+'">'+({kick:'Kick',snare:'Snare',hat:'Closed hat',tom:'Tom'})[v]+'</button>').join('')+'</div>':'')+'</details>';
}
function studyButton(s,part){const best=S.band[part].best[s.id];if(!playable(part,s))return '<article class="card stack"><h3>'+s.title+'</h3><span>Clean at '+Number(best)+' BPM · drum kit</span></article>';return '<button class="excard" data-piece="'+s.id+'"><h3>'+s.title+'</h3><span>'+bandTempo(part,s)+' BPM'+(best?' · clean at '+Number(best):'')+'</span></button>';}
function studioPage(part,page){
  const cfg=STUDIOS[part],state=S.band[part],lessons=studioLessons(part);
  let current=bandStudy(part);
  const next=lessons.find(s=>!state.best[s.id]) || lessons[0];
  const completed=lessons.filter(s=>state.best[s.id]).length;
  const weekly=Array.from({length:7},(_,i)=>studioSeconds(S.days[dayAdd(-i)],part)).reduce((sum,n)=>sum+n,0);
  const head=(title,desc)=>'<div class="vhead"><div class="stack"><span class="label">'+cfg.name+'</span><h2>'+title+'</h2></div><p class="small muted">'+desc+'</p></div>';
  const cards=list=>'<div class="excards">'+list.map(s=>studyButton(s,part)).join('')+'</div>';
  if(page==='tools')return instrumentTools(part);
  if(page==='today' && part==='drums' && PLAY_PATH.drums.includes(current) && !current.bars)current=next;
  if(page==='today')return head('Today’s practice',cfg.subtitle)+studioSetup(part)+'<p><a href="#'+part+'/tools">'+(part==='bass'?'Explore bass chord tones':'Practice drum rudiments')+'</a></p><div class="studio-columns"><section class="card stack"><h3>Practice this lesson</h3>'+studyButton(current,part)+'<p>'+(LESSON_COACH[current.id]?.[1] || current[part])+'</p></section><section class="card stack"><h3>Your course</h3><span>'+completed+' of '+lessons.length+' lessons logged clean</span>'+(current!==next?studyButton(next,part):'')+'<div><button class="btn" data-go="'+studioRoute(part,'learn')+'">Open course</button></div></section></div>';
  if(page==='learn')return head(part==='bass'?'Electric bass course':'Drum studies',part==='bass'?'Move from controlling a single note to writing a line through changes.':'Four-bar performance studies for players comfortable with a backbeat and sixteenth-note counting. Each starting tempo can be slowed.')+cfg.chapters.map((ch,i)=>{
    const items=lessons.filter(s=>ch.ids.includes(s.id));if(!items.length)return '';
    const [question,answers]=CHECKS[part][i];
    return '<section class="card stack studio-unit"><h3>'+ch.title+'</h3><p>'+ch.cue+'</p>'+cards(items)+'<details><summary>Check your understanding'+(state.checks[part==='drums'?'course-'+i:i]?' · passed':'')+'</summary><p>'+question+'</p><div class="row">'+answers.map((a,j)=>'<button class="btn" data-check="'+i+'-'+j+'">'+a+'</button>').join('')+'</div><p role="status"></p></details></section>';
  }).join('');
  if(page==='library')return head(part==='bass'?'Bass library':'Drum library','Choose a study or open a teaching reference.')+'<section class="stack"><h3>Technique studies</h3>'+cards(lessons)+'</section>'+(playable(part,BAND[0])?'<section class="stack studio-unit"><h3>Ensemble grooves</h3><p>Rehearse your part against the other instrument.</p>'+cards(BAND)+'</section>':'')+(part==='drums'?'<details class="studio-unit"><summary>Earlier technique studies</summary>'+cards(PLAY_PATH.drums.filter(s=>!s.bars && playable(part,s)))+'</details>':'')+songShelf(part)+'<section class="card stack studio-unit"><h3>Books and courses</h3>'+PATH_RESOURCES[part].map(([name,url])=>'<a href="'+url+'" target="_blank" rel="noopener">'+name+'</a>').join('')+'</section>';
  const logged=bandCatalog(part).filter(s=>state.best[s.id]);
  return head(part==='bass'?'Bass progress':'Drum progress','Best self-rated clean tempo by study.')+'<div class="row"><strong>'+Math.floor(weekly/60)+' min this week</strong><strong>'+completed+' / '+lessons.length+' lessons</strong><span> · '+cfg.chapters.filter((_,i)=>state.checks[part==='drums'?'course-'+i:i]).length+' knowledge checks passed</span></div><section class="stack studio-unit">'+(logged.length?cards(logged):'<p>Log a clean take in a lesson to start your record.</p>'+studyButton(next,part))+'</section>';
}
function bandInstruction(part,study){
  if(part==='bass' && S.band.bass.setup==='pick'){
    const picked={'bass-alternate':'Use down and up strokes on successive attacks, even after the rest. Match their volume. Move from A to D in the second bar and mute the string you leave.',
      'bass-release':'Pick open E. Touch the string on the first empty count to stop it. Repeat on A, keeping the low E muted.',
      offbeat:'Alternate pick strokes on A. Catch the kick on the “and” of two, cut the note cleanly and leave the last eighth empty.'};
    if(picked[study.id])return picked[study.id];
  }
  return study[part];
}
let referenceBus=null;
function stopReference(){if(referenceBus){killBus(referenceBus);referenceBus=null;}}
function choosePiece(part,id){const study=bandCatalog(part).find(s=>s.id===id);if(!study || !playable(part,study))return;S.band[part].study=id;save();switchTab(part);}
$('#studioPicker').onchange=e=>{
  const page=curTab.split('/').pop();
  switchTab(studioRoute(e.target.value,PRIMARY_TABS.includes(page)?page:'today'));
};
document.addEventListener('change',e=>{
  if(!e.target.matches('[data-studio-setup]'))return;
  const part=S.ui.instrument;S.band[part].setup=e.target.value;
  if(!bandCatalog(part).some(s=>s.id===S.band[part].study && playable(part,s)))S.band[part].study=studioLessons(part)[0].id;
  save();switchTab(curTab,true);
  const setup=$('#studioPage .studio-setup');if(setup){setup.open=true;setup.querySelector('select').focus();}
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const part=S.ui.instrument;
  if(b.dataset.kitVoice){const ctx=ac();stopReference();referenceBus=bus(AU.click);SND[b.dataset.kitVoice](ctx.currentTime+0.02,0.85,referenceBus);}
  if(b.hasAttribute('data-studio-settings'))$('#openSettings').click();
  if(b.dataset.reference!==undefined){ac();stopReference();referenceBus=bus(AU.notes);pluck(BASS_OPEN[Number(b.dataset.reference)],AU.ctx.currentTime+0.02,referenceBus,0.9,2);}
  if(b.dataset.piece)choosePiece(part,b.dataset.piece);
  if(b.dataset.check){
    const [i,j]=b.dataset.check.split('-').map(Number),[, ,correct,why]=CHECKS[part][i];
    const box=b.closest('details');box.querySelector('[role=status]').textContent=(j===correct?'Correct. ':'Try again. ')+why;
    if(j===correct){S.band[part].checks[part==='drums'?'course-'+i:i]=true;box.querySelector('summary').textContent='Check your understanding · passed';save();}
  }
});

/* ---------- boot ---------- */
if(APP){
  $('#studioPicker').hidden=true;
  $('label[for="studioPicker"]').hidden=true;
  const title=document.createElement('strong');title.textContent=document.title;
  $('.studio-bar').prepend(title);
  const chooser=document.createElement('a');chooser.href='../apps.html';chooser.textContent='All apps';$('.studio-bar').append(chooser);
  if(APP!=='guitar'){const tool=document.createElement('a');tool.href='#'+APP+'/tools';tool.textContent=APP==='bass'?'Chord tones':'Rudiments';$('.studio-bar').append(tool);}
}
applySettingsUI(); renderHeaderStats(); renderBpm(); renderPill();
switchTab(tabFromHash(), true);
updateHdrH();
if (document.fonts) {
  const redrawType = () => { updateHdrH(); if (P.ex && !$('#exPlayer').hidden) { exColors(true); exDraw(exPos()); } };
  document.fonts.ready.then(redrawType);
  document.fonts.addEventListener('loadingdone', redrawType);
}
initDb();
})();
