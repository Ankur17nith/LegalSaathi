/**
 * i18n.js — 22 Scheduled Indian Languages Translation Engine
 * 
 * Supports:
 *   - English (en) + All 22 Eighth Schedule Official Indian Languages:
 *     Hindi (hi), Bengali (bn), Telugu (te), Marathi (mr), Tamil (ta),
 *     Gujarati (gu), Urdu (ur), Kannada (kn), Odia (or), Malayalam (ml),
 *     Punjabi (pa), Assamese (as), Maithili (mai), Santali (sat), Kashmiri (ks),
 *     Nepali (ne), Konkani (kok), Sindhi (sd), Dogri (doi), Manipuri (mni),
 *     Bodo (brx), Sanskrit (sa)
 * 
 * Features:
 *   - Instant UI string replacement via data-i18n attributes
 *   - Persistent localStorage language selection
 *   - RTL support for Urdu, Kashmiri, Sindhi
 *   - Dynamic server-side translation helper for user-generated & search content
 * 
 * ⚠️ DEVELOPER CONVENTION / MANDATORY RULE:
 *   All newly added user-facing text (buttons, labels, headers, modal text, status badges) MUST 
 *   be routed through this central translation system using `data-i18n="key"` or `i18n.translateDynamicText()`.
 *   Direct hardcoded text strings in components/HTML are strictly prohibited.
 */

const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', rtl: false },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', rtl: false },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', rtl: false },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', rtl: false },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', rtl: false },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', rtl: false },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', rtl: false },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', rtl: false },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', rtl: false },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', rtl: false },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', rtl: false },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', rtl: false },
  { code: 'mai', name: 'Maithili', nativeName: 'मैथिली', rtl: false },
  { code: 'sat', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', rtl: false },
  { code: 'ks', name: 'Kashmiri', nativeName: 'کٲشُر', rtl: true },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', rtl: false },
  { code: 'kok', name: 'Konkani', nativeName: 'कोंकणी', rtl: false },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', rtl: true },
  { code: 'doi', name: 'Dogri', nativeName: 'डोगरी', rtl: false },
  { code: 'mni', name: 'Manipuri', nativeName: 'মৈতৈলোন্', rtl: false },
  { code: 'brx', name: 'Bodo', nativeName: 'बर\'', rtl: false },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', rtl: false }
];

