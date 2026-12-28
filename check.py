import json, re, subprocess
js = "global.window={};require('./challenges.js');console.log(JSON.stringify(window.CHALLENGES))"
for level, tasks in json.loads(subprocess.check_output(['node', '-e', js])).items():
    bad = []
    for c in tasks:
        ns = {}
        exec(f"def {c['f']}:\n" + ''.join('    ' + l + '\n' for l in c['s'].split('\n')), ns)
        fn = ns[c['f'].split('(')[0]]
        for args, want in c['t']:
            got = fn(*json.loads(json.dumps(args)))
            if got != want or isinstance(want, bool) != isinstance(got, bool): bad.append((c['f'], args, got, want))
        if 'n' in c and len(fn(c['n'][0])) != c['n'][1]: bad.append((c['f'], 'gross'))
    print(level, len(tasks), 'Aufgaben,', 'Fehler:' if bad else 'alle ok', bad or '')
