'use strict';
const $ = id => document.getElementById(id);
const term = $('term'), box = $('box'), textEl = $('text'), inp = $('in'), menuEl = $('menu'), panel = $('panel'),
  statusEl = $('status'), logEl = $('log'), foot = $('foot'), pet = $('pet');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = a => a[Math.random() * a.length | 0];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Speicher ---------- */
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem('tippcode.' + k)) }; } catch { return { ...d }; } };
const save = (k, v) => { try { localStorage.setItem('tippcode.' + k, JSON.stringify(v)); } catch {} };
const cfg = load('cfg', { befehle: true, saetze: true, memes: true, python: true, gdscript: true, mode: 'tippen', level: 'einfach',
  fx: calm ? 'aus' : 'normal', sound: true, auto: false, block: false, theme: 'Minze', size: 'normal', crt: false });
const stats = load('stats', { done: 0, best: 0, bestCombo: 0, recent: [], miss: {} });

const THEMES = { Minze: ['#5fe0b0', '#2f9c78'], Himmel: ['#6cbcff', '#3a78b8'], Kirsche: ['#ff7fa8', '#b8466c'], Zitrone: ['#f2dc5d', '#a8942c'] };
const SIZES = { klein: '14px', normal: '', groß: '21px', riesig: '26px' };
function applyCfg() {
  const r = document.documentElement, t = THEMES[cfg.theme] || THEMES.Minze;
  r.style.setProperty('--acc', t[0]); r.style.setProperty('--acc2', t[1]);
  SIZES[cfg.size] ? r.style.setProperty('--size', SIZES[cfg.size]) : r.style.removeProperty('--size');
  document.body.classList.toggle('crt', cfg.crt);
}

/* ---------- Maskottchen "Tasti" (eine Taste mit Beinen) ---------- */
const FACE = {
  open: ['..ttettttett..', '..ttettttett..'],
  blink: ['..tttttttttt..', '..ttettttett..'],
  happy: ['..ttettttett..', '..tetettetet..'],
  hurt: ['..tettttttet..', '..ttettttett..'],
};
let petFace = 'open', step = 0, faceTimer;
function drawPet() {
  const rows = ['......cc......', '..............', '..tttttttttt..', ...FACE[petFace], '..tttttttttt..', '..tttttttttt..', '.ssssssssssss.', '.ssssssssssss.',
    step ? '..ff.....ff...' : '...ff.....ff..'];
  const col = { t: 'var(--acc)', s: 'var(--acc2)', f: 'var(--acc2)', e: '#111416', c: combo >= 50 ? 'var(--gold)' : 'var(--fg)' };
  pet.innerHTML = rows.map((r, y) => [...r].map((c, x) => col[c] ? `<rect x="${x}" y="${y}" width="1.02" height="1.02" style="fill:${col[c]}"/>` : '').join('')).join('');
}
function petDo(cls, face, ms) {
  if (face) { petFace = face; clearTimeout(faceTimer); faceTimer = setTimeout(() => { petFace = 'open'; drawPet(); }, ms); }
  drawPet();
  pet.classList.remove('hop', 'win', 'hurt'); void pet.getBoundingClientRect(); pet.classList.add(cls);
}
setInterval(() => { if (petFace === 'open') { petFace = 'blink'; drawPet(); setTimeout(() => { if (petFace === 'blink') { petFace = 'open'; drawPet(); } }, 130); } }, 3700);

