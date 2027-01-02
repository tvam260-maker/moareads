"""필기 시험판(editions/pen)의 시험: PDF에 쓰고 저장하기. 먼저 python3 build.py pen, 준비물은 tests/pen/README.md"""
import pathlib,os
ROOT=pathlib.Path(__file__).resolve().parents[2];TF=str(ROOT/'tests/files')+'/';W=ROOT/'_build/pen-test';W.mkdir(parents=True,exist_ok=True);os.chdir(W)
import asyncio,base64,subprocess,sys,functools,threading,http.server,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT/'_build/pen')));threading.Thread(target=srv.serve_forever,daemon=True).start()
U=f'http://127.0.0.1:{srv.server_port}/index.html'
bad=[]
def ok(n,c,x=''):
    print('OK ' if c else 'XX ',n,x);c or bad.append(n)
with sync_playwright() as pw:
    b=pw.chromium.launch();cx=b.new_context(viewport={'width':384,'height':780},device_scale_factor=2,has_touch=True,is_mobile=True,locale='ko-KR')
    cx.route(lambda u:'127.0.0.1' not in u and u.startswith('http'),lambda r:r.abort())
    p=cx.new_page();p.add_init_script('delete window.showDirectoryPicker');p.on('pageerror',lambda e:bad.append(str(e))or print('ERR',e));p.on('console',lambda m:m.type=='error'and'ERR_' not in m.text and print('con',m.text[:300]))
    cdp=cx.new_cdp_session(p)
    def T(k,*pts):cdp.send('Input.dispatchTouchEvent',{'type':'touch'+k,'touchPoints':[{'x':x,'y':y,'id':i}for i,(x,y)in enumerate(pts)]})
    def stroke(a,c,n=12):
        T('Start',a)
        for i in range(1,n+1):T('Move',(a[0]+(c[0]-a[0])*i/n,a[1]+(c[1]-a[1])*i/n))
        T('End');p.wait_for_timeout(40)
    def pen(a,c,n=12,btn='left',bs=1):
        s=lambda t,x,y,**k:cdp.send('Input.dispatchMouseEvent',{'type':t,'x':x,'y':y,'pointerType':'pen',**k})
        s('mousePressed',*a,button=btn,buttons=bs,clickCount=1)
        for i in range(1,n+1):s('mouseMoved',a[0]+(c[0]-a[0])*i/n,a[1]+(c[1]-a[1])*i/n,button=btn,buttons=bs)
        s('mouseReleased',*c,button=btn,buttons=0,clickCount=1);p.wait_for_timeout(40)
    cnt=lambda:p.evaluate("document.querySelectorAll('.pk path').length")
    def opn(f,pw_=None):
        p.set_input_files('#file',f)
        if pw_:p.wait_for_selector('#pwd[open]');p.fill('#pw',pw_);p.click('#pwf button >> nth=0')
        p.wait_for_selector('.pg canvas');p.wait_for_timeout(500)
    p.goto(U);p.wait_for_selector('#pen',state='attached');ok('첫 화면에 필기 단추 안 보임',not p.is_visible('#pen'));p.screenshot(path='s0.png')
    opn('n.pdf');ok('열람 중 도구 숨김',not p.is_visible('#penbar'))
    stroke((100,300),(200,300));ok('열람 중에는 안 써짐',cnt()==0)
    p.evaluate("document.querySelector('#pen').scrollIntoView()");p.click('#pen');p.wait_for_timeout(200);ok('도구 보임',p.is_visible('#penbar'));p.wait_for_timeout(400)
    ok('막대가 화면 안',p.evaluate("[...document.querySelectorAll('#penbar button')].filter(b=>b.offsetParent).every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})"))
    st0=p.evaluate("main.scrollTop");stroke((100,300),(250,330));ok('손가락 한 획',cnt()==1);ok('쓰는 동안 화면 고정',p.evaluate("main.scrollTop")==st0)
    # 두 손가락
    z=p.inner_text('#pct');T('Start',(150,300));T('Move',(155,302));T('Move',(160,304));T('Start',(160,304),(240,400))
    for i in range(10):T('Move',(160-i*4,304-i*5),(240+i*4,400+i*5))
    T('End');p.wait_for_timeout(400);ok('두 손가락 → 획 안 남고 확대',cnt()==1 and p.inner_text('#pct')!=z,(z,p.inner_text('#pct'),cnt()))
    s1=p.evaluate("main.scrollTop");T('Start',(150,500));T('Start',(150,500),(230,500))
    for i in range(10):T('Move',(150,500-i*12),(230,500-i*12))
    T('End');p.wait_for_timeout(300);ok('두 손가락 이동',p.evaluate("main.scrollTop")>s1+60,(s1,p.evaluate("main.scrollTop")));ok('이동 뒤 획 그대로',cnt()==1)
    p.evaluate("pct.click()");p.wait_for_timeout(500);p.evaluate("main.scrollTop=0")
    # 되돌리기
    p.click('#pundo');ok('실행 취소',cnt()==0);p.click('#predo');ok('다시 실행',cnt()==1)
    # 펜
    pen((100,360),(250,360));ok('펜 획',cnt()==2);ok('펜 안내',p.is_visible('#phintb')and'손가락으로도'in p.inner_text('#phintb'))
    p.wait_for_timeout(500);s1=p.evaluate("main.scrollTop");stroke((150,500),(150,350));p.wait_for_timeout(700);ok('펜 뒤 손가락은 이동',cnt()==2 and p.evaluate("main.scrollTop")>s1+100,p.evaluate("main.scrollTop"))
    p.evaluate("main.scrollTop=0");p.click('#phintb');stroke((100,420),(250,420));ok('손가락으로도 쓰기',cnt()==3)
    # 손바닥: 손가락이 먼저 닿고 펜이 쓰는 동안 움직여도 화면과 획이 그대로인가
    r=p.evaluate('''async()=>{const q=document.querySelector('.pg'),ev=(t,id,ty,x,y,b=1)=>q.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,composed:true,pointerId:id,pointerType:ty,clientX:x,clientY:y,buttons:b,button:0,isPrimary:true})),n=()=>document.querySelectorAll('.pk path').length,a=n(),s=main.scrollTop;await new Promise(r=>setTimeout(r,500));
      ev('pointerdown',51,'touch',300,500);ev('pointermove',51,'touch',302,503);ev('pointerdown',61,'pen',100,200);for(let i=1;i<9;i++){ev('pointermove',61,'pen',100+i*9,200);ev('pointermove',51,'touch',302,503-i*9)}ev('pointerdown',52,'touch',310,520);ev('pointerup',61,'pen',172,200,0);ev('pointerup',51,'touch',300,430,0);ev('pointerup',52,'touch',310,520,0);return[n()-a,main.scrollTop-s]}''')
    ok('손바닥이 닿아도 펜 한 획만',r==[1,0],r);p.click('#pundo')
    p.wait_for_timeout(500)
    p.click('#perase');stroke((170,400),(170,440));ok('지우개 한 획',cnt()==2);p.screenshot(path='s1.png');p.click('#pundo');ok('지우기 취소',cnt()==3)
    p.click('#phintb');ok('모두 지우기',cnt()==0);p.click('#pundo');ok('모두 지우기 취소',cnt()==3)
    # 서명
    p.click('.pc0 >> nth=1');p.click('#psign');p.click('#sgok');ok('빈 서명 막기',p.is_visible('#sgdlg'));r=p.locator('#sgpad').bounding_box()
    stroke((r['x']+40,r['y']+90),(r['x']+150,r['y']+30));stroke((r['x']+100,r['y']+100),(r['x']+260,r['y']+60));p.screenshot(path='s2.png');p.click('#sgok')
    q=p.locator('.sgn').bounding_box();stroke((q['x']+20,q['y']+15),(q['x']+60,q['y']+95));q2=p.locator('.sgn').bounding_box();ok('서명 옮기기',abs(q2['x']-q['x']-40)<3 and abs(q2['y']-q['y']-80)<3,(q,q2))
    stroke((q2['x']+q2['width'],q2['y']+q2['height']),(q2['x']+q2['width']+40,q2['y']+q2['height']+20));q3=p.locator('.sgn').bounding_box();ok('서명 크기',q3['width']>q2['width']+25);p.screenshot(path='s3.png')
    p.click('#phintb');ok('서명 놓기',cnt()==5);p.click('#pundo');ok('서명은 한 번에 취소',cnt()==3);p.click('#predo')
    # 닫혔다 열기
    p.wait_for_timeout(200);p.reload();p.wait_for_selector('#pen',state='attached');opn('n.pdf');p.wait_for_timeout(400);ok('다시 열어도 필기 남음',cnt()==5,p.inner_text('#msg'));ok('다시 열면 열람 상태',not p.is_visible('#penbar'))
    p.evaluate("half.click()");p.wait_for_timeout(700);ok('반쪽보기에도 나옴',cnt()>=5);p.screenshot(path='s4.png');p.evaluate("page.click()");p.wait_for_timeout(400)
    opn('os.pdf');ok('다른 문서에는 없음',cnt()==0)
    # 원본 저장 단추
    opn('n.pdf');p.wait_for_timeout(400);p.evaluate("dsave.click()");p.wait_for_selector('#pensave[open]');ok('파일로 저장이 필기를 먼저 묻는다',p.is_visible('#psorig'));p.screenshot(path='s9.png')
    p.click('#psorig');p.wait_for_selector('#fdown',state='visible')
    with p.expect_download()as d:p.click('#fdown')
    d.value.save_as('orig.pdf');ok('원본 그대로',open('orig.pdf','rb').read()==open('n.pdf','rb').read());p.click('#fx')
    opn('os.pdf');p.evaluate("dsave.click()");p.wait_for_selector('#fdlg[open]');ok('필기가 없으면 그대로 저장',not p.is_visible('#pensave'));p.click('#fx')
    # 뒤로
    p.evaluate("document.querySelector('#pen').click()");p.wait_for_timeout(500);p.go_back();p.wait_for_timeout(400);ok('뒤로 가기는 필기만 닫음',not p.is_visible('#penbar')and p.is_visible('#bar'))
    # 저장
    def red(f,n,cw,out='r'):
        subprocess.run(['pdftoppm','-r','72','-png','-cropbox',*(['-upw',cw]if cw else[]),'-f',str(n),'-l',str(n),f,out],check=True);import glob,os
        g=sorted(glob.glob(out+'-*.png'))[0];a=np.array(Image.open(g).convert('RGB')).astype(int);os.remove(g);y,x=np.where((a[...,0]>150)&(a[...,1]<110)&(a[...,2]<110));return(x.min()/a.shape[1],x.max()/a.shape[1],y.min()/a.shape[0],y.max()/a.shape[0])if len(x)else None
    for f,cw in(('n.pdf',0),('os.pdf',0),('rot.pdf',0),('uu.pdf',0),('tag.pdf',0),('clip.pdf',0),('enc.pdf','u'),('annot.pdf',0)):
      for mode in('flat','note'):
        if mode=='flat'and f=='annot.pdf':continue
        opn(f,cw or None);p.evaluate("document.querySelector('#pen').click()");p.wait_for_timeout(350)
        if cnt():p.click('#perase');p.click('#phintb')
        for n in(1,2,3):
            p.evaluate(f"(e=>{{e.value={n};e.dispatchEvent(new Event('change'))}})(pg)");p.wait_for_timeout(350)
            k=p.locator(f'.pg[data-n="{n}"]').bounding_box();m=p.locator('#main').bounding_box();y0=max(k['y'],m['y'])+60
            p.click('.pc0 >> nth=2');A=(k['x']+k['width']*.2,y0);B=(k['x']+k['width']*.6,y0+40);stroke(A,B)
            e=(.2,.6,(A[1]-k['y'])/k['height'],(B[1]-k['y'])/k['height']);globals().setdefault('E',{})[n]=e
        if cnt()!=3:ok(f'{f} 세 획',False,cnt())
        p.click('#psave');p.wait_for_selector('#pensave[open]')
        if f=='annot.pdf':ok('주석만 허용 안내',p.is_disabled('input[value=flat]')and p.is_visible('#pswarn'))
        p.check(f'input[value={mode}]')
        if f=='n.pdf'and mode=='flat':p.screenshot(path='s5.png')
        p.click('#psgo');p.wait_for_selector('#fdlg[open]',timeout=15000)
        if f=='n.pdf'and mode=='flat':p.screenshot(path='s6.png')
        p.wait_for_selector('#fdown',state='visible')
        with p.expect_download()as d:p.click('#fdown')
        o=f'out_{mode}_{f}';d.value.save_as(o)
        qc=subprocess.run(['qpdf',*([f'--password={cw}']if cw else[]),'--check',o],capture_output=True,text=True)
        pos=all((g:=red(o,n,cw))and max(abs(x-y)for x,y in zip(g,E[n]))<.012 for n in(1,2,3))
        ok(f'저장 {mode} {f}',pos and qc.returncode in(0,),(red(o,2,cw),E[2],qc.stderr[-200:]))
        p.click('#fkeep');p.wait_for_function("name=>document.querySelector('#name').textContent.includes('_필기')",arg='')if not cw else p.wait_for_selector('#pwd[open]')
        if cw:p.fill('#pw',cw);p.click('#pwf button >> nth=0')
        p.wait_for_timeout(900)
        if f=='n.pdf'and mode=='flat':p.screenshot(path='s7.png')
    # 필기한 쪽만(PDF)
    for mode in('flat','note'):
        opn('n.pdf');p.evaluate("document.querySelector('#pen').click()");p.wait_for_timeout(350);p.click('#perase');p.click('#phintb')
        p.evaluate("(e=>{e.value=2;e.dispatchEvent(new Event('change'))})(pg)");p.wait_for_timeout(350);k=p.locator('.pg[data-n="2"]').bounding_box();m=p.locator('#main').bounding_box();y0=max(k['y'],m['y'])+60;p.click('.pc0 >> nth=2');stroke((k['x']+k['width']*.2,y0),(k['x']+k['width']*.6,y0+40))
        p.click('#psave');p.check(f'input[value={mode}]');p.check('input[value=ink]');p.click('#psgo');p.wait_for_selector('#fdown',state='visible')
        with p.expect_download()as d:p.click('#fdown')
        o=f'out_ink_{mode}.pdf';d.value.save_as(o);p.click('#fx');from pypdf import PdfReader;R=PdfReader(o);g=red(o,1,0);ok(f'필기한 쪽만 {mode}',len(R.pages)==1 and 'page 2'in R.pages[0].extract_text()and g and abs(g[0]-.2)<.012 and abs(g[2]-(y0-k['y'])/k['height'])<.012,(len(R.pages),g));p.click('#pclose')
    opn('lock.pdf');p.evaluate("document.querySelector('#pen').click()");p.wait_for_timeout(300);ok('막힌 PDF 안내',not p.is_visible('#penbar')and'막아'in p.inner_text('#msg'))
    # PC
    c2=b.new_context(viewport={'width':1280,'height':800},locale='en-US');c2.route(lambda u:'127.0.0.1' not in u and u.startswith('http'),lambda r:r.abort());p2=c2.new_page();p2.on('pageerror',lambda e:bad.append(str(e))or print('ERR',e));p2.goto(U);p2.wait_for_selector('#pen',state='attached');p2.set_input_files('#file','n.pdf');p2.wait_for_selector('.pg canvas');p2.click('#pen');p2.wait_for_timeout(300)
    p2.mouse.move(600,300);p2.mouse.down();p2.mouse.move(700,350,steps=8);p2.mouse.up();ok('마우스',p2.evaluate("document.querySelectorAll('.pk path').length")==1);p2.keyboard.press('Control+z');ok('Ctrl+Z',p2.evaluate("document.querySelectorAll('.pk path').length")==0);p2.keyboard.press('Control+y')
    s=p2.evaluate("main.scrollTop");p2.mouse.wheel(0,300);p2.wait_for_timeout(300);ok('휠 이동',p2.evaluate("main.scrollTop")>s);p2.screenshot(path='s8.png')
print('실패',bad);sys.exit(bool(bad))
