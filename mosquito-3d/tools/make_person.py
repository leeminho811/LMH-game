# MakeHuman(CC0) 사람을 게임용 person.js로 뽑아요.
import sys,json,base64,io
from human import *; from recipe import build; from uvmap import comps,quads
from PIL import Image,ImageDraw,ImageFilter
from scipy.spatial import cKDTree
OUT=sys.argv[1]; Z0=1.0
h=build(); H=h.V[:, :].copy()
BED=lambda v: np.stack([v[...,0],v[...,2],-v[...,1]+Z0],-1)
J={n:BED(h.joint(n)) for n in h.m['joints']}
MB=h.m['bones']; names=[b['name'] for b in MB]
# ---- 뼈 줄이기 (R은 +x, 곧 MakeHuman의 L) ----
R=[];rid={}
def bone(i,up): rid[i]=len(R); R.append(dict(id=i,up=up))
bone('hips',None);bone('spine','hips');bone('chest','spine');bone('neck','chest');bone('head','neck');bone('jaw','head')
for s in 'RL':
    bone('eye'+s,'head');bone('clav'+s,'chest');bone('arm1'+s,'clav'+s);bone('arm'+s,'clav'+s);bone('fore'+s,'arm'+s);bone('fore2'+s,'fore'+s);bone('hand'+s,'fore2'+s)
    for f in range(1,6):
        for k in range(1,4): bone(f'f{f}{k}{s}', 'hand'+s if k==1 else f'f{f}{k-1}{s}')
    bone('thigh1'+s,'hips');bone('thigh'+s,'hips');bone('shin'+s,'thigh'+s);bone('foot'+s,'shin'+s);bone('toe'+s,'foot'+s)
def to(n):
    b,_,sd=n.partition('.'); s={'L':'R','R':'L','':''}[sd]
    if b in('root','pelvis','spine05'): return 'hips'
    if b in('spine04','spine03'): return 'spine'
    if b in('spine02','spine01','breast'): return 'chest'
    if b.startswith('neck'): return 'neck'
    if b in('jaw','special04','oris01','oris02','oris06','oris07') or b.startswith('tongue'):
        if b=='oris06' and s=='': return 'head'
        return 'jaw'
    if b=='eye': return 'eye'+s
    if b in('clavicle','shoulder01'): return 'clav'+s
    if b=='upperarm01': return 'arm1'+s
    if b=='upperarm02': return 'arm'+s
    if b=='lowerarm01': return 'fore'+s
    if b=='lowerarm02': return 'fore2'+s
    if b=='wrist' or b.startswith('metacarpal'): return 'hand'+s
    if b.startswith('finger'): return f'f{b[6]}{b[8]}{s}'
    if b=='upperleg01': return 'thigh1'+s
    if b=='upperleg02': return 'thigh'+s
    if b.startswith('lowerleg'): return 'shin'+s
    if b=='foot': return 'foot'+s
    if b.startswith('toe'): return 'toe'+s
    return 'head'
mp=np.array([rid[to(n)] for n in names]); NB=len(R)
W=np.zeros((len(H),NB)); off=h.a['wOff']
row=np.repeat(np.arange(len(H)),np.diff(off.astype(np.int64))); np.add.at(W,(row,mp[h.a['wBone']]),h.a['wVal']); 
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
# ---- 표정 ----
RACE={'asian':.75,'caucasian':.25}
UNITS={'close':{'eye-left-closure':1,'eye-right-closure':1},'wide':{'eye-left-opened-up':1,'eye-right-opened-up':1},'mad':{'eyebrows-left-down':1,'eyebrows-right-down':1,'nose-left-elevation':.35,'nose-right-elevation':.35},'up':{'eyebrows-left-up':1,'eyebrows-right-up':1},
 'open':{'mouth-open':1},'grit':{'mouth-retraction':.7,'mouth-part-later':.6},'pucker':{'mouth-protusion':.7,'mouth-pursing':.5}}