/* ---------- Sound ---------- */
let ac, noise;
function audio() {
  if (!cfg.sound) return null;
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC(); noise = ac.createBuffer(1, ac.sampleRate * .05, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function click(heavy) {
  if (!audio()) return;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; s.playbackRate.value = (heavy ? .6 : 1) * (.9 + Math.random() * .25);
  f.type = 'bandpass'; f.frequency.value = heavy ? 900 : 2100; g.gain.value = .3;
  s.connect(f).connect(g).connect(ac.destination); s.start();
}
function tone(freq, at, len, type = 'triangle', vol = .07) {
  if (!audio()) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}

/* ---------- Effekte: Buchstaben mit Gewicht ---------- */
const cv = $('fx'), cx = cv.getContext('2d');
let bits = [], pops = [], raf = 0, last = 0, shake = 0;
function resize() {
  const d = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * d; cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0);
  document.documentElement.style.setProperty('--vh', (visualViewport ? visualViewport.height : innerHeight) + 'px');
  term.scrollTop = 1e6;
}
addEventListener('resize', resize); visualViewport && visualViewport.addEventListener('resize', resize);
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const fxMul = () => ({ aus: 0, normal: 1, 'völlig drüber': 2.5 }[cfg.fx] ?? 1);
function bit(ch, x, y, color, vx, vy, size, life) {
  if (bits.length > 420) bits.shift();
  bits.push({ ch, x, y, color, vx, vy, size, life, age: 0, r: 0, vr: vx * .025 });
  kick();
}
function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000); last = now;
  cx.clearRect(0, 0, innerWidth, innerHeight); cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const floor = innerHeight - 8;
  bits = bits.filter(b => (b.age += dt) < b.life);
  for (const b of bits) {
    b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
    if (b.y > floor && b.vy > 0) { b.y = floor; b.vy *= -.42; b.vx *= .6; b.vr *= .5; }
    cx.globalAlpha = Math.min(1, (b.life - b.age) * 2.5); cx.fillStyle = b.color;
    cx.font = `bold ${b.size}px monospace`;
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillText(b.ch, 0, 0); cx.restore();
  }
  pops = pops.filter(p => (p.age += dt) < p.life);
  for (const p of pops) {
    const k = p.age / p.life, s = 1 + .9 * Math.exp(-p.age * 16);
    cx.globalAlpha = Math.min(1, (1 - k) * 2.5); cx.fillStyle = p.color; cx.font = `bold ${p.size * s}px monospace`;
    cx.textAlign = 'right'; cx.fillText(p.txt, p.x, p.y - 34 * (1 - (1 - k) ** 3));
  }
  cx.globalAlpha = 1;
  shake *= Math.exp(-dt * 11);
  term.style.transform = shake > .3 ? `translate(${(Math.random() - .5) * shake}px,${(Math.random() - .5) * shake}px)` : '';
  if (bits.length || pops.length || shake > .3) raf = requestAnimationFrame(frame);
  else { raf = 0; cx.clearRect(0, 0, innerWidth, innerHeight); }
}
function keyFx(i) { if (spans[i]) keyFxAt(spans[i].getBoundingClientRect(), target[i]); }
function keyFxAt(r, ch) {
  const m = fxMul(); if (!m) return;
  const heat = Math.min(1, combo / 80);
  const n = Math.round((1 + heat * 2) * m), c = combo >= 50 ? css('--gold') : css('--acc');
  for (let k = 0; k < n; k++) bit(k ? pick("·.'*+") : ch.trim() || '·', r.left + 5, r.top + 6, c,
    (Math.random() - .5) * (130 + heat * 200), -170 - Math.random() * (130 + heat * 180), k ? 13 : 12 + heat * 5, .7);
}
function badFx(i, ch) {
  const m = fxMul(); if (!m || !spans[i]) return;
  const r = spans[i].getBoundingClientRect();
  bit(ch.trim() || '␣', r.left + 5, r.top + 8, css('--bad'), (Math.random() - .5) * 90, -130, 20, 1.1);
  shake = Math.max(shake, 3 * m); kick();
}
function winFx(wpm, best) { burst(box, spans.slice(0, target.length), Math.round(wpm) + ' WPM', Math.min(1.6, .6 + wpm / 100), best); }
function solvedFx(label, best) { burst(codeEl, [...sigEl.children, ...codeHl.children], label, 1.1, best); }
function fail() { if (fxMul()) { shake = Math.max(shake, 5 * fxMul()); kick(); } }
function burst(host, letters, label, pow, best) {
  const m = fxMul(); if (!m) return;
  const cols = [css('--acc'), css('--fg'), best ? css('--gold') : css('--acc2')], b = host.getBoundingClientRect();
  letters.forEach(s => {
    const ch = s.textContent;
    if (!ch.trim() || ch[0] === '↵') return;
    const r = s.getBoundingClientRect(), dx = (r.left - (b.left + Math.min(b.width, 700) / 2)) * .7;
    for (let k = 0; k < Math.ceil(m); k++) bit(ch, r.left + 5, r.top + 10, pick(cols), dx + (Math.random() - .5) * 220, (-280 - Math.random() * 330) * pow, 17, 1.5 + Math.random() * .5);
  });
  pops.push({ txt: label + (best ? '  REKORD!' : ''), x: b.right - 14, y: b.top - 20, color: best ? css('--gold') : css('--acc'), size: best ? 34 : 26, age: 0, life: 1.3 });
  shake = Math.max(shake, (best ? 13 : 6) * m); kick();
}

