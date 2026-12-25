// The catalogue itself comes from the shop's database, through /api/shop.js.
const COLORS=SHOP.colors.map(c=>[c.hex,c.el,c.en,c.on]),MATERIALS=SHOP.materials,CATS=SHOP.cats.map(c=>[c.id,c.el,c.en,c.tel,c.ten]),ITEMS=SHOP.items;
// Ready ideas for the workshop: kind, style, words, symbol, lettering, colours
const PRESETS = {
  pteach:{kind:'pen',style:'square',word:'Κυρία Άννα',icon:'heart',font:'round',c:[2,7],el:'Μολυβοθήκη για δασκάλα',en:'Pencil cup for a teacher'},
  pdog:{kind:'key',style:'bone',word:'Μπρούνο',icon:'none',font:'bold',c:[2,4],el:'Κόκαλο με όνομα',en:'Bone with a name'},
  pcar:{kind:'key',style:'plate',word:'ΝΙΚΟΣ 94',icon:'none',font:'bold',c:[1,2],el:'Μπρελόκ πινακίδα',en:'Licence plate keychain'},
  pgamer:{kind:'sign',style:'sign',word:'PLAYER 1',icon:'none',font:'bold',c:[0,1],el:'Πινακίδα για gamer',en:'Gamer sign'},
  pname:{kind:'sign',style:'sign',word:'Μελίνα',icon:'star',font:'round',c:[2,7],el:'Όνομα για παιδικό δωμάτιο',en:'Name for a child’s room'},
  pcouple:{kind:'event',style:'heart',word:'Νίκος & Άννα',line2:'20.06.27',icon:'none',font:'bold',c:[4,2],el:'Μπομπονιέρα γάμου',en:'Wedding favour'},
  pbaby:{kind:'event',style:'bear',word:'Μελίνα',line2:'12.09.27',icon:'none',font:'round',c:[2,7],el:'Αρκουδάκι βάπτισης',en:'Christening bear'},
  pcross:{kind:'event',style:'cross',word:'Γιάννης',line2:'2027',icon:'none',font:'classic',c:[6,2],el:'Σταυρός βάπτισης',en:'Christening cross'},
  pluck:{kind:'charm',style:'pom',word:'Μαρία',line2:'2027',icon:'none',font:'classic',c:[6,4],el:'Γούρι ρόδι',en:'Pomegranate lucky charm'},
  pball:{kind:'charm',style:'xball',word:'Ορέστης',line2:'2027',icon:'none',font:'bold',c:[2,4],el:'Στολίδι με όνομα',en:'Ornament with a name'},
  ptree:{kind:'charm',style:'xtree',word:'Δανάη',line2:'2027',icon:'none',font:'round',c:[2,0],el:'Δεντράκι με όνομα',en:'Tree with a name'},
  pcard:{kind:'cards',style:'desk',word:'Μαρία Π.',icon:'none',font:'bold',c:[0,1],el:'Καρτοθήκη γραφείου',en:'Desk card holder'},
  pmenu:{kind:'qr',style:'stand',word:'Μενού',icon:'coffee',font:'bold',c:[1,2],el:'QR για το μενού',en:'QR for the menu'},
  pwall:{kind:'qr',style:'wall',word:'Κριτικές',icon:'star',font:'bold',c:[1,2],el:'QR για κριτικές',en:'QR for reviews'}
};
// id, Greek, English, what fits (catalogue ids and ready ideas)
const GIFTS = {
  who:[['kid','Παιδί','A child',['pname','stego','octopus','car','cdino','rocket']],['teach','Δασκάλα ή δάσκαλο','A teacher',['pteach','pcard','owl','phone','cable']],['love','Το ταίρι μου','My partner',['pcouple','heart','vase','planter','owl']],['parents','Γονείς και παππούδες','Parents and grandparents',['pluck','planter','bowl','vase','cycladic']],['god','Νονούς','Godparents',['pbaby','pcross','heart','vase']],['gamer','Gamer','A gamer',['pgamer','controller','tower','dice','headphone']],['pet','Όποιον έχει σκύλο ή γάτα','A pet owner',['pdog','leash','feeder','fish','cat']],['work','Συνεργάτες','Colleagues',['pcard','pcar','phone','hexbox']]],
  when:[['xmas','Χριστούγεννα και γούρι 2027','Christmas and 2027 charms',['pluck','pball','ptree','tree','bauble','deer']],['wed','Γάμο','A wedding',['pcouple','heart','vase','bowl']],['bapt','Βάπτιση','A christening',['pbaby','pcross','pname']],['bday','Γενέθλια','A birthday',['pname','pcar','spinner','ninja','cstar']],['house','Νέο σπίτι','A new home',['planter','vase','bowl','gyroid','hook']],['open','Εγκαίνια μαγαζιού','A shop opening',['pmenu','pwall','sachet','table','coaster']]]
};