MD={}
for k,u in UNITS.items():
    D_=np.zeros_like(H)
    for n,w in u.items():
        for r,q in RACE.items():
            i,d=h.delta(f'expression/units/{r}/{n}'); np.add.at(D_,i,d*w*q)
    MD[k]=np.stack([D_[:,0],D_[:,2],-D_[:,1]],-1)
VB=BED(H)
# ---- 조각 모으기 ----
class Part: pass
def mk(name,V,F,U,uv,W_,M=None,extra=None):
    p=Part(); used=np.unique(np.concatenate([np.array(q) for q in F])); re=-np.ones(len(V),int); re[used]=np.arange(len(used))
    uu=np.unique(np.concatenate([np.array(q) for q in U])); ru=-np.ones(len(uv),int); ru[uu]=np.arange(len(uu))
    q4=lambda F,r: np.array([[r[x] for x in (q if len(q)==4 else [*q,q[-1]])] for q in F])
    p.name=name;p.V=V[used];p.F=q4(F,re);p.U=q4(U,ru);p.uv=uv[uu];p.W=W_[used];p.M={k:v[used] for k,v in (M or {}).items() if np.abs(v[used]).max()>.002};p.extra=None if extra is None else extra[uu];return p
def prox(f):
    P,m,a,r,w=proxy(h,f); F,U=quads(a); Wp=(W[r]*w[...,None]).sum(1); Wp=np.maximum(Wp,0); Wp/=np.maximum(Wp.sum(1,keepdims=True),1e-9)
    return BED(P),F,U,a['uvs'].reshape(-1,2).copy(),Wp,{k:(v[r]*w[...,None]).sum(1) for k,v in MD.items()},a
