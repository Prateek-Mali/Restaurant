// Fills nameHi for dishes that don't have one yet. Never overwrites.
// Usage: node scripts/add-hindi-names.js [--dry-run]
require('dotenv').config();
const mongoose = require('mongoose');
const MenuItem = require('../src/models/MenuItem');

const HI = {
  'Dahi Puri': 'दही पूरी', 'Paneer Tikka': 'पनीर टिक्का', 'Masala Dosa': 'मसाला डोसा', 'Dal Baati Churma': 'दाल बाटी चूरमा',
  'Butter Chicken': 'बटर चिकन', 'Chicken Biryani': 'चिकन बिरयानी', 'Goan Fish Curry': 'गोअन फिश करी', 'Butter Naan': 'बटर नान',
  'Bhatura': 'भटूरा', 'Kulfi': 'कुल्फी', 'Jalebi': 'जलेबी', 'Masala Chai': 'मसाला चाय', 'Prawn Balchao': 'प्रॉन बालचाओ',
  'Pani Puri': 'पानी पूरी', 'Corn Chaat': 'कॉर्न चाट', 'Tandoori Chicken': 'तंदूरी चिकन', 'Chicken 65': 'चिकन 65',
  'Veg Samosa': 'वेज समोसा', 'Veg Momos': 'वेज मोमोज़', 'Chicken Momos': 'चिकन मोमोज़', 'Hara Bhara Kebab': 'हरा भरा कबाब',
  'Idli Sambhar': 'इडली सांभर', 'Paneer Butter Masala': 'पनीर बटर मसाला', 'Dal Makhani': 'दाल मखनी', 'Gatte Ki Sabzi': 'गट्टे की सब्ज़ी',
  'Gujarati Kadhi': 'गुजराती कढ़ी', 'Undhiyu': 'उंधियू', 'Chole Bhature': 'छोले भटूरे', 'Misal Pav': 'मिसल पाव',
  'Veg Manchurian Gravy': 'वेज मंचूरियन ग्रेवी', 'Veg Hakka Noodles': 'वेज हक्का नूडल्स', 'Mutton Rogan Josh': 'मटन रोगन जोश',
  'Chicken Chettinad': 'चिकन चेट्टीनाड', 'Malabar Fish Curry': 'मालाबार फिश करी', 'Hyderabadi Chicken Biryani': 'हैदराबादी चिकन बिरयानी',
  'Mutton Haleem': 'मटन हलीम', 'Macher Jhol': 'माछेर झोल', 'Kosha Mangsho': 'कोशा मांगशो', 'Chicken Xacuti': 'चिकन शाकुती',
  'Chilli Chicken': 'चिली चिकन', 'Chicken Manchurian': 'चिकन मंचूरियन', 'Tandoori Roti': 'तंदूरी रोटी', 'Garlic Naan': 'गार्लिक नान',
  'Laccha Paratha': 'लच्छा पराठा', 'Kerala Parotta': 'केरला परोटा',
};

(async () => {
  const dry = process.argv.includes('--dry-run');
  await mongoose.connect(process.env.MONGO_URI);
  const items = await MenuItem.find({ $or: [{ nameHi: null }, { nameHi: '' }] });
  let n = 0;
  for (const it of items) {
    const hi = HI[it.name.trim()];
    if (!hi) continue;
    n++;
    if (!dry) await MenuItem.updateOne({ _id: it._id }, { nameHi: hi });
  }
  console.log(`${dry ? 'Would set' : 'Set'} Hindi name on ${n} of ${items.length} dishes without one`);
  await mongoose.disconnect();
})();
