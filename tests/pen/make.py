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