/* ---------- Aufgaben ---------- */
const KINDS = Object.keys(CONTENT), bags = {};
let kind, target = '', spans = [], prev = '', cmdMode = false, sel = 0, started = 0, ended = 0, keys = 0, misses = 0, autoChars = 0, combo = 0, view = null, cfgSel = 0, verb = '';
const VERBS = ['Tippelt', 'Klappert', 'Hämmert', 'Tastet', 'Buchstabiert', 'Rattert', 'Fingert', 'Klackert'], SPIN = ['◐', '◓', '◑', '◒'];

function nextTask() {
  const on = KINDS.filter(k => cfg[k]);
  kind = pick(on.length ? on : KINDS);
  if (!bags[kind] || !bags[kind].length) {
    const a = bags[kind] = [...CONTENT[kind].items];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    if (a.length > 1 && a[a.length - 1] === target) a.unshift(a.pop());
  }
  target = bags[kind].pop(); verb = pick(VERBS); resetTry();
}
function resetTry() { setValue(''); prev = ''; started = ended = keys = misses = autoChars = 0; cmdMode = false; sel = 0; build(); render(); }
function setValue(v) { inp.value = v; try { inp.setSelectionRange(v.length, v.length); } catch {} }

const KW = /^(func|def|class|class_name|extends|return|if|elif|else|for|in|while|break|try|except|with|as|from|import|async|await|match|enum|var|const|signal|not|and|or|lambda|assert|is|self|void|True|False|None|true|false)$/;
function syntax(src, code = CONTENT[kind].code) {
  const cls = new Array(src.length).fill('');
  if (!code) return cls;
  const re = /(f?"[^"]*")|(@\w+|\$[\w/]+)|(\b\d[\d.]*)|([A-Za-z_]\w*)(?=(\()?)/g; let m;
  while ((m = re.exec(src))) {
    const c = m[1] ? 's' : m[2] ? 'd' : m[3] ? 'n' : KW.test(m[4]) ? 'k' : m[5] ? 'f' : '';
    cls.fill(c, m.index, m.index + m[0].length);
  }
  return cls;
}
let colors = [];
function build() {
  colors = syntax(target);
  textEl.innerHTML = [...target].map(c => `<span>${c === '\n' ? '↵\n' : esc(c)}</span>`).join('') + '<span> </span>';
  spans = [...textEl.children];
}
const COMMANDS = [
  ['/config', 'Einstellungen öffnen', () => openView('config')],
  ['/fs', 'Vollbild an oder aus', fullscreen],
  ['/code', 'Selbst programmieren (Python)', () => setMode('coden')],
  ['/tippen', 'Texte abtippen', () => setMode('tippen')],
  ['/loesung', 'Lösungsweg zeigen (Code und Linux)', () => solution()],
  ['/linux', 'Linux-Rätsel: Passwörter finden', () => setMode('linux')],
  ['/hinweis', 'Tipp zum Linux-Level', () => hint()],
  ['/neustart', 'Linux-Modus von vorn', () => restart()],
  ['/skip', 'Nächste Aufgabe', () => cfg.mode === 'linux' ? shPrint('Kein Überspringen. /loesung zeigt den Weg.', 'dim') : coding() ? nextChallenge() : nextTask()],
  ['/stats', 'Deine Statistik', showStats],
  ['/clear', 'Verlauf leeren', () => { logEl.innerHTML = shOut.innerHTML = ''; }],
  ['/help', 'Tasten und Befehle', showHelp],
];
const matches = () => COMMANDS.filter(c => c[0].startsWith(inp.value.trim()));

