import json, os, urllib.request, urllib.parse, math
from datetime import datetime, timezone
from pathlib import Path
key=os.environ.get('CWA_API_KEY','')
if not key: raise SystemExit('Configure CWA_API_KEY in this repository only')
url='https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0003-001?'+urllib.parse.urlencode({'Authorization':key,'format':'JSON'})
with urllib.request.urlopen(url,timeout=60) as res: data=json.load(res)
def number(v):
    try:
        n=float(v)
        return n if math.isfinite(n) else None
    except (TypeError,ValueError): return None
stations=[]
now=datetime.now(timezone.utc)
for s in data.get('records',{}).get('Station',[]):
    w=s.get('WeatherElement',{})
    speed=number(w.get('WindSpeed')); direction=number(w.get('WindDirection'))
    if speed is None or speed<0: continue
    coords=s.get('GeoInfo',{}).get('Coordinates',[])
    c=next((c for c in coords if 'WGS84' in c.get('CoordinateName','').upper()),None)
    if not c: continue
    lat=number(c.get('StationLatitude')); lon=number(c.get('StationLongitude'))
    if lat is None or lon is None or not 20<=lat<=27 or not 115<=lon<=124: continue
    t=s.get('ObsTime',{}).get('DateTime')
    try: age=(now-datetime.fromisoformat(t)).total_seconds()/60
    except (TypeError,ValueError): continue
    if not -5<=age<=60: continue
    stations.append(dict(name=s.get('StationName',''),id=s.get('StationId',''),lat=lat,lon=lon,time=t,speed=speed,dir=direction if direction is not None and 0<=direction<=360 else None))
if not stations: raise SystemExit('No fresh valid wind stations; previous snapshot preserved')
Path('data').mkdir(exist_ok=True)
Path('data/wind.json').write_text(json.dumps(dict(source='CWA O-A0003-001',generated=now.isoformat(),stations=stations),ensure_ascii=False,separators=(',',':')))
print('Fresh stations:',len(stations))
