"""Embed validated rounds without parsing all their samples on initial page load."""
from rounds import base,ROOT
from datetime import datetime,timedelta
import base64,gzip,json,subprocess
calendar="""
11241 1280 china 中国 上海 Shanghai
11249 1281 japan 日本 铃鹿 Suzuka
11276 1284 miami 迈阿密 迈阿密 Miami
11287 1285 canada 加拿大 蒙特利尔 Montréal
11295 1286 monaco 摩纳哥 蒙特卡洛 Monte Carlo
11303 1287 barcelona-catalunya 巴塞罗那 加泰罗尼亚 Barcelona
11311 1288 austria 奥地利 施皮尔贝格 Spielberg
11322 1289 great-britain 英国 银石 Silverstone
11330 1290 belgium 比利时 斯帕 Spa
11338 1291 hungary 匈牙利 亨格罗宁 Hungaroring
11349 1292 netherlands 荷兰 赞德沃特 Zandvoort
11357 1293 italy 意大利 蒙扎 Monza
11365 1294 spain 西班牙 马德里 Madrid
11373 1295 azerbaijan 阿塞拜疆 巴库 Baku
11730 1308 bahrain 巴林 雪邦 Sepang
11392 1297 united-states 美国 奥斯汀 Austin
11400 1298 mexico 墨西哥 墨西哥城 Mexico City
11408 1299 brazil 巴西 圣保罗 São Paulo
11416 1300 las-vegas 拉斯维加斯 拉斯维加斯 Las Vegas
11424 1301 qatar 卡塔尔 卢赛尔 Lusail
11432 1302 abu-dhabi 阿布扎比 亚斯码头 Yas Marina
"""
schedule=base.parent/'qual26.json'
if not schedule.exists():
    schedule.parent.mkdir(parents=True,exist_ok=True)
    schedule.write_bytes(subprocess.check_output(['curl','-fsS','https://api.openf1.org/v1/sessions?year=2026&session_name=Qualifying']))
sessions={s['session_key']:s for s in json.loads(schedule.read_bytes())}
out=[]
for line in calendar.strip().splitlines():
    key,race,slug,zh,track,venue=line.split(' ',5)
    entry=base/key/'race.json'
    if key!='11357' and not entry.is_file():continue
    s=sessions[int(key)]
    date=(datetime.fromisoformat(s['date_start'])+timedelta(seconds=sum(int(t)*m for t,m in zip(s['gmt_offset'].lstrip('+-').split(':'),[3600,60,1]))*(-1 if s['gmt_offset'].startswith('-') else 1))).date()
    raw=(ROOT/'data/monza.json' if key=='11357' else entry).read_bytes()
    grid=json.loads(raw)
    assert len(grid)==11 and all(len(v)==2 for v in grid.values())
    print(key,slug,sum(len(d['samples']) for pair in grid.values() for d in pair))
    out.append(dict(key=int(key),race=race,slug=slug,zh=zh,track=track,venue=venue,date=str(date),payload='' if key=='11357' else base64.b64encode(gzip.compress(raw,mtime=0)).decode()))
(ROOT/'data/rounds.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
