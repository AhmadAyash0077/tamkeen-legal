# يضيف إلى laws/ ما طُلب في 30/12/2026: مجلس الوزراء، الجودة، الاستثمار والإقامة المميزة، البنك المركزي، سدايا، والأنظمة التجارية الجديدة
# الاستخدام: python3 build_library_dec2026.py <مجلد المصادر> <مجلد البرنامج>
import re,json,html,sys,datetime
src,repo=sys.argv[1],sys.argv[2]
code=open(repo+'/tools/build_laws_num.py').read();ns={}
exec("import re\nTASH=re.compile('[\\u064B-\\u0652\\u0640]')\n"+code[code.index('def norm'):code.index('bad=collections')],ns);num=ns['num']
def page(f):
    s=open(f'{src}/{f}',errors='ignore').read()
    s=re.sub(r'(?s)<(script|style).*?</\1>','',s);s=re.sub(r'(?i)<br[^>]*>|</p>|</div>|</h\d>|</li>|</tr>','\n',s);s=re.sub(r'(?i)</t[dh]>',' | ',s)
    t=html.unescape(re.sub(r'<[^>]+>','',s));t=re.sub(r'[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]','',t);t=re.sub(r'[ \t\r\xa0]+',' ',t);t=re.sub(r'\s*\n\s*','\n',t)
    a=t.index('\nطباعة\n')+len('\nطباعة\n');b=t.index('{{ art.hijri_date }}');return t[a:b].strip()
HEAD=re.compile(r'^المادة\s+(\(?\s*\d+|ال[^\s:]+)')
def split(t):
    out=[];pre=[];cur=None;sec='';ch=''
    for l in t.split('\n'):
        l=l.strip()
        if not l: continue
        if re.match(r'^الباب\s+ال',l) and len(l)<110: sec=l;ch='';continue
        if re.match(r'^(الفصل|الفرع)\s+(\(|ال)',l) and len(l)<110:
            ch=l if l.startswith('الفصل') else ch.split(' — ')[0]+' — '+l;continue
        m=HEAD.match(l)
        if m and len(l)<130 and (':' in l or len(l)<60 or 'المادة (' in l):
            n=num(re.sub(r'[()]',' ',l.split(':')[0]))
            if n:
                h,_,r=l.partition(':');cur=[n,l.rstrip(': ').strip(),'']
                s=' — '.join(x for x in(sec,ch) if x)
                if s: cur.append(s)
                out.append(cur);continue
        if cur: cur[2]+=('\n' if cur[2] else '')+l
        else: pre.append(l)
    if pre: out.insert(0,[None,'الديباجة','\n'.join(pre)])
    return out
def check(id,a,want):
    ns_=[x[0] for x in a if x[0]];miss=[i for i in range(1,want+1) if i not in ns_];emp=[x[1] for x in a if not x[2]]
    print(id,'مواد',len(ns_),'/',want,'ناقص',miss,'مكرر',len(ns_)-len(set(ns_)),'فارغ',emp[:5]);assert not miss and len(ns_)==want and not emp,id
