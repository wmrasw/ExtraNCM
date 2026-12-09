import zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
cmds = ['player.setLyrics','player.setLRCColor','player.setLRCFont','player.setLRCDJ','player.setLRCEmpty','player.setLRCSlogan','player.setDesktopLyricTopMost','player.showTranslateLyric','player.showHorizontalLyric','player.renderLRCImage','desktop.create','desktop.load','desktop.show']
with zipfile.ZipFile(p) as z:
    names = [n for n in z.namelist() if n.endswith('.js')]
    texts = {}
    for n in names:
        try: texts[n] = z.read(n).decode('utf-8','ignore')
        except Exception: pass
for cmd in cmds:
    print('=====', cmd)
    found = 0
    for n, t in texts.items():
        idx = t.find(cmd)
        while idx >= 0 and found < 3:
            seg = t[max(0, idx-160):idx+260].replace('\n',' ')
            print(n, '::', seg[:420])
            found += 1
            idx = t.find(cmd, idx+1)
        if found >= 3: break
    print()
