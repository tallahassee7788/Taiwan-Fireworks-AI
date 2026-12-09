import json, subprocess, tempfile, math
from pathlib import Path
from shapely.geometry import shape, Polygon, box
from shapely.strtree import STRtree
p=Path('data/scene.json')
scene=json.loads(p.read_text())
bounds=(121.39,25.125,121.46,25.19)
osm=[Polygon([(lon,lat) for lat,lon in b['ring']]).buffer(0) for b in scene['buildings']]
tree=STRtree(osm)
added=[]
with tempfile.TemporaryDirectory() as tmp:
    dest=Path(tmp)/'buildings.geojson'
    subprocess.run(['overturemaps','download','--bbox='+','.join(map(str,bounds)),'-f','geojson','--type=building','-o',str(dest)],check=True)
    data=json.loads(dest.read_text())
    for f in data['features']:
        if not f.get('geometry'): continue
        g=shape(f['geometry']).buffer(0)
        for poly in ([g] if g.geom_type=='Polygon' else getattr(g,'geoms',[])):
            if poly.geom_type!='Polygon' or poly.area<=0: continue
            if any(poly.intersection(osm[i]).area/poly.area>0.25 for i in tree.query(poly)): continue
            props=f.get('properties') or {}
            h=props.get('height')
            known=isinstance(h,(int,float)) and math.isfinite(h) and h>0
            if not known: h=9
            ring=[[lat,lon] for lon,lat in poly.simplify(0.000005,preserve_topology=True).exterior.coords]
            if len(ring)>=4: added.append(dict(ring=ring,height=max(2,min(300,h)),source='Overture height' if known else 'Overture estimate'))
assert data['features'], 'Empty Overture response'
out={'source':'Overture Maps buildings; see https://docs.overturemaps.org/attribution/','osm_count':len(osm),'buildings':added}
Path('data/dense.json').write_text(json.dumps(out,separators=(',',':')))
print('OSM',len(osm),'Overture additional',len(added))
