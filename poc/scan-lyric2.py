import zipfile
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
want = ['desktop.create','desktop.show','desktop.load','desktop.support','desktop.destroy','player.setDesktopLyricTopMost','chooseColor(e)','setDekstopLyricStyle']
with zipfile.ZipFile(p) as z:
    texts = {}
    for n in z.namelist():
        if n.endswith('.js'):
            try: texts[n] = z.read(n).decode('utf-8','ignore')
            except Exception: pass
for w in want:
    print('=====', w)
    cnt = 0
    for n, t in texts.items():
        idx = t.find(w)
        while idx >= 0 and cnt < 2:
            print(n, '::', t[max(0, idx-500):idx+700].replace('\n',' ')[:1200])
            print()
            cnt += 1
            idx = t.find(w, idx+1)
        if cnt >= 2: break