U='https://www.uqn.gov.sa/'
D=[
 ('uqn-4002380','نظام المعاملات التجارية','uqn_4002380.html',271,'نظام','mc','1448/06/03 هـ الموافق : 13/11/2026 مـ','decisions-and-regulations/4002380','المرسوم الملكي رقم (م/132) وتاريخ 21/05/1448هـ. يُعمل به بعد مضي 180 يومًا من نشره (نُشر 13/11/2026، أي نحو 12/05/2027 بالحساب). يلغي عند نفاذه: نظام المحكمة التجارية، ونظام الأوراق التجارية، ونظام الدفاتر التجارية.','2027-05-12'),
 ('uqn-4002491','نظام حماية المستهلك','uqn_4002491.html',76,'نظام','mc','1448/06/17 هـ الموافق : 27/11/2026 مـ','decisions-and-regulations/4002491','يُعمل به بعد مضي 180 يومًا من نشره (نُشر 27/11/2026، أي نحو 26/05/2027 بالحساب). يلغي عند نفاذه: نظام البيانات التجارية، ونظام مكافحة الغش التجاري، ونظام التجارة الإلكترونية، والمادة الثانية من نظام الوكالات التجارية.','2027-05-26'),
 ('uqn-26779','اللائحة التنفيذية لنظام المواصفات والجودة','uqn_26779.html',0,'لائحة','saso','1446/05/20 هـ الموافق : 22/11/2024 مـ','details?p=26779','قرار وزير التجارة رقم (098) وتاريخ 18/05/1446هـ — الهيئة السعودية للمواصفات والمقاييس والجودة.',''),
 ('uqn-26781','اللائحة التنفيذية لنظام سلامة المنتجات','uqn_26781.html',0,'لائحة','saso','1446/05/20 هـ الموافق : 22/11/2024 مـ','details?p=26781','قرار وزير التجارة رقم (097) وتاريخ 18/05/1446هـ — الهيئة السعودية للمواصفات والمقاييس والجودة.',''),
 ('uqn-23595','اللائحة التنفيذية لنظام حماية البيانات الشخصية','uqn_23595.html',0,'لائحة','sdaia','1445/02/22 هـ الموافق : 07/09/2023 مـ','details?p=23595','قرار رئيس سدايا رقم (1516) وتاريخ 19/02/1445هـ. طرحت سدايا في أكتوبر 2026 مشروع تعديلات عليها لاستطلاع الآراء؛ راجع أي تعديل لاحق قبل الاستناد.',''),
 ('uqn-25412','لائحة نقل البيانات الشخصية إلى خارج المملكة','uqn_25412.html',9,'لائحة','sdaia','1446/02/28 هـ الموافق : 01/09/2024 مـ','details?p=25412','قرار رئيس سدايا رقم (1840) وتاريخ 27/02/1446هـ.',''),
]
new=[]
for id,t,f,want,k,org,pub,u,b,eff in D:
    a=split(page(f));mx=max(x[0] or 0 for x in a);check(id,a,want or mx)
    a=[x for x in a if x[0]] if a[0][0] is None and len(a[0][2])<400 else a
    L={'id':id,'t':t,'st':'ساري','k':k,'date':'','pub':pub,'u':U+u,'b':'المصدر: جريدة أم القرى. '+b,'src':'uqn','org':org,'a':a}
    if eff: L['eff']=eff;L['st']='لم يُعمل به بعد'
    new.append(L)
e=page('uqn_4002440.html').split('\n',4)
new.append({'id':'uqn-4002440','t':'تحديث مواصفات كفاءة استهلاك الطاقة للأجهزة (الملحق 1 من اللائحة الفنية) — نوفمبر 2026','st':'ساري','k':'لائحة فنية','date':'','pub':'1448/06/10 هـ الموافق : 20/11/2026 مـ','u':U+'decisions-and-regulations/4002440','b':'المصدر: جريدة أم القرى — الهيئة السعودية للمواصفات والمقاييس والجودة.','src':'uqn','org':'saso','a':[[None,'نص القرار والجدول',re.sub(r'\n?\|\n?\|?',' | ',e[-1])]]})
import pypdf
r=pypdf.PdfReader(src+'/invest2.pdf');T='\n'.join(p.extract_text() for p in r.pages)
lines=[]
for l in T.split('\n'):
    l=re.sub(r'\s+',' ',l).strip()
    if not l or re.fullmatch(r'\d+',l) or ('اللائحة التنفيذية لنظام الاستثمار' in l and '14' in l): continue
    lines.append(l)
arts=[];cur=None;sec=''
for l in lines:
    m=re.match(r'^الفصل \(\s*(\d+)\s*\)\s*(.*)$',l)
    if m: sec=f'الفصل ({m[1]}): {m[2]}';continue
    m=re.match(r'^المادة \(\s*\.?\s*(\d+)\s*\.?\s*\)\s*\.?\s*(.*)$',l)
    if m: cur=[int(m[1]),f'المادة ({m[1]}): {m[2]}'.rstrip(': '),'',sec];arts.append(cur);continue
    if cur:
        cont=cur[2] and not re.match(r'^(\d+\s*[.\-]|[أ-ي]ه?ـ?\s*-)',l);cur[2]+=(' ' if cont else '\n' if cur[2] else '')+l
