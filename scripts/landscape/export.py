# File role: Step 3 of the homepage landscape: saves the .raw layers as assets/img/hero/*.webp.
# Usage: python3 export.py (in the folder with the .raw files; needs numpy and Pillow)
import numpy as np,sys
from PIL import Image, ImageFilter
def rd(f):
    b=open(f,'rb').read();w,h=np.frombuffer(b[:8],'i4');a=np.frombuffer(b[8:],'u1').reshape(h,w,4).copy();return a
def bleed(a):
    # give empty pixels a neutral colour so edges never show a light fringe
    m=a[...,3]==0;a[m,:3]=np.median(a[a[...,3]>200][:,:3],axis=0).astype('u1') if m.any() else 0;return Image.fromarray(a)
import os;O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','assets','img','hero','')
m=bleed(rd('mountain.raw'));t=bleed(rd('trees.raw'));c=Image.fromarray(rd('clouds.raw'))
k=dict(method=6,alpha_quality=92)
m.save(O+'mountain.webp',quality=80,**k);m.crop((1150,0,2450,700)).save(O+'mountain-small.webp',quality=80,**k)
t.save(O+'trees.webp',quality=78,**k);t.resize((1280,480),Image.LANCZOS).save(O+'trees-small.webp',quality=78,**k)
c.filter(ImageFilter.GaussianBlur(1)).resize((1400,409),Image.LANCZOS).save(O+'clouds.webp',quality=82,method=6,alpha_quality=100)
