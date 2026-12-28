'use strict';
// Level des Linux-Modus. build(pw, r) legt die Welt an; q = Auftrag, use = nützliche Befehle, hint, sol = Lösungsweg
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, a | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.int = n => r() * n | 0;
  r.pick = l => l[r.int(l.length)];
  r.str = n => Array.from({ length: n }, () => r.pick(ABC)).join('');
  r.shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = r.int(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  return r;
}
const binary = (r, n) => Array.from({ length: n }, () => String.fromCharCode(r() < .5 ? r.int(9) : 128 + r.int(128))).join('');
const world = (home, extra = {}) => {
  const { tmp = {}, srv, etc, ...rest } = extra;
  return { root: dir({ home: dir({ du: dir(home) }, { owner: 'root' }), tmp: dir(tmp, { mode: 0o777, owner: 'root' }), dev: dir({ null: fil('', { mode: 0o666, owner: 'root' }) }, { owner: 'root' }),
    ...(srv && { srv: dir(srv, { owner: 'root' }) }), etc: dir(etc || { hostname: fil('tippcode\n', { owner: 'root' }) }, { owner: 'root' }), root: dir({}, { mode: 0o700, owner: 'root' }) }, { owner: 'root' }), ...rest };
};

window.LEVELS = [
  { name: 'Der Zettel', q: 'Im Home-Ordner liegt eine Notiz mit dem Passwort.', use: 'ls, cat', hint: 'Erst schauen, was da ist. Dann den Inhalt ausgeben.',
    build: pw => world({ 'notiz.txt': fil(`Willkommen im Keller.\nDein erstes Passwort: ${pw}\n`) }), sol: ['cat notiz.txt'] },
  { name: 'Nur ein Strich', q: 'Das Passwort steht in einer Datei, die einfach "-" heißt.', use: 'cat', hint: 'cat - liest von der Tastatur. Gib den Pfad mit an.',
    build: pw => world({ '-': fil(pw + '\n') }), sol: ['cat ./-'] },
  { name: 'Leerzeichen', q: 'Die Datei mit dem Passwort hat Leerzeichen im Namen.', use: 'ls, cat', hint: 'Anführungszeichen, oder Tab drücken.',
    build: pw => world({ 'nicht anfassen bitte.txt': fil(pw + '\n') }), sol: ['cat "nicht anfassen bitte.txt"'] },
  { name: 'Versteckt', q: 'Der Ordner "schrank" sieht leer aus. Ist er aber nicht.', use: 'cd, ls -a, cat', hint: 'Dateien mit Punkt am Anfang zeigt ls nur mit einer Option.',
    build: pw => world({ schrank: dir({ '.geheim': fil(pw + '\n') }) }), sol: ['cd schrank', 'ls -a', 'cat .geheim'] },
  { name: 'Datensalat', q: 'In "kisten" liegen viele Dateien. Nur eine ist lesbarer Text.', use: 'file, cat', hint: 'file kann alle auf einmal prüfen.',
    build: (pw, r) => { const c = {}, good = r.int(12); for (let i = 0; i < 12; i++) c['kiste' + String(i).padStart(2, '0')] = fil(i === good ? pw + '\n' : binary(r, 40)); return world({ kisten: dir(c) }); },
    sol: ['file kisten/*', 'cat kisten/DATEI   (die mit ASCII text)'] },
  { name: 'Genau 143 Byte', q: 'Irgendwo unter "lager" liegt eine Datei mit genau 143 Byte. Darin steht das Passwort.', use: 'find, cat', hint: 'find kann nach Größe suchen. c steht für Byte.',
    build: (pw, r) => { const c = {}, a = r.int(6), b = r.int(5); for (let i = 0; i < 6; i++) { const s = {}; for (let k = 0; k < 5; k++) { let n = 60 + r.int(160); if (n === 143) n++; s['paket' + k] = fil(i === a && k === b ? (pw + '\n').padEnd(143, '.') : r.str(n)); } c['regal' + i] = dir(s); } return world({ lager: dir(c) }); },
    sol: ['find lager -size 143c', 'cat DATEI   (den gefundenen Pfad)'] },
  { name: 'Irgendwo', q: 'Die Datei heißt "tresor.key" und liegt irgendwo auf dem System. Fehlermeldungen stören nur.', use: 'find, 2>/dev/null', hint: 'Such ab / nach dem Namen.',
    build: (pw, r) => world({}, { srv: { alt: dir({ backup: dir({ [r.str(5)]: dir({ 'tresor.key': fil(pw + '\n', { owner: 'root' }) }, { owner: 'root' }) }, { owner: 'root' }), privat: dir({}, { mode: 0o700, owner: 'root' }) }, { owner: 'root' }) } }),
    sol: ['find / -name tresor.key 2>/dev/null', 'cat PFAD   (den gefundenen Pfad)'] },
  { name: 'Nadel im Log', q: 'In "server.log" steht das Passwort in der Zeile mit dem Wort "kellerschluessel".', use: 'grep', hint: 'grep MUSTER DATEI',
    build: (pw, r) => { const l = Array.from({ length: 900 }, (_, i) => `[${i}] ${r.pick(['login ok', 'ping', 'cache leer', 'neustart', 'backup fertig'])} ${r.str(12)}`); l.splice(100 + r.int(700), 0, `[sys] kellerschluessel ${pw}`); return world({ 'server.log': fil(l.join('\n') + '\n') }); },
    sol: ['grep kellerschluessel server.log'] },
  { name: 'Einzelstück', q: 'In "codes.txt" kommt jede Zeile mehrfach vor, nur das Passwort genau einmal.', use: 'sort, uniq, |', hint: 'uniq vergleicht nur Nachbarzeilen.',
    build: (pw, r) => { const l = [pw]; for (let i = 0; i < 60; i++) { const s = r.str(12); l.push(s, s); if (r() < .4) l.push(s); } return world({ 'codes.txt': fil(r.shuffle(l).join('\n') + '\n') }); },
    sol: ['sort codes.txt | uniq -u'] },
  { name: 'Binärsuppe', q: '"programm.bin" ist Datenmüll. Vor dem Passwort steht darin "PASS=".', use: 'strings, grep', hint: 'Erst die lesbaren Stellen rausholen, dann filtern.',
    build: (pw, r) => { let d = ''; for (let i = 0; i < 12; i++) d += binary(r, 30) + r.str(5 + r.int(6)); return world({ 'programm.bin': fil(d + binary(r, 20) + 'PASS=' + pw + binary(r, 90)) }); },
    sol: ['strings programm.bin | grep PASS'] },
  { name: 'Gleichheitszeichen', q: 'Die Datei "botschaft" ist kodiert. Das = am Ende verrät, womit.', use: 'base64', hint: 'base64 kann auch zurück.',
    build: pw => world({ botschaft: fil(btoa(`Passwort: ${pw}!`) + '\n') }), sol: ['base64 -d botschaft'] },
  { name: 'Verdreht', q: 'In "raetsel" wurde jeder Buchstabe um 13 Stellen verschoben.', use: 'cat, tr, |', hint: "tr 'A-Za-z' 'N-ZA-M…' — den zweiten Teil baust du selbst.",
    build: pw => world({ raetsel: fil(rot13(`Das Passwort ist ${pw}\n`)) }), sol: ["cat raetsel | tr 'A-Za-z' 'N-ZA-Mn-za-m'"] },
  { name: 'Matroschka', q: '"paket.hex" ist ein Hexdump von etwas mehrfach Verpacktem. Pack alles aus.', use: 'xxd -r, file, gunzip, tar', hint: 'Arbeite in /tmp. Nach jedem Schritt mit file nachsehen. gunzip will die Endung .gz.',
    build: pw => world({ 'paket.hex': fil(xxd(gzip(tar({ 'innen.gz': gzip(pw + '\n') })))) }),
    sol: ['cd /tmp', 'xxd -r ~/paket.hex > a.gz', 'gunzip a.gz', 'tar -xf a', 'zcat innen.gz'] },
  { name: 'Kein Zutritt', q: '"tagebuch.txt" gehört dir, aber du darfst es nicht lesen. Noch nicht.', use: 'ls -l, chmod, cat', hint: 'Dir fehlt das Leserecht.',
    build: pw => world({ 'tagebuch.txt': fil(`Liebes Tagebuch, das Passwort ist ${pw}\n`, { mode: 0 }) }), sol: ['chmod +r tagebuch.txt', 'cat tagebuch.txt'] },
  { name: 'Startknopf', q: '"oeffne.sh" rückt das Passwort raus, wenn man es ausführt.', use: 'chmod, ./', hint: 'Ausführrecht setzen, dann mit ./ starten.',
    build: pw => world({ 'oeffne.sh': fil('#!/bin/bash\n# Nicht reinschauen bringt nichts, das Passwort wird erst beim Start berechnet.\nentschluesseln\n', { run: () => `Klick. Passwort: ${pw}\n` }) }),
    sol: ['chmod +x oeffne.sh', './oeffne.sh'] },
  { name: 'Unterschied', q: 'In "neu.txt" wurde gegenüber "alt.txt" genau eine Zeile geändert. Die neue Zeile ist das Passwort.', use: 'diff', hint: 'diff alt neu',
    build: (pw, r) => { const a = Array.from({ length: 300 }, () => r.str(12)), b = [...a]; b[30 + r.int(250)] = pw; return world({ 'alt.txt': fil(a.join('\n') + '\n'), 'neu.txt': fil(b.join('\n') + '\n') }); },
    sol: ['diff alt.txt neu.txt'] },
  { name: 'Die Tabelle', q: '"leute.csv" hat die Spalten name,raum,code. Das Passwort ist der Code von "hausmeister".', use: 'grep, cut', hint: 'Erst die richtige Zeile, dann die dritte Spalte.',
    build: (pw, r) => { const l = Array.from({ length: 200 }, () => `${r.pick(['ada', 'linus', 'grace', 'alan', 'tasti'])}${r.int(99)},${r.int(40)},${r.str(12)}`); l.splice(r.int(200), 0, `hausmeister,0,${pw}`); return world({ 'leute.csv': fil('name,raum,code\n' + l.join('\n') + '\n') }); },
    sol: ['grep hausmeister leute.csv | cut -d , -f 3'] },
  { name: 'Verplappert', q: 'Ein laufender Prozess wurde mit dem Passwort als Argument gestartet.', use: 'ps', hint: 'ps aux zeigt die ganzen Aufrufe.',
    build: pw => world({}, { ps: ['du       217 sleep 9999', `du       304 waechter --passwort ${pw} --leise`] }), sol: ['ps aux'] },
  { name: 'Wer lauscht?', q: 'Auf diesem Rechner lauschen ein paar Dienste. Einer davon verrät das Passwort.', use: 'ss, nc', hint: 'Erst die offenen Ports ansehen, dann einzeln anklopfen.',
    build: (pw, r) => { const base = 30000 + r.int(900), ports = {}, good = r.int(4); for (let i = 0; i < 4; i++) ports[base + i * 7] = i === good ? `Psst: ${pw}` : r.pick(['Hier gibt es nichts.', '418 ich bin eine Teekanne', 'Falsche Tür.']); return world({}, { ports }); },
    sol: ['ss -tln', 'nc localhost PORT'] },
];
