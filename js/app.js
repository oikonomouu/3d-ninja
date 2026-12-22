(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],store=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('n3d-'+k));localStorage.setItem('n3d-'+k,JSON.stringify(v))}catch{return null}};
const el=(t,p={},...c)=>{const n=document.createElement(t);for(const k in p)k==='class'?n.className=p[k]:k.startsWith('on')?n.addEventListener(k.slice(2),p[k]):k in n&&typeof p[k]!=='string'?n[k]=p[k]:n.setAttribute(k,p[k]);n.append(...c.filter(x=>x!=null));return n};
let L=store('lang')||'el',tr=T[L];
const eur=v=>new Intl.NumberFormat(L==='el'?'el-GR':'en-IE',{style:'currency',currency:'EUR'}).format(v),num=(v,d=0)=>new Intl.NumberFormat(L==='el'?'el-GR':'en-IE',{maximumFractionDigits:d}).format(v);
const cname=i=>COLORS[i][L==='el'?1:2],item=id=>ITEMS.find(i=>i.id===id);
// Sample price: start-up cost + plastic + machine time, scaled by size and material. Replace with real prices.
const price=(it,s=1,mat=it.mat)=>{const d=DATA[it.id],v=s**2.5;return Math.max(4.9,Math.round((3+(d.g+d.sup)*v*.07+d.h*v*1.1)*MATERIALS[mat].k)-.1)};
let toastT;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2200)};
function swatches(box,get,set){box.replaceChildren(...COLORS.map((c,i)=>{const b=el('button',{type:'button','aria-label':cname(i),title:cname(i),'aria-pressed':String(get()===i),onclick:()=>{set(i);swatches(box,get,set);box.children[i].focus({preventScroll:true})}},el('i'));b.style.setProperty('--s',c[0]);return b}))}
if(!View.ok()){const p=el('p',{class:'note'},tr.nogl);$('#catline').before(p)}

