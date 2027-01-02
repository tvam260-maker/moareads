// 영상처럼 보기: 그림 설명서의 장면을 말과 자막으로 이어서 보여 준다. 대본은 watch-data.js에 있다
// 여는 법: data-watch="장 이름"이 붙은 단추를 누른다. 값이 비었으면 처음부터
{
const W=window.WATCH,SP=window.speechSynthesis,UA=navigator.userAgent,BR=(navigator.userAgentData?.brands||[]).map(b=>b.brand).join();
// 안드로이드 앱 속 화면에서는 기기 음성을 부르면 화면이 꺼지는 일이 있어 부르지 않는다(aloud.js와 같은 판단)
const WV=/Android/.test(UA)&&(/; wv\)|WebView/.test(UA+BR));
const el=(n,c,t)=>{const e=document.createElement(n);if(c)e.className=c;if(t!=null)e.textContent=t;return e},btn=(t,f,c)=>{const b=el('button',c,t);b.type='button';b.addEventListener('click',f);return b};
const wait=ms=>new Promise(k=>setTimeout(k,ms));
// 대본을 한 줄로 편다. 장마다 첫 칸은 제목 카드이다
const L=W.flatMap((c,ci)=>[{ci,card:1,t:c.title+'. '+c.intro,sub:c.intro,shot:c.shots[0]},...c.shots.flatMap(s=>s.steps.map(x=>({ci,shot:s,...x,sub:x.t})))]);
const RATES=[.8,1,1.2,1.5];let rate=1,sound=true,net=false;try{const o=JSON.parse(localStorage.getItem('watch')||'{}');if(RATES.includes(o.rate))rate=o.rate;if(o.sound===false)sound=false;net=o.net===true}catch{}
const keep=()=>{try{localStorage.setItem('watch',JSON.stringify({rate,sound,net}))}catch{}};

const css=el('style');css.textContent=`
#wd{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);border:0;background:#0b161b;color:#fff;font:400 16px/1.5 inherit;font-family:inherit;color-scheme:dark;overflow:hidden}#wd[open]{display:flex;flex-direction:column}#wd [hidden]{display:none!important}
#wd button{font:500 16px/1.2 inherit;font-family:inherit;min-height:48px;padding:0 14px;border:1px solid #35505a;border-radius:12px;background:#172f38;color:#fff;cursor:pointer;touch-action:manipulation}#wd button:focus-visible{outline:3px solid #ffe9b8;outline-offset:2px}#wd button:disabled{opacity:.4}
#wh{display:flex;align-items:center;gap:12px;padding:8px 8px 8px 16px}#wh b{flex:1;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#wh span{color:#a9bcc3;font-size:14px;font-variant-numeric:tabular-nums}
#ws{position:relative;flex:1;min-height:0;overflow:hidden;background:#07100d;cursor:pointer}
.wi{position:absolute;left:0;top:0;transform-origin:0 0;opacity:0;transition:transform .9s cubic-bezier(.3,.7,.2,1),opacity .5s;border-radius:10px;overflow:hidden;background:#101c21}.wi.on{opacity:1}.wi img{display:block;width:100%;height:100%;max-width:none}
.wr{position:absolute;border-radius:13px;box-shadow:0 0 0 2000px #07100da6;opacity:0;transition:left .6s,top .6s,width .6s,height .6s,opacity .4s}.wr.on{opacity:1}.wr::after{content:"";position:absolute;inset:-4px;border:3px solid #ff7a52;border-radius:16px;animation:wp 1.6s ease-in-out infinite}@keyframes wp{50%{opacity:.45}}
#wc{position:absolute;inset:0;display:grid;place-content:center;gap:12px;padding:28px;text-align:center;background:#0b161b;transition:opacity .7s,visibility .7s;word-break:keep-all}#wc.off{opacity:0;visibility:hidden}#wc h2{margin:0;font-size:36px;font-weight:400;line-height:1.3;letter-spacing:-.02em}#wc p{margin:0 auto;max-width:22em;font-size:19px;line-height:1.6;color:#c4d2d7}#wc div{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px}
#wt{display:grid;align-content:center;min-height:118px;margin:0;padding:10px 20px;text-align:center;font-size:19px;line-height:1.5;word-break:keep-all}#wt span{max-width:34em;margin:auto}
#wm button{display:block;margin:8px auto 2px}#wm{margin:0;padding:8px 16px;background:#24434f;font-size:15px;text-align:center;word-break:keep-all}
#wp{display:flex;gap:3px;padding:0 16px}#wp i{flex:1;height:4px;border-radius:2px;background:#35505a;overflow:hidden}#wp i::after{content:"";display:block;height:100%;width:var(--p,0%);background:#ffe9b8;transition:width .4s}
#wk{display:grid;grid-template-columns:1fr 1.5fr 1fr;gap:8px;padding:12px 12px 8px;width:min(100%,620px);margin:auto}#wd #wk .pl{background:#ffe9b8;border-color:#ffe9b8;color:#14262d;font-weight:600;font-size:18px;min-height:56px}#wk2{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;grid-column:1/-1}#wd #wk2 button{min-height:44px;font-size:15px;background:none;padding:0 4px}#wc{overflow:auto}#wd #wc .ls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));width:min(820px,calc(100vw - 32px));margin:0;gap:8px}#wd .ls button{text-align:left;justify-content:start}#wd .ls [aria-current]{border-color:#ffe9b8}#wc:has(.ls){place-content:start center;padding:12px 16px}
@media(max-height:560px){#wt{min-height:64px;padding-block:6px;font-size:17px}#wk{grid-template-columns:1fr 1.4fr 1fr 1.6fr;padding-block:6px}#wk2{grid-column:auto}#wd #wk .pl{min-height:48px}#wc h2{font-size:28px}}
@media(prefers-reduced-motion:reduce){#wd *,#wd *::after{animation:none!important;transition:none!important}}`;document.head.append(css);

