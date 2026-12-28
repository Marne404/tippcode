'use strict';
/* Nachgebaute Mini-Shell mit eigenem Dateisystem. Läuft komplett im Browser, nichts davon ist ein echtes Linux. */
const HOME = '/home/du';
const dir = (c = {}, o = {}) => ({ d: true, c, mode: 0o755, owner: 'du', ...o });
const fil = (data = '', o = {}) => ({ data, mode: 0o644, owner: 'du', ...o });
const can = (n, bit) => !!((n.owner === 'du' ? n.mode >> 6 : n.mode) & bit);
const rot13 = s => s.replace(/[a-z]/gi, c => String.fromCharCode((c.charCodeAt(0) - (c < 'a' ? 65 : 97) + 13) % 26 + (c < 'a' ? 65 : 97)));
// Archive sind hier nachgeahmt: Kennung am Anfang, Inhalt unlesbar verpackt
const scramble = s => [...s].map(c => String.fromCharCode(c.charCodeAt(0) ^ 0x9c)).join('');
const gzip = s => '\x1f\x8b\x08\x00' + scramble(s);
const tar = files => 'ustar\x00' + scramble(JSON.stringify(files));
const fileType = n => n.d ? 'directory' : !n.data ? 'empty' : n.data.startsWith('\x1f\x8b') ? 'gzip compressed data' : n.data.startsWith('ustar\x00') ? 'POSIX tar archive'
  : n.data.startsWith('#!') ? 'Bourne-Again shell script, ASCII text' : /[^\t\n\r\x20-\x7e\u00a0-\u024f]/.test(n.data) ? 'data' : 'ASCII text';
const xxd = s => (s.match(/[\s\S]{1,16}/g) || []).map((c, i) => {
  const h = [...c].map(x => x.charCodeAt(0).toString(16).padStart(2, '0'));
  return (i * 16).toString(16).padStart(8, '0') + ': ' + (h.join('').match(/.{1,4}/g).join(' ')).padEnd(39) + '  ' + c.replace(/[^\x20-\x7e]/g, '.');
}).join('\n') + '\n';

