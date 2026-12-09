import zipfile, os, json, re
root = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM', 'plugins')
for f in os.listdir(root):
    if f.startswith('LyricBar'):
        p = os.path.join(root, f)
        print('file:', f)
        with zipfile.ZipFile(p) as z:
            names = z.namelist()
            print('entries:', names)
            m = json.loads(z.read('manifest.json').decode('utf-8','ignore'))
            print('manifest:', json.dumps(m, ensure_ascii=False)[:1800])
            main = m.get('injects', {}).get('Main', [{}])[0].get('file')
            if main and main in names:
                code = z.read(main).decode('utf-8','ignore')
                print('main:', main, 'len', len(code))
                for kw in ['lyrics-updated','currentLyrics','betterncm.', 'onConfig', 'document.body', 'appendChild', 'className', 'id=']:
                    print('  ', kw, code.count(kw))
                idx = code.find('lyrics-updated')
                if idx >= 0: print('  event ctx:', code[max(0,idx-400):idx+400].replace('\n',' ')[:800])
