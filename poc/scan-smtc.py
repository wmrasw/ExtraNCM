import zipfile, re, io, sys
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
keywords = [b'SystemMediaTransportControls', b'GlobalSystemMediaTransport', b'smtc', b'SMTC', b'MediaSession', b'mediaSession']
hits = {}
with zipfile.ZipFile(p) as z:
    names = [n for n in z.namelist() if n.endswith('.js')]
    for n in names:
        try:
            data = z.read(n)
        except Exception:
            continue
        for kw in keywords:
            idx = data.find(kw)
            if idx >= 0:
                hits.setdefault(kw.decode(), []).append((n, idx))
print('files scanned:', len(names))
for kw, lst in hits.items():
    print(kw, '->', len(lst), 'files; first:', lst[:3])
