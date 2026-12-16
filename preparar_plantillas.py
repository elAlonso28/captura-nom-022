"""Crea plantillas.json: copias limpias de los formatos (sin firmas, sin pestaña Control ni datos de clientes).
Uso: python preparar_plantillas.py <carpeta con los 4 xlsx>"""
import sys,zipfile,re,json,base64,glob,os
src=sys.argv[1]; out={}
for key,pat in {'013':'OAL-F-013*','014':'Resistencia Tierras*','015':'OAL-F-015*','016':'OAL-F-016*'}.items():
    z=zipfile.ZipFile(glob.glob(os.path.join(src,pat+'.xlsx'))[0]); rd=lambda n:z.read(n).decode('utf-8')
    sh=rd('xl/worksheets/sheet2.xml')
    # hoja
    sh=re.sub(r'(<pageSetup[^>]*?) r:id="[^"]*"',r'\1',sh)
    srel=rd('xl/worksheets/_rels/sheet2.xml.rels')
    srel=re.sub(r'<Relationship [^>]*printerSettings[^>]*/>','',srel)
    # dibujo: solo logo y gráfica
    dr=rd('xl/drawings/drawing2.xml'); drel=rd('xl/drawings/_rels/drawing2.xml.rels')
    logo=re.search(r'<Relationship [^>]*image1\.jpg[^>]*/>',drel).group(0); lid=re.search(r'Id="(\w+)"',logo).group(1)
    dr=re.sub(r'<xdr:(twoCell|oneCell|absolute)Anchor\b.*?</xdr:\1Anchor>',lambda m:m.group(0) if not re.search(r'r:embed="(?!%s")'%lid,m.group(0)) else '',dr,flags=re.S)
    drel=re.sub(r'<Relationship [^>]*/>',lambda m:m.group(0) if ('image1.jpg' in m.group(0) or 'chart' in m.group(0)) else '',drel)
    # libro
    wb=rd('xl/workbook.xml'); rid=re.findall(r'<sheet [^>]*r:id="(\w+)"',wb)[1]
    wb=re.sub(r'<sheet [^>]*/>',lambda m:m.group(0) if 'r:id="%s"'%rid in m.group(0) else '',wb)
    wb=re.sub(r'<definedName [^>]*>.*?</definedName>',lambda m:m.group(0).replace('localSheetId="1"','localSheetId="0"') if 'localSheetId="1"' in m.group(0) else '',wb)
    wb=re.sub(r' (activeTab|firstSheet)="\d+"','',wb); wb=re.sub(r'<calcPr[^>]*/>','<calcPr calcId="191029" fullCalcOnLoad="1"/>',wb)
    wb=re.sub(r'<mc:AlternateContent.*?</mc:AlternateContent>','',wb,flags=re.S)
    wrel=rd('xl/_rels/workbook.xml.rels')
    wrel=re.sub(r'<Relationship [^>]*/>',lambda m:'' if ('calcChain' in m.group(0) or 'customXml' in m.group(0) or 'externalLink' in m.group(0) or ('worksheets/' in m.group(0) and 'Id="%s"'%rid not in m.group(0))) else m.group(0),wrel)
    # textos: vaciar los que la hoja no usa
    used={int(v) for v in re.findall(r'<c [^>]*t="s"[^>]*><v>(\d+)</v>',sh)}; i=[-1]
    def si(m): i[0]+=1; return m.group(0) if i[0] in used else '<si><t></t></si>'
    ss=re.sub(r'<si>.*?</si>|<si/>',si,rd('xl/sharedStrings.xml'),flags=re.S)
    f={'xl/worksheets/sheet2.xml':sh,'xl/worksheets/_rels/sheet2.xml.rels':srel,'xl/drawings/drawing2.xml':dr,'xl/drawings/_rels/drawing2.xml.rels':drel,'xl/workbook.xml':wb,'xl/_rels/workbook.xml.rels':wrel,'xl/sharedStrings.xml':ss}
    for n in z.namelist():
        if n in('xl/styles.xml','xl/theme/theme1.xml') or n.startswith('xl/charts/'): f[n]=rd(n)
    f['xl/media/image1.jpg']={'b64':base64.b64encode(z.read('xl/media/image1.jpg')).decode()}
    f['_rels/.rels']='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    ct=rd('[Content_Types].xml')
    f['[Content_Types].xml']=re.sub(r'<Override [^>]*PartName="/([^"]+)"[^>]*/>',lambda m:m.group(0) if m.group(1) in f else '',ct)
    out[key]=f
json.dump(out,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'plantillas.json'),'w',encoding='utf-8'),ensure_ascii=False)