check('misa-exec',arts,37)
new.append({'id':'misa-exec','t':'اللائحة التنفيذية لنظام الاستثمار','st':'ساري','k':'لائحة','date':'1446 هـ — 2025 مـ','pub':'','u':'https://misa.gov.sa/app/uploads/2025/06/اللائحة-التنفيذية-لنظام-الاستثمار.pdf','b':'المصدر: وزارة الاستثمار (misa.gov.sa). النص مستخرج من ملف PDF الرسمي؛ راجع التواريخ والأرقام في الملف قبل الاستناد.','src':'misa','org':'misa','ocr':1,'a':arts})
# خط الدليل يستبدل: ه الوسطية بألف، ع وس النهائيتين؛ نصلح المعروف فقط ويبقى الملف موسومًا «نص مقروء آليًا»
import subprocess
def fixg(t):
    t=re.sub('[\u200b-\u200f\u202a-\u202e]','',t)
    for w in('الاطلا','للاطلا','القطا','أنوا','صنا'): t=re.sub(r'(?<![\u0621-\u064a])'+w+'اا?(?![\u0621-\u064a])',w+('اع' if w in('الاطلا','للاطلا','القطا','أنوا','صنا') and not w.endswith('ا') else 'ع'),t)
    t=re.sub(r'(?<![\u0621-\u064a])((?:و|ب|ل|ال|وال|لل)*)(نو|مشرو|فرو|خضو)ا(?![\u0621-\u064a])',r'\1\2ع',t)
    t=re.sub(r'(?<![\u0621-\u064a])((?:و|ل|ب)?)رأة(?![\u0621-\u064a])',r'\1رأس',t)
    return re.sub(r'(?<=[\u0621-\u064a])اا','ها',t).replace('المشروا','المشروع')
pg=[]
for i,t in enumerate(subprocess.run(['pdftotext',src+'/misa.pdf','-'],capture_output=True,text=True).stdout.split('\f')):
    t=re.sub(r'[ \t]+',' ',fixg(t));t=re.sub(r'\s*\n\s*','\n',t).strip();pg.append([None,f'صفحة {i+1}',t])
pg=[x for x in pg if len(x[2])>60]
new.append({'id':'misa-guide','t':'دليل خدمات المستثمرين — وزارة الاستثمار (الإصدار 13.04 — 2026)','st':'ساري','k':'دليل خدمات','date':'2026','pub':'','u':'https://misa.gov.sa/app/uploads/2026/11/Investor_Guide_13_04_AR.pdf','b':'المصدر: وزارة الاستثمار. دليل خدمات: التسجيل، التحديث السنوي، التعديل، الإلغاء، خدمات الجهات الحكومية، المتطلبات والمخالفات. النص مستخرج آليًا وقد تختل فيه بعض الحروف؛ اعتمد الملف الرسمي.','src':'misa','org':'misa','ocr':1,'a':pg})
print('guide pages',len(pg))
# هيئة الخبراء
A=json.load(open(repo+'/laws/all.json'));X=json.load(open(repo+'/laws/extra.json'))
raw=json.load(open(src+'/boe_new.json'));ORG={'93e87aa7':'gov','5e9762df':'misa','bc27d6e4':'misa','f0b5bf9f':'misa','a292ec7e':'sama','1603064a':'sama','8f70dc63':'sama','c4af9503':'sama','f53c97f5':'sama','9b61c9c0':'sama','2734fa93':'saso','ad9ed861':'saso'}
have={L['id'] for L in A['laws']}
for L in raw:
    if L['id'] in have: continue
    a=[]
    for x in L['arts']:
        row=[num(x.get('h','')),x.get('h',''),x.get('t','')]
        if x.get('s') or x.get('a'): row.append(x.get('s',''))
        if x.get('a'): row.append(x['a'])
        a.append(row)
    t=re.sub(r'\s+',' ',L['t']).strip()
    A['laws'].append({'id':L['id'],'t':t,'st':L['st'],'k':'تنظيم' if t.startswith('تنظيم') else 'نظام','date':L['date'],'pub':L['pub'],'u':L['u'],'b':L['brief'],'a':a})
