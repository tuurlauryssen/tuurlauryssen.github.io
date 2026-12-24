/*
  File role: Step 2 of the homepage landscape: renders mountain, forest, pines and clouds from t.bin.
  Usage: gcc -O3 -march=native -ffast-math -fopenmp scene.c -o scene -lm && ./scene
*/
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define W 4096
#define D 2868
typedef struct{float x,y,z;}V;
static float *H,*F,*SH,*AO; static const float C=20.0f/W, FO=1.25f, CAMH=.004f;
static V v3(float x,float y,float z){V a={x,y,z};return a;} static V add(V a,V b){return v3(a.x+b.x,a.y+b.y,a.z+b.z);} static V mul(V a,V b){return v3(a.x*b.x,a.y*b.y,a.z*b.z);} static V sc(V a,float s){return v3(a.x*s,a.y*s,a.z*s);} static V mx(V a,V b,float t){return add(sc(a,1-t),sc(b,t));}
static float dt(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static V nrm(V a){return sc(a,1/sqrtf(dt(a,a)));}
static float cl(float x){return x<0?0:x>1?1:x;} static float ss(float a,float b,float x){x=cl((x-a)/(b-a));return x*x*(3-2*x);}
static unsigned hsh(int x,int y,int s){unsigned h=x*374761393u+y*668265263u+s*2246822519u;h=(h^(h>>13))*1274126177u;h^=h>>16;h*=2654435761u;return h^(h>>15);}
static float hf(int x,int y,int s){return hsh(x,y,s)/4294967296.f;}
static float g(int x,int y,int s,float fx,float fy){float a=hsh(x,y,s)*(6.2831853f/4294967296.f);return cosf(a)*fx+sinf(a)*fy;}
static float pn(float x,float y,int s){int i=floorf(x),j=floorf(y);float u=x-i,v=y-j,a=u*u*u*(u*(u*6-15)+10),b=v*v*v*(v*(v*6-15)+10);float p=g(i,j,s,u,v),q=g(i+1,j,s,u-1,v),r=g(i,j+1,s,u,v-1),t=g(i+1,j+1,s,u-1,v-1);return 1.5f*(p+(q-p)*a+(r-p)*b+(p-q-r+t)*a*b);}
static float fbm(float x,float y,int o,int s){float a=.5,t=0;for(int i=0;i<o;i++){t+=a*pn(x,y,s+i);float n=1.6f*x+1.2f*y;y=-1.2f*x+1.6f*y;x=n;a*=.5f;}return t;}
static float bl(float*M,float x,float z){float u=(x+10)/C,v=z/C;if(u<1)u=1;if(v<1)v=1;if(u>W-3)u=W-3;if(v>D-3)v=D-3;int i=u,j=v;u-=i;v-=j;float*p=M+(size_t)j*W+i;return (p[0]*(1-u)+p[1]*u)*(1-v)+(p[W]*(1-u)+p[W+1]*u)*v;}
static const V L={.760f,.420f,-.496f}; static const V SUN={4.05f,3.62f,3.00f}, AMB={.22f,.38f,.72f};
static V skyh(float px){float s=ss(-1.1f,1.0f,px);return mx(v3(.60f,.74f,.90f),v3(.84f,.90f,.96f),s);}
static V haze(V c,float d,float h,float px,float lit){float k=1-expf(-fmaxf(0,d-1.0f)*(.020f+.075f*expf(-h*3.0f)));V a=skyh(px);a=mx(a,v3(.46f,.50f,.62f),ss(.1f,1.6f,h)*.65f);return mx(c,a,k);}
static float tone(float x){x*=.86f;x=(x*(2.51f*x+.03f))/(x*(2.43f*x+.59f)+.14f);return powf(cl(x),1/2.2f);}
/* ---- conifer sprites ---- */
#define SW 620
#define SHH 1400
#define NS 14
typedef struct{int w,h;float*a,*l,*o;}Spr; static Spr sp[NS][9];
static unsigned rs; 
#pragma omp threadprivate(rs)
static float rnd(void){rs=rs*1664525u+1013904223u;unsigned h=rs;h^=h>>16;h*=2246822519u;h^=h>>13;return h/4294967296.f;}
static void stroke(float*zb,float*l,float*o,V a,V b,float th,float li,float oc){int w=SW*2,h=SHH*2;float ax=w*.5f+a.x*h*.97f,ay=h-8-a.y*h*.975f,bx=w*.5f+b.x*h*.97f,by=h-8-b.y*h*.975f;int n=1+fmaxf(fabsf(bx-ax),fabsf(by-ay));int r=th*.5f;for(int i=0;i<=n;i++){float t=(float)i/n,z=a.z+(b.z-a.z)*t;int x=ax+(bx-ax)*t,y=ay+(by-ay)*t;for(int q=-r;q<=r;q++)for(int s=-r;s<=r;s++){int X=x+s,Y=y+q;if(X<0||Y<0||X>=w||Y>=h)continue;size_t k=(size_t)Y*w+X;if(z<zb[k]){zb[k]=z;l[k]=li;o[k]=oc;}}}}
static void conifer(int id){rs=id*7919+17;size_t N=(size_t)SW*2*SHH*2;float*zb=malloc(N*4),*l=calloc(N,4),*o=calloc(N,4);for(size_t i=0;i<N;i++)zb[i]=9;
 float Rm=.125f+.060f*rnd(),lean=(rnd()-.5f)*.03f,sparse=rnd()<.4f?.42f:.66f,low=.05f+.10f*rnd();
 for(float t=0;t<.985f;t+=.01f)stroke(zb,l,o,v3(lean*t*t,t,0),v3(lean*(t+.01f)*(t+.01f),t+.01f,0),1+13*(1-t),.25f,.5f);
 V Lt=nrm(v3(L.x,L.y,L.z));float gap=hf(id,1,9)*6.28f;
 for(float t=low;t<.99f;t+=.0058f+.0165f*(1-t)*rnd()){float env=Rm*powf(1-t,1.02f)*(.70f+.30f*ss(low,low+.15f,t))*(.80f+.40f*hf(id,(int)(t*26),12))+.0015f;int nb=5+4*rnd();
  for(int b=0;b<nb;b++){if(rnd()>sparse)continue;float az=rnd()*6.2831853f,len=env*(.55f+.62f*rnd())*(1-.25f*cl(cosf(az-gap)));float ca=cosf(az),sa=sinf(az),up=.35f*ss(.6f,1.f,t)+.05f,dr=(.55f-.25f*t)*(.8f+.5f*rnd());
   V p=v3(lean*t*t,t,0);int seg=5+len*170;for(int s=1;s<=seg;s++){float u=(float)s/seg;float y=t+len*(up*u-dr*u*u+.30f*u*u*u*u);V q=v3(lean*t*t+ca*len*u,y,sa*len*u);
     float oc=.18f+.82f*powf(u,1.1f);V n=nrm(v3(ca*.8f,.45f,sa*.8f));float li=cl(dt(n,Lt)*.85f+.15f);stroke(zb,l,o,p,q,2,li*.6f,oc*.7f);
     float tw=len*.42f*(1-u*.72f)*(.6f+.6f*rnd())+.004f*(1-t);for(int k=-1;k<=1;k+=2){float an=.75f+.35f*rnd();V d=v3(ca*cosf(an)-k*sa*sinf(an),-.42f-.45f*rnd(),sa*cosf(an)+k*ca*sinf(an));d=nrm(d);int nn=1+tw*330;V a=q;
       for(int m=1;m<=nn;m++){float w=(float)m/nn;V e=add(q,sc(d,tw*w));e.y-=tw*w*w*.25f;float jl=.80f+.4f*rnd();V nn2=nrm(add(n,v3((rnd()-.5f)*.9f,(rnd()-.3f)*.9f,(rnd()-.5f)*.9f)));float l2=cl(dt(nn2,Lt)*.9f+.10f)*(.35f+.65f*u);stroke(zb,l,o,a,e,1,l2*jl,oc);
         for(int c=0;c<3;c++){V f=nrm(add(sc(d,.7f),v3(rnd()-.5f,rnd()*.9f-.65f,rnd()-.5f)));float nl=(.0045f+.0045f*rnd())*(.30f+.70f*ss(1.f,.80f,t));stroke(zb,l,o,e,add(e,sc(f,nl)),1,l2*jl*(.7f+.6f*rnd()),oc);}a=e;}}
     p=q;}}}
 int w=SW,h=SHH;for(int m=0;m<9&&h>2;m++){Spr*s=&sp[id][m];s->w=w;s->h=h;s->a=calloc(w*h,4);s->l=calloc(w*h,4);s->o=calloc(w*h,4);
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){float A=0,B=0,O=0;for(int q=0;q<4;q++){int X=x*2+(q&1),Y=y*2+(q>>1);if(m==0){size_t k=(size_t)Y*SW*2+X;if(zb[k]<9){A++;B+=l[k];O+=o[k];}}else{Spr*r=&sp[id][m-1];if(X<r->w&&Y<r->h){int k=Y*r->w+X;A+=r->a[k];B+=r->l[k];O+=r->o[k];}}}int k=y*w+x;s->a[k]=A/4;s->l[k]=B/4;s->o[k]=O/4;}w=(w+1)/2;h=(h+1)/2;}
 free(zb);free(l);free(o);}