let d,st,card,cap,msg,ttl,cnt,bars,pl,rb,sb,pv,nx,i=0,on=false,tok=0,lock=null,ended=false,devBad=false;const I=new Map();
function build(){
  d=el('dialog');d.id='wd';d.setAttribute('aria-label','영상처럼 보기');
  const h=el('div');h.id='wh';ttl=el('b');cnt=el('span');h.append(ttl,cnt,btn('닫기',()=>d.close()));
  st=el('div');st.id='ws';card=el('div');card.id='wc';
  for(const s of new Set(L.map(x=>x.shot))){const w=el('div','wi'),m=el('img'),r=el('div','wr');m.alt='';w.style.width=s.w+'px';w.style.height=s.h+'px';w.append(m,r);st.append(w);I.set(s,{w,r,m})}
  st.append(card);st.addEventListener('click',e=>{if(!e.target.closest('button'))toggle()});
  msg=el('p');msg.id='wm';msg.hidden=true;msg.setAttribute('role','status');cap=el('p');cap.id='wt';
  bars=el('div');bars.id='wp';bars.append(...W.map(()=>el('i')));
  const k=el('div');k.id='wk';const k2=el('div');k2.id='wk2';pl=btn('',toggle,'pl');pv=btn('이전',()=>go(i-1));nx=btn('다음',()=>go(i+1));
  rb=btn('',()=>{rate=RATES[(RATES.indexOf(rate)+1)%RATES.length];keep();look();if(on)play()});
  sb=btn('',()=>{sound=!sound;keep();note();look();if(on)play()});const mb=btn('장 고르기',chapters);k2.append(rb,sb,mb);k.append(pv,pl,nx,k2);d.append(h,st,msg,cap,bars,k);document.body.append(d);
  d.addEventListener('close',()=>{stop();note();if(history.state?.watch)history.back()});
  d.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}else if(e.key==='ArrowRight')go(i+1);else if(e.key==='ArrowLeft')go(i-1)});
  new ResizeObserver(()=>frame()).observe(st);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&on)stop()});addEventListener('pagehide',()=>stop());
}
let nt,menu=false;const note=(t='',...b)=>{clearTimeout(nt);msg.replaceChildren(t,...b);msg.hidden=!t;if(t&&!b.length)nt=setTimeout(()=>msg.hidden=true,10000)};
function look(){pl.textContent=on?'멈춤':ended?'처음부터':'재생';rb.textContent=`빠르기 ${rate}배`;sb.textContent=sound?'소리 켜짐':'소리 꺼짐';pv.disabled=i===0&&!ended;nx.disabled=ended}
// 카메라: 짚은 곳이 화면 가운데에 크게 오도록 그림을 옮긴다
function frame(){
  const x=L[i],b=st.getBoundingClientRect();if(!b.width)return;
  for(const[s,{w,r}]of I){const me=s===x.shot,k0=Math.min(b.width*.96/s.w,b.height*.97/s.h),f=me&&x.box;let k=k0,cx=s.w/2,cy=s.h/2;
    if(f){k=Math.max(k0,Math.min(1.75,b.width*.92/f[2],b.height*.5/f[3]));cx=f[0]+f[2]/2;cy=f[1]+f[3]/2;Object.assign(r.style,{left:f[0]+'px',top:f[1]+'px',width:f[2]+'px',height:f[3]+'px'})}
    const fit=(c,n,v)=>n*k<=v?(v-n*k)/2:Math.min(0,Math.max(v-n*k,v/2-c*k));
    w.style.transform=`translate(${fit(cx,s.w,b.width)}px,${fit(cy,s.h,b.height)}px) scale(${k})`;w.classList.toggle('on',me);r.classList.toggle('on',!!f)}
}
// 그림은 지금 것과 다음 것만 받는다
const need=s=>{const g=s&&I.get(s);if(g&&!g.m.src)g.m.src=s.img};
function show(n){
  i=n;ended=false;menu=false;d.dataset.i=n;const S=L.slice(n).map(y=>y.shot);need(S[0]);need(S.find(y=>y!==S[0]));const x=L[i],c=W[x.ci],own=L.filter(y=>y.ci===x.ci);
  ttl.textContent=c.title;cnt.textContent=`${own.indexOf(x)+1} / ${own.length}`;cap.replaceChildren(el('span','',x.card?'':x.sub));
  if(x.card)card.replaceChildren(el('h2','',c.title),el('p','',c.intro));card.classList.toggle('off',!x.card);
  [...bars.children].forEach((z,j)=>z.style.setProperty('--p',j<x.ci?'100%':j>x.ci?'0%':(own.indexOf(x)+1)/own.length*100+'%'));frame();look();
}
// 장 고르기: 누른 장부터 이어서 본다
function chapters(){if(menu)return show(i);if(on)stop();menu=true;const q=el('div','ls');q.append(...W.map((c,j)=>{const b=btn(c.title,()=>{show(L.findIndex(x=>x.ci===j));play()});if(j===L[i].ci)b.setAttribute('aria-current','true');return b}));card.replaceChildren(q);card.classList.remove('off');cap.replaceChildren();card.scrollTop=0;q.querySelector('[aria-current]')?.focus()}
function finish(){stop();ended=true;card.replaceChildren(el('h2','','여기까지입니다'),el('p','','더 자세한 내용은 그림 설명서에 있습니다.'));const q=el('div');q.append(btn('설명서로 돌아가기',()=>d.close()));card.append(q);card.classList.remove('off');cap.replaceChildren();look()}