/* language */
const GR={};$$('[data-t]').forEach(n=>GR[n.dataset.t]=n.innerHTML);const GRPH=$('#b-what').placeholder;
const redraw=[];
function lang(l){L=l;tr=T[l];store('lang',l);document.documentElement.lang=l;$$('[data-t]').forEach(n=>n.textContent=l==='el'?GR[n.dataset.t]:EN[n.dataset.t]);$('#b-what').placeholder=l==='el'?GRPH:EN['bf-ph'];$$('.lang button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lang===l));redraw.forEach(f=>f())}
$$('.lang button').forEach(b=>b.onclick=()=>lang(b.dataset.lang));

/* hero */
const hero=new View($('#hero'),{yaw:-.42,pitch:.16,a:'#17191a',b:'#f2f2ee',head:true,shade:.45,fit:1.12});
const range=$('#layer'),LAYERS=()=>Math.round((hero.h||115)/.2);
const setCut=v=>{hero.cut=v;hero.hot=v<1?1:0;$('#layer-o').textContent=tr.layer(num(Math.round(v*LAYERS())),num(LAYERS()));hero.touch()};
let intro;range.addEventListener('input',()=>{intro?.kill();setCut(range.value/1000)});
redraw.push(()=>setCut(range.value/1000));
hero.load('ninja').then(()=>{const s={v:.03,y:-1.5};if(View.reduce||!hero.geo)return setCut(1);
  hero.cv.addEventListener('pointerdown',()=>gsap.killTweensOf(s,'y'));
  intro=gsap.to(s,{v:1,duration:3.6,ease:'power1.inOut',onUpdate:()=>{setCut(s.v);range.value=s.v*1000}});gsap.to(s,{y:-.42,duration:4,ease:'power2.out',onUpdate:()=>{hero.yaw=s.y}})});

/* catalogue */
let cat='all',paint=null;const cards=new Map();
function card(it){const cv=el('canvas',{'tabindex':'0',role:'img'}),h=el('h3'),p=el('span'),s=el('small'),b=el('button',{type:'button',onclick:()=>open(it)},h,p,s),a=el('article',{class:'card'},cv,b);
  const v=new View(cv,{yaw:it.yaw,follow:true,fit:1.14,a:COLORS[it.c1][0],b:COLORS[it.c2][0],shade:0,tap:()=>open(it)});v.onseen=()=>{if(!v.asked){v.asked=true;v.load(it.id)}};
  const text=()=>{h.textContent=it.name[L];p.textContent=eur(price(it));s.textContent=it.text[L];cv.setAttribute('aria-label',it.name[L])};text();redraw.push(text);cards.set(it.id,{a,v,it});return a}
$('#grid').append(...ITEMS.map(card));
function cats(){$('#cats').replaceChildren(...[['all',tr.all,tr.all],...CATS].map(c=>el('button',{type:'button','aria-pressed':String(cat===c[0]),onclick:()=>{cat=c[0];cats();$(`#cats [aria-pressed=true]`).focus({preventScroll:true})}},L==='el'?c[1]:c[2])));
  let n=0;for(const{a,it}of cards.values()){const on=cat==='all'||it.cat===cat;a.hidden=!on;n+=on}const c=CATS.find(c=>c[0]===cat);$('#catline').textContent=tr.count(n,c?c[L==='el'?3:4]:'')}
function repaint(){for(const{v,it}of cards.values()){const c=paint??it.c1;v.a=COLORS[c][0];v.b=COLORS[it.c2===c?(c===2?1:2):it.c2][0];v.touch()}}
redraw.push(cats,()=>swatches($('#paint'),()=>paint,i=>{paint=paint===i?null:i;repaint()}));

/* product dialog */
const prod=$('#prod'),pv=new View($('#prodv'),{both:true,shade:0});let cur;
const PS=()=>+$('#p-size').value/100;
function open(it){const c1=paint??it.c1;cur={it,mat:it.mat,c1,c2:it.c2===c1?(c1===2?1:2):it.c2};Object.assign(pv,{yaw:it.yaw,pitch:.26,zoom:1,cut:1,hot:0,vy:0,goal:undefined});$('#p-layer').value=1000;const d=DATA[it.id],mx=Math.floor(Math.min(300/Math.min(d.dim[0],d.dim[1]),320/Math.max(...d.dim),2)*20)*5;$('#p-size').max=mx;$('#p-size').value=100;
  prodText();if(!prod.open)prod.showModal();$('#pform').scrollTop=prod.scrollTop=0;pv.load(it.id).then(()=>{$('#p-two').hidden=!pv.geo||pv.geo.groups.length<2;pv.touch()})}
function prodText(){if(!cur)return;const{it}=cur,s=PS(),d=DATA[it.id];pv.a=COLORS[cur.c1][0];pv.b=COLORS[cur.c2][0];pv.touch();
  $('#p-name').textContent=it.name[L];$('#p-desc').textContent=it.text[L];$('#prodv').setAttribute('aria-label',it.name[L]);
  $('#p-mat').replaceChildren(...Object.keys(MATERIALS).map(m=>el('button',{type:'button','aria-pressed':String(cur.mat===m),onclick:()=>{cur.mat=m;prodText();$('#p-mat [aria-pressed=true]').focus()}},m)));$('#p-mat-h').textContent=MATERIALS[cur.mat][L];
  swatches($('#p-c1'),()=>cur.c1,i=>{cur.c1=i;prodText()});swatches($('#p-c2'),()=>cur.c2,i=>{cur.c2=i;prodText()});sizeText()}
function sizeText(){const{it}=cur,s=PS(),d=DATA[it.id];$('#p-size-o').textContent=num(s*100)+'%';$('#p-facts').textContent=tr.facts(d.dim.map(v=>num(v*s)).join(' × '),num(Math.max(1,(d.g)*s**2.5)),d.sup<.5);$('#p-price').textContent=eur(price(it,s,cur.mat))}
$('#p-size').oninput=sizeText;$('#p-layer').oninput=e=>{pv.cut=e.target.value/1000;pv.hot=0;pv.touch()};$('#zin').onclick=()=>pv.setZoom(pv.zoom*1.25);$('#zout').onclick=()=>pv.setZoom(pv.zoom/1.25);
redraw.push(prodText);
$('#pform').onsubmit=e=>{e.preventDefault();const{it,mat,c1,c2}=cur,s=PS();pv.cut=1;add({kind:'item',id:it.id,mat,c1,c2:pv.geo?.groups.length>1?c2:null,s,price:price(it,s,mat),img:pv.shot()});prod.close()};
$$('dialog').forEach(d=>{d.querySelector('[data-close]').onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})});

