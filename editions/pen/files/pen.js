// 문서 필기·서명(시험판). PDF, 한글, Word의 원본 화면 위에 펜으로 쓰고, 원본은 둔 채 새 PDF로 저장한다. 두 언어를 함께 담는다
// 문서는 app.js가 내놓는 window.moaPen으로만 다룬다. 필기는 이 브라우저의 'moapen'에 문서의 지문(D.key)마다 따로 둔다. 파일은 어디에도 전송하지 않는다
// 필기장: 빈 종이를 PDF로 만들어 여는 것이다. 쓰기, 확대, 지우기는 문서와 같다. 열쇠는 'book:번호'이고 종이의 모양은 필기와 함께 book {paper, wide, pages}에 둔다
// 획: {i 번호, n 쪽, c 색, w 굵기(pt), p [x,y,…], g 서명 묶음}. 좌표는 배율 1로 그린 쪽(돌린 뒤)의 왼쪽 위에서 잰 pt다. PDF 좌표로는 저장할 때 바꾼다
const $=i=>document.getElementById(i),en=window.UILANG==='en',T=(k,e)=>en?e:k,NS='http://www.w3.org/2000/svg';
const el=(n,o={},...k)=>{const e=document.createElement(n);for(const[a,b]of Object.entries(o))a in e&&a!=='role'?e[a]=b:e.setAttribute(a,b);e.append(...k);return e};
const sv=(n,o)=>{const e=document.createElementNS(NS,n);for(const a in o)e.setAttribute(a,o[a]);return e};
const btn=(t,f,o)=>{const b=el('button',{type:'button',textContent:t,...o});b.addEventListener('click',f);return b};
const r2=x=>Math.round(x*100)/100,COLORS=[['#111111',T('검정','Black'),[17,17,17]],['#1747c9',T('파랑','Blue'),[23,71,201]],['#d3222a',T('빨강','Red'),[211,34,42]]],WIDTHS=[[1,T('가늘게','Thin')],[2,T('보통','Medium')],[4,T('굵게','Thick')]];
const PERM={edit:8,note:32},PX=96/72,KINDS=['pdf','hwp','docx'];

// ---------- 필기 보관 ----------
const db=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('moapen',1);o.onupgradeneeded=()=>o.result.createObjectStore('ink');o.onerror=()=>no(o.error);o.onsuccess=()=>{try{const t=o.result.transaction('ink',mode),x=f(t.objectStore('ink'));t.oncomplete=()=>{o.result.close();ok(x.result)};t.onerror=t.onabort=()=>{o.result.close();no(t.error||Error('abort'))}}catch(e){o.result.close();no(e)}}});
const getInk=k=>db('readonly',s=>s.get(k)),putInk=(k,v)=>db('readwrite',s=>v?s.put(v,k):s.delete(k));

// ---------- 획의 모양: 점 사이의 가운데를 지나는 곡선 ----------
function path(p){
  let d=`M${p[0]} ${p[1]}`;const n=p.length;if(n<4)return d+`l.01 0`;
  for(let i=2;i<n-2;i+=2)d+=`Q${p[i]} ${p[i+1]} ${r2((p[i]+p[i+2])/2)} ${r2((p[i+1]+p[i+3])/2)}`;
  return d+`L${p[n-2]} ${p[n-1]}`;
}
// pdf.js가 받는 모양: 여섯 칸씩. 앞 네 칸이 NaN이면 곧은 선
function curve(p,to){
  const P=[];for(let i=0;i<p.length;i+=2)P.push(to(p[i],p[i+1]));
  const L=[NaN,NaN,NaN,NaN,...P[0]];let a=P[0];
  const line=q=>{L.push(NaN,NaN,NaN,NaN,...q);a=q};
  if(P.length===1)line([a[0]+.01,a[1]]);
  else{for(let i=1;i<P.length-1;i++){const c=P[i],m=[(c[0]+P[i+1][0])/2,(c[1]+P[i+1][1])/2];L.push(a[0]+(c[0]-a[0])*2/3,a[1]+(c[1]-a[1])*2/3,m[0]+(c[0]-m[0])*2/3,m[1]+(c[1]-m[1])*2/3,...m);a=m}line(P.at(-1))}
  return{lines:L,points:P.flat()};
}
const segD=(x,y,a,b,c,d)=>{const u=c-a,v=d-b,l=u*u+v*v,t=l?Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/l)):0;return Math.hypot(x-a-t*u,y-b-t*v)};
const near=(s,x,y,tol)=>{const p=s.p,k=tol+s.w/2;if(p.length<4)return Math.hypot(x-p[0],y-p[1])<=k;for(let i=0;i<p.length-2;i+=2)if(segD(x,y,p[i],p[i+1],p[i+2],p[i+3])<=k)return true;return false};

