import io, zipfile, os, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
data = open(p, 'rb').read()
print('size:', len(data))
print('magic:', data[:32].hex(), data[:16])
print('is zip at 0:', zipfile.is_zipfile(io.BytesIO(data)))
for off in (0, 16, 32, 64, 100, 128, 256):
    bio = io.BytesIO(data[off:])
    if zipfile.is_zipfile(bio):
        z = zipfile.ZipFile(bio)
        names = z.namelist()
        print('ZIP FOUND at offset', off, 'entries', len(names))
        print('\n'.join(names[:15]))
        js = [n for n in names if n.endswith('.js')]
        print('js files:', len(js))
        hits = {}
        targets = ['trayicon.install','trayicon.popBalloon','winhelper.registerHotkey','winhelper.unregisterHotkey','os.queryUserNotificationState','trayicon.setToolTip']
        for n in js:
            s = z.read(n).decode('utf-8','ignore')
            for t in targets:
                for m in re.finditer(re.escape(t), s):
                    hits.setdefault(t, []).append((n, s[max(0,m.start()-300):m.end()+300].replace('\n',' ')))
                    break
        for t in targets:
            print('\n===== ' + t + ' =====')
            for (n, ctx) in hits.get(t, [])[:2]:
                print('[' + n + ']')
                print(ctx[:650])
        break
