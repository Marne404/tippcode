'use strict';
/* ---------- Linux-Modus: Oberfläche und Spielstand ---------- */
const shellEl = $('shell'), shOut = $('shOut'), shIn = $('shIn'), shPrompt = $('shPrompt');
const game = load('linux', { level: 0, seed: 0, total: 0 });
let shell = null, shLevel = -1, pw = '', lt0 = 0, lt1 = 0, hinted = false, hist = [], hpos = 0, restartAsk = 0;

function startLevel(announce = true) {
  if (!game.seed) { game.seed = 1 + Math.random() * 1e9 | 0; save('linux', game); }
  if (game.level >= LEVELS.length) return finished();
  const L = LEVELS[game.level], r = rng(game.seed + game.level * 7919);
  pw = r.str(12); shell = makeShell(L.build(pw, r)); shLevel = game.level; lt0 = performance.now(); lt1 = 0; hinted = false;
  if (announce) shPrint(`── Level ${game.level + 1}/${LEVELS.length}: ${L.name} ──`, 'acc');
  drawLevel(); drawPrompt();
}
function finished() {
  shell = makeShell(world({ 'urkunde.txt': fil(`Alle ${LEVELS.length} Level geschafft. Gesamtzeit: ${Math.round(game.total)}s\n`) }));
  shLevel = game.level; lt0 = lt1 = performance.now(); pw = '';
  shPrint(`Du bist durch! Alle ${LEVELS.length} Level in ${Math.round(game.total)}s. /neustart beginnt von vorn.`, 'gold');
  drawLevel(); drawPrompt();
}
function drawLevel() {
  const L = LEVELS[game.level];
  qEl.innerHTML = !L ? '<div>Geschafft. Alle Türen sind offen.</div>' : `<div><b>Level ${game.level + 1}: ${esc(L.name)}</b></div><div>${esc(L.q)}</div>` +
    (cfg.level === 'einfach' ? `<div class="dim">Nützlich: ${esc(L.use)}</div>` : '') +
    `<div class="dim">Gefunden? <span class="acc">login PASSWORT</span> · <span class="acc">help</span> zeigt alle Befehle</div>`;
  linuxStatus();
}
function linuxStatus() {
  if (cfg.mode !== 'linux' || !shell) return;
  const s = ((lt1 || performance.now()) - lt0) / 1000;
  statusEl.innerHTML = `<span class="acc">${game.level >= LEVELS.length ? '● Fertig!' : SPIN[(performance.now() / 120 | 0) % 4] + ' Schnüffelt…'}</span> <span class="dim">(${s.toFixed(0)}s)</span> <span class="dim">Linux · ${Math.min(game.level + 1, LEVELS.length)}/${LEVELS.length}</span>`;
}
setInterval(() => { if (cfg.mode === 'linux' && !view) linuxStatus(); }, 200);
const promptText = () => 'du@keller:' + (shell.cwd === HOME ? '~' : shell.cwd.startsWith(HOME + '/') ? '~' + shell.cwd.slice(HOME.length) : shell.cwd) + '$';
function drawPrompt() { shPrompt.textContent = promptText(); shellMenu(); }
function shPrint(text, cls = '') {
  const d = document.createElement('div'); d.className = cls; d.textContent = text;
  shOut.append(d); while (shOut.children.length > 200) shOut.firstChild.remove();
  shOut.scrollTop = term.scrollTop = 1e6;
}

