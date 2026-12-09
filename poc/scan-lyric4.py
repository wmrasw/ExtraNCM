import zipfile
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
with zipfile.ZipFile(p) as z:
    t = z.read('pub/hybrid/app.chunk.83304b1.js').decode('utf-8','ignore')
for kw in ['"lrcColor"', "lrcColor:", 'setDekstopLyricStyle(', 'setDekstopLyricStyle']:
    print('=====', kw)
    idx = t.find(kw)
    cnt = 0
    while idx >= 0 and cnt < 4:
        print('@', idx, '::', t[max(0,idx-350):idx+450].replace('\n',' ')[:800])
        print()
        idx = t.find(kw, idx+1)
        cnt += 1
