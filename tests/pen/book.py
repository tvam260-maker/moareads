"""필기 시험판(editions/pen)의 시험: 필기장. 먼저 python3 build.py pen, 준비물은 tests/pen/README.md"""
import pathlib,os,functools,threading,http.server,json,sys,numpy as np,pypdfium2 as P
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[2];W=ROOT/'_build/pen-test';W.mkdir(parents=True,exist_ok=True);os.chdir(W)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT/'_build/pen')));threading.Thread(target=s.serve_forever,daemon=True).start();U=f'http://127.0.0.1:{s.server_port}/index.html'
bad=[]
def ok(n,c,x=''):print('OK ' if c else 'XX ',n,'' if c else x);c or bad.append(n)
def red(im):
    a=np.asarray(im.convert('RGB')).astype(int);y,x=np.where((abs(a[...,0]-211)<30)&(abs(a[...,1]-34)<40)&(abs(a[...,2]-42)<40));return tuple(round(float(v),3)for v in(x.min()/a.shape[1],x.max()/a.shape[1],y.min()/a.shape[0],y.max()/a.shape[0]))if len(x)else None
near=lambda a,b,t=.02:a and all(abs(x-y)<t for x,y in zip(a,b))
with sync_playwright()as pw:
    b=pw.chromium.launch()
    def new(loc='ko-KR',w=384,h=780):
        c=b.new_context(locale=loc,viewport={'width':w,'height':h},device_scale_factor=2);c.route(lambda u:'127.0.0.1'not in u and u.startswith('http'),lambda r:r.abort());p=c.new_page();p.on('pageerror',lambda e:(print('ERR',e),bad.append(str(e))));p.goto(U);p.wait_for_selector('#kbox',state='attached');p.wait_for_timeout(500);return p
    def book(p,paper='line',wide='0'):p.click('#newnote');p.check(f'[name=npaper][value={paper}]');p.check(f'[name=nwide][value="{wide}"]');p.click('#nbook');p.wait_for_selector('#penbar:not([hidden])');p.wait_for_timeout(500);p.click('.pc0 >> nth=2')
    def draw(p,n,x0,y0,x1,y1):
        k=p.locator(f'.pg[data-n="{n}"]').bounding_box();A=(k['x']+k['width']*x0,k['y']+k['height']*y0);B=(k['x']+k['width']*x1,k['y']+k['height']*y1);p.mouse.move(*A);p.mouse.down();p.mouse.move(*B,steps=10);p.mouse.up();p.wait_for_timeout(80)
    def save(p,kind,out):
        p.click('#psave');p.check(f'#pensave [value={kind}]');p.click('#psgo');p.wait_for_selector('#fdown',state='visible',timeout=30000)
        with p.expect_download()as d:p.click('#fdown')
        d.value.save_as(out);p.click('#fx');return d.value.suggested_filename
    paths=lambda p:p.locator('.pk path').count()
    p=new();p.click('#newnote');p.screenshot(path='b_new.png');p.click('#ntext');ok('글은 전처럼 열린다',p.is_visible('#enote'));p.fill('#enote','시험 글');p.click('#eclose');p.wait_for_timeout(300);ok('글 목록',p.locator('#nlist li').count()==1)
    # 쓰지 않은 필기장은 남지 않는다
    book(p);ok('서명 대신 쪽 더하기',p.is_visible('#paddp')and not p.is_visible('#psign'));p.click('#pclose');p.wait_for_timeout(400);ok('빈 필기장은 남지 않는다',p.is_visible('#empty')and p.locator('#klist li').count()==0)
    # 쓰고, 쪽을 더하고, 되돌린다
    book(p);draw(p,1,.2,.2,.7,.3);p.screenshot(path='b_write.png');p.evaluate("()=>{window.C0=document.querySelector('.pg canvas');window.SC=[];const m=document.getElementById('main'),f=()=>{SC.push(m.scrollTop);SC.length<80&&requestAnimationFrame(f)};f()}");p.click('#paddp');p.wait_for_timeout(900);ok('쪽이 둘',p.locator('.pg').count()>=2 and p.inner_text('#of')=='/ 2',p.inner_text('#of'));ok('필기 도구가 그대로',p.is_visible('#penbar'));ok('새 쪽으로 간다',p.evaluate('moaPen.here()')==2,p.evaluate('moaPen.here()'))
    ok('앞 쪽을 다시 그리지 않는다',p.evaluate("C0.isConnected&&C0.width>0&&C0===document.querySelector('.pg canvas')"));S=p.evaluate('SC');ok('부드럽게 내려간다',len(set(S))>8 and S==sorted(S)and max(b-a for a,b in zip(S,S[1:]))<max(S)*.35,S[:40]);ok('새 쪽에도 줄이 있다',p.evaluate("(()=>{const c=document.querySelector('.pg[data-n=\"2\"] canvas');if(!c)return 0;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<240)n++;return n})()")>500)
    draw(p,2,.3,.4,.6,.5);p.click('#pundo');p.click('#pundo');p.wait_for_timeout(200);ok('쪽을 더하기 전의 획도 되돌린다',paths(p)==0,paths(p));p.click('#predo');p.click('#predo');p.wait_for_timeout(300);ok('다시 실행',paths(p)==2,paths(p))
    n=save(p,'all','b1.pdf');d=P.PdfDocument('b1.pdf');ok('PDF 두 쪽',len(d)==2);r=[red(x.render(scale=2).to_pil())for x in d];ok('PDF의 자리',near(r[0],(.2,.7,.2,.3))and near(r[1],(.3,.6,.4,.5)),r);ok('파일 이름과 제목',n.startswith('필기')and d.get_metadata_dict()['Title'].startswith('필기'),(n,d.get_metadata_dict()))
    save(p,'png','b1.png');im=Image.open('b1.png');ok('PNG는 지금 보는 쪽',im.mode=='P'and im.size==(1260,1785)and os.path.getsize('b1.png')<2e5 and near(red(im),(.3,.6,.4,.5)),(im.size,red(im)))
    p.click('#pclose');p.wait_for_timeout(500);ok('닫으면 첫 화면',p.is_visible('#empty')and p.locator('#klist li').count()==1);p.screenshot(path='b_home.png');ok('읽던 곳에 남기지 않는다',p.evaluate("Object.keys(JSON.parse(localStorage.getItem('pos')||'{}')).length")==0)
    # 껐다 켜도 남고, 이름을 바꾸고, 뒤로 가기로 닫는다
    p.reload();p.wait_for_selector('#klist li');p.click('#klist .dx >> nth=0');p.fill('#bkname','회의 스케치');p.click('#bkok');p.wait_for_timeout(300);ok('이름',p.inner_text('#klist span')=='회의 스케치');p.click('#klist .dgo');p.wait_for_selector('#penbar:not([hidden])');p.wait_for_timeout(700);ok('다시 연다',paths(p)==2 and p.inner_text('#of')=='/ 2'and p.inner_text('#name')=='회의 스케치',(paths(p),p.inner_text('#name')))
    draw(p,2,.1,.6,.5,.7);p.go_back();p.wait_for_timeout(600);ok('뒤로 가기',p.is_visible('#empty'));ok('이름이 남는다',p.inner_text('#klist span')=='회의 스케치')
    # 두 필기장과 문서의 필기가 섞이지 않는다
    book(p,'grid','1');ok('새 필기장은 비어 있다',paths(p)==0);draw(p,1,.5,.5,.9,.6);p.set_input_files('#file',str(ROOT/'tests/files/long.pdf'));p.wait_for_function("moa.state().name==='long.pdf'");p.wait_for_timeout(600);ok('다른 문서로 넘어간다',not p.is_visible('#penbar')and paths(p)==0);p.evaluate("document.querySelector('#pen').click()");p.wait_for_timeout(400);ok('문서에서는 서명',p.is_visible('#psign')and not p.is_visible('#paddp'));p.click('#pclose');p.click('#home');p.wait_for_timeout(500);ok('필기장 둘',p.locator('#klist li').count()==2)
    # 자료 옮기기
    D=p.evaluate('moaPen.dump()');q=new();r=q.evaluate('o=>moaPen.load(o)',D);q.wait_for_timeout(400);ok('가져오기',r['n']==r['books']==2 and q.locator('#klist li').count()==2,r);r=q.evaluate('o=>moaPen.load(o)',D);ok('두 번 가져와도 늘지 않는다',r=={'n':0,'same':2},r);r=q.evaluate("o=>moaPen.load(o)",{'book:<x>':list(D.values())[0],'book:zz':{'ink':list(D.values())[0]['ink']}});ok('잘못된 필기장은 버린다',r['n']==0,r)
    q.click('#move');q.wait_for_timeout(400);ok('옮기기 창에 센다','필기장 2개'in q.inner_text('#vsum'),q.inner_text('#vsum'));q.click('#vx');q.click('#klist .dx >> nth=1');q.click('#klist .dx >> nth=1');q.wait_for_timeout(400);ok('지우기',q.locator('#klist li').count()==1)
    # 영어, 넓은 화면
    e=new('en-US',1200,800);book(e,'plain','1');draw(e,1,.3,.3,.6,.6);e.screenshot(path='b_en.png');ok('영어',e.inner_text('#paddp')=='Add page');e.click('#pclose');e.wait_for_timeout(400);ok('영어 목록','1 page'in e.inner_text('#klist'))
    ok('360px에서 넘치지 않는다',(lambda s:s.evaluate("document.documentElement.scrollWidth<=360"))((lambda s:(book(s),s)[1])(new(w=360,h=640))))
    b.close()
print('실패',bad);sys.exit(bool(bad))