function render() {
  const v = inp.value;
  if (cmdMode) {
    textEl.innerHTML = `<span class="acc">${esc(v)}</span><span class="cur"> </span>`;
    const m = matches(); sel = Math.max(0, Math.min(sel, m.length - 1));
    menuEl.innerHTML = m.map((c, i) => `<div class="row${i === sel ? ' on' : ''}" data-cmd="${c[0]}"><span>${c[0]}</span><span>${c[1]}</span></div>`).join('') || '<div class="row"><span>Kein Treffer</span></div>';
    spans = [];
  } else {
    menuEl.innerHTML = '';
    if (!spans.length) build();
    spans.forEach((s, i) => {
      s.className = (i < v.length ? (v[i] === target[i] ? 'ok ' + colors[i] : 'no') : i === v.length ? 'cur' : '') + (target[i] === '\n' ? ' nl' : '');
    });
  }
  box.classList.toggle('live', !!started && !ended);
  foot.innerHTML = view ? '' : cmdMode ? '<span>↑↓ wählen · Enter ausführen · Esc zurück</span>'
    : `<span>${v === target ? '<b class="acc">Enter zum Abschicken</b>' : 'Tab überspringt · Esc setzt zurück'}</span><span>/config · /fs</span>`;
  drawHead(); tick(); term.scrollTop = 1e6;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
function drawHead() { $('headStats').textContent = stats.done ? `${stats.done} geschafft · Ø ${Math.round(avg(stats.recent.slice(-20)))} WPM · Rekord ${Math.round(stats.best)} WPM` : 'Bereit, wenn du es bist'; }
const wpmAt = t => { const n = inp.value.length - autoChars; return n < 2 ? 0 : (n - 1) / 5 / ((t - started) / 60000); };
function tick() {
  const kd = `<span class="dim">${CONTENT[kind].label}</span>`;
  if (!started || cmdMode) { statusEl.innerHTML = `<span class="acc">●</span> ${kd}`; return; }
  const t = ended || performance.now(), s = (t - started) / 1000;
  statusEl.innerHTML = `<span class="acc">${ended ? '●' : SPIN[(performance.now() / 120 | 0) % 4]} ${verb}…</span> <span class="dim">(${s.toFixed(1)}s · ${s > .6 ? Math.round(wpmAt(t)) : '–'} WPM)</span> ${kd}` +
    (combo >= 10 ? ` <span class="${combo >= 50 ? 'gold' : 'acc'}">Combo ×${combo}</span>` : '');
}
setInterval(() => { if (cfg.mode === 'tippen' && started && !ended && !view) tick(); }, 100);

/* ---------- Eingabe ---------- */
function miss(i, ch) {
  misses++; combo = 0; const w = target[i];
  if (w && w.trim()) { stats.miss[w] = (stats.miss[w] || 0) + 1; save('stats', stats); }
  badFx(i, ch); tone(140, 0, .12, 'square', .035); petDo('hurt', 'hurt', 450);
}
function onInput() {
  if (view) { setValue(prev); return; }
  let v = inp.value.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'").replace(/—/g, '--').replace(/\u00a0/g, ' ').replace(/\r?\n/g, '\n');
  const isCmd = v.startsWith('/') && !target.startsWith(v) && (cmdMode || COMMANDS.some(c => c[0].startsWith(v)));
  if (isCmd || cmdMode) {
    if (isCmd) { if (!cmdMode) sel = 0; cmdMode = true; started = ended = keys = misses = autoChars = 0; }
    else { cmdMode = false; spans = []; if (!target.startsWith(v)) v = ''; if (v) started = performance.now(); }
    setValue(v); prev = v; click(); render(); return;
  }
  v = v.slice(0, target.length);
  if (v.length > prev.length) {
    if (!started) started = performance.now();
    for (let i = prev.length; i < v.length; i++) {
      keys++;
      if (v[i] === target[i]) { combo++; if (combo > stats.bestCombo) stats.bestCombo = combo; keyFx(i); step ^= 1; petDo('hop'); }
      else { miss(i, v[i]); if (cfg.block) { v = v.slice(0, i); break; } }
    }
  }
  if (!v) { started = keys = misses = autoChars = 0; }
  click(); setValue(v); prev = v;
  ended = v === target ? performance.now() : 0;
  render();
  if (ended && cfg.auto) finish();
}
function onEnter() {
  if (cmdMode) { const m = matches(); if (m.length) runCmd(m[sel][0]); return; }
  const v = inp.value;
  if (v === target) return finish();
  if (target[v.length] === '\n') {                       // neue Zeile, Einrückung kommt automatisch
    if (!started) started = performance.now();
    const indent = /^\n+ */.exec(target.slice(v.length))[0];
    keys++; combo++; autoChars += indent.length - 1; keyFx(v.length);
    setValue(v + indent); prev = inp.value; click(true); petDo('hop'); render(); return;
  }
  box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); tone(110, 0, .12, 'square', .035);
}
box.addEventListener('animationend', () => box.classList.remove('shake'));
function rank(w, a) { return a < 90 ? 'Erst Ruhe, dann Tempo.' : w >= 110 ? 'Die Tastatur raucht.' : w >= 85 ? 'Richtig schnell.' : w >= 60 ? 'Läuft.' : w >= 40 ? 'Solide.' : 'Warmgetippt.'; }
function finish() {
  const wpm = wpmAt(ended), acc = 100 * (keys - misses) / keys, long = target.length >= 12;
  const best = long && stats.done >= 3 && wpm > stats.best;
  if (long && wpm > stats.best) stats.best = wpm;
  stats.done++; stats.recent = [...stats.recent, Math.round(wpm)].slice(-60); save('stats', stats);
  winFx(wpm, best); petDo('win', 'happy', 900); click(true);
  (best ? [523, 659, 784, 1047] : [523, 784]).forEach((f, i) => tone(f, i * .07, .25));
  entry(target, `<span class="acc">${Math.round(wpm)} WPM</span> · ${Math.round(acc)} % genau · ${((ended - started) / 1000).toFixed(1)}s <span class="dim">${best ? '<b class="gold">Neuer Rekord!</b>' : rank(wpm, acc)}</span>`);
  nextTask();
}
function entry(q, html) {
  const d = document.createElement('div'); d.className = 'entry';
  d.innerHTML = `<div class="q"><span class="dim">❯</span> ${esc(q)}</div><div class="r"><span class="dim">└ </span>${html}</div>`;
  const host = cfg.mode === 'linux' ? shOut : logEl;
  host.append(d); while (host === logEl && host.children.length > 25) host.firstChild.remove();
  shOut.scrollTop = 1e6;
}
function runCmd(name) {
  if (cfg.mode === 'linux') return runShellCmd(name);
  if (coding()) return runCodeCmd(name);
  const c = COMMANDS.find(c => c[0] === name); resetTry(); click(true); c[2](); if (!coding()) render(); focusIn();
}

