"""Cache one quick, complete Monza 2026 qualifying lap per driver for local study."""
from datetime import datetime, timedelta
import json
from pathlib import Path
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'cache'
SESSION = 11357
TEAMS = {'Ferrari':'fer','McLaren':'mcl','Red Bull Racing':'rbr','Mercedes':'mer',
         'Aston Martin':'amr','Haas F1 Team':'haa','Alpine':'alp','Williams':'wil',
         'Audi':'aud','Racing Bulls':'vca','Cadillac':'cad'}

def fetch(name, endpoint, extra=''):
    p = CACHE / (name + '.json')
    if not p.exists():
        time.sleep(1.5)
        url = f'https://api.openf1.org/v1/{endpoint}?session_key={SESSION}{extra}'
        data = subprocess.check_output(['curl','-fsS','--max-time','60','--retry','2',url])
        if not isinstance(json.loads(data), list):
            raise ValueError(name)
        p.write_bytes(data)
    return json.loads(p.read_bytes())

def collect():
    CACHE.mkdir(exist_ok=True)
    drivers = {d['driver_number']:d for d in fetch('drivers','drivers')}
    laps = fetch('laps','laps')
    out = {}
    for number, driver in drivers.items():
        key = TEAMS[driver['team_name']]
        valid = [x for x in laps if x['driver_number']==number
                 and x['date_start'] and not x['is_pit_out_lap'] and x['lap_duration']
                 and all(x[f'duration_sector_{i}'] for i in range(1,4))]
        lap = min(valid,key=lambda x:x['lap_duration'])
        num = lap['driver_number']
        t0 = datetime.fromisoformat(lap['date_start'])
        t1 = t0+timedelta(seconds=lap['lap_duration'])
        query = f'&driver_number={num}&date>={t0.strftime("%Y-%m-%dT%H:%M:%S.%fZ")}&date<={t1.strftime("%Y-%m-%dT%H:%M:%S.%fZ")}'
        samples = []
        for s in fetch('car'+str(num),'car_data',query):
            t = (datetime.fromisoformat(s['date'])-t0).total_seconds()
            if 0 <= t <= lap['lap_duration']:
                samples.append([round(t,3),s['speed'],s['throttle'],s['brake'],s['n_gear'],s['rpm']])
        print(key,num,len(samples),lap['lap_duration'], flush=True)
        if len(samples) < 200 or samples[-1][0]<lap['lap_duration']-1:
            raise ValueError(f'Missing samples for {key}')
        out.setdefault(key,[]).append(dict(driver=drivers[num]['full_name'], abbr=drivers[num]['name_acronym'],
                        number=num, lap=lap['lap_number'], duration=lap['lap_duration'],
                        sectors=[lap[f'duration_sector_{i}'] for i in range(1,4)], samples=samples))
    (ROOT/'data/monza.json').write_text(json.dumps(out,separators=(',',':')), encoding='utf8')

if __name__ == '__main__':
    collect()