/* upload */
const uv=new View($('#upv'),{both:false,shade:0,yaw:-.5,a:COLORS[0][0]});let up=null;
async function take(f){const ext=f.name.split('.').pop().toLowerCase(),t=$('#bed-t');$('#up-info').hidden=true;
  if(!['stl','obj','3mf','step','stp'].includes(ext)){up=null;t.hidden=false;t.textContent=tr.type;return}
  if(ext[0]==='s'&&ext!=='stl'){up={name:f.name,step:true};uv.tilt.clear();uv.geo=null;uv.ctx.clearRect(0,0,9999,9999);t.hidden=false;t.textContent=tr.step;return upInfo()}
  t.hidden=false;t.textContent=tr.reading;await new Promise(r=>setTimeout(r,30));
  try{const P=await Files.read(f);up={name:f.name,P,k:1,mat:'PLA'};fit();t.hidden=true}catch(e){up=null;t.textContent=tr.bad}upInfo()}
function fit(){const Q=up.k===1?up.P:up.P.map(v=>v*up.k);up.m=Files.measure(Q);const old=uv.geo;uv.set(Files.geometry(Q,up.m));old?.dispose();if(!View.reduce){const s={y:-2};gsap.to(s,{y:-.5,duration:1.1,ease:'power3.out',onUpdate:()=>{if(!uv.drag){uv.yaw=s.y;uv.touch()}}})}}
function upInfo(){const b=$('#up-info');if(!up){b.hidden=true;return}b.hidden=false;const m=up.m,dl=el('dl');
  if(m)for(const[k,v]of[[tr.dims,m.dim.map(x=>num(x,x<10?1:0)).join(' × ')+' mm'],[tr.weight,num(Math.max(1,Files.grams(m.vol,m.area)))+' g'],[tr.tris,num(m.n)]])dl.append(el('div',{},el('dt',{},k),el('dd',{},v)));
  const warn=(t,...x)=>el('div',{class:'warn'},el('span',{},t),...x),mx=m?Math.max(...m.dim):0,sc=(t,k)=>el('button',{type:'button',class:'btn go',onclick:()=>{up.k=k;fit();upInfo()}},t);
  const err=el('p',{class:'warn',role:'alert',hidden:true},tr.rightsE),ok=el('input',{type:'checkbox',id:'rights'});
  b.replaceChildren(el('p',{},el('strong',{},up.name)),...(m?[dl]:[]),...(m&&mx<4?[warn(tr.tiny,el('div',{class:'row'},sc(tr.inch,25.4),sc(tr.metre,1000)))]:[]),...(m&&(mx>325||[...m.dim].sort((a,b)=>b-a)[1]>320)?[warn(tr.big)]:[]),...(m?.open?[warn(tr.open)]:[]),
    el('label',{style:'display:flex;gap:12px;align-items:center;min-height:44px'},ok,tr.rights),err,
    el('button',{type:'button',class:'btn dark',onclick:()=>{if(!ok.checked){err.hidden=false;ok.focus();return}add({kind:'file',name:up.name,note:m?m.dim.map(x=>num(x)).join(' × ')+' mm':'',price:null,img:m?uv.shot():''})}},tr.ask));ok.style.cssText='width:24px;height:24px;accent-color:#000'}
$('#file').onchange=e=>{if(e.target.files[0])take(e.target.files[0]);e.target.value=''};
$('#sample').onclick=async()=>{const r=await fetch('models/sample.json').then(r=>r.json()).catch(()=>null);if(!r)return;take(new File([Uint8Array.from(atob(r.stl),c=>c.charCodeAt(0))],'stegosaurus.stl'))};
const bed=$('#upload .bed'),zone=$('#upload');for(const n of['dragenter','dragover'])zone.addEventListener(n,e=>{e.preventDefault();bed.classList.add('over')});for(const n of['dragleave','drop'])zone.addEventListener(n,e=>{e.preventDefault();if(n==='drop'||!zone.contains(e.relatedTarget))bed.classList.remove('over')});zone.addEventListener('drop',e=>{if(e.dataTransfer.files[0])take(e.dataTransfer.files[0])});
redraw.push(upInfo,()=>{if(!up)$('#bed-t').textContent=L==='el'?GR.bed:EN.bed});

