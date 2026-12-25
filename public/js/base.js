// Small helpers that every page uses.
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],store=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('n3d-'+k));localStorage.setItem('n3d-'+k,JSON.stringify(v))}catch{return null}};
const el=(t,p={},...c)=>{const n=document.createElement(t);for(const k in p)k==='class'?n.className=p[k]:k.startsWith('on')?n.addEventListener(k.slice(2),p[k]):k in n&&typeof p[k]!=='string'?n[k]=p[k]:n.setAttribute(k,p[k]);n.append(...c.flat().filter(x=>x!=null&&x!==false));return n};
const eurOf=l=>v=>new Intl.NumberFormat(l==='el'?'el-GR':'en-IE',{style:'currency',currency:'EUR'}).format(v/100);
// Calls the shop. A failure carries the server's code in `code` and its details in `more`.
async function api(path,data,method=data===undefined?'GET':'POST'){
  let r;const raw=data instanceof Blob;
  try{r=await fetch('/api/'+path,{method,headers:data===undefined||raw?{}:{'content-type':'application/json'},body:data===undefined?undefined:raw?data:JSON.stringify(data)})}catch{throw Object.assign(Error('net'),{code:'net',more:{}})}
  const j=await r.json().catch(()=>({error:'server'}));if(!r.ok)throw Object.assign(Error(j.error),{code:j.error,status:r.status,more:j});return j}
