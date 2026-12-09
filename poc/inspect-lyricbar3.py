import zipfile, os, re
root = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM', 'plugins')
f = next(f for f in os.listdir(root) if f.startswith('LyricBar'))
with zipfile.ZipFile(os.path.join(root, f)) as z:
    code = z.read('main.js').decode('utf-8','ignore')
for kw in ['RefinedNowPlaying', 'loadedPlugins', 'waitFor', 'onLoad', 'onAllPluginsLoaded', 'requestAnimationFrame', 'lyric-bar']:
    print('=====', kw, code.count(kw))
    for m in list(re.finditer(re.escape(kw), code))[:2]:
        s=max(0,m.start()-700); e=min(len(code), m.start()+900)
        print(code[s:e].replace('\n',' ')[:1600])
        print('---')
