import zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
with zipfile.ZipFile(p) as z:
    for n in [x for x in z.namelist() if x.endswith('.js')]:
        t = z.read(n).decode('utf-8','ignore')
        for m in re.finditer(r'appendRegisterCall\(\s*["\']Hotkey["\']\s*,\s*["\']winhelper["\']', t):
            s=max(0,m.start()-800); e=min(len(t),m.start()+900)
            print(n)
            print(t[s:e].replace('\n',' ')[:1600])
            print('---')
