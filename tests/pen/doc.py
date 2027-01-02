"""필기 시험판(editions/pen)의 시험: 한글·Word에 쓰고 저장하기, 자료 옮기기. 먼저 python3 build.py pen, 준비물은 tests/pen/README.md"""
import pathlib,os
ROOT=pathlib.Path(__file__).resolve().parents[2];TF=str(ROOT/'tests/files')+'/';W=ROOT/'_build/pen-test';W.mkdir(parents=True,exist_ok=True);os.chdir(W)
import functools,threading,http.server,sys,subprocess,zipfile,json,io,os,numpy as np,pypdfium2 as P
from PIL import Image
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT/'_build/pen')));threading.Thread(target=s.serve_forever,daemon=True).start();U=f'http://127.0.0.1:{s.server_port}/index.html'
T=TF;REAL='--진짜' in sys.argv # 인터넷에서 받는 Word 표시 부품을 그대로 쓴다. 없으면 대역을 쓴다
bad=[]
def ok(n,c,x=''):print('OK ' if c else 'XX ',n,x);c or bad.append(n)
STUB='''window.docx={renderAsync:async(b,body,css)=>{const st=document.createElement('style');st.textContent='.docx{color:black}section.docx{box-sizing:border-box;display:flex;flex-flow:column nowrap;position:relative}.docx table{border-collapse:collapse}.docx td{border:1px solid #333;padding:4px}.docx p{margin:0 0 8px;line-height:1.7;font-size:11pt}';css.append(st);
const sec=(h)=>{const s=document.createElement('section');s.className='docx';s.style.cssText='padding:72pt;width:595.3pt;min-height:841.9pt';s.innerHTML='<article>'+h+'</article>';body.append(s)};const c=document.createElement('canvas');c.width=300;c.height=100;const x=c.getContext('2d');x.fillStyle='#1a8f3c';x.fillRect(0,0,300,100);
const blob=await new Promise(r=>c.toBlob(r));sec('<p>신청서 &amp; 동의서 &lt;1&gt;</p><p><img src="'+URL.createObjectURL(blob)+'" style="width:200px"></p><table><tr><td>성명</td><td style="width:200px">홍길동</td></tr></table>');sec(Array.from({length:95},(_,i)=>'<p>긴 문단 '+(i+1)+'번째 줄입니다. 쪽이 길어 여러 장으로 나뉘어야 합니다.</p>').join(''));await Promise.all([...body.querySelectorAll('img')].map(i=>i.decode()))}}'''
def red(im):
    a=np.asarray(im.convert('RGB')).astype(int);y,x=np.where((abs(a[...,0]-211)<30)&(abs(a[...,1]-34)<40)&(abs(a[...,2]-42)<40));return tuple(float(round(v,3))for v in(x.min()/a.shape[1],x.max()/a.shape[1],y.min()/a.shape[0],y.max()/a.shape[0]))if len(x)else None