static void splat(float*im,float*dep,int iw,int ih,float cx,float by,float hp,int id,int fl,float z,V base,float sun,float amb,float wh,float px){int m=0;while(m<8&&sp[id][m].h>hp*1.35f&&sp[id][m+1].h>2)m++;Spr*s=&sp[id][m];float k=s->h/hp;float wp=s->w/k;int x0=floorf(cx-wp/2),x1=ceilf(cx+wp/2),y0=floorf(by-hp),y1=ceilf(by);
 for(int y=y0<0?0:y0;y<=y1&&y<ih;y++)for(int x=x0<0?0:x0;x<=x1&&x<iw;x++){size_t q=(size_t)y*iw+x;if(z>dep[q]+.03f)continue;float u=(x+.5f-cx+wp/2)*k-.5f,v=(y+.5f-by+hp)*k-.5f;if(fl)u=s->w-1-u;int i=floorf(u),j=floorf(v);if(i<0||j<0||i>=s->w-1||j>=s->h-1)continue;u-=i;v-=j;int n=j*s->w+i;
  #define BI(M) ((M[n]*(1-u)+M[n+1]*u)*(1-v)+(M[n+s->w]*(1-u)+M[n+s->w+1]*u)*v)
  float a=BI(s->a);if(a<.01f)continue;float l=BI(s->l)/a,o=BI(s->o)/a;a=cl(a*1.12f);V c=add(mul(base,sc(SUN,l*sun*.62f)),mul(base,sc(AMB,o*amb)));c=haze(c,z,wh,px,1);float*p=im+q*4;p[0]+=(c.x-p[0])*a;p[1]+=(c.y-p[1])*a;p[2]+=(c.z-p[2])*a;p[3]+=(1-p[3])*a;}}
