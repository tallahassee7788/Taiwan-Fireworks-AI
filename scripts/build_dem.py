import json, math, io, urllib.request
from PIL import Image
from pathlib import Path
# Public AWS Terrain Tiles, Terrarium encoding. Regional grid, zoom 11.
z=11
def tile(lat,lon):
    return (lon+180)/360*2**z,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z
west,south,east,north=121.05,24.95,121.75,25.45
x0,y0=tile(north,west);x1,y1=tile(south,east)
tiles={}
for x in range(int(x0),int(x1)+1):
    for y in range(int(y0),int(y1)+1):
        url=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
        with urllib.request.urlopen(url,timeout=60) as r:
            im=Image.open(io.BytesIO(r.read())).convert('RGB')
            assert im.size==(256,256)
            tiles[x,y]=im
step=.002
nx=round((east-west)/step)+1;ny=round((north-south)/step)+1
values=[]
for j in range(ny):
    for i in range(nx):
        x,y=tile(south+j*step,west+i*step)
        r,g,b=tiles[int(x),int(y)].getpixel((int(x%1*256),int(y%1*256)))
        values.append(round(r*256+g+b/256-32768))
assert len(values)==nx*ny and max(values)>100 and min(values)<100
Path('data').mkdir(exist_ok=True)
Path('data/dem.json').write_text(json.dumps(dict(source='AWS Terrain Tiles / Mapzen Terrarium',zoom=z,west=west,south=south,step=step,nx=nx,ny=ny,values=values),separators=(',',':')))
