// One shared WebGL renderer draws every 3D view on the page and copies the result to plain canvases.
const View = (()=>{
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, views = new Set(), cache = new Map();
  let R, S, C, ok = true;
  const U = {a:{value:null},b:{value:null},cut:{value:1e6},layer:{value:.6},cam:{value:new THREE.Vector3()},up:{value:new THREE.Vector3()},hot:{value:0},wire:{value:0}};
  const vs = `varying vec3 vN,vW,vL;void main(){vL=position;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
  const fs = `varying vec3 vN,vW,vL;uniform vec3 color,cam,up;uniform float cut,layer,hot,wire;
  void main(){ if(vL.y>cut)discard; vec3 c=color,V=normalize(cameraPosition-vW);
    if(!gl_FrontFacing){ // looking into the cut: draw the infill on the cut plane
      vec3 d=vL-cam;float t=(cut-cam.y)/d.y;vec2 q=(cam+d*t).xz/(layer*7.);vec2 g=abs(fract(vec2(q.x+q.y,q.x-q.y)*.7)-.5);
      float l=smoothstep(.34,.44,max(g.x,g.y));gl_FragColor=vec4(mix(c*.16,c*.8+.05,l),1.);return;}
    vec3 N=normalize(vN);float p=vL.y/layer,w=fwidth(p),f=fract(p)-.5,k=(1.-smoothstep(.22,.6,w))*(1.-abs(dot(N,up)));
    N=normalize(N+up*f*1.1*k);
    float key=max(dot(N,normalize(vec3(-.55,.75,.65))),0.),fill=max(dot(N,normalize(vec3(.8,.15,.5))),0.),rim=pow(1.-max(dot(N,V),0.),3.);
    float sp=pow(max(dot(N,normalize(normalize(vec3(-.55,.75,.65))+V)),0.),38.);
    float lum=dot(c,vec3(.3,.6,.1));
    vec3 o=c*(.2+.86*key+.22*fill+.12*N.y)+sp*mix(.32,.16,lum)+rim*mix(.26,.1,lum);
    if(wire>0.)o=mix(o,vec3(.1,1.,.25),wire*.0);
    float h=hot*smoothstep(layer*5.,0.,cut-vL.y);o=mix(o,vec3(1.,.95,.8),h*.75);
    gl_FragColor=vec4(o,1.);}`;
  const mk = key => new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:fs,side:THREE.DoubleSide,uniforms:{color:U[key],cut:U.cut,layer:U.layer,cam:U.cam,up:U.up,hot:U.hot,wire:U.wire}});
  let mats, wireM, shadow, nozzle;
  try{
    R = new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});R.setPixelRatio(1);R.setClearColor(0,0);R.outputColorSpace=THREE.LinearSRGBColorSpace;R.autoClear=true;
    S = new THREE.Scene();C = new THREE.PerspectiveCamera(24,1,1,1e4);U.a.value=new THREE.Vector3();U.b.value=new THREE.Vector3();mats=[mk('a'),mk('b')];
    wireM = new THREE.MeshBasicMaterial({color:0x1bff3f,wireframe:true,transparent:true});
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{o:{value:.4}},vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float o;void main(){float d=length(u);gl_FragColor=vec4(0.,0.,0.,o*pow(max(1.-d,0.),1.6));}'}));
    nozzle = new THREE.Group();const m=new THREE.MeshBasicMaterial({color:0xffffff}),d=new THREE.MeshBasicMaterial({color:0x000000});
    nozzle.add(new THREE.Mesh(new THREE.CylinderGeometry(3.4,.7,5,20).translate(0,2.5,0),m),new THREE.Mesh(new THREE.CylinderGeometry(5.4,5.4,5,6).translate(0,7.5,0),m),new THREE.Mesh(new THREE.BoxGeometry(17,15,13).translate(0,17.5,0),d));
    S.add(shadow,nozzle);
  }catch(e){ok=false}
  const hex = h => {const n=parseInt(h.slice(1),16);return [n>>16&255,n>>8&255,n&255].map(v=>v/255)};
  const b64 = (s,A) => new A(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);

  function decode(d){
    const q=b64(d.p,Uint16Array),n=b64(d.n,Int8Array),P=new Float32Array(q.length),N=new Float32Array(q.length);
    for(let i=0;i<q.length;i+=3){const s=d.size/65535;P[i]=q[i]*s-d.dim[0]/2;P[i+1]=q[i+2]*s;P[i+2]=-(q[i+1]*s-d.dim[1]/2);N[i]=n[i]/127;N[i+1]=n[i+2]/127;N[i+2]=-n[i+1]/127}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));const I=b64(d.i,d.wide?Uint32Array:Uint16Array);g.setIndex(new THREE.BufferAttribute(I,1));
    g.addGroup(0,d.split,0);if(I.length>d.split)g.addGroup(d.split,I.length-d.split,1);return g;
  }
  const load = id => {if(!cache.has(id))cache.set(id,fetch(`models/${id}.json`).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(decode).catch(e=>{cache.delete(id);throw e}));return cache.get(id)};
  const FLAT = new Set(['shuriken','oni','snowflake','bone','spinner','cutter','cstar','cheart','cbunny','cdino','ctree','chouse','canes','fish','leash','coaster']);

  class V{
    constructor(cv,o={}){Object.assign(this,{cv,yaw:0,pitch:.26,zoom:1,cut:1,hot:0,wire:0,a:COLORS[0][0],b:COLORS[2][0],flat:false,shade:.5,vy:0,fit:1},o);this.home=this.yaw;this.ctx=cv.getContext('2d');this.grp=new THREE.Group();this.tilt=new THREE.Group();this.grp.add(this.tilt);
      this.seen=false;new IntersectionObserver(e=>{this.seen=e[0].isIntersecting;if(this.seen){this.onseen?.();this.touch()}},{rootMargin:'160px'}).observe(cv);
      new ResizeObserver(()=>this.touch()).observe(cv);views.add(this);this.bind()}
    set(g,flat){this.tilt.clear();this.geo=g;this.flat=!!flat;g.computeBoundingBox();const s=g.boundingBox.getSize(new THREE.Vector3());this.h=s.y;this.size=s;this.minY=g.boundingBox.min.y;
      this.mesh=new THREE.Mesh(g,g.groups.length?mats:mats[0]);this.wm=new THREE.Mesh(g,wireM);this.wm.visible=false;this.tilt.add(this.mesh,this.wm);
      if(flat){this.tilt.rotation.x=Math.PI/2;this.tilt.position.set(0,0,-s.y/2);this.H=s.z}else{this.tilt.rotation.x=0;this.tilt.position.set(0,-s.y/2,0);this.H=s.y}
      this.rad=Math.hypot(s.x,s.y,s.z)/2;this.wide=Math.hypot(s.x,flat?s.y:s.z);this.touch();return this}
    async load(id){if(!ok)return this;const it=await load(id).catch(()=>null);if(it)this.set(it,FLAT.has(id));return this}
    touch(){this.dirty=true;wake()}
    bind(){const c=this.cv;let p=new Map(),x0,moved,dist;
      c.addEventListener('pointerdown',e=>{if(p.size>1)return;p.set(e.pointerId,e);x0=e.clientX;moved=0;this.vy=0;this.drag=true;if(e.pointerType!=='touch'||this.both)c.setPointerCapture(e.pointerId)});
      c.addEventListener('pointermove',e=>{const q=p.get(e.pointerId);
        if(!q){if(this.follow&&e.pointerType==='mouse'&&!reduce){const r=c.getBoundingClientRect();this.goal=this.home+((e.clientX-r.left)/r.width-.5)*1.7;this.touch()}return}
        if(p.size===2){const o=[...p.values()].find(z=>z.pointerId!==e.pointerId),d=Math.hypot(e.clientX-o.clientX,e.clientY-o.clientY);if(dist)this.setZoom(this.zoom*d/dist);dist=d;p.set(e.pointerId,e);return}
        const dx=e.clientX-q.clientX,dy=e.clientY-q.clientY;moved+=Math.abs(dx)+Math.abs(dy);this.goal=undefined;this.yaw+=dx*.011;this.vy=dx*.011;if(this.both||e.pointerType==='mouse')this.pitch=Math.max(-.5,Math.min(1.35,this.pitch+dy*.008));p.set(e.pointerId,e);this.touch()});
      const up=e=>{if(!p.has(e.pointerId))return;p.delete(e.pointerId);dist=0;this.drag=p.size>0;if(e.type==='pointerup'&&moved<7)this.tap?.();else if(e.type==='pointerup')this.nudged=true;if(reduce)this.vy=0;this.touch()};
      c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
      c.addEventListener('pointerleave',()=>{if(this.follow&&!p.size&&!this.nudged){this.goal=this.home;this.touch()}});
      c.addEventListener('keydown',e=>{const k={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[e.key];if(k){e.preventDefault();this.goal=undefined;this.yaw+=k[0];this.pitch=Math.max(-.5,Math.min(1.35,this.pitch+k[1]));this.touch()}if(e.key==='Enter'&&this.tap)this.tap()})}
    setZoom(z){this.zoom=Math.max(.6,Math.min(3.2,z));this.touch()}
    step(){let on=false;if(this.goal!==undefined){const d=this.goal-this.yaw;if(Math.abs(d)>.002){this.yaw+=d*.14;on=true}else this.goal=undefined}if(!this.drag&&Math.abs(this.vy)>.0008){this.yaw+=this.vy;this.vy*=.93;on=true}return on}
    draw(scale=Math.min(devicePixelRatio||1,2)){
      const w=Math.round(this.cv.clientWidth*scale),h=Math.round(this.cv.clientHeight*scale);if(!w||!h||!this.geo)return;this.render(w,h);if(this.cv.width!==w||this.cv.height!==h){this.cv.width=w;this.cv.height=h}else this.ctx.clearRect(0,0,w,h);this.ctx.drawImage(R.domElement,0,R.domElement.height-h,w,h,0,0,w,h)}
    render(w,h){const D=R.domElement;if(D.width<w||D.height<h)R.setSize(Math.max(D.width,w),Math.max(D.height,h),false);R.setViewport(0,0,w,h);R.setScissor(0,0,w,h);R.setScissorTest(true);
      this.grp.rotation.y=this.yaw;S.add(this.grp);const asp=w/h,t=Math.tan(C.fov*Math.PI/360);
      const need=Math.max((this.H*.56+this.wide*.16)/t,this.wide*.54/t/asp)+this.wide*.3;const d=need/this.zoom/this.fit;C.aspect=asp;C.near=d/50;C.far=d*6;C.position.set(0,Math.sin(this.pitch)*d,Math.cos(this.pitch)*d);C.lookAt(0,0,0);C.updateProjectionMatrix();C.updateMatrixWorld();this.grp.updateMatrixWorld(true);
      U.a.value.set(...hex(this.a));U.b.value.set(...hex(this.b));U.cut.value=this.cut>=1?1e6:this.minY+this.h*this.cut;U.layer.value=Math.max(this.h/150,(this.flat?.6:4)*2*d*t/h,this.rad/400);U.hot.value=this.hot;
      U.cam.value.copy(C.position).applyMatrix4(new THREE.Matrix4().copy(this.mesh.matrixWorld).invert());U.up.value.set(0,1,0).transformDirection(this.mesh.matrixWorld);
      mats.forEach(m=>m.uniformsNeedUpdate=true);this.wm.visible=this.wire>0;this.mesh.visible=this.wire<1;wireM.opacity=this.wire*.75;
      shadow.visible=!this.flat&&this.pitch>0;shadow.position.y=-this.H/2-.2;shadow.scale.set(this.size.x*1.5,1,this.size.z*1.6);shadow.rotation.y=this.yaw;shadow.material.uniforms.o.value=this.shade;
      nozzle.visible=!!this.head&&this.cut<1;if(nozzle.visible){const y=-this.H/2+this.h*this.cut,k=this.cut*160;nozzle.scale.setScalar(this.rad/62);nozzle.position.set(Math.sin(k*1.3)*this.size.x*.24,y,Math.cos(k)*this.size.z*.22)}
      R.render(S,C);S.remove(this.grp)}
    shot(n=144){if(!ok||!this.geo)return'';this.render(n,n);const c=document.createElement('canvas');c.width=c.height=n;c.getContext('2d').drawImage(R.domElement,0,R.domElement.height-n,n,n,0,0,n,n);return c.toDataURL('image/png')}
  }
  let raf=0;const tick=()=>{raf=0;let on=false;for(const v of views)if(v.seen&&(v.dirty||v.vy||v.goal!==undefined)){v.dirty=false;if(v.step()){v.dirty=true;on=true}v.draw()}if(on)wake()};
  const wake=()=>{if(ok&&!raf)raf=requestAnimationFrame(tick)};
  V.ok=()=>ok;V.reduce=reduce;V.geometry=load;return V;
})();