def normals(V,F):
    N=np.zeros_like(V); F=np.asarray(F); 
    for a,b,c in((0,1,2),(0,2,3)):
        n=np.cross(V[F[:,b]]-V[F[:,a]],V[F[:,c]]-V[F[:,a]])
        for k in(a,b,c): np.add.at(N,F[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
parts=[]
SH=J['upperarm01.L____head']; EL=J['lowerarm01.L____head']; WR=J['wrist.L____head']; HIP=J['upperleg01.L____head']; KN=J['lowerleg01.L____head']
# 티셔츠: 조각마다 줄무늬 자리를 정해요
P,F,U,uv,Wp,M,a=prox('outfit_male_casualsuit06'); c=comps(len(P),F); cu=comps(len(uv),U)
sizes={i:n for i,n in zip(*np.unique([c[q[0]] for q in F],return_counts=True))}; shirtC=max(sizes,key=sizes.get); pantC=min(sizes,key=sizes.get)
sF=[(q,u) for q,u in zip(F,U) if c[q[0]]==shirtC]
isl,n=np.unique([cu[u[0]] for q,u in sF],return_counts=True); order=[i for _,i in sorted(zip(-n,isl))]; body2,slv=order[:2],order[2:]
v_of=np.zeros(len(uv),int)
for q,u in zip(F,U):
    for x,y in zip(q,u): v_of[y]=x
stripe=np.zeros(len(uv)); kind=np.zeros(len(uv))
for i in range(len(uv)):
    p=P[v_of[i]]
    if cu[i] in slv: q=p.copy(); q[0]=abs(q[0]); d=(EL-SH)/np.linalg.norm(EL-SH); stripe[i]=20+np.dot(q-SH,d)
    else: stripe[i]=-p[2]
uv2=uv.copy(); uv2[:,1]=(uv[:,1]-.585)/.415
parts.append(mk('shirt',P,[q for q,_ in sF],[u for _,u in sF],uv2,Wp,None,stripe)); shirtV=P
# 반바지: 바지를 허벅지 가운데서 자르고 밑단을 넓혀요
pF=[(q,u) for q,u in zip(F,U) if c[q[0]]==pantC]; CUT=.50
def along(p): q=p.copy(); q[:,0]=np.abs(q[:,0]); d=KN-HIP; return ((q-HIP)@d)/(d@d)
al=along(P); keep=[(q,u) for q,u in pF if max(al[x] for x in q)<CUT+.075 and min(al[x] for x in q)<CUT]
PS=P.copy(); d=KN-HIP
for x in set(k for q,_ in keep for k in q):
    s=1 if PS[x,0]>0 else -1; t=min(al[x],CUT); ax=HIP+d*al[x]; ax=ax*np.array([s,1,1]); r=PS[x]-ax
    g=np.clip(al[x]/CUT,0,1); PS[x]=ax+r*(1.05+.24*g**1.5)
    if al[x]>CUT: PS[x]=PS[x]-d*np.array([s,1,1])*(al[x]-CUT)
parts.append(mk('shorts',PS,[q for q,_ in keep],[u for _,u in keep],uv,Wp))
# 몸: 옷 속은 빼요
fv=h.a['faceVerts'].reshape(-1,4).astype(int); fu=h.a['faceUVs'].reshape(-1,4).astype(int)
bi=np.arange(len(VB)); armt=np.zeros(len(VB)); q=VB.copy(); q[:,0]=np.abs(q[:,0]); d1=EL-SH; armt=((q-SH)@d1)/np.linalg.norm(d1)
hem=np.percentile(np.dot(np.where(P[[x for q_,u_ in sF for x,y in zip(q_,u_) if cu[y] in slv]]*np.array([1,1,1])==0,0,np.abs(P[[x for q_,u_ in sF for x,y in zip(q_,u_) if cu[y] in slv]])*np.array([1,0,0])+P[[x for q_,u_ in sF for x,y in zip(q_,u_) if cu[y] in slv]]*np.array([0,1,1]))-SH,d1/np.linalg.norm(d1)),99)
print('소매 끝',round(hem,2))
tors=W[:,[rid[x] for x in ('hips','spine','chest','clavR','clavL','thigh1R','thigh1L','arm1R','arm1L')]].sum(1); legal=along(VB); armw=W[:,[rid[x] for x in ('armR','armL')]].sum(1); legw=W[:,[rid[x] for x in('thighR','thighL')]].sum(1)
collar=np.array([p[2] for p in P[[x for q_,_ in sF for x in q_]]]).min(); print('목둘레 z',round(collar,2))
tree=cKDTree(P[np.unique([x for q_,_ in sF for x in q_])]); nearS,_=tree.query(VB)
hide=((tors>.55)&(VB[:,2]>collar+1.15)&(np.abs(VB[:,0])<9)&(VB[:,2]<HIP[2]+1.0))|((armw>.45)&(armt<hem-.55))|((legw>.45)&(legal<CUT-.40))
hide&=~((W[:,rid['neck']]>.1)|(W[:,rid['head']]>.01))
body=[i for i in range(len(fv)) if not hide[fv[i]].all()]
parts.insert(0,mk('body',VB,fv[body].tolist(),fu[body].tolist(),h.a['uvs'].reshape(-1,2),W,MD)); print('몸 면',len(fv),'→',len(body))
# 눈: 투명한 각막은 빼요
P2,F,U,uv,Wp,M,a=prox('eyes_high-poly'); im=np.array(Image.open(D+'textures/eyes_brown.png').convert('RGBA'))
A=lambda t: im[min(int((1-t[1])*im.shape[0]),im.shape[0]-1),min(int(t[0]*im.shape[1]),im.shape[1]-1),3]
Wp=np.zeros_like(Wp); Wp[P2[:,0]>0,rid['eyeR']]=1; Wp[P2[:,0]<=0,rid['eyeL']]=1
E=[(q,u) for q,u in zip(F,U) if np.mean([A(uv[k]) for k in u])>100]; print('눈 면',len(F),len(E)); parts.append(mk('eyes',P2,[q for q,_ in E],[u for _,u in E],uv,Wp))
BROW,LASH,HAIR='eyebrows_eyebrow006','eyelashes_eyelashes02','hair_culturalibre_hair_02'
for nm,f in[('brows',BROW),('lashes',LASH),('teeth','teeth_teeth_base'),('tongue','tongue_tongue01'),('hair',HAIR)]:
    V_,F,U,uv,Wp,M,a=prox(f)
    if nm in('hair',): M=None
    if nm=='tongue': Wp[:]=0; Wp[:,rid['jaw']]=1
    parts.append(mk(nm,V_,F,U,uv,Wp,M))
# 재킷: 팔을 내려서 옷걸이에 걸어요 (방 좌표: 위가 +y)
Pj,mj,aj,rj,wj=proxy(h,'outfit_male_casualsuit05'); F,U=quads(aj); cj=comps(len(Pj),F); big=[c0 for c0,n0 in zip(*np.unique([cj[q[0]] for q in F],return_counts=True)) if n0==1600][0]
Wj=(W[rj]*wj[...,None]).sum(1); Pj=BED(Pj)
def rot(v,o,ax,ang):
    ax=ax/np.linalg.norm(ax); v=v-o; return v*np.cos(ang)+np.cross(ax,v)*np.sin(ang)+ax*(v@ax)[:,None]*(1-np.cos(ang))+o
Q=Pj*0; tot=np.zeros(len(Pj))
def align(a,b): a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); return np.cross(a,b),np.arccos(np.clip(a@b,-1,1))
for s,sg in(('R',1),('L',-1)):
    m_=np.array([sg,1,1]); S_,E_,W_=SH*m_,EL*m_,WR*m_
    ax,an=align(E_-S_,np.array([.2*sg,-.02,1.])); up=lambda v:rot(v,S_,ax,an)
    w=Wj[:,[rid['arm'+s],rid['arm1'+s]]].sum(1); Q+=up(Pj)*w[:,None]; tot+=w
    E1=up(E_[None])[0]; W1=up(W_[None])[0]; ax2,an2=align(W1-E1,np.array([.03*sg,.16,1.])); lo=lambda v:rot(up(v),E1,ax2,an2)
    w=Wj[:,[i for i in range(NB) if R[i]['id'].endswith(s) and R[i]['id'][:4] in('fore','hand') or (R[i]['id'][0]=='f' and R[i]['id'][1].isdigit() and R[i]['id'].endswith(s))]].sum(1); Q+=lo(Pj)*w[:,None]; tot+=w
Q+=Pj*np.maximum(1-tot,0)[:,None]
jF=[(q,u) for q,u in zip(F,U) if cj[q[0]]==big]; Qr=np.stack([Q[:,0],-Q[:,2],Q[:,1]],-1); parts.append(mk('jacket',Qr,[q for q,_ in jF],[u for _,u in jF],aj['uvs'].reshape(-1,2),W[:len(Qr)]*0+np.eye(NB)[0]))
# ---- 거리 격자 ----
def sample(V,F,step=.07):
    F=np.asarray(F); N=normals(V,F); Ps=[];Ns=[]
    for t in((0,1,2),(0,2,3)):
        A_,B_,C_=(V[F[:,k]] for k in t); nA,nB,nC=(N[F[:,k]] for k in t); L=np.maximum(np.linalg.norm(B_-A_,axis=1),np.linalg.norm(C_-A_,axis=1)); 
        for n in range(1,9):
            m=(np.ceil(L/step).clip(1,8)==n)
            if not m.any(): continue
            for i in range(n+1):
                for j in range(n+1-i):
                    a_,b_=i/n,j/n; Ps.append(A_[m]*(1-a_-b_)+B_[m]*a_+C_[m]*b_); Ns.append(nA[m]*(1-a_-b_)+nB[m]*a_+nC[m]*b_)
    return np.concatenate(Ps),np.concatenate(Ns)
def field(V,F):
    p,n=sample(V,F); t=cKDTree(p)
    def f(q):
        d,i=t.query(q,k=4); s=np.sign(((q[:,None]-p[i])*n[i]).sum(-1).sum(1)); return d[:,0]*np.where(s==0,1,s)
    return f
fs=field(VB,fv[:]); by={p.name:p for p in parts}; shirt,shorts,hair=by['shirt'],by['shorts'],by['hair']
fc=field(shirt.V,shirt.F); fk=field(shorts.V,shorts.F); hp,hn=sample(hair.V,hair.F); ht=cKDTree(hp)
hem_z=shorts.V
GR=dict(hips=['hips','thigh1R','thigh1L'],spine=['spine'],chest=['chest','clavR','clavL'],neck=['neck'],head=['head','jaw'])
for s in 'RL': GR.update({'arm'+s:['arm1'+s,'arm'+s],'fore'+s:['fore'+s,'fore2'+s],'hand'+s:['hand'+s],'thigh'+s:['thigh'+s],'shin'+s:['shin'+s],'foot'+s:['foot'+s,'toe'+s]})
grids={}; G=.17; real=np.zeros(len(VB),bool); real[np.unique(fv)]=True
for g,bs in GR.items():
    w=W[:,[rid[b] for b in bs]].sum(1); m=real&(w>.5); lo=VB[m].min(0)-.55; hi=VB[m].max(0)+.55; n=np.ceil((hi-lo)/G).astype(int)+1
    ax=[lo[k]+np.arange(n[k])*G for k in range(3)]; q=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)
    ds=fs(q); dc=np.full(len(q),9.)
    if g in('hips','spine','chest') or g[:3]=='arm': dc=np.minimum(dc,fc(q))
    if g in('hips',) or g[:5]=='thigh': dc=np.minimum(dc,fk(q)-.02)
    if g=='head': dc=np.minimum(dc,ht.query(q)[0]-.1)
    e=lambda d: np.clip(np.round(d*100),-127,127).astype(np.int8)
    grids[g]=(lo,n,e(ds),e(dc)); 
