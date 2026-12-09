import io, zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
z = zipfile.ZipFile(io.BytesIO(open(p,'rb').read()))
targets = ['popBalloon', 'queryUserNotificationState', 'trayicon.setIcon', 'trayicon.install']
seen = {}
for n in z.namelist():
    if not n.endswith('.js'):
        continue
    s = z.read(n).decode('utf-8', 'ignore')
    for t in targets:
        for m in re.finditer(re.escape(t), s):
            key = (t, n)
            if key not in seen:
                seen[key] = []
            if len(seen[key]) < 3:
                seen[key].append(s[max(0, m.start()-420):m.end()+420].replace('\n',' '))
for t in targets:
    print('\n######## ' + t + ' ########')
    for (tt, n), ctxs in seen.items():
        if tt != t:
            continue
        for c in ctxs[:2]:
            print('[' + n + ']')
            print(c[:760])
            print('---')
