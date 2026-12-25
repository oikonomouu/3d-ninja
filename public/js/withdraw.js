// Statement of withdrawal: fill in, check, confirm. A copy goes to the customer's email.
let done=null,F={code:new URLSearchParams(location.search).get('c')||'',name:'',mail:'',text:''},check=false;
function draw(){
  const h=el('h1',{},say('Υπαναχώρηση από αγορά','Withdraw from a purchase'));
  if(done)return main(h,el('p',{class:'note',role:'status'},say(`Λάβαμε τη δήλωσή σου στις ${done}. Σου στείλαμε αντίγραφο με email.`,`We received your statement on ${done}. We have emailed you a copy.`)));
  if(check){const e=el('p',{class:'err',role:'alert'});return main(h,el('p',{},say('Έλεγξε τη δήλωση και επιβεβαίωσε.','Check your statement and confirm.')),el('p',{class:'note'},say('Δηλώνω ότι υπαναχωρώ από την αγορά ','I withdraw from purchase '),el('b',{},F.code),`. ${F.name}, ${F.mail}. ${F.text}`),
    el('div',{class:'row'},el('button',{type:'button',class:'btn go',onclick:async b=>{const t=b.currentTarget;t.disabled=true;try{done=(await api('withdraw',{...F,lang:L})).when;draw()}catch(x){t.disabled=false;e.textContent=why(x)}}},say('Επιβεβαίωση υπαναχώρησης','Confirm withdrawal')),el('button',{type:'button',class:'btn line',onclick:()=>{check=false;draw()}},say('Διόρθωση','Edit'))),e)}
  const f=el('form',{onsubmit:e=>{e.preventDefault();for(const k in F)F[k]=$('#'+k).value.trim();check=true;draw()}},
    field('code',say('Κωδικός παραγγελίας','Order code'),{required:true,minlength:'4',maxlength:'20',autocomplete:'off'}),field('name',say('Ονοματεπώνυμο','Full name'),{required:true,minlength:'2',maxlength:'100',autocomplete:'name'}),field('mail','Email',{type:'email',required:true,autocomplete:'email'}),
    field('text',say('Ποια προϊόντα; (αν δεν είναι όλα)','Which items? (if not all)'),{rows:'3',maxlength:'2000'}),el('button',{class:'btn go'},say('Συνέχεια','Continue')));
  for(const k in F)f.querySelector('#'+k).value=F[k];
  main(h,el('p',{},say('Για έτοιμα σχέδια έχεις 14 ημέρες από την παραλαβή. Δεν χρειάζεται να πεις τον λόγο.','For ready designs you have 14 days from delivery. You do not need to give a reason.')),el('p',{class:'small'},say('Όσα φτιάχτηκαν με δικό σου όνομα, κωδικό QR, αρχείο ή σχέδιο δεν επιστρέφονται, εκτός αν είναι ελαττωματικά.','Pieces made with your own name, QR code, file or design cannot be returned unless they are faulty.')),f)}
onLang.push(draw);draw();