X['laws']=[L for L in X['laws'] if L['id'] not in {n['id'] for n in new}]+new
for L in A['laws']+X['laws']:
    p=L['id'][:8];t=L['t']
    o=L.get('org') or ORG.get(p)
    if not o:
        s=L.get('src')
        if s=='hrsd' or re.search('العمل$|التأمينات|التعطل|تفتيش العمل',t): o='hrsd'
        elif re.search('المواصفات|سلامة المنتجات',t): o='saso'
        elif re.search('البيانات الشخصية',t): o='sdaia'
        elif re.search('نظام الاستثمار$',t): o='misa'
        elif re.search('المعلومات الائتمانية',t): o='sama'
        elif s=='moj' or re.search('القضاء|المظالم|المرافعات|الإثبات|التنفيذ|المحاماة|المحاكم|التحكيم|التوثيق|التكاليف|الإجراءات الجزائية|الإفلاس|المعاملات المدنية',t): o='moj'
        elif s=='mc' or re.search('تجار|الشركات|المنافسة$|التستر|المخازن',t): o='mc'
        else: o='gen'
    L['org']=o
rep={'4763eb94':('2027-05-12','نظام المعاملات التجارية (المادة 269)'),'05690bd6':('2027-05-12','نظام المعاملات التجارية (المادة 269)'),'95a6369d':('2027-05-26','نظام حماية المستهلك (المادة 76)'),'85eb2897':('2027-05-26','نظام حماية المستهلك (المادة 76)'),'360de590':('2027-05-26','نظام حماية المستهلك (المادة 76)'),'c81ba2f1':('2026-10-28','نظام التنفيذ 1447هـ (المادة 65)'),'moj-2KK9':('2026-10-28','اللائحة التنفيذية لنظام التنفيذ 1448هـ')}
for L in A['laws']+X['laws']:
    for k,(d,by) in rep.items():
        if L['id'].startswith(k):
            L['rep']=d;L['repBy']=by
            if d<='2026-12-30': L['st']='لاغي'
# عناوين بلا كلمة «المادة» (مثل «التاسعة عشرة»): نرقّمها فقط إذا جاءت في تسلسلها
fx=0
for L in A['laws']:
    prev=0
    for a in L['a']:
        if a[0] is None and prev and num('المادة '+a[1])==prev+1: a[0]=prev+1;fx+=1
        if a[0]: prev=a[0]
print('أرقام مصححة',fx)
A['laws'].sort(key=lambda x:(x['st']!='ساري',x['t']))
at='2026-12-30T09:00:00Z';v='20261230-lib';A['v']=v;A['at']=at;X['v']='x-'+v;X['at']='2026-12-30';X['src']='الجهات الرسمية'
W=lambda f,o:json.dump(o,open(f'{repo}/laws/{f}','w'),ensure_ascii=False,separators=(',',':'))
W('all.json',A);W('extra.json',X)
W('meta.json',{'v':v,'n':len(A['laws']),'arts':sum(len(l['a']) for l in A['laws']),'at':at,'xv':X['v']})
ad=[{'id':L['id'],'t':L['t'],'note':L['st']} for L in A['laws'] if L['id'] not in have]+[{'id':L['id'],'t':L['t'],'note':(f"يُعمل به نحو {L['eff']}" if L.get('eff') else L['st'])} for L in new]
W('changes.json',{'at':at,'note':'','added':ad,'amended':[{'id':L['id'],'t':L['t'],'note':f"يُلغى نحو {L['rep']} بموجب {L['repBy']}"} for L in A['laws']+X['laws'] if L.get('rep','')>'2026-12-30'],'repealed':[{'id':L['id'],'t':L['t'],'note':'حلّ محله '+L['repBy']} for L in A['laws']+X['laws'] if L.get('rep') and L['rep']<='2026-12-30']})
print(len(A['laws']),len(X['laws']),sum(len(l['a']) for l in A['laws']+X['laws']))
