# npm 꾸러미 ara3d-data 1.4.0의 assets 폴더(MakeHuman 사람 자료, CC0)를 읽어요. 폴더 자리는 ASSETS 환경변수로 알려 줘요.
import json,os,struct,gzip,numpy as np
D=os.path.join(os.environ.get('ASSETS','package/assets'),'')
T={'Uint32Array':'<u4','Uint16Array':'<u2','Uint8Array':'u1','Float32Array':'<f4','Int16Array':'<i2','Int8Array':'i1','Int32Array':'<i4'}
def load(f):
    b=gzip.open(D+f).read(); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); o=8+n; o=(o+3)//4*4
    a={}
    for x in h['arrays']:
        t=np.dtype(T[x['type']]); a[x['name']]=np.frombuffer(b,t,x['length'],o+x['offset'])
    return h['meta'],a
