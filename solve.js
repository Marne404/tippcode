'use strict';
/* ---------- Code-Modus: selbst lösen, Python läuft per Pyodide in einem Worker ---------- */
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
const HARNESS = `
import json
def _tippcode(src, name, tests, big):
    ns = {}
    exec(compile(src, "<du>", "exec"), ns)
    fn = ns[name]
    bad = []
    for args, want in json.loads(tests):
        shown = ", ".join(map(repr, args))
        try:
            got = fn(*args)
        except Exception as e:
            bad.append([shown, repr(want), type(e).__name__ + ": " + str(e)])
            continue
        norm = list(got) if isinstance(got, tuple) else got
        if norm != want or isinstance(want, bool) != isinstance(norm, bool):
            bad.append([shown, repr(want), repr(got)[:200]])
    if big and not bad:
        n, length = json.loads(big)
        if len(fn(n)) != length:
            bad.append([str(n), str(length) + " Einträge", "andere Anzahl"])
    return json.dumps(bad)
`;
const WORKER = `
import { loadPyodide } from '${PYODIDE}pyodide.mjs';
let out = [];
const ready = (async () => {
  const py = await loadPyodide({ indexURL: '${PYODIDE}' });
  py.setStdout({ batched: s => out.length < 8 && out.push(s.slice(0, 200)) });
  py.runPython(${JSON.stringify(HARNESS)});
  postMessage({ ready: true });
  return py;
})();
ready.catch(e => postMessage({ broken: String(e) }));
onmessage = async e => {
  const py = await ready, { id, src, name, tests, big } = e.data; out = [];
  try { postMessage({ id, bad: JSON.parse(py.globals.get('_tippcode')(src, name, tests, big)), out }); }
  catch (err) { postMessage({ id, error: String(err.message).trim().split('\\n').slice(-4).join('\\n'), out }); }
};
`;

let worker = null, pyState = 'aus', job = 0, jobTimer = 0, busy = false;
function python() {
  if (worker) return;
  pyState = 'lädt';
  worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })), { type: 'module' });
  worker.onmessage = e => {
    const d = e.data;
    if (d.ready) { pyState = 'bereit'; if (busy) armTimeout(); return codeStatus(); }
    if (d.broken) if (d.broken) return dropPython('Python konnte nicht geladen werden. Internetverbindung prüfen und nochmal ausführen.');
    if (d.id !== job || !busy) return;
    clearTimeout(jobTimer); busy = false; verdict(d);
  };
  worker.onerror = e => { e.preventDefault(); dropPython('Python konnte nicht geladen werden. Internetverbindung prüfen und nochmal ausführen.'); };
}
function dropPython(msg) {
  clearTimeout(jobTimer); worker?.terminate(); worker = null; pyState = 'aus'; busy = false;
  if (msg) result(`<span class="bad">${msg}</span>`);
  codeStatus();
}
function armTimeout() {
  clearTimeout(jobTimer);
  jobTimer = setTimeout(() => { dropPython('Abgebrochen: läuft länger als 4 Sekunden. Endlosschleife?'); petDo('hurt', 'hurt', 450); python(); }, 4000);
}

const codeEl = $('code'), codeIn = $('codeIn'), codeHl = $('codeHl'), sigEl = $('sig'), outEl = $('out'), qEl = $('quest');
const CODE_LEVELS = ['einfach', 'mittel', 'schwer'], codeBags = {};
let task = null, t0 = 0, t1 = 0, peeked = false, cprev = '';
const fname = () => task.f.split('(')[0];
const coding = () => cfg.mode === 'coden';

function nextChallenge() {
  const lv = CODE_LEVELS.includes(cfg.level) ? cfg.level : 'einfach';
  if (!codeBags[lv]?.length) {
    const a = codeBags[lv] = [...CHALLENGES[lv]];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  }
  task = codeBags[lv].pop(); task.level = lv;
  if (busy) dropPython();
  peeked = false; t1 = 0; t0 = performance.now(); outEl.innerHTML = '';
  drawQuest();
  sigEl.innerHTML = paint(`def ${task.f}:`);
  setCode('    '); codeStatus(); term.scrollTop = 1e6;
}
function drawQuest() {
  const ex = task.t.slice(0, 2).map(([a, w]) => `${fname()}(${a.map(py).join(', ')}) → ${py(w)}`);
  qEl.innerHTML = `<div>${esc(task.q)}</div>` + ex.map(x => `<div class="dim">${esc(x)}</div>`).join('');
}
// JSON-Wert so zeigen, wie Python ihn schreibt
function py(v) {
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'string') return `"${v}"`;
  if (Array.isArray(v)) return `[${v.map(py).join(', ')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `"${k}": ${py(x)}`).join(', ')}}`;
  return String(v);
}
// ein <span> pro Zeichen, damit die Effekte wissen, wo ein Buchstabe steht
function paint(src) {
  const c = syntax(src, true);
  return [...src].map((ch, i) => ch === '\n' ? '\n' : `<span class="ok ${c[i]}">${esc(ch)}</span>`).join('');
}
function drawCode() { codeHl.innerHTML = paint(codeIn.value) + '\n'; }
function setCode(v, at = v.length) { codeIn.value = v; codeIn.setSelectionRange(at, at); cprev = v; drawCode(); codeMenu(); }

