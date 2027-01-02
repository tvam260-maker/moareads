"""코드끼리 어긋난 곳을 찾는다(브라우저 없이). python3 tests/check.py  /  python3 tests/check.py --fix 는 sw.js의 판 번호와 앱 안 사용법을 맞춘다"""
import re,sys,json,hashlib,pathlib,subprocess
R=pathlib.Path(__file__).resolve().parent.parent;bad=[];rd=lambda p:(R/p).read_text(encoding='utf-8')
sys.path.insert(0,str(R/'tests'));import watch
if'--fix'in sys.argv:
    (R/'watch-data.js').write_text(watch.OUT,encoding='utf-8')
    for a,b in(('README.md','lib/manual.json'),('README.en.md','lib/manual-en.json')):
        end='\n'if rd(b).endswith('\n')else'';(R/b).write_text(json.dumps({'md':rd(a)},ensure_ascii=False)+end,encoding='utf-8')
# 0. 콘텐츠 보안 정책: 여기에만 적고 --fix로 네 화면에 넣는다. 문서를 거르는 일이 뚫려도 정해진 곳 밖으로 나가지 못하게 하는 둘째 방어선이다(설계 61)
#    unsafe-eval: HEIC 부품(libheif)이 함수를 글로 만들어 쓴다. 화면에 들어온 글을 코드로 돌리는 것은 unsafe-inline이 없어 막힌다
_p=rd('parts.js');_n=re.search(r"\bN='([^']+)'",_p)[1];_h=re.findall(r"^'([^']+)':'([\w+/=]{44})'",_p,re.M)
_map=json.dumps({'imports':{},'integrity':{_n+k:'sha256-'+x for k,x in _h if k.startswith('@audio')}},separators=(',',':'))
_map="'sha256-"+__import__('base64').b64encode(hashlib.sha256(_map.encode()).digest()).decode()+"'"  # parts.js가 끼워 넣는 부품 지문표
CSP='; '.join(["default-src 'self'",f"script-src 'self' blob: 'unsafe-eval' {_map} https://cdn.jsdelivr.net","style-src 'self' blob: 'unsafe-inline' https://fonts.googleapis.com","font-src 'self' blob: data: https://fonts.gstatic.com","img-src 'self' blob: data:","media-src 'self' blob: data:","connect-src 'self' blob: data: https://cdn.jsdelivr.net https://huggingface.co https://*.huggingface.co https://*.hf.co","worker-src 'self' blob:","frame-src 'self' blob:","object-src 'none'","base-uri 'none'","form-action 'self'"])
_m='<meta http-equiv="Content-Security-Policy" content="'+CSP+'"><!--csp-->'
for _f in('index.html','wide.html','rec.html','pair.html'):
    _s=rd(_f);_s2=re.sub(r'<meta http-equiv="Content-Security-Policy".*?<!--csp-->\n','',_s);_s2=_s2.replace('<meta charset="utf-8">','<meta charset="utf-8">'+_m+'\n',1)
    if _s2!=_s:
        if'--fix'in sys.argv:(R/_f).write_text(_s2,encoding='utf-8')
        else:bad.append(f'{_f}의 보안 정책이 다릅니다. python3 tests/check.py --fix')
sw=rd('sw.js');core=re.findall(r'"([^"]+)"',sw[sw.index('CORE='):sw.index('];')])
# 1. 설치형이 미리 받는 파일이 모두 있고, 판 번호가 그 내용과 맞는다. 어긋나면 이용자의 앱이 새 판을 받지 못한다
import base64
own={f:base64.b64encode(hashlib.sha256((R/f).read_bytes()).digest()).decode()for f in sorted(str(p.relative_to(R))for d in('lib','icons')for p in(R/d).rglob('*')if p.is_file())if f not in core}
lib='const LIB={'+',\n'.join(f"'{k}':'{x}'"for k,x in own.items())+'};'
if'--fix'in sys.argv:sw=re.sub(r'const LIB=\{[^}]*\};',lambda m:lib,sw)
elif lib not in sw:bad.append('sw.js의 LIB가 lib·icons의 내용과 다릅니다. python3 tests/check.py --fix')
h=hashlib.sha1(lib.encode())
for f in core:
    p=R/('index.html'if f=='./'else f)
    if p.exists():h.update(p.read_bytes())
    else:bad.append(f'sw.js CORE에 있는 {f} 파일이 없습니다')
