# Stellt REGEL.gewichte in schnell.js neu ein: python3 schnell-lernen.py genau.json (braucht numpy). Jede Zeile prüft an einem Gottesdienst, der nicht zum Einstellen diente; die letzte Zeile sind die neuen Gewichte
import sys
import json,numpy as np
G=json.load(open(sys.argv[1]))
def sek(s):
    if isinstance(s,(int,float)): return s
    r=0
    for p in s.split(':'): r=r*60+int(p)
    return r
def merk(g):
    b=np.array(g['b'],float); st=np.array(g['stet']); n=len(b)//20; sp=np.sort(b)[int(len(b)*.1)]; gr=sp+33
    lang=np.zeros(len(b),bool); a=None
    for i in range(len(b)+1):
        if i<len(b) and b[i]>=gr:
            if a is None:a=i
        elif a is not None:
            if i-a>=16: lang[a:i]=True
            a=None
    X=[];S=[]
    for s in range(n):
        S.append(lang[s*20:s*20+20].sum()>12); f=[]
        for h in (1.5,5):
            lo=max(0,int((s+.5-h)*20)); hi=min(len(b),int((s+.5+h)*20)); m=~lang[lo:hi]; l=b[lo:hi][m]; t=st[lo:hi][m]
            if len(l)<8: f+=[0,0,0,0]; continue
            q=np.quantile(l,[.2,.5,.8]); f+=[(q[1]-sp)/10,(q[2]-q[0])/10,float((l>q[0]+14).mean()),float(np.median(t))]
        X.append(f)
    return np.array(X),np.array(S)
D=[]
for g in G:
    X,S=merk(g); y=np.full(len(X),-1)
    for k in g['soll']:
        if not k.get('bis'): continue
        a,e=sek(k['von']),sek(k['bis']); mus=k['kat'] in('Chorlied','Gruppenlied','Kinderchor','Orchester','Weitere Lieder','Gemeinsamer Gesang')
        if mus: y[a:e]=1
        elif k['kat'] in('Predigt','Begrüßung/Einleitung') or k['kat']=='Gebet/Abschluss' and 'Vaterunser' not in k['titel']: y[a:e]=0
    D.append((X,S,y))
def fit(ds):
    X=np.vstack([d[0][(d[2]>=0)&~d[1]] for d in ds]); y=np.concatenate([d[2][(d[2]>=0)&~d[1]] for d in ds]); w=np.where(y==1,.5/(y==1).mean(),.5/(y==0).mean()); A=np.c_[X,np.ones(len(X))]; t=np.zeros(A.shape[1])
    for _ in range(12):
        p=1/(1+np.exp(-A@t)); H=(A*(w*p*(1-p))[:,None]).T@A+np.eye(len(t))*1e-2; t-=np.linalg.solve(H,A.T@(w*(p-y))+1e-2*t)
    return t
for i in range(len(D)):
    t=fit(D[:i]+D[i+1:]); X,S,y=D[i]; z=np.c_[X,np.ones(len(X))]@t; m=(y>=0)&~S; print(i,len(X),'Musik richtig %.3f Rede richtig %.3f'%((z[m&(y==1)]>0).mean(),(z[m&(y==0)]<0).mean()), 'Musik still %.3f'%S[y==1].mean())
print(np.round(fit(D),2).tolist())
