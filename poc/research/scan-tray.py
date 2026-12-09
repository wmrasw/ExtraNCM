import zipfile, os, re
p = os.path.expandvars(r'%LOCALAPPDATA%\Netease\CloudMusic\web.pack')
z = zipfile.ZipFile(p)
targets = ['trayicon.install', 'trayicon.uninstall', 'trayicon.popBalloon', 'trayicon.setToolTip', 'trayicon.setIcon', 'trayicon.getIcon', 'trayicon.getToolTip', 'trayicon.wasInstall', 'winhelper.registerHotkey', 'winhelper.unregisterHotkey', 'os.queryUserNotificationState']
hits = {t: [] for t in targets}
for n in z.namelist():
    if not n.endswith('.js'):
        continue
    try:
        s = z.read(n).decode('utf-8', 'ignore')
    except Exception:
        continue
    for t in targets:
        for m in re.finditer(re.escape(t), s):
            start = max(0, m.start() - 260)
            end = min(len(s), m.end() + 260)
            ctx = s[start:end].replace('\n', ' ')
            hits[t].append((n, ctx))
            if len(hits[t]) >= 3:
                break
for t in targets:
    print('\n===== ' + t + ' =====')
    for (n, ctx) in hits[t][:2]:
        print('[' + n + ']')
        print(ctx[:620])