/* Befehle: eine Zeile, die mit / beginnt, ist kein Python */
function cmdLine() {
  const v = codeIn.value, at = codeIn.selectionStart, a = v.lastIndexOf('\n', at - 1) + 1, b = v.indexOf('\n', at);
  const end = b < 0 ? v.length : b, line = v.slice(a, end).trim();
  return line.startsWith('/') ? { a, end, line } : null;
}
const codeMatches = c => COMMANDS.filter(x => x[0].startsWith(c.line));
function codeMenu() {
  if (!coding()) return;
  const c = cmdLine();
  if (!c) { sel = 0; menuEl.innerHTML = ''; }
  else {
    const m = codeMatches(c); sel = Math.max(0, Math.min(sel, m.length - 1));
    menuEl.innerHTML = m.map((x, i) => `<div class="row${i === sel ? ' on' : ''}" data-cmd="${x[0]}"><span>${x[0]}</span><span>${x[1]}</span></div>`).join('') || '<div class="row"><span>Kein Treffer</span></div>';
  }
  foot.innerHTML = view ? '' : c ? '<span>↑↓ wählen · Enter ausführen · Esc zurück</span>'
    : '<span><b class="acc" data-run style="cursor:pointer">▶ Ausführen</b> · Strg+Enter oder leere Zeile</span><span>/config · /loesung</span>';
}
function takeCmdLine() {   // Befehlszeile wieder aus dem Code entfernen
  const c = cmdLine(); if (!c) return;
  const v = codeIn.value;
  const rest = v.slice(0, c.a) + v.slice(c.end + 1);
  setCode(rest.trim() ? rest.replace(/\n$/, '') : '    ');
}
function runCodeCmd(name) {
  const cmd = COMMANDS.find(x => x[0] === name); takeCmdLine(); click(true); cmd[2](); codeMenu(); focusIn();
}

function codeStatus() {
  if (!coding() || !task) return;
  const s = ((t1 || performance.now()) - t0) / 1000;
  const state = busy ? (pyState === 'bereit' ? 'Prüft…' : 'Lädt Python…') : t1 ? 'Gelöst!' : 'Grübelt…';
  statusEl.innerHTML = `<span class="acc">${t1 ? '●' : SPIN[(performance.now() / 120 | 0) % 4]} ${state}</span> <span class="dim">(${s.toFixed(1)}s)</span> <span class="dim">Code · ${task.level}</span>` +
    (pyState === 'lädt' && !busy ? ' <span class="dim">· Python lädt…</span>' : '');
}
setInterval(() => { if (coding() && !t1 && !view) codeStatus(); }, 100);

