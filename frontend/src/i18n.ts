import { LanguageCode } from "./types";

export interface DemoChip {
  label: string;
  transcript: string;
}

export interface Translations {
  brandEnglish: string;
  brandNative: string;
  tagline: string;
  wisprApiBadge: string;
  localVoiceBadge: string;
  muteTts: string;
  unmuteTts: string;
  tabTapSpeak: string;
  tabWisprDictation: string;
  tapToSpeak: string;
  listeningNow: string;
  tapToStop: string;
  processingSpeech: string;
  interimLabel: string;
  browserVoiceHint: string;
  noSpeechSupportHint: string;
  wisprDictationHint: string;
  wisprTextareaPlaceholder: string;
  autoSubmitCountdown: string;
  findSchemesBtn: string;
  searchingBtn: string;
  quickDemosTitle: string;
  demoChips: DemoChip[];
  profileTitle: string;
  startOver: string;
  ageLabel: string;
  stateLabel: string;
  genderLabel: string;
  categoryLabel: string;
  youSaid: string;
  sahayakSays: string;
  listenAgain: string;
  stopSpeaking: string;
  matchingSchemesHeading: string;
  noSchemesYet: string;
  centralBadge: string;
  stateBadge: string;
  whyEligible: string;
  benefitsLabel: string;
  documentsNeeded: string;
  docsCheckedCount: string;
  noDocsListed: string;
  readAloud: string;
  shareWhatsapp: string;
  copyText: string;
  copiedText: string;
  officialPortal: string;
  disclaimer: string;
  errorGeneric: string;
  micPermissionError: string;
  emptyPromptWarning: string;
}

export const LANGUAGE_LOCALES: Record<LanguageCode, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN",
  bn: "bn-IN",
  ta: "ta-IN",
};

