import zipfile
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
with zipfile.ZipFile(p) as z:
    t = z.read('pub/hybrid/app.chunk.83304b1.js').decode('utf-8','ignore')
for kw in ['winhelper.registerHotkey', 'Hotkey', 'hotkey', 'RegisterHotkeyResult']:
    print('=====', kw, t.count(kw))
    idx = t.find(kw)
    cnt = 0
    while idx >= 0 and cnt < 3:
        print(t[max(0,idx-450):idx+550].replace('\n',' ')[:1000])
        print('---')
        idx = t.find(kw, idx+1)
        cnt += 1
