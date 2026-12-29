# MakeHuman(CC0) 자료로 사람 하나를 조합해요.
from pack import *
class Human:
    def __init__(s, macro, mods):
        s.m,s.a=load('base.pack'); s.tm,s.t=load('targets.pack')
        s.V=s.a['positions'].reshape(-1,3).astype(np.float64).copy(); s.used=[]
        for k,w in {**macro,**mods}.items(): s.add(k,w)
    def delta(s,name):
        o,n,q=s.tm['targets'][name]; i=np.cumsum(s.t['idx'][o:o+n].astype(np.int64))
        f=lambda c:(s.t[c+'lo'][o:o+n].astype(np.uint16)|(s.t[c+'hi'][o:o+n].astype(np.uint16)<<8)).astype(np.int16).cumsum().astype(np.int16)*q
        return i,np.stack([f('x'),f('y'),f('z')],1)
    def add(s,name,w):
        if name not in s.tm['targets']: raise KeyError(name)
        i,d=s.delta(name); np.add.at(s.V,i,d*w)
    def joint(s,n): return s.V[s.m['joints'][n]].mean(0)
def macro(age,weight,muscle,race={'asian':1.0},height=0.0):
    A={'young':1-age,'old':age}; W={'averageweight':1-weight,'maxweight':weight} if weight>=0 else {'averageweight':1+weight,'minweight':-weight}
    M={'averagemuscle':1-abs(muscle),'maxmuscle' if muscle>0 else 'minmuscle':abs(muscle)}
    o={}
    for a,x in A.items():
        for r,q in race.items(): o[f'macrodetails/{r}-male-{a}']=x*q
        for w,y in W.items():
            for m,z in M.items():
                o[f'macrodetails/universal-male-{a}-{m}-{w}']=x*y*z
                if height: o[f'macrodetails/height/male-{a}-{m}-{w}-'+('maxheight' if height>0 else 'minheight')]=x*y*z*abs(height)
    return {k:v for k,v in o.items() if v>1e-4}
def proxy(h,f,V=None):
    m,a=load('proxies/'+f+'.pack'); V=h.V if V is None else V
    r=a['refs'].reshape(-1,3); w=a['weights'].reshape(-1,3); o=a['offsets'].reshape(-1,3).copy().astype(np.float64)
    for ax,(p,q,den) in enumerate(m['scale']): o[:,ax]*=abs(V[p][ax]-V[q][ax])/den
    return (V[r]*w[...,None]).sum(1)+o, m, a, r, w
