# 필기 시험판의 시험

    pip install playwright pypdf pypdfium2 reportlab numpy pillow && playwright install chromium
    apt install qpdf poppler-utils fonts-noto-cjk
    python3 build.py pen && python3 tests/pen/make.py && python3 tests/pen/pdf.py && python3 tests/pen/book.py && python3 tests/pen/doc.py

`doc.py --진짜`는 Word 표시 부품을 인터넷에서 받아 시험한다. 없으면 대역을 쓴다. 저장한 PDF는 앱이 아닌 두 가지(Poppler, PDFium)로 그려 필기의 자리를 견준다.

삼성노트, Acrobat, S펜은 여기서 시험할 수 없다. 실제 기기로 본다.
