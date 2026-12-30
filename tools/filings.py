"""Extract references, part labels and engineering intent from FIA presentation tables."""
from datetime import datetime
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
from unicodedata import normalize

ROOT = Path(__file__).resolve().parents[1]
FIA = 'https://www.fia.com'
ARCHIVE = FIA + '/system/files/decision-document/'
INDEX = FIA + '/documents/championships/fia-formula-one-world-championship-14'
TEAM = {'ferrari':'fer','mclaren':'mcl','red bull':'rbr','mercedes':'mer','aston martin':'amr',
        'racing bulls':'vca','alpine':'alp','williams':'wil','audi':'aud','haas':'haa','cadillac':'cad'}

def read_page(page):
    words = page.extract_words()
    xs = [72,100,179,276,525,770]
    if page.width>1000:
        xs=sorted(set(round(r['x0']) for r in page.lines if r['width']<2 and r['height']>70))
        if len(xs)!=6:
            return
    rules = [r for r in page.rects+page.lines if r['height'] < 3]
    def cell(x0,x1,y0,y1):
        return ' '.join(w['text'] for w in words
                        if x0<=(w['x0']+w['x1'])/2<x1 and y0<(w['top']+w['bottom'])/2<y1)
    for w in words:
        if not (xs[0]<w['x0']<xs[1] and w['text'].isdigit() and w['top']<620):
            continue
        y = (w['top']+w['bottom'])/2
        fields=[]
        for left,right in zip(xs[1:],xs[2:]):
            borders=[r['top'] for r in rules if r['x0'] < (left+right)/2 < r['x1']]
            lo=max((b for b in borders if b<y), default=0)
            hi=min((b for b in borders if b>y), default=page.height)
            fields.append(cell(left,right,lo,hi))
        if fields[0] and fields[0].lower() not in {'none','n/a'}:
            yield [int(w['text']),*fields]

# Only explicit geometry terms can select a generic sketch. Names, declared
# aims, and inferred performance gains alone are insufficient.
SKETCHES = {
    'cooling louvres': [('louvre',r'\blouvres?\b')],
    'halo': [('post',r'\bwinglet\b')],
    'roll hoop': [('hoop',r'addition of roll hoop winglets')],
    'floor board': [('board',r'single vertical element')],
    'floor fences': [('fence',r'new floor fence in the diffuser')],
    'front wing': [('endplate',r'additional vane on the endplate foot plate')],
    'front wing endplate': [('vane',r'horizontal vane|endplate dive[ -]?plane')],
    'rear wing': [('cascade',r'winglet cascade'),('twin',r'sm fairing winglets|winglets? added.*(?:centreline|sm fairing)')],
    'rear impact structure': [('ris',r'winglet placed on top|additional device on ris top surface')]
}

def sketch(part,geometry):
    text=' '.join(geometry.lower().split())
    if re.search(r'\b(no|without|delete\w*|remov\w*|delet\w*|omit\w*|eliminat\w*|clos\w*|cancel\w*)\b',text):
        return
    for kind,pattern in SKETCHES.get(part.lower(),[]):
        if re.search(pattern,text):
            return kind

def parse(name, raw, audit=None):
    import pdfplumber
    with pdfplumber.open(BytesIO(raw)) as doc:
        cover = doc.pages[0].extract_text()
        heading = normalize('NFKD',cover.splitlines()[0]).encode('ascii','ignore').decode().lower()
        event = name.split('_-_')[0].replace('_',' ')
        if 'Car Presentation Submissions' not in cover or event != ' '.join(heading.split()):
            raise ValueError('Unexpected cover')
        date = re.search(r'Date\s+(\d{1,2} \w+ 20\d\d)',cover).group(1)
        if date[-4:]!=name[:4]:
            raise ValueError('Season mismatch')
        teams,matches = {},{}
        current = None
        for page in doc.pages[1:]:
            text = page.extract_text()
            if not text:
                continue
            head = text[:160].lower()
            if 'car presentation' in head:
                current = next((k for alias,k in TEAM.items() if alias in head),None)
                if not current:
                    raise ValueError(f'Unknown team p{page.page_number} {head}')
                teams.setdefault(current, [])
            for index, part, reason, geom, desc in read_page(page):
                if audit is not None:
                    audit.append([name,current,page.page_number,index,part,reason,geom,desc])
                teams[current].append([page.page_number,index,part,reason])
                kind=sketch(part,geom)
                if kind:
                    matches.setdefault(current,{})[str(index)]=kind
        # Australia's Williams page is a single raster. The transcription only
        # applies to the matching original; changed PDFs must be reviewed again.
        if sha256(raw).hexdigest()=='9e9ccc09667faa4f612a32edab64e41b1d7ff914778e5681d96cd4ff81dbb5dd':
            teams['wil']=[[10,1,'Coke/Engine Cover','Cooling range'],[10,2,'Front Wing Endplate','Flow conditioning'],
                          [10,3,'Floor','Local load'],[10,4,'Rear Wing','Flow conditioning']]
        return {'file':name,'date':datetime.strptime(date,'%d %B %Y').date().isoformat(),
                'hash':sha256(raw).hexdigest(),'teams':teams,'matches':matches}

def build():
    races, audit = [], []
    for p in (ROOT/'cache').glob('2026*pdf'):
        try:
            races.append(parse(p.name,p.read_bytes(),audit))
        except Exception as e:
            print(p.name,e)
    races.sort(key=lambda race:race['date'])
    (ROOT/'cache/audit.json').write_text(json.dumps(audit,ensure_ascii=False),encoding='utf8')
    for race in races:
        print(race['file'][:20],len(race['teams']),sum(map(len,race['teams'].values())))
        for team,rows in race['teams'].items():
            for num,row in enumerate(rows,1):
                if row[1]!=num or not row[2] or len(row[2])>50:
                    print('Check',team,row[:3])
    (ROOT/'data/filings.json').write_text(json.dumps(races,ensure_ascii=False,separators=(',',':')),encoding='utf8')
if __name__=='__main__':
    build()
