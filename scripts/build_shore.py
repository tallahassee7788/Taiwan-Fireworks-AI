import json, urllib.request, urllib.parse
from pathlib import Path
q='[out:json][timeout:90];(way["natural"="coastline"](25.10,121.35,25.23,121.49);way["waterway"="riverbank"](25.10,121.35,25.23,121.49);way["natural"="water"]["water"="river"](25.10,121.35,25.23,121.49);way["bridge"]["name"~"淡江|Danjiang|Tamkang",i](25.10,121.35,25.23,121.49););out geom;'
req=urllib.request.Request('https://overpass-api.de/api/interpreter',data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':'Taiwan-Fireworks-AI regional map builder'})
with urllib.request.urlopen(req,timeout=120) as r: data=json.load(r)
features=[]
for e in data.get('elements',[]):
    t=e.get('tags',{}); g=e.get('geometry',[])
    if len(g)<2: continue
    features.append({'id':e['id'],'kind':'bridge' if 'bridge' in t else 'shore','name':t.get('name',''),'points':[[p['lat'],p['lon']] for p in g]})
assert any(f['kind']=='shore' for f in features), 'No shoreline data'
Path('data').mkdir(exist_ok=True)
Path('data/shore.json').write_text(json.dumps({'source':'OpenStreetMap contributors','features':features},ensure_ascii=False,separators=(',',':')))
print('shore',sum(f['kind']=='shore' for f in features),'bridge',sum(f['kind']=='bridge' for f in features))
