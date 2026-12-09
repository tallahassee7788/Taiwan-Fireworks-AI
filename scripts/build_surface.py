import json, urllib.request
from pathlib import Path
from PIL import Image
from io import BytesIO
# Sentinel-2 cloudless mosaic, EOX public WMS; attribution required.
west,south,east,north=121.39,25.125,121.46,25.19
from urllib.parse import urlencode
url='https://tiles.maps.eox.at/wms?'+urlencode(dict(service='WMS',version='1.1.1',request='GetMap',layers='s2cloudless-2020',styles='',srs='EPSG:4326',bbox=f'{west},{south},{east},{north}',width=512,height=512,format='image/png'))
with urllib.request.urlopen(url,timeout=90) as res: im=Image.open(BytesIO(res.read())).convert('RGB')
assert im.size==(512,512)
im=im.resize((256,256),Image.Resampling.BOX)
assert len(set(im.getdata()))>100
Path('data/surface.json').write_text(json.dumps(dict(west=west,south=south,east=east,north=north,nx=256,ny=256,source='Sentinel-2 cloudless 2020 by EOX, contains modified Copernicus Sentinel data',rgb=[c for p in im.getdata() for c in p]),separators=(',',':')))
