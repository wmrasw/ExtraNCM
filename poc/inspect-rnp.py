import zipfile, json, os, re
p = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM', 'plugins', 'RefinedNowPlaying-3.0.2.plugin')
with zipfile.ZipFile(p) as z:
    names = z.namelist()
    print('entries:', len(names))
    m = json.loads(z.read('manifest.json').decode('utf-8','ignore'))
    print('manifest:', json.dumps(m, ensure_ascii=False, indent=1)[:2500])
    main = None
    for n in names:
        if n.endswith('main.js') or n.endswith('index.js'):
            main = n
            code = z.read(n).decode('utf-8','ignore')
            print('main entry:', n, 'len', len(code))
            calls = sorted(set(re.findall(r'betterncm\.[A-Za-z0-9_.]+', code)))
            print('betterncm calls:', calls[:80])
            print('head:', code[:600].replace('\n',' ')[:600])
            break