function makeShell(world) {
  const sh = { cwd: HOME, root: world.root, env: { HOME, USER: 'du', SHELL: '/bin/bash', ...world.env }, ports: world.ports || {}, ps: world.ps || [] };
  const norm = p => {
    p = p === '~' || p.startsWith('~/') ? HOME + p.slice(1) : p;
    const out = [];
    for (const s of (p.startsWith('/') ? p : sh.cwd + '/' + p).split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s);
    return '/' + out.join('/');
  };
  const node = (p, cmd) => {
    let n = sh.root;
    for (const s of norm(p).split('/').filter(Boolean)) {
      if (n.d && !can(n, 1)) throw `${cmd}: ${p}: Permission denied`;
      n = n.d && Object.hasOwn(n.c, s) ? n.c[s] : null;
      if (!n) throw `${cmd}: ${p}: No such file or directory`;
    }
    return n;
  };
  const read = (p, cmd) => {
    const n = node(p, cmd);
    if (n.d) throw `${cmd}: ${p}: Is a directory`;
    if (!can(n, 4)) throw `${cmd}: ${p}: Permission denied`;
    return n.data;
  };
  const parent = (p, cmd) => {
    const a = norm(p), i = a.lastIndexOf('/'), d = node(a.slice(0, i) || '/', cmd);
    if (!d.d) throw `${cmd}: ${p}: Not a directory`;
    if (!can(d, 2)) throw `${cmd}: ${p}: Permission denied`;
    return [d, a.slice(i + 1)];
  };
  const write = (p, data, cmd, append) => {
    if (norm(p) === '/dev/null') return;
    const [d, name] = parent(p, cmd), old = Object.hasOwn(d.c, name) && d.c[name];
    if (old && (old.d || !can(old, 2))) throw `${cmd}: ${p}: Permission denied`;
    if (old) old.data = append ? old.data + data : data; else d.c[name] = fil(data);
  };
  const lines = s => s ? s.replace(/\n$/, '').split('\n') : [];
  const out = a => a.length ? a.join('\n') + '\n' : '';
  // Optionen: -abc wird zu a, b, c; Namen in withVal nehmen das nächste Wort als Wert
  const opts = (args, withVal = '') => {
    const o = {}, rest = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '--') { rest.push(...args.slice(i + 1)); break; }
      if (/^-\d+$/.test(a)) o.n = a.slice(1);
      else if (/^-[a-zA-Z]/.test(a)) for (let k = 1; k < a.length; k++) {
        if (withVal.includes(a[k])) { o[a[k]] = a.slice(k + 1) || args[++i] || ''; break; }
        o[a[k]] = true;
      }
      else rest.push(a);
    }
    return [o, rest];
  };
  const input = (files, stdin, cmd) => files.length ? files.map(f => f === '-' ? stdin : read(f, cmd)).join('') : stdin;
  const longLine = (n, name) => {
    const bits = [...'rwxrwxrwx'].map((c, i) => n.mode & (256 >> i) ? c : '-').join('');
    return `${n.d ? 'd' : '-'}${bits} ${n.owner.padEnd(5)} ${String(n.d ? 4096 : n.data.length).padStart(6)} ${name}`;
  };
  const walk = (p, n, visit, err) => {
    visit(p, n);
    if (!n.d) return;
    if (!can(n, 4) || !can(n, 1)) return err(p);
    for (const k of Object.keys(n.c).sort()) walk(p.replace(/\/$/, '') + '/' + k, n.c[k], visit, err);
  };
  const glob = g => new RegExp('^' + g.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');

  const C = {
    pwd: () => sh.cwd + '\n',
    whoami: () => 'du\n',
    echo: a => (a[0] === '-n' ? a.slice(1).join(' ') : a.join(' ') + '\n'),
    cd: a => { const p = a[0] || HOME, n = node(p, 'cd'); if (!n.d) throw `cd: ${p}: Not a directory`; if (!can(n, 1)) throw `cd: ${p}: Permission denied`; sh.cwd = norm(p); return ''; },
    ls: (a, stdin, err) => {
      const [o, f] = opts(a);
      return (f.length ? f : ['.']).map(p => {
        try {
          const n = node(p, 'ls');
          if (n.d && !o.d && !can(n, 4)) throw `ls: ${p}: Permission denied`;
          let e = !n.d || o.d ? [[p, n]] : Object.keys(n.c).sort().filter(k => o.a || o.A || k[0] !== '.').map(k => [k, n.c[k]]);
          if (n.d && !o.d && o.a) e = [['.', n], ['..', n], ...e];
          const body = o.l ? out(e.map(([k, x]) => longLine(x, k))) : e.length ? e.map(([k]) => /\s/.test(k) ? `'${k}'` : k).join(o[1] ? '\n' : '  ') + '\n' : '';
          return (f.length > 1 && n.d ? p + ':\n' : '') + body;
        } catch (x) { err(x); return ''; }
      }).join('');
    },
    cat: (a, stdin, err) => a.length ? a.map(f => { try { return f === '-' ? stdin : read(f, 'cat'); } catch (x) { err(x); return ''; } }).join('') : stdin,
    head: (a, s) => { const [o, f] = opts(a, 'nc'); return o.c ? input(f, s, 'head').slice(0, +o.c) : out(lines(input(f, s, 'head')).slice(0, +(o.n ?? 10))); },
    tail: (a, s) => {
      const [o, f] = opts(a, 'n'), l = lines(input(f, s, 'tail')), n = String(o.n ?? 10);
      return out(n[0] === '+' ? l.slice(+n - 1) : +n ? l.slice(-+n) : []);
    },
    wc: (a, s) => {
      const [o, f] = opts(a), t = input(f, s, 'wc');
      const all = { l: (t.match(/\n/g) || []).length, w: (t.match(/\S+/g) || []).length, c: t.length };
      const want = ['l', 'w', 'c'].filter(k => o[k]);
      return (want.length ? want : ['l', 'w', 'c']).map(k => all[k]).join(' ') + (f[0] ? ' ' + f[0] : '') + '\n';
    },
    grep: (a, s, err) => {
      const [o, [pat, ...files]] = opts(a, 'e');
      const p = o.e ?? pat; if (p === undefined) throw 'grep: Aufruf: grep [-ivnrc] MUSTER [DATEI…]';
      if (o.e !== undefined && pat !== undefined) files.unshift(pat);
      let re; try { re = new RegExp(p, o.i ? 'i' : ''); } catch { throw 'grep: ungültiges Muster'; }
      let src = files.map(f => [f, f]);
      if (o.r || o.R) { src = []; for (const f of files.length ? files : ['.']) walk(f, node(f, 'grep'), (q, n) => !n.d && src.push([q, q]), q => err(`grep: ${q}: Permission denied`)); }
      const hits = (name, text) => {
        const found = lines(text).map((l, i) => [l, i + 1]).filter(([l]) => re.test(l) !== !!o.v);
        const pre = o.r || o.R || src.length > 1 ? name + ':' : '';
        return o.c ? pre + found.length + '\n' : o.l ? (found.length ? name + '\n' : '') : out(found.map(([l, i]) => pre + (o.n ? i + ':' : '') + l));
      };
      return src.length ? src.map(([name, f]) => { try { return hits(name, read(f, 'grep')); } catch (x) { err(x); return ''; } }).join('') : hits('', s);
    },
    find: (a, stdin, err) => {
      const roots = []; while (a.length && a[0][0] !== '-') roots.push(a[0]), a = a.slice(1);
      const tests = [];
      for (let i = 0; i < a.length; i++) {
        const k = a[i], v = a[++i];
        if (v === undefined) throw `find: nach ${k} fehlt ein Wert`;
        if (k === '-name' || k === '-iname') { const re = new RegExp(glob(v).source, k === '-iname' ? 'i' : ''); tests.push((p, n) => re.test(p.split('/').pop())); }
        else if (k === '-type') tests.push((p, n) => v === 'd' ? !!n.d : !n.d);
        else if (k === '-user') tests.push((p, n) => n.owner === v);
        else if (k === '-size') {
          const m = /^([+-]?)(\d+)([ck]?)$/.exec(v); if (!m) throw `find: ungültige Größe ${v} (z.B. 100c oder +2k)`;
          const want = +m[2], unit = m[3] === 'c' ? 1 : m[3] === 'k' ? 1024 : 512;
          tests.push((p, n) => { if (n.d) return false; const s = Math.ceil(n.data.length / unit); return m[1] === '+' ? s > want : m[1] === '-' ? s < want : s === want; });
        } else throw `find: unbekannte Option ${k} (es gibt -name, -iname, -type, -size, -user)`;
      }
      const found = [];
      for (const r of roots.length ? roots : ['.']) walk(r, node(r, 'find'), (p, n) => tests.every(t => t(p, n)) && found.push(p), p => err(`find: ${p}: Permission denied`));
      return out(found);
    },
    file: a => out(a.map(f => { try { return `${f}: ${fileType(node(f, 'file'))}`; } catch (x) { return x; } })),
    stat: a => out(a.map(f => longLine(node(f, 'stat'), f))),
    du: a => { const [, f] = opts(a); return out((f.length ? f : ['.']).map(p => { let t = 0; walk(p, node(p, 'du'), (q, n) => t += n.d ? 0 : n.data.length, () => {}); return t + '\t' + p; })); },
    sort: (a, s) => { const [o, f] = opts(a); const l = lines(input(f, s, 'sort')).sort((x, y) => o.n ? parseFloat(x) - parseFloat(y) : x < y ? -1 : x > y ? 1 : 0); if (o.r) l.reverse(); return out(o.u ? [...new Set(l)] : l); },
    uniq: (a, s) => {
      const [o, f] = opts(a), g = [];
      for (const l of lines(input(f, s, 'uniq'))) if (g.length && g[g.length - 1][0] === l) g[g.length - 1][1]++; else g.push([l, 1]);
      return out(g.filter(([, n]) => o.u ? n === 1 : o.d ? n > 1 : true).map(([l, n]) => o.c ? String(n).padStart(4) + ' ' + l : l));
    },
    cut: (a, s) => {
      const [o, f] = opts(a, 'dfc'), spec = o.f ?? o.c; if (spec === undefined) throw 'cut: -f oder -c fehlt';
      const idx = String(spec).split(',').map(Number), d = o.d ?? '\t';
      return out(lines(input(f, s, 'cut')).map(l => o.c !== undefined ? idx.map(i => l[i - 1] ?? '').join('') : idx.map(i => l.split(d)[i - 1] ?? '').join(d)));
    },
    tr: (a, s) => {
      const set = x => x.replace(/(.)-(.)/g, (_, p, q) => { let r = ''; for (let c = p.charCodeAt(0); c <= q.charCodeAt(0); c++) r += String.fromCharCode(c); return r; }).replace(/\\n/g, '\n');
      if (a[0] === '-d') { const x = set(a[1] || ''); return [...s].filter(c => !x.includes(c)).join(''); }
      if (a.length < 2) throw "tr: Aufruf: tr 'a-z' 'A-Z'";
      const from = set(a[0]), to = set(a[1]);
      return [...s].map(c => { const i = from.indexOf(c); return i < 0 ? c : to[Math.min(i, to.length - 1)]; }).join('');
    },
    rev: (a, s) => out(lines(input(a, s, 'rev')).map(l => [...l].reverse().join(''))),
    base64: (a, s) => {
      const [o, f] = opts(a), t = input(f, s, 'base64');
      if (!o.d) return btoa(t) + '\n';
      try { return atob(t.replace(/\s/g, '')); } catch { throw 'base64: invalid input'; }
    },
    strings: (a, s) => out(input(a, s, 'strings').match(/[\x20-\x7e]{4,}/g) || []),
    xxd: (a, s) => {
      const [o, f] = opts(a), t = input(f, s, 'xxd');
      if (!o.r) return xxd(t);
      return lines(t).map(l => (l.split(': ')[1] || '').split('  ')[0].replace(/ /g, '').replace(/../g, h => String.fromCharCode(parseInt(h, 16)))).join('');
    },
    gunzip: (a, s) => {
      const [o, f] = opts(a);
      const data = input(f, s, 'gunzip');
      if (!data.startsWith('\x1f\x8b')) throw 'gunzip: not in gzip format';
      const plain = scramble(data.slice(4));
      if (o.c || !f.length) return plain;
      if (!f[0].endsWith('.gz')) throw `gzip: ${f[0]}: unknown suffix -- ignored`;
      const [d, name] = parent(f[0], 'gunzip'); d.c[name.slice(0, -3)] = fil(plain); delete d.c[name]; return '';
    },
    zcat: (a, s) => C.gunzip(['-c', ...a], s),
    tar: (a, s) => {
      const flags = (a[0] || '').replace('-', ''), name = a[1];
      const data = name && name !== '-' ? read(name, 'tar') : s;
      if (!/[xt]/.test(flags)) throw 'tar: Aufruf: tar -xf ARCHIV (entpacken) oder tar -tf ARCHIV (anzeigen)';
      if (!data.startsWith('ustar\x00')) throw 'tar: This does not look like a tar archive';
      const files = JSON.parse(scramble(data.slice(6)));
      if (flags.includes('x')) for (const [k, v] of Object.entries(files)) write(k, v, 'tar');
      return flags.includes('t') || flags.includes('v') ? out(Object.keys(files)) : '';
    },
    mv: a => { const [from, to] = a; if (!to) throw 'mv: Aufruf: mv QUELLE ZIEL'; const [sd, sn] = parent(from, 'mv'), n = node(from, 'mv'); let [td, tn] = parent(to, 'mv'); if (td.c[tn]?.d) td = td.c[tn], tn = sn; delete sd.c[sn]; td.c[tn] = n; return ''; },
    cp: a => { const [from, to] = a; if (!to) throw 'cp: Aufruf: cp QUELLE ZIEL'; const data = read(from, 'cp'); let t = to; try { if (node(to, 'cp').d) t = to + '/' + from.split('/').pop(); } catch {} write(t, data, 'cp'); return ''; },
    rm: a => { for (const f of opts(a)[1]) { const [d, name] = parent(f, 'rm'); if (node(f, 'rm').d) throw `rm: ${f}: Is a directory`; delete d.c[name]; } return ''; },
    mkdir: a => { for (const f of opts(a)[1]) { const [d, name] = parent(f, 'mkdir'); if (d.c[name]) throw `mkdir: ${f}: File exists`; d.c[name] = dir(); } return ''; },
    touch: a => { for (const f of a) { try { node(f, 'touch'); } catch { write(f, '', 'touch'); } } return ''; },
    chmod: a => {
      const [mode, ...files] = a; if (!files.length) throw 'chmod: Aufruf: chmod +x DATEI  oder  chmod 644 DATEI';
      for (const f of files) {
        const n = node(f, 'chmod');
        if (n.owner !== 'du') throw `chmod: ${f}: Operation not permitted`;
        const m = /^([ugoa]*)([+-=])([rwx]+)$/.exec(mode);
        if (/^[0-7]{3,4}$/.test(mode)) n.mode = parseInt(mode, 8);
        else if (m) {
          const bits = [...m[3]].reduce((v, c) => v | { r: 4, w: 2, x: 1 }[c], 0);
          const who = !m[1] || m[1].includes('a') ? 'ugo' : m[1];
          for (const w of who) { const sh2 = { u: 6, g: 3, o: 0 }[w]; if (m[2] === '+') n.mode |= bits << sh2; else if (m[2] === '-') n.mode &= ~(bits << sh2); else n.mode = n.mode & ~(7 << sh2) | bits << sh2; }
        } else throw `chmod: invalid mode: '${mode}'`;
      }
      return '';
    },
    diff: a => {
      const [x, y] = a; if (!y) throw 'diff: Aufruf: diff DATEI1 DATEI2';
      const p = lines(read(x, 'diff')), q = lines(read(y, 'diff')), r = [];
      for (let i = 0; i < Math.max(p.length, q.length); i++) if (p[i] !== q[i]) r.push(`${i + 1}c${i + 1}`, `< ${p[i] ?? ''}`, '---', `> ${q[i] ?? ''}`);
      return out(r);
    },
    env: () => out(Object.entries(sh.env).map(([k, v]) => k + '=' + v)),
    printenv: a => a[0] ? (a[0] in sh.env ? sh.env[a[0]] + '\n' : '') : C.env(),
    ps: () => out(['USER     PID COMMAND', 'du       201 -bash', ...sh.ps, 'du       388 ps']),
    ss: () => out(['State   Local Address:Port', ...Object.keys(sh.ports).map(p => `LISTEN  127.0.0.1:${p}`)]),
    netstat: () => C.ss(),
    nc: a => { const [host, port] = opts(a)[1]; if (!port) throw 'nc: Aufruf: nc localhost PORT'; if (host !== 'localhost' && host !== '127.0.0.1') throw 'nc: hier ist nur localhost erreichbar'; if (!(port in sh.ports)) throw 'nc: connect failed: Connection refused'; return sh.ports[port] + '\n'; },
    man: a => { const m = MAN[a[0]]; if (!m) throw `man: kein Eintrag für ${a[0] || '(nichts)'}`; return m + '\n'; },
    help: () => 'Befehle: ' + Object.keys(C).sort().join(' ') + '\nAuch: | > >> 2>/dev/null ; && * ~ $VAR, Tab vervollständigt, ↑↓ Verlauf.\nman BEFEHL erklärt kurz. login PASSWORT bringt dich ins nächste Level.\n',
  };

  // Zeile in Wörter und Operatoren zerlegen
  function lex(line) {
    const t = []; let w = null, q = '', quoted = false;
    const push = () => { if (w !== null) t.push({ w, quoted }); w = null; quoted = false; };
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === q) q = ''; else if (c === '$' && q === '"') { const m = /^\$(\w+)/.exec(line.slice(i)); if (m) { w += sh.env[m[1]] ?? ''; i += m[1].length; } else w += c; } else w += c; }
      else if (c === '"' || c === "'") { q = c; quoted = true; w ??= ''; }
      else if (c === '\\') w = (w ?? '') + (line[++i] ?? '');
      else if (/\s/.test(c)) push();
      else if (c === '2' && w === null && line[i + 1] === '>') { i += 1; const app = line[i + 1] === '>'; if (app) i++; t.push({ op: '2>' }); }
      else if ('|;>&'.includes(c)) { push(); const two = line[i + 1] === c && c !== ';'; t.push({ op: two ? c + c : c }); if (two) i++; }
      else if (c === '$' && /^\$\w/.test(line.slice(i))) { const m = /^\$(\w+)/.exec(line.slice(i)); w = (w ?? '') + (sh.env[m[1]] ?? ''); i += m[1].length; }
      else w = (w ?? '') + c;
    }
    if (q) throw 'bash: Anführungszeichen fehlt';
    push(); return t;
  }
  function expand({ w, quoted }) {
    if (quoted) return [w];
    if (w === '~' || w.startsWith('~/')) w = HOME + w.slice(1);
    if (!/[*?]/.test(w)) return [w];
    const cut = w.lastIndexOf('/') + 1, base = w.slice(0, cut), pat = w.slice(cut);
    try {
      const n = node(base || '.', 'ls'), re = glob(pat);
      const hit = Object.keys(n.c).sort().filter(k => (pat[0] === '.' || k[0] !== '.') && re.test(k)).map(k => base + k);
      return hit.length ? hit : [w];
    } catch { return [w]; }
  }
  function exec(name, args, stdin, err) {
    if (name.includes('/')) {
      const n = node(name, 'bash');
      if (n.d) throw `bash: ${name}: Is a directory`;
      if (!can(n, 1)) throw `bash: ${name}: Permission denied`;
      if (!n.run) throw `bash: ${name}: nicht ausführbar`;
      return n.run(args);
    }
    if (name === 'bash' || name === 'sh') { const n = node(args[0] || '', name); read(args[0], name); if (!n.run) throw `${name}: ${args[0]}: kein Skript`; return n.run(args.slice(1)); }
    if (!Object.hasOwn(C, name)) throw `bash: ${name}: command not found`;
    return C[name](args, stdin, err);
  }

  sh.run = line => {
    let shown = '', errors = [];
    try {
      const t = lex(line);
      let cmd = [], pipe = '', red = null, app = false, quiet = false, ok = true, skip = false;
      const flush = op => {
        if (cmd.length && !skip) {
          const argv = cmd.flatMap(expand), errs = [];
          let res = '';
          try { res = exec(argv[0], argv.slice(1), pipe, e => errs.push(e)); } catch (e) { errs.push(typeof e === 'string' ? e : `${argv[0]}: geht so nicht`); }
          ok = !errs.length;
          if (!quiet) errors.push(...errs);
          if (red !== null) { try { write(red, res, 'bash', app); } catch (e) { errors.push(e); ok = false; } res = ''; }
          if (op === '|') pipe = res; else { shown += res; if (res && !res.endsWith('\n')) shown += '\n'; pipe = ''; }
        }
        cmd = []; red = null; quiet = false;
        if (op === '&&') skip = skip || !ok; else if (op === ';') skip = false;
      };
      for (let i = 0; i < t.length; i++) {
        const k = t[i];
        if (k.op === undefined) cmd.push(k);
        else if (k.op === '>' || k.op === '>>' || k.op === '2>') {
          const f = t[++i]; if (!f || f.op !== undefined) throw 'bash: nach > fehlt ein Dateiname';
          if (k.op === '2>') quiet = true; else { red = f.w; app = k.op === '>>'; }
        } else if (k.op === '&' || k.op === '||') throw `bash: ${k.op} gibt es hier nicht`;
        else flush(k.op);
      }
      flush('');
    } catch (e) { errors.push(typeof e === 'string' ? e : 'bash: geht so nicht'); }
    return { out: shown, err: errors.join('\n') };
  };
  sh.complete = (word, first) => {
    if (first && !word.includes('/')) return Object.keys(C).concat('login', 'clear').filter(c => c.startsWith(word)).map(c => c + ' ');
    const cut = word.lastIndexOf('/') + 1, base = word.slice(0, cut), pat = word.slice(cut);
    try {
      const n = node(base || '.', 'ls');
      return Object.keys(n.c).sort().filter(k => k.startsWith(pat) && (pat[0] === '.' || k[0] !== '.')).map(k => base + k.replace(/([ '"])/g, '\\$1') + (n.c[k].d ? '/' : ' '));
    } catch { return []; }
  };
  return sh;
}

const MAN = {
  ls: 'ls [-l] [-a] [ORDNER]\n  Inhalt anzeigen. -a auch Verstecktes (Punkt am Anfang), -l mit Rechten, Besitzer und Größe.',
  cd: 'cd ORDNER\n  Ordner wechseln. cd .. geht eins hoch, cd allein nach Hause.',
  cat: 'cat DATEI…\n  Inhalt ausgeben. Heißt eine Datei wie eine Option (-), schreib ./davor. Namen mit Leerzeichen in Anführungszeichen.',
  file: 'file DATEI…\n  Sagt, was in einer Datei steckt. file * prüft alle.',
  find: "find [ORDNER] [-name 'MUSTER'] [-type f|d] [-size 100c] [-user NAME]\n  Sucht rekursiv. 2>/dev/null blendet Fehlermeldungen aus.",
  grep: 'grep [-i] [-v] [-r] [-n] [-c] MUSTER [DATEI…]\n  Zeigt Zeilen, die zum Muster passen.',
  sort: 'sort [-r] [-n] [-u] [DATEI]\n  Zeilen sortieren.',
  uniq: 'uniq [-c] [-u] [-d] [DATEI]\n  Gleiche Nachbarzeilen zusammenfassen. -u nur die einmaligen. Vorher sort!',
  strings: 'strings DATEI\n  Zeigt die lesbaren Zeichenfolgen in einer Binärdatei.',
  base64: 'base64 [-d] [DATEI]\n  Kodieren, mit -d dekodieren.',
  tr: "tr 'VON' 'NACH'\n  Zeichen ersetzen, liest aus der Pipe. Bereiche wie a-z gehen.",
  xxd: 'xxd [-r] [DATEI]\n  Hexdump erzeugen, mit -r wieder zurückwandeln.',
  gunzip: 'gunzip DATEI.gz\n  Entpackt gzip. zcat DATEI gibt den Inhalt direkt aus.',
  tar: 'tar -xf ARCHIV\n  Entpackt ein tar-Archiv. -tf zeigt nur den Inhalt.',
  chmod: 'chmod +r|+x|644 DATEI\n  Rechte ändern: r lesen, w schreiben, x ausführen.',
  ps: 'ps aux\n  Laufende Prozesse mit ihren Aufrufen.',
  env: 'env\n  Alle Umgebungsvariablen. echo $NAME zeigt eine einzelne.',
  diff: 'diff ALT NEU\n  Zeigt die Zeilen, die sich unterscheiden.',
  ss: 'ss -tln\n  Zeigt offene Ports.',
  nc: 'nc localhost PORT\n  Verbindet sich mit einem Port und zeigt die Antwort.',
  cut: "cut -d 'TRENNER' -f NR [DATEI]\n  Schneidet Spalten aus.",
  head: 'head [-n ANZAHL] [DATEI]\n  Die ersten Zeilen.', tail: 'tail [-n ANZAHL] [DATEI]\n  Die letzten Zeilen.',
  wc: 'wc [-l|-w|-c] [DATEI]\n  Zeilen, Wörter, Zeichen zählen.',
};
