// A customer's orders. Sign-in is by a link sent to their email, so there is no password to leak.
let me=null,sent=false,msg='';
function draw(){
  if(me)return main(el('h1',{},say('Οι παραγγελίες μου','My orders')),el('p',{},me.email),me.orders.length?el('div',{class:'olist'},me.orders.map(o=>el('a',{href:o.link},el('b',{translate:'no'},o.code),el('b',{},o.quote?'':eur(o.total)),el('span',{},day(o.created)),el('span',{},o.status[L])))):el('p',{},say('Δεν υπάρχει παραγγελία ακόμα.','No orders yet.')),
    el('p',{},el('button',{type:'button',class:'btn line',onclick:async()=>{await api('logout',{}).catch(()=>{});me=null;draw()}},say('Αποσύνδεση','Sign out'))));
  const f=el('form',{onsubmit:async e=>{e.preventDefault();const b=f.querySelector('button'),t=$('#msg');b.disabled=true;t.textContent='';try{await api('login',{mail:$('#mail').value,lang:L});sent=true;msg='';draw()}catch(x){b.disabled=false;t.textContent=why(x)}}},
    field('mail','Email',{type:'email',autocomplete:'email',required:true}),el('button',{class:'btn go'},say('Στείλε μου σύνδεσμο','Send me a link')),el('p',{class:'err',id:'msg',role:'alert'},msg));
  main(el('h1',{},say('Οι παραγγελίες μου','My orders')),sent?el('p',{class:'note',role:'status'},say('Αν υπάρχει παραγγελία με αυτό το email, μόλις σου στείλαμε σύνδεσμο. Ισχύει για 20 λεπτά.','If there is an order with this email, we have just sent you a link. It works for 20 minutes.')):el('p',{},say('Γράψε το email που έδωσες στην παραγγελία. Σου στέλνουμε σύνδεσμο εισόδου, χωρίς κωδικό.','Enter the email you used for the order. We send you a sign-in link, no password needed.')),!sent&&f)}
onLang.push(draw);
(async()=>{const k=location.hash.slice(1);if(k){history.replaceState(null,'','/account');try{await api('enter',{key:k})}catch(x){msg=why(x)}}try{me=await api('me')}catch(x){if(x.code!=='login')msg=why(x)}draw()})();