function result(html) { outEl.innerHTML = html; term.scrollTop = 1e6; }
function run() {
  if (busy) return;
  if (t1) return nextChallenge();
  const body = codeIn.value.replace(/\s+$/, '');
  if (!body.trim()) return result('<span class="dim">Erst etwas schreiben. /loesung zeigt die Musterlösung.</span>');
  busy = true; click(true); python();
  worker.postMessage({ id: ++job, src: `def ${task.f}:\n${body}\n`, name: fname(), tests: JSON.stringify(task.t), big: task.n ? JSON.stringify(task.n) : '' });
  if (pyState === 'bereit') armTimeout();
  result(''); codeStatus();
}
function verdict({ bad, error, out }) {
  const printed = out.length ? `<div class="dim">print:\n${esc(out.join('\n'))}</div>` : '';
  if (error || bad.length) {
    combo = 0; petDo('hurt', 'hurt', 600); tone(140, 0, .18, 'square', .05); fail();
    const body = error ? `<span class="bad">${esc(error)}</span>` : bad.slice(0, 3).map(([a, w, g]) =>
      `<span class="bad">✗</span> ${esc(fname())}(${esc(a)})\n  erwartet ${esc(w)}, bekommen <span class="bad">${esc(g)}</span>`).join('\n') +
      `\n<span class="dim">${task.t.length - bad.length} von ${task.t.length} Tests bestanden</span>`;
    result(`<div>${body}</div>${printed}`); return codeStatus();
  }
  t1 = performance.now();
  const s = (t1 - t0) / 1000, lv = task.level;
  const times = stats.code ||= {}, rec = times[lv] ||= { done: 0, best: 0, sum: 0 };
  const best = !peeked && rec.done >= 3 && s < rec.best;
  if (!peeked) { rec.done++; rec.sum += s; if (!rec.best || s < rec.best) rec.best = s; save('stats', stats); }
  combo += 10; petDo('win', 'happy', 900); click(true);
  (best ? [523, 659, 784, 1047] : [523, 784]).forEach((f, i) => tone(f, i * .07, .25));
  solvedFx(s.toFixed(1) + 's', best);
  entry(`def ${task.f}:\n${codeIn.value.replace(/\s+$/, '')}`, `<span class="acc">${s.toFixed(1)}s</span> · alle Tests grün ${peeked ? '<span class="dim">(mit Lösung, zählt nicht)</span>' : best ? '<b class="gold">Neuer Rekord!</b>' : ''}`);
  nextChallenge();
}
function solution() {
  if (cfg.mode === 'linux') return linuxSolution();
  if (!coding()) return entry('/loesung', 'Die gibt es im Code- und Linux-Modus: <span class="acc">/code</span> oder <span class="acc">/linux</span>.');
  peeked = true;
  result(`<span class="dim">Musterlösung (abtippen erlaubt, zählt nicht):</span>\n${paint(task.s.replace(/^/gm, '    '))}`);
}

function codeKey(e) {
  const k = e.key, c = cmdLine(), a = codeIn.selectionStart, b = codeIn.selectionEnd, v = codeIn.value;
  if (document.activeElement !== codeIn) focusIn();
  if (k === 'Escape') { e.preventDefault(); if (c) takeCmdLine(); else result(''); return; }
  if (c) {
    const m = codeMatches(c);
    if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); sel = (sel + (k === 'ArrowDown' ? 1 : -1) + (m.length || 1)) % (m.length || 1); click(); codeMenu(); }
    else if (k === 'Enter') { e.preventDefault(); if (m.length) runCodeCmd(m[sel][0]); }
    else if (k === 'Tab') { e.preventDefault(); if (m.length) { setCode(v.slice(0, c.a) + m[sel][0] + v.slice(c.end), c.a + m[sel][0].length); } }
    return;
  }
  if (k === 'Enter') { e.preventDefault(); if (!e.repeat) codeEnter(e.ctrlKey || e.metaKey || e.shiftKey); }
  else if (k === 'Tab') { e.preventDefault(); e.shiftKey ? nextChallenge() : insert('    '); }
  else if (k === 'Backspace' && a === b && !e.ctrlKey) {   // eine Einrückungsstufe auf einmal
    const before = v.slice(v.lastIndexOf('\n', a - 1) + 1, a);
    if (before.length >= 4 && !before.trim()) { e.preventDefault(); const n = before.length % 4 || 4; setCode(v.slice(0, a - n) + v.slice(b), a - n); click(); }
  }
}
function insert(s) { codeIn.setRangeText(s, codeIn.selectionStart, codeIn.selectionEnd, 'end'); onCode(); }
function codeEnter(force) {
  const v = codeIn.value, a = codeIn.selectionStart, before = v.slice(v.lastIndexOf('\n', a - 1) + 1, a);
  if (force) return run();
  if (a === v.length && !before.trim() && v.trim()) return run();     // leere Zeile am Ende
  const indent = /^ */.exec(before)[0] + (/:\s*$/.test(before) ? '    ' : '');
  insert('\n' + (indent || '    '));
}
function onCode() {
  const v = codeIn.value;
  drawCode(); click();
  if (v.length > cprev.length) {
    const i = codeIn.selectionStart - 1, el = i >= 0 && codeHl.children[i - (v.slice(0, i).split('\n').length - 1)];
    if (el && v[i] !== '\n') { combo++; step ^= 1; keyFxAt(el.getBoundingClientRect(), v[i]); petDo('hop'); }
  }
  cprev = v; codeMenu(); term.scrollTop = 1e6;
}
codeIn.addEventListener('input', onCode);
codeIn.addEventListener('beforeinput', e => { if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { e.preventDefault(); if (cmdLine()) { const m = codeMatches(cmdLine()); if (m.length) runCodeCmd(m[sel][0]); } else codeEnter(false); } });
for (const t of ['keyup', 'click']) codeIn.addEventListener(t, codeMenu);
codeIn.addEventListener('focus', () => document.body.classList.remove('away'));