/* ---------- Befehle ---------- */
function fullscreen() {
  const d = document, r = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
  const f = r.requestFullscreen || r.webkitRequestFullscreen;
  const fail = () => { entry('/fs', '<span class="bad">Dieser Browser erlaubt hier kein Vollbild.</span>'); render(); };
  if (!f) return fail();
  // Esc soll Menüs schließen statt das Vollbild zu beenden (nur Chromium; Esc gedrückt halten beendet es trotzdem)
  Promise.resolve(f.call(r)).then(() => navigator.keyboard?.lock?.(['Escape'])?.catch(() => {}), fail);
}
function showStats() {
  const r = stats.recent.slice(-30), hi = Math.max(...r, 1), lo = Math.min(...r, hi);
  const bars = r.map(x => '▁▂▃▄▅▆▇█'[Math.round((x - lo) / Math.max(1, hi - lo) * 7)]).join('');
  const bad = Object.entries(stats.miss).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, n]) => `<span class="bad">${esc(c)}</span> ${n}×`).join('  ');
  const code = Object.entries(stats.code || {}).filter(([, c]) => c.done).map(([l, c]) => `\n  Code ${l}: ${c.done} gelöst, Ø ${(c.sum / c.done).toFixed(1)}s, Rekord ${c.best.toFixed(1)}s`).join('');
  const lin = stats.linux ? `\n  Linux: bis Level ${stats.linux} von ${LEVELS.length}` : '';
  entry('/stats', !stats.done ? 'Noch nichts getippt.' + code + lin : `${stats.done} geschafft, längste Combo ${stats.bestCombo}\n  Ø ${Math.round(avg(r))} WPM, Rekord ${Math.round(stats.best)} WPM\n  <span class="acc">${bars}</span> <span class="dim">letzte ${r.length}</span>` + (bad ? `\n  Häufig verfehlt: ${bad}` : '') + code + lin);
}
function showHelp() {
  if (cfg.mode === 'linux') return entry('/help', COMMANDS.map(c => `<span class="acc">${c[0].padEnd(10)}</span>${c[1]}`).join('\n  ') + '\n  <span class="acc">Tab</span>       vervollständigt, <span class="acc">↑↓</span> blättert im Verlauf\n  <span class="dim">help (ohne /) zeigt die Shell-Befehle.</span>');
  entry('/help', COMMANDS.map(c => `<span class="acc">${c[0].padEnd(9)}</span>${c[1]}`).join('\n  ') + '\n  <span class="acc">Tab</span>      überspringt die Aufgabe\n  <span class="acc">Esc</span>      setzt den Versuch zurück\n  <span class="dim">Bei Code rückt Enter die nächste Zeile von selbst ein.</span>\n  <span class="dim">Im Code-Modus: Strg+Enter oder eine leere Zeile führt aus, Shift+Tab überspringt.</span>');
}

