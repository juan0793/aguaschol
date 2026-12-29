# Anota en backend/data/ciudad-tablero.json el número de manzana de cada polígono (tercer dato),
# para que Buscar clave lleve la vista a la manzana escrita. Solo números: el repositorio es público.
# Fuentes locales (SIG-CHOL): los puntos de catastro, por su clave, y el texto del plano.
#   python backend/scripts/ubicar_manzanas.py <carpeta con los .gpkg>
# Un punto a 12 m o menos vota por su manzana. Gana la mayoría si es del mismo barrio y tiene dos
# puntos o coincide con el texto; sin puntos vale el texto. Si dos polígonos dicen lo mismo, queda
# el que tiene más puntos.
import json
import math
import os
import sqlite3
import struct
import sys
from collections import Counter, defaultdict

CARPETA = sys.argv[1]
CIUDAD = os.path.join(os.path.dirname(__file__), "..", "data", "ciudad-tablero.json")
DX, DY = 477400, 1474500  # origen de los metros locales del plano (UTM 16N)
K = 60

con = lambda f: sqlite3.connect(f"file:{os.path.join(CARPETA, f)}.gpkg?mode=ro".replace("\\", "/"), uri=True)

def wkb(b):
    fl=b[3];  env=[0,32,48,48,64][(fl>>1)&7];  return b[8+env:]
def geom(w,o=0):
    e='<' if w[o] else '>';  t=struct.unpack_from(e+'I',w,o+1)[0];  o+=5
    base=t%1000 if t<1e6 else (t&0xff);  dim=2+(1 if (t//1000)in(1,2) and t<1e6 or t&0x80000000 else 0)+(2 if t//1000==3 and t<1e6 else 0)
    def pts(o,n):
        return [struct.unpack_from(e+'dd',w,o+i*8*dim) for i in range(n)],o+n*8*dim
    if base==1: p,o=pts(o,1);  return p,o
    if base==2:
        n=struct.unpack_from(e+'I',w,o)[0];  return pts(o+4,n)
    if base==3:
        k=struct.unpack_from(e+'I',w,o)[0];  o+=4;  r=None
        for i in range(k):
            n=struct.unpack_from(e+'I',w,o)[0];  p,o=pts(o+4,n);  r=r or p
        return r,o
    n=struct.unpack_from(e+'I',w,o)[0];  o+=4;  best=[]
    for i in range(n):
        p,o=geom(w,o)
        if len(p)>len(best): best=p
    return best,o
def utm(lat,lon):
    a=6378137.0; f=1/298.257223563; e2=f*(2-f); k0=.9996; l0=math.radians(-87); p=math.radians(lat); l=math.radians(lon)
    N=a/math.sqrt(1-e2*math.sin(p)**2); T=math.tan(p)**2; ep=e2/(1-e2); C=ep*math.cos(p)**2; A=(l-l0)*math.cos(p)
    M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*math.sin(4*p)-(35*e2**3/3072)*math.sin(6*p))
    return 500000+k0*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120), k0*(M+N*math.tan(p)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep)*A**6/720))

with open(CIUDAD, encoding="utf-8") as entrada:
    DATOS = json.load(entrada)
C = DATOS["m"]
bb = lambda p: (min(a[0] for a in p), min(a[1] for a in p), max(a[0] for a in p), max(a[1] for a in p))
P=[]
for c,g in con('BD_CatastroUsuarios').execute('select catastral2,geom from bd_catastrousuarios'):
    d=''.join(x for x in str(c or '') if x.isdigit())
    if not 7<=len(d)<=9: continue
    lon,lat=geom(wkb(g))[0][0]
    x,y=utm(lat,lon)
    if x!=x or y!=y: continue
    P.append((str(int(d[:-6])).zfill(2),d[-6:-4],d[-4:-2],x-DX,DY-y))
T=[]
for t,g in con('Texto_Manzanas').execute('select Text,geom from texto_manzanas_choluteca'):
    x,y=geom(wkb(g))[0][0]; T.append((str(t or '').strip(),x-DX,DY-y))
def dentro(p,x,y):
    r=False;j=len(p)-1
    for i in range(len(p)):
        a,b=p[i],p[j]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]: r=not r
        j=i
    return r
def dist(p,x,y):
    if dentro(p,x,y): return 0
    m=9e9
    for i in range(len(p)):
        a,b=p[i-1],p[i];ux,uy=b[0]-a[0],b[1]-a[1];L=ux*ux+uy*uy or 1;t=max(0,min(1,((x-a[0])*ux+(y-a[1])*uy)/L))
        m=min(m,math.hypot(x-a[0]-t*ux,y-a[1]-t*uy))
    return m
G=defaultdict(list)
for i,m in enumerate(C):
    x0,y0,x1,y1=bb(m[1])
    for a in range(int((x0-15)//K),int((x1+15)//K)+1):
        for b in range(int((y0-15)//K),int((y1+15)//K)+1): G[a,b].append(i)
votos=defaultdict(Counter)
for b,z,l,x,y in P:
    c=sorted((dist(C[i][1],x,y),i) for i in G[int(x//K),int(y//K)])
    if c and c[0][0]<=12: votos[c[0][1]][b,z]+=1
txt={}
for t,x,y in T:
    for i in G[int(x//K),int(y//K)]:
        if dentro(C[i][1],x,y): txt.setdefault(i,[]).append(t)

asignadas = defaultdict(list)
for i, m in enumerate(C):
    voto = votos.get(i)
    texto = [t.zfill(2) for t in txt.get(i, []) if t.isdigit() and int(t)]
    propios = {z: n for (b, z), n in (voto or {}).items() if b == m[0]}
    if propios:
        z, n = max(propios.items(), key=lambda a: a[1])
        if n / sum(voto.values()) >= 0.5 and (n >= 2 or z in texto):
            asignadas[m[0], z].append((n, i))
        elif texto and texto[0] in propios:
            asignadas[m[0], texto[0]].append((propios[texto[0]], i))
    elif texto and not voto and m[0]:
        asignadas[m[0], texto[0]].append((0, i))
for m in C:
    del m[2:]
for (_, z), lista in asignadas.items():
    C[max(lista)[1]].append(z)
DATOS["nota"] = ("Manzanas [codigo de barrio, puntos, numero de manzana si se conoce] y quebradas, en metros locales "
                 "(x al este, y al sur). Sale del SIG; no trae redes ni datos de abonados.")
with open(CIUDAD, "w", encoding="utf-8", newline="") as salida:
    json.dump(DATOS, salida, ensure_ascii=False, separators=(",", ":"))
buenos = sum((b, z) in asignadas for b, z, *_ in P)
print(f"{len(asignadas)} manzanas ubicadas; {buenos} de {len(P)} puntos de catastro caen en una")
