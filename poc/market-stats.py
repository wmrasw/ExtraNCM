import os, zipfile, json, re
base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
root = os.path.join(base, 'recon', 'packed-plugins', 'plugins')
files = [f for f in os.listdir(root) if f.endswith('.plugin')]
by_slug = {}
errors = 0
for f in files:
    try:
        with zipfile.ZipFile(os.path.join(root, f)) as z:
            names = z.namelist()
            entry = 'manifest.json' if 'manifest.json' in names else next((n for n in names if n.endswith('manifest.json')), None)
            if not entry: continue
            m = json.loads(z.read(entry).decode('utf-8','ignore'))
    except Exception:
        errors += 1
        continue
    slug = m.get('slug') or m.get('name') or f
    ver = str(m.get('version') or '')
    rec = {'file': f, 'slug': slug, 'version': ver, 'ncm3': m.get('ncm3-compatible'), 'ncmreq': m.get('ncm-version-req') or '', 'native': m.get('native_plugin'), 'hijacks': bool(m.get('hijacks')), 'startup': bool(m.get('startup_script'))}
    prev = by_slug.get(slug)
    if prev is None or ver > prev['version']:
        by_slug[slug] = rec
vals = list(by_slug.values())
print('versions:', len(files), 'unique slugs:', len(vals), 'errors:', errors)
n3 = [r for r in vals if r['ncm3'] is True]
n2 = [r for r in vals if r['ncm3'] is False]
nn = [r for r in vals if r['ncm3'] is None]
print('ncm3-compatible true:', len(n3), '| false:', len(n2), '| unset:', len(nn))
print('with ncm-version-req:', len([r for r in vals if r['ncmreq']]))
print('with hijacks:', len([r for r in vals if r['hijacks']]), '| startup_script:', len([r for r in vals if r['startup']]))
print('native plugins:', len([r for r in vals if r['native']]))
print('\nncm3=true list:')
for r in sorted(n3, key=lambda x: x['slug']):
    print(' -', r['slug'], r['version'], '| req:', r['ncmreq'], '| native:', bool(r['native']), '| hijacks:', r['hijacks'])