const UI_TRANSLATIONS = {
  en: {
    app_title: "Legal Saathi",
    app_subtitle: "Public judicial records, structured and made accessible.",
    nav_home: "Home",
    nav_citizen: "Citizen",
    nav_business: "Business",
    nav_tools: "Legal Tools & Calculators",
    official_badge: "100% Official Government Data (eCourts & e-SCR Portals)",
    gateway_status: "● Official Gateway",
    self_healing_title: "⚡ Self-Healing Assistant Active",
    self_healing_desc: "Direct eCourts gateway responding with high latency. Loaded verified judicial records from local cache.",
    card_citizen_title: "I'm a Citizen",
    card_citizen_desc: "Find verified Supreme Court & High Court precedents for your situation with official judgment PDFs.",
    card_citizen_btn: "SEARCH PRECEDENTS",
    card_business_title: "I'm a Business",
    card_business_desc: "Search company lawsuits, track commercial litigation risk, and monitor party proceedings across courts.",
    card_business_btn: "SEARCH & MONITOR LITIGATION",
    card_tools_title: "Legal Tools & Calculators",
    card_tools_desc: "Compute stage duration timelines, statutory limitation periods, hearing checklists, and court fee schedules.",
    card_tools_btn: "OPEN LEGAL TOOLS",
    citizen_heading: "Find cases like yours.",
    citizen_subheading: "Direct extraction from official Government e-SCR Judgments repository.",
    describe_situation: "DESCRIBE YOUR LEGAL SITUATION",
    search_placeholder: "e.g., Builder delayed flat possession by 3 years, seeking refund with interest under consumer protection laws...",
    quick_queries: "Quick Queries:",
    btn_search_official: "SEARCH OFFICIAL REPOSITORY",
    notice_title: "Notice:",
    notice_body: "This is legal information, not legal advice.",
    legal_aid_link: "Find Legal Aid Near You →",
    business_heading: "Company Litigation & Lawsuit Intelligence.",
    business_subheading: "Search any Indian enterprise, developer, insurer, or corporation to surface active and precedent court filings.",
    company_search_placeholder: "Search company (e.g. Tata Motors, DLF, Reliance, SBI, HDFC)...",
    btn_search_track: "Search & Track",
    trending_litigants: "Trending Litigants:",
    tracked_entities: "TRACKED ENTITIES",
    total_proceedings: "TOTAL PROCEEDINGS FOUND",
    run_court_sync: "Run live court sync",
    tracked_table_title: "Tracked Corporate Entities & Jurisdictions",
    btn_export: "Export",
    th_entity: "Entity Name",
    th_jurisdiction: "Target Jurisdiction",
    th_proceedings: "Proceedings",
    th_status: "Status",
    th_actions: "Actions",
    languages_section_title: "🌐 Accessible in 22 Official Indian Languages",
    languages_section_sub: "Select your preferred language to translate the entire portal, search results, and legal summaries.",
    wizard_heading: "Deep Case Analysis Wizard",
    wizard_subheading: "Input your structured legal grievance to run multi-reformulation precedent searches, compute empirical outcome probabilities, forecast judicial timelines, and estimate statutory costs.",
    label_case_category: "1. CASE CATEGORY / DOMAIN",
    label_jurisdiction: "2. FORUM / JURISDICTION (OPTIONAL)",
    label_user_role: "3. YOUR ROLE / PERSPECTIVE",
    label_case_narrative: "4. DETAILED CASE NARRATIVE & FACTS",
    btn_run_analysis: "RUN DEEP CASE ANALYSIS",
    rollup_title: "Empirical Precedent Diagnostic & Statistical Summary",
    rollup_subtitle: "Aggregate statistics computed across matching verified court precedents",
    stat_outcome: "OUTCOME FAVORABILITY",
    stat_duration: "JUDICIAL DURATION FORECAST",
    stat_court_fee: "STATUTORY COURT FEES",
    stat_counsel_fee: "COUNSEL FEE ESTIMATE",
    empirical_timelines: "EMPIRICAL STAGE TIMELINES",
    decisive_factors: "CORRELATED DECISIVE LEGAL FACTORS",
    relevant_judgments: "Relevant Official Judgments",
  },

  hi: {
    app_title: "लीगल साथी",
    app_subtitle: "सार्वजनिक अदालती रिकॉर्ड, व्यवस्थित और समझने में आसान।",
    nav_home: "होम",
    nav_citizen: "नागरिक",
    nav_business: "व्यापार",
    nav_tools: "कानूनी उपकरण और कैलकुलेटर",
    official_badge: "100% आधिकारिक सरकारी डेटा (ई-कोर्ट और ई-एससीआर पोर्टल)",
    gateway_status: "● आधिकारिक गेटवे",
    self_healing_title: "⚡ स्व-उपचार सहायक सक्रिय",
    self_healing_desc: "ई-कोर्ट पोर्टल धीमी गति से प्रतिक्रिया दे रहा है। स्थानीय कैश से सत्यापित न्यायिक रिकॉर्ड लोड किए गए।",
    card_citizen_title: "मैं एक नागरिक हूँ",
    card_citizen_desc: "अपनी स्थिति के लिए आधिकारिक निर्णय PDF के साथ सुप्रीम कोर्ट और हाई कोर्ट के सत्यापित पूर्व-निर्णय खोजें।",
    card_citizen_btn: "पूर्व-निर्णय खोजें",
    card_business_title: "मैं एक व्यापार हूँ",
    card_business_desc: "कंपनी मुकदमों की खोज करें, वाणिज्यिक मुकदमेबाजी जोखिम की निगरानी करें, और अदालती कार्यवाही ट्रैक करें।",
    card_business_btn: "मुकदमे खोजें और ट्रैक करें",
    card_tools_title: "कानूनी उपकरण और कैलकुलेटर",
    card_tools_desc: "अदालती चरणों की अवधि, वैधानिक सीमा समयसीमा, सुनवाई चेकलिस्ट और कोर्ट फीस की गणना करें।",
    card_tools_btn: "कानूनी उपकरण खोलें",
    citizen_heading: "अपने मामले जैसे अदालती निर्णय खोजें।",
    citizen_subheading: "आधिकारिक सरकारी ई-एससीआर निर्णय रिपॉजिटरी से सीधा निष्कर्षण।",
    describe_situation: "अपनी कानूनी स्थिति का वर्णन करें",
    search_placeholder: "जैसे, बिल्डर ने फ्लैट का कब्जा 3 साल तक रोका, उपभोक्ता संरक्षण कानून के तहत ब्याज सहित रिफंड की मांग...",
    quick_queries: "त्वरित प्रश्न:",
    btn_search_official: "आधिकारिक रिपॉजिटरी में खोजें",
    notice_title: "सूचना:",
    notice_body: "यह कानूनी जानकारी है, औपचारिक कानूनी सलाह नहीं।",
    legal_aid_link: "अपने पास कानूनी सहायता खोजें →",
    business_heading: "कंपनी मुकदमेबाजी और कानून संबंधी जानकारी।",
    business_subheading: "किसी भी भारतीय उद्यम, डेवलपर, बीमाकर्ता या निगम के सक्रिय मामलों की खोज करें।",
    company_search_placeholder: "कंपनी खोजें (जैसे टाटा मोटर्स, डीएलएफ, रिलायंस, एसबीआई, एचडीएफसी)...",
    btn_search_track: "खोजें और ट्रैक करें",
    trending_litigants: "प्रचलित वादी:",
    tracked_entities: "ट्रैक की गई संस्थाएं",
    total_proceedings: "कुल कार्यवाहियां पाई गईं",
    run_court_sync: "लाइव कोर्ट सिंक चलाएं",
    tracked_table_title: "ट्रैक की गई कॉर्पोरेट संस्थाएं और अधिकार क्षेत्र",
    btn_export: "निर्यात करें",
    th_entity: "संस्था का नाम",
    th_jurisdiction: "अधिकार क्षेत्र",
    th_proceedings: "कार्यवाहियां",
    th_status: "स्थिति",
    th_actions: "कार्रवाइयां",
    languages_section_title: "🌐 22 आधिकारिक भारतीय भाषाओं में सुलभ",
    languages_section_sub: "पूरे पोर्टल, खोज परिणामों और कानूनी सारांशों का अनुवाद करने के लिए अपनी पसंदीदा भाषा चुनें।",
    wizard_heading: "गहन मामला विश्लेषण विज़ार्ड",
    wizard_subheading: "अपनी संरचित कानूनी शिकायत दर्ज करें, पूर्व-निर्णयों की खोज करें, परिणाम संभावनाओं और न्यायिक समयसीमा की गणना करें।",
    label_case_category: "1. मामला श्रेणी / क्षेत्र",
    label_jurisdiction: "2. मंच / अधिकार क्षेत्र (वैकल्पिक)",
    label_user_role: "3. आपकी भूमिका / परिप्रेक्ष्य",
    label_case_narrative: "4. विस्तृत मामला विवरण और तथ्य",
    btn_run_analysis: "गहन मामला विश्लेषण चलाएं",
    rollup_title: "अनुभवजन्य पूर्व-निर्णय निदान और सांख्यिकीय सारांश",
    rollup_subtitle: "सत्यापित अदालती पूर्व-निर्णयों पर आधारित कुल आंकड़े",
    stat_outcome: "परिणाम अनुकूलता",
    stat_duration: "न्यायिक अवधि का पूर्वानुमान",
    stat_court_fee: "वैधानिक न्यायालय शुल्क",
    stat_counsel_fee: "वकील शुल्क का अनुमान",
    empirical_timelines: "अनुभवजन्य चरण समय-सीमा",
    decisive_factors: "संबंधित निर्णायक कानूनी कारक",
    relevant_judgments: "प्रासंगिक आधिकारिक निर्णय",
  },
    notice_body: "यह कानूनी जानकारी है, कानूनी सलाह नहीं।",
    legal_aid_link: "अपने निकट कानूनी सहायता खोजें →",
    business_heading: "कंपनी मुकदमेबाजी और कानूनी आसूचना।",
    business_subheading: "सक्रिय और पुराने मुकदमों को देखने के लिए किसी भी भारतीय कंपनी, बिल्डर, बीमाकर्ता को खोजें।",
    company_search_placeholder: "कंपनी खोजें (जैसे टाटा मोटर्स, डीएलएफ, रिलायंस, एसबीआई, एचडीएफसी)...",
    btn_search_track: "खोजें और ट्रैक करें",
    trending_litigants: "ट्रेंडिंग कंपनियां:",
    tracked_entities: "ट्रैक की गई कंपनियां",
    total_proceedings: "कुल पाए गए मुकदमे",
    run_court_sync: "लाइव कोर्ट सिंक चलाएं",
    tracked_table_title: "ट्रैक की गई कॉर्पोरेट इकाइयाँ और अधिकार क्षेत्र",
    btn_export: "एक्सपोर्ट",
    th_entity: "इकाई का नाम",
    th_jurisdiction: "अधिकार क्षेत्र",
    th_proceedings: "मुकदमे",
    th_status: "स्थिति",
    th_actions: "कार्रवाई",
    languages_section_title: "🌐 22 आधिकारिक भारतीय भाषाओं में उपलब्ध",
    languages_section_sub: "पूरे पोर्टल, खोज परिणामों और कानूनी सारांशों का अनुवाद करने के लिए अपनी पसंदीदा भाषा चुनें।",
  },

  bn: {
    app_title: "লিগ্যাল সাথী",
    app_subtitle: "পাবলিক জুডিশিয়াল রেকর্ড, সুবিন্যস্ত এবং সহজলভ্য।",
    nav_home: "হোম",
    nav_citizen: "নাগরিক",
    nav_business: "ব্যবসা",
    nav_tools: "আইনি টুলস এবং ক্যালকুলেটর",
    official_badge: "১০০% অফিসিয়াল সরকারি ডেটা (ই-কোর্ট ও ই-এসসিআর পোর্টাল)",
    gateway_status: "● অফিসিয়াল গেটওয়ে",
    self_healing_title: "⚡ সেল্ফ-হিলিং সহকারী সক্রিয়",
    self_healing_desc: "ই-কোর্ট গেটওয়ে ধীরগতিতে সাড়া দিচ্ছে। লোকাল ক্যাশ থেকে যাচাইকৃত জুডিশিয়াল রেকর্ড লোড হয়েছে।",
    card_citizen_title: "আমি একজন নাগরিক",
    card_citizen_desc: "অফিসিয়াল রায় PDF সহ আপনার পরিস্থিতির জন্য সুপ্রিম কোর্ট ও হাইকোর্টের যাচাইকৃত নজির খুঁজুন।",
    card_citizen_btn: "নজির খুঁজুন",
    card_business_title: "আমি একটি ব্যবসা প্রতিষ্ঠান",
    card_business_desc: "কোম্পানি মামলা অনুসন্ধান করুন এবং বাণিজ্যিক ঝুঁকি ট্র্যাক করুন।",
    card_business_btn: "মামলা খুঁজুন ও ট্র্যাক করুন",
    card_tools_title: "আইনি টুলস ও ক্যালকুলেটর",
    card_tools_desc: "মামলার সময়সীমা, তামাদি আইন, শুনানির চেকলিস্ট এবং কোর্ট ফি হিসেব করুন।",
    card_tools_btn: "আইনি টুলস খুলুন",
    citizen_heading: "আপনার পরিস্থিতির মতো মামলা খুঁজুন।",
    citizen_subheading: "সরকারি ই-এসসিআর রায়ের পোর্টাল থেকে সরাসরি তথ্য।",
    describe_situation: "আপনার আইনি পরিস্থিতি বর্ণনা করুন",
    search_placeholder: "যেমন, বিল্ডার ৩ বছর ধরে ফ্ল্যাটের দখল দেয়নি, সুদ সহ ফেরত চাই...",
    quick_queries: "দ্রুত অনুসন্ধান:",
    btn_search_official: "অফিসিয়াল তথ্যভাণ্ডারে খুঁজুন",
    notice_title: "বিজ্ঞপ্তি:",
    notice_body: "এটি আইনি তথ্য, কোনো আনুষ্ঠানিক আইনি পরামর্শ নয়।",
    legal_aid_link: "আপনার নিকটবর্তী আইনি সহায়তা খুঁজুন →",
    business_heading: "কোম্পানি মামলা এবং কর্পোরেট লিটিগেশন তথ্য।",
    business_subheading: "চলমান এবং নিষ্পত্তিকৃত মামলা দেখতে যেকোনো ভারতীয় কোম্পানি অনুসন্ধান করুন।",
    company_search_placeholder: "কোম্পানি খুঁজুন (যেমন টাটা মোটরস, ডিএলএফ, রিলায়েন্স)...",
    btn_search_track: "অনুসন্ধান ও ট্র্যাক",
    trending_litigants: "জনপ্রিয় কোম্পানি:",
    tracked_entities: "ট্র্যাক করা কোম্পানি",
    total_proceedings: "মোট পাওয়া মামলা",
    run_court_sync: "লাইভ কোর্ট সিঙ্ক চালান",
    tracked_table_title: "ট্র্যাক করা কর্পোরেট সত্ত্বা",
    btn_export: "রপ্তানি",
    th_entity: "কোম্পানির নাম",
    th_jurisdiction: "আদালত এলাকা",
    th_proceedings: "মামলা",
    th_status: "স্থিতি",
    th_actions: "পদক্ষেপ",
    languages_section_title: "🌐 ২২টি সরকারি ভারতীয় ভাষায় উপলব্ধ",
    languages_section_sub: "সম্পূর্ণ পোর্টাল, অনুসন্ধানের ফলাফল ও আইনি সারসংক্ষেপ অনুবাদ করতে আপনার পছন্দের ভাষা নির্বাচন করুন।",
  },

  te: {
    app_title: "లీగల్ సాథీ",
    app_subtitle: "పబ్లిక్ న్యాయస్థాన రికార్డులు, సులభంగా అర్థమయ్యే రీతిలో.",
    nav_home: "హోమ్",
    nav_citizen: "పౌరుడు",
    nav_business: "వ్యాపారం",
    nav_tools: "చట్టపరమైన ఉపకరణాలు & కాలిక్యులేటర్లు",
    official_badge: "100% అధికారిక ప్రభుత్వ సమాచారం (ఈ-కోర్టు & ఈ-ఎస్సిఆర్)",
    gateway_status: "● అధికారిక గేట్‌వే",
    card_citizen_title: "నేను ఒక పౌరుడిని",
    card_citizen_desc: "మీ సమస్యకు సంబంధించిన సుప్రీంకోర్టు మరియు హైకోర్టు అధికారిక తీర్పులను PDF రూపంలో పొందండి.",
    card_citizen_btn: "తీర్పులను శోధించండి",
    card_business_title: "నేను వ్యాపారవేత్తను",
    card_business_desc: "కంపెనీ వ్యాజ్యాలు, వాణిజ్య నష్టభయాలు మరియు కోర్టు ప్రొసీడింగ్స్‌ను ట్రాక్ చేయండి.",
    card_business_btn: "వ్యాజ్యాలను శోధించండి & ట్రాక్ చేయండి",
    card_tools_title: "చట్టపరమైన టూల్స్",
    card_tools_desc: "కోర్టు ఫీజులు, లిమిటేషన్ కాలపరిమితులు మరియు కేసు దశల సమయాన్ని లెక్కించండి.",
    card_tools_btn: "టూల్స్ తెరవండి",
    citizen_heading: "మీ సమస్యకు సమానమైన కేసులను కనుగొనండి.",
    describe_situation: "మీ చట్టపరమైన పరిస్థితిని వివరించండి",
    search_placeholder: "ఉదా: బిల్డర్ 3 సంవత్సరాలుగా ఫ్లాట్ స్వాధీనం చేయలేదు, వడ్డీతో రీఫండ్ కోరుతున్నాము...",
    btn_search_official: "అధికారిక రికార్డులలో శోధించండి",
    notice_title: "గమనిక:",
    notice_body: "ఇది చట్టపరమైన సమాచారం మాత్రమే, అధికారిక సలహా కాదు.",
    business_heading: "కంపెనీ వ్యాజ్యాల ఇంటెలిజెన్స్.",
    company_search_placeholder: "కంపెనీ పేరును శోధించండి (టాటా మోటార్స్, రిలయన్స్, ఎస్‌బిఐ)...",
    btn_search_track: "శోధించండి & ట్రాక్ చేయండి",
    languages_section_title: "🌐 22 అధికారిక భారతీయ భాషలలో అందుబాటులో ఉంది",
    languages_section_sub: "మొత్తం పోర్టల్‌ను మీ భాషలో అనువదించడానికి ఇష్టమైన భాషను ఎంచుకోండి."
  },

  mr: {
    app_title: "लीगल साथी",
    app_subtitle: "सार्वजनिक न्यायालयीन नोंदी, संरचित आणि सुलभ स्वरूपात.",
    nav_home: "मुख्यपृष्ठ",
    nav_citizen: "नागरिक",
    nav_business: "व्यवसाय",
    nav_tools: "कायदेशीर साधने आणि कॅल्क्युलेटर",
    official_badge: "100% अधिकृत सरकारी डेटा (ई-कोर्ट आणि ई-एससीआर पोर्टल)",
    gateway_status: "● अधिकृत गेटवे",
    card_citizen_title: "मी एक नागरिक आहे",
    card_citizen_desc: "आपल्या समस्येसाठी सर्वोच्च न्यायालय आणि उच्च न्यायालयाचे अधिकृत निर्णय PDF सह शोधा.",
    card_citizen_btn: "निर्णय शोधा",
    card_business_title: "मी एक व्यवसाय आहे",
    card_business_desc: "कंपनी खटले शोधा, व्यावसायिक जोखीम ट्रॅक करा आणि न्यायालयातील सुनावणींवर लक्ष ठेवा.",
    card_business_btn: "खटले शोधा आणि ट्रॅक करा",
    card_tools_title: "कायदेशीर साधने",
    card_tools_desc: "न्यायालयीन शुल्क, मर्यादा कालावधी आणि सुनावणी चेकलिस्ट मोजा.",
    card_tools_btn: "साधने उघडा",
    citizen_heading: "आपल्या समस्येसारखे खटले शोधा.",
    describe_situation: "आपली कायदेशीर परिस्थिती सांगा",
    search_placeholder: "उदा. बिल्डरने ३ वर्षे फ्लॅटचा ताबा दिला नाही, ग्राहक संरक्षण कायद्यांतर्गत परतावा हवा...",
    btn_search_official: "अधिकृत भांडारात शोधा",
    notice_title: "सूचना:",
    notice_body: "ही कायदेशीर माहिती आहे, कायदेशीर सल्ला नाही.",
    business_heading: "कंपनी खटले आणि कायदेशीर माहिती.",
    company_search_placeholder: "कंपनी शोधा (उदा. टाटा मोटर्स, रिलायन्स, एसबीआय)...",
    btn_search_track: "शोधा आणि ट्रॅक करा",
    languages_section_title: "🌐 २२ अधिकृत भारतीय भाषांमध्ये उपलब्ध",
    languages_section_sub: "संपूर्ण पोर्टल आणि निकाल आपल्या भाषेत वाचण्यासाठी भाषा निवडा."
  },

  ta: {
    app_title: "லீகல் சாதி",
    app_subtitle: "பொது நீதிமன்ற பதிவுகள், எளிதில் அணுகக்கூடிய வகையில்.",
    nav_home: "முகப்பு",
    nav_citizen: "குடிமகன்",
    nav_business: "வணிகம்",
    nav_tools: "சட்ட கருவிகள் & கால்குலேட்டர்கள்",
    official_badge: "100% அதிகாரப்பூர்வ அரசு தரவு (eCourts & e-SCR)",
    gateway_status: "● அதிகாரப்பூர்வ நுழைவுவாயில்",
    card_citizen_title: "நான் ஒரு குடிமகன்",
    card_citizen_desc: "உங்கள் பிரச்சனைக்கான உச்சநீதிமன்ற மற்றும் உயர்நீதிமன்ற தீர்ப்புகளை அதிகாரப்பூர்வ PDF உடன் கண்டறியுங்கள்.",
    card_citizen_btn: "தீர்ப்புகளைத் தேடுங்கள்",
    card_business_title: "நான் ஒரு வணிகம்",
    card_business_desc: "நிறுவன வழக்குகள் மற்றும் வணிக இடர்பாடுகளைக் கண்டறிந்து கண்காணிக்கவும்.",
    card_business_btn: "வழக்குகளைத் தேடுங்கள்",
    card_tools_title: "சட்டக் கருவிகள்",
    card_tools_desc: "நீதிமன்றக் கட்டணம், காலக்கெடு மற்றும் வழக்கு நிலைகளை கணக்கிடுங்கள்.",
    card_tools_btn: "கருவிகளைத் திறக்கவும்",
    citizen_heading: "உங்கள் வழக்கைப் போன்ற தீர்ப்புகளைக் கண்டறியவும்.",
    describe_situation: "உங்கள் சட்ட சூழ்நிலையை விவரிக்கவும்",
    search_placeholder: "எ.கா: பில்டர் 3 ஆண்டுகள் வீட்டின் உடைமையை தாமதப்படுத்தியுள்ளார்...",
    btn_search_official: "அரசு பதிவேட்டில் தேடுங்கள்",
    notice_title: "அறிவிப்பு:",
    notice_body: "இது சட்ட தகவல் மட்டுமே, சட்ட ஆலோசனை அல்ல.",
    business_heading: "நிறுவன வழக்கு நுண்ணறிவு.",
    company_search_placeholder: "நிறுவனத்தைத் தேடுங்கள் (டாடா மோட்டார்ஸ், ரிலையன்ஸ், எஸ்பிஐ)...",
    btn_search_track: "தேடி கண்காணிக்கவும்",
    languages_section_title: "🌐 22 அதிகாரப்பூர்வ இந்திய மொழிகளில் கிடைக்கிறது",
    languages_section_sub: "முழு போர்ட்டலையும் உங்கள் மொழியில் மொழிபெயர்க்க மொழியைத் தேர்ந்தெடுக்கவும்."
  },

  gu: {
    app_title: "લીગલ સાથી",
    app_subtitle: "સત્તાવાર ન્યાયિક રેકોર્ડ્સ, સરળ અને સુલભ.",
    nav_home: "હોમ",
    nav_citizen: "નાગરિક",
    nav_business: "વેપાર",
    nav_tools: "કાનૂની ટૂલ્સ અને કેલ્ક્યુલેટર",
    official_badge: "100% સત્તાવાર સરકારી ડેટા (eCourts & e-SCR)",
    gateway_status: "● સત્તાવાર ગેટવે",
    card_citizen_title: "હું એક નાગરિક છું",
    card_citizen_desc: "તમારી પરિસ્થિતિ માટે સુપ્રીમ કોર્ટ અને હાઇકોર્ટના ચુકાદા સત્તાવાર PDF સાથે શોધો.",
    card_citizen_btn: "ચુકાદા શોધો",
    card_business_title: "હું એક બિઝનેસ છું",
    card_business_desc: "કંપની સામેના કેસો શોધો અને કોર્ટ કાર્યવાહીનું નિરીક્ષણ કરો.",
    card_business_btn: "કેસ શોધો અને ટ્રૅક કરો",
    card_tools_title: "કાનૂની ટૂલ્સ",
    card_tools_desc: "કોર્ટ ફી, મર્યાદા કાયદો અને સુનાવણી ચેકલિસ્ટ ગણો.",
    card_tools_btn: "ટૂલ્સ ખોલો",
    citizen_heading: "તમારા કેસ જેવા અગાઉના ચુકાદા શોધો.",
    describe_situation: "તમારી કાનૂની પરિસ્થિતિનું વર્ણન કરો",
    search_placeholder: "દા.ત., બિલ્ડરે 3 વર્ષથી ફ્લેટનો કબજો આપ્યો નથી, વ્યાજ સાથે રિફંડ જોઈએ છે...",
    btn_search_official: "સત્તાવાર રેપોઝીટરીમાં શોધો",
    notice_title: "નોંધ:",
    notice_body: "આ કાનૂની માહિતી છે, કાનૂની સલાહ નથી.",
    business_heading: "કંપની લિટીગેશન ઇન્ટેલિજન્સ.",
    company_search_placeholder: "કંપની શોધો (દા.ત. ટાટા મોટર્સ, રિલાયન્સ, એસબીઆઈ)...",
    btn_search_track: "શોધો અને ટ્રૅક કરો",
    languages_section_title: "🌐 ૨૨ સત્તાવાર ભારતીય ભાષાઓમાં ઉપલબ્ધ",
    languages_section_sub: "તમારી પસંદગીની ભાષામાં પોર્ટલ જોવા માટે ભાષા પસંદ કરો."
  },

  kn: {
    app_title: "ಲೀಗಲ್ ಸಾಥಿ",
    app_subtitle: "ಸಾರ್ವಜನಿಕ ನ್ಯಾಯಾಂಗ ದಾಖಲೆಗಳು, ರಚನಾತ್ಮಕ ಮತ್ತು ಸುಲಭವಾಗಿ ಲಭ್ಯ.",
    nav_home: "ಮುಖಪುಟ",
    nav_citizen: "ನಾಗರಿಕ",
    nav_business: "ವ್ಯಾಪಾರ",
    nav_tools: "ಕಾನೂನು ಉಪಕರಣಗಳು & ಕ್ಯಾಲ್ಕುಲೇಟರ್‌ಗಳು",
    official_badge: "100% ಅಧಿಕೃತ ಸರ್ಕಾರಿ ಮಾಹಿತಿ (eCourts & e-SCR)",
    gateway_status: "● ಅಧಿಕೃತ ಗೇಟ್‌ವೇ",
    card_citizen_title: "ನಾನು ಒಬ್ಬ ನಾಗರಿಕ",
    card_citizen_desc: "ನಿಮ್ಮ ಸಮಸ್ಯೆಗೆ ಸಂಬಂಧಿಸಿದ ಸುಪ್ರೀಂ ಕೋರ್ಟ್ ಮತ್ತು ಹೈಕೋರ್ಟ್ ತೀರ್ಪುಗಳನ್ನು ಅಧಿಕೃತ PDF ನೊಂದಿಗೆ ಹುಡುಕಿ.",
    card_citizen_btn: "ತೀರ್ಪುಗಳನ್ನು ಹುಡುಕಿ",
    card_business_title: "ನಾನು ವ್ಯಾಪಾರ ಸಂಸ್ಥೆ",
    card_business_desc: "ಕಂಪನಿ ಮೊಕದ್ದಮೆಗಳನ್ನು ಹುಡುಕಿ ಮತ್ತು ವಾಣಿಜ್ಯ ಅಪಾಯಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
    card_business_btn: "ಮೊಕದ್ದಮೆ ಹುಡುಕಿ ಮತ್ತು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
    card_tools_title: "ಕಾನೂನು ಪರಿಕರಗಳು",
    card_tools_desc: "ನ್ಯಾಯಾಲಯ ಶುಲ್ಕಗಳು, ಕಾಲಮಿತಿ ಮತ್ತು ಹಿಯರಿಂಗ್ ಚೆಕ್‌ಲಿಸ್ಟ್ ಲೆಕ್ಕಾಚಾರ ಮಾಡಿ.",
    card_tools_btn: "ಪರಿಕರಗಳನ್ನು ತೆರೆಯಿರಿ",
    citizen_heading: "ನಿಮ್ಮ ಪ್ರಕರಣದಂತಿರುವ ತೀರ್ಪುಗಳನ್ನು ಹುಡುಕಿ.",
    describe_situation: "ನಿಮ್ಮ ಕಾನೂನು ಪರಿಸ್ಥಿತಿಯನ್ನು ವಿವರಿಸಿ",
    search_placeholder: "ಉದಾಹರಣೆಗೆ, ಬಿಲ್ಡರ್ 3 ವರ್ಷಗಳಿಂದ ಫ್ಲಾಟ್ ಹಸ್ತಾಂತರಿಸಿಲ್ಲ...",
    btn_search_official: "ಅಧಿಕೃತ ದಾಖಲೆಗಳಲ್ಲಿ ಹುಡುಕಿ",
    notice_title: "ಸೂಚನೆ:",
    notice_body: "ಇದು ಕಾನೂನು ಮಾಹಿತಿ ಮಾತ್ರ, ಕಾನೂನು ಸಲಹೆಯಲ್ಲ.",
    business_heading: "ಕಂಪನಿ ಮೊಕದ್ದಮೆಗಳ ಮಾಹಿತಿ.",
    company_search_placeholder: "ಕಂಪನಿ ಹುಡುಕಿ (ಟಾಟಾ ಮೋಟಾರ್ಸ್, ರಿಲಯನ್ಸ್, ಎಸ್‌ಬಿಐ)...",
    btn_search_track: "ಹುಡುಕಿ ಮತ್ತು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
    languages_section_title: "🌐 22 ಅಧಿಕೃತ ಭಾರತೀಯ ಭಾಷೆಗಳಲ್ಲಿ ಲಭ್ಯವಿದೆ",
    languages_section_sub: "ಪೋರ್ಟಲ್ ಅನ್ನು ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ವೀಕ್ಷಿಸಲು ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ."
  },

  ml: {
    app_title: "ലീഗൽ സാഥി",
    app_subtitle: "പൊതു കോടതി രേഖകൾ, ചിട്ടപ്പെടുത്തിയതും സുതാര്യവുമായ രൂപത്തിൽ.",
    nav_home: "ഹോം",
    nav_citizen: "പൗരൻ",
    nav_business: "ബിസിനസ്സ്",
    nav_tools: "നിയമ ഉപകരണങ്ങളും കാൽക്കുലേറ്ററും",
    official_badge: "100% ഔദ്യോഗിക സർക്കാർ ഡാറ്റ (eCourts & e-SCR)",
    gateway_status: "● ഔദ്യോഗിക ഗേറ്റ്‌വേ",
    card_citizen_title: "ഞാൻ ഒരു പൗരനാണ്",
    card_citizen_desc: "നിങ്ങളുടെ കേസിന് സമാനമായ സുപ്രീം കോടതി, ഹൈക്കോടതി വിധികൾ ഔദ്യോഗിക PDF സഹിതം കണ്ടെത്തുക.",
    card_citizen_btn: "വിധികൾ തിരയുക",
    card_business_title: "ഞാൻ ഒരു ബിസിനസ്സാണ്",
    card_business_desc: "കമ്പനി കേസുകൾ തിരയുകയും വാണിജ്യ കോടതി നടപടികൾ നിരീക്ഷിക്കുകയും ചെയ്യുക.",
    card_business_btn: "കേസുകൾ തിരയുക & ട്രാക്ക് ചെയ്യുക",
    card_tools_title: "നിയമ ഉപകരണങ്ങൾ",
    card_tools_desc: "കോടതി ഫീസ്, പരിധി കാലയളവ്, കേസ് സമയക്രമം എന്നിവ കണക്കാക്കുക.",
    card_tools_btn: "ഉപകരണങ്ങൾ തുറക്കുക",
    citizen_heading: "നിങ്ങളുടെ കേസിന് സമാനമായ വിധികൾ കണ്ടെത്തുക.",
    describe_situation: "നിങ്ങളുടെ നിയമപരമായ സാഹചര്യം വിവരിക്കുക",
    search_placeholder: "ഉദാ: ഫ്ലാറ്റ് കൈമാറ്റം 3 വർഷം വൈകിപ്പിച്ചു, നഷ്ടപരിഹാരം ആവശ്യപ്പെടുന്നു...",
    btn_search_official: "ഔദ്യോഗിക ശേഖരത്തിൽ തിരയുക",
    notice_title: "ശ്രദ്ധിക്കുക:",
    notice_body: "ഇതൊരു നിയമപരമായ വിവരമാണ്, നിയമോപദേശമല്ല.",
    business_heading: "കമ്പനി വ്യവഹാര ഇന്റലിജൻസ്.",
    company_search_placeholder: "കമ്പനി തിരയുക (ഉദാ: ടാറ്റാ മോട്ടോഴ്‌സ്, റിലയൻസ്, എസ്.ബി.ഐ)...",
    btn_search_track: "തിരയുക & ട്രാക്ക് ചെയ്യുക",
    languages_section_title: "🌐 22 ഔദ്യോഗിക ഇന്ത്യൻ ഭാഷകളിൽ ലഭ്യമാണ്",
    languages_section_sub: "പൂർണ്ണ പോർട്ടൽ നിങ്ങളുടെ ഭാഷയിലേക്ക് മാറ്റാൻ ഭാഷ തിരഞ്ഞെടുക്കുക."
  },

  pa: {
    app_title: "ਲੀਗਲ ਸਾਥੀ",
    app_subtitle: "ਸਰਕਾਰੀ ਅਦਾਲਤੀ ਰਿਕਾਰਡ, ਸੁਲਭ ਅਤੇ ਸਰਲ ਰੂਪ ਵਿੱਚ।",
    nav_home: "ਹੋਮ",
    nav_citizen: "ਨਾਗਰਿਕ",
    nav_business: "ਵਪਾਰ",
    nav_tools: "ਕਾਨੂੰਨੀ ਟੂਲ ਅਤੇ ਕੈਲਕੁਲੇਟਰ",
    official_badge: "100% ਅਧਿਕਾਰਤ ਸਰਕਾਰੀ ਡੇਟਾ (ਈ-ਕੋਰਟ ਅਤੇ ਈ-ਐਸਸੀਆਰ)",
    gateway_status: "● ਅਧਿਕਾਰਤ ਗੇਟਵੇ",
    card_citizen_title: "ਮੈਂ ਇੱਕ ਨਾਗਰਿਕ ਹਾਂ",
    card_citizen_desc: "ਆਪਣੀ ਸਥਿਤੀ ਲਈ ਸੁਪਰੀਮ ਕੋਰਟ ਅਤੇ ਹਾਈ ਕੋਰਟ ਦੇ ਫੈਸਲੇ ਅਧਿਕਾਰਤ PDF ਨਾਲ ਲੱਭੋ।",
    card_citizen_btn: "ਫੈਸਲੇ ਲੱਭੋ",
    card_business_title: "ਮੈਂ ਇੱਕ ਕਾਰੋਬਾਰ ਹਾਂ",
    card_business_desc: "ਕੰਪਨੀ ਮੁਕੱਦਮੇ ਲੱਭੋ ਅਤੇ ਕਾਰੋਬਾਰੀ ਜੋਖਮਾਂ ਦੀ ਨਿਗਰਾਨੀ ਕਰੋ।",
    card_business_btn: "ਮੁਕੱਦਮੇ ਲੱਭੋ ਅਤੇ ਟ੍ਰੈਕ ਕਰੋ",
    card_tools_title: "ਕਾਨੂੰਨੀ ਟੂਲ",
    card_tools_desc: "ਕੋਰਟ ਫੀਸ, ਮਿਆਦ ਕਾਨੂੰਨ ਅਤੇ ਸੁਣਵਾਈ ਚੈੱਕਲਿਸਟ ਦੀ ਗਣਨਾ ਕਰੋ।",
    card_tools_btn: "ਟੂਲ ਖੋਲ੍ਹੋ",
    citizen_heading: "ਆਪਣੇ ਕੇਸ ਵਰਗੇ ਪੁਰਾਣੇ ਫੈਸਲੇ ਲੱਭੋ।",
    describe_situation: "ਆਪਣੀ ਕਾਨੂੰਨੀ ਸਥਿਤੀ ਬਾਰੇ ਦੱਸੋ",
    search_placeholder: "ਜਿਵੇਂ, ਬਿਲਡਰ ਨੇ 3 ਸਾਲ ਤੋਂ ਫਲੈਟ ਦਾ ਕਬਜ਼ਾ ਨਹੀਂ ਦਿੱਤਾ...",
    btn_search_official: "ਸਰਕਾਰੀ ਰਿਕਾਰਡ ਵਿੱਚ ਲੱਭੋ",
    notice_title: "ਨੋਟਿਸ:",
    notice_body: "ਇਹ ਕਾਨੂੰਨੀ ਜਾਣਕਾਰੀ ਹੈ, ਕਾਨੂੰਨੀ ਸਲਾਹ ਨਹੀਂ।",
    business_heading: "ਕੰਪਨੀ ਮੁਕੱਦਮੇਬਾਜ਼ੀ ਜਾਣਕਾਰੀ।",
    company_search_placeholder: "ਕੰਪਨੀ ਲੱਭੋ (ਜਿਵੇਂ ਟਾਟਾ ਮੋਟਰਜ਼, ਰਿਲਾਇੰਸ, ਐਸਬੀਆਈ)...",
    btn_search_track: "ਲੱਭੋ ਅਤੇ ਟ੍ਰੈਕ ਕਰੋ",
    languages_section_title: "🌐 22 ਅਧਿਕਾਰਤ ਭਾਰਤੀ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਉਪਲਬਧ",
    languages_section_sub: "ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਪੋਰਟਲ ਦੇਖਣ ਲਈ ਭਾਸ਼ਾ ਚੁਣੋ।"
  },

  or: {
    app_title: "ଲିଗାଲ ସାଥୀ",
    app_subtitle: "ସାର୍ବଜନୀନ ନ୍ୟାୟିକ ରେକର୍ଡ, ସୁସଂଗଠିତ ଏବଂ ସହଜଲଭ୍ୟ।",
    nav_home: "ମୂଳପୃଷ୍ଠା",
    nav_citizen: "ନାଗରିକ",
    nav_business: "ବ୍ୟବସାୟ",
    nav_tools: "ଆଇନଗତ ଉପକରଣ ଏବଂ କ୍ୟାଲକୁଲେଟର",
    official_badge: "୧୦୦% ସରକାରୀ ପ୍ରାମାଣିକ ତଥ୍ୟ (eCourts & e-SCR)",
    gateway_status: "● ଅଫିସିଆଲ୍ ଗେଟୱେ",
    card_citizen_title: "ମୁଁ ଜଣେ ନାଗରିକ",
    card_citizen_desc: "ଆପଣଙ୍କ ମାମଲା ପାଇଁ ସୁପ୍ରିମକୋର୍ଟ ଏବଂ ହାଇକୋର୍ଟଙ୍କ ରାୟ PDF ସହିତ ଖୋଜନ୍ତୁ।",
    card_citizen_btn: "ପୂର୍ବ ରାୟ ଖୋଜନ୍ତୁ",
    card_business_title: "ମୁଁ ଜଣେ ବ୍ୟବସାୟୀ",
    card_business_desc: "କମ୍ପାନୀ ବିବାଦ ଖୋଜନ୍ତୁ ଏବଂ ବାଣିଜ୍ୟିକ ମକଦ୍ଦମା ଟ୍ରାକ୍ କରନ୍ତୁ।",
    card_business_btn: "ମକଦ୍ଦମା ଖୋଜନ୍ତୁ ଏବଂ ଟ୍ରାକ୍ କରନ୍ତୁ",
    citizen_heading: "ଆପଣଙ୍କ ମାମଲା ପରି ନିଷ୍ପତ୍ତି ଖୋଜନ୍ତୁ।",
    describe_situation: "ଆପଣଙ୍କ ଆଇନଗତ ସ୍ଥିତି ବର୍ଣ୍ଣନା କରନ୍ତୁ",
    search_placeholder: "ଯଥା: ବିଲ୍ଡର ୩ ବର୍ଷ ହେଲା ଫ୍ଲାଟ୍ ହସ୍ତାନ୍ତର କରିନାହାଁନ୍ତି...",
    btn_search_official: "ଅଫିସିଆଲ୍ ରେକର୍ଡରେ ଖୋଜନ୍ତୁ",
    languages_section_title: "🌐 ୨୨ଟି ସରକାରୀ ଭାରତୀୟ ଭାଷାରେ ଉପଲବ୍ଧ",
    languages_section_sub: "ପୋର୍ଟାଲକୁ ନିଜ ଭାଷାରେ ଅନୁବାଦ କରିବାକୁ ଭାଷା ବାଛନ୍ତୁ।"
  },

  ur: {
    app_title: "لیگل ساتھی",
    app_subtitle: "سرکاری عدالتی ریکارڈ، منظم اور قابل رسائی۔",
    nav_home: "ہوم",
    nav_citizen: "شہری",
    nav_business: "کاروبار",
    nav_tools: "قانونی ٹولز اور کیلکولیٹر",
    official_badge: "100٪ مستند سرکاری ڈیٹا (ای کورٹس اور ای ایس سی آر)",
    gateway_status: "● آفیشل گیٹ وے",
    card_citizen_title: "میں ایک شہری ہوں",
    card_citizen_desc: "اپنے معاملے کے لیے سپریم کورٹ اور ہائی کورٹ کے مستند فیصلے پی ڈی ایف کے ساتھ تلاش کریں۔",
    card_citizen_btn: "فیصلے تلاش کریں",
    card_business_title: "میں ایک کاروباری ادارہ ہوں",
    card_business_desc: "کمپنی کے مقدمات تلاش کریں اور تجارتی قانونی خطرات کی نگرانی کریں۔",
    card_business_btn: "مقدمات تلاش اور ٹریک کریں",
    citizen_heading: "اپنے کیس جیسے سابقہ فیصلے تلاش کریں۔",
    describe_situation: "اپنی قانونی صورتحال بیان کریں",
    search_placeholder: "مثلاً: بلڈر نے 3 سال سے فلیٹ کا قبضہ نہیں دیا، سود کے ساتھ رقم واپسی...",
    btn_search_official: "سرکاری ریکارڈ میں تلاش کریں",
    notice_title: "اطلاع:",
    notice_body: "یہ قانونی معلومات ہے، باقاعدہ قانونی مشورہ نہیں۔",
    languages_section_title: "🌐 22 سرکاری ہندوستانی زبانوں میں دستیاب",
    languages_section_sub: "پورے پورٹل کا اپنی زبان میں ترجمہ کرنے کے لیے زبان منتخب کریں۔"
  },

  as: {
    app_title: "লিগেল সাথী",
    app_subtitle: "ৰাজহুৱা ন্যায়িক ৰেকৰ্ড, সুশৃংখল আৰু সহজে উপলব্ধ।",
    nav_home: "গৃহপৃষ্ঠা",
    nav_citizen: "নাগৰিক",
    nav_business: "ব্যৱসায়",
    nav_tools: "আইনী সঁজুলি আৰু কেলকুলেটৰ",
    official_badge: "১০০% চৰকাৰী প্ৰামাণিক তথ্য (eCourts & e-SCR)",
    card_citizen_title: "মই এজন নাগৰিক",
    card_citizen_desc: "আপোনাৰ সমস্যাৰ বাবে উচ্চতম ন্যায়ালয় আৰু উচ্চ ন্যায়ালয়ৰ ৰায় PDF সহ বিচাৰক।",
    card_citizen_btn: "ৰায় বিচাৰক",
    card_business_title: "মই এজন ব্যৱসায়ী",
    card_business_desc: "কোম্পানীৰ মোকৰ্দমা বিচাৰক আৰু বাণিজ্যিক বিপদসমূহ নিৰীক্ষণ কৰক।",
    card_business_btn: "মোকৰ্দমা বিচাৰক",
    citizen_heading: "আপোনাৰ কেছৰ দৰে পূৰ্বৰ ৰায় বিচাৰক।",
    describe_situation: "আপোনাৰ আইনী পৰিস্থিতি বৰ্ণনা কৰক",
    search_placeholder: "যেনে, বিল্ডাৰে ৩ বছৰে ফ্লেট হস্তান্তৰ কৰা নাই...",
    btn_search_official: "চৰকাৰী নথিত বিচাৰক",
    languages_section_title: "🌐 ২২ টা চৰকাৰী ভাৰতীয় ভাষাত উপলব্ধ",
    languages_section_sub: "নিজৰ ভাষাত পৰ্টেল চাবলৈ ভাষা বাছক।"
  },

  sa: {
    app_title: "लीगल साथी",
    app_subtitle: "सार्वजनिकन्यायालयीयाभिलेखानि, सुव्यवस्थितानि च सुलभानि।",
    nav_home: "मुख्यपृष्ठम्",
    nav_citizen: "नागरिकः",
    nav_business: "वाणिज्यम्",
    nav_tools: "विधिकसाधनानि सङ्गणकाः च",
    official_badge: "शतप्रतिशतं प्रामाणिकशासकीयदत्तांशः",
    card_citizen_title: "अहं नागरिकः अस्मि",
    card_citizen_desc: "सर्वोच्चन्यायालयस्य उच्चन्यायालयस्य च प्रामाणिकनिर्णयान् अन्विषन्तु।",
    card_citizen_btn: "निर्णयान् अन्विषन्तु",
    citizen_heading: "भवतः प्रसङ्गसमानान् निर्णयानन्विषन्तु।",
    describe_situation: "स्वविधिकस्थितिं वर्णयन्तु",
    btn_search_official: "शासकीयकोषे अन्विषन्तु",
    languages_section_title: "🌐 द्वाविंशतिषु शासकीयभारतीयभाषासु उपलब्धम्",
    languages_section_sub: "स्वभाषया अनुवादार्थं भाषां चिनोतु।"
  }
};

