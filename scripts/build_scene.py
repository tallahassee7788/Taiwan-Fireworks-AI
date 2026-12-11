import json, urllib.request, urllib.parse, time
from pathlib import Path
q='[out:json][timeout:120];(way["natural"="water"](25.12,121.38,25.21,121.47);relation["natural"="water"](25.12,121.38,25.21,121.47);way["waterway"="riverbank"](25.12,121.38,25.21,121.47);way["building"](25.125,121.39,25.19,121.46);relation["building"](25.125,121.39,25.19,121.46);way["highway"~"^(primary|secondary|tertiary|residential|unclassified|service|living_street)$"](25.13,121.39,25.18,121.46);node["man_made"="bridge_pier"](25.16,121.41,25.18,121.43););out geom;'
raw=None
for attempt in range(6):
    host=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'][attempt%2]
    try:
        req=urllib.request.Request(host,data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':'Taiwan-Fireworks-AI/1.6'})
        with urllib.request.urlopen(req,timeout=180) as res: candidate=json.load(res)
        if candidate.get('remark') or not candidate.get('elements'): raise ValueError('Incomplete Overpass response')
        raw=candidate; break
    except (OSError,ValueError) as e:
        print('Overpass attempt',attempt+1,'failed:',type(e).__name__)
        if attempt<5: time.sleep(10*(attempt+1))
if raw is None: raise SystemExit('All Overpass attempts failed; previous scene preserved')
def ring(g): return [[p['lat'],p['lon']] for p in g]
def closed(p): return len(p)>=4 and p[0]==p[-1]
def join(parts):
    out=[]
    while parts:
        p=parts.pop()
        while not closed(p):
            match=next((i for i,x in enumerate(parts) if x[0]==p[-1] or x[-1]==p[-1]),None)
            if match is None: break
            x=parts.pop(match)
            if x[-1]==p[-1]: x.reverse()
            p+=x[1:]
        if closed(p): out.append(p)
    return out
water=[]; buildings=[]; piers=[]; roads=[]
for e in raw['elements']:
    t=e.get('tags',{}); p=ring(e.get('geometry',[]))
    if e['type']=='node':
        piers.append({'lat':e['lat'],'lon':e['lon'],'tags':t}); continue
    if 'highway' in t:
        if len(p)>1: roads.append({'points':p,'kind':t['highway']})
        continue
    if 'building' in t:
        rings=[p] if closed(p) else join([ring(m['geometry']) for m in e.get('members',[]) if m.get('role')=='outer' and m.get('geometry')])
        try: h=float(t.get('height','').replace(' m','')); source='height'
        except ValueError:
            try: h=float(t['building:levels'])*3; source='levels'
            except (ValueError,KeyError): h=9; source='estimate'
        for p in rings: buildings.append({'ring':p,'height':max(2,min(300,h)),'source':source})
    elif e['type']=='relation':
        outer=join([ring(m['geometry']) for m in e.get('members',[]) if m.get('role')=='outer' and m.get('geometry')])
        inner=join([ring(m['geometry']) for m in e.get('members',[]) if m.get('role')=='inner' and m.get('geometry')])
        if outer: water.append({'outer':outer,'inner':inner})
    elif closed(p): water.append({'outer':[p],'inner':[]})
assert water and buildings, 'Missing geographic data'
Path('data').mkdir(exist_ok=True)
scene={'source':'OpenStreetMap','water':water,'buildings':buildings,'piers':piers,'roads':roads}
path=Path('data/scene.json')
if path.exists():
    previous=json.loads(path.read_text())
    for key in ('water','buildings','roads','piers'):
        before=len(previous.get(key,[]))
        after=len(scene[key])
        if before and after < before * 0.9:
            raise SystemExit(f'Geographic quality guard: {key} {before} -> {after}; previous scene preserved')
if not roads: raise SystemExit('Missing roads; previous scene preserved')
tmp=path.with_suffix('.tmp')
tmp.write_text(json.dumps(scene,separators=(',',':')))
tmp.replace(path)
print('GEOGRAPHIC_QUALITY', {key:len(scene[key]) for key in ('water','buildings','roads','piers')})
print(len(water),len(buildings),len(piers))
