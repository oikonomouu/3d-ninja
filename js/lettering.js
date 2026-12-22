// Turns typed text into printable solids: draw it, trace the outline, extrude it.
const Lettering = (()=>{
  const H=150, FONT=`900 ${H}px "Sofia Sans Extra Condensed","Arial Narrow",Impact,sans-serif`, c=document.createElement('canvas'), x=c.getContext('2d',{willReadFrequently:true});
  function trace(w,h,paint){c.width=w;c.height=h;x.fillStyle='#000';x.fillRect(0,0,w,h);x.fillStyle=x.strokeStyle='#fff';x.lineJoin=x.lineCap='round';x.font=FONT;x.textBaseline='alphabetic';paint(x);
    const d=x.getImageData(0,0,w,h).data,s=2,W=Math.floor(w/s),G=Math.floor(h/s),v=(i,j)=>d[(j*s*w+i*s)*4]/255-.5,next=new Map();
    const I=(i,j,e)=>{const p=[[i,j,i+1,j],[i+1,j,i+1,j+1],[i,j+1,i+1,j+1],[i,j,i,j+1]][e],a=v(p[0],p[1]),b=v(p[2],p[3]),t=a/(a-b);return[(p[0]+(p[2]-p[0])*t)*s,(p[1]+(p[3]-p[1])*t)*s]};
    const K=(i,j,e)=>e===0?`h${i},${j}`:e===2?`h${i},${j+1}`:e===3?`v${i},${j}`:`v${i+1},${j}`;
    const T={1:[[3,0]],2:[[0,1]],3:[[3,1]],4:[[1,2]],5:[[3,0],[1,2]],6:[[0,2]],7:[[3,2]],8:[[2,3]],9:[[2,0]],10:[[0,1],[2,3]],11:[[2,1]],12:[[1,3]],13:[[1,0]],14:[[0,3]]};
    for(let j=0;j<G-1;j++)for(let i=0;i<W-1;i++){const m=(v(i,j)>0)|(v(i+1,j)>0)<<1|(v(i+1,j+1)>0)<<2|(v(i,j+1)>0)<<3;for(const[a,b]of T[m]||[])next.set(K(i,j,a),[I(i,j,a),K(i,j,b)])}
    const loops=[];while(next.size){let k=next.keys().next().value;const l=[];while(next.has(k)){const[p,n]=next.get(k);next.delete(k);l.push(p);k=n}if(l.length>6)loops.push(slim(l))}return loops}
  const slim=l=>{const keep=[];let a=l[0];keep.push(a);for(let i=1;i<l.length-1;i++){let bad=false;const b=l[i+1],n=Math.hypot(b[0]-a[0],b[1]-a[1])||1;for(let k=Math.max(1,l.indexOf(a)+1);k<=i;k++)if(Math.abs((b[0]-a[0])*(a[1]-l[k][1])-(a[0]-l[k][0])*(b[1]-a[1]))/n>.45){bad=true;break}if(bad){a=l[i];keep.push(a)}}keep.push(l[l.length-1]);return keep};
  const area=l=>l.reduce((s,p,i)=>{const q=l[(i+1)%l.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2;
  const inside=(p,l)=>{let r=false;for(let i=0,j=l.length-1;i<l.length;j=i++)if((l[i][1]>p[1])!==(l[j][1]>p[1])&&p[0]<(l[j][0]-l[i][0])*(p[1]-l[i][1])/(l[j][1]-l[i][1])+l[i][0])r=!r;return r};
  function solid(loops,k,z0,z1){const L=loops.filter(l=>Math.abs(area(l))>40).map(l=>({l,d:0}));for(const a of L)a.d=L.filter(b=>b!==a&&inside(a.l[0],b.l)).length;const pt=l=>l.map(p=>new THREE.Vector2(p[0]*k,-p[1]*k)),shapes=[];
    for(const o of L.filter(o=>o.d%2===0)){const s=new THREE.Shape(pt(o.l));for(const q of L)if(q.d===o.d+1&&inside(q.l[0],o.l))s.holes.push(new THREE.Path(pt(q.l)));shapes.push(s)}
    if(!shapes.length)return null;const g=new THREE.ExtrudeGeometry(shapes,{depth:z1-z0,bevelEnabled:false,curveSegments:1});g.translate(0,0,z0);return g}
  function build(word,kind){word=word.trim()||'3D';x.font=FONT;const tw=Math.ceil(x.measureText(word).width),pad=40,ring=kind==='key'?52:0,w=tw+pad*2+ring,h=H*1.5+pad*2|0,bx=pad+ring,by=pad+H*1.08;
    const text=trace(w,h,c=>{c.fillText(word,bx,by)});
    const base=trace(w,h,c=>{if(kind==='key'){c.lineWidth=26;c.strokeText(word,bx,by);c.fillText(word,bx,by);const cy=by-H*.33;c.fillRect(bx-24,cy-15,tw+26,30);c.beginPath();c.arc(bx-30,cy,27,0,7);c.fill();c.fillStyle='#000';c.beginPath();c.arc(bx-32,cy,13,0,7);c.fill()}else{c.lineWidth=12;c.strokeText(word,bx,by);c.fillText(word,bx,by);c.fillRect(bx-18,by-8,tw+36,34)}});
    const target=kind==='key'?Math.min(90,34+word.length*8):Math.min(200,60+word.length*18),xs=base.flat().map(p=>p[0]),k=target/(Math.max(...xs)-Math.min(...xs));
    const A=solid(text,k,kind==='key'?3:12,kind==='key'?5.4:16),B=solid(base,k,0,kind==='key'?3:12);if(!A||!B)return null;
    const nA=A.attributes.position.count,nB=B.attributes.position.count,P=new Float32Array((nA+nB)*3),N=new Float32Array((nA+nB)*3);let o=0;
    for(const g of[A,B]){const p=g.attributes.position.array,n=g.attributes.normal.array;for(let i=0;i<p.length;i+=3,o+=3){P[o]=p[i];P[o+1]=p[i+2];P[o+2]=-p[i+1];N[o]=n[i];N[o+1]=n[i+2];N[o+2]=-n[i+1]}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.computeBoundingBox();const b=g.boundingBox,cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;g.translate(-cx,0,-cz);g.addGroup(0,nA,0);g.addGroup(nA,nB,1);
    const Q=new Float32Array(P.length);for(let i=0;i<P.length;i+=3){Q[i]=P[i];Q[i+1]=-P[i+2];Q[i+2]=P[i+1]}return{g,m:Files.measure(Q)}}
  return{build,ready:()=>document.fonts?.load(`900 40px "Sofia Sans Extra Condensed"`,'ΝίντζαNinja').catch(()=>{})};
})();