/* ---------- /config ---------- */
const OPTS = [
  { k: 'mode', label: 'Modus', vals: ['tippen', 'coden', 'linux'] },
  { k: 'level', label: 'Schwierigkeit', vals: ['einfach', 'mittel', 'schwer'] },
  ...KINDS.map(k => ({ k, label: CONTENT[k].label })),
  { k: 'fx', label: 'Effekte', vals: ['aus', 'normal', 'völlig drüber'] },
  { k: 'sound', label: 'Tastensound' },
  { k: 'auto', label: 'Ohne Enter abschicken' },
  { k: 'block', label: 'Bei Fehlern stehen bleiben' },
  { k: 'theme', label: 'Farbe', vals: Object.keys(THEMES) },
  { k: 'size', label: 'Schriftgröße', vals: Object.keys(SIZES) },
  { k: 'crt', label: 'Röhrenmonitor' },
];
function openView(v) { view = v; cfgSel = 0; drawPanel(); }
function closeView() {
  view = null; panel.hidden = true; statusEl.style.display = '';
  showMode();
}
// Oberfläche passend zum Modus: Abtippfeld oder Code-Editor
function showMode() {
  const c = coding(), l = cfg.mode === 'linux';
  box.style.display = c || l ? 'none' : ''; codeEl.hidden = outEl.hidden = !c; qEl.hidden = !(c || l); shellEl.hidden = !l; logEl.hidden = l;
  if (l) {
    if (!shell || shLevel !== game.level) startLevel(); else { drawLevel(); shellMenu(); }
  } else if (c) {
    python();
    if (!task || task.level !== cfg.level) nextChallenge(); else { drawQuest(); codeStatus(); codeMenu(); }
  } else if (!cfg[kind]) nextTask(); else render();
  focusIn();
}
function setMode(m) { cfg.mode = m; save('cfg', cfg); showMode(); }
function focusIn() { (cfg.mode === 'linux' ? shIn : coding() ? codeIn : inp).focus({ preventScroll: true }); }
function drawPanel(note = '') {
  panel.hidden = false; box.style.display = statusEl.style.display = 'none'; codeEl.hidden = qEl.hidden = outEl.hidden = shellEl.hidden = true; menuEl.innerHTML = foot.innerHTML = '';
  panel.innerHTML = '<h2>Einstellungen</h2>' + OPTS.map((o, i) => `<div class="row${i === cfgSel ? ' on' : ''}" data-opt="${i}"><span>${i === cfgSel ? '❯' : ' '} ${o.label}</span><span>${o.vals ? `‹ ${cfg[o.k]} ›` : cfg[o.k] ? 'an' : 'aus'}</span></div>`).join('') +
    `<p class="dim">${note || '↑↓ wählen · ←→ oder Leertaste ändern · <span class="acc" data-close style="cursor:pointer">Esc schließen</span>'}</p>`;
  term.scrollTop = 1e6;
  panel.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}
