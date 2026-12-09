import zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
with zipfile.ZipFile(p) as z:
    for n in [x for x in z.namelist() if x.endswith('.js')]:
        t = z.read(n).decode('utf-8','ignore')
        for m in re.finditer(r'keyCodes', t):
            s=max(0,m.start()-500); e=min(len(t), m.start()+500)
            print(n)
            print(t[s:e].replace('\n',' ')[:1000])
            print('---')
            break
