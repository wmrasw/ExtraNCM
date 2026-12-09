import io, zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
data = open(p, 'rb').read()
z = zipfile.ZipFile(io.BytesIO(data))
s = z.read('pub/hybrid/app.chunk.83304b1.js').decode('utf-8', 'ignore')
targets = ['subscribeClick', 'popBalloon(', 'popupMenu', 'registerHotKey', 'subscribeHotKey', 'onRegisterHotkeyResult', 'wasInstall']
for t in targets:
    idxs = [m.start() for m in re.finditer(re.escape(t), s)]
    print('\n######## ' + t + ' (' + str(len(idxs)) + ' hits) ########')
    for i in idxs[:2]:
        print('...' + s[max(0, i-380):i+520].replace('\n',' ') + '...')
        print('---')
