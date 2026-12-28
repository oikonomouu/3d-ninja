// One order, opened by its private link. Also where the payment page sends the customer back.
const Q=new URLSearchParams(location.search),back=Q.has('back'),fresh=Q.has('paid');let O=null,err=null,tries=0;
if(!Q.get('c')){const last=store('last');if(back&&last&&new URL(last,location.href).origin===location.origin)location.replace(last+'&back=1');else err={code:'order'}}
const code=Q.get('c'),key=Q.get('k');
const HELP={quote:['Βλέπουμε τι χρειάζεσαι και σου στέλνουμε τιμή. Δεν έχεις χρεωθεί τίποτα.','We are looking at what you need and will send you a price. Nothing has been charged.'],new:['Μόλις πληρώσεις, μπαίνει στη σειρά για εκτύπωση.','Once you pay, it joins the print queue.'],paid:['Η πληρωμή έγινε. Ξεκινάμε σύντομα την εκτύπωση.','Payment received. Printing starts soon.'],printing:['Τυπώνεται τώρα.','It is being printed now.'],sent:['Το δέμα έφυγε.','The parcel is on its way.'],done:['Ευχαριστούμε!','Thank you!'],cancelled:['Η παραγγελία ακυρώθηκε.','This order was cancelled.'],refunded:['Τα χρήματα επιστράφηκαν.','The money was returned.']};
function draw(){
  if(err)return main(el('h1',{},say('Η παραγγελία σου','Your order')),el('p',{class:'note'},why(err)),el('p',{},el('a',{href:'/account'},say('Βρες τις παραγγελίες σου με το email σου','Find your orders with your email'))));
  if(!O)return;const pay=O.status==='new',e=el('p',{class:'err',role:'alert'}),quote=O.status==='quote';
  const line=(k,v,c='sum small')=>el('p',{class:c},el('span',{},k),el('strong',{},v));
  main(el('h1',{},say('Παραγγελία ','Order '),el('span',{translate:'no'},O.code)),el('p',{class:'state'},O.statusText[L]),
    pay&&back&&el('p',{class:'note'},say('Η πληρωμή δεν ολοκληρώθηκε και δεν χρεώθηκες. Μπορείς να δοκιμάσεις ξανά.','The payment did not go through and you were not charged. You can try again.')),
    el('p',{},say(...HELP[O.status])),O.tracking&&el('p',{},say('Αριθμός αποστολής: ','Tracking number: '),el('b',{translate:'no'},O.tracking)),
    el('div',{class:'olist'},O.items.map(i=>el('div',{},el('b',{},`${i.qty} × ${i.label[L]}`),el('b',{},i.unit==null?say('Θα τιμολογηθεί','To be priced'):eur(i.unit*i.qty)),el('p',{},i.detail[L])))),
    line(O.ship,eur(O.shipCents)),line(quote?say('Μέχρι εδώ','So far'):say('Σύνολο','Total'),eur(O.total),'sum'),
    pay&&!O.payOn&&el('p',{class:'note'},say('Οι online πληρωμές είναι κλειστές για λίγο. Η παραγγελία σου κρατιέται. Κράτησε αυτή τη σελίδα και πλήρωσε όταν ανοίξουν.','Online payments are closed for a short while. Your order is kept. Save this page and pay when they open.')),
    pay&&O.payOn&&el('button',{type:'button',class:'btn go',onclick:async b=>{const t=b.currentTarget;t.disabled=true;e.textContent='';try{location.href=(await api(`orders/${code}/pay`,{key})).url}catch(x){t.disabled=false;e.textContent=why(x)}}},say(`Πλήρωσε ${eur(O.total)}`,`Pay ${eur(O.total)}`)),e,
    O.mode!=='live'&&el('p',{class:'small'},say('Δοκιμαστικό κατάστημα: δεν χρεώνεσαι και δεν στέλνουμε τίποτα.','Test shop: you are not charged and nothing is shipped.')),
    el('p',{},say('Αποστολή σε: ','Shipping to: '),O.name,', ',O.addr),
    ['sent','done'].includes(O.status)&&el('p',{},el('a',{href:'/withdraw?c='+O.code},say('Θέλω να υπαναχωρήσω από την αγορά','I want to withdraw from this purchase'))))}
// The payment notice may arrive a few seconds after the customer does.
async function load(){try{O=await api('orders/'+encodeURIComponent(code),{key});err=null}catch(x){if(!O)err=x}draw();if(O?.status==='new'&&fresh&&tries++<6)setTimeout(load,2500)}
onLang.push(draw);if(err)draw();else if(code)load();
addEventListener('pageshow',e=>{if(e.persisted)load()});
