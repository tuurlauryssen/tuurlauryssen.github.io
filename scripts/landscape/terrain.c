/*
  File role: Step 1 of the homepage landscape: sculpts and erodes the mountain into a heightmap.
  Usage: gcc -O3 -march=native -ffast-math -fopenmp terrain.c -o terrain -lm && ./terrain t.bin
*/
// builds an eroded heightmap: x -10..10 km, z 0..14 km
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define W 4096
#define D 2868
static float *H,*F; static const float C=20.0f/W;
static unsigned hsh(int x,int y,int s){unsigned h=x*374761393u+y*668265263u+s*2246822519u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static float g(int x,int y,int s,float fx,float fy){float a=hsh(x,y,s)*(6.2831853f/4294967296.f);return cosf(a)*fx+sinf(a)*fy;}
static float pn(float x,float y,int s){int i=floorf(x),j=floorf(y);float u=x-i,v=y-j,a=u*u*u*(u*(u*6-15)+10),b=v*v*v*(v*(v*6-15)+10);
 float p=g(i,j,s,u,v),q=g(i+1,j,s,u-1,v),r=g(i,j+1,s,u,v-1),t=g(i+1,j+1,s,u-1,v-1);return 1.5f*(p+(q-p)*a+(r-p)*b+(p-q-r+t)*a*b);}
static float fbm(float x,float y,int o,int s){float a=.5,t=0;for(int i=0;i<o;i++){t+=a*pn(x,y,s+i);float n=1.6f*x+1.2f*y;y=-1.2f*x+1.6f*y;x=n;a*=.5f;}return t;}
static float ridge(float x,float y,int o,int s){float a=.5,t=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(pn(x,y,s+i))*1.7f;n=n<0?0:n*n;t+=a*n*w;w=n*1.6f;if(w>1)w=1;float m=1.6f*x+1.2f*y;y=-1.2f*x+1.6f*y;x=m;a*=.5f;}return t;}
static float ss(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
static float pk(float x,float z,float px,float pz,float h,float rx,float rz,float e){float dx=(x-px)/rx,dz=(z-pz)/rz;float r=sqrtf(dx*dx+dz*dz);return h*powf(fmaxf(0,1-r),e);}
static float smax(float a,float b,float k){float h=fmaxf(k-fabsf(a-b),0)/k;return fmaxf(a,b)+h*h*k*.25f;}
static unsigned long long rs=88172645463325252ull; static float rnd(void){rs^=rs<<13;rs^=rs>>7;rs^=rs<<17;return (rs>>40)*(1.f/16777216.f);}
static void erode(long n,int life,float er,float dep,int R){
 int cnt=0;static int ox[400],oy[400];static float ow[400];float sw=0;for(int y=-R;y<=R;y++)for(int x=-R;x<=R;x++){float d=sqrtf(x*x+y*y);if(d<R+.01f){ox[cnt]=x;oy[cnt]=y;ow[cnt]=R+.2f-d;sw+=ow[cnt++];}}for(int i=0;i<cnt;i++)ow[i]/=sw;
 for(long k=0;k<n;k++){float x=R+2+rnd()*(W-2*R-5),y=R+2+rnd()*(D-2*R-5),dx=0,dy=0,v=1,w=1,s=0;
  for(int l=0;l<life;l++){int i=x,j=y;float u=x-i,t=y-j;float*p=H+(size_t)j*W+i;float a=p[0],b=p[1],c=p[W],d=p[W+1];
   float gx=(b-a)*(1-t)+(d-c)*t,gy=(c-a)*(1-u)+(d-b)*u,h=a*(1-u)*(1-t)+b*u*(1-t)+c*(1-u)*t+d*u*t;if(h<.004f/C)break;
   dx=dx*.08f-gx*.92f;dy=dy*.08f-gy*.92f;float q=sqrtf(dx*dx+dy*dy);if(q<1e-6f)break;dx/=q;dy/=q;float nx=x+dx,ny=y+dy;if(nx<R+1||ny<R+1||nx>W-R-3||ny>D-R-3)break;
   int ii=nx,jj=ny;float uu=nx-ii,tt=ny-jj;float*pp=H+(size_t)jj*W+ii;float nh=pp[0]*(1-uu)*(1-tt)+pp[1]*uu*(1-tt)+pp[W]*(1-uu)*tt+pp[W+1]*uu*tt,dh=nh-h;
   float cap=fminf(fmaxf(-dh,.01f),1.1f)*fminf(v,2.2f)*w*1.9f;if(s>cap||dh>0){float m=dh>0?fminf(dh,s):(s-cap)*dep;s-=m;p[0]+=m*(1-u)*(1-t);p[1]+=m*u*(1-t);p[W]+=m*(1-u)*t;p[W+1]+=m*u*t;}
   else{float m=fminf((cap-s)*er,-dh);for(int q2=0;q2<cnt;q2++)H[(size_t)(j+oy[q2])*W+i+ox[q2]]-=m*ow[q2];s+=m;}
   F[(size_t)j*W+i]+=w;v=sqrtf(fmaxf(0,v*v-dh*3.f));w*=.985f;x=nx;y=ny;}}}
static void thermal(int n){float*T=malloc(sizeof(float)*W*D);for(int k=0;k<n;k++){
#pragma omp parallel for
 for(int j=1;j<D-1;j++)for(int i=1;i<W-1;i++){size_t q=(size_t)j*W+i;float h=H[q],d=0,tl=1.02f+.55f*(hsh(i>>4,j>>4,5)/4294967296.f);const int o[4]={-1,1,-W,W};for(int a=0;a<4;a++){float e=h-H[q+o[a]];if(e>tl)d-=(e-tl)*.24f;else if(e<-tl)d-=(e+tl)*.24f;}T[q]=h+d;}
 for(int j=1;j<D-1;j++)memcpy(H+(size_t)j*W+1,T+(size_t)j*W+1,(W-2)*4);}free(T);}
int main(int c,char**v){H=malloc(sizeof(float)*W*D);F=calloc((size_t)W*D,4);
#pragma omp parallel for schedule(dynamic,16)
 for(int j=0;j<D;j++)for(int i=0;i<W;i++){float x=-10+i*C,z=j*C;float wx=x+.55f*fbm(x*.45f,z*.45f,4,50),wz=z+.55f*fbm(x*.45f+9,z*.45f,4,60);
  float m=pk(wx,wz,.45f,8.9f,3.05f,6.0f,5.2f,1.30f);
  m=smax(m,pk(wx,wz,-1.55f,8.2f,1.45f,2.9f,3.2f,1.15f),.25f);m=smax(m,pk(wx,wz,2.35f,8.5f,1.62f,3.0f,3.2f,1.15f),.25f);
  m=smax(m,pk(wx,wz,-4.6f,9.8f,1.55f,3.8f,3.4f,1.15f),.3f);m=smax(m,pk(wx,wz,5.4f,10.f,1.75f,3.8f,3.6f,1.15f),.3f);m=smax(m,pk(wx,wz,-8.6f,10.f,1.7f,4.f,3.6f,1.15f),.3f);m=smax(m,pk(wx,wz,9.2f,9.4f,1.4f,3.6f,3.6f,1.15f),.3f);
  float r=ridge(wx*.62f,wz*.62f,8,3);float h=m*(.70f+.42f*r)+.07f*fbm(x*1.8f,z*1.8f,8,20)*ss(.1f,.8f,m);
  float hill=(.16f+.34f*fabsf(x)/6.f)*ss(1.0f,3.6f,z)*(.55f+1.1f*(fbm(x*.55f+3,z*.55f,7,30)+.35f))*ss(7.5f,5.f,z);
  h=smax(h,hill,.22f);float sh=1.02f+.16f*fbm(x*.9f,2,5,70)-.10f*ss(1.f,3.f,fabsf(x));h=h*ss(sh,sh+2.2f,z)+.016f*ss(sh-.02f,sh+.10f,z)-.02f*ss(sh,sh-.05f,z);
  H[(size_t)j*W+i]=h/C;}
 thermal(30);erode(1500000,90,.30f,.25f,5);thermal(30);
#pragma omp parallel for schedule(dynamic,16)
 for(int j=0;j<D;j++)for(int i=0;i<W;i++){float x=-10+i*C,z=j*C,h=H[(size_t)j*W+i]*C;float u=x+.10f*fbm(x*2.2f,z*2.2f,3,140),w=z+.10f*fbm(x*2.2f+5,z*2.2f,3,150);float k=ss(.35f,1.0f,h);if(k>0)H[(size_t)j*W+i]+=k*(.075f*(ridge(u*2.6f,w*2.6f,6,100)-.45f)+.034f*(ridge(u*9.f,w*9.f,5,120)-.45f))/C;}
 thermal(2);erode(1200000,40,.22f,.20f,2);thermal(2);
 for(size_t i=0;i<(size_t)W*D;i++)H[i]*=C;float mx=0;for(size_t i=0;i<(size_t)W*D;i++)if(H[i]>mx)mx=H[i];
 for(int x=1024;x<3072;x+=256){float q=0;for(int j=0;j<D;j++)q=fmaxf(q,H[(size_t)j*W+x]);printf("%.2f ",q);}printf("max %.3f\n",mx);
 FILE*f=fopen(v[1],"wb");fwrite(H,4,(size_t)W*D,f);fwrite(F,4,(size_t)W*D,f);fclose(f);}