/* /-Befehle: nur wenn die ganze Zeile der Anfang eines Spielbefehls ist, sonst ist es ein Pfad */
const shMatches = () => { const v = shIn.value.trim(); return v.startsWith('/') ? COMMANDS.filter(c => c[0].startsWith(v)) : []; };
function shellMenu() {
  if (cfg.mode !== 'linux') return;
  const m = shMatches(); sel = Math.max(0, Math.min(sel, m.length - 1));
  menuEl.innerHTML = m.map((c, i) => `<div class="row${i === sel ? ' on' : ''}" data-cmd="${c[0]}"><span>${c[0]}</span><span>${c[1]}</span></div>`).join('');
  foot.innerHTML = view ? '' : m.length ? '<span>↑↓ wählen · Enter ausführen · Esc zurück</span>' : '<span>Tab vervollständigt · ↑↓ Verlauf</span><span>/hinweis · /loesung</span>';
}
function runShellCmd(name) {
  const c = COMMANDS.find(c => c[0] === name); shIn.value = ''; sel = 0; click(true); c[2](); shellMenu(); focusIn();
}
function submit() {
  const m = shMatches();
  if (m.length) return runShellCmd(m[sel][0]);
  const line = shIn.value.trim(); shIn.value = '';
  shPrint(promptText() + ' ' + line, 'cmd');
  if (!line) return shellMenu();
  hist.push(line); hpos = hist.length; click(true);
  if (line === 'clear') { shOut.innerHTML = ''; return shellMenu(); }
  if (line === 'exit') { shPrint('Aus dem Keller kommt man nur durch alle Türen. /tippen wechselt den Modus.'); return shellMenu(); }
  const login = /^(?:login|su|ssh)(?:\s+(.*))?$/.exec(line);
  if (login) return tryLogin((login[1] || '').trim());
  const { out, err } = shell.run(line);
  if (out) shPrint(out.length > 20000 ? out.slice(0, 20000) + '\n… (abgeschnitten)' : out.replace(/\n$/, '').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '�'));
  if (err) { shPrint(err, 'bad'); petDo('hurt', 'hurt', 300); }
  drawPrompt();
}
function tryLogin(word) {
  if (!pw || word !== pw) {
    shPrint(word ? 'login: falsches Passwort' : 'login: Aufruf: login PASSWORT', 'bad'); fail(); tone(140, 0, .15, 'square', .04); petDo('hurt', 'hurt', 500); return shellMenu();
  }
  lt1 = performance.now();
  const s = (lt1 - lt0) / 1000; game.total += s; game.level++; save('linux', game);
  stats.linux = Math.max(stats.linux || 0, game.level); save('stats', stats);
  combo += 10; petDo('win', 'happy', 900); [523, 659, 784].forEach((f, i) => tone(f, i * .07, .25));
  shPrint(`Zugang gewährt. (${s.toFixed(0)}s)`, 'acc');
  burst(shellEl, [...shPrompt.textContent].map((ch, i) => ({ textContent: ch, getBoundingClientRect: () => { const b = shPrompt.getBoundingClientRect(); return { left: b.left + i * b.width / shPrompt.textContent.length, top: b.top }; } })), 'Level ' + game.level + ' ✓', 1.1, false);
  startLevel();
}
function hint() {
  if (cfg.mode !== 'linux') return entry('/hinweis', 'Hinweise gibt es im Linux-Modus. <span class="acc">/linux</span> schaltet um.');
  const L = LEVELS[game.level]; if (!L) return;
  if (cfg.level === 'schwer') return shPrint('Auf „schwer“ gibt es keine Hinweise. /config ändert das.', 'dim');
  shPrint(`Hinweis: ${L.hint}\nNützlich: ${L.use}`, 'dim');
}
function linuxSolution() {
  const L = LEVELS[game.level]; if (!L) return;
  let s = L.sol.join('\n');
  if (s.includes('PORT')) s = s.replace('nc localhost PORT', 'nc localhost PORT   (Ports aus ss der Reihe nach probieren)');
  shPrint('Lösungsweg:\n' + s + '\nDanach: login PASSWORT', 'dim');
}
function restart() {
  if (cfg.mode !== 'linux') return entry('/neustart', 'Gilt nur im Linux-Modus.');
  if (performance.now() - restartAsk > 8000) { restartAsk = performance.now(); return shPrint('Wirklich bei Level 1 anfangen? Dann nochmal /neustart.', 'gold'); }
  restartAsk = 0; Object.assign(game, { level: 0, seed: 0, total: 0 }); save('linux', game); shOut.innerHTML = ''; startLevel();
}
function complete() {
  const v = shIn.value, at = shIn.selectionStart, m = /(?:\\.|"[^"]*|[^\s|;>&"\\])*$/.exec(v.slice(0, at)), raw = m[0];
  const word = raw.replace(/^"/, '').replace(/\\(.)/g, '$1'), first = !v.slice(0, m.index).trim();
  const hits = shell.complete(word, first); if (!hits.length) return;
  let pre = hits[0]; for (const h of hits) while (!h.startsWith(pre)) pre = pre.slice(0, -1);
  if (hits.length > 1 && pre.replace(/\\/g, '') === word) return shPrint(hits.map(h => h.trim().replace(/\\/g, '')).join('  '), 'dim');
  shIn.value = v.slice(0, m.index) + pre + v.slice(at);
  shIn.setSelectionRange(m.index + pre.length, m.index + pre.length);
}
function shellKey(e) {
  const k = e.key, m = shMatches();
  if (document.activeElement !== shIn) focusIn();
  if (e.ctrlKey && (k === 'l' || k === 'c')) {
    if (k === 'l') { e.preventDefault(); shOut.innerHTML = ''; }
    else if (!String(getSelection()) && shIn.selectionStart === shIn.selectionEnd) { e.preventDefault(); shPrint(promptText() + ' ' + shIn.value + '^C', 'cmd'); shIn.value = ''; shellMenu(); }
    return;
  }
  if (k === 'Enter') { e.preventDefault(); if (!e.repeat) submit(); }
  else if (k === 'Tab') { e.preventDefault(); if (m.length) { shIn.value = m[sel][0]; } else complete(); click(); shellMenu(); }
  else if (k === 'Escape') { e.preventDefault(); shIn.value = ''; shellMenu(); }
  else if (k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault(); const d = k === 'ArrowDown' ? 1 : -1;
    if (m.length) sel = (sel + d + m.length) % m.length;
    else { hpos = Math.max(0, Math.min(hist.length, hpos + d)); shIn.value = hist[hpos] || ''; }
    click(); shellMenu();
  }
}
shIn.addEventListener('input', () => {
  const i = shIn.selectionStart - 1, b = shIn.getBoundingClientRect();
  click(); shellMenu();
  if (i >= 0) {
    const w = parseFloat(getComputedStyle(shIn).fontSize) * .6;
    combo++; step ^= 1; keyFxAt({ left: b.left + Math.min(i * w - shIn.scrollLeft, b.width - 10), top: b.top }, shIn.value[i] || '·'); petDo('hop');
  }
});
shIn.addEventListener('keyup', () => { if (!shIn.value) shellMenu(); });
shIn.addEventListener('focus', () => document.body.classList.remove('away'));
shellEl.addEventListener('click', () => { if (!String(getSelection())) focusIn(); });
