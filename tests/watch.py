"""영상처럼 보기의 대본(tests/watch.txt)과 그림을 찍을 때 잰 자리(tests/guide.json)로 watch-data.js를 만든다. 말을 고치면 다시 돌린다
python3 tests/watch.py"""
import json,pathlib
P=pathlib.Path(__file__).resolve().parent.parent;B=json.loads((P/'tests/guide.json').read_text(encoding='utf-8'))
# 손으로 찍은 그림은 자리도 눈으로 쟀다. 그림을 바꾸면 여기도 고친다
M={'ocr-1':(463.5,[[1,161,63,91,44],[2,300,118,100,44]]),'ocr-2':(463.5,[[1,28,292,355,127]]),'ocr-3':(892,[[1,40,205,332,44],[2,40,259,332,303],[3,40,659,332,44],[4,40,711,332,44]]),
'shot-1':(356.5,[[1,14,155,384,44],[2,14,91,188,52],[3,210,91,188,52]]),'shot-2':(677.5,[[1,14,215,384,187],[2,14,438,384,44],[3,14,491,384,156]]),'shot-3':(892,[[1,2,64,408,356],[2,2,448,408,60],[3,2,508,408,382]])}
for k,(h,m)in M.items():B[k]=dict(w=412,h=h,m=m)
B['write-1']['m'][1][4]=450
# 그림에 번호가 없지만 말로 짚는 곳
XB={'ask':[3,40,625,332,44],'aloud-1':[3,339,13,61,44],'pair-2':[4,10,61,392,44],'pair-3':[1,18,600,250,45],'edit-2':[3,339,8,61,44]}
for k,b in XB.items():
    B[k]['m']=[m for m in B[k]['m']if m[0]!=b[0]]+[b]
C=[l for l in (P/'tests/watch.txt').read_text(encoding='utf-8').split('\n')if l.strip()and not l.startswith('//')]
W=[]
for l in C:
    if l[0]=='=':i,t,n=[x.strip()for x in l[1:].split('|')];W.append(dict(id=i,title=t,intro=n,shots=[]))
    elif l[0]=='[':k=l[1:l.index(']')];b=B[k];W[-1]['shots'].append(dict(img=f'lib/guide/{k}.webp',w=b['w'],h=b['h'],steps=[]));cur=b
    else:
        n,t=l.split(' ',1);s={'t':t.strip()}
        if n!='-':x=next(m for m in cur['m']if m[0]==int(n));s={'box':[round(v)for v in x[1:]],**s}
        W[-1]['shots'][-1]['steps'].append(s)
o='// 영상처럼 보기의 대본. tests/watch.py가 tests/watch.txt와 tests/guide.json으로 만든다. 손으로 고치지 않는다\n// box는 그림 속 자리 [왼쪽, 위, 너비, 높이]이고 단위는 그림의 w, h와 같다\nwindow.WATCH=[\n'
for c in W:
    o+=f" {{id:{json.dumps(c['id'])},title:{json.dumps(c['title'],ensure_ascii=False)},intro:{json.dumps(c['intro'],ensure_ascii=False)},shots:[\n"+',\n'.join(f"  {{img:'{s['img']}',w:{s['w']},h:{s['h']},steps:[\n"+',\n'.join('   '+json.dumps(x,ensure_ascii=False)for x in s['steps'])+']}'for s in c['shots'])+']},\n'
OUT=o[:-2]+'];\n'
if __name__=='__main__':(P/'watch-data.js').write_text(OUT,encoding='utf-8');print(len(W),'장',sum(1+sum(len(s['steps'])for s in c['shots'])for c in W),'단계')
