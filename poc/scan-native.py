import os, zipfile, json
base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
root = os.path.join(base, 'recon', 'packed-plugins', 'plugins')
files = [f for f in os.listdir(root) if f.endswith('.plugin')]
agg = {}
for f in files:
    p = os.path.join(root, f)
    try:
        with zipfile.ZipFile(p) as z:
            names = z.namelist()
            if 'manifest.json' in names:
                entry = 'manifest.json'
            else:
                cands = [n for n in names if n.endswith('manifest.json')]
                if not cands:
                    continue
                entry = cands[0]
            data = json.loads(z.read(entry).decode('utf-8', 'ignore'))
    except Exception:
        continue
    if 'native_plugin' not in data:
        continue
    key = data.get('slug') or data.get('name') or f
    rec = {
        'file': f,
        'name': data.get('name'),
        'slug': data.get('slug'),
        'version': data.get('version'),
        'native_plugin': data.get('native_plugin'),
        'ncm3_compatible': data.get('ncm3-compatible'),
        'description': (data.get('description') or '')[:120],
    }
    agg.setdefault(key, []).append(rec)

out = []
for key, recs in agg.items():
    recs.sort(key=lambda r: str(r.get('version') or ''))
    out.append({'key': key, 'versions_count': len(recs), 'latest': recs[-1], 'all_files': [r['file'] for r in recs]})
os.makedirs(os.path.join(base, 'recon', 'notes'), exist_ok=True)
with open(os.path.join(base, 'recon', 'notes', 'native-plugins.json'), 'w', encoding='utf-8') as fp:
    json.dump(out, fp, ensure_ascii=False, indent=2)
print('unique native plugins:', len(out))
for item in sorted(out, key=lambda x: x['key']):
    latest = item['latest']
    print('%-28s %-10s native=%-30s ncm3=%s files=%d' % (str(latest.get('name'))[:28], str(latest.get('version'))[:10], str(latest.get('native_plugin'))[:30], latest.get('ncm3_compatible'), item['versions_count']))