print('격자',sum(int(np.prod(x[1])) for x in grids.values()))
# ---- 구석진 곳의 그늘 ----
allp=np.concatenate([sample(VB,fv)[0],sample(shirt.V,shirt.F)[0],sample(shorts.V,shorts.F)[0]]); 
def shade(p,fn):
    N=normals(p.V,p.F); a=np.zeros(len(p.V)); tw=0
    for r,w in((.05,1),(.12,1),(.25,.8),(.5,.5)): a+=w*np.clip(fn(p.V+N*r)/r,0,1); tw+=w
    a=a/tw; F=p.F
    for _ in range(2): # 이웃과 섞기
        t=np.zeros_like(a); c=np.zeros_like(a)
        for i,j in((0,1),(1,2),(2,3),(3,0)): np.add.at(t,F[:,i],a[F[:,j]]); np.add.at(c,F[:,i],1); np.add.at(t,F[:,j],a[F[:,i]]); np.add.at(c,F[:,j],1)
        a=a*.5+.5*t/np.maximum(c,1)
    return a
fj=field(by['jacket'].V,by['jacket'].F); both=lambda q: np.minimum(fs(q),np.minimum(np.where(np.abs(fc(q))>.01,fc(q),9),9))
AO={'body':shade(by['body'],fs),'shirt':shade(by['shirt'],fc),'shorts':shade(by['shorts'],fk),'jacket':shade(by['jacket'],fj)}
for n_ in('teeth','tongue','hair'): AO[n_]=shade(by[n_],fs) if n_!='hair' else None
# ---- 담기 ----
blob=bytearray()
def put(a,t):
    while len(blob)%4: blob.append(0)
    o=len(blob); a=np.ascontiguousarray(a).astype(t); blob.extend(a.tobytes()); return [o,int(a.size),{'<i2':'i16','<u2':'u16','u1':'u8','i1':'i8'}[t]]
