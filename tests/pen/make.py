"""필기 시험판(editions/pen)의 시험: 시험에 쓸 PDF를 만든다. 먼저 python3 build.py pen, 준비물은 tests/pen/README.md"""
import pathlib,os
ROOT=pathlib.Path(__file__).resolve().parents[2];TF=str(ROOT/'tests/files')+'/';W=ROOT/'_build/pen-test';W.mkdir(parents=True,exist_ok=True);os.chdir(W)
from reportlab.pdfgen import canvas
from reportlab.lib.colors import grey
from pypdf import PdfReader,PdfWriter
from pypdf.generic import *
c=canvas.Canvas('n.pdf',pagesize=(595,842))
for i in range(3):
    c.setFont('Helvetica',16);c.drawString(60,780,f'Application form page {i+1}');c.setStrokeColor(grey)
    for y in range(200,760,40):c.line(60,y,535,y)
    c.drawString(330,120,'Signature:');c.scale(.5,.5) # 일부러 좌표계를 바꾼 채 끝낸다
    c.showPage()
c.save()
def mod(out,f):
    w=PdfWriter(clone_from='n.pdf');f(w);w.write(out)
def rot(w):
    for p,r in zip(w.pages,(90,180,270)):p.rotate(r);p[NameObject('/CropBox')]=ArrayObject([FloatObject(x) for x in(40,50,500,800)])
mod('rot.pdf',rot)
def uu(w):
    for p in w.pages:p[NameObject('/UserUnit')]=FloatObject(2)
mod('uu.pdf',uu)
def tag(w):
    w._root_object[NameObject('/MarkInfo')]=DictionaryObject({NameObject('/Marked'):BooleanObject(True)})
    w._root_object[NameObject('/StructTreeRoot')]=w._add_object(DictionaryObject({NameObject('/Type'):NameObject('/StructTreeRoot'),NameObject('/ParentTree'):w._add_object(DictionaryObject({NameObject('/Nums'):ArrayObject()})),NameObject('/ParentTreeNextKey'):NumberObject(0)}))
mod('tag.pdf',tag)

import subprocess
for a in(['--object-streams=generate','n.pdf','os.pdf'],['--encrypt','u','o','256','--','n.pdf','enc.pdf'],['--encrypt','','o','256','--modify=none','--','n.pdf','lock.pdf'],['--encrypt','','o','256','--modify=annotate','--','n.pdf','annot.pdf']):subprocess.run(['qpdf',*a],check=True)
# 닫지 않은 q와 오려내기로 끝나는 쪽: 합친 필기가 가려진 일이 있다(2027-01-02 이용자)
def clip(w):
    for p in w.pages:
        b=StreamObject();b.set_data(b' q 0 0 5 5 re W n q ');p[NameObject('/Contents')]=ArrayObject([p.raw_get('/Contents'),w._add_object(b)])
mod('clip.pdf',clip)
# 그림이 든 102쪽 한글 문서. 눈에 보이지 않는 글자만 있는 쪽(70쪽)과 거의 빈 쪽(71쪽)도 넣는다
import zipfile,io,numpy as np
from PIL import Image
x=zipfile.ZipFile(TF+'a.hwpx');n0=x.read('Contents/section0.xml').decode();q='<hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="%d"><hp:run charPrIDRef="0">%s</hp:run></hp:p>';t=lambda s:f'<hp:t>{s}</hp:t>'
pic=lambda i:f'<hp:pic id="{i}"><hp:sz width="38000" height="25000"/><hp:pos treatAsChar="1"/><hc:img binaryItemIDRef="image{i}"/></hp:pic>'
r=np.random.default_rng(1);body='';bins={}
for k in range(2,103):
    if k==70:body+=q%(1,t('\u200b'));continue
    if k==71:body+=q%(1,t('.'));continue
    body+=q%(1,t(f'{k}쪽의 첫 줄'))
    if k%8==0:
        a=np.kron(r.integers(0,255,(100,150,3),dtype=np.uint8),np.ones((16,16,1),dtype=np.uint8));a=np.clip(a+r.integers(-20,20,a.shape),0,255).astype(np.uint8);f=io.BytesIO();Image.fromarray(a).save(f,'JPEG',quality=88);bins[k]=f.getvalue();body+=q%(0,pic(k))
    body+=(q%(0,t('사람의 지각과 판단을 다루는 긴 문단입니다. Brian Cantwell Smith, 2019. '*6)))*(3 if k%8==0 else 6)
with zipfile.ZipFile('book.hwpx','w')as o:
    for i in x.infolist():
        d=x.read(i.filename)
        if i.filename=='Contents/section0.xml':d=n0.replace('</hs:sec>',body+'</hs:sec>').encode()
        if i.filename=='Contents/content.hpf':d=d.decode().replace('</opf:manifest>',''.join(f'<opf:item id="image{k}" href="BinData/image{k}.jpg" media-type="image/jpeg"/>'for k in bins)+'</opf:manifest>').encode()
        o.writestr(i.filename,d)
    for k,b in bins.items():o.writestr(f'BinData/image{k}.jpg',b)
