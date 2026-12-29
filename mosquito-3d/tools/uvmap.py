import sys
from human import *
from recipe import build
from PIL import Image,ImageDraw
def comps(n,F):
    p=list(range(n))
    def f(x):
        while p[x]!=x: p[x]=p[p[x]]; x=p[x]
        return x
    for q in F:
        for k in q[1:]:
            a,b=f(q[0]),f(k)
            if a!=b: p[a]=b
    r=np.array([f(i) for i in range(n)]); return r
def quads(a):
    o=0;F=[];U=[]
    for s in a['faceSizes']: s=int(s); F.append([int(x) for x in a['faceVerts'][o:o+s]]); U.append([int(x) for x in a['faceUVs'][o:o+s]]); o+=s
    return F,U
if __name__=='__main__':
    h=build()
    for f,t in [('outfit_male_casualsuit06','outfit_male_casualsuit06'),('outfit_male_casualsuit05','outfit_male_casualsuit05')]:
        P,m,a,r,w=proxy(h,f); F,U=quads(a); uv=a['uvs'].reshape(-1,2)
        c=comps(len(P),F); cu=comps(len(uv),U)
        ids,cnt=np.unique([c[q[0]] for q in F],return_counts=True)
        print(f,len(P),len(F)); 
        for i,k in zip(ids,cnt):
            v=P[c==i]; print('  comp',i,k,'faces',v.min(0).round(2),v.max(0).round(2))
        ids,cnt=np.unique([cu[q[0]] for q in U],return_counts=True)
        for i,k in sorted(zip(ids,cnt),key=lambda x:-x[1])[:16]:
            vs=[q for q,u in zip(F,U) if cu[u[0]]==i]; v=P[np.unique(np.concatenate([np.array(q) for q in vs]))]; print('  uvisle',i,k,v.min(0).round(2),v.max(0).round(2),uv[cu==i].min(0).round(2),uv[cu==i].max(0).round(2))
        im=Image.open(D+'textures/'+t+'.jpg').convert('RGB'); print(im.size); im=im.resize((900,900)); d=ImageDraw.Draw(im)
        for u in U: d.polygon([(uv[k][0]*900,(1-uv[k][1])*900) for k in u],outline=(255,0,0))
        nm=Image.open(D+'textures/'+t+'_normal.jpg').convert('RGB').resize((900,900)); o=Image.new('RGB',(1800,900)); o.paste(im,(0,0)); o.paste(nm,(900,0)); o.save('uv_'+f+'.png')
