"""Gera a versão instalável (GitHub Pages + Firebase) a partir de pendencias.html.
Saída: /home/claude/app  (é o conteúdo do repositório gulima08/entregraos-diario)"""
import json, os, shutil, hashlib, re
from PIL import Image

SRC = '/home/claude/src'
OUT = '/home/claude/app'
cfg = json.load(open('/home/claude/firebase/firebaseConfig.json'))
FB_EMAIL = 'gustavoazevedo76@gmail.com'
FB_VER = '13.5.1'

src = open(f'{SRC}/pendencias.html').read()
versao = re.search(r"const APP_VERSAO='([^']+)'", src).group(1)

# 1) bibliotecas: tudo servido pelo próprio app (nada de servidor externo)
a = src.index('<!--LIBS-->'); b = src.index('<!--/LIBS-->') + len('<!--/LIBS-->')
fbconf = {k: v for k, v in cfg.items() if k != 'oauthClientId'}
libs = f'''<script src="libs/xlsx.full.min.js"></script>
<script src="libs/pizzip.min.js"></script>
<script src="libs/docxtemplater.js"></script>
<script src="fb/firebase-app-compat.js"></script>
<script src="fb/firebase-auth-compat.js"></script>
<script src="fb/firebase-firestore-compat.js"></script>
<script>window.FB_CONFIG={json.dumps(fbconf)};window.FB_EMAIL={json.dumps(FB_EMAIL)};window.GOOGLE_CLIENT_ID={json.dumps(cfg.get('oauthClientId',''))};</script>'''
src = src[:a] + libs + src[b:]

# 2) cabeçalho de app instalável
head_extra = f'''<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#1f6b3d">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/icon-192.png">
<meta name="mobile-web-app-capable" content="yes">'''
src = src.replace('<title>EntreGrãos DIÁRIO</title>', '<title>EntreGrãos DIÁRIO</title>\n' + head_extra, 1)

# 3) registro do service worker (funciona sem internet e se atualiza sozinho)
sw_reg = '''<script>
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').then(reg=>{
    reg.addEventListener('updatefound',()=>{ const w=reg.installing; if(!w) return;
      w.addEventListener('statechange',()=>{ if(w.state==='installed' && navigator.serviceWorker.controller){
        try{ toast('Nova versão do EntreGrãos instalada — vale na próxima vez que abrir.','info'); }catch(e){} } }); });
    setInterval(()=>reg.update().catch(()=>{}), 30*60000);
  }).catch(e=>console.warn('sw',e));
}
</script>
</body>'''
i = src.rindex('</body>')
src = src[:i] + sw_reg + src[i+len('</body>'):]

# 3b) Política de segurança (CSP): o app só roda os scripts dele (conferidos por "impressão digital")
#     e só conversa com Google/Firebase. Bloqueia código injetado e envio de dados para outros servidores.
import base64
def _hash(code): return "'sha256-" + base64.b64encode(hashlib.sha256(code.encode('utf-8')).digest()).decode() + "'"
hashes = sorted({_hash(m.group(1)) for m in re.finditer(r'<script>(.*?)</script>', src, re.S)})
assert not re.search(r'\son(click|error|load|change|input|submit)="', src), 'há atalho inline (onclick=...) — a CSP bloquearia'
G = 'https://accounts.google.com'
csp = '; '.join([
  "default-src 'self'",
  "script-src 'self' " + ' '.join(hashes) + f" {G}/gsi/client https://apis.google.com",
  f"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com {G}/gsi/style",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://www.google.com https://www.gstatic.com https://claude.ai",
  f"connect-src 'self' https://*.googleapis.com {G} https://script.google.com https://script.googleusercontent.com https://www.google.com",
  f"frame-src {G} https://entregraos-diario.firebaseapp.com https://*.firebaseapp.com",
  "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"])
src = src.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">', 1)
assert 'Content-Security-Policy' in src

if os.path.isdir(OUT):
    for n in os.listdir(OUT):
        if n == '.git': continue
        p = os.path.join(OUT, n); shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
os.makedirs(f'{OUT}/libs', exist_ok=True); os.makedirs(f'{OUT}/fb', exist_ok=True); os.makedirs(f'{OUT}/icons', exist_ok=True)
open(f'{OUT}/index.html', 'w').write(src)
for f in os.listdir(f'{SRC}/libs'): shutil.copy(f'{SRC}/libs/{f}', f'{OUT}/libs/{f}')
for f in ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']:
    shutil.copy(f'/tmp/fb/package/{f}', f'{OUT}/fb/{f}')

# 4) ícones (gerados do logo; se o logo original não estiver aqui, reaproveita os já publicados)
ICONE = '/mnt/user-data/uploads/ce0f91a3-EntreGraos_icone_celular.png'
if os.path.exists(ICONE):
    ic = Image.open(ICONE).convert('RGB')
    for s in (192, 512): ic.resize((s, s), Image.LANCZOS).save(f'{OUT}/icons/icon-{s}.png')
    # versão "maskable" (com margem, para o Android recortar em círculo sem cortar o logo)
    m = Image.new('RGB', (512, 512), (255, 255, 255)); m.paste(ic.resize((400, 400), Image.LANCZOS), (56, 56)); m.save(f'{OUT}/icons/icon-maskable-512.png')
else:
    for f in os.listdir(f'{SRC}/icons'): shutil.copy(f'{SRC}/icons/{f}', f'{OUT}/icons/{f}')

manifest = {
  "name": "EntreGrãos Diário", "short_name": "EntreGrãos", "description": "Pendências, produtores, lotes e faturamento da Corretora EntreGrãos",
  "start_url": "./", "scope": "./", "display": "standalone", "background_color": "#ffffff", "theme_color": "#1f6b3d", "lang": "pt-BR",
  "icons": [
    {"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
    {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
    {"src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]
}
json.dump(manifest, open(f'{OUT}/manifest.webmanifest', 'w'), ensure_ascii=False, indent=1)

# 5) service worker: versão = hash de todos os arquivos (muda sozinho a cada publicação)
arqs = ['index.html', 'manifest.webmanifest'] + [f'libs/{f}' for f in sorted(os.listdir(f'{OUT}/libs'))] \
       + [f'fb/{f}' for f in sorted(os.listdir(f'{OUT}/fb'))] + [f'icons/{f}' for f in sorted(os.listdir(f'{OUT}/icons'))]
h = hashlib.sha256()
for f in arqs: h.update(open(f'{OUT}/{f}', 'rb').read())
cache = 'eg-' + versao + '-' + h.hexdigest()[:10]
sw = open(f'{SRC}/sw_modelo.js').read().replace('__CACHE__', cache).replace('__ARQUIVOS__', json.dumps(['./'] + arqs))
open(f'{OUT}/sw.js', 'w').write(sw)
open(f'{OUT}/README.md', 'w').write(f'# EntreGrãos Diário\n\nApp instalável (PWA) da Corretora EntreGrãos. Os dados ficam no Firebase, acessíveis só pela conta do dono; aqui fica apenas o programa.\n\nVersão {versao}.\n')
open(f'{OUT}/.nojekyll', 'w').write('')
print('ok', versao, cache, len(src))