/* name maker */
const nv=new View($('#namev'),{yaw:-.4,pitch:.1,shade:0}),nm={a:0,b:1,price:0};
const nprice=()=>{const k=$('#nameform').kind.value,g=Files.grams(nm.m.vol,nm.m.area);return Math.max(k==='key'?4.9:9.9,Math.round(3+g*.35)-.1)};
function nameText(){if(!nm.m)return;nm.price=nprice();$('#nm-price').textContent=eur(nm.price);$('#nm-dim').textContent=nm.m.dim.map(v=>num(v)).join(' × ')+' mm'}
function nameBuild(){if(!View.ok())return;const r=Lettering.build($('#nm').value,$('#nameform').kind.value);if(!r)return;const old=nv.geo;nv.set(r.g,true);old?.dispose();nm.m=r.m;nv.a=COLORS[nm.a][0];nv.b=COLORS[nm.b][0];nameText()}
let nt;$('#nm').addEventListener('input',()=>{clearTimeout(nt);nt=setTimeout(nameBuild,70)});$$('[name=kind]').forEach(r=>r.onchange=nameBuild);
const nsw=()=>{swatches($('#nsw1'),()=>nm.a,i=>{nm.a=i;nv.a=COLORS[i][0];nv.touch()});swatches($('#nsw2'),()=>nm.b,i=>{nm.b=i;nv.b=COLORS[i][0];nv.touch()})};redraw.push(nsw,nameText);
Lettering.ready().then(nameBuild);
$('#nameform').onsubmit=e=>{e.preventDefault();if(!nm.m)return;const k=e.target.kind.value;add({kind:'name',word:$('#nm').value.trim()||'3D',form:k,c1:nm.a,c2:nm.b,price:nm.price,img:nv.shot()})};

/* process */
const pr=new View($('#procv'),{yaw:-.9,pitch:.3,shade:0,a:COLORS[0][0],wire:1,fit:.96});pr.load('bracket').then(()=>stage(0));
function stage(p){const li=$$('#steps li'),i=Math.min(3,Math.floor(p*4));li.forEach((n,k)=>n.classList.toggle('on',k===i));const q=p*4;
  pr.wire=q<1?.35:q<2?1:0;pr.cut=q<2?1:q<3?Math.max(.03,q-2):1;pr.hot=q>=2&&q<3?1:0;pr.head=q>=2&&q<3;pr.a=q<1?'#3a413b':q>=3?COLORS[0][0]:'#8d9499';if(!pr.drag&&!pr.vy)pr.yaw=-1+p*1.1;pr.touch()}
gsap.registerPlugin(ScrollTrigger);ScrollTrigger.create({trigger:'#steps',start:'top 55%',end:'bottom 60%',onUpdate:s=>stage(s.progress)});
let rf;new ResizeObserver(()=>{clearTimeout(rf);rf=setTimeout(()=>ScrollTrigger.refresh(),250)}).observe(document.body);

/* brief */
redraw.push(()=>$('#ideas').replaceChildren(...tr.ideas.map(t=>el('button',{type:'button',onclick:()=>{const a=$('#b-what');a.value=t+': ';a.focus()}},t))));
$('#brief').onsubmit=e=>{e.preventDefault();const w=$('#b-what'),er=$('#b-what-e');if(w.value.trim().length<4){er.textContent=tr.whatE;w.setAttribute('aria-invalid','true');w.focus();return}er.textContent='';w.removeAttribute('aria-invalid');
  add({kind:'brief',text:w.value.trim(),note:[$('#b-size').value,$('#b-use').selectedOptions[0].textContent,$('#b-photo').files[0]?.name].filter(Boolean).join(', '),price:null});e.target.reset();store('brief',null)};
const keep=['b-what','b-size'];const sv=store('brief');if(sv)keep.forEach(k=>$('#'+k).value=sv[k]||'');keep.forEach(k=>$('#'+k).addEventListener('input',()=>store('brief',Object.fromEntries(keep.map(k=>[k,$('#'+k).value])))));

/* materials */
let need='in';function mats(){$('#needs').replaceChildren(...tr.needs.map(([k,t])=>el('button',{type:'button','aria-pressed':String(k===need),onclick:()=>{need=k;mats();$('#needs [aria-pressed=true]').focus({preventScroll:true})}},t)));
  if(!$('#mats').children.length)$('#mats').append(...Object.keys(MATERIALS).map(m=>el('div',{class:'mat','data-m':m})));
  for(const n of $('#mats').children){const m=MATERIALS[n.dataset.m];n.classList.toggle('on',m.for.includes(need));const i=el('i');i.style.width=(m.deg||0)+'%';n.replaceChildren(el('h3',{translate:'no'},n.dataset.m),el('div',{class:'deg','aria-hidden':'true'},i),el('b',{},m.deg?`${tr.upTo} ${m.deg} °C`:tr.flexT),el('p',{},m[L]))}}
redraw.push(mats);

