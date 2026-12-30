"""Cache qualifying laps. Reuse overlapping time windows and validate both entries for every team."""
import json, subprocess, time, sys
from datetime import datetime, timedelta
from pathlib import Path
from telemetry import TEAMS, ROOT
base=ROOT/'cache/t13'
def get(folder,name,kind,extra=''):
    path=folder/(name+'.json')
    if not path.exists():
        url=f'https://api.openf1.org/v1/{kind}?session_key={folder.name}{extra}'
        for cooldown in [2.2,65]:
            time.sleep(cooldown)
            p=subprocess.run(['curl','-sS','--max-time','50','--compressed','-w','%{http_code}',url],capture_output=True)
            status=p.stdout[-3:]
            if status!=b'429': break
            print('Rate limit, pausing',flush=True)
        if status!=b'200':raise ValueError(str(status)+' '+p.stdout[:90].decode(errors='replace'))
        raw=p.stdout[:-3]
        if not isinstance(json.loads(raw),list):raise ValueError(kind)
        path.write_bytes(raw)
    return json.loads(path.read_bytes())
def fetch_round(key):
    folder=base/str(key)
    folder.mkdir(parents=True,exist_ok=True)
    dest=folder/'race.json'
    if dest.exists():return
    drivers={x['driver_number']:x for x in get(folder,'drivers','drivers')}
    laps=get(folder,'laps','laps')
    windows=[]
    for n,d in drivers.items():
        valid=[x for x in laps if x['driver_number']==n and x['date_start'] and not x['is_pit_out_lap'] and x['lap_duration'] and all(x[f'duration_sector_{i}'] for i in range(1,4))]
        if not valid:raise ValueError('No complete lap for '+str(n))
        x=min(valid,key=lambda x:x['lap_duration'])
        start=datetime.fromisoformat(x['date_start'])
        windows.append((start,start+timedelta(seconds=x['lap_duration']),n,x))
    if len(drivers)!=22:raise ValueError('Incomplete grid')
    groups=[]
    for a,b,n,x in sorted(windows):
        if (folder/('car'+str(n)+'.json')).exists():continue
        if not groups or b-groups[-1][0]>timedelta(seconds=165):groups.append([a,b,[n]])
        else:
            groups[-1][1]=max(groups[-1][1],b)
            groups[-1][2].append(n)
    print(key,'windows',len(groups),flush=True)
    def query(a,b):
        return f'&date>={a.strftime("%Y-%m-%dT%H:%M:%S.%fZ")}&date<={b.strftime("%Y-%m-%dT%H:%M:%S.%fZ")}'
    for a,b,nums in groups:
        if len(nums)<2:continue
        try:
            rows=get(folder,'window'+str(int(a.timestamp()))+'-'+str(int(b.timestamp())),'car_data',query(a,b))
            for n in nums:
                by_driver=[r for r in rows if r['driver_number']==n]
                if by_driver:(folder/('car'+str(n)+'.json')).write_text(json.dumps(by_driver),encoding='utf8')
        except ValueError as e:
            if '422' not in str(e):raise
            print('Using smaller requests',flush=True)
            break
    result={}
    for a,b,n,x in windows:
        d=drivers[n]
        valid=sorted((r for r in laps if r['driver_number']==n and r['date_start'] and not r['is_pit_out_lap'] and r['lap_duration'] and all(r[f'duration_sector_{i}'] for i in range(1,4))),key=lambda r:r['lap_duration'])
        for index,x in enumerate(valid[:4]):
            a=datetime.fromisoformat(x['date_start'])
            b=a+timedelta(seconds=x['lap_duration'])
            name='car'+str(n)+('-'+str(x['lap_number']) if index else '')
            samples=[]
            for row in get(folder,name,'car_data',f'&driver_number={n}'+query(a,b)):
                dt=(datetime.fromisoformat(row['date'])-a).total_seconds()
                if 0<=dt<=x['lap_duration']:
                    samples.append([round(dt,3),row['speed'],row['throttle'],row['brake'],row['n_gear'],row['rpm']])
            samples.sort()
            if (len(samples)>=190 and samples[0][0]<=1.5 and samples[-1][0]>=x['lap_duration']-1.5
                and all(r[0]-l[0]<=2 for l,r in zip(samples,samples[1:]))):break
        else:raise ValueError('Gap in '+str(n))
        result.setdefault(TEAMS[d['team_name']],[]).append(dict(driver=d['full_name'],abbr=d['name_acronym'],number=n,lap=x['lap_number'],duration=x['lap_duration'],sectors=[x[f'duration_sector_{i}'] for i in range(1,4)],samples=samples))
    if len(result)!=11 or any(len(r)!=2 for r in result.values()):raise ValueError('Incomplete pairs')
    dest.write_text(json.dumps(result,separators=(',',':')),encoding='utf8')
    print(key,'complete',flush=True)
if __name__=='__main__':
    for key in sys.argv[1:]:
        try:fetch_round(key)
        except Exception as e:print(key,str(e)[:120],flush=True)