v=h.hexdigest()[:10]
if'--fix'in sys.argv:(R/'sw.js').write_text(re.sub(r"VERSION='\w+'",f"VERSION='{v}'",sw),encoding='utf-8')
elif f"VERSION='{v}'"not in sw:bad.append(f'sw.js의 VERSION이 내용과 다릅니다. 맞는 값: {v}')
# 2. load.js가 부르는 파일이 모두 있고 미리 받는 목록에도 있다
ld=rd('load.js');names=set(re.findall(r"'([\w-]+\.js)'",ld));both=re.search(r'\^\((.*?)\)/',ld).group(1).split('|')
for f in names:
    for d in('',)if f.split('.')[0]in both or f in('ui.js',)else('','en/'):
        g=('en/'if f=='ui.js'else d)+f
        if not(R/g).exists():
            if g not in('en/pwa.js',):bad.append(f'load.js가 부르는 {g} 파일이 없습니다')
        elif g not in core:bad.append(f'{g}가 sw.js CORE에 없습니다. 인터넷 없이 쓰면 빠집니다')
# app.js는 세 화면에서 돈다. 한 화면에만 단추를 넣으면 다른 화면에서 앱이 멈춘다
ids=lambda f:set(re.findall(r'\bid="?([\w-]+)',rd(f)));top=ids('index.html')-{'install','hint','off'}  # 설치에만 쓰는 셋은 뺀다
for f in('wide.html','rec.html'):
    if top-ids(f):bad.append(f'{f}에 index.html의 {", ".join(sorted(top-ids(f)))}가 없습니다')
# 3. 앱 안 사용법이 README와 같다
for a,b in(('README.md','lib/manual.json'),('README.en.md','lib/manual-en.json')):
    if json.loads(rd(b))['md']!=rd(a):bad.append(f'{b}가 {a}와 다릅니다')
# 링크 미리보기: 카카오톡·페이스북이 읽는 제목, 설명, 그림이 있고 그림은 온전한 주소와 정해진 크기이다(설계 64)
_og=dict(re.findall(r'<meta property="og:([\w:]+)" content="([^"]*)">',rd('index.html')));_c=R/'card.png'
for k in('type','url','site_name','title','description','image','image:width','image:height'):
    if not _og.get(k):bad.append(f'index.html에 링크 미리보기의 og:{k}가 없습니다')
if not _c.exists():bad.append('링크 미리보기의 그림 card.png가 없습니다')
else:
    _b=_c.read_bytes();_w=[str(int.from_bytes(_b[i:i+4],'big'))for i in(16,20)]
    if _b[:8]!=b'\x89PNG\r\n\x1a\n'or _w!=[_og.get('image:width'),_og.get('image:height')]:bad.append('card.png의 크기가 index.html에 적은 것과 다릅니다')
if not re.fullmatch(r'https://moareads\.com/card\.png(\?v=\d+)?',_og.get('image','')):bad.append('og:image는 https://로 시작하는 card.png의 주소여야 합니다')
# 세 화면의 로고가 같다(설계 65)
_l=[re.findall(r'<svg viewBox="[^"]*" aria-hidden="true"><rect.*?</svg>',rd(f),re.S)for f in('index.html','wide.html','rec.html')]
if len(_l[0])!=1 or _l[1]!=_l[0]or _l[2]!=_l[0]:bad.append('index.html, wide.html, rec.html의 로고가 서로 다릅니다')
# 앱과 두 판의 안내에 옛 주소가 남아 있지 않다
for p in[*R.glob('*.js'),*R.glob('*.html'),*(R/'en').glob('*.js'),*(R/'editions').rglob('*.js'),*(R/'editions').rglob('rules.txt'),*(R/'lib').glob('manual*.json')]:
    if'tvam260-maker.github.io'in p.read_text(encoding='utf-8'):bad.append(f'{p.relative_to(R)}에 옛 주소가 남았습니다')
