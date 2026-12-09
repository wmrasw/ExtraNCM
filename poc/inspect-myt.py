import zipfile, os, json, re
root = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM', 'plugins')
for f in os.listdir(root):
    if f.startswith('MaterialYouTheme'):
        p = os.path.join(root, f)
        print('file:', f)
        with zipfile.ZipFile(p) as z:
            names = z.namelist()
            print('entries:', len(names))
            m = json.loads(z.read('manifest.json').decode('utf-8','ignore'))
            print('manifest:', json.dumps(m, ensure_ascii=False)[:1200])
            # 找入口
            main = m.get('injects', {}).get('Main', [{}])[0].get('file')
            print('entry:', main)
            code = z.read(main).decode('utf-8','ignore')
            print('code len:', len(code))
            for kw in ['location.reload', 'reloadPlugins', 'no-material-you-theme', 'material-you-theme', 'throw ', 'unsupported', '不支持']:
                print('  ', kw, code.count(kw))
            print('head:', code[:400].replace('\n',' ')[:400])
