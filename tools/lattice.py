"""Offline GPU solver for PitLens. Run from work/ after flows.mjs --volume.
The build dependency is local only. No CUDA code ships to browsers.
"""
import ctypes as C
import sys, os, time
from pathlib import Path

lib=Path('cache/lbm-py/nvidia/cuda_nvrtc/bin').resolve()
os.environ['PATH']=str(lib)+os.pathsep+os.environ['PATH']
dlls=os.add_dll_directory(lib)
builtins=C.CDLL(str(lib/'nvrtc-builtins64_129.dll'))
rtc=C.CDLL(str(lib/'nvrtc64_120_0.dll'))
cu=C.WinDLL('nvcuda.dll')
P=C.c_void_p
def call(fn,*args):
    rc=fn(*args)
    if rc:raise RuntimeError(fn.__name__,rc)

call(cu.cuInit,0)
ctx=P()
call(cu.cuDevicePrimaryCtxRetain,C.byref(ctx),0)
call(cu.cuCtxSetCurrent,ctx)
coarse='--coarse' in sys.argv
ratio=2 if coarse else 1
nx,ny,nz=256//ratio,72//ratio,56//ratio
n=nx*ny*nz
source=f'#define NX {nx}\n#define NY {ny}\n#define NZ {nz}\n#define TAU {0.5+0.028/ratio:.5f}f\n'
source+=Path('tools/lattice.cu').read_text(encoding='utf-8-sig')
prog=P()
call(rtc.nvrtcCreateProgram,C.byref(prog),source.encode(),b'lattice.cu',0,None,None)
opts=(C.c_char_p*2)(b'--gpu-architecture=compute_86',b'--std=c++17')
if rtc.nvrtcCompileProgram(prog,len(opts),opts):
    size=C.c_size_t()
    call(rtc.nvrtcGetProgramLogSize,prog,C.byref(size))
    log=C.create_string_buffer(size.value)
    call(rtc.nvrtcGetProgramLog,prog,log)
    raise RuntimeError(log.value.decode())
size=C.c_size_t()
call(rtc.nvrtcGetPTXSize,prog,C.byref(size))
ptx=C.create_string_buffer(size.value)
call(rtc.nvrtcGetPTX,prog,ptx)
module=P()
call(cu.cuModuleLoadData,C.byref(module),ptx)
step=P()
call(cu.cuModuleGetFunction,C.byref(step),module,b'nextStep')
def allocate(count):
    p=P()
    call(cu.cuMemAlloc_v2,C.byref(p),count)
    return p

a,b,mask,means=map(allocate,[n*76,n*76,n,n*16])
def solve(name):
    path=Path('cache/lbm')/(name+('-coarse' if coarse else ''))
    shape=path.with_suffix('.mask').read_bytes() if name!='empty' else bytes(n)
    assert len(shape)==n
    call(cu.cuMemcpyHtoD_v2,mask,shape,n)
    call(cu.cuMemsetD8_v2,means,0,n*16)
    start=time.monotonic()
    count=0
    steps=14400//ratio if name!='empty' else 240
    for i in range(steps):
        capture=i>=steps-4480//ratio and i%8==0
        count+=int(capture)
        args=[a,b,mask,means,C.c_int(i),C.c_int(capture)]
        ptrs=(P*6)(*[C.addressof(v) for v in args])
        call(cu.cuLaunchKernel,step,(n+127)//128,1,1,128,1,1,0,None,ptrs,None)
        a.value,b.value=b.value,a.value
        if i%128==0:call(cu.cuCtxSynchronize)
    output=C.create_string_buffer(n*16)
    call(cu.cuMemcpyDtoH_v2,output,means,n*16)
    raw=memoryview(output).cast('B').cast('f')
    rho=[raw[i]/count for i in range(3,n*4,4) if not shape[i//4]]
    if not all(.88<x<1.12 for x in rho):raise ValueError('Unstable density in '+name)
    if name=='empty':
        err,loc=max((abs(raw[i]/count-.036),i//4) for i in range(0,n*4,4))
        print('empty',err,loc%nx,loc//nx%ny,loc//(nx*ny),min(rho),max(rho))
        assert err<1e-5
    with path.with_suffix('.raw').open('wb') as f:
        f.write(count.to_bytes(4,'little'))
        f.write(output.raw)
    print(name,round(time.monotonic()-start,2),'s',min(rho),max(rho),count,flush=True)

for name in sys.argv[1:]:
    if not name.startswith('--'):solve(name)
