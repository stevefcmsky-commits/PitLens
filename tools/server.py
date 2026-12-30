"""Optional PitLens loopback server. Checks the latest public FIA F1 index."""
from datetime import datetime, timezone
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import argparse
import json
from pathlib import Path
import re
import subprocess
import threading
import time
from urllib.parse import urlsplit
import webbrowser
from filings import ARCHIVE, INDEX, TEAM, parse, ROOT, SKETCHES

WEB = ROOT / 'dist' if (ROOT/'dist/index.html').exists() else ROOT
CACHE = ROOT / '.pitlens' / 'updates.json'
INDEX_FILE = ROOT / 'data/archive.json'
NAME = r'20(?:2[6-9]|[3-9]\d)_[a-z_-]+_grand_prix(?:_in_malaysia)?_-_car_presentation_submissions(?:_v\d+)?\.pdf'
ENTRY = re.compile(r'href="/system/files/decision-document/(' + NAME + r')"')
ASSET = re.compile(r'/cars/(' + '|'.join(TEAM.values()) + r')\.js')
INTERVAL = 15*60


def fetch(url):
    # URLs are always constructed here from the allowlisted origin and a filename.
    result = subprocess.run(['curl','-q','--fail','--silent','--show-error','--proto','=https',
                             '--max-filesize','12000000','--max-time','28',url],
                            capture_output=True,check=True,timeout=31)
    return result.stdout


def validate(report):
    if not re.fullmatch(NAME,report['file']) or set(report['teams']) != set(TEAM.values()):
        raise ValueError('Unrecognised report')
    if datetime.strptime(report['date'],'%Y-%m-%d').year!=int(report['file'][:4]) or not re.fullmatch(r'[0-9a-f]{64}',report['hash']):
        raise ValueError('Invalid metadata')
    for team,rows in report['teams'].items():
        if not isinstance(rows,list) or len(rows)>50:
            raise ValueError('Unexpected row count')
        previous = 0
        for page,n,part,reason in rows:
            if not (isinstance(page,int) and 2<=page<=100 and isinstance(n,int) and previous<n<=60
                    and isinstance(part,str) and 1<=len(part)<65 and isinstance(reason,str) and 1<=len(reason)<130):
                raise ValueError('Unsupported row layout')
            previous=n
    allowed={kind for options in SKETCHES.values() for kind,_ in options}
    for team,matches in report.get('matches',{}).items():
        indices={str(row[1]) for row in report['teams'][team]}
        if any(num not in indices or kind not in allowed for num,kind in matches.items()):
            raise ValueError('Invalid sketch reference')
    if not any(report['teams'].values()):
        raise ValueError('No readable technical rows')
    return report


class Updates:
    def __init__(self, cache=CACHE):
        self.lock = threading.Lock()
        self.cache=cache
        self.timestamp=-INTERVAL
        self.checked=None
        self.state='offline'
        self.bundled={d['file']:d['hash'] for d in json.loads(INDEX_FILE.read_bytes())}
        self.extra={}
        if cache.exists():
            try:
                for report in json.loads(cache.read_bytes()):
                    validate(report)
                    if self.bundled.get(report['file'])!=report['hash']:
                        self.extra[report['file']]=report
            except (ValueError,TypeError,KeyError,AttributeError,OSError):
                self.extra={}

    def ingest(self,name,raw):
        if not re.fullmatch(NAME,name) or not raw.startswith(b'%PDF-'):
            raise ValueError('Check the source or the format')
        key=sha256(raw).hexdigest()
        if self.extra.get(name,{}).get('hash')==key:
            return
        stem=re.sub(r'(?:_v\d+)?\.pdf$','',name)
        updated={k:v for k,v in self.extra.items() if not k.startswith(stem)}
        if self.bundled.get(name)==key:
            if len(updated)==len(self.extra):
                return
        else:
            fresh=validate(parse(name,raw))
            updated[name]=fresh
        self.cache.parent.mkdir(parents=True,exist_ok=True)
        tmp=self.cache.with_suffix('.tmp')
        tmp.write_text(json.dumps(list(updated.values()),ensure_ascii=False),encoding='utf8')
        tmp.replace(self.cache)
        self.extra=updated

    def query(self,check):
        with self.lock:
            if check and time.monotonic()-self.timestamp >= INTERVAL:
                self.timestamp=time.monotonic()
                try:
                    page=fetch(INDEX).decode('utf8','replace')
                    matches=ENTRY.findall(page)
                    if not matches:
                        self.state='review'
                    else:
                        latest=matches[0]
                        time.sleep(10.2)  # FIA crawl delay between the listing and the document.
                        raw=fetch(ARCHIVE+latest)
                        self.ingest(latest,raw)
                        self.checked=datetime.now(timezone.utc).isoformat()
                        self.state='fresh'
                except (OSError,subprocess.SubprocessError):
                    self.state='offline'
                except Exception as exc:
                    # Keep the previous verified version on a new PDF layout.
                    print('Document needs manual review:',type(exc).__name__,flush=True)
                    self.state='review'
            return {'checked':self.checked,'state':self.state,'reports':list(self.extra.values())}


class Site(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host','') not in {f'127.0.0.1:{self.server.server_port}',f'localhost:{self.server.server_port}'}:
            return self.send_error(400)
        target=urlsplit(self.path)
        path=target.path
        if path in ('/','/index.html','/remote.html'):
            body=(WEB/('remote.html' if path=='/remote.html' else 'index.html')).read_bytes()
            mime='text/html; charset=utf-8'
        elif ASSET.fullmatch(path):
            body=(WEB/path[1:]).read_bytes()
            mime='text/javascript'
        elif path=='/api/reports':
            if self.headers.get('Sec-Fetch-Site','same-origin') not in ('none','same-origin'):
                return self.send_error(403)
            result=self.server.updates.query(target.query=='check=1')
            body=json.dumps(result,ensure_ascii=False).encode('utf8')
            mime='application/json; charset=utf-8'
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store' if path=='/api/reports' else 'no-cache')
        self.end_headers()
        try:
            self.wfile.write(body)
        except (ConnectionResetError,BrokenPipeError,ConnectionAbortedError):
            pass

    def log_message(self,*args):
        pass


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=0)
    parser.add_argument('--open',action='store_true')
    args=parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1',args.port),Site) as httpd:
        httpd.updates=Updates()
        url=f'http://127.0.0.1:{httpd.server_port}/'
        print('PitLens  |  '+url+'  |  Ctrl+C to stop.',flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__=='__main__':
    main()
