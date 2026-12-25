// Language and shared words for the order, account and text pages.
let L=store('lang')==='en'?'en':'el';
const say=(a,b)=>L==='el'?a:b,eur=v=>eurOf(L)(v),day=t=>new Date(t).toLocaleDateString(L==='el'?'el-GR':'en-GB'),onLang=[];
const NOTE={net:['Δεν υπάρχει σύνδεση. Δοκίμασε ξανά.','No connection. Try again.'],slow:['Πολλές προσπάθειες μαζί. Δοκίμασε ξανά σε λίγο.','Too many tries at once. Try again in a moment.'],field:['Κάποιο στοιχείο δεν είναι σωστό. Έλεγξέ το.','One of the details is not right. Check it.'],
  order:['Δεν βρέθηκε αυτή η παραγγελία. Άνοιξε τον σύνδεσμο ολόκληρο, όπως ήρθε στο email.','This order was not found. Open the whole link, as it came by email.'],login:['Ο σύνδεσμος έληξε ή χρησιμοποιήθηκε ήδη. Ζήτησε καινούριο.','The link has expired or was already used. Ask for a new one.'],pay:['Η πληρωμή δεν άνοιξε. Δοκίμασε ξανά.','The payment page did not open. Try again.'],state:['Η παραγγελία άλλαξε στο μεταξύ. Ανανέωσε τη σελίδα.','The order has changed since. Reload the page.'],server:['Κάτι πήγε στραβά σε εμάς. Δοκίμασε ξανά σε λίγο.','Something went wrong on our side. Try again in a moment.']};
const why=x=>say(...(NOTE[x.code]||NOTE.server)),main=(...c)=>$('#main').replaceChildren(...c.flat().filter(Boolean));
function field(id,text,p={}){return el('div',{class:'f'},el('label',{for:id},text),el(p.rows?'textarea':'input',{id,...(p.rows?{}:{type:'text'}),...p}))}
function setLang(){document.documentElement.lang=L;$('#lang').textContent=L==='el'?'English':'Ελληνικά';$('#lang').lang=L==='el'?'en':'el';$$('[data-en]').forEach(n=>{n.dataset.el??=n.textContent;n.textContent=n.dataset[L]});$$('[data-l]').forEach(n=>n.hidden=n.dataset.l!==L);onLang.forEach(f=>f())}
$('#lang').onclick=()=>{L=L==='el'?'en':'el';store('lang',L);setLang()};
setLang();
