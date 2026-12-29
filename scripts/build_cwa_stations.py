"""Publish the four requested CWA observation stations; never publish credentials."""
import json, os, urllib.request, urllib.parse, math
from datetime import datetime, timezone
from pathlib import Path

STATIONS={'466900':'淡水','CAAK50':'西濱N000K','C0AJ30':'淡水觀海','C0AK30':'硬漢嶺'}
OUT=Path('data/cwa-stations.json')
def number(v,lo,hi):
    try:
        n=float(v)
        return n if math.isfinite(n) and lo<=n<=hi else None
    except (ValueError,TypeError): return None
def stamp(t):
    try:
        d=datetime.fromisoformat(t)
        return d if d.tzinfo else None
    except (ValueError,TypeError): return None
def rows(data,source,now):
    result=[]
    for s in data.get('records',{}).get('Station',[]):
        sid=str(s.get('StationId',s.get('StationID','')))
        if sid not in STATIONS: continue
        t=s.get('ObsTime',{}).get('DateTime')
        dt=stamp(t)
        if not dt or not -5<=(now-dt).total_seconds()/60<=180: continue
        w=s.get('WeatherElement',{})
        weather=w.get('Weather')
        if not isinstance(weather,str) or not weather.strip() or weather.strip() in ('-99','-999','-9999','-998','X'): weather=None
        speed=number(w.get('WindSpeed'),0,100)
        direction=number(w.get('WindDirection'),0,360)
        if speed is not None and speed>0 and direction==0: direction=None
        p=dict(id=sid,name=STATIONS[sid],time=t,source=source,weather=weather,
            speed=speed,dir=direction,temp=number(w.get('AirTemperature'),-60,60),
            humidity=number(w.get('RelativeHumidity'),0,100),rain=number((w.get('Now') or {}).get('Precipitation'),0,5000),
            gust=number((w.get('GustInfo') or {}).get('PeakGustSpeed'),0,120))
        if any(p[k] is not None for k in ('speed','temp','humidity','rain','weather')): result.append(p)
    return result
def fetch(key,source):
    url='https://opendata.cwa.gov.tw/api/v1/rest/datastore/'+source+'?'+urllib.parse.urlencode({'Authorization':key,'format':'JSON'})
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={'Origin':'https://tallahassee7788.github.io'}),timeout=45) as res:
            print(source,'CORS allow origin:',res.headers.get('Access-Control-Allow-Origin','missing'))
            return json.load(res)
    except Exception as exc:
        # Do not print exception text or request URL; they could contain the API key.
        print(source,'request failed',type(exc).__name__,getattr(exc,'code',''))
        return {}
def main():
    key=os.environ.get('CWA_API_KEY','')
    if not key: raise SystemExit('Missing repository secret CWA_API_KEY')
    now=datetime.now(timezone.utc)
    latest={}
    try:
        old=json.loads(OUT.read_text())
        for p in old.get('stations',[]):
            if p.get('id') in STATIONS and stamp(p.get('time')): latest[p['id']]=p
    except (OSError,ValueError,TypeError): pass
    received=[]
    for source in ('O-A0001-001','O-A0003-001'):
        received.extend(rows(fetch(key,source),source,now))
    if not received: raise SystemExit('No valid requested observations received; previous snapshot preserved')
    for p in received:
        prev=latest.get(p['id'])
        if prev is None or stamp(p['time'])>=stamp(prev['time']):
            # Only fill fields from a record with the identical observation time.
            if prev and stamp(p['time'])==stamp(prev['time']):
                p={k:(prev.get(k) if v is None else v) for k,v in p.items()}
            latest[p['id']]=p
    fresh=sum(-5<=(now-stamp(p['time'])).total_seconds()/60<=60 for p in latest.values())
    print('Fresh requested stations:',fresh,'/ 4')
    for sid,name in STATIONS.items():
        p=latest.get(sid);print(sid,name,p['time'] if p else 'missing',p['source'] if p else '')
    OUT.parent.mkdir(exist_ok=True)
    tmp=OUT.with_suffix('.tmp')
    tmp.write_text(json.dumps({'generated':now.isoformat(),'stations':[latest[s] for s in STATIONS if s in latest]},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    tmp.replace(OUT)
    if fresh!=4: print('WARNING: some stations missing or stale; UI will not present old wind as live')
if __name__=='__main__': main()
