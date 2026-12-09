import zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
with zipfile.ZipFile(p) as z:
    t = z.read('pub/hybrid/app.chunk.83304b1.js').decode('utf-8','ignore')
for kw in ['chooseColor(e)', 'setDekstopLyricStyle(e)', 'setDekstopLyricPreview(e)', 'setLyricConfig(e)']:
    i = t.find(kw)
    print('=====', kw, 'at', i)
    if i >= 0:
        print(t[i:i+2600].replace('\n',' '))
    print()