# 앞의 한글 이름은 '옛 이름' 줄과 앞의 판이 만든 파일 이름에만 남는다
for p in[*R.glob('*.js'),*R.glob('*.html'),*R.glob('*.webmanifest'),*R.glob('README*.md'),*(R/'en').glob('*.js'),*(R/'editions').rglob('*.js'),*(R/'editions').rglob('rules.txt')]:
    t=re.sub(r'옛 이름(은)? 모아글방|in Korean also 모아글방|모아글방_자료_','',p.read_text(encoding='utf-8'))
    if'모아글방'in t:bad.append(f'{p.relative_to(R)}에 앞의 이름(모아글방)이 남았습니다')
# 4. 한국어 코드와 영어 코드의 뼈대가 같다. 글자(문자열)를 지우고 줄마다 견준다
def bones(p):
    s=re.sub(r'^\s*//.*$','',rd(p),flags=re.M);out=[];i=0;n=len(s)
    while i<n:
        c=s[i]
        if c in'\'"`':
            q=c;i+=1
            while i<n and s[i]!=q:i+=2 if s[i]=='\\'else 1
            i+=1;out.append('S');continue
        out.append(c);i+=1
    return re.findall(r'[A-Za-z_$][\w$]*',''.join(out))
import collections
for p in sorted((R/'en').glob('*.js')):
    k=R/p.name
    if not k.exists():continue
    a,b=collections.Counter(re.findall(r'(?:function |const |let )([\w$]{2,})',rd(p.name))),collections.Counter(re.findall(r'(?:function |const |let )([\w$]{2,})',rd('en/'+p.name)))
    d=[x for x in(a-b)|(b-a)]
    if d:bad.append(f'{p.name}와 en/{p.name}의 이름이 다릅니다: {", ".join(d[:8])}')
    la,lb=len([x for x in rd(p.name).split('\n')if x.strip()and not x.strip().startswith('//')]),len([x for x in rd('en/'+p.name).split('\n')if x.strip()and not x.strip().startswith('//')])
    if la!=lb and p.name!='book.js':bad.append(f'{p.name}({la}줄)와 en/{p.name}({lb}줄)의 줄 수가 다릅니다')
    for w in('addEventListener','localStorage','idb(','.hidden=','await '):
        x,y=rd(p.name).count(w),rd('en/'+p.name).count(w)
        if x!=y:bad.append(f'{p.name}와 en/{p.name}: "{w}"가 {x}번과 {y}번으로 다릅니다')
# 밖에서 받는 부품에 모두 지문이 있다
pt=rd('parts.js');have=set(re.findall(r"^'([^']+)':'[\w+/=]{44}'",pt,re.M));js=[*R.glob('*.js'),*(R/'en').glob('*.js')]
for p in js:
    if p.name=='parts.js':continue
    t=p.read_text(encoding='utf-8')
    for u in set(re.findall(r"cdn\.jsdelivr\.net/npm/([^'\"`\s]+@[\d.]+/[^'\"`\s]+\.(?:js|mjs|wasm))['\"`]",t))|set(re.findall(r"(?<!CD)N\+'([^']+\.js)'",t))|{'@audio/'+x for x in re.findall(r"CDN\+'([^']+\.js)'",t)}:
        if u not in have:bad.append(f'{p.name}: 밖에서 받는 {u}의 지문이 parts.js에 없습니다')
    for u in re.findall(r'https://(?:unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh)[^\'"`]*',t):bad.append(f'{p.name}: 확인하지 않는 곳에서 받습니다: {u}')