with sync_playwright() as pw:
    b=pw.chromium.launch()
    def new(w=384,h=780):
        c=b.new_context(locale='ko-KR',viewport={'width':w,'height':h},device_scale_factor=2)
        def rt(r):
            if 'docx-preview' in r.request.url and REAL:r.continue_()
            elif 'docx-preview' in r.request.url:r.fulfill(body=STUB,content_type='text/javascript',headers={'access-control-allow-origin':'*'})
            else:r.abort()
        import hashlib,base64
        h=base64.b64encode(hashlib.sha256(STUB.encode()).digest()).decode()
        if not REAL:c.route('**/parts.js',lambda r:r.fulfill(body=open(ROOT/'_build/pen/parts.js').read().replace('zwIBvGFRUu/Tlcph+IeApdGtEu3apYPUWrDE5AW5j9w=',h),content_type='text/javascript'))
        c.route(lambda u:'127.0.0.1' not in u and u.startswith('http'),rt);p=c.new_page();p.add_init_script("delete window.showDirectoryPicker");p.on('pageerror',lambda e:bad.append(str(e))or print('ERR',e));p.on('console',lambda m:m.type=='error'and'ERR_' not in m.text and print('con',m.text[:400]));p.goto(U);p.wait_for_selector('#pen',state='attached');p.wait_for_timeout(400);return p
    def opn(p,f):p.set_input_files('#file',f);p.wait_for_selector('.pg .full-w');p.wait_for_timeout(600)
    def pen(p):p.evaluate("document.querySelector('#pen').click()");p.wait_for_timeout(300);p.click('.pc0 >> nth=2')
    def draw(p,n,x0,x1,dy,slope=30):
        k=p.locator(f'.pg[data-n="{n}"]').bounding_box();m=p.locator('#main').bounding_box();y=max(k['y'],m['y'])+dy
        A=(k['x']+k['width']*x0,y);B=(k['x']+k['width']*x1,y+slope);p.mouse.move(*A);p.mouse.down();p.mouse.move(*B,steps=10);p.mouse.up();p.wait_for_timeout(60)
        return(x0,x1,(A[1]-k['y'])/k['width'],(B[1]-k['y'])/k['width'])
    def save(p,o):
        p.click('#psave');p.wait_for_selector('#pensave[open]');p.screenshot(path='d_dlg.png');p.click('#psgo');p.wait_for_selector('#fdown',state='visible',timeout=60000)
        with p.expect_download()as d:p.click('#fdown')
        d.value.save_as(o);p.click('#fx')
        q=subprocess.run(['qpdf','--check',o],capture_output=True,text=True);ok(o+' qpdf',q.returncode==0,q.stderr[-200:])
        return P.PdfDocument(o)
    for w in(384,1200):
        p=new(w);opn(p,T+'a.hwpx');pen(p);e=draw(p,1,.2,.6,90);p.screenshot(path=f'd_h{w}.png');d=save(p,f'd_hwp{w}.pdf');im=d[0].render(scale=2).to_pil();im.save(f'd_hwp{w}.png');g=red(im);R=im.height/im.width
        ok(f'HWP {w}',len(d)==1 and abs(d[0].get_width()-595.3)<1 and all(abs(x-y)<.006 for x,y in zip(g,(e[0],e[1],e[2]/R,e[3]/R))),(g,e[2]/R))
    # 확대, 반쪽보기, 다시 열기
    p.reload();p.wait_for_timeout(600);opn(p,T+'a.hwpx');ok('HWP 다시 열기',p.evaluate("document.querySelectorAll('.pk path').length")==1);p.evaluate("for(let i=0;i<4;i++)document.getElementById('in').click()");p.wait_for_timeout(300)
    f=lambda:p.evaluate("(()=>{const a=document.querySelector('.pk path').getBoundingClientRect(),b=document.querySelector('.pg').getBoundingClientRect();return[(a.left-b.left)/b.width,(a.top-b.top)/b.width]})()")
    z=f();ok('HWP 확대해도 제자리',abs(z[0]-.2)<.01 and abs(z[1]-e[2])<.01,(z,e))
    p.evaluate("page.click()");p.evaluate("read.click()");p.wait_for_timeout(400);pen(p);ok('읽기에서 필기 → 원본',p.evaluate("moaPen.mode")=='page')
    # Word
    p=new(900,900);opn(p,T+'a.docx');pen(p);e=draw(p,1,.2,.6,200)
    if REAL:
        d=save(p,'d_docx.pdf');im=d[0].render(scale=2).to_pil();g=red(im);R=im.height/im.width;a=np.asarray(im.convert('L'));ok('진짜 부품으로 연 Word',g and all(abs(x-y)<.008 for x,y in zip(g,(e[0],e[1],e[2]/R,e[3]/R)))and(a<90).sum()>200,(g,e[2]/R,len(d)))
    else:
        p.evaluate("main.scrollTop=document.querySelector('.pg[data-n=\"2\"]').offsetTop*1+2600");p.wait_for_timeout(300);draw(p,2,.2,.6,200,120);d=save(p,'d_docx.pdf')
        a=np.asarray(d[0].render(scale=1).to_pil().convert('RGB')).astype(int);ok('Word 그림 나옴',((a[...,1]>120)&(a[...,0]<60)).sum()>500);ok('긴 쪽 나눔',len(d)>=3,len(d))
    p.click('#pclose')
    # 자료 옮기기
    p.evaluate("home.click()");p.evaluate("move.click()");p.wait_for_function("vsum.textContent.includes('필기한 문서 1개')");p.screenshot(path='d_mv.png');p.evaluate("vout.click()");p.wait_for_selector('#fdown',state='visible')
    with p.expect_download()as dd:p.click('#fdown')
    dd.value.save_as('mv.zip');J=json.loads(zipfile.ZipFile('mv.zip').read('moakit.json'));ok('내보낸 파일에 필기',len(J['ink'])==1)
    q=new(900,900);opn(q,T+'a.docx');pen(q);draw(q,1,.3,.5,300);q.click('#pclose')
    q.evaluate("move.click()");q.set_input_files('#vfile','mv.zip');q.wait_for_function("vmsg.textContent.includes('가져왔습니다')");ok('가져오기',('문서 1개의 필기')in q.inner_text('#vmsg'),q.inner_text('#vmsg'));ok('있던 획에 더함',q.evaluate("document.querySelectorAll('.pk path').length")==(2 if REAL else 3))
    q.wait_for_timeout(300);q.set_input_files('#vfile','mv.zip');q.wait_for_function("vmsg.textContent.includes('새로 가져올')");ok('두 번 가져와도 그대로',q.evaluate("document.querySelectorAll('.pk path').length")==(2 if REAL else 3))
    q.reload();q.wait_for_timeout(500);opn(q,T+'a.docx');ok('가져온 필기 남음',q.evaluate("document.querySelectorAll('.pk path').length")==(2 if REAL else 3))
    # 상한 값
    r=q.evaluate("moaPen.load({x:{ink:[{i:'a',n:1,c:'red;x',w:1,p:[1,2]},{i:'b',n:1,c:'#111111',w:1,p:[1,'2']},null]},y:5})");ok('상한 자료는 버림',r=={'n':0,'same':1},r)
print('실패',bad);sys.exit(bool(bad))