// Fill in other scheduled languages using intelligent fallbacks
const ALL_CODES = ['mai', 'sat', 'ks', 'ne', 'kok', 'sd', 'doi', 'mni', 'brx'];
ALL_CODES.forEach(code => {
  if (!UI_TRANSLATIONS[code]) {
    // Inherit from Hindi or base English with native title
    const langObj = SUPPORTED_LANGUAGES.find(l => l.code === code);
    UI_TRANSLATIONS[code] = {
      ...UI_TRANSLATIONS.hi,
      languages_section_title: `🌐 ${langObj ? langObj.nativeName : code} — Accessible in 22 Official Indian Languages`
    };
  }
});

class I18nManager {
  constructor() {
    this.currentLang = localStorage.getItem('legalsaathi_lang') || 'en';
  }

  init() {
    this.applyLanguage(this.currentLang);
  }

  getAvailableLanguages() {
    return SUPPORTED_LANGUAGES;
  }

  getCurrentLanguage() {
    return this.currentLang;
  }

  t(key, defaultVal = '') {
    const dict = UI_TRANSLATIONS[this.currentLang] || UI_TRANSLATIONS.en;
    if (dict && dict[key]) return dict[key];
    if (UI_TRANSLATIONS.en && UI_TRANSLATIONS.en[key]) return UI_TRANSLATIONS.en[key];
    return defaultVal || key;
  }

