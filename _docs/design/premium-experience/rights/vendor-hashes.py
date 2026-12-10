import zipfile, io, hashlib, os, sys, re, stat
D = sys.argv[1]
out = {}
bad = []
def walk(zf, label):
    for i in zf.infolist():
        n = i.filename
        if i.is_dir() or '__MACOSX' in n or n.endswith('.DS_Store') or '/node_modules/' in n: continue
        if n.startswith('/') or '..' in n.split('/') or stat.S_ISLNK(i.external_attr >> 16): bad.append((label, n)); continue
        if i.file_size > 50_000_000: bad.append((label, n + ' (oversize)')); continue
        data = zf.read(i)
        if n.endswith('.zip'): walk(zipfile.ZipFile(io.BytesIO(data)), n.split('/')[-1]); continue
        # skip tiny and third-party licence texts that legitimately recur
        if len(data) < 300 or re.search(r'(OFL|LICENSE|LICENCE)[^/]*\.(txt|md)$|\.woff2?$|vendor/.*three|\.gitignore$', n): continue
        out[hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()] = f'{label}:{n}'
for root, _, files in os.walk(D):
    for f in files:
        p = os.path.join(root, f)
        if f.endswith('.zip'): walk(zipfile.ZipFile(p), f)
        elif f.endswith('-Prompt.md'):
            data = open(p, 'rb').read(); out[hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()] = 'prompt:' + f
for h, l in out.items(): print(h, l, sep='\t')
print(len(out), 'files;', 'unsafe entries:', bad, file=sys.stderr)