/* cart and demo checkout */
let cart=store('cart')||[],step='cart',form=store('who')||{};
const save=()=>{if(store('cart',cart)===null)store('cart',cart.map(c=>({...c,img:''})));$('#cart-n').textContent=cart.reduce((s,c)=>s+c.n,0)};
function add(c){const key=JSON.stringify({...c,img:0,price:0}),x=cart.find(i=>i.key===key);x?x.n++:cart.push({...c,key,n:1});step='cart';save();toast(tr.added);if($('#cart').open)cartView()}
const label=c=>c.kind==='item'?item(c.id).name[L]:c.kind==='name'?`${tr[c.form]} “${c.word}”`:c.kind==='file'?tr.file:tr.brief;
const detail=c=>c.kind==='item'?`${c.mat}, ${cname(c.c1)}${c.c2!=null?' + '+cname(c.c2):''}, ${num(c.s*100)}%`:c.kind==='name'?`${cname(c.c1)} + ${cname(c.c2)}`:c.kind==='file'?[c.name,c.note].filter(Boolean).join(', '):[c.text,c.note].filter(Boolean).join('. ');
const total=()=>cart.reduce((s,c)=>s+(c.price||0)*c.n,0);
function cartView(){const b=$('#cart-b');if(!cart.length)return b.replaceChildren(el('p',{},tr.empty));const t=total(),quote=cart.some(c=>c.price==null);
  const rows=cart.map((c,i)=>{const q=d=>()=>{c.n=Math.max(1,c.n+d);save();cartView()};return el('div',{class:'item'},c.img?el('img',{src:c.img,alt:'',width:'72',height:'72'}):el('span'),el('div',{},el('b',{},label(c)),el('p',{},detail(c)),el('div',{class:'q'},el('button',{type:'button','aria-label':tr.less,onclick:q(-1)},'−'),el('span',{},String(c.n)),el('button',{type:'button','aria-label':tr.more,onclick:q(1)},'+'),el('button',{type:'button',class:'rm',onclick:()=>{cart.splice(i,1);save();cartView()}},tr.rm))),el('b',{},c.price==null?tr.later:eur(c.price*c.n)))});
  if(step==='done'){const text=['3D Ninja',...cart.map(c=>`${c.n} × ${label(c)} (${detail(c)}): ${c.price==null?tr.later:eur(c.price*c.n)}`),`${tr.total}: ${eur(t)}`].join('\n');
    return b.replaceChildren(el('p',{class:'note'},t?tr.demo:tr.demoQ),el('pre',{style:'white-space:pre-wrap;margin:0;font:inherit;overflow-wrap:anywhere'},text),el('div',{class:'row'},el('button',{type:'button',class:'btn go',onclick:e=>navigator.clipboard.writeText(text).then(()=>toast(tr.copied)).catch(()=>{const r=document.createRange();r.selectNodeContents(b.querySelector('pre'));getSelection().removeAllRanges();getSelection().addRange(r)})},tr.copy),el('button',{type:'button',class:'btn line',onclick:()=>{step='cart';cartView()}},tr.back)))}
  const F=[['name','name','text',tr.nameE,v=>v.trim().length>1],['mail','email','email',tr.mailE,v=>/^\S+@\S+\.\S+$/.test(v)],['tel','tel','tel','',()=>true],['addr','street-address','text',tr.addrE,v=>v.trim().length>4]];
  const f=el('form',{novalidate:true,onsubmit:e=>{e.preventDefault();let bad;for(const[k,,,m,test]of F){const i=$('#w-'+k),ok=test(i.value);$('#e-'+k).textContent=ok?'':m;i.setAttribute('aria-invalid',String(!ok));if(!ok)bad??=i}if(bad)return bad.focus();step='done';cartView();$('#cart').scrollTop=0}},
    ...F.map(([k,ac,ty])=>{const i=el('input',{id:'w-'+k,name:k,type:ty,autocomplete:ac,'aria-describedby':'e-'+k,oninput:e=>{form[k]=e.target.value}});i.value=form[k]||'';if(ty==='email')i.spellcheck=false;return el('div',{class:'f'},el('label',{for:'w-'+k},tr[k]),i,el('p',{class:'err',id:'e-'+k}))}),
    el('button',{class:'btn go'},t?tr.pay:tr.send));
  b.replaceChildren(...rows,el('p',{class:'sum'},el('span',{},tr.total),el('strong',{},eur(t))),...(quote?[el('p',{class:'note'},tr.quoteNote)]:[]),f)}
$('#open-cart').onclick=()=>{step='cart';cartView();$('#cart').showModal()};redraw.push(()=>{if($('#cart').open)cartView()});
save();lang(L);
})();
