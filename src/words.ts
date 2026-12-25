import { Two } from './util';
const w = (el: string, en: string): Two => ({ el, en });

export const KIND: Record<string, Two> = {
  charm: w('Γούρι', 'Charm'), event: w('Μπομπονιέρα', 'Favour'), key: w('Μπρελόκ', 'Keychain'), cards: w('Καρτοθήκη', 'Card holder'),
  pen: w('Μολυβοθήκη', 'Pencil cup'), qr: w('QR', 'QR'), sign: w('Πινακίδα', 'Name sign'),
};
const round = w('Στρογγυλό', 'Round');
export const STYLE: Record<string, Two> = {
  pom: w('Ρόδι', 'Pomegranate'), xball: w('Μπάλα', 'Ball'), xtree: w('Δέντρο', 'Tree'), xstar: w('Αστέρι', 'Star'), cross: w('Σταυρός', 'Cross'), bear: w('Αρκουδάκι', 'Bear'),
  free: w('Γύρω από τα γράμματα', 'Around the letters'), tag: w('Ταμπελάκι', 'Tag'), round, heart: w('Καρδιά', 'Heart'), bone: w('Κόκαλο', 'Bone'), house: w('Σπίτι', 'House'),
  plate: w('Πινακίδα αυτοκινήτου', 'Licence plate'), desk: w('Για γραφείο', 'For the desk'), pocket: w('Για τσέπη', 'For the pocket'), badge: w('Για κορδόνι', 'For a lanyard'),
  hex: w('Εξάγωνη', 'Hexagon'), square: w('Τετράγωνη', 'Square'), sign: w('Γράμματα σε βάση', 'Letters on a base'), stand: w('Σταντ για τραπέζι', 'Table stand'), wall: w('Για τον τοίχο', 'For the wall'), stamp: w('Σφραγίδα μελανιού', 'Ink stamp'),
};
export const FONTS: Record<string, Two> = { bold: w('Έντονα', 'Bold'), round: w('Στρογγυλά', 'Rounded'), hand: w('Χειρόγραφα', 'Handwritten'), classic: w('Κλασικά', 'Classic') };
export const ICONS: Record<string, Two> = { none: w('', ''), heart: w('Καρδιά', 'Heart'), star: w('Αστέρι', 'Star'), paw: w('Πατούσα', 'Paw'), coffee: w('Καφές', 'Coffee'), ball: w('Μπάλα', 'Ball'), note: w('Νότα', 'Note'), bolt: w('Κεραυνός', 'Bolt') };
export const USE: Record<string, Two> = { in: w('Μέσα στο σπίτι', 'Inside the house'), hot: w('Κοντά σε ζέστη ή στο αυτοκίνητο', 'Near heat or in a car'), out: w('Έξω, σε ήλιο και βροχή', 'Outside, in sun and rain'), flex: w('Πρέπει να λυγίζει', 'It has to bend') };
export const STATUS: Record<string, Two> = {
  quote: w('Περιμένει προσφορά', 'Waiting for a quote'), new: w('Περιμένει πληρωμή', 'Waiting for payment'), paid: w('Πληρώθηκε', 'Paid'), printing: w('Τυπώνεται', 'Printing'),
  sent: w('Στάλθηκε', 'Sent'), done: w('Ολοκληρώθηκε', 'Completed'), cancelled: w('Ακυρώθηκε', 'Cancelled'), refunded: w('Επιστράφηκαν τα χρήματα', 'Refunded'),
};
export const FILE = w('Δικό σου αρχείο', 'Your own file'), BRIEF = w('Σχέδιο από την αρχή', 'Custom design');