# 설계.md에 모든 파일과 저장 이름이 있고, 없어진 파일은 없다
ds=rd('설계.md');tok=set(re.findall(r'`([^`\n]+)`',ds));src=[p for p in[*R.glob('*.js'),*R.glob('*.html'),*(R/'en').glob('*.js'),*(R/'editions/ask').rglob('*.js'),*(R/'editions/kit').rglob('*.js')]]
files=[p.name for p in[*R.glob('*.js'),*R.glob('*.html'),*R.glob('*.py'),*R.glob('*.webmanifest')]]+['lib/'+p.name for p in(R/'lib').iterdir()]+['tests/'+p.name for p in(R/'tests').glob('*.py')if p.name!='run_en.py']
for f in files:
    if f not in tok:bad.append(f'설계.md의 파일 표에 {f}가 없습니다')
for t in tok:
    if re.fullmatch(r'(?:(?:lib|tests|en)/)?[\w.-]+\.(?:js|html|py)',t)and not(R/t).exists():bad.append(f'설계.md에 있는 {t} 파일이 없습니다')
KEY=[r"\bidb\('([a-z]+:?)'",r"\bstore\.[gs]et\('([^']+)'",r"(?:local|session)Storage\.\w+Item\('([^']+)'",r"\b(?:put|get)\('([a-z]:)'",r"\bput\('(rec:?)'",r"\bls\('([a-z]+)'",r"\bset\('(bk\w)'",r"caches\.open\('([^']+)'",r"indexedDB\.open\('([^']+)'"]
for p in src:
    t=p.read_text(encoding='utf-8')
    for k in{k for r in KEY+([r"\b(?:load|store)\('([a-z]+)',"]if p.name=='aloud.js'else[])for k in re.findall(r,t)}-{'t'}:
        if k not in tok:bad.append(f'{p.relative_to(R)}: 저장 이름 {k}가 설계.md의 3절에 없습니다')
    for n,ver in re.findall(r"indexedDB\.open\('([^']+)',(\d+)",t):
        if ver!='1':bad.append(f'{p.relative_to(R)}: IndexedDB {n}의 판 번호를 올리면 앞의 판으로 되돌릴 수 없습니다(설계.md 3절)')
# 개발기록.md에 판마다의 기록이 다 찼다
sys.path.insert(0,str(R));import release
bad+=release.gaps()
# 영상처럼 보기: 대본과 자리에서 만든 것이 그대로이고, 그림 설명서의 장마다 단추와 대본이 있다(설계 68)
if rd('watch-data.js')!=watch.OUT:bad.append('watch-data.js가 tests/watch.txt나 tests/guide.json과 다릅니다. python3 tests/check.py --fix')
_g=rd('guide.html');_a=[x for x in re.findall(r'<section class="ch" id="(\w+)">',_g)if x!='end'];_b=[x for x in re.findall(r'data-watch="(\w*)"',_g)if x];_c=[c['id']for c in watch.W]
if not _a==_b==_c:bad.append('그림 설명서의 장, 영상처럼 보기의 단추, tests/watch.txt의 장이 서로 다릅니다')
# 5. 문법
import shutil,tempfile
if shutil.which('node'):
    for p in[*R.glob('*.js'),*(R/'en').glob('*.js')]:
        with tempfile.NamedTemporaryFile('w',suffix='.mjs',encoding='utf-8',delete=False)as t:t.write(p.read_text(encoding='utf-8'))
        r=subprocess.run(['node','--check',t.name],capture_output=True,text=True)
        if r.returncode:bad.append(f'{p.relative_to(R)} 문법 오류: {r.stderr.splitlines()[-3:]}')
        pathlib.Path(t.name).unlink()
# 6. 다른 판의 지시서가 지금 원본과 맞는다
sys.path.insert(0,str(R));import build
for e in sorted(p.name for p in(R/'editions').iterdir()if(p/'rules.txt').exists()and p.name!='claude'):
    try:build.make(e)
    except build.Bad as x:bad.append(str(x))
print('\n'.join('✗ '+x for x in bad)or f'통과: 파일 {len(core)}개, 판 {v}');sys.exit(bool(bad))
