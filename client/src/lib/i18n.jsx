import { createContext, useContext, useState } from 'react';

/** English / Hindi / Marathi for the farmer-facing flow. Missing keys fall back to English. */
const DICT = {
  en: {
    nav_recommend: 'Find crops', nav_farm: 'My farm', nav_history: 'History', nav_market: 'Mandi prices',
    signin: 'Sign in', start: 'Start free', logout: 'Sign out',
    hero_title: 'Grow the right crop for your land',
    hero_sub: 'Tell us where your farm is. We read three years of local weather, your soil and your water — and tell you what will grow best, what it will earn, and how much fertiliser to buy.',
    explore: 'START',
    step_where: 'Where is your farm?', step_details: 'About your farm',
    use_location: 'Use my location', search_village: 'Search village, town or district',
    water: 'How do you water your crops?', soil_type: 'What is your soil like?', farm_size: 'Farm size (acres)',
    save_farm: 'Save farm', saved: 'Saved',
    soil_test_q: 'Do you have a Soil Health Card?', yes: 'Yes', no: 'No, skip',
    season_q: 'When do you want to sow?', any_season: 'Any time', find: 'Find best crops',
    finding: 'Reading your farm’s climate…',
    best_crop: 'Best crop for your farm', match: 'match', why: 'Why it fits', watch: 'Watch out for',
    profit: 'Expected profit', per_acre: 'per acre', your_farm: 'on your farm', cost: 'Cost', yield: 'Yield', price: 'Price',
    fert_plan: 'Fertiliser plan', product: 'Product', kg_acre: 'kg / acre', bags: 'Bags (50 kg)', when: 'When',
    full_expl: 'Full explanation', other_options: 'Other good options', plan_budget: 'Plan by budget & time',
    budget: 'Budget per acre', months: 'Harvest within', show_plan: 'Show options', print: 'Print report',
    new_search: 'New search', low: 'Low', medium: 'Medium', high: 'High', dont_know: "Don't know",
    rain_q: 'Expected rainfall this season',
    rain_help: 'How much rain you (or your farm advisor) expect this season compared with a normal year. It is an estimate to plan with, not a guarantee.',
    rain_normal: 'Normal', rain_below: 'Below normal', rain_deficit: 'Deficit',
    rain_pct: '{pct}% of normal',
    cmp_title: 'Normal year vs this season', cmp_crop: 'Crop', cmp_normal: 'Normal year', cmp_season: 'This season', cmp_change: 'Change',
    cmp_up: 'up', cmp_down: 'down', cmp_same: 'same',
    cmp_note: 'Rank among all crops in each case, and how well each crop suits your farm.',
    deficit_warn: 'Rain this season is expected to be about {pct}% of normal. Crops that need a lot of water rank lower, and water from wells, canals and ponds may also run short. Consider crops that need less water, and save water where you can.',
  },
  hi: {
    nav_recommend: 'फसल खोजें', nav_farm: 'मेरा खेत', nav_history: 'इतिहास', nav_market: 'मंडी भाव',
    signin: 'साइन इन', start: 'मुफ़्त शुरू करें', logout: 'साइन आउट',
    hero_title: 'अपनी ज़मीन के लिए सही फसल उगाएँ',
    hero_sub: 'बताइए आपका खेत कहाँ है। हम तीन साल का स्थानीय मौसम, आपकी मिट्टी और पानी देखकर बताते हैं कि क्या सबसे अच्छा उगेगा, कितनी कमाई होगी और कितनी खाद लेनी है।',
    explore: 'शुरू करें',
    step_where: 'आपका खेत कहाँ है?', step_details: 'खेत की जानकारी',
    use_location: 'मेरी लोकेशन लें', search_village: 'गाँव, शहर या ज़िला खोजें',
    water: 'फसल को पानी कैसे देते हैं?', soil_type: 'आपकी मिट्टी कैसी है?', farm_size: 'खेत का आकार (एकड़)',
    save_farm: 'खेत सेव करें', saved: 'सेव हो गया',
    soil_test_q: 'क्या आपके पास मृदा स्वास्थ्य कार्ड है?', yes: 'हाँ', no: 'नहीं, आगे बढ़ें',
    season_q: 'कब बोना चाहते हैं?', any_season: 'कभी भी', find: 'सबसे अच्छी फसल खोजें',
    finding: 'आपके खेत का मौसम पढ़ रहे हैं…',
    best_crop: 'आपके खेत के लिए सबसे अच्छी फसल', match: 'मेल', why: 'क्यों उपयुक्त है', watch: 'ध्यान दें',
    profit: 'अनुमानित मुनाफ़ा', per_acre: 'प्रति एकड़', your_farm: 'आपके खेत पर', cost: 'लागत', yield: 'उपज', price: 'भाव',
    fert_plan: 'खाद योजना', product: 'खाद', kg_acre: 'किलो / एकड़', bags: 'बोरी (50 किलो)', when: 'कब',
    full_expl: 'पूरी जानकारी', other_options: 'अन्य अच्छे विकल्प', plan_budget: 'बजट और समय से योजना',
    budget: 'प्रति एकड़ बजट', months: 'कटाई इतने में', show_plan: 'विकल्प दिखाएँ', print: 'रिपोर्ट प्रिंट करें',
    new_search: 'नई खोज', low: 'कम', medium: 'मध्यम', high: 'ज़्यादा', dont_know: 'पता नहीं',
    rain_q: 'इस मौसम में अपेक्षित बारिश',
    rain_help: 'सामान्य साल की तुलना में इस मौसम में आपको (या आपके कृषि सलाहकार को) कितनी बारिश की उम्मीद है। यह योजना बनाने के लिए अनुमान है, गारंटी नहीं।',
    rain_normal: 'सामान्य', rain_below: 'सामान्य से कम', rain_deficit: 'बारिश की कमी',
    rain_pct: 'सामान्य का {pct}%',
    cmp_title: 'सामान्य साल बनाम यह मौसम', cmp_crop: 'फसल', cmp_normal: 'सामान्य साल', cmp_season: 'यह मौसम', cmp_change: 'बदलाव',
    cmp_up: 'ऊपर', cmp_down: 'नीचे', cmp_same: 'वही',
    cmp_note: 'हर स्थिति में सभी फसलों में स्थान, और हर फसल आपके खेत के लिए कितनी उपयुक्त है।',
    deficit_warn: 'इस मौसम में बारिश सामान्य की लगभग {pct}% रहने की उम्मीद है। ज़्यादा पानी वाली फसलें नीचे आ गई हैं, और कुएँ, नहर या तालाब का पानी भी कम पड़ सकता है। कम पानी वाली फसलों पर विचार करें और जहाँ हो सके पानी बचाएँ।',
  },
  mr: {
    nav_recommend: 'पीक शोधा', nav_farm: 'माझे शेत', nav_history: 'इतिहास', nav_market: 'बाजारभाव',
    signin: 'साइन इन', start: 'मोफत सुरू करा', logout: 'साइन आउट',
    hero_title: 'तुमच्या जमिनीसाठी योग्य पीक घ्या',
    hero_sub: 'तुमचे शेत कुठे आहे ते सांगा. आम्ही तीन वर्षांचे स्थानिक हवामान, तुमची माती आणि पाणी पाहून सांगतो की काय सर्वोत्तम येईल, किती उत्पन्न मिळेल आणि किती खत घ्यायचे.',
    explore: 'सुरू करा',
    step_where: 'तुमचे शेत कुठे आहे?', step_details: 'शेताची माहिती',
    use_location: 'माझे लोकेशन घ्या', search_village: 'गाव, शहर किंवा जिल्हा शोधा',
    water: 'पिकाला पाणी कसे देता?', soil_type: 'तुमची माती कशी आहे?', farm_size: 'शेताचे क्षेत्र (एकर)',
    save_farm: 'शेत सेव्ह करा', saved: 'सेव्ह झाले',
    soil_test_q: 'तुमच्याकडे मृदा आरोग्य पत्रिका आहे का?', yes: 'हो', no: 'नाही, पुढे चला',
    season_q: 'कधी पेरायचे आहे?', any_season: 'कधीही', find: 'सर्वोत्तम पीक शोधा',
    finding: 'तुमच्या शेताचे हवामान वाचत आहोत…',
    best_crop: 'तुमच्या शेतासाठी सर्वोत्तम पीक', match: 'जुळणी', why: 'का योग्य आहे', watch: 'लक्ष द्या',
    profit: 'अंदाजे नफा', per_acre: 'प्रति एकर', your_farm: 'तुमच्या शेतावर', cost: 'खर्च', yield: 'उत्पादन', price: 'भाव',
    fert_plan: 'खत नियोजन', product: 'खत', kg_acre: 'किलो / एकर', bags: 'पोती (50 किलो)', when: 'कधी',
    full_expl: 'संपूर्ण माहिती', other_options: 'इतर चांगले पर्याय', plan_budget: 'बजेट व वेळेनुसार नियोजन',
    budget: 'प्रति एकर बजेट', months: 'काढणी इतक्यात', show_plan: 'पर्याय दाखवा', print: 'अहवाल प्रिंट करा',
    new_search: 'नवीन शोध', low: 'कमी', medium: 'मध्यम', high: 'जास्त', dont_know: 'माहीत नाही',
    rain_q: 'या हंगामात अपेक्षित पाऊस',
    rain_help: 'सामान्य वर्षाच्या तुलनेत या हंगामात तुम्हाला (किंवा तुमच्या कृषी सल्लागाराला) किती पावसाची अपेक्षा आहे. हा नियोजनासाठीचा अंदाज आहे, हमी नाही.',
    rain_normal: 'सामान्य', rain_below: 'सामान्यपेक्षा कमी', rain_deficit: 'पावसाची तूट',
    rain_pct: 'सामान्यच्या {pct}%',
    cmp_title: 'सामान्य वर्ष विरुद्ध हा हंगाम', cmp_crop: 'पीक', cmp_normal: 'सामान्य वर्ष', cmp_season: 'हा हंगाम', cmp_change: 'बदल',
    cmp_up: 'वर', cmp_down: 'खाली', cmp_same: 'तसेच',
    cmp_note: 'प्रत्येक परिस्थितीत सर्व पिकांमधील क्रमांक, आणि प्रत्येक पीक तुमच्या शेताला किती योग्य आहे.',
    deficit_warn: 'या हंगामात पाऊस सामान्यच्या सुमारे {pct}% राहण्याची अपेक्षा आहे. जास्त पाणी लागणारी पिके खाली गेली आहेत, आणि विहीर, कालवा किंवा शेततळ्याचे पाणीही कमी पडू शकते. कमी पाण्याच्या पिकांचा विचार करा आणि शक्य तिथे पाणी वाचवा.',
  },
};

const LangContext = createContext({ lang: 'en', t: (k) => k, setLang: () => {} });

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('lang') || 'en');
  const setLang = (l) => {
    localStorage.setItem('lang', l);
    setLangState(l);
  };
  const t = (k) => DICT[lang]?.[k] ?? DICT.en[k] ?? k;
  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang">
      {[['en', 'EN'], ['hi', 'हिं'], ['mr', 'मरा']].map(([k, l]) => (
        <button key={k} type="button" className={lang === k ? 'on' : ''} onClick={() => setLang(k)}>{l}</button>
      ))}
    </div>
  );
}