static void save(const char*f,float*im,int w,int h){/* 2x down, tone, dither */int ow=w/2,oh=h/2;unsigned char*o=malloc(ow*oh*4);for(int y=0;y<oh;y++)for(int x=0;x<ow;x++){float c[4]={0};for(int q=0;q<4;q++){float*p=im+((size_t)(y*2+(q>>1))*w+x*2+(q&1))*4;for(int k=0;k<3;k++)c[k]+=p[k]*p[3];c[3]+=p[3];}for(int k=0;k<3;k++){float v=c[3]>0?c[k]/c[3]:0;o[(y*ow+x)*4+k]=255*tone(v)+hf(x,y,k)*.99f;}o[(y*ow+x)*4+3]=255*c[3]/4+.5f;}FILE*g=fopen(f,"wb");fwrite(&ow,4,1,g);fwrite(&oh,4,1,g);fwrite(o,4,ow*oh,g);fclose(g);free(o);}
typedef struct{float x,z,h,s;int id;}T; static int cmp(const void*a,const void*b){float p=((T*)a)->z,q=((T*)b)->z;return p<q?1:p>q?-1:0;}
int main(int c,char**v){FILE*f;if(c<2){/* any argument: clouds only */size_t N=(size_t)W*D;H=malloc(N*4);F=malloc(N*4);SH=malloc(N*4);AO=malloc(N*4);f=fopen("t.bin","rb");if(fread(H,4,N,f)!=N||fread(F,4,N,f)!=N)return 1;fclose(f);
 #pragma omp parallel for schedule(dynamic,1)
 for(int i=0;i<NS;i++)conifer(i);
 float ll=sqrtf(L.x*L.x+L.z*L.z),sx=L.x/ll,sz=L.z/ll,sl=L.y/ll;
 #pragma omp parallel for schedule(dynamic,32)
 for(int j=0;j<D;j++)for(int i=0;i<W;i++){float x=-10+i*C,z=j*C,h=H[(size_t)j*W+i],s=1;float t=.012f;for(int k=0;k<90&&t<7;k++){float hh=h+.002f+t*sl;if(hh>2.95f)break;float X=x+sx*t,Z=z+sz*t;if(X>9.95f||Z<.02f)break;float d=hh-bl(H,X,Z);s=fminf(s,.5f+d/(t*.030f));if(s<=0)break;t+=fmaxf(.007f,t*.045f);}SH[(size_t)j*W+i]=cl(s);
  float ao=0;for(int a=0;a<8;a++){float ca=cosf(a*.7854f+.3f),sa=sinf(a*.7854f+.3f),m=0;for(int r=0;r<6;r++){float d=.012f*powf(2.1f,r);float q=(bl(H,x+ca*d,z+sa*d)-h)/d;if(q>m)m=q;}ao+=1-m/sqrtf(1+m*m);}AO[(size_t)j*W+i]=ao/8;}
 int DN=1500,iw=3600*2,ih=700*2;float px=1.f/(DN*2);float*im=calloc((size_t)iw*ih*4,4),*dep=malloc((size_t)iw*ih*4);for(size_t i=0;i<(size_t)iw*ih;i++)dep[i]=99;
 #pragma omp parallel for schedule(dynamic,16)
 for(int X=0;X<iw;X++){float p=(X+.5f-iw/2)*px,sX=p/FO;int top=ih;for(float z=.8f;z<13.6f&&top>0;z+=.0011f+z*.00022f){float x=sX*z;if(fabsf(x)>9.95f)break;float h=bl(H,x,z);if(h<=0)continue;float hd=h;if(h>.05f)hd+=.006f*fbm(x*42,z*42,3,90)*ss(.05f,.6f,h);int yy=ih-(int)((hd-CAMH)/z*FO/px)-1;if(yy<0)yy=0;if(yy>=top)continue;
   float e=C*.75f,e2=.0016f;V n;float gx=(bl(H,x+e,z)-bl(H,x-e,z))/(2*e),gz=(bl(H,x,z+e)-bl(H,x,z-e))/(2*e);float slope=sqrtf(gx*gx+gz*gz);
   float rough=.25f+.75f*ss(.45f,1.1f,slope);float b0=fbm(x*60,z*60+h*50,5,200),b1=fbm((x+e2)*60,z*60+h*50,5,200),b2=fbm(x*60,(z+e2)*60+h*50,5,200);
   float nx=-gx-(b1-b0)/e2*.0055f*rough,nz=-gz-(b2-b0)/e2*.0055f*rough;n=nrm(v3(nx,1,nz));
   float st=fbm(x*3+h*2,h*26+z*1.5f+x*2,4,300),br=fbm(x*14,z*14,4,320);V rock=mx(v3(.022f,.028f,.040f),v3(.082f,.086f,.100f),cl(.5f+st*.9f+b0*.55f));
   V grass=sc(mx(v3(.018f,.034f,.046f),v3(.056f,.084f,.100f),cl(.35f+br*.9f+h*.45f)),.35f+.65f*ss(1.2f,2.4f,z));V scree=mx(v3(.17f,.15f,.135f),v3(.27f,.235f,.205f),cl(.5f+b0));
   V co=mx(grass,scree,ss(.62f,1.15f,h+br*.25f));co=mx(co,rock,ss(.55f,.95f,slope+b0*.35f+br*.15f));
   float fl=ss(1.2f,3.6f,logf(1+bl(F,x,z)));float sn=ss(.62f,.98f,h+br*.34f+.22f*fl)*ss(1.95f,1.42f,slope+b0*.16f-.50f*ss(1.1f,2.2f,h)-.30f*fl);sn=ss(.05f,.30f,sn);co=mx(co,v3(.97f,.98f,1.0f),sn);
   float sh=bl(SH,x,z),ao=bl(AO,x,z);float nl=cl(dt(n,L));if(sn>0)nl=nl*(1-.25f*sn)+.25f*sn*sqrtf(nl);
   V lt=add(sc(SUN,nl*sh),add(sc(AMB,ao*(.55f+.45f*n.y)*1.05f),sc(v3(.30f,.19f,.13f),ao*cl(.4f-.6f*n.z)*.55f)));V o=mul(co,lt);o=haze(o,z,h,p,1);
   for(int y=yy;y<top;y++){float*q=im+((size_t)y*iw+X)*4;q[0]=o.x;q[1]=o.y;q[2]=o.z;q[3]=1;dep[(size_t)y*iw+X]=z;}top=yy;}}
 T*t=malloc(sizeof(T)*2000000);int nt=0;for(float z=1.0f;z<7.2f;z+=.0095f+.0009f*z)for(float x=-.99f*z;x<.99f*z;x+=.0060f+.0011f*z){int a=nt%100000,b=nt/100000;int i=(int)(x*3000)+90000,j=z*3000;float X=x+(hf(i,j,1)-.5f)*.012f,Z=z+(hf(i,j,2)-.5f)*.012f;float h=bl(H,X,Z);if(h<.006f)continue;float e=.012f,gx=(bl(H,X+e,Z)-bl(H,X-e,Z))/(2*e),gz=(bl(H,X,Z+e)-bl(H,X,Z-e))/(2*e),s=sqrtf(gx*gx+gz*gz);float d=fbm(X*1.6f,Z*1.6f,5,400);float p=ss(1.02f,.62f,h+d*.42f)*ss(1.05f,.65f,s)*ss(-.46f,-.10f,d+.35f*ss(1.9f,1.05f,Z));if(hf(i,j,3)>p||nt>=2000000)continue;T q={X,Z,h,(.017f+.015f*powf(hf(i,j,4),1.5f))*(1.25f-.35f*ss(.4f,1.f,h))*(1+.12f*ss(1.9f,1.05f,Z))*(.62f+.75f*hf(i,j,8)),(int)(hf(i,j,5)*NS*2)};t[nt++]=q;(void)a;(void)b;}
 qsort(t,nt,sizeof(T),cmp);printf("trees %d\n",nt);
 /* bands of columns in parallel keep the painter's order */
 #pragma omp parallel for schedule(dynamic,1)
 for(int B=0;B<24;B++){int bw=iw/24,x0=B*bw;float*sub=malloc((size_t)bw*ih*16),*sd=malloc((size_t)bw*ih*4);for(int y=0;y<ih;y++){memcpy(sub+(size_t)y*bw*4,im+((size_t)y*iw+x0)*4,bw*16);memcpy(sd+(size_t)y*bw,dep+(size_t)y*iw+x0,bw*4);}
  for(int k=0;k<nt;k++){T q=t[k];float X=iw/2+q.x/q.z*FO/px-x0,hp=q.s/q.z*FO/px;if(X<-hp*.3f||X>bw+hp*.3f)continue;float Y=ih-(q.h-.0006f-CAMH)/q.z*FO/px;float r=hf(k,1,6),au=fbm(q.x*2.4f,q.z*2.4f,3,500);V bs=mx(v3(.012f,.034f,.036f),v3(.034f,.066f,.058f),r);bs=mx(bs,v3(.30f,.36f,.42f),ss(.10f,.60f,au+r*.25f)*.45f);
   splat(sub,sd,bw,ih,X,Y,hp,q.id%NS,q.id>=NS,q.z,bs,.12f+.88f*bl(SH,q.x,q.z),1.05f*(.45f+.55f*bl(AO,q.x,q.z)),q.h,(q.x/q.z)*FO);}
  for(int y=0;y<ih;y++)memcpy(im+((size_t)y*iw+x0)*4,sub+(size_t)y*bw*4,bw*16);free(sub);free(sd);}
 save("mountain.raw",im,iw,ih);
 /* foreground: left cluster | right cluster, each .64 x .48 screen heights */
 int fw=960*2*2,fh=720*2;float*fi=calloc((size_t)fw*fh*4,4),*fd=malloc((size_t)fw*fh*4);for(size_t i=0;i<(size_t)fw*fh;i++)fd[i]=9;
 for(int side=0;side<2;side++){int hw=fw/2,x0=side*hw;float bank[4000];rs=99+side;for(int x=0;x<hw;x++){float u=side?(float)x/hw:1-(float)x/hw;/*0 inner,1 edge*/bank[x]=(.004f+.105f*powf(ss(.02f,1.1f,u),1.35f))*(1+.30f*fbm(u*6,side*7+1,5,600))*ss(.0f,.05f,u)/px;}
  for(int row=0;row<3;row++){int n=row==0?46:row==1?26:13;for(int k=0;k<n;k++){float u=(k+.2f+.7f*rnd())/n;u=row==0?.05f+.95f*u:row==1?.24f+.80f*u:.52f+.52f*u;int xx=side?u*hw:(1-u)*hw;int xi=xx<0?0:xx>=hw?hw-1:xx;float hh=(row==0?.050f+.095f*u:row==1?.095f+.150f*u:.17f+.21f*(u-.4f))*(.62f+.62f*rnd());float by=fh-bank[xi]*(row==0?.95f:row==1?.72f:.35f);
    float*sub=fi+x0*4;/* draw through a view with full stride */int id=rnd()*NS,fl=rnd()<.5f;float r=rnd();V bs=mx(v3(.010f,.032f,.036f),v3(.022f,.054f,.052f),r);
    int iw2=fw;float cx=xx;Spr*S0=sp[id];int m=0;float hp=hh/px;while(m<8&&S0[m].h>hp*1.35f)m++;Spr*s=&S0[m];float K=s->h/hp,wp=s->w/K;for(int y=fmaxf(0,by-hp);y<=by&&y<fh;y++)for(int x=fmaxf(0,cx-wp/2);x<=cx+wp/2&&x<hw;x++){float U=(x+.5f-cx+wp/2)*K-.5f,Vv=(y+.5f-by+hp)*K-.5f;if(fl)U=s->w-1-U;int i=floorf(U),j=floorf(Vv);if(i<0||j<0||i>=s->w-1||j>=s->h-1)continue;float u=U-i,v=Vv-j;int n=j*s->w+i;float a=BI(s->a);if(a<.01f)continue;float l=BI(s->l)/a,o=BI(s->o)/a;a=cl(a*1.1f);float low=ss(0,.10f/px,fh-y);V bd=mx(bs,v3(.62f,.70f,.80f),ss(.34f,.80f,l)*ss(.35f,.9f,o)*.42f);V c=add(mul(bd,sc(SUN,l*(.42f+.22f*low)*(row==0?.9f:1))),mul(bd,sc(AMB,o*.85f)));if(row==0)c=mx(c,skyh(side?1:-1),.045f);else if(row==1)c=mx(c,skyh(side?1:-1),.015f);float*p=sub+((size_t)y*iw2+x)*4;p[0]+=(c.x-p[0])*a;p[1]+=(c.y-p[1])*a;p[2]+=(c.z-p[2])*a;p[3]+=(1-p[3])*a;}}
   /* bank: earth, stones and grass, painted between the rows */
   for(int x=0;x<hw;x++){float top=fh-bank[x]*(row==0?.95f:row==1?.72f:.35f);for(int y=top<0?0:top;y<fh;y++){float q=fbm(x*.02f,y*.05f,5,700+row),w=fbm(x*.11f,y*.16f,3,710);V co=mx(v3(.020f,.030f,.036f),v3(.10f,.125f,.15f),cl(.4f+q+w*.5f));float*p=fi+((size_t)y*fw+x0+x)*4;V cc=mul(co,add(sc(SUN,.16f+.35f*cl(w+.2f)),AMB));p[0]=cc.x;p[1]=cc.y;p[2]=cc.z;p[3]=1;}
     for(int b=0;b<3;b++){float gl=(.003f+.009f*rnd())/px*ss(4,60,bank[x]),gx=x,dir=(rnd()-.5f)*.8f;float r=rnd();for(int q=0;q<gl;q++){int X=gx+dir*q*q/(gl+1),Y=top-q+2+rnd()*2;if(X<0||X>=hw||Y<0||Y>=fh)continue;float*p=fi+((size_t)Y*fw+x0+X)*4;float li=.4f+.8f*q/(gl+1);p[0]=(.060f+.30f*r)*li;p[1]=(.085f+.34f*r)*li;p[2]=(.10f+.40f*r)*li;p[3]=1;}}}}}
 save("trees.raw",fi,fw,fh);}
 /* clouds: 2600x760, alpha = cover */
 int cw=2600,ch=760;unsigned char*o=malloc(cw*ch*4);
 #pragma omp parallel for schedule(dynamic,8)
 for(int y=0;y<ch;y++)for(int x=0;x<cw;x++){float p=(x-cw/2)/1000.f*1.25f,e=(ch-y)/1000.f+.0f;float k=1/(e+.16f),u=p*k*.62f,w=k*1.55f;
  #define CD(a,b) ({float A=(a),B=(b);float q1=fbm(A*.9f+3,B*1.5f,4,800),q2=fbm(A*.9f+8,B*1.5f+5,4,810);float big=fbm(A*.55f+.8f*q1,B*1.1f+.8f*q2,9,820),rip=fbm(A*4.6f+q1*2.2f,B*6.2f+q2*2.2f,8,840);ss(.00f,.66f,big*1.30f+rip*.46f+.10f);})
  float d=CD(u,w),t=0;for(int s=1;s<=5;s++)t+=CD(u+.045f*s,w+.030f*s);t*=.2f;float lit=expf(-t*3.3f)*1.35f+.04f;float thin=1-d;V warm=mx(v3(1.85f,1.36f,1.12f),v3(2.3f,1.38f,.86f),ss(.5f,.05f,e)),sh=mx(v3(.23f,.26f,.40f),v3(.47f,.33f,.39f),ss(.55f,.05f,e));V co=mx(sh,warm,cl(lit*.80f+thin*thin*.30f));float a=d*(.90f)*ss(.0f,.12f,e);unsigned char*q=o+(y*cw+x)*4;q[0]=255*tone(co.x*.62f);q[1]=255*tone(co.y*.62f);q[2]=255*tone(co.z*.62f);q[3]=255*cl(a);}
 f=fopen("clouds.raw","wb");fwrite(&cw,4,1,f);fwrite(&ch,4,1,f);fwrite(o,4,cw*ch,f);fclose(f);return 0;}
