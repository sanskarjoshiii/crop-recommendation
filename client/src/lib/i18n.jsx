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
    rain_normal: 'Normal', rain_below: 'Below normal', rain_deficit: 'Deficit',
    rain_pct: '{pct}% of normal',
    cmp_title: 'Normal year vs this season', cmp_crop: 'Crop', cmp_normal: 'Normal year', cmp_season: 'This season', cmp_change: 'Change',
    cmp_up: 'up', cmp_down: 'down', cmp_same: 'same',
    cmp_note: 'Rank among all crops in each case, and how well each crop suits your farm.',
    compare_show: 'Compare with a normal year', compare_hide: 'Hide comparison',

    ol_title: 'Rain outlook',
    ol_dry_likely: 'Less rain than usual is likely', ol_dry_possible: 'Somewhat less rain than usual',
    ol_wet_likely: 'More rain than usual is likely', ol_wet_possible: 'Somewhat more rain than usual',
    ol_amount_dry: 'About {n}% below normal for {months}.', ol_amount_wet: 'About {n}% above normal for {months}.',
    ol_agree: '{n} of 10 forecast runs agree',
    ol_official_chance_less: '{n}% chance of less rain than normal', ol_official_chance_more: '{n}% chance of more rain than normal',
    ol_adjusted: 'The crops below are adjusted for this. A “Safe choice” stays a good fit even if the season turns out drier or wetter.',
    ol_nosignal: 'No clear signal for {months}', ol_nosignal_sub: 'The forecast runs disagree, so the advice below is for a normal year.',
    ol_dryseason: '{months} is normally dry here', ol_dryseason_sub: 'Rain does not decide this season, so plan your irrigation. The advice below is for a normal year.',
    ol_notcovered: 'Forecast for {months} is not out yet', ol_notcovered_sub: 'Seasonal forecasts look about six months ahead (now up to {horizon}). The advice below is for a normal year; check again closer to sowing.',
    ol_unavailable: 'Rain forecast could not be loaded', ol_unavailable_sub: 'The advice below is for a normal year. Please try again later.',
    ol_whatif: 'Advisor what-if: rain at {n}% of normal', ol_whatif_sub: 'This is a scenario, not a forecast. Every crop is scored as if the whole season gets this much rain.',
    ol_issued: 'Issued {date}', ol_next: 'Next update {date}', ol_official: 'Official', ol_model: 'ECMWF seasonal forecast',
    ol_caveat: 'Seasonal forecasts give chances, not certainty.',
    adv_safe: 'Safe choice', adv_risky: 'Risky this season', adv_needsRain: 'Needs good rain', adv_heavyRainRisk: 'Suffers in heavy rain',
    adv_safe_d: 'Stays a good fit even if this season is 20% drier or wetter than expected.',
    adv_risky_d: 'Good in a normal year, but this season’s forecast makes it a poor fit.',
    adv_needsRain_d: 'A good fit now, but it struggles if rain falls 20% short.',
    adv_heavyRainRisk_d: 'A good fit now, but it suffers if rain is 20% heavier.',
    sc_title: 'If the season turns out', sc_drier: '20% drier', sc_expected: 'As expected', sc_wetter: '20% wetter', sc_normal: 'In a normal year',
    basis_forecast: 'Adjusted for this season’s forecast',
    planb_title: 'Plan B if rain falls short', planb_text: '{crop} still scores {n}% in a season 20% drier.', planb_open: 'See {crop}',
    adv_mode: 'Advisor what-if', adv_mode_help: 'Only advisors see this. Leave it at 100% to use the forecast.',
    hist_less: 'Less rain forecast', hist_more: 'More rain forecast',
    advisory_note: 'This is advice, not a guarantee. Before buying seed, talk to your Krishi Vigyan Kendra (KVK) or call the Kisan Call Centre on 1800-180-1551 (free).',
    find_kvk: 'Find your KVK',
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
    rain_normal: 'सामान्य', rain_below: 'सामान्य से कम', rain_deficit: 'बारिश की कमी',
    rain_pct: 'सामान्य का {pct}%',
    cmp_title: 'सामान्य साल बनाम यह मौसम', cmp_crop: 'फसल', cmp_normal: 'सामान्य साल', cmp_season: 'यह मौसम', cmp_change: 'बदलाव',
    cmp_up: 'ऊपर', cmp_down: 'नीचे', cmp_same: 'वही',
    cmp_note: 'हर स्थिति में सभी फसलों में स्थान, और हर फसल आपके खेत के लिए कितनी उपयुक्त है।',
    compare_show: 'सामान्य साल से तुलना करें', compare_hide: 'तुलना छिपाएँ',

    ol_title: 'बारिश का पूर्वानुमान',
    ol_dry_likely: 'सामान्य से कम बारिश की संभावना है', ol_dry_possible: 'सामान्य से थोड़ी कम बारिश',
    ol_wet_likely: 'सामान्य से ज़्यादा बारिश की संभावना है', ol_wet_possible: 'सामान्य से थोड़ी ज़्यादा बारिश',
    ol_amount_dry: '{months} में सामान्य से लगभग {n}% कम।', ol_amount_wet: '{months} में सामान्य से लगभग {n}% ज़्यादा।',
    ol_agree: '10 में से {n} पूर्वानुमान सहमत हैं',
    ol_official_chance_less: 'सामान्य से कम बारिश की {n}% संभावना', ol_official_chance_more: 'सामान्य से ज़्यादा बारिश की {n}% संभावना',
    ol_adjusted: 'नीचे की फसलें इसी हिसाब से बदली गई हैं। “सुरक्षित विकल्प” वाली फसल मौसम सूखा या ज़्यादा गीला होने पर भी ठीक रहती है।',
    ol_nosignal: '{months} के लिए कोई साफ़ संकेत नहीं', ol_nosignal_sub: 'पूर्वानुमान आपस में सहमत नहीं हैं, इसलिए नीचे की सलाह सामान्य साल के लिए है।',
    ol_dryseason: 'यहाँ {months} आम तौर पर सूखा रहता है', ol_dryseason_sub: 'इस मौसम में बारिश से फ़र्क नहीं पड़ता, सिंचाई की योजना बनाएँ। नीचे की सलाह सामान्य साल के लिए है।',
    ol_notcovered: '{months} का पूर्वानुमान अभी नहीं आया', ol_notcovered_sub: 'मौसमी पूर्वानुमान लगभग छह महीने आगे तक का होता है (अभी {horizon} तक)। नीचे की सलाह सामान्य साल के लिए है; बुवाई के पास फिर देखें।',
    ol_unavailable: 'बारिश का पूर्वानुमान लोड नहीं हो सका', ol_unavailable_sub: 'नीचे की सलाह सामान्य साल के लिए है। कृपया बाद में फिर कोशिश करें।',
    ol_whatif: 'सलाहकार परिदृश्य: सामान्य की {n}% बारिश', ol_whatif_sub: 'यह परिदृश्य है, पूर्वानुमान नहीं। हर फसल को ऐसे आँका गया है जैसे पूरे मौसम में इतनी बारिश हो।',
    ol_issued: 'जारी {date}', ol_next: 'अगला अपडेट {date}', ol_official: 'आधिकारिक', ol_model: 'ECMWF मौसमी पूर्वानुमान',
    ol_caveat: 'मौसमी पूर्वानुमान संभावना बताते हैं, निश्चितता नहीं।',
    adv_safe: 'सुरक्षित विकल्प', adv_risky: 'इस मौसम में जोखिम', adv_needsRain: 'अच्छी बारिश चाहिए', adv_heavyRainRisk: 'भारी बारिश से नुकसान',
    adv_safe_d: 'मौसम उम्मीद से 20% सूखा या गीला होने पर भी यह फसल ठीक रहती है।',
    adv_risky_d: 'सामान्य साल में अच्छी, पर इस मौसम के पूर्वानुमान में ठीक नहीं।',
    adv_needsRain_d: 'अभी ठीक है, पर बारिश 20% कम होने पर मुश्किल होगी।',
    adv_heavyRainRisk_d: 'अभी ठीक है, पर बारिश 20% ज़्यादा होने पर नुकसान होगा।',
    sc_title: 'अगर मौसम ऐसा रहे', sc_drier: '20% ज़्यादा सूखा', sc_expected: 'उम्मीद के अनुसार', sc_wetter: '20% ज़्यादा गीला', sc_normal: 'सामान्य साल में',
    basis_forecast: 'इस मौसम के पूर्वानुमान के हिसाब से बदला गया',
    planb_title: 'बारिश कम हो तो दूसरा विकल्प', planb_text: '20% कम बारिश में भी {crop} का मेल {n}% रहता है।', planb_open: '{crop} देखें',
    adv_mode: 'सलाहकार परिदृश्य', adv_mode_help: 'यह केवल सलाहकारों को दिखता है। पूर्वानुमान इस्तेमाल करने के लिए 100% पर छोड़ें।',
    hist_less: 'कम बारिश का पूर्वानुमान', hist_more: 'ज़्यादा बारिश का पूर्वानुमान',
    advisory_note: 'यह सलाह है, गारंटी नहीं। बीज खरीदने से पहले अपने कृषि विज्ञान केंद्र (KVK) से बात करें या किसान कॉल सेंटर 1800-180-1551 (मुफ़्त) पर फ़ोन करें।',
    find_kvk: 'अपना KVK खोजें',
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
    rain_normal: 'सामान्य', rain_below: 'सामान्यपेक्षा कमी', rain_deficit: 'पावसाची तूट',
    rain_pct: 'सामान्यच्या {pct}%',
    cmp_title: 'सामान्य वर्ष विरुद्ध हा हंगाम', cmp_crop: 'पीक', cmp_normal: 'सामान्य वर्ष', cmp_season: 'हा हंगाम', cmp_change: 'बदल',
    cmp_up: 'वर', cmp_down: 'खाली', cmp_same: 'तसेच',
    cmp_note: 'प्रत्येक परिस्थितीत सर्व पिकांमधील क्रमांक, आणि प्रत्येक पीक तुमच्या शेताला किती योग्य आहे.',
    compare_show: 'सामान्य वर्षाशी तुलना करा', compare_hide: 'तुलना लपवा',

    ol_title: 'पावसाचा अंदाज',
    ol_dry_likely: 'नेहमीपेक्षा कमी पाऊस होण्याची शक्यता आहे', ol_dry_possible: 'नेहमीपेक्षा थोडा कमी पाऊस',
    ol_wet_likely: 'नेहमीपेक्षा जास्त पाऊस होण्याची शक्यता आहे', ol_wet_possible: 'नेहमीपेक्षा थोडा जास्त पाऊस',
    ol_amount_dry: '{months} मध्ये सामान्यपेक्षा सुमारे {n}% कमी.', ol_amount_wet: '{months} मध्ये सामान्यपेक्षा सुमारे {n}% जास्त.',
    ol_agree: '10 पैकी {n} अंदाज सहमत आहेत',
    ol_official_chance_less: 'सामान्यपेक्षा कमी पावसाची {n}% शक्यता', ol_official_chance_more: 'सामान्यपेक्षा जास्त पावसाची {n}% शक्यता',
    ol_adjusted: 'खालील पिके याच हिशोबाने बदलली आहेत. “सुरक्षित पर्याय” असलेले पीक हंगाम कोरडा किंवा जास्त ओला गेला तरी योग्य राहते.',
    ol_nosignal: '{months} साठी स्पष्ट संकेत नाही', ol_nosignal_sub: 'अंदाज एकमेकांशी जुळत नाहीत, म्हणून खालील सल्ला सामान्य वर्षासाठी आहे.',
    ol_dryseason: 'इथे {months} साधारणपणे कोरडा असतो', ol_dryseason_sub: 'या हंगामात पावसाने फरक पडत नाही, सिंचनाचे नियोजन करा. खालील सल्ला सामान्य वर्षासाठी आहे.',
    ol_notcovered: '{months} चा अंदाज अजून आलेला नाही', ol_notcovered_sub: 'हंगामी अंदाज साधारण सहा महिने पुढचा असतो (सध्या {horizon} पर्यंत). खालील सल्ला सामान्य वर्षासाठी आहे; पेरणीच्या जवळ पुन्हा पाहा.',
    ol_unavailable: 'पावसाचा अंदाज लोड होऊ शकला नाही', ol_unavailable_sub: 'खालील सल्ला सामान्य वर्षासाठी आहे. कृपया नंतर पुन्हा प्रयत्न करा.',
    ol_whatif: 'सल्लागार परिस्थिती: सामान्यच्या {n}% पाऊस', ol_whatif_sub: 'ही परिस्थिती आहे, अंदाज नाही. संपूर्ण हंगामात एवढा पाऊस पडेल असे धरून प्रत्येक पीक तपासले आहे.',
    ol_issued: 'प्रसिद्ध {date}', ol_next: 'पुढील अपडेट {date}', ol_official: 'अधिकृत', ol_model: 'ECMWF हंगामी अंदाज',
    ol_caveat: 'हंगामी अंदाज शक्यता सांगतात, खात्री नाही.',
    adv_safe: 'सुरक्षित पर्याय', adv_risky: 'या हंगामात धोका', adv_needsRain: 'चांगला पाऊस लागतो', adv_heavyRainRisk: 'जास्त पावसाने नुकसान',
    adv_safe_d: 'हंगाम अपेक्षेपेक्षा 20% कोरडा किंवा ओला गेला तरी हे पीक योग्य राहते.',
    adv_risky_d: 'सामान्य वर्षात चांगले, पण या हंगामाच्या अंदाजात योग्य नाही.',
    adv_needsRain_d: 'आत्ता योग्य आहे, पण पाऊस 20% कमी झाल्यास अडचण येईल.',
    adv_heavyRainRisk_d: 'आत्ता योग्य आहे, पण पाऊस 20% जास्त झाल्यास नुकसान होईल.',
    sc_title: 'हंगाम असा गेला तर', sc_drier: '20% जास्त कोरडा', sc_expected: 'अपेक्षेप्रमाणे', sc_wetter: '20% जास्त ओला', sc_normal: 'सामान्य वर्षात',
    basis_forecast: 'या हंगामाच्या अंदाजानुसार बदलले',
    planb_title: 'पाऊस कमी पडल्यास दुसरा पर्याय', planb_text: '20% कमी पावसातही {crop} ची जुळणी {n}% राहते.', planb_open: '{crop} पाहा',
    adv_mode: 'सल्लागार परिस्थिती', adv_mode_help: 'हे फक्त सल्लागारांना दिसते. अंदाज वापरण्यासाठी 100% वर ठेवा.',
    hist_less: 'कमी पावसाचा अंदाज', hist_more: 'जास्त पावसाचा अंदाज',
    advisory_note: 'हा सल्ला आहे, हमी नाही. बियाणे घेण्यापूर्वी तुमच्या कृषी विज्ञान केंद्राशी (KVK) बोला किंवा किसान कॉल सेंटर 1800-180-1551 (मोफत) वर फोन करा.',
    find_kvk: 'तुमचे KVK शोधा',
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
  /** t() with {name} placeholders filled in. */
  const tf = (k, vars = {}) => t(k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? '');
  const locale = `${lang}-IN`;
  /** Short month name in the current language: 6 → "Jun" / "जून" / "जून". */
  const monthName = (m) => new Date(2000, m - 1, 1).toLocaleString(locale, { month: 'short' });
  /** "Jun–Sep" for a run of months (they arrive in season order). */
  const monthRange = (ms = []) => (!ms.length ? '' : ms.length === 1 ? monthName(ms[0]) : `${monthName(ms[0])}–${monthName(ms.at(-1))}`);
  const date = (d) => (d ? new Date(d).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  return <LangContext.Provider value={{ lang, setLang, t, tf, monthName, monthRange, date }}>{children}</LangContext.Provider>;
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
