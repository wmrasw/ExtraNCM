import zipfile, os, re, json
root = os.path.join(os.environ['LOCALAPPDATA'], 'ExtraNCM', 'plugins')
f = next(f for f in os.listdir(root) if f.startswith('LyricBar'))
with zipfile.ZipFile(os.path.join(root, f)) as z:
    code = z.read('main.js').decode('utf-8','ignore')
# class 名 / 样式名
for kw in ['lyric-bar', 'lyricbar', 'onConfig', 'getConfig', 'setConfig', 'rnp', 'mq-playing', '显示', '开启']:
    print('=====', kw, code.count(kw))
    for m in list(re.finditer(re.escape(kw), code))[:3]:
        s=max(0,m.start()-260); e=min(len(code), m.start()+320)
        print(code[s:e].replace('\n',' ')[:560])
        print('---')