export const LANGUAGE_OPTIONS: Array<{
  code: LanguageCode;
  nativeLabel: string;
  shortName: string;
}> = [
  { code: "en", nativeLabel: "English", shortName: "EN" },
  { code: "hi", nativeLabel: "हिन्दी", shortName: "HI" },
  { code: "mr", nativeLabel: "मराठी", shortName: "MR" },
  { code: "bn", nativeLabel: "বাংলা", shortName: "BN" },
  { code: "ta", nativeLabel: "தமிழ்", shortName: "TA" },
];

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en: {
    brandEnglish: "Sahayak",
    brandNative: "सहायक",
    tagline: "Voice Welfare Guide for Seniors & Caregivers",
    wisprApiBadge: "Wispr Flow API",
    localVoiceBadge: "Local Voice + Wispr Dictation",
    muteTts: "Mute voice",
    unmuteTts: "Unmute voice",
    tabTapSpeak: "Tap & Speak",
    tabWisprDictation: "Wispr Flow Dictation",
    tapToSpeak: "Tap & Speak",
    listeningNow: "Listening... Speak clearly",
    tapToStop: "Tap again to finish",
    processingSpeech: "Finding matching schemes...",
    interimLabel: "Hearing:",
    browserVoiceHint:
      "Speak naturally in English, Hindi, Hinglish, Marathi, Bengali, or Tamil.",
    noSpeechSupportHint:
      "Browser microphone speech recognition is unavailable here. Use Wispr Flow Dictation or tap a quick demo below.",
    wisprDictationHint:
      "Hold your Wispr Flow hotkey and speak naturally in any language — Sahayak auto-submits 1.5s after you pause.",
    wisprTextareaPlaceholder:
      "Speak using Wispr Flow or type here... e.g., I am 68 years old from Maharashtra looking for widow pension",
    autoSubmitCountdown: "Auto-searching shortly after you pause...",
    findSchemesBtn: "Find Schemes",
    searchingBtn: "Searching...",
    quickDemosTitle: "Try a quick example (no mic needed):",
    demoChips: [
      {
        label: "68 yr widow in Maharashtra",
        transcript:
          "Namaste, meri umar 68 saal hai, main Maharashtra se hoon aur vidhwa pension chahiye",
      },
      {
        label: "65 yr farmer in Bihar needing pension",
        transcript:
          "I am a 65 year old farmer from Bihar looking for old age pension scheme",
      },
      {
        label: "70 yr senior healthcare",
        transcript:
          "My father is 70 years old and needs free hospital treatment and health insurance",
      },
    ],
    profileTitle: "Your Details",
    startOver: "Start Over",
    ageLabel: "Age",
    stateLabel: "State",
    genderLabel: "Gender",
    categoryLabel: "Need",
    youSaid: "You said",
    sahayakSays: "Sahayak Guidance",
    listenAgain: "Listen Again",
    stopSpeaking: "Stop",
    matchingSchemesHeading: "Recommended Welfare Schemes",
    noSchemesYet:
      "Tap the big amber button above and tell Sahayak your age, state, and what help you need.",
    centralBadge: "Central Scheme",
    stateBadge: "State Scheme",
    whyEligible: "Why this fits you",
    benefitsLabel: "Benefits",
    documentsNeeded: "Documents Needed",
    docsCheckedCount: "ready",
    noDocsListed: "Basic identity proof (Aadhaar / Bank Passbook) — verify at portal.",
    readAloud: "Read Aloud",
    shareWhatsapp: "Share on WhatsApp",
    copyText: "Copy",
    copiedText: "Copied!",
    officialPortal: "Official myScheme Page",
    disclaimer:
      "Guidance powered by verified myScheme data. Sahayak does not submit official applications.",
    errorGeneric:
      "Could not reach the Sahayak backend. Please check that the FastAPI server is running.",
    micPermissionError:
      "Microphone permission was blocked. Please allow mic access or use Wispr Flow Dictation.",
    emptyPromptWarning: "Please speak or enter a few words first.",
  },
  hi: {
    brandEnglish: "Sahayak",
    brandNative: "सहायक",
    tagline: "वरिष्ठ नागरिकों के लिए सरकारी योजना मार्गदर्शक",
    wisprApiBadge: "Wispr Flow API",
    localVoiceBadge: "लोकल वॉइस + Wispr डिक्टेशन",
    muteTts: "आवाज़ बंद करें",
    unmuteTts: "आवाज़ चालू करें",
    tabTapSpeak: "बोलकर खोजें",
    tabWisprDictation: "Wispr Flow डिक्टेशन",
    tapToSpeak: "बोलने के लिए दबाएं",
    listeningNow: "सुन रहा हूँ... आराम से बोलें",
    tapToStop: "रोकने के लिए फिर दबाएं",
    processingSpeech: "आपके लिए योजनाएं खोज रहा हूँ...",
    interimLabel: "सुनाई दे रहा है:",
    browserVoiceHint:
      "हिंदी, हिंग्लिश, अंग्रेज़ी, मराठी, बांग्ला या तमिल में बेझिझक बोलें।",
    noSpeechSupportHint:
      "इस ब्राउज़र में सीधी वॉइस पहचान उपलब्ध नहीं है। कृपया Wispr Flow डिक्टेशन या नीचे दिए उदाहरण चुनें।",
    wisprDictationHint:
      "अपना Wispr Flow शॉर्टकट दबाकर किसी भी भाषा में बोलें — रुकने के 1.5 सेकंड बाद सहायक अपने आप योजनाएं खोजेगा।",
    wisprTextareaPlaceholder:
      "Wispr Flow से बोलें या यहाँ लिखें... जैसे: मेरी उम्र 68 साल है, मैं महाराष्ट्र से हूँ और विधवा पेंशन चाहिए",
    autoSubmitCountdown: "रुकने के बाद अपने आप खोज शुरू होगी...",
    findSchemesBtn: "योजनाएं खोजें",
    searchingBtn: "खोज रहा हूँ...",
    quickDemosTitle: "एक क्लिक में उदाहरण आज़माएं:",
    demoChips: [
      {
        label: "महाराष्ट्र, 68 वर्ष, विधवा पेंशन",
        transcript:
          "नमस्ते, मेरी उम्र 68 साल है, मैं महाराष्ट्र से हूँ और मुझे विधवा पेंशन चाहिए",
      },
      {
        label: "बिहार, 65 वर्ष, किसान पेंशन",
        transcript:
          "मेरी उम्र 65 साल है, मैं बिहार का किसान हूँ और मुझे वृद्धावस्था पेंशन योजना चाहिए",
      },
      {
        label: "70 वर्ष, मुफ़्त इलाज / स्वास्थ्य",
        transcript:
          "मेरे पिताजी 70 साल के हैं, उन्हें अस्पताल में मुफ़्त इलाज और स्वास्थ्य बीमा चाहिए",
      },
    ],
    profileTitle: "आपकी जानकारी",
    startOver: "नए सिरे से शुरू करें",
    ageLabel: "उम्र",
    stateLabel: "राज्य",
    genderLabel: "लिंग",
    categoryLabel: "जरूरत",
    youSaid: "आपने कहा",
    sahayakSays: "सहायक की सलाह",
    listenAgain: "फिर सुनें",
    stopSpeaking: "रोकें",
    matchingSchemesHeading: "आपके लिए उपयुक्त सरकारी योजनाएं",
    noSchemesYet:
      "ऊपर बड़ा बटन दबाएं और अपनी उम्र, राज्य और जरूरत बताएं।",
    centralBadge: "केंद्र सरकार",
    stateBadge: "राज्य सरकार",
    whyEligible: "पात्रता का कारण",
    benefitsLabel: "मुख्य लाभ",
    documentsNeeded: "ज़रूरी दस्तावेज़",
    docsCheckedCount: "तैयार",
    noDocsListed: "आधार कार्ड और बैंक पासबुक साथ रखें — पोर्टल पर जांचें।",
    readAloud: "सुनें",
    shareWhatsapp: "WhatsApp पर भेजें",
    copyText: "कॉपी करें",
    copiedText: "कॉपी हो गया!",
    officialPortal: "आधिकारिक myScheme लिंक",
    disclaimer:
      "यह मार्गदर्शन सत्यापित myScheme डेटा पर आधारित है। सहायक आधिकारिक आवेदन जमा नहीं करता है।",
    errorGeneric:
      "सहायक सर्वर से संपर्क नहीं हो सका। कृपया जांचें कि FastAPI बैकएंड चल रहा है।",
    micPermissionError:
      "माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया अनुमति दें या Wispr Flow डिक्टेशन का उपयोग करें।",
    emptyPromptWarning: "कृपया पहले कुछ बोलें या लिखें।",
  },
  mr: {
    brandEnglish: "Sahayak",
    brandNative: "सहायक",
    tagline: "ज्येष्ठ नागरिकांसाठी सरकारी योजना मार्गदर्शक",
    wisprApiBadge: "Wispr Flow API",
    localVoiceBadge: "लोकल व्हॉइस + Wispr डिक्टेशन",
    muteTts: "आवाज बंद करा",
    unmuteTts: "आवाज सुरू करा",
    tabTapSpeak: "बोलून शोधा",
    tabWisprDictation: "Wispr Flow डिक्टेशन",
    tapToSpeak: "बोलण्यासाठी दाबा",
    listeningNow: "ऐकत आहे... स्पष्ट बोला",
    tapToStop: "थांबण्यासाठी पुन्हा दाबा",
    processingSpeech: "योग्य योजना शोधत आहे...",
    interimLabel: "ऐकू येत आहे:",
    browserVoiceHint: "मराठी, हिंदी, हिंग्लिश किंवा इंग्रजीत सहज बोला.",
    noSpeechSupportHint:
      "या ब्राउझरमध्ये थेट व्हॉइस ओळख उपलब्ध नाही. कृपया Wispr Flow डिक्टेशन किंवा खालील उदाहरणे वापरा.",
    wisprDictationHint:
      "तुमचा Wispr Flow हॉटकी दाबून कोणत्याही भाषेत बोला — थांबल्यावर 1.5 सेकंदांनी योजना आपोआप शोधल्या जातील.",
    wisprTextareaPlaceholder:
      "Wispr Flow ने बोला किंवा येथे टाइप करा... उदा. माझे वय 68 वर्षे आहे, मी महाराष्ट्रातून आहे",
    autoSubmitCountdown: "थांबल्यावर आपोआप शोध सुरू होईल...",
    findSchemesBtn: "योजना शोधा",
    searchingBtn: "शोधत आहे...",
    quickDemosTitle: "झटपट उदाहरण तपासा:",
    demoChips: [
      {
        label: "महाराष्ट्र, 68 वर्षे, विधवा पेन्शन",
        transcript:
          "नमस्कार, माझे वय 68 वर्षे आहे, मी महाराष्ट्रातून आहे आणि मला विधवा पेन्शन योजना हवी आहे",
      },
      {
        label: "बिहार, 65 वर्षे, शेतकरी पेन्शन",
        transcript:
          "I am a 65 year old farmer from Bihar needing old age pension",
      },
      {
        label: "70 वर्षे, आरोग्य उपचार",
        transcript:
          "माझे वय 70 वर्षे आहे आणि मला मोफत रुग्णालय उपचार व आरोग्य विमा हवा आहे",
      },
    ],
    profileTitle: "तुमची माहिती",
    startOver: "पुन्हा सुरू करा",
    ageLabel: "वय",
    stateLabel: "राज्य",
    genderLabel: "लिंग",
    categoryLabel: "गरज",
    youSaid: "तुम्ही म्हणालात",
    sahayakSays: "सहायक मार्गदर्शन",
    listenAgain: "पुन्हा ऐका",
    stopSpeaking: "थांबा",
    matchingSchemesHeading: "तुमच्यासाठी उपयुक्त योजना",
    noSchemesYet: "वरील मोठे बटण दाबा आणि तुमचे वय, राज्य व गरज सांगा.",
    centralBadge: "केंद्र योजना",
    stateBadge: "राज्य योजना",
    whyEligible: "पात्रतेचे कारण",
    benefitsLabel: "फायदे",
    documentsNeeded: "लागणारी कागदपत्रे",
    docsCheckedCount: "तयार",
    noDocsListed: "आधार कार्ड व बँक पासबुक सोबत ठेवा.",
    readAloud: "ऐका",
    shareWhatsapp: "WhatsApp वर शेअर करा",
    copyText: "कॉपी करा",
    copiedText: "कॉपी झाले!",
    officialPortal: "अधिकृत myScheme पान",
    disclaimer:
      "ही माहिती सत्यापित myScheme डेटावर आधारित आहे. सहायक अधिकृत अर्ज सादर करत नाही.",
    errorGeneric: "बॅकएंड सर्व्हरशी संपर्क होऊ शकला नाही.",
    micPermissionError: "मायक्रोफोनची परवानगी नाकारली आहे.",
    emptyPromptWarning: "कृपया आधी काहीतरी बोला किंवा लिहा.",
  },
  bn: {
    brandEnglish: "Sahayak",
    brandNative: "सहायक",
    tagline: "প্রবীণ নাগরিকদের জন্য সরকারি প্রকল্প সহায়ক",
    wisprApiBadge: "Wispr Flow API",
    localVoiceBadge: "লোকাল ভয়েস + Wispr ডিক্টেশন",
    muteTts: "আওয়াজ বন্ধ করুন",
    unmuteTts: "আওয়াজ চালু করুন",
    tabTapSpeak: "বলে খুঁজুন",
    tabWisprDictation: "Wispr Flow ডিক্টেশন",
    tapToSpeak: "বলতে ট্যাপ করুন",
    listeningNow: "শুনছি... পরিষ্কার করে বলুন",
    tapToStop: "থামাতে আবার ট্যাপ করুন",
    processingSpeech: "উপযুক্ত প্রকল্প খোঁজা হচ্ছে...",
    interimLabel: "শোনা যাচ্ছে:",
    browserVoiceHint: "বাংলা, ইংরেজি বা হিন্দিতে স্বাচ্ছন্দ্যে বলুন।",
    noSpeechSupportHint:
      "এই ব্রাউজারে সরাসরি ভয়েস ইনপুট সমর্থিত নয়। Wispr Flow ডিক্টেশন বা নিচের উদাহরণ ব্যবহার করুন।",
    wisprDictationHint:
      "আপনার Wispr Flow হটকি চেপে যেকোনো ভাষায় বলুন — থামার ১.৫ সেকেন্ড পর স্বয়ংক্রিয়ভাবে খোঁজা হবে।",
    wisprTextareaPlaceholder:
      "Wispr Flow দিয়ে বলুন বা লিখুন... যেমন: আমার বয়স ৬৮ বছর, আমি পশ্চিমবঙ্গ থেকে বিধবা ভাতা চাই",
    autoSubmitCountdown: "থামার পর স্বয়ংক্রিয়ভাবে খোঁজা হবে...",
    findSchemesBtn: "প্রকল্প খুঁজুন",
    searchingBtn: "খোঁজা হচ্ছে...",
    quickDemosTitle: "এক ক্লিকে উদাহরণ দেখুন:",
    demoChips: [
      {
        label: "মহারাষ্ট্র, ৬৮ বছর, বিধবা পেনশন",
        transcript:
          "Namaste, meri umar 68 saal hai, main Maharashtra se hoon aur vidhwa pension chahiye",
      },
      {
        label: "বিহার, ৬৫ বছর, কৃষক পেনশন",
        transcript:
          "আমার বয়স 65 বছর, আমি বিহারের কৃষক এবং বার্ধক্য পেনশন চাই",
      },
      {
        label: "৭০ বছর, স্বাস্থ্য চিকিৎসা",
        transcript:
          "আমার বাবার বয়স 70 বছর, বিনামূল্যে হাসপাতাল চিকিৎসা ও স্বাস্থ্য বীমা দরকার",
      },
    ],
    profileTitle: "আপনার তথ্য",
    startOver: "নতুন করে শুরু",
    ageLabel: "বয়স",
    stateLabel: "রাজ্য",
    genderLabel: "লিঙ্গ",
    categoryLabel: "প্রয়োজন",
    youSaid: "আপনি বলেছেন",
    sahayakSays: "সহায়ক পরামর্শ",
    listenAgain: "আবার শুনুন",
    stopSpeaking: "থামুন",
    matchingSchemesHeading: "আপনার জন্য উপযুক্ত সরকারি প্রকল্প",
    noSchemesYet: "উপরের বড় বোতামে চাপ দিন এবং আপনার বয়স, রাজ্য ও প্রয়োজন বলুন।",
    centralBadge: "কেন্দ্রীয় প্রকল্প",
    stateBadge: "রাজ্য প্রকল্প",
    whyEligible: "কেন উপযুক্ত",
    benefitsLabel: "সুবিধা",
    documentsNeeded: "প্রয়োজনীয় কাগজপত্র",
    docsCheckedCount: "প্রস্তুত",
    noDocsListed: "আধার কার্ড এবং ব্যাংকের পাসবুক সাথে রাখুন।",
    readAloud: "শুনুন",
    shareWhatsapp: "WhatsApp-এ শেয়ার",
    copyText: "কপি করুন",
    copiedText: "কপি হয়েছে!",
    officialPortal: "অফিশিয়াল myScheme লিংক",
    disclaimer:
      "এই তথ্য যাচাইকৃত myScheme ডেটা দ্বারা পরিচালিত। সহায়ক সরাসরি সরকারি আবেদন জমা দেয় না।",
    errorGeneric: "সার্ভারের সাথে সংযোগ করা যায়নি।",
    micPermissionError: "মাইক্রোফোনের অনুমতি পাওয়া যায়নি।",
    emptyPromptWarning: "অনুগ্রহ করে আগে কিছু বলুন বা লিখুন।",
  },
  ta: {
    brandEnglish: "Sahayak",
    brandNative: "सहायक",
    tagline: "மூத்த குடிமக்களுக்கான அரசு திட்ட வழிகாட்டி",
    wisprApiBadge: "Wispr Flow API",
    localVoiceBadge: "உள்ளூர் குரல் + Wispr டிக்டேஷன்",
    muteTts: "ஒலியை நிறுத்து",
    unmuteTts: "ஒலியை இயக்கு",
    tabTapSpeak: "பேசித் தேடு",
    tabWisprDictation: "Wispr Flow டிக்டேஷன்",
    tapToSpeak: "பேசத் தட்டவும்",
    listeningNow: "கேட்கிறேன்... தெளிவாகப் பேசுங்கள்",
    tapToStop: "நிறுத்த மீண்டும் தட்டவும்",
    processingSpeech: "பொருத்தமான திட்டங்களைத் தேடுகிறேன்...",
    interimLabel: "கேட்கிறது:",
    browserVoiceHint: "தமிழ், ஆங்கிலம் அல்லது இந்தியில் இயல்பாகப் பேசுங்கள்.",
    noSpeechSupportHint:
      "இந்த உலாவியில் நேரடி குரல் ஏற்பு இல்லை. Wispr Flow டிக்டேஷன் அல்லது கீழே உள்ள உதாரணத்தைத் தட்டவும்.",
    wisprDictationHint:
      "உங்கள் Wispr Flow ஹாட்கீயை அழுத்தி எந்த மொழியிலும் பேசுங்கள் — நீங்கள் நிறுத்திய 1.5 வினாடிகளில் தானாகத் தேடும்.",
    wisprTextareaPlaceholder:
      "Wispr Flow மூலம் பேசவும் அல்லது தட்டச்சு செய்யவும்... எ.கா. என் வயது 68, தமிழ்நாடு, முதியோர் ஓய்வூதியம் வேண்டும்",
    autoSubmitCountdown: "நீங்கள் நிறுத்தியவுடன் தானாகத் தேடும்...",
    findSchemesBtn: "திட்டங்களைக் காட்டு",
    searchingBtn: "தேடுகிறது...",
    quickDemosTitle: "விரைவு உதாரணத்தை முயற்சிக்கவும்:",
    demoChips: [
      {
        label: "மகாராஷ்டிரா, 68 வயது, விதவை ஓய்வூதியம்",
        transcript:
          "Namaste, meri umar 68 saal hai, main Maharashtra se hoon aur vidhwa pension chahiye",
      },
      {
        label: "பீகார், 65 வயது, விவசாயி ஓய்வூதியம்",
        transcript:
          "I am a 65 year old farmer from Bihar looking for old age pension",
      },
      {
        label: "70 வயது, மருத்துவ உதவி",
        transcript:
          "என் வயது 70, இலவச மருத்துவமனை சிகிச்சை மற்றும் சுகாதார காப்பீடு வேண்டும்",
      },
    ],
    profileTitle: "உங்கள் விவரங்கள்",
    startOver: "மீண்டும் தொடங்கு",
    ageLabel: "வயது",
    stateLabel: "மாநிலம்",
    genderLabel: "பாலினம்",
    categoryLabel: "தேவை",
    youSaid: "நீங்கள் கூறியது",
    sahayakSays: "சஹாயக் வழிகாட்டுதல்",
    listenAgain: "மீண்டும் கேள்",
    stopSpeaking: "நிறுத்து",
    matchingSchemesHeading: "பரிந்துரைக்கப்பட்ட நலத்திட்டங்கள்",
    noSchemesYet:
      "மேலே உள்ள பெரிய பொத்தானை அழுத்தி உங்கள் வயது, மாநிலம் மற்றும் தேவையைக் கூறுங்கள்.",
    centralBadge: "மத்திய அரசு",
    stateBadge: "மாநில அரசு",
    whyEligible: "பொருந்தும் காரணம்",
    benefitsLabel: "நன்மைகள்",
    documentsNeeded: "தேவையான ஆவணங்கள்",
    docsCheckedCount: "தயார்",
    noDocsListed: "ஆதார் அட்டை மற்றும் வங்கி பாஸ்புக் வைத்திருக்கவும்.",
    readAloud: "படித்துக் காட்டு",
    shareWhatsapp: "WhatsApp-ல் பகிர்",
    copyText: "நகலெடு",
    copiedText: "நகலெடுக்கப்பட்டது!",
    officialPortal: "அதிகாரப்பூர்வ myScheme பக்கம்",
    disclaimer:
      "சரிபார்க்கப்பட்ட myScheme தரவின் அடிப்படையிலான வழிகாட்டுதல். சஹாயக் நேரடியாக விண்ணப்பங்களைச் சமர்ப்பிக்காது.",
    errorGeneric: "சேவையகத்தைத் தொடர்பு கொள்ள முடியவில்லை.",
    micPermissionError: "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது.",
    emptyPromptWarning: "தயவுசெய்து முதலில் பேசவும் அல்லது எழுதவும்.",
  },
};