meta=dict(bones=R,joints={k:[round(float(x),4) for x in v] for k,v in J.items() if any(k.startswith(z) for z in('root','spine','neck','head','jaw','eye.','clav','shoulder','upperarm','lowerarm','wrist','metacarpal','finger','upperleg','lowerleg','foot','toe','pelvis'))},parts={},grids={},cut=CUT)
for p in parts:
    o=dict(n=len(p.V),pos=put(np.round(p.V*2500),'<i2'),f=put(p.F,'<u2'),u=put(p.U,'<u2'),uv=put(np.round(np.clip(p.uv,0,1)*65535),'<u2'))
    if p.name!='jacket':
        i=np.argsort(-p.W,1)[:,:4]; w=np.take_along_axis(p.W,i,1); w/=w.sum(1,keepdims=True); w8=np.floor(w*255).astype(int); w8[:,0]+=255-w8.sum(1); o['bi']=put(i,'u1'); o['bw']=put(w8,'u1')
    if AO.get(p.name) is not None: o['ao']=put(np.round(np.clip(AO[p.name],0,1)*255),'u1')
    if p.M:
        o['m']={}
        for k,v in p.M.items(): j=np.where(np.abs(v).max(1)>.0004)[0]; o['m'][k]=[put(j,'<u2'),put(np.round(v[j]*10000),'<i2')]
    if p.extra is not None: o['x']=put(np.round(p.extra*1000),'<i2')
    meta['parts'][p.name]=o; print(p.name,len(p.V),len(p.F),list(p.M),p.V.min(0).round(2),p.V.max(0).round(2))
