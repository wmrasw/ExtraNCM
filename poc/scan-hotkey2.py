import zipfile, re
p = r'C:\Program Files\Netease\CloudMusic\package\orpheus.ntpk'
with zipfile.ZipFile(p) as z:
    t = z.read('pub/hybrid/64.chunk.83304b1.js').decode('utf-8','ignore')
# 找 keyCode 映射/组合函数
for kw in ['function X', 'X=function', 'keyCodes:', 'keyCodes=', 'v.c']:
    idx = t.find(kw)
    print('=====', kw, t.count(kw))
    if idx >= 0:
        print(t[max(0,idx-600):idx+900].replace('\n',' ')[:1500])
        print('---')
