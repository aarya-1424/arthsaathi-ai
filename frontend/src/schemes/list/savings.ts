/**
 * Government-backed savings schemes. Checked on indiapost.gov.in and rbi.org.in on 6 Dec 2026.
 * Left out on purpose: Mahila Samman Savings Certificate (closed to new accounts on 31 Mar 2025)
 * and Sovereign Gold Bond (no new issue since Feb 2024).
 * Interest rates are never written here: the government sets them every quarter.
 */
import type { Scheme } from "../types";

const POST_OFFICE = "https://www.indiapost.gov.in/banking-services/savings";
const RATE = { en: "The interest rate is set by the government every quarter.", hi: "ब्याज की दर सरकार हर 3 महीने में तय करती है।" };
const visit = { en: "Go to any post office with your KYC documents (Aadhaar, PAN, photo) and fill the account opening form.", hi: "अपने KYC डॉक्यूमेंट (आधार, PAN, फ़ोटो) लेकर किसी भी पोस्ट ऑफ़िस जाएँ और अकाउंट खोलने का फ़ॉर्म भरें।" };
const ebanking = { en: "Later deposits can also be made online with India Post e-banking, if you have a post office savings account.", hi: "पोस्ट ऑफ़िस सेविंग अकाउंट हो तो आगे के पैसे India Post ई-बैंकिंग से ऑनलाइन भी जमा कर सकते हैं।" };
const resident = { en: "You are a resident Indian citizen.", hi: "आप भारत में रहने वाले भारतीय नागरिक हैं।" };

