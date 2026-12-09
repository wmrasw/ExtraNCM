import zipfile, os, re
p = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM', 'plugins', 'RefinedNowPlaying-3.0.2.plugin')
with zipfile.ZipFile(p) as z:
    code = z.read('main.js').decode('utf-8','ignore')
for kw in ['betterncm.remove', 'cpp_side_inject_feature_disabled', 'betterncm.app.exec', 'getSucceededHijacks', 'rnpDispatchHook', 'onProcessLyrics']:
    print('=====', kw)
    for m in re.finditer(re.escape(kw), code):
        s = max(0, m.start()-220); e = min(len(code), m.start()+260)
        print(code[s:e].replace('\n',' ')[:480])
        print('---')
        break