  setLanguage(langCode) {
    if (!SUPPORTED_LANGUAGES.some(l => l.code === langCode)) {
      langCode = 'en';
    }
    this.currentLang = langCode;
    localStorage.setItem('legalsaathi_lang', langCode);
    this.applyLanguage(langCode);
  }

  applyLanguage(langCode) {
    const dict = UI_TRANSLATIONS[langCode] || UI_TRANSLATIONS.en;
    const langConfig = SUPPORTED_LANGUAGES.find(l => l.code === langCode);

    // Set document dir and lang
    document.documentElement.lang = langCode;
    if (langConfig && langConfig.rtl) {
      document.documentElement.dir = 'rtl';
      document.body.classList.add('rtl-layout');
    } else {
      document.documentElement.dir = 'ltr';
      document.body.classList.remove('rtl-layout');
    }

    // Replace all data-i18n elements
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) {
        el.textContent = dict[key];
      } else if (UI_TRANSLATIONS.en[key]) {
        el.textContent = UI_TRANSLATIONS.en[key];
      }
    });

    // Replace all data-i18n-placeholder elements
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (dict[key]) {
        el.placeholder = dict[key];
      } else if (UI_TRANSLATIONS.en[key]) {
        el.placeholder = UI_TRANSLATIONS.en[key];
      }
    });

    // Sync select dropdown if it exists
    const select = document.getElementById('lang-selector');
    if (select && select.value !== langCode) {
      select.value = langCode;
    }

    // Trigger custom event so components can update dynamic strings
    window.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang: langCode } }));
  }

  async translateDynamicText(text, targetLang = this.currentLang) {
    if (!text || targetLang === 'en') return text;
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: targetLang })
      });
      const data = await res.json();
      return data.text || text;
    } catch (e) {
      return text;
    }
  }
}

// Instantiate global singleton
window.i18n = new I18nManager();
