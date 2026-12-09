import zipfile, os, re
p = os.path.expandvars(r'%LOCALAPPDATA%\Netease\CloudMusic\web.pack')
z = zipfile.ZipFile(p)
names = z.namelist()
top = [n for n in names if n.count('/') == 1 and not n.endswith('/')]
print('top-level files:', len(top))
print('\n'.join(top[:30]))
js = [n for n in names if n.endswith('.js')]
css = [n for n in names if n.endswith('.css')]
print('js:', len(js), 'css:', len(css), 'uncompressed MB:', round(sum(z.getinfo(n).file_size for n in names) / 1e6, 1))
text = {}
for n in js + css:
    try:
        text[n] = z.read(n).decode('utf-8', 'ignore')
    except Exception:
        pass
blob = '\n'.join(text.values())
probes = ['APP_CONF', 'cmd-icon-setting', 'g-mn', 'main-player', 'm-player', 'RightContainer_', 'AppScrollContainer_', 'LeftScrollContainer_', 'MiniModeIconBar_', 'DefaultPlayerContainer_', 'desktop-lyrics', 'webpackJsonp', '__webpack_require__', 'betterncm', 'native function', 'orpheus://']
for s in probes:
    print(repr(s) + ': ' + str(blob.count(s)))
from collections import Counter
c = Counter(re.findall(r'\.([A-Za-z][A-Za-z0-9]+)_[a-z0-9]{5}\b', blob))
print('css-module prefixes top 40:')
for k, v in c.most_common(40):
    print('  ' + k + ': ' + str(v))