export const SAVINGS: Scheme[] = [
  {
    id: "ppf",
    name: { en: "Public Provident Fund (PPF)", hi: "पब्लिक प्रोविडेंट फंड (PPF)" },
    category: "savings",
    short: { en: "A 15-year savings account. Interest is tax-free and deposits get a tax deduction under 80C.", hi: "15 साल का सेविंग अकाउंट। ब्याज पर टैक्स नहीं लगता और जमा पैसे पर 80C में टैक्स छूट मिलती है।" },
    benefit: { en: `${RATE.en} Interest is tax-free and deposits count for Section 80C. You can take a loan of up to 25% of the balance from year 2 to year 5, and withdraw up to 50% after 5 years.`, hi: `${RATE.hi} ब्याज टैक्स-फ़्री है और जमा पैसा सेक्शन 80C में गिना जाता है। दूसरे से पाँचवें साल तक बैलेंस का 25% तक लोन ले सकते हैं, और 5 साल बाद 50% तक निकाल सकते हैं।` },
    cost: { en: "₹500 to ₹1,50,000 a year. Matures after 15 full financial years, and can be extended 5 years at a time. Early closure only after 5 years, for serious illness, higher studies or moving abroad.", hi: "साल में ₹500 से ₹1,50,000 तक। 15 पूरे फ़ाइनेंशियल साल बाद पैसा मिलता है, और 5-5 साल के लिए बढ़ा सकते हैं। समय से पहले बंद सिर्फ़ 5 साल बाद, गंभीर बीमारी, आगे की पढ़ाई या विदेश जाने पर।" },
    apply: [visit, { en: "Make the first deposit of at least ₹500.", hi: "पहली बार कम से कम ₹500 जमा करें।" }, ebanking],
    url: POST_OFFICE,
    rules: { checks: [resident, { en: "You don't already have a PPF account (one per person).", hi: "आपका पहले से कोई PPF अकाउंट नहीं है (एक इंसान का एक ही)।" }] },
  },
  {
    id: "sukanya_samriddhi",
    name: { en: "Sukanya Samriddhi Yojana", hi: "सुकन्या समृद्धि योजना" },
    category: "savings",
    short: { en: "A savings account for a daughter under 10, with tax-free interest and an 80C tax deduction.", hi: "10 साल से छोटी बेटी के लिए सेविंग अकाउंट। ब्याज टैक्स-फ़्री और 80C में टैक्स छूट।" },
    benefit: { en: `${RATE.en} Interest is tax-free and deposits count for Section 80C. Up to 50% can be taken out for her studies once she turns 18 or passes Class 10.`, hi: `${RATE.hi} ब्याज टैक्स-फ़्री है और जमा पैसा सेक्शन 80C में गिना जाता है। बेटी के 18 साल की होने या 10वीं पास करने पर पढ़ाई के लिए 50% तक निकाल सकते हैं।` },
    cost: { en: "₹250 to ₹1,50,000 a year, paid for 15 years. The account matures 21 years after it is opened.", hi: "साल में ₹250 से ₹1,50,000 तक, 15 साल तक जमा करना है। अकाउंट खुलने के 21 साल बाद पूरा पैसा मिलता है।" },
    apply: [{ en: "A parent or guardian goes to a post office or bank with the girl's birth certificate and their own KYC documents.", hi: "माता-पिता या गार्डियन, बेटी का बर्थ सर्टिफ़िकेट और अपने KYC डॉक्यूमेंट लेकर पोस्ट ऑफ़िस या बैंक जाएँ।" }, { en: "Fill the form and deposit at least ₹250.", hi: "फ़ॉर्म भरें और कम से कम ₹250 जमा करें।" }],
    url: POST_OFFICE,
    rules: { checks: [{ en: "You have a daughter under 10.", hi: "आपकी 10 साल से छोटी बेटी है।" }, { en: "Your family doesn't already have this account for two girls (twins and triplets are an exception).", hi: "परिवार में पहले से दो बेटियों के ये अकाउंट नहीं हैं (जुड़वाँ बच्चों के लिए छूट है)।" }] },
  },
  {
    id: "scss",
    name: { en: "Senior Citizens Savings Scheme (SCSS)", hi: "सीनियर सिटिज़न सेविंग्स स्कीम (SCSS)" },
    category: "savings",
    short: { en: "A one-time deposit for people aged 60 and above that pays interest every 3 months for 5 years.", hi: "60 साल या उससे ज़्यादा उम्र वालों के लिए एक बार की जमा, जिस पर 5 साल तक हर 3 महीने ब्याज मिलता है।" },
    benefit: { en: `${RATE.en} Interest is paid every quarter into your savings account. The deposit counts for Section 80C; the interest is taxable.`, hi: `${RATE.hi} ब्याज हर 3 महीने आपके सेविंग अकाउंट में आता है। जमा पैसा सेक्शन 80C में गिना जाता है; ब्याज पर टैक्स लगता है।` },
    cost: { en: "One deposit of ₹1,000 to ₹30 lakh. Lock-in of 5 years, which can be extended 3 years at a time. A charge applies for early closure.", hi: "एक बार में ₹1,000 से ₹30 लाख तक। 5 साल के लिए जमा, जिसे 3-3 साल बढ़ा सकते हैं। पहले बंद करने पर चार्ज लगता है।" },
    apply: [{ en: "Go to a post office or bank with KYC documents and age proof (retirement papers too, if you are under 60).", hi: "KYC डॉक्यूमेंट और उम्र का प्रूफ़ लेकर पोस्ट ऑफ़िस या बैंक जाएँ (60 से कम हैं तो रिटायरमेंट के कागज़ भी)।" }, { en: "Make the single deposit and link a savings account for the interest.", hi: "एक बार पैसा जमा करें और ब्याज के लिए सेविंग अकाउंट जोड़ें।" }],
    url: POST_OFFICE,
    rules: { ageMin: 55, checks: [{ en: "You are 60 or older. From 55, only if you retired and open it within 3 months of getting retirement money (from 50 for retired defence staff).", hi: "आप 60 या उससे ज़्यादा के हैं। 55 से सिर्फ़ तब, जब आप रिटायर हुए हों और रिटायरमेंट का पैसा मिलने के 3 महीने के अंदर खोलें (रिटायर्ड डिफ़ेंस स्टाफ़ के लिए 50 से)।" }] },
  },
  {
    id: "nsc",
    name: { en: "National Savings Certificate (NSC)", hi: "नेशनल सेविंग्स सर्टिफ़िकेट (NSC)" },
    category: "savings",
    short: { en: "A 5-year fixed savings certificate. The deposit gets an 80C tax deduction; interest is paid at the end.", hi: "5 साल का फ़िक्स्ड सेविंग सर्टिफ़िकेट। जमा पैसे पर 80C में छूट; ब्याज आखिर में मिलता है।" },
    benefit: { en: `${RATE.en} The rate is fixed on the day you buy. The deposit counts for Section 80C, and the certificate can be used as security for a loan.`, hi: `${RATE.hi} खरीदने के दिन की दर पूरे समय रहती है। जमा पैसा सेक्शन 80C में गिना जाता है, और सर्टिफ़िकेट पर लोन भी मिल सकता है।` },
    cost: { en: "From ₹1,000, no upper limit. Locked for 5 years, except in a few cases like death.", hi: "₹1,000 से, कोई ऊपरी लिमिट नहीं। 5 साल के लिए लॉक, सिर्फ़ मौत जैसे कुछ मामलों में पहले मिलता है।" },
    apply: [visit, { en: "Pay at least ₹1,000. You can also buy it online with India Post e-banking.", hi: "कम से कम ₹1,000 जमा करें। India Post ई-बैंकिंग से ऑनलाइन भी खरीद सकते हैं।" }],
    url: POST_OFFICE,
    rules: { checks: [resident] },
  },
  {
    id: "kvp",
    name: { en: "Kisan Vikas Patra (KVP)", hi: "किसान विकास पत्र (KVP)" },
    category: "savings",
    short: { en: "A certificate that doubles a one-time deposit over a fixed time. Open to everyone, not only farmers.", hi: "एक बार जमा किया पैसा तय समय में डबल करने वाला सर्टिफ़िकेट। सबके लिए है, सिर्फ़ किसानों के लिए नहीं।" },
    benefit: { en: "Your money doubles at maturity. How long it takes depends on the rate the government sets each quarter, fixed on the day you buy. It can be used as security for a loan.", hi: "आखिर में पैसा डबल हो जाता है। कितना समय लगेगा, ये सरकार की हर 3 महीने वाली दर पर टिका है, जो खरीदने के दिन तय हो जाती है। इस पर लोन भी मिल सकता है।" },
    cost: { en: "From ₹1,000, no upper limit. Can usually be cashed only after 2 years 6 months.", hi: "₹1,000 से, कोई ऊपरी लिमिट नहीं। आमतौर पर 2 साल 6 महीने बाद ही कैश करा सकते हैं।" },
    apply: [visit, { en: "Pay at least ₹1,000. You can also buy it online with India Post e-banking.", hi: "कम से कम ₹1,000 जमा करें। India Post ई-बैंकिंग से ऑनलाइन भी खरीद सकते हैं।" }],
    url: POST_OFFICE,
    rules: { checks: [resident] },
  },
  {
    id: "po_mis",
    name: { en: "Post Office Monthly Income Scheme (MIS)", hi: "पोस्ट ऑफ़िस मंथली इनकम स्कीम (MIS)" },
    category: "savings",
    short: { en: "A one-time deposit for 5 years that pays you interest every month.", hi: "5 साल के लिए एक बार की जमा, जिस पर हर महीने ब्याज मिलता है।" },
    benefit: { en: `${RATE.en} Interest is paid every month into your post office or bank account.`, hi: `${RATE.hi} ब्याज हर महीने आपके पोस्ट ऑफ़िस या बैंक अकाउंट में आता है।` },
    cost: { en: "One deposit of ₹1,000 up to ₹9 lakh (₹15 lakh for a joint account). Locked for 5 years; no closure in the first year, and a charge for closing before 5 years.", hi: "एक बार में ₹1,000 से ₹9 लाख तक (जॉइंट अकाउंट में ₹15 लाख)। 5 साल के लिए; पहले साल बंद नहीं कर सकते, और 5 साल से पहले बंद करने पर चार्ज लगता है।" },
    apply: [visit, { en: "Make the deposit and link a savings account for the monthly interest.", hi: "पैसा जमा करें और हर महीने के ब्याज के लिए सेविंग अकाउंट जोड़ें।" }],
    url: POST_OFFICE,
    rules: { checks: [resident] },
  },
  {
    id: "po_rd",
    name: { en: "Post Office Recurring Deposit (RD)", hi: "पोस्ट ऑफ़िस रेकरिंग डिपॉज़िट (RD)" },
    category: "savings",
    short: { en: "Save a fixed amount every month for 5 years and get it back with interest.", hi: "5 साल तक हर महीने एक तय अमाउंट जमा करें और ब्याज के साथ वापस पाएँ।" },
    benefit: { en: `${RATE.en} After 1 year you can take a loan of up to 50% of what you have saved.`, hi: `${RATE.hi} 1 साल बाद जमा पैसे का 50% तक लोन ले सकते हैं।` },
    cost: { en: "From ₹100 a month, the same amount every month. A small fee for each missed month. Runs 5 years; can be closed after 3 years at a lower rate.", hi: "हर महीने ₹100 से, हर बार उतना ही। हर छूटे महीने पर थोड़ी फ़ीस। 5 साल चलता है; 3 साल बाद कम ब्याज पर बंद कर सकते हैं।" },
    apply: [visit, { en: "Pay the first month's amount (at least ₹100).", hi: "पहले महीने का पैसा जमा करें (कम से कम ₹100)।" }, ebanking],
    url: POST_OFFICE,
    rules: { checks: [resident] },
  },
  {
    id: "po_td",
    name: { en: "Post Office Time Deposit (TD)", hi: "पोस्ट ऑफ़िस टाइम डिपॉज़िट (TD)" },
    category: "savings",
    short: { en: "A post office fixed deposit for 1, 2, 3 or 5 years. The 5-year one gets an 80C tax deduction.", hi: "1, 2, 3 या 5 साल का पोस्ट ऑफ़िस फ़िक्स्ड डिपॉज़िट। 5 साल वाले पर 80C में टैक्स छूट।" },
    benefit: { en: `${RATE.en} Each term has its own rate. The 5-year deposit counts for Section 80C.`, hi: `${RATE.hi} हर अवधि की अपनी दर होती है। 5 साल वाली जमा सेक्शन 80C में गिनी जाती है।` },
    cost: { en: "From ₹1,000, no upper limit. No withdrawal in the first 6 months; the 5-year deposit can't be closed before 4 years.", hi: "₹1,000 से, कोई ऊपरी लिमिट नहीं। पहले 6 महीने पैसा नहीं निकलता; 5 साल वाला 4 साल से पहले बंद नहीं होता।" },
    apply: [visit, { en: "Choose 1, 2, 3 or 5 years and deposit at least ₹1,000.", hi: "1, 2, 3 या 5 साल चुनें और कम से कम ₹1,000 जमा करें।" }],
    url: POST_OFFICE,
    rules: { checks: [resident] },
  },
  {
    id: "floating_rate_bonds",
    name: { en: "RBI Floating Rate Savings Bonds", hi: "RBI फ़्लोटिंग रेट सेविंग्स बॉन्ड" },
    category: "savings",
    short: { en: "A 7-year government bond that pays interest every 6 months.", hi: "7 साल का सरकारी बॉन्ड, जिस पर हर 6 महीने ब्याज मिलता है।" },
    benefit: { en: "Interest is paid on 1 January and 1 July into your bank account. The rate is reset every 6 months (NSC rate + 0.35%). Interest is taxable.", hi: "ब्याज 1 जनवरी और 1 जुलाई को आपके बैंक अकाउंट में आता है। दर हर 6 महीने बदलती है (NSC की दर + 0.35%)। ब्याज पर टैक्स लगता है।" },
    cost: { en: "From ₹1,000, no upper limit. Locked for 7 years; people aged 60 and above can cash it a little earlier.", hi: "₹1,000 से, कोई ऊपरी लिमिट नहीं। 7 साल के लिए लॉक; 60 साल से ज़्यादा उम्र वाले थोड़ा पहले कैश करा सकते हैं।" },
    apply: [{ en: "Apply at a branch of SBI, a nationalised bank or another authorised bank, with KYC and bank details.", hi: "KYC और बैंक डिटेल्स के साथ SBI, किसी सरकारी बैंक या दूसरे अधिकृत बैंक की ब्रांच में अप्लाई करें।" }, { en: "Pay by cheque or bank transfer (cash only up to ₹20,000).", hi: "चेक या बैंक ट्रांसफ़र से पेमेंट करें (कैश सिर्फ़ ₹20,000 तक)।" }],
    url: "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11923&Mode=0",
    rules: { checks: [{ en: "You live in India (not for NRIs).", hi: "आप भारत में रहते हैं (NRI के लिए नहीं)।" }] },
  },
];