function change(dir) {
  const o = OPTS[cfgSel]; let note = '';
  if (o.vals) cfg[o.k] = o.vals[(Math.max(0, o.vals.indexOf(cfg[o.k])) + dir + o.vals.length) % o.vals.length];
  else if (KINDS.includes(o.k) && cfg[o.k] && KINDS.filter(k => cfg[k]).length === 1) note = 'Mindestens eine Textart muss an bleiben.';
  else cfg[o.k] = !cfg[o.k];
  save('cfg', cfg); applyCfg(); click(true); drawPanel(note);
}

document.addEventListener('keydown', e => {
  if (e.isComposing || (e.metaKey && !(e.key === 'Enter' && coding())) || (e.ctrlKey && !e.altKey && e.key !== 'Backspace' && !(e.key === 'Enter' && coding()) && !(cfg.mode === 'linux' && /^[cl]$/.test(e.key)))) return;
  const k = e.key;
  if (/^F\d+$/.test(k)) return;
  if (view) {
    e.preventDefault();
    if (k === 'Escape') return closeView();
    if (k === 'ArrowDown' || k === 'ArrowUp') { cfgSel = (cfgSel + (k === 'ArrowDown' ? 1 : -1) + OPTS.length) % OPTS.length; click(); drawPanel(); }
    else if (k === 'ArrowLeft') change(-1);
    else if (k === 'ArrowRight' || k === ' ' || k === 'Enter') change(1);
    return;
  }
  if (cfg.mode === 'linux') return shellKey(e);
  if (coding()) return codeKey(e);
  if (document.activeElement !== inp) focusIn();
  if (k === 'Enter') { e.preventDefault(); if (!e.repeat) onEnter(); }
  else if (k === 'Escape') { e.preventDefault(); resetTry(); }
  else if (k === 'Tab') { e.preventDefault(); if (cmdMode) { const m = matches(); if (m.length) { setValue(m[sel][0]); prev = inp.value; sel = 0; render(); } } else nextTask(); }
  else if (k.startsWith('Arrow') || k === 'Home' || k === 'End') {
    e.preventDefault();
    if (cmdMode && (k === 'ArrowUp' || k === 'ArrowDown')) { const n = matches().length || 1; sel = (sel + (k === 'ArrowDown' ? 1 : -1) + n) % n; click(); render(); }
  } else if (k === 'Backspace' && !cmdMode && !e.ctrlKey) {   // automatische Einrückung in einem Rutsch löschen
    const m = /\n+ *$/.exec(inp.value);
    if (m && target.startsWith(inp.value) && !/^[ \n]/.test(target.slice(inp.value.length))) {
      e.preventDefault(); autoChars = Math.max(0, autoChars - m[0].length + 1); setValue(inp.value.slice(0, m.index)); prev = inp.value; if (!prev) started = 0; click(); render();
    }
  }
});
inp.addEventListener('beforeinput', e => { if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { e.preventDefault(); onEnter(); } });
inp.addEventListener('input', e => { if (!e.isComposing) onInput(); });
inp.addEventListener('compositionend', () => onInput());
for (const t of ['paste', 'drop']) inp.addEventListener(t, e => e.preventDefault());
inp.addEventListener('focus', () => document.body.classList.remove('away'));
inp.addEventListener('blur', () => document.body.classList.add('away'));
document.addEventListener('click', e => {
  const c = e.target.closest('[data-cmd]'), o = e.target.closest('[data-opt]');
  if (c) return runCmd(c.dataset.cmd);
  if (e.target.closest('[data-run]')) { run(); return focusIn(); }
  if (e.target.closest('[data-close]')) closeView();
  else if (o && view) { cfgSel = +o.dataset.opt; change(1); }
  if (!String(getSelection()) && e.target !== codeIn) focusIn();
});

applyCfg(); drawPet(); resize(); nextTask();
// showMode() läuft erst, wenn solve.js geladen ist
addEventListener('DOMContentLoaded', showMode);