for g,(lo,n,a_,b_) in grids.items(): meta['grids'][g]=dict(lo=[round(float(x),4) for x in lo],n=[int(x) for x in n],h=G,skin=put(a_,'i1'),cloth=put(b_,'i1') if b_.min()<127 else None)
# ---- 그림 ----
def webp(im,q,**k): b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=6,**k); return b.getvalue()
tex={}
sk=Image.open(D+'textures/skin_middleage_asian_male.jpg').convert('RGB'); base=sk.getpixel((1900,200)); S2=2048
mask=Image.new('L',(S2,S2),0); dr=ImageDraw.Draw(mask)
for u in by['body'].U: dr.polygon([(by['body'].uv[k][0]*S2,(1-by['body'].uv[k][1])*S2) for k in u],fill=255)
mask=mask.filter(ImageFilter.MaxFilter(13)); flat=Image.new('RGB',(S2,S2),base); flat.paste(sk,(0,0),mask); tex['skin']=webp(flat,93)
def T(f,size,q,crop=None,mode='RGBA'):
    im=Image.open(D+'textures/'+f).convert(mode)
    if crop: im=im.crop(tuple(int(c*s) for c,s in zip(crop,im.size*2)))
    return webp(im.resize(size,Image.LANCZOS),q)
tex['hair']=T(HAIR+'.png',(1024,1024),82); tex['brows']=T(BROW+'.png',(512,512),85); tex['lashes']=T(LASH+'.png',(512,512),85); tex['eyes']=T('eyes_brown.png',(512,512),88); tex['teeth']=T('teeth_teeth_base.png',(512,512),80,mode='RGB'); tex['tongue']=T('tongue_tongue01.jpg',(256,256),80,mode='RGB')
tex['shirtN']=T('outfit_male_casualsuit06_normal.jpg',(1024,425),86,(0,0,1,.415),'RGB'); tex['jacketN']=T('outfit_male_casualsuit05_normal.jpg',(1024,1024),82,None,'RGB')
b64=lambda b: base64.b64encode(bytes(b)).decode()
js='// MakeHuman 자료(CC0 1.0, makehumancommunity.org)로 조합한 사람. tools/make_person.py가 만들어요.\nwindow.PERSON='+json.dumps(meta,separators=(',',':'))+';\nPERSON.bin="'+b64(blob)+'";\nPERSON.tex='+json.dumps({k:b64(v) for k,v in tex.items()})+';\n'
open(OUT,'w').write(js); print({k:len(v)//1024 for k,v in tex.items()},'bin',len(blob)//1024,'js',len(js)//1024)
