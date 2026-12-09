import zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
with zipfile.ZipFile(p) as z:
    files = [n for n in z.namelist() if n.endswith('.js')]
    events = {}
    for n in files:
        t = z.read(n).decode('utf-8','ignore')
        for m in re.finditer(r'appendRegisterCall\(\s*["\']([^"\']+)["\']\s*,\s*["\']winhelper["\']', t):
            events.setdefault(m.group(1), set()).add(n)
print('winhelper events:', {k: len(v) for k, v in events.items()})
# 找 press/hotkey 事件名
for k in events:
    if 'hot' in k.lower() or 'key' in k.lower():
        print('candidate:', k)
