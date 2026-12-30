// D3Q19, regularized single-relaxation-time collision. Populations stored
// minus their resting weights to retain pressure precision in float32.
constexpr int N=NX*NY*NZ;
constexpr float U=.036f;
__constant__ int cx[]={0,1,-1,0,0,0,0,1,-1,1,-1,1,-1,1,-1,0,0,0,0};
__constant__ int cy[]={0,0,0,1,-1,0,0,1,-1,-1,1,0,0,0,0,1,-1,1,-1};
__constant__ int cz[]={0,0,0,0,0,1,-1,0,0,0,0,1,-1,-1,1,1,-1,-1,1};
__constant__ int flipY[]={0,1,2,4,3,5,6,9,10,7,8,11,12,13,14,18,17,16,15};
__constant__ int flipZ[]={0,1,2,3,4,6,5,7,8,9,10,13,14,11,12,17,18,15,16};
__constant__ int opposite[]={0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15,18,17};
__device__ float weight(int j){return j==0?1.f/3:j<=6?1.f/18:1.f/36;}

extern "C" __global__ void nextStep(const float* __restrict__ src,float* __restrict__ dst,
 const unsigned char* __restrict__ obstacle,float4* means,int iter,int record){
  int i=blockDim.x*blockIdx.x+threadIdx.x;
  if(i>=N||obstacle[i])return;
  int x=i%NX,y=(i/NX)%NY,z=i/(NX*NY);
  float dr=0,ax=0,ay=0,az=0,xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
  if(iter==0)ax=U;
  else{
    #pragma unroll
    for(int d=0;d<19;d++){
      const int a=cx[d],b=cy[d],c=cz[d];
      float f;
      if(x==0||x==NX-1){
        // One-sided open ends. Impose velocity at inlet and density at exit.
        f=src[i+(x==0?1:-1)+d*N];
      }else{
        // Mirror at z=0. Slip on floor, ceiling and outer side wall.
        bool sy=(y==0&&b==1)||(y==NY-1&&b==-1),sz=(z==0&&c==1)||(z==NZ-1&&c==-1);
        int from=i-a-(sy?0:b*NX)-(sz?0:c*NX*NY);
        int dir=sy?flipY[d]:d;
        if(sz)dir=flipZ[dir];
        f=obstacle[from]?src[i+opposite[d]*N]:src[from+dir*N];
      }
      dr+=f;ax+=a*f;ay+=b*f;az+=c*f;
      xx+=a*a*f;yy+=b*b*f;zz+=c*c*f;
      xy+=a*b*f;xz+=a*c*f;yz+=b*c*f;
    }
    if(x==0){ax=U*(1+dr);ay=az=0;}
    if(x==NX-1){ax/=1+dr;ay/=1+dr;az/=1+dr;dr=0;}
  }
  float rho=1+dr,u=ax/rho,v=ay/rho,w=az/rho;
  if(record){
    float4 q=means[i];q.x+=u;q.y+=v;q.z+=w;q.w+=rho;means[i]=q;
  }
  xx-=dr/3+ax*u;yy-=dr/3+ay*v;zz-=dr/3+az*w;
  xy-=ax*v;xz-=ax*w;yz-=ay*w;
  const float trace=(xx+yy+zz)/3;
  const float retain=iter&&x!=0&&x!=NX-1?1.f-1.f/TAU:0.f;
  #pragma unroll
  for(int d=0;d<19;d++){
    const int a=cx[d],b=cy[d],c=cz[d];
    float dot=a*u+b*v+c*w;
    float eq=dr+rho*(3*dot+4.5f*dot*dot-1.5f*(u*u+v*v+w*w));
    float stress=a*a*xx+b*b*yy+c*c*zz+2*(a*b*xy+a*c*xz+b*c*yz)-trace;
    dst[i+d*N]=weight(d)*(eq+4.5f*retain*stress);
  }
}

