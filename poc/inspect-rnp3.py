import zipfile, os, re
p = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM', 'plugins', 'RefinedNowPlaying-3.0.2.plugin')
# 注意已被卸载到 _uninstalled，找一下
root = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM')
if not os.path.exists(p):
    for d, _, files in os.walk(root):
        for f in files:
            if f.startswith('RefinedNowPlaying'):
                p = os.path.join(d, f)
                print('found:', p)
if not os.path.exists(p):
    print('missing'); raise SystemExit
with zipfile.ZipFile(p) as z:
    code = z.read('main.js').decode('utf-8','ignore')
for kw in ['refined-now-playing', 'rnp-', 'rnpDispatchHook', 'currentLyrics', 'id="rn', 'className:"rn', 'className:"refined']:
    print('=====', kw, code.count(kw))
    for m in list(re.finditer(re.escape(kw), code))[:3]:
        s=max(0,m.start()-180); e=min(len(code), m.start()+220)
        print(code[s:e].replace('\n',' ')[:400])
        print('---')