/* ---------- 소리 ---------- */
// 고르는 법은 소리로 읽기(aloud.js)와 같다: 거기서 고른 목소리를 먼저 쓰고, 부르다 꺼진 목소리는 피하고, 인터넷 음성은 이용자가 허락한 뒤에만 쓴다
const far=v=>v.localService===false;
function voice(){
  let A={};try{A=JSON.parse(localStorage.getItem('aloud')||'{}')||{}}catch{}
  const V=SP.getVoices().filter(v=>/^ko/i.test(v.lang)),my=A.voice?.ko,w=my&&V.find(v=>v.voiceURI===my);if(w)return w;
  const ok=V.filter(v=>!(A.skip||[]).includes(v.voiceURI)&&!(/Heami/.test(v.name)&&/Windows/.test(UA)&&!/Edg\//.test(UA)));
  return ok.find(v=>!far(v)&&v.default)||ok.find(v=>!far(v))||(net?ok[0]:null)||null;
}
const online=()=>SP&&SP.getVoices().some(v=>/^ko/i.test(v.lang)&&far(v));
async function engine(){
  if(!sound||!SP||WV||devBad)return'';
  for(let n=0;n<10&&!SP.getVoices().length;n++)await wait(100);
  return voice()?'d':'';
}
// 기기 음성으로 한 줄. 말이 실제로 끝난 것을 보고 넘어간다. 글자 수로 어림하지 않으므로 느린 음성에서도 그림이 먼저 가지 않는다
const say=(t,me)=>new Promise(ok=>{
  const q=new SpeechSynthesisUtterance(t),v=voice(),t0=Date.now();let began=0,done=false;q.lang='ko-KR';if(v)q.voice=v;q.rate=rate;
  const end=r=>{if(done)return;done=true;clearInterval(w);ok(r)};q.onstart=()=>began=Date.now();q.onend=()=>end('ok');q.onerror=e=>end(/cancel|interrupt/.test(e.error)?'cut':'no');
  const w=setInterval(()=>{if(me!==tok)return end('cut');const now=Date.now();if(!began&&now-t0>6000)end('no');else if(began&&!SP.speaking&&!SP.pending&&now-began>1500)end('ok');else if(began&&now-began>15000+t.length*600/rate){SP.cancel();end('ok')}},400);
  window.__u=q;SP.speak(q);
});
const quiet=t=>wait(Math.max(2200,t.length*150)/rate);
async function play(){
  hush();const me=++tok;on=true;if(ended)show(0);else if(menu)show(i);look();awake();
  let e=await engine();if(me!==tok)return;
  if(!e&&sound){if(!WV&&!devBad&&online())note('이 기기에는 한국어 음성이 없어 자막으로 보여 드립니다. 인터넷 음성을 쓰면 이 설명서의 문장이 음성을 제공하는 회사로 전송됩니다.',btn('인터넷 음성으로 듣기',()=>{net=true;keep();note();play()}));else note(WV?'이 앱 안에서는 음성이 나오지 않아 자막으로 보여 드립니다. 소리로 들으려면 크롬에서 여십시오.':'한국어 음성을 쓸 수 없어 자막으로 보여 드립니다.')}
  while(i<L.length){
    if(e==='d'){const r=await say(L[i].t,me);if(me!==tok)return;if(r==='no'){devBad=true;SP.cancel();e=await engine();if(me!==tok)return;if(!e)note('이 화면에서는 음성이 나오지 않아 자막으로 보여 드립니다.');continue}}
    else await quiet(L[i].t);
    if(me!==tok)return;await wait(L[i].card?250:400);if(me!==tok)return;if(i+1>=L.length)break;show(i+1);
  }
  await wait(900);if(me===tok)finish();
}
function hush(){if(SP&&!WV&&(SP.speaking||SP.pending))SP.cancel()}
function stop(){tok++;on=false;hush();lock?.release().catch(()=>{});lock=null;look()}
const toggle=()=>on?stop():play();
function go(n){if(n<0||n>=L.length)return;const p=on;if(p)stop();show(n);if(p)play()}
async function awake(){try{if(lock||WV)return;const l=await navigator.wakeLock?.request('screen');if(!l)return;if(!on||lock)return l.release();lock=l;l.addEventListener('release',()=>{if(lock===l)lock=null})}catch{}}
// 폰의 뒤로 가기는 설명서를 떠나지 않고 재생 화면만 닫는다
if(history.state?.watch)history.replaceState(null,'');
addEventListener('popstate',()=>{if(d?.open){stop();d.close()}});
function open(id){if(!d)build();note();d.showModal();history.pushState({watch:1},'');
  // 아이폰은 손으로 누른 그 자리에서 한 번 소리를 내야 뒤의 낭독이 막히지 않는다
  if(SP&&sound&&/Safari/.test(UA)&&!/Chrom|Android/.test(UA)){const q=new SpeechSynthesisUtterance(' ');q.volume=0;SP.speak(q)}
  show(Math.max(0,L.findIndex(x=>W[x.ci].id===id)));play()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-watch]');if(b){e.preventDefault();open(b.dataset.watch)}});
}
