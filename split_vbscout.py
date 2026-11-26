#!/usr/bin/env python3
"""
Divide index.html di VBScout in:
  css/style.css
  js/*.js          (script classici, caricati in ordine: stesso scope globale di prima)
  index.html       (nuovo, leggero)
  index.original.html  (copia di sicurezza)

Uso:   python3 split_vbscout.py percorso/di/index.html
Poi:   aggiungi i file nuovi alla cache di sw.js (la lista viene stampata alla fine).
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else 'index.html').resolve()
root = src.parent
html = src.read_text(encoding='utf-8')

# ---------------------------------------------------------------- CSS
m_css = re.search(r'<style>(.*?)</style>', html, re.S)
if not m_css:
    sys.exit('ERRORE: blocco <style> non trovato')
css = m_css.group(1).strip('\n').replace('url(vendor/', 'url(../vendor/')

# ---------------------------------------------------------------- JS principale
m_js = re.search(r"<script>\s*'use strict';\n(.*?)</script>\s*</body>", html, re.S)
if not m_js:
    sys.exit("ERRORE: script principale non trovato (atteso <script> con 'use strict' come primo statement)")
body = m_js.group(1)
lines = body.split('\n')


def header(title):
    """Indice della riga di intestazione '//  TITOLO' (inclusa la riga ==== sopra)."""
    for i, l in enumerate(lines):
        if l.startswith('//  ' + title):
            return i - 1 if i > 0 and lines[i - 1].startswith('// ====') else i
    sys.exit(f'ERRORE: sezione non trovata: {title}')


def line(prefix):
    for i, l in enumerate(lines):
        if l.startswith(prefix):
            return i
    sys.exit(f'ERRORE: riga non trovata: {prefix}')


# (nome file, indice di inizio) nell'ordine originale
marks = [
    ('i18n',          0),                                          # lingue + tema
    ('model',         line('// ---------- volleyball model')),     # fondamentali, esiti, sottotipi
    ('db',            line('// ---------- IndexedDB')),            # IndexedDB
    ('core',          line('// ---------- app state')),            # stato, helper, navigazione, modal
    ('data',          header('TEAMS')),                             # loadAll / saveState
    ('license',       header('DEMO / SBLOCCO')),                    # demo, account Firebase, acquisto
    ('teams',         line("$('#addTeamBtn').onclick")),            # UI squadre
    ('match',         header('MATCH VIEW')),
    ('roster',        header('ROSTER')),
    ('scout',         header('SCOUT')),                             # punteggio, rotazioni, campo, registrazione
    ('video',         line('// ----- video -----')),               # video locale/YouTube, clip
    ('stats-core',    header('STATS')),
    ('stats-metrics', header('METRICHE STANDARD')),                 # funzioni pure (testabili)
    ('stats-view',    line('async function computeStats')),
    ('report',        header('REPORT PARTITA')),
    ('map',           header('MAPPA')),
    ('export',        line('// ----- export / import -----')),     # backup, CSV, PDF, import
    ('app',           header('SERVICE WORKER')),                    # SW, impostazioni, boot
]

idx = [i for _, i in marks]
if idx != sorted(set(idx)):
    sys.exit('ERRORE: i punti di taglio non sono in ordine crescente: ' + str(marks))

chunks = []
for n, (name, start) in enumerate(marks):
    end = marks[n + 1][1] if n + 1 < len(marks) else len(lines)
    chunks.append((name, '\n'.join(lines[start:end])))

# controllo: ricomponendo i pezzi si ottiene l'originale identico
if '\n'.join(c for _, c in chunks) != body:
    sys.exit('ERRORE: la ricomposizione non coincide con l\'originale, nessun file scritto')

# ---------------------------------------------------------------- scrittura
shutil.copy2(src, root / 'index.original.html')
(root / 'css').mkdir(exist_ok=True)
(root / 'js').mkdir(exist_ok=True)
(root / 'css' / 'style.css').write_text(css + '\n', encoding='utf-8')

written = []
for n, (name, code) in enumerate(chunks, 1):
    fn = f'js/{n:02d}-{name}.js'
    (root / fn).write_text(f"'use strict';\n/* VBScout · {name} */\n{code.strip(chr(10))}\n", encoding='utf-8')
    written.append(fn)

tags = '\n'.join(f'<script src="{f}"></script>' for f in written)
new = html.replace(m_css.group(0), '<link rel="stylesheet" href="css/style.css">', 1)
new = new.replace(m_js.group(0), tags + '\n</body>', 1)
src.write_text(new, encoding='utf-8')

# ---------------------------------------------------------------- verifica sintassi (se c'è node)
try:
    for f in written:
        r = subprocess.run(['node', '--check', str(root / f)], capture_output=True, text=True)
        if r.returncode:
            print('ATTENZIONE sintassi in', f, '\n', r.stderr)
except FileNotFoundError:
    print('(node non installato: salto il controllo di sintassi)')

print('\nFatto. File creati:')
for f in ['css/style.css'] + written:
    print(' ', f, sum(1 for _ in (root / f).open(encoding='utf-8')), 'righe')
print('\nDa aggiungere alla cache in sw.js:')
print(', '.join(f"'{f}'" for f in ['css/style.css'] + written))
print('\nOriginale salvato in index.original.html')
