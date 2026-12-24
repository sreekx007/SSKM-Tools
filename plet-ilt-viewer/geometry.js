/* Simple parametric geometry for the PLET and ILT viewer. No page code here, so it can be tested on its own.
   Metres. Right-handed axes, Z up, X along the pipeline. Origin: centre of the mudmat underside.
   Example values are made up. Entity and interface names come from entity_definition_schema/. */
(function(root){
'use strict';
const D=Math.PI/180;
// key,label,min,max,step,PLET,ILT
const G=[['Mudmat',[['mL','Length',2,20,.1,10,8],['mW','Width',2,15,.1,7,5],['mH','Height',.1,2,.05,.5,.4]]],
['Piping module',[['pL','Length',1,15,.1,7,6],['pW','Width',.5,8,.1,3,2.2],['pH','Height',.5,5,.1,2,1.8],['gap','Gap above mudmat',0,1,.05,.1,.1],['slide','Slide along X',-3,3,.1,0,0]]],
['Pipe',[['od','Outer diameter',.1,1.2,.01,.4,.4],['pz','Centreline above module base',.2,4,.05,.9,.8],['stub','Pipeline length shown',0,10,.5,4,4],['bend','Bend radius, times OD',1,6,.5,1.5,1.5]]],
['Connector hubs',[['dir','Direction',['Vertical','Horizontal'],0,0,'Vertical','Vertical'],['n','Number of hubs',1,4,1,1,1],['sp','Spacing',.5,5,.1,2,1.5],['hx','Position from module centre',-5,5,.1,2,0],['hd','Hub diameter',.2,2,.05,.9,.8],['hl','Hub length',.2,2,.05,.8,.7],['up','Face beyond module',-1,2,.05,.3,.3]]],
['Yoke',[['yx','Hinge from module centre',-5,5,.1,-.5,0],['yz','Hinge above module base',0,4,.05,1,1],['yL','Arm length',1,12,.1,6,6],['yB','Bar size',.1,.8,.02,.3,.3],['ya','Raised angle, degrees',0,120,1,30,30]]]];
const P=G.flatMap(g=>g[1]),def=t=>Object.fromEntries(P.map(a=>[a[0],a[t==='ILT'?6:5]]));
// Parameters that do not apply to the current choice.
const hidden=(t,k,S)=>(t==='ILT'&&(k==='dir'||k==='bend'||'yx yz yL yB ya'.split(' ').includes(k)))||(t==='PLET'&&S.PLET.dir==='Horizontal'&&['n','sp','hx','bend'].includes(k));
// Interface axes: local x is the main axis of the joint.
const V={up:[[0,0,1],[0,1,0],[-1,0,0]],east:[[1,0,0],[0,1,0],[0,0,1]],west:[[-1,0,0],[0,-1,0],[0,0,1]],pin:[[0,1,0],[-1,0,0],[0,0,1]]};
function build(t,p){
 const I=[],Q=[],C=[],base=p.mH+p.gap,cx=p.slide,top=base+p.pH,z=base+p.pz,r=p.od/2,L=cx-p.pL/2,R=cx+p.pL/2;
 const it=(id,cls,shape,dims,pos,x)=>I.push({id,entity_class:cls,shape,dimensions:dims,position:pos,...x});
 const pt=(name,role,item,pos,ax)=>Q.push({name,role,item,position:pos,axes:ax});
 it('Mudmat','Mudmat','Box',{length:p.mL,width:p.mW,height:p.mH},[0,0,p.mH/2],{c:'mat'});
 it('PipingModule','PipingModule','Box',{length:p.pL,width:p.pW,height:p.pH},[cx,0,base+p.pH/2],{c:'mod'});
 const line=(id,cls,a)=>it(id,cls,a.length>2?'SweptVolume':'Cylinder',{outer_diameter:p.od},a[0],{path:a,rad:r,c:'pipe'});
 const hub=(i,c,d)=>it('Hub-'+i,'PipingHub','Cylinder',{outer_diameter:p.hd,length:p.hl},c.map((v,k)=>v-d[k]*p.hl/2),{path:[c.map((v,k)=>v-d[k]*p.hl),c],rad:p.hd/2,c:'hub'});
 pt('Mudmat on seabed','MudmatSeabedInterface','Mudmat',[0,0,0],V.up);
 pt('Module on mudmat','BaseFrameBaseSlideFace','PipingModule',[cx,0,base],V.up);
 pt(t==='ILT'?'Pipeline end 1':'Pipeline end','PipelineEndFace','Header',[L,0,z],V.west);
 if(t==='PLET'&&p.dir==='Horizontal'){
  const f=R+p.up;line('Header','HeaderPiping',[[L-p.stub,0,z],[f-p.hl,0,z]]);hub(1,[f,0,z],[1,0,0]);
  pt('Hub 1','HorizConnectorHubFace','Hub-1',[f,0,z],V.east);
  if(z-p.hd/2<p.mH&&f-p.hl<p.mL/2)C.push('The hub cuts into the mudmat.');
 }else{
  const n=Math.round(p.n),xs=Array.from({length:n},(_,i)=>cx+p.hx+(i-(n-1)/2)*p.sp),f=top+p.up,b=f-p.hl,k=p.bend*p.od,e=xs[n-1];
  if(t==='ILT'){line('Header','HeaderPiping',[[L-p.stub,0,z],[R+p.stub,0,z]]);pt('Pipeline end 2','PipelineEndFace','Header',[R,0,z],V.east)}
  else{const a=[[L-p.stub,0,z]];for(let i=0;i<=12;i++){const q=i/12*Math.PI/2;a.push([e-k+k*Math.sin(q),0,z+k-k*Math.cos(q)])}if(b>z+k+1e-9)a.push([e,0,b]);line('Header','HeaderPiping',a);
   if(b<z+k-1e-9)C.push('The bend is too large to fit below the hub.');if(e-k<L-p.stub)C.push('The bend starts before the pipe does.')}
  xs.forEach((x,i)=>{hub(i+1,[x,0,f],[0,0,1]);if(t==='ILT'||i<n-1)line('Branch-'+(i+1),'BranchPiping',[[x,0,z],[x,0,Math.max(b,z)]]);
   pt('Hub '+(i+1),'VertConnectorHubFace','Hub-'+(i+1),[x,0,f],V.up);if(x-p.hd/2<L||x+p.hd/2>R)C.push('Hub '+(i+1)+' is outside the module length.')});
  if(n>1&&p.sp<p.hd)C.push('The hubs overlap. Increase the spacing or reduce the diameter.');
  if(b<z&&t==='ILT')C.push('The hub reaches below the pipe centreline.');
 }
 if(t==='PLET'){const y=p.pW/2+.1+p.yB/2,a=p.ya*D,d=[Math.cos(a),0,Math.sin(a)],u=[-Math.sin(a),0,Math.cos(a)],h=[cx+p.yx,0,base+p.yz],at=(s,yy)=>[h[0]+d[0]*s,yy,h[2]+d[2]*s];
  for(const s of[1,-1])it('YokeArm-'+(s>0?1:2),'Section','Box',{length:p.yL,width:p.yB,height:p.yB},at(p.yL/2,s*y),{part_of:'Yoke',axes:[d,[0,1,0],u],c:'yoke'});
  it('YokeBar','Section','Box',{length:p.yB,width:2*y+p.yB,height:p.yB},at(p.yL,0),{part_of:'Yoke',axes:[d,[0,1,0],u],c:'yoke'});
  pt('Yoke hinge 1','YokeHingeInterface','Yoke',at(0,y),V.pin);pt('Yoke hinge 2','YokeHingeInterface','Yoke',at(0,-y),V.pin);
  if(Math.abs(p.yx)>p.pL/2)C.push('The yoke hinge is outside the module length.');if(p.yz>p.pH)C.push('The yoke hinge is above the module.')}
 if(p.pz-r<0)C.push('The pipe is below the module base.');if(p.pz+r>p.pH)C.push('The pipe is above the module.');
 if(L<-p.mL/2||R>p.mL/2)C.push('The module overhangs the mudmat along X.');if(p.pW>p.mW)C.push('The module is wider than the mudmat.');
 return{items:I,points:Q,checks:C}}
const api={G,P,def,hidden,build};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.sskmGeometry=api;
})(this);