// ---------- 필기장의 종이 ----------
const tag=b=>'moabook '+b.id,size=b=>b.wide?[595,420]:[420,595],PAPERS=[['line',T('줄','Lined')],['grid',T('모눈','Grid')],['plain',T('흰 종이','Plain')]];
// 종이에 미리 그어 둔 줄 [x1,y1,x2,y2]
function rules0(b){const[w,h]=size(b),L=[];if(b.paper==='line')for(let y=54;y<h-20;y+=24)L.push([24,y,w-24,y]);else if(b.paper==='grid'){for(let x=14;x<w;x+=14)L.push([x,0,x,h]);for(let y=14;y<h;y+=14)L.push([0,y,w,y])}return L}
const INK0='0.8 0.85 0.9',INKC='#ccd9e6',r3=x=>(+x).toFixed(3).replace(/\.?0+$/,'');
// b의 종이에 list의 필기를 선으로 얹은 PDF. pages: 넣을 쪽 번호
function bookPdf(b,title,pages,list){
  const te=new TextEncoder,[w,h]=size(b),B=[],at=[];let off=0;const add=t=>{const u=te.encode(t);B.push(u);off+=u.length},obj=(n,d)=>{at[n]=off;add(`${n} 0 obj\n${d}\nendobj\n`)};
  const base=rules0(b).map(([a,c,d,e])=>`${a} ${h-c} m ${d} ${h-e} l`).join(' ');
  add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>4+i*2+' 0 R').join(' ')}] >>`);
  obj(3,`<< /Title <FEFF${Array.from({length:title.length},(_,i)=>title.charCodeAt(i).toString(16).padStart(4,'0')).join('').toUpperCase()}> /Producer (MoaReads) >>`);
  pages.forEach((n,i)=>{const C=base?[`q ${INK0} RG 0.5 w ${base} S Q`]:[];C.push('1 J 1 j');
    for(const s of list)if(s.n===n){const c=COLORS.find(c=>c[0]===s.c)?.[2]||[17,17,17],l=curve(s.p,(x,y)=>[x,h-y]).lines,d=[`${c.map(v=>r3(v/255)).join(' ')} RG ${r3(s.w)} w ${r3(l[4])} ${r3(l[5])} m`];for(let j=6;j<l.length;j+=6)d.push(isNaN(l[j])?`${r3(l[j+4])} ${r3(l[j+5])} l`:l.slice(j,j+6).map(r3).join(' ')+' c');C.push(d.join(' ')+' S')}
    const t=C.join('\n'),k=4+i*2;obj(k,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << >> /Contents ${k+1} 0 R >>`);obj(k+1,`<< /Length ${t.length} >>\nstream\n${t}\nendstream`)});
  const x=off;add(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${at.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(B,{type:'application/pdf'});
}
// 한 쪽을 그림으로. k: 배율
async function bookPng(b,n,list,k=3){
  const[w,h]=size(b),c=document.createElement('canvas');c.width=w*k;c.height=h*k;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.scale(k,k);x.strokeStyle=INKC;x.lineWidth=.5;x.beginPath();for(const[a,d,e,f]of rules0(b)){x.moveTo(a,d);x.lineTo(e,f)}x.stroke();
  x.lineCap=x.lineJoin='round';for(const s of list)if(s.n===n){x.strokeStyle=s.c;x.lineWidth=s.w;x.stroke(new Path2D(path(s.p)))}
  let o=null;try{o=await slim(x.getImageData(0,0,c.width,c.height))}catch(e){console.error(e)}
  o||=await new Promise(r=>c.toBlob(r,'image/png'));c.width=0;if(!o)throw Error('png');return o;
}
// 필기에는 색이 몇 가지뿐이다. 256색의 색 번호로 적은 PNG를 만든다. 파일이 훨씬 작아 만들고 내려받는 시간이 준다. 넘치는 색은 선의 가장자리에서 섞인 것이라 가장 가까운 색으로 맞춘다
const CRC=(()=>{const T=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^c>>>1:c>>>1;T[n]=c}return u=>{let c=~0;for(const x of u)c=T[(c^x)&255]^c>>>8;return~c>>>0}})();
async function slim({data:d,width:W,height:H}){
  if(!window.CompressionStream)return null;const at=new Int16Array(4096).fill(-1),pal=[],put=(r,g,b)=>{const q=(r>>4)<<8|(g>>4)<<4|b>>4;if(at[q]<0){at[q]=pal.length;pal.push([r,g,b])}};
  put(255,255,255);for(const c of COLORS)put(...c[2]);put(...INKC.match(/\w\w/g).map(x=>parseInt(x,16)));
  const px=new Uint8Array((W+1)*H);const D=new Uint32Array(d.buffer,d.byteOffset,W*H);let o=0,last=-1,was=0;for(let y=0,i=0;y<H;y++){o++;for(let z=0;z<W;z++,i+=4){if(D[i>>2]===last){px[o++]=was;continue}const q=(d[i]>>4)<<8|(d[i+1]>>4)<<4|d[i+2]>>4;if(at[q]<0){if(pal.length<256)put(d[i],d[i+1],d[i+2]);else{let n=0,m=1e9;pal.forEach((c,k)=>{const v=(c[0]-d[i])**2+(c[1]-d[i+1])**2+(c[2]-d[i+2])**2;if(v<m){m=v;n=k}});at[q]=n}}last=D[i>>2];px[o++]=was=at[q]}}
  const z=new Uint8Array(await new Response(new Blob([px]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const part=(n,b)=>{const u=new Uint8Array(12+b.length),v=new DataView(u.buffer);v.setUint32(0,b.length);for(let i=0;i<4;i++)u[4+i]=n.charCodeAt(i);u.set(b,8);v.setUint32(8+b.length,CRC(u.subarray(4,8+b.length)));return u},h=new Uint8Array(13),v=new DataView(h.buffer);v.setUint32(0,W);v.setUint32(4,H);h[8]=8;h[9]=3;
  return new Blob([new Uint8Array([137,80,78,71,13,10,26,10]),part('IHDR',h),part('PLTE',new Uint8Array(pal.flat())),part('IDAT',z),part('IEND',new Uint8Array(0))],{type:'image/png'});
}

function start(M){
  const main=$('main'),pages=$('pages'),say=(t,x)=>window.moaSave.say(t,x);
  let on=false,key='',ink=[],undo=[],redo=[],color=0,width=1,tool='pen',finger=null,blocked='',seq=0,loadJob=0,ready=Promise.resolve();
  try{const o=JSON.parse(localStorage.getItem('penset')||'{}');if(COLORS[o.c])color=o.c;if(WIDTHS[o.w])width=o.w}catch{}
  const keepSet=()=>{try{localStorage.setItem('penset',JSON.stringify({c:color,w:width}))}catch{}};
  let book=null; // 지금 연 필기장 {id, name, paper, wide, pages}
  const isPdf=()=>M.D?.kind==='pdf',can1=()=>KINDS.includes(M.D?.kind);
  // 필기를 묶는 열쇠. Word의 "변경 내용"을 켜면 줄 자리가 달라지므로 따로 둔다
  const keyOf=()=>book&&M.D?.meta?.title===tag(book)?'book:'+book.id:can1()?M.D.key+(M.D.kind==='docx'&&$('chg').getAttribute('aria-pressed')==='true'?'#chg':''):'';

  // ---------- 화면 ----------
  document.head.append(el('style',{textContent:`
.pk{position:absolute;top:0;left:calc(var(--x)*-1*var(--z));width:calc(var(--W)*var(--z));height:100%;z-index:4;pointer-events:none}
.pk>svg{display:block;width:100%;height:100%;overflow:hidden}.pk path{fill:none;stroke-linecap:round;stroke-linejoin:round}
.penning #main{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:crosshair}.penning #main *{touch-action:none;user-select:none;-webkit-user-select:none}
.penning.erasing #main{cursor:cell}.penning.placing #main{cursor:default}
.penning :is(#full,#bar .tools,#bar label.pick){display:none}
#penbar{background:var(--bar);border-top:1px solid var(--line);padding:8px 12px calc(8px + env(safe-area-inset-bottom));display:grid;gap:6px;flex:none}
#penbar .row{justify-content:center;gap:4px;flex-wrap:wrap}#penbar button{font-size:15px;font-weight:500;padding:0 12px}
#penbar .pc0,#penbar .pw0{width:40px;min-width:40px;padding:0}#penbar .pc0 i{width:24px;height:24px;border-radius:50%;border:2px solid #fff}
#penbar .pw0 i{width:22px;border-radius:9px;background:currentColor}
#penhint{justify-content:space-between!important;flex-wrap:nowrap!important;font-size:14px;color:var(--sub);line-height:1.4;word-break:keep-all}#penhint button{flex:none}#penhint span{flex:1}
#penhint{min-height:44px}@media(min-width:760px){#penbar{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 16px}#penbar .row{flex-wrap:nowrap}#penhint{width:100%;min-height:32px;justify-content:center!important;gap:12px!important}#penhint span{flex:0 1 auto}}
.sgn{position:absolute;border:2px dashed #1747c9;pointer-events:auto;cursor:move;background:#1747c914}.sgn svg{width:100%;height:100%;display:block;overflow:visible}.sgn i{position:absolute;right:-20px;bottom:-20px;width:40px;height:40px;cursor:nwse-resize;display:grid;place-items:center}.sgn i::after{content:"";width:18px;height:18px;border-radius:50%;background:#1747c9;border:2px solid #fff}
#sgpad{display:block;width:100%;aspect-ratio:2/1;background:#fff;border-radius:12px;margin-top:12px;touch-action:none;cursor:crosshair}#sgpad path{fill:none;stroke-linecap:round;stroke-linejoin:round}
#pensave .cline{display:flex;gap:8px;margin-top:12px;font-size:15px;line-height:1.5}#pensave .cline small{display:block;color:var(--sub);font-size:14px}#pensave #pswarn{margin-top:12px;color:var(--pink);font-weight:600}#psmsg{margin-top:12px;min-height:1.6em}
.two{display:flex;gap:8px}`}));
  const open=btn(T('필기','Write'),()=>on?exit():enter(),{id:'pen',hidden:true,ariaPressed:'false'});$('read').before(open);
  const cb=COLORS.map(([c,t],i)=>{const b=btn('',()=>{color=i;tool='pen';keepSet();bar()},{className:'pc0',title:t,ariaLabel:t}),x=el('i');x.style.background=c;b.append(x);return b});
  const wb=WIDTHS.map(([w,t],i)=>{const b=btn('',()=>{width=i;tool='pen';keepSet();bar()},{className:'pw0',title:t,ariaLabel:t}),x=el('i');x.style.height=[2,4,8][i]+'px';b.append(x);return b});
  const er=btn(T('지우개','Eraser'),()=>{tool=tool==='erase'?'pen':'erase';bar()},{id:'perase'}),ub=btn('↶',()=>back(),{id:'pundo',title:T('실행 취소','Undo'),ariaLabel:T('실행 취소','Undo')}),rb=btn('↷',()=>forth(),{id:'predo',title:T('다시 실행','Redo'),ariaLabel:T('다시 실행','Redo')});
  const sb=btn(T('서명','Sign'),()=>pad(),{id:'psign'}),save=btn(T('저장','Save'),()=>askSave(),{id:'psave',className:'pick'}),cl=btn(T('닫기','Close'),()=>exit(),{id:'pclose'});
  const ab=btn(T('쪽 더하기','Add page'),()=>addPage(),{id:'paddp',hidden:true});
  const ht=el('span',{role:'status'}),hb=btn('',()=>hintDo?.(),{id:'phintb'}),hc=btn(T('취소','Cancel'),()=>dropSign(),{id:'psno'}),hint=el('div',{className:'row',id:'penhint'},ht,hc,hb);let hintDo=null;
  const box=el('div',{id:'penbar',hidden:true,role:'toolbar',ariaLabel:T('필기 도구','Writing tools')},hint,el('div',{className:'row'},...cb,...wb,er),el('div',{className:'row'},ub,rb,sb,ab,save,cl));main.after(box);
  function bar(){
    cb.forEach((b,i)=>b.setAttribute('aria-pressed',tool==='pen'&&i===color));wb.forEach((b,i)=>b.setAttribute('aria-pressed',tool==='pen'&&i===width));er.setAttribute('aria-pressed',tool==='erase');
    sb.hidden=!!book;ab.hidden=!book;ub.disabled=!undo.length;rb.disabled=!redo.length;save.disabled=!ink.length;
    for(const b of[...cb,...wb,er,sb])b.disabled=!!sign;if(sign)ub.disabled=rb.disabled=save.disabled=true;
    document.body.classList.toggle('erasing',on&&tool==='erase');document.body.classList.toggle('placing',on&&!!sign);
    let t='',b='';hintDo=null;hc.hidden=!sign;hb.className='';
    if(sign){t=T('끌어서 옮기고 모서리 점으로 크기를 바꾸십시오.','Drag to move. Drag the corner dot to resize.');b=T('놓기','Place');hintDo=putSign;hb.className='pick'}
    else if(tool==='erase'){t=T('지울 획에 대십시오. 획이 통째로 지워집니다.','Touch a stroke to remove the whole stroke.');if(ink.length){b=T('모두 지우기','Clear all');hintDo=()=>{commit([],ink.slice());tool='pen';bar()}}}
    else if(finger!==null){t=finger?T('손가락과 펜으로 씁니다. 두 손가락으로 옮깁니다.','Fingers and pen write. Move with two fingers.'):T('펜으로 쓰고 손가락으로 옮깁니다.','The pen writes. Fingers move the page.');b=finger?T('손가락은 이동만','Fingers only move'):T('손가락으로도 쓰기','Write with fingers too');hintDo=()=>{finger=!finger;bar()}}
    else if(matchMedia('(hover:hover) and (pointer:fine)').matches)t=T('마우스로 쓰고 휠로 옮깁니다. Ctrl+휠로 확대합니다.','Write with the mouse. Scroll with the wheel, zoom with Ctrl+wheel.');
    else t=T('한 손가락으로 쓰고, 두 손가락으로 옮기고 확대합니다.','Write with one finger. Move and zoom with two.');
    ht.textContent=t;hb.textContent=b;hb.hidden=!b;
  }

  // ---------- 쪽 위의 그림판. app.js가 쪽을 지우고 다시 그리므로 그때마다 다시 붙인다 ----------
  // v.sw, v.sh: 쪽의 크기(pt). 한글과 Word의 쪽은 내용에 따라 길어질 수 있어 화면의 높이로 잰다
  function sheet(v){
    if(!v.pk){v.pk=el('div',{className:'pk'});v.pk.append(v.ps=sv('svg',{preserveAspectRatio:'none'}));v.pd=true}
    if(v.pk.parentNode!==v.box)v.box.append(v.pk);
    if(isPdf()){v.sw=v.vp.width;v.sh=v.vp.height}else{const q=v.box.getBoundingClientRect();v.sw=v.W/PX;if(q.width)v.sh=q.height/q.width*v.w/PX;v.sh||=v.h/PX}
    const b=`0 0 ${v.sw} ${v.sh}`;if(v.pb!==b)v.ps.setAttribute('viewBox',v.pb=b);return v;
  }
  const shape=s=>sv('path',{d:path(s.p),stroke:s.c,'stroke-width':s.w,'data-i':s.i});
  function refresh(n){ // n: 그 쪽만 다시 그린다. 없으면 붙어 있는지만 살핀다
    if(!can1()||M.mode==='read')return;const has=new Set(ink.map(s=>s.n));
    for(const v of M.V){if(!v.pk&&!has.has(v.n))continue;sheet(v);if(v.pd||v.n===n||n===0){v.pd=false;v.ps.replaceChildren(...ink.filter(s=>s.n===v.n).map(shape))}}
    if(sign&&!sign.v.box.isConnected){const v=M.V.find(v=>v.n===sign.v.n);if(v){sign.v=sheet(v);v.pk.append(sign.box)}}
  }
  new MutationObserver(l=>{if(l.some(r=>r.target===pages||r.target.classList?.contains('pg'))){if(M.D?.kind==='docx'&&keyOf()!==key)doc();else refresh()}}).observe(pages,{childList:true,subtree:true});

  // ---------- 고치기와 되돌리기. 고칠 때마다 곧바로 보관한다 ----------
  let wq=Promise.resolve(),warned=false;
  function store(){const k=key,v=ink.length?book?{v:1,t:Date.now(),name:book.name,ink:ink.slice(),book:{paper:book.paper,wide:book.wide,pages:book.pages}}:{v:1,t:Date.now(),name:window.moaMark.file?.name||'',ink:ink.slice()}:null;
    wq=wq.catch(()=>{}).then(()=>putInk(k,v)).then(()=>{box.dataset.saved=v?ink.length:0},e=>{console.error(e);if(!warned){warned=true;say(T('이 브라우저가 저장을 막고 있어 필기가 앱에 남지 않습니다. 닫기 전에 "저장"으로 파일을 만드십시오.','This browser blocks storage, so your writing is not kept. Use Save before you close.'))}})}
  function apply(add,del){const d=new Set(del.map(s=>s.i)),ns=new Set([...add,...del].map(s=>s.n));ink=ink.filter(s=>!d.has(s.i)).concat(add);ns.forEach(n=>refresh(n));store();bar()}
  function commit(add,del){if(!add.length&&!del.length)return;undo.push([add,del]);if(undo.length>300)undo.shift();redo=[];apply(add,del)}
  function back(){const o=undo.pop();if(!o)return;redo.push(o);apply(o[1],o[0])}
  function forth(){const o=redo.pop();if(!o)return;undo.push(o);apply(o[0],o[1])}
  const id=()=>Date.now().toString(36)+(seq++).toString(36);

  // ---------- 쓰기 ----------
  let act=null,pan=null,fling=0,multi=false,penAt=-1e9,penOn=false;const fingers=new Set;
  const where=(x,y)=>{const b=document.elementFromPoint(x,y)?.closest?.('.pg');return b&&M.V[b.dataset.i]?.box===b?sheet(M.V[b.dataset.i]):null};
  const spot=(v,x,y)=>{const r=v.pk.getBoundingClientRect(),W=v.sw,H=v.sh;return[r2(Math.max(0,Math.min(W,(x-r.left)/r.width*W))),r2(Math.max(0,Math.min(H,(y-r.top)/r.height*H)))]};
  const scale=v=>v.sw/v.pk.getBoundingClientRect().width; // 화면 1px이 몇 pt인가
  function begin(e){
    const v=where(e.clientX,e.clientY);if(!v)return;const er=tool==='erase'||e.pointerType==='pen'&&!!(e.buttons&34); // 펜의 단추를 누르거나 뒤쪽으로 쓰면 지운다
    const[x,y]=spot(v,e.clientX,e.clientY);
    if(er){act={id:e.pointerId,v,t:e.pointerType,er:new Set};rub(e);return}
    const s={i:id(),n:v.n,c:COLORS[color][0],w:WIDTHS[width][0],p:[x,y]},L=M.V.filter(q=>q.n===v.n&&q.pk).map(q=>{const e=shape(s);q.ps.append(e);return e});
    act={id:e.pointerId,v,t:e.pointerType,s,L,k:scale(v)};
  }
  function rub(e){const v=act.v,tol=10*scale(v);for(const q of more(e)){const[x,y]=spot(v,q.clientX,q.clientY);for(const s of ink)if(s.n===v.n&&!act.er.has(s.i)&&near(s,x,y,tol))for(const z of s.g?ink.filter(z=>z.g===s.g):[s]){act.er.add(z.i);for(const q of M.V)q.ps?.querySelector(`[data-i="${z.i}"]`)?.setAttribute('opacity','.12')}}}
  const more=e=>{const l=e.getCoalescedEvents?.();return l?.length?l:[e]};
  function trace(e){
    if(act.er)return rub(e);const p=act.s.p;
    for(const q of more(e)){const[x,y]=spot(act.v,q.clientX,q.clientY),n=p.length;if(Math.hypot(x-p[n-2],y-p[n-1])>=Math.max(.25,act.k*1.2))p.push(x,y)}
    const d=path(p);act.L.forEach(l=>l.setAttribute('d',d));
  }
  function end(ok){
    const a=act;if(!a)return;act=null;
    if(a.er){const del=ink.filter(s=>a.er.has(s.i));if(ok)commit([],del);else refresh(a.v.n);return}
    a.L.forEach(l=>l.remove());if(ok)commit([a.s],[]);
  }
  const inMain=e=>on&&main.contains(e.target),stop=e=>{e.stopImmediatePropagation();if(e.cancelable)e.preventDefault()};
  const glide=()=>{cancelAnimationFrame(fling);const g=pan;pan=null;if(!g||performance.now()-g.t>60)return;let{vx,vy}=g,l=performance.now();const f=t=>{const d=Math.min(40,t-l);l=t;main.scrollLeft-=vx*d;main.scrollTop-=vy*d;const k=Math.exp(-d/320);vx*=k;vy*=k;if(Math.hypot(vx,vy)>.03)fling=requestAnimationFrame(f)};fling=requestAnimationFrame(f)};
  const O={capture:true,passive:false};
  addEventListener('pointerdown',e=>{
    if(!inMain(e))return;stop(e);cancelAnimationFrame(fling);const ty=e.pointerType,now=performance.now();
    if(ty==='touch'){
      fingers.add(e.pointerId);if(penOn||now-penAt<350)return; // 펜을 쥔 손바닥
      if(fingers.size>1){multi=true;if(act?.t==='touch')end(false);pan=null;sgDrag=null;return} // 두 손가락: 첫 손가락이 남긴 획을 지운다. 옮기고 확대하는 일은 app.js가 한다
      if(multi)return;
    }else if(ty==='pen'){penOn=true;penAt=now;if(act?.t==='touch')end(false);pan=null;if(finger===null){finger=false;bar()}}
    else if(e.button)return;
    if(act||pan||sgDrag)return;
    if(sign){const b=e.target.closest('.sgn');if(b){sgDrag={id:e.pointerId,x:e.clientX,y:e.clientY,size:e.target.localName==='i',o:{...sign.r}};return}}
    if(sign||ty==='touch'&&finger===false){if(ty!=='mouse')pan={id:e.pointerId,x:e.clientX,y:e.clientY,t:now,vx:0,vy:0};return}
    begin(e);
  },O);
  addEventListener('pointermove',e=>{
    if(!on)return;if(e.pointerType==='pen')penAt=performance.now();
    if(sgDrag?.id===e.pointerId){stop(e);return moveSign(e)}
    if(act?.id===e.pointerId){stop(e);return trace(e)}
    if(pan?.id===e.pointerId){stop(e);const t=performance.now(),dx=e.clientX-pan.x,dy=e.clientY-pan.y,d=Math.max(1,t-pan.t);main.scrollLeft-=dx;main.scrollTop-=dy;Object.assign(pan,{x:e.clientX,y:e.clientY,t,vx:pan.vx*.4+dx/d*.6,vy:pan.vy*.4+dy/d*.6});return}
    if(inMain(e))e.stopImmediatePropagation();
  },O);
  const up=ok=>e=>{
    fingers.delete(e.pointerId);if(!fingers.size)multi=false;if(e.pointerType==='pen'){penOn=false;penAt=performance.now()}if(!on)return;
    if(sgDrag?.id===e.pointerId)sgDrag=null;else if(act?.id===e.pointerId){if(ok)trace(e);end(ok||act?.t==='pen'&&act.s?.p.length>4)}else if(pan?.id===e.pointerId)glide();
    if(inMain(e))e.stopImmediatePropagation();
  };
  addEventListener('pointerup',up(true),O);addEventListener('pointercancel',up(false),O);
  for(const t of['touchstart','touchmove'])addEventListener(t,e=>{if(!inMain(e))return;if(penOn||performance.now()-penAt<350&&finger!==true||e.touches.length<2||act)stop(e)},O);
  for(const t of['click','dblclick','contextmenu','dragstart','selectstart'])addEventListener(t,e=>{if(inMain(e))stop(e)},O);
  addEventListener('pagehide',()=>{if(act?.s)end(true)});
  addEventListener('keydown',e=>{
    if(!on||document.querySelector('dialog[open]')||e.target.closest?.('input,textarea,select'))return;
    const z=e.key.toLowerCase();if((e.ctrlKey||e.metaKey)&&z==='z'&&!sign){e.preventDefault();e.shiftKey?forth():back()}else if((e.ctrlKey||e.metaKey)&&z==='y'&&!sign){e.preventDefault();forth()}else if(e.key==='Escape'&&sign)dropSign();
  });

  // ---------- 들어가고 나오기 ----------
  async function enter(){
    if(!can1()||on)return;const k=key;
    const p=isPdf()?await M.D.pdf.getPermissions().catch(()=>null):null;await ready;if(k!==key||!can1())return;
    can={edit:!p||p.includes(PERM.edit),note:!p||p.includes(PERM.note),pick:!p};
    if(!can.edit&&!can.note)return say(T('만든 사람이 편집을 막아 둔 PDF라 필기를 넣을 수 없습니다.','The author of this PDF has blocked changes, so you cannot write on it.'));
    if(M.mode==='read')await M.setMode('page');M.calm();if(k!==key)return;
    M.phone().catch(()=>{}); // 저장할 길을 미리 알아 둔다. 처음 저장할 때 기다리지 않게 한다
    on=true;tool='pen';open.setAttribute('aria-pressed','true');document.body.classList.add('penning');box.hidden=false;getSelection()?.removeAllRanges();bar();refresh();
  }
  let can={edit:true,note:true};
  // stay: 다른 문서로 넘어가는 중이다. 필기장은 닫으면 첫 화면으로 간다
  function exit(stay){if(!on)return;end(false);dropSign();pan=null;on=false;fingers.clear();multi=penOn=false;open.setAttribute('aria-pressed','false');document.body.classList.remove('penning','erasing','placing');box.hidden=true;if(book){if(!stay)$('home').click();return}if(ink.length&&can1()&&!stay)say(T('필기는 이 앱에만 남아 있습니다. 다른 앱에서 보려면 "필기" 안의 "저장"으로 새 PDF를 만드십시오.','Your writing is kept only in this app. To see it elsewhere, make a new PDF with Save under Write.'),true)}
  addEventListener('moapenclose',()=>sign?dropSign():exit());
  function doc(){
    const k=keyOf();open.hidden=!k;if(k===key&&k&&ink.length)return refresh(0);
    exit(true);if(!k.startsWith('book:'))book=null;key=k;ink=[];undo=[];redo=[];if(!k)return;const j=++loadJob;
    ready=wq.catch(()=>{}).then(()=>getInk(k)).then(v=>{if(j!==loadJob||!v?.ink?.length)return;ink=v.ink;refresh(0);bar();if(!book)setTimeout(()=>{if(key===k)say(T(`필기 ${ink.length}획을 불러왔습니다.`,`Restored ${ink.length} strokes.`),'brief')},120)}).catch(e=>console.error(e));
  }
  addEventListener('moadoc',doc);doc();

  // ---------- 서명 ----------
  let sign=null,sgDrag=null,ps=[],pa=null;
  const pv=sv('svg',{id:'sgpad',viewBox:'0 0 400 200',role:'img','aria-label':T('서명 쓰는 칸','Signature area')}),pmsg=el('p',{role:'status'});
  const pd=el('dialog',{id:'sgdlg'},el('h2',{textContent:T('서명 쓰기','Write your signature')}),el('p',{textContent:T('아래 흰 칸에 쓰고 "문서에 넣기"를 누르십시오.','Write in the white area, then press "Put on page".')}),pv,
    el('div',{className:'two'},btn(T('다시 쓰기','Start over'),()=>{ps=[];pv.replaceChildren();pmsg.textContent=''},{id:'sgre'}),btn(T('문서에 넣기','Put on page'),()=>place(),{id:'sgok',className:'pick'})),pmsg,
    el('p',{style:'margin-top:12px',textContent:T('서명 그림을 넣는 기능입니다. 본인 확인이나 위변조 검증은 하지 않습니다. 서명을 따로 모아 두지 않지만, 넣은 서명은 이 문서의 필기와 함께 이 브라우저에 남습니다.','This adds a picture of your signature. It does not verify identity or detect tampering. Signatures are not collected separately, but one you place stays in this browser with this document’s writing.')}),btn(T('닫기','Close'),()=>pd.close(),{id:'sgx'}));document.body.append(pd);
  pd.addEventListener('close',()=>{ps=[];pa=null;pv.replaceChildren()});
  function pad(){ps=[];pv.replaceChildren();pmsg.textContent='';pd.showModal()}
  const pp=e=>{const r=pv.getBoundingClientRect();return[r2((e.clientX-r.left)/r.width*400),r2((e.clientY-r.top)/r.height*200)]};
  pv.addEventListener('pointerdown',e=>{if(pa||e.button>0&&e.pointerType==='mouse')return;e.preventDefault();pmsg.textContent='';try{pv.setPointerCapture(e.pointerId)}catch{}const s={p:pp(e),w:4},l=sv('path',{d:path(s.p),stroke:COLORS[color][0],'stroke-width':4});pv.append(l);pa={id:e.pointerId,s,l}});
  pv.addEventListener('pointermove',e=>{if(pa?.id!==e.pointerId)return;for(const q of more(e)){const[x,y]=pp(q),p=pa.s.p;if(Math.hypot(x-p.at(-2),y-p.at(-1))>1)p.push(x,y)}pa.l.setAttribute('d',path(pa.s.p))});
  for(const t of['pointerup','pointercancel'])pv.addEventListener(t,e=>{if(pa?.id===e.pointerId){ps.push(pa.s);pa=null}});
  for(const t of['touchstart','touchmove'])pv.addEventListener(t,e=>e.preventDefault(),{passive:false});
  function place(){
    if(!ps.length){pmsg.textContent=T('먼저 서명을 쓰십시오.','Write your signature first.');return}
    const X=ps.flatMap(s=>s.p.filter((_,i)=>!(i%2))),Y=ps.flatMap(s=>s.p.filter((_,i)=>i%2)),m=4,x0=Math.min(...X)-m,y0=Math.min(...Y)-m,w=Math.max(...X)+m-x0,h=Math.max(...Y)+m-y0;
    const S=ps.map(s=>({w:s.w,p:s.p.map((q,i)=>q-(i%2?y0:x0))})),c=COLORS[color][0];pd.close();
    // 지금 보이는 부분의 한가운데에 놓는다
    const r=main.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let v=where(cx,cy);
    if(!v){let b=1e9;for(const q of M.V){const z=q.box.getBoundingClientRect(),d=Math.max(z.top-cy,cy-z.bottom,0);if(d<b){b=d;v=q}}if(!v)return;sheet(v)}
    const k=v.pk.getBoundingClientRect(),W=v.sw,H=v.sh,u=W/k.width,big=Math.min(W*.3,r.width*u*.45,H*.25*w/h),sw=Math.max(12,big),sh=sw*h/w,at=spot(v,cx,cy);
    const bx=el('div',{className:'sgn'}),g=sv('svg',{viewBox:`0 0 ${w} ${h}`});g.append(...S.map(s=>sv('path',{d:path(s.p),stroke:c,'stroke-width':s.w})));bx.append(g,el('i'));v.pk.append(bx);
    sign={v,box:bx,S,c,w,h,r:{x:at[0]-sw/2,y:at[1]-sh/2,w:sw}};lay();bar();
  }
  function lay(){const{v,r,w,h,box:b}=sign,W=v.sw,H=v.sh;r.w=Math.max(12,Math.min(r.w,W,H*w/h));const rh=r.w*h/w;r.x=Math.max(0,Math.min(W-r.w,r.x));r.y=Math.max(0,Math.min(H-rh,r.y));b.style.cssText=`left:${r.x/W*100}%;top:${r.y/H*100}%;width:${r.w/W*100}%;height:${rh/H*100}%`}
  function moveSign(e){const k=scale(sign.v),dx=(e.clientX-sgDrag.x)*k,dy=(e.clientY-sgDrag.y)*k,o=sgDrag.o;if(sgDrag.size){const q=sign.w/sign.h;sign.r.w=Math.min(o.w+Math.max(dx,dy*q),sign.v.sw-o.x,(sign.v.sh-o.y)*q)}else{sign.r.x=o.x+dx;sign.r.y=o.y+dy}lay()}
  function dropSign(){if(!sign)return;sign.box.remove();sign=sgDrag=null;bar()}
  function putSign(){if(!sign)return;const{v,S,c,w,r}=sign,k=r.w/w,g=id();const add=S.map(s=>({i:id(),n:v.n,c,w:r2(Math.max(.3,s.w*k)),g,p:s.p.map((q,i)=>r2((i%2?r.y:r.x)+q*k))}));dropSign();commit(add,[])}

  // ---------- 새 PDF로 저장 ----------
  const rad=(v,t,s,g='pmode')=>el('label',{className:'cline'},el('input',{type:'radio',name:g,value:v}),el('span',{},t,el('small',{textContent:s})));
  const warn=el('p',{id:'pswarn'}),smsg=el('p',{id:'psmsg',role:'status'}),go=btn(T('PDF 만들기','Make PDF'),()=>make(),{id:'psgo',className:'pick'});
  const which=el('div',{id:'pswhich',style:'border-top:1px solid var(--line);margin-top:14px'},rad('all',T('모든 쪽','All pages'),'','ppage'),rad('ink',T('필기한 쪽만','Only pages with writing'),'','ppage'),rad('png',T('지금 보는 쪽을 그림으로','This page as a picture'),T('PNG 그림 한 장입니다. 카카오톡으로 보낼 때 알맞습니다.','One PNG picture, easy to send in a chat.'),'ppage')),WB=[...which.querySelectorAll('small')];
  const how=el('div',{},
    rad('flat',T('쪽에 합치기 (서명·제출용)','Merge into the page (signing, submitting)'),T('다른 앱에서 필기만 골라 지우기 어렵습니다.','Other apps cannot easily pick out and delete the writing.')),
    rad('note',T('주석으로 넣기 (교정용)','Add as annotations (reviewing)'),T('주석을 다루는 다른 PDF 앱에서 옮기거나 지울 수 있습니다.','PDF apps that edit annotations can move or delete it.'))),note=el('p',{id:'psnote',style:'margin-top:12px',hidden:true,textContent:T('쪽을 그림으로 굳혀 그 위에 필기를 넣습니다. 만든 PDF에서는 글자를 검색하거나 복사할 수 없습니다. 한컴 한글이나 Word에서 보던 것과 줄이나 쪽이 다를 수 있으니, 보내기 전에 열어 확인하십시오.','Each page is turned into a picture with your writing on top. Text in the new PDF cannot be searched or copied. Lines and pages may differ from Hancom Office or Word, so open the file and check it before you send it.')});
  const sd=el('dialog',{id:'pensave'},el('h2',{textContent:T('필기를 넣은 PDF','PDF with your writing')}),el('p',{textContent:T('원본은 그대로 두고 새 파일을 만듭니다.','Your original stays as it is. A new file is made.')}),how,which,note,warn,go,smsg,btn(T('닫기','Close'),()=>sd.close(),{id:'psx'}));document.body.append(sd);
  const has=(b,t)=>{const k=[...t].map(c=>c.charCodeAt(0));let i=-1;while((i=b.indexOf(k[0],i+1))>=0){let j=1;while(j<k.length&&b[i+j]===k[j])j++;if(j===k.length)return true}return false};
  // 파일로 저장하면 중간 결과를 지운다
  let pressed=false;addEventListener('moasaved',()=>{if(pressed){pressed=false;pclear().then(showJob).catch(e=>console.error(e))}});
  // 첫 화면: 만들다 만 PDF
  const jt=el('p',{style:'margin:0 0 8px'}),jg=btn(T('이어서 만들기','Continue'),()=>goOn(),{id:'jobgo',className:'pick'}),jx=btn(T('버리기','Discard'),()=>pclear().then(showJob).catch(e=>console.error(e)),{id:'jobno'}),jb=el('section',{id:'jobbox',hidden:true},el('h2',{textContent:T('만들던 PDF','Unfinished PDF')}),jt,el('div',{className:'two',style:'justify-content:center'},jg,jx));$('nbox').before(jb);
  async function showJob(){const o=await pget('job').catch(()=>null);jb.hidden=!o;if(o)jt.textContent=o.done<o.total?T(`${o.name} · ${o.total}쪽 가운데 ${o.done}쪽까지 만들었습니다.`,`${o.name} · ${o.done} of ${o.total} pages done.`):T(`${o.name} · 쪽을 모두 만들었습니다. 파일로 저장하면 끝납니다.`,`${o.name} · All pages are done. Save the file to finish.`)}
  async function goOn(){
    const o=await pget('job').catch(()=>null),F=o&&(o.file?{b:o.file,m:o.m}:await pget('file').catch(()=>null));if(!F)return pclear().then(showJob).catch(()=>{});jg.disabled=true;
    try{await window.openFiles([new File([F.b],o.name,{type:F.b.type,lastModified:F.m||Date.now()})]);
      for(let i=0;i<100&&!(key&&key.split('#')[0]===o.key.split('#')[0]);i++)await new Promise(r=>setTimeout(r,50));
      if(o.key.endsWith('#chg')&&key!==o.key){$('chg').click();for(let i=0;i<100&&key!==o.key;i++)await new Promise(r=>setTimeout(r,50))}
      if(key!==o.key)throw Error('job');await ready;if(!ink.length)return say(T('이 문서의 필기가 없어 이어서 만들 수 없습니다.','There is no writing on this document, so it cannot be continued.'));
      await enter();await askSave();if(o.only)sd.querySelector('[value=ink]').checked=true;make();
    }catch(e){console.error(e);say(T('이어서 만들지 못했습니다. 문서를 다시 열고 "필기"에서 저장하십시오.','Could not continue. Open the document again and save from Write.'))}finally{jg.disabled=false}
  }
  addEventListener('moadoc',()=>setTimeout(()=>{if(!M.D)showJob()}));setTimeout(showJob);
  async function askSave(){
    const k=key,f=window.moaMark.file;let signed=false;if(isPdf())try{signed=has(new Uint8Array(await f.arrayBuffer()),'/ByteRange')}catch(e){console.error(e)}if(k!==key)return;
    how.hidden=!isPdf();note.hidden=isPdf();if(!isPdf())can={edit:true,note:false,pick:true};
    const R=Object.fromEntries([...sd.querySelectorAll('input')].map(x=>[x.value,x]));R.flat.disabled=!can.edit;R.note.disabled=!can.note;(can.edit?R.flat:R.note).checked=true;R.all.checked=true;
    const nk=new Set(ink.map(s=>s.n)).size,N=M.P.length;WB[0].textContent=T(`${N}쪽`,`${N} pages`);WB[1].textContent=T(`${nk}쪽. 빨리 만들어지고 파일이 작습니다.`,`${nk} ${nk>1?'pages':'page'}. Faster, and the file is smaller.`);R.png.closest('label').hidden=!book;R.ink.closest('label').hidden=nk>=N;which.hidden=!book&&nk>=N;sd.querySelector('h2').textContent=book?T('필기 저장','Save writing'):T('필기를 넣은 PDF','PDF with your writing');sd.querySelector('h2+p').textContent=book?T('필기는 앱에 그대로 두고 새 파일을 만듭니다.','Your writing stays in the app. A new file is made.'):T('원본은 그대로 두고 새 파일을 만듭니다.','Your original stays as it is. A new file is made.');go.textContent=book?T('만들기','Make'):T('PDF 만들기','Make PDF');if(book)how.hidden=true;R.ink.disabled=isPdf()&&!can.pick;
    warn.textContent=(signed?T('전자서명된 PDF입니다. 필기를 넣은 새 파일에서는 기존 전자서명이 유효하지 않다고 나올 수 있습니다. ','This PDF is digitally signed. The new file may show the existing signature as invalid. '):'')+(!can.edit?T('만든 사람이 내용 수정을 막아 두어 주석으로만 넣을 수 있습니다.','The author blocked content changes, so only annotations are possible.'):'');warn.hidden=!warn.textContent;smsg.textContent='';go.disabled=false;sd.showModal();
  }
  async function makeBook(){
    go.disabled=true;smsg.textContent=T('만드는 중…','Working…');const b={...book},k=key,L=ink.slice(),w=sd.querySelector('[name=ppage]:checked').value;
    try{
      if(w==='png'){const n=M.here(),o=await bookPng(b,n,L);if(k!==key||!sd.open)return;sd.close();return void await window.moaMark.offer({blob:o,ext:'png'},b.name+(b.pages>1?`_${n}`:''),T(`${n}쪽을 그림으로 만들었습니다. 필기는 앱에 그대로 있습니다.`,`Page ${n} as a picture. Your writing stays in the app.`))}
      const N=w==='ink'?[...new Set(L.map(s=>s.n))].sort((a,c)=>a-c):Array.from({length:b.pages},(_,i)=>i+1),o=bookPdf(b,b.name,N,L);await check(new Uint8Array(await o.arrayBuffer()),N.length,L.map(s=>({...s,n:N.indexOf(s.n)+1})));
      if(k!==key||!sd.open)return;sd.close();await window.moaMark.offer({blob:o,ext:'pdf'},b.name,T(`${N.length}쪽, 필기 ${L.length}획이 보이는 것을 확인했습니다. 필기는 앱에 그대로 있습니다.`,`${N.length} page${N.length>1?'s':''}. Checked that all ${L.length} strokes show. Your writing stays in the app.`));
    }catch(e){console.error(e);smsg.textContent=T('파일을 만들지 못했습니다. 필기는 앱에 그대로 남아 있습니다.','Could not make the file. Your writing is still in the app.')}finally{go.disabled=false}
  }
  async function make(){
    if(book)return makeBook();
    go.disabled=true;smsg.textContent=T('만드는 중…','Working…');pressed=false;const stay=moaStay.begin();const k=key,D=M.D,flat=sd.querySelector('[name=pmode]:checked').value==='flat',only=!which.hidden&&sd.querySelector('[name=ppage]:checked').value==='ink',n=ink.length;
    try{let u;if(isPdf()){const raw=new Uint8Array(await window.moaMark.file.arrayBuffer()),L=ink.slice();u=await bake(D,L,flat,raw);await check(u,D.pdf.numPages,L);if(only)u=await pick(u,L)}
      else{const o=await press(D,ink.slice(),only,(i,n)=>{smsg.textContent=T(`만드는 중… ${i}/${n}쪽${n>20?'. 다른 앱으로 옮겨 멈추더라도 다음에 이어서 만듭니다.':''}`,`Working… page ${i} of ${n}${n>20?'. If this stops while you use another app, you can continue later.':''}`);return k===key&&sd.open});if(!o)return;u=o.u;smsg.textContent=T('만든 파일을 확인하는 중…','Checking the new file…');await check(new Uint8Array(await o.test.arrayBuffer()),o.pages,o.list);pressed=true}
      if(k!==key||!sd.open)return;sd.close();const name=window.moaMark.stem(window.moaMark.file.name)+(only?T('_필기한 쪽','_written pages'):T('_필기','_written'));
      await window.moaMark.offer({blob:new Blob([u],{type:'application/pdf'}),ext:'pdf'},name,T(`필기 ${n}획이 보이는 것을 확인했습니다. 이름 끝에 "${only?'_필기한 쪽"이':'_필기"가'} 붙은 이 파일을 보내십시오. 원본은 그대로입니다.${isPdf()?'':' 보내기 전에 열어 줄과 쪽을 확인하십시오.'}`,`Checked that all ${n} strokes show. Send this file, whose name ends in "${only?'_written pages':'_written'}". Your original is unchanged.`))}
    catch(e){console.error(e);smsg.textContent=e instanceof Hidden?T(flat&&can.note?'만든 파일에서 필기가 보이지 않아 저장을 멈췄습니다. "주석으로 넣기"로 다시 만드십시오. 필기는 앱에 그대로 남아 있습니다.':'만든 파일에서 필기가 보이지 않아 저장을 멈췄습니다. 필기는 앱에 그대로 남아 있습니다.','The writing is not visible in the new file, so it was not saved. Try the other option. Your writing is still in the app.'):T(`PDF를 만들지 못했습니다. ${e?.page?e.page+'쪽에서 멈췄습니다. ':''}필기와 끝낸 쪽은 앱에 남아 있어, 다시 누르면 이어서 만듭니다. (이유: ${String(e?.why||e?.message||e?.name||e).slice(0,120)})`,`The PDF could not be made${e?.page?' (stopped at page '+e.page+')':''}. Your writing and finished pages are kept, so you can press again to continue. (Reason: ${String(e?.why||e?.message||e?.name||e).slice(0,120)})`)}
    finally{stay()}go.disabled=false;
  }
  // 필기한 쪽만 남긴다. 쪽은 PDF.js가 그대로 옮긴다
  async function pick(u,list){
    const L=await M.lib(),t=L.getDocument({data:u.slice(),isEvalSupported:false}),N=[...new Set(list.map(s=>s.n))].sort((a,b)=>a-b);
    try{const d=await t.promise,o=await d.extractPages([{document:null,includePages:N.map(n=>n-1)}]);if(!o?.length)throw Error('extract');await check(o,N.length,list.map(s=>({...s,n:N.indexOf(s.n)+1})));return o}finally{t.destroy().catch(()=>{})}
  }
  async function bake(D,list,flat,raw){
    // 머리말(%PDF-) 앞에 군더더기가 있으면 새로 적는 위치가 어긋나므로 떼고 다시 연다
    let pdf=D.pdf,task=null;const j=new TextDecoder('latin1').decode(raw.subarray(0,1024)).indexOf('%PDF-');
    if(j>0)try{const L=await M.lib();task=L.getDocument({data:raw.slice(j),isEvalSupported:false});pdf=await task.promise}catch(e){console.error(e);pdf=D.pdf}
    const st=pdf.annotationStorage,keys=[];
    try{
      for(const[j,s]of list.entries()){
        const vp=M.P[s.n-1].vp,pa=curve(s.p,(x,y)=>vp.convertToPdfPoint(x,y)),U=D.pages[s.n-1].page.userUnit||1,w=s.w/U,X=pa.points.filter((_,i)=>!(i%2)),Y=pa.points.filter((_,i)=>i%2),m=w/2+1,k='pdfjs_internal_editor_moa'+j;
        keys.push(k);st.setValue(k,{annotationType:15,color:COLORS.find(c=>c[0]===s.c)?.[2]||[17,17,17],opacity:1,thickness:w,paths:{lines:[pa.lines],points:[pa.points]},pageIndex:s.n-1,rect:[Math.min(...X)-m,Math.min(...Y)-m,Math.max(...X)+m,Math.max(...Y)+m],rotation:0,structTreeParentId:null,moaFlat:flat});
      }
      return await pdf.saveDocument();
    }finally{for(const k of keys)st.remove(k);task?.destroy().catch(()=>{})}
  }
  // 만든 파일을 다시 열어 필기한 쪽을 그려 보고, 획이 제자리에 제 색으로 보이는지 확인한다. 가려져 있으면 파일을 내주지 않는다
  // 암호가 걸린 파일은 여기서 열 수 없어 지나간다
  class Hidden extends Error{}
  async function check(u,pages,list){
    const L=await M.lib(),t=L.getDocument({data:u.slice(),isEvalSupported:false});t.onPassword=()=>{t.locked=true;t.destroy()};
    try{const d=await t.promise;if(d.numPages!==pages)throw Error('pages');
      for(const n of new Set(list.map(s=>s.n))){
        const pg=await d.getPage(n),b=pg.getViewport({scale:1}),k=Math.min(2,Math.sqrt(6e6/(b.width*b.height))),vp=pg.getViewport({scale:k}),cv=document.createElement('canvas');cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);
        await pg.render({canvas:cv,viewport:vp}).promise;const W=cv.width,H=cv.height,px=cv.getContext('2d').getImageData(0,0,W,H).data;cv.width=cv.height=0;
        const seen=s=>{const c=COLORS.find(c=>c[0]===s.c)?.[2]||[17,17,17];let hit=0,all=0;
          for(let i=0,q=Math.max(2,2*Math.ceil(s.p.length/80));i<s.p.length;i+=q){all++;const x=Math.round(s.p[i]*k),y=Math.round(s.p[i+1]*k);let best=1e9;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;const o=(Y*W+X)*4;best=Math.min(best,Math.abs(px[o]-c[0])+Math.abs(px[o+1]-c[1])+Math.abs(px[o+2]-c[2]))}if(best<200)hit++}return hit>=all*.5};
        const S=list.filter(s=>s.n===n);if(S.filter(seen).length<S.length*.6)throw new Hidden('page '+n);
      }}
    catch(e){if(!t.locked)throw e}finally{t.destroy().catch(()=>{})}
  }

  // ---------- 한글·Word: 원본 화면의 쪽을 그림으로 굳히고 필기를 선으로 얹어 PDF를 직접 만든다 ----------
  // 인쇄 창을 쓰지 않는다. 클로드에서 연 화면은 인쇄를 막고, 인쇄로 만든 파일은 앱으로 돌아오지 않는다
  // 화면의 쪽을 SVG 안에 그대로 옮겨 그림으로 연다. 밖의 주소를 부르지 못하므로 그림은 글 안에 넣는다
  // 비치는 곳이 없는 그림인가. 작게 줄여 본다
  const solid=c=>{const t=document.createElement('canvas');t.width=t.height=48;const x=t.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0,48,48);const d=x.getImageData(0,0,48,48).data;for(let i=3;i<d.length;i+=4)if(d[i]<255)return false;return true};
  async function snap(p,W,H,css,k){
    const n=p.node.cloneNode(true),A=[...p.node.querySelectorAll('img')],B=[...n.querySelectorAll('img')];n.hidden=false;
    for(const[i,a]of A.entries()){const src=a.getAttribute('src')||'';if(!src||src.startsWith('data:'))continue;if(!a.complete)await new Promise(r=>{a.addEventListener('load',r,{once:true});a.addEventListener('error',r,{once:true});setTimeout(r,5000)});const w=a.naturalWidth,h=a.naturalHeight;if(!w||!h)continue;
      // 종이에 찍힐 크기만큼만 줄여 넣는다. 원래 크기로 다시 압축하면 쪽마다 몇 초씩 걸린다
      const z=a.getBoundingClientRect(),y=pages.getBoundingClientRect().width?z.width/(M.V.find(v=>v.n===p.n)?.box.getBoundingClientRect().width||1)*W:0,q=Math.min(1,y?y*k*1.15/w:1,2400/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*q));c.height=Math.max(1,Math.round(h*q));const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(a,0,0,c.width,c.height);
      B[i].src=c.toDataURL(solid(c)?'image/jpeg':'image/png',.9);c.width=0}
    const g=getComputedStyle(pages),bx=el('div',{className:'pg fl'}),fw=el('div',{className:'full-w'},n),pgs=el('div',{id:'pages',className:pages.className},bx),st=el('style',{textContent:css+'#pages{padding:0!important;gap:0!important;zoom:1!important;min-width:0!important;background:#fff!important}.pg{box-shadow:none!important}'});
    for(const[k,v]of[['--w',W],['--W',W],['--h',H],['--x',0]])bx.style.setProperty(k,v+'px');if(p.counters)bx.style.counterSet=p.counters;
    bx.append(fw);const root=el('div',{},st,pgs);root.style.cssText=`width:${W}px;height:${H}px;overflow:hidden;background:#fff;color:#000`;for(const k of['font-family','font-size','line-height','letter-spacing','word-break','overflow-wrap'])root.style.setProperty(k,g.getPropertyValue(k));
    const x=new XMLSerializer().serializeToString(root).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,''),t=`<svg xmlns="${NS}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${x}</foreignObject></svg>`;
    // decode()는 화면이 가려지면 끝나지 않을 수 있어 load를 기다린다
    const im=new Image;await new Promise((ok,no)=>{im.onload=ok;im.onerror=()=>no(Error('snap '+p.n));im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(t.toWellFormed?.()??t)});return im;
  }
  // 그림의 y부터 h만큼(화면 px)을 k배로 그린다
  const band=(im,W,y,h,k)=>{const c=document.createElement('canvas');c.width=Math.round(W*k);c.height=Math.round(h*k);const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.setTransform(k,0,0,k,0,-y*k);x.drawImage(im,0,0);return c};
  // 만드는 도중에 휴대폰이 앱을 끌 수 있다. 끝낸 쪽을 'moapress'에 두고 다시 누르면 이어서 만든다. 한 번에 한 문서만 두고, 파일로 저장하면 지운다
  const pdb=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('moapress',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>no(o.error);o.onsuccess=()=>{try{const t=o.result.transaction('kv',mode),x=f(t.objectStore('kv'));t.oncomplete=()=>{o.result.close();ok(x?.result)};t.onerror=t.onabort=()=>{o.result.close();no(t.error||Error('abort'))}}catch(e){o.result.close();no(e)}}});
  const pget=k=>pdb('readonly',s=>s.get(k)),pput=(...L)=>pdb('readwrite',s=>{for(const[k,v]of L)s.put(v,k)}),pclear=()=>pdb('readwrite',s=>s.clear());
  const VER=2,hash=t=>{let h=5381;for(let i=0;i<t.length;i++)h=(h*33^t.charCodeAt(i))>>>0;return h.toString(36)};
  // 쪽을 그리는 데 쓰이는 규칙만 고른다. 쪽마다 앱의 모든 규칙을 다시 읽으면 느리다
  function rules(){
    const own=$('css'),o=[];for(const e of document.querySelectorAll('style')){if(own?.contains(e)){o.push(e.textContent);continue}
      let R;try{R=e.sheet.cssRules}catch{o.push(e.textContent);continue}
      for(const q of R){if(q.type===3)continue;if(q.type!==1){if(q.type===5)o.push(q.cssText);continue}
        const t=q.selectorText.replace(/::?(before|after|first-line|first-letter|marker)/g,'');let hit=true;try{hit=/^\s*(:root|\*)/.test(t)||pages.matches(t)||!!pages.querySelector(t)}catch{}if(hit)o.push(q.cssText)}}
    return o.join('\n').replace(/@import[^;]+;/g,'')}
  // JPEG으로 굳히는 일은 일꾼에게 맡겨 다음 쪽을 그리는 동안 함께 한다. 일꾼을 쓸 수 없으면 여기서 한다
  function presser(q){
    let w=null,id=0;const W=new Map();try{w=new Worker(URL.createObjectURL(new Blob([`onmessage=async({data:{i,b,q}})=>{try{const c=new OffscreenCanvas(b.width,b.height);c.getContext('2d').drawImage(b,0,0);b.close();const a=await(await c.convertToBlob({type:'image/jpeg',quality:q})).arrayBuffer();postMessage({i,a},[a])}catch(e){postMessage({i,e:String(e)})}}`],{type:'text/javascript'})));
      w.onmessage=({data:d})=>{const f=W.get(d.i);W.delete(d.i);f?.(d.a||null)};w.onerror=()=>{for(const f of W.values())f(null);W.clear();w=null}}catch{w=null}
    const here=async c=>{const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(!b)throw Error('jpeg');return b.arrayBuffer()};
    return{async one(c){let a=null;if(w)try{const b=await createImageBitmap(c),i=++id;a=await new Promise(r=>{W.set(i,r);w.postMessage({i,b,q},[b])})}catch(e){console.error(e)}a||=await here(c);c.width=0;return a},end(){w?.terminate()}};
  }
  // only: 필기한 쪽만
  async function press(D,list,only,prog){
    const inked=new Set(list.map(s=>s.n)),P=M.P.filter(p=>!only||inked.has(p.n)),many=P.length>30,k=(many?150:200)/96,css=rules(),file=window.moaMark.file,out=[],items=[],enc=presser(many?.82:.9);
    let keep=true,job={key,name:file?.name||'',total:P.length,only,done:0,t:Date.now()};
    try{const o=await pget('job');if(o?.key===key&&!o.file)job={...job,done:o.only===only?o.done:0};else{await pclear();await pput(['file',{b:new Blob([await file.arrayBuffer()],{type:file.type}),m:file.lastModified}])}await pput(['job',job])}catch(e){console.error(e);keep=false}
    // 크기는 미리 한 번에 잰다. 쪽마다 재면 긴 문서 전체를 다시 배치한다
    const G=P.map(p=>{const v=M.V.find(v=>v.n===p.n),q=v.box.getBoundingClientRect();return{p,W:p.w,H:Math.max(p.h,q.width?q.height/q.width*v.w:0),S:list.filter(s=>s.n===p.n)}}),R=new Array(G.length),run=new Set;let done=0,bad=null;
    const one=async(g,i)=>{
      const{p,W,H,S}=g,long=H/p.h>=1.12,sig=[VER,k.toFixed(3),Math.round(W),Math.round(H),long?hash(JSON.stringify(S.map(s=>[s.w,s.p]))):''].join('|');
      let c=keep?await pget('p'+p.n).catch(()=>null):null;
      if(c?.sig!==sig){let parts;
        try{parts=await shoot(p,W,H,S,k,css,long,enc)}catch(e){console.error(e);await moaStay.rest();
          try{parts=await shoot(p,W,H,S,Math.min(k,1.25),css,long,enc)}catch(e){throw Object.assign(Error(`${p.n}: ${e?.message||e}`),{page:p.n,why:e?.message||String(e)})}} // 메모리가 모자랐을 수 있어 조금 거칠게 한 번 더 한다
        c={sig,parts};if(keep)try{await pput(['p'+p.n,c])}catch(e){console.error(e);keep=false}} // 저장 공간이 모자라면 남기지 않고 계속 만든다
      R[i]=c.parts;done++;prog(done,G.length);if(keep&&done>job.done&&(done%5===0||done===G.length)){job.done=done;await pput(['job',job]).catch(()=>{})}
    };
    try{
      for(const[i,g]of G.entries()){
        if(!prog(done,G.length))return null;if(bad)break;
        const t=one(g,i).catch(e=>{bad??=e}).finally(()=>run.delete(t));run.add(t);if(run.size>=3)await Promise.race(run);await moaStay.rest();
      }
      await Promise.all(run);if(bad)throw bad;if(!prog(done,G.length))return null;
    }finally{await Promise.allSettled(run);enc.end()}
    for(const[i,{p,W,S}]of G.entries())for(const a of R[i]){
      const dx=(W-W*a.s)/2/PX,dy=a.top/PX-a.y*a.s/PX,y0=a.y/PX,y1=(a.y+a.h)/PX;
      const L=S.filter(s=>{for(let j=1;j<s.p.length;j+=2)if(s.p[j]>=y0-s.w&&s.p[j]<=y1+s.w)return true}).map(s=>({c:s.c,w:s.w*a.s,p:s.p.map((t,j)=>t*a.s+(j%2?dy:dx))}));
      if(only&&!L.length)continue;out.push({w:W/PX,h:p.h/PX,x:dx,y:a.top/PX,iw:a.iw,ih:a.ih,W:W*a.s/PX,H:a.h*a.s/PX,b:a.b,L})}
    // 확인은 필기한 쪽만 따로 묶어 한다. 큰 파일을 통째로 다시 열면 폰의 메모리가 모자랄 수 있다
    const X=out.filter(o=>o.L.length);X.forEach((o,i)=>items.push(...o.L.map(l=>({...l,n:i+1}))));const name=window.moaMark.stem(file?.name||'');
    return{u:bind(out,name),test:bind(X,name),pages:X.length,list:items};
  }
  // 쪽 하나 → [{y,h 그림으로 옮긴 부분, s 줄인 비율, top 종이 위쪽의 여백, iw, ih, b JPEG}]
  async function shoot(p,W,H,S,k,css,long,enc){
    const im=await snap(p,W,H,css,k),parts=[],count=(x,w,h,lim)=>{const q=x.getImageData(0,0,w,h).data;let d=0;for(let j=0;j<q.length;j+=4)if(q[j]+q[j+1]+q[j+2]<lim)d++;return d};
    // 눈에 보이는 글자가 넉넉히 있는데 그림이 하얗다면 잘못 그린 것이다. 보이지 않는 글자만 있거나 거의 빈 쪽은 그대로 둔다
    const some=(p.node.textContent.match(/[\p{L}\p{N}]/gu)||[]).length>=10;
    const jpeg=async(a,c)=>{a.iw=c.width;a.ih=c.height;a.b=await enc.one(c);return a};
    const empty=c=>{const t=document.createElement('canvas');t.width=Math.ceil(c.width/3);t.height=Math.ceil(c.height/3);const x=t.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0,t.width,t.height);return!count(x,t.width,t.height,720)};
    if(!long){const c=band(im,W,0,H,k);if(some&&empty(c))throw Error('blank');return[await jpeg({y:0,h:H,s:1/Math.max(1,H/p.h),top:0},c)]}
    // 내용이 종이보다 훨씬 길다: 글줄이나 필기를 가르지 않는 곳에서 여러 쪽으로 나눈다
    const q=Math.min(.5,8000/H),lo=band(im,W,0,H,q),lx=lo.getContext('2d'),lw=lo.width,lh=lo.height;if(some&&!count(lx,lw,lh,720))throw Error('blank');
    lx.setTransform(q*PX,0,0,q*PX,0,0);lx.lineCap='round';for(const s of S){lx.strokeStyle='#000';lx.lineWidth=s.w+2;lx.stroke(new Path2D(path(s.p)))}const px=lx.getImageData(0,0,lw,lh).data;
    const g=getComputedStyle(p.node),pt=parseFloat(g.paddingTop)||48,pb=parseFloat(g.paddingBottom)||48,room=Math.max(p.h*.4,p.h-pt-pb);let y=0;
    for(let c=0;c<500&&y<H-1;c++){const top=c?pt:0,max=c?room:p.h-pb;if(H-y<=max+pb){parts.push({y,h:H-y,s:1,top});break}
      let best=1e9,at=y+max;for(let r=Math.floor((y+max)*q);r>(y+max*.75)*q;r--){let d=0;for(let x=0;x<lw;x++){const o=(r*lw+x)*4;if(px[o]+px[o+1]+px[o+2]<690)d++}if(d<best){best=d;at=r/q;if(!d)break}}
      parts.push({y,h:at-y,s:1,top});y=at}
    lo.width=0;for(const a of parts)await jpeg(a,band(im,W,a.y,a.h,k));return parts;
  }
  // 쪽마다 그림 하나와 선들만 든 PDF를 적는다
  function bind(O,title){
    const te=new TextEncoder,B=[],at=[];let off=0;const f=x=>(+x).toFixed(3).replace(/\.?0+$/,''),add=x=>{const b=typeof x==='string'?te.encode(x):x;B.push(b);off+=b.byteLength??b.length},obj=(n,d,body)=>{at[n]=off;add(`${n} 0 obj\n${d}\n`);if(body){add('stream\n');add(body);add('\nendstream\n')}add('endobj\n')};
    add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));const id=i=>4+i*3;
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Count ${O.length} /Kids [${O.map((_,i)=>id(i)+' 0 R').join(' ')}] >>`);
    obj(3,`<< /Title <FEFF${[...Array(title.length)].map((_,i)=>title.charCodeAt(i).toString(16).padStart(4,'0')).join('').toUpperCase()}> /Producer (MoaReads) >>`);
    O.forEach((o,i)=>{const n=id(i),rc=`${f(o.x)} ${f(o.h-o.y-o.H)} ${f(o.W)} ${f(o.H)}`;
      const C=[`q ${f(o.W)} 0 0 ${f(o.H)} ${f(o.x)} ${f(o.h-o.y-o.H)} cm /I Do Q`];
      if(o.L.length){C.push(`q ${rc} re W n 1 J 1 j`);for(const s of o.L){const c=COLORS.find(c=>c[0]===s.c)?.[2]||[17,17,17],l=curve(s.p,(x,y)=>[x,o.h-y]).lines,d=[`${c.map(v=>f(v/255)).join(' ')} RG ${f(s.w)} w ${f(l[4])} ${f(l[5])} m`];for(let j=6;j<l.length;j+=6)d.push(isNaN(l[j])?`${f(l[j+4])} ${f(l[j+5])} l`:l.slice(j,j+6).map(f).join(' ')+' c');C.push(d.join(' ')+' S')}C.push('Q')}
      const body=te.encode(C.join('\n'));
      obj(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(o.w)} ${f(o.h)}] /Resources << /XObject << /I ${n+2} 0 R >> >> /Contents ${n+1} 0 R >>`);obj(n+1,`<< /Length ${body.length} >>`,body);
      obj(n+2,`<< /Type /XObject /Subtype /Image /Width ${o.iw} /Height ${o.ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${o.b.byteLength} >>`,o.b)});
    const x=off;add(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${at.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(B,{type:'application/pdf'});
  }

  // ---------- 필기장 ----------
  let turning=false;
  // 종이를 PDF로 만들어 연다. 쪽을 더하면 한 쪽 많은 PDF로 바꾸어 연다. 필기와 되돌리기는 그대로 이어진다
  async function showBook(b,n){
    if(turning)return;turning=true;
    try{book=b;const f=new File([bookPdf(b,tag(b),Array.from({length:b.pages},(_,i)=>i+1),[])],b.name.replace(/[\\/:*?"<>|]/g,' ')+'.pdf',{type:'application/pdf'});f.from=b.name;
      await window.openFiles([f]);if(keyOf()!=='book:'+b.id)throw Error('book');await ready;(seenKeys[b.id]??=new Set).add(M.D.key);if(M.mode!=='page')await M.setMode('page');if(!on)await enter();M.toPage(Math.min(n||ink.at(-1)?.n||1,b.pages));bar()}
    catch(e){console.error(e);say(T('필기장을 열지 못했습니다. 다시 눌러 보십시오.','Could not open the notebook. Please try again.'))}finally{turning=false}
  }
  // 쪽을 더할 때마다 지문이 달라진다. 읽던 곳의 기록(200개까지)이 필기장으로 차지 않게 닫은 뒤 지운다
  const seenKeys={};function tidy(){const K=Object.values(seenKeys).flatMap(s=>[...s]);if(!K.length)return;try{const o=JSON.parse(localStorage.getItem('pos')||'{}');for(const k of K)delete o[k];localStorage.setItem('pos',JSON.stringify(o))}catch(e){console.error(e)}for(const k in seenKeys)delete seenKeys[k]}
  // 종이는 모두 같으므로 다시 열지 않고, 첫 쪽의 종이를 하나 더 붙인 뒤 부드럽게 내려간다. 통째로 다시 열면 화면이 흔들린다
  function addPage(){if(!book||turning||act)return;if(book.pages>=200)return say(T('한 필기장은 200쪽까지입니다. 새 필기장을 만드십시오.','A notebook holds 200 pages. Please start a new one.'));book.pages++;const b=M.grow();store();bar();slide(b)}
  function slide(b){
    cancelAnimationFrame(fling);pan=null;const a=main.scrollTop,to=Math.min(main.scrollHeight-main.clientHeight,a+b.getBoundingClientRect().top-main.getBoundingClientRect().top-8),t0=performance.now(),ms=matchMedia('(prefers-reduced-motion:reduce)').matches?0:Math.min(600,280+Math.abs(to-a)*.25);if(!ms){main.scrollTop=to;return}
    const f=t=>{const x=Math.max(0,Math.min(1,(t-t0)/ms)),e=x<.5?4*x*x*x:1-(2-2*x)**3/2;main.scrollTop=a+(to-a)*e;if(x<1)fling=requestAnimationFrame(f)};fling=requestAnimationFrame(f)}
  const PO=(()=>{try{return JSON.parse(localStorage.getItem('penpaper')||'{}')}catch{return{}}})();
  const pr=(g,L,v)=>el('div',{className:'two nkr',role:'radiogroup'},...L.map(([k,t])=>{const i=el('input',{type:'radio',name:g,value:k});i.checked=k===v;return el('label',{},i,t)}));
  const nd=el('dialog',{id:'newdlg'},el('h2',{textContent:T('새로 쓰기','Start something new')}),btn(T('글','Text'),()=>{nd.close();plainNote=true;$('newnote').click()},{id:'ntext'}),el('h3',{textContent:T('필기·스케치','Handwriting and sketches')}),
    pr('npaper',PAPERS,PAPERS.some(p=>p[0]===PO.paper)?PO.paper:'line'),pr('nwide',[['0',T('세로','Portrait')],['1',T('가로','Landscape')]],PO.wide?'1':'0'),
    btn(T('필기장 열기','Open a notebook'),()=>{const g=n=>nd.querySelector(`[name=${n}]:checked`).value,paper=g('npaper'),wide=g('nwide')==='1',d=new Date;try{localStorage.setItem('penpaper',JSON.stringify({paper,wide}))}catch{}nd.close();
      showBook({id:id(),name:T('필기 ','Notes ')+d.toLocaleString(en?'en-US':'ko-KR',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).replace(/:/g,'.'),paper,wide,pages:1},1)},{id:'nbook',className:'pick'}),btn(T('닫기','Close'),()=>nd.close(),{id:'nx'}));document.body.append(nd);
  document.head.append(el('style',{textContent:`#newdlg h3{font-size:15px;color:var(--sub);margin:18px 0 0}.nkr label{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;min-height:48px;margin-top:8px;border:1px solid var(--line);border-radius:var(--r);font-size:15px;cursor:pointer}.nkr label:has(:checked){border-color:var(--sky);color:var(--sky);font-weight:600}
#kbox{width:100%;text-align:left}#kbox .dgo{display:flex!important;gap:12px;align-items:center}#kbox .dgo svg{flex:none;width:34px;height:48px;background:#fff;border-radius:3px}#kbox .dgo svg path{fill:none;stroke-linecap:round}#kbox .dgo div{min-width:0}#kbox .dx{padding:0 10px}
#bkname{display:block;box-sizing:border-box;width:100%;min-height:48px;margin-top:12px;padding:0 12px;font:inherit;border:1px solid var(--line);border-radius:var(--r);background:var(--bg);color:var(--ink)}`}));
  let plainNote=false;$('newnote').textContent=T('새 글·필기 쓰기','New text or handwriting');
  addEventListener('click',e=>{if(!e.target.closest?.('#newnote'))return;if(plainNote){plainNote=false;return}stop(e);nd.showModal()},O);
  const ni=el('input',{id:'bkname',type:'text',maxLength:80,ariaLabel:T('이름','Name'),autocomplete:'off'}),nmk=async()=>{const t=ni.value.trim(),k=rd.dataset.k;if(!t)return;rd.close();try{await wq.catch(()=>{});const v=await getInk(k);if(v)await putInk(k,{...v,name:t})}catch(e){console.error(e);say(T('이름을 바꾸지 못했습니다.','Could not rename it.'))}showBooks()},rd=el('dialog',{id:'bkdlg'},el('h2',{textContent:T('필기장 이름','Notebook name')}),ni,btn(T('바꾸기','Rename'),nmk,{id:'bkok',className:'pick'}),btn(T('닫기','Close'),()=>rd.close()));document.body.append(rd);ni.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();nmk()}});
  const kl=el('ul',{id:'klist'}),kb=el('section',{id:'kbox',hidden:true},el('h2',{textContent:T('쓰던 필기','Handwriting')}),kl);$('nbox').after(kb);
  async function showBooks(){
    await wq.catch(()=>{});const B=(await allInk('book:').catch(e=>(console.error(e),[]))).filter(([,v])=>v.book).sort((a,b)=>b[1].t-a[1].t);kb.hidden=!B.length;
    kl.replaceChildren(...B.map(([k,v])=>{const b={id:k.slice(5),name:v.name||T('필기','Notes'),...v.book},[w,h]=size(b),g=sv('svg',{viewBox:`0 0 ${w} ${h}`,'aria-hidden':'true'}),n1=Math.min(...v.ink.map(s=>s.n));g.append(...v.ink.filter(s=>s.n===n1).slice(0,300).map(s=>sv('path',{d:path(s.p),stroke:s.c,'stroke-width':Math.max(3,s.w)})));
      const o=btn('',()=>showBook(b),{className:'dgo'});o.append(g,el('div',{},el('span',{textContent:b.name}),el('small',{textContent:T(`${b.pages}쪽 · `,`${b.pages} page${b.pages>1?'s':''} · `)+new Date(v.t).toLocaleDateString(en?'en-US':'ko-KR',{month:'long',day:'numeric'})})));
      const r=btn(T('이름','Name'),()=>{rd.dataset.k=k;ni.value=b.name;rd.showModal();ni.select()},{className:'dx',ariaLabel:b.name+T(' 이름 바꾸기',' rename')}),x=btn(T('지우기','Delete'),()=>{if(x.dataset.sure)return putInk(k,null).then(showBooks).catch(e=>console.error(e));x.dataset.sure=1;x.textContent=T('정말 지우기','Really delete');setTimeout(()=>{delete x.dataset.sure;x.textContent=T('지우기','Delete')},4000)},{className:'dx',ariaLabel:b.name+T(' 지우기',' delete')});return el('li',{},o,r,x)}));
  }
  addEventListener('moadoc',()=>setTimeout(()=>{if(!M.D){tidy();showBooks()}}));setTimeout(showBooks);

  // ---------- 자료 옮기기(app.js)가 쓴다 ----------
  const allInk=(pre='')=>new Promise((ok,no)=>{const o=indexedDB.open('moapen',1);o.onupgradeneeded=()=>o.result.createObjectStore('ink');o.onerror=()=>no(o.error);o.onsuccess=()=>{const R=[],t=o.result.transaction('ink'),c=t.objectStore('ink').openCursor();c.onsuccess=()=>{const x=c.result;if(!x)return;if(x.value?.ink?.length&&String(x.key).startsWith(pre))R.push([x.key,x.value]);x.continue()};t.oncomplete=()=>{o.result.close();ok(R)};t.onabort=()=>{o.result.close();no(t.error)}}});
  M.count=async()=>{await wq.catch(()=>{});return(await allInk()).length};
  M.both=async()=>{await wq.catch(()=>{});const L=await allInk(),k=L.filter(x=>x[1].book).length;return[L.length-k,k]};
  M.dump=async()=>{await wq.catch(()=>{});return Object.fromEntries(await allInk())};
  // 같은 문서에 이미 필기가 있으면 지우지 않고 없는 획만 더한다
  M.load=async O=>{
    const sig=s=>s.n+s.c+s.w+s.p.join(),num=x=>Number.isFinite(x);let n=0,same=0,books=0;if(!O||typeof O!=='object'||Array.isArray(O))return{n,same};await wq.catch(()=>{});
    for(const[k,v]of Object.entries(O)){
      if(!k||k.length>300||!Array.isArray(v?.ink))continue;const isB=k.startsWith('book:');if(isB&&(!/^book:\w{1,60}$/.test(k)||!PAPERS.some(p=>p[0]===v.book?.paper)))continue;const old=await getInk(k),a=old?.ink||[],S=new Set(a.map(sig)),I=new Set(a.map(s=>s.i)),b=[];
      for(const s of v.ink){if(!s||!Number.isInteger(s.n)||s.n<1||isB&&s.n>200||!COLORS.some(c=>c[0]===s.c)||!num(s.w)||s.w<=0||s.w>50||!Array.isArray(s.p)||s.p.length<2||s.p.length%2||!s.p.every(num))continue;
        const x={i:typeof s.i==='string'&&s.i.length<60&&!I.has(s.i)&&/^\w+$/.test(s.i)?s.i:id(),n:s.n,c:s.c,w:s.w,p:s.p};if(typeof s.g==='string'&&/^\w{1,60}$/.test(s.g))x.g=s.g;if(S.has(sig(x)))continue;S.add(sig(x));I.add(x.i);b.push(x)}
      if(!b.length){same++;continue}const w={v:1,t:num(v.t)?v.t:Date.now(),name:typeof v.name==='string'?v.name.slice(0,400):'',ink:[...a,...b]};if(isB){w.name=old?.name||w.name;const B=old?.book||v.book;w.book={paper:B.paper,wide:!!B.wide,pages:Math.min(200,Math.max(1,old?.book?.pages||1,Number.isInteger(v.book.pages)?v.book.pages:1,...w.ink.map(s=>s.n)))}}await putInk(k,w);n++;if(isB)books++;
      if(k===key){ink=w.ink;undo=[];redo=[];refresh(0);bar()}
    }showBooks();return{n,same,...(books?{books}:{})}};

  // ---------- 원본을 저장하는 단추와 헷갈리지 않게 한다 ----------
  // "파일로 저장"(dsave)은 필기가 없는 원본을 저장한다. 필기가 있으면 먼저 필기를 넣을지 묻는다
  const plain=btn(T('필기 없이 원본 저장','Save the original without writing'),()=>{sd.close();pass=true;$('dsave')?.click()},{id:'psorig',hidden:true});go.after(plain);let pass=false;
  addEventListener('click',e=>{if(e.target.closest?.('#dsave')&&can1()&&ink.length){if(pass){pass=false;return}stop(e);ready.then(async()=>{const p=isPdf()?await M.D.pdf.getPermissions().catch(()=>null):null;can={edit:!p||p.includes(PERM.edit),note:!p||p.includes(PERM.note),pick:!p};await askSave();plain.hidden=false})}},O);
  sd.addEventListener('close',()=>{plain.hidden=true});

  // ---------- 안내 ----------
  // 판 번호 줄은 DOMContentLoaded에 생긴다. 이 파일이 먼저 돌 수 있어 기다렸다가 바꾼다
  const name=()=>{const v=$('verline'),b=v?.querySelector('b')?.textContent.replace(/^(시험판|Beta) /,'')||'',t=T('필기·서명 시험판 7','Writing test 7');if(v)v.textContent=t+T(' · 바탕이 된 판 ',' · based on ')+b;if($('stage'))$('stage').textContent=t};
  document.readyState==='complete'?name():addEventListener('load',name);
  bar();
}
(function wait(k){if(window.moaPen&&window.moaMark&&window.moaSave&&window.frameElement?.id!=='wide')start(window.moaPen);else if(k<200)setTimeout(wait,50,k+1)})(0);
