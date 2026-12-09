import zipfile, os, re
p = os.path.expandvars(r'%LOCALAPPDATA%\Netease\CloudMusic\web.pack')
z = zipfile.ZipFile(p)
for n in ['pub/VERSION', 'pub/COMMITHASH']:
    print(n, '=', z.read(n)[:120])
html = z.read('pub/app.html').decode('utf-8', 'ignore')
print('app.html len:', len(html))
m = re.search(r'Content-Security-Policy[^>]*', html)
print('CSP:', (m.group(0)[:400] if m else 'none'))
scripts = re.findall(r'<script[^>]+src="([^"]+)"', html)
print('scripts:', scripts[:10])
blob = ''
for n in z.namelist():
    if n.endswith('.js'):
        blob += z.read(n).decode('utf-8', 'ignore')
# find class names containing Setting/Icon near top bar
for word in ['Setting', 'setting', 'IconButton', 'TitleBar', 'title-bar', 'toolbar', 'Toolbar', 'UserInfo', 'Menu', 'menu']:
    hits = re.findall(r'([A-Za-z][A-Za-z0-9]*_' + word + r'_[a-z0-9]{5})', blob)
    hits += re.findall(r'([A-Za-z][A-Za-z0-9]*' + word + r')_[a-z0-9]{5}', blob)
    print(word, '->', sorted(set(hits))[:12])
# class prefixes that contain 'Set' or 'Icon'
cands = sorted(set(re.findall(r'([A-Z][A-Za-z0-9]{2,}?)_[a-z0-9]{5}\b', blob)))
sel = [c for c in cands if re.search(r'(Set|Icon|Bar|Title|Head|Nav)', c)]
print('candidate prefixes:', sel[:80])
