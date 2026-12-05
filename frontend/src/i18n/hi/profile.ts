/** Hindi for this area. Keys are the exact English text passed to t(). */
export const PROFILE: Record<string, string> = {
  // ---------- menu (SignedInApp: NAV labels and the main action) ----------
  "Home": "होम",
  "My Money": "मेरा पैसा",
  "Udhaar": "उधार",
  "Goals": "लक्ष्य",
  "Profile": "प्रोफ़ाइल",
  "Add entry": "एंट्री जोड़ें",

  // ---------- signed-in app: loading, account box, profile page ----------
  "Loading your profile...": "आपकी प्रोफ़ाइल लोड हो रही है...",
  "Waking up the server. The first visit after a break can take up to a minute.":
    "सर्वर चालू हो रहा है। कुछ समय बाद पहली बार खोलने पर एक मिनट तक लग सकता है।",
  "You": "आप",
  "{name}, view profile": "{name}, प्रोफ़ाइल देखें",
  "Leave demo": "डेमो छोड़ें",
  "Sign out": "साइन आउट",
  "Your profile": "आपकी प्रोफ़ाइल",
  "Name": "नाम",
  "Email": "ईमेल",
  "Occupation": "काम",
  "Age range": "उम्र",
  "State": "राज्य",
  "Monthly income": "महीने की आमदनी",
  "Income from": "आमदनी कहाँ से",
  "Monthly expenses": "महीने का खर्च",
  "Monthly savings": "महीने की बचत",
  "Dependents": "आप पर निर्भर लोग",
  "Emergency savings": "इमरजेंसी बचत",
  "Comfort with money": "पैसों की समझ",
  "Not shared": "नहीं बताया",
  "Edit my profile": "प्रोफ़ाइल बदलें",
  "Settings": "सेटिंग्स",
  "Privacy": "प्राइवेसी",
  "Terms": "नियम और शर्तें",
  "Disclaimer": "ज़रूरी सूचना",

  // ---------- setup / edit profile (ProfileWizard) ----------
  "Back to home page": "होम पेज पर वापस",
  "This signs you out. Your account stays, and you can finish this later.":
    "इससे आप साइन आउट हो जाएँगे। आपका अकाउंट बना रहेगा, और आप इसे बाद में पूरा कर सकते हैं।",
  "Let's set up ArthSaathi for you": "चलिए, आपके लिए ArthSaathi तैयार करें",
  "Edit your profile": "अपनी प्रोफ़ाइल बदलें",
  "Step {step} of {total}": "{total} में से कदम {step}",
  "Only you can see these answers. You can change them any time.":
    "ये जवाब सिर्फ़ आप देख सकते हैं। आप इन्हें कभी भी बदल सकते हैं।",

  // steps (STEPS: title and hint)
  "About you": "आपके बारे में",
  "A little about who you are": "आप कौन हैं, थोड़ा सा",
  "Your money": "आपका पैसा",
  "Rough monthly amounts": "महीने का मोटा-मोटा हिसाब",
  "Your goals": "आपके लक्ष्य",
  "What you'd like help with": "आपको किसमें मदद चाहिए",
  "Your comfort with money": "पैसों की आपकी समझ",
  "So we explain things your way": "ताकि हम आपके तरीके से समझाएँ",

  // step 1: about you
  "What should we call you?": "हम आपको किस नाम से बुलाएँ?",
  "What do you do?": "आप क्या करते हैं?",
  "Your age range": "आपकी उम्र",
  "Your state": "आपका राज्य",
  "Helps us find government schemes for you later.": "इससे हम आगे चलकर आपके लिए सरकारी योजनाएँ ढूँढ पाएँगे।",

  // occupations (OCCUPATIONS)
  "Student": "स्टूडेंट",
  "Salaried employee": "नौकरी करते हैं",
  "Self-employed": "अपना काम-धंधा",
  "Homemaker": "घर संभालते हैं",

  // age ranges (AGE_RANGES; number-only ranges stay as they are)
  "Under 18": "18 से कम",
  "55 or above": "55 या उससे ज़्यादा",

  // step 2: your money
  "We use these numbers only to give you advice that fits your life. Rough amounts are fine.":
    "हम इन आँकड़ों का इस्तेमाल सिर्फ़ आपको आपकी ज़िंदगी के हिसाब से सलाह देने के लिए करते हैं। मोटा-मोटा हिसाब काफ़ी है।",
  "We will never ask for your bank password, UPI PIN, OTP or card PIN.":
    "हम आपसे कभी भी बैंक पासवर्ड, UPI PIN, OTP या कार्ड PIN नहीं माँगेंगे।",
  "Monthly income (or pocket money)": "महीने की आमदनी (या जेब खर्च)",
  "Where does it come from?": "यह कहाँ से आती है?",
  "Monthly expenses (approximate)": "महीने का खर्च (लगभग)",
  "How much do you save each month?": "आप हर महीने कितना बचाते हैं?",
  "Loan EMIs each month": "हर महीने की लोन EMI",
  "People who depend on you financially": "कितने लोग पैसों के लिए आप पर निर्भर हैं",
  "Savings kept aside for emergencies": "इमरजेंसी के लिए अलग रखी बचत",
  "Your expenses, savings and EMIs add up to more than your income. That's okay. You can adjust these any time.":
    "आपका खर्च, बचत और EMI मिलाकर आपकी आमदनी से ज़्यादा है। कोई बात नहीं। आप इन्हें कभी भी बदल सकते हैं।",

  // income sources (INCOME_SOURCES; Salary, Pocket money, Freelance and Other are in common.ts)
  "Own business": "अपना बिज़नेस",
  "Pension": "पेंशन",
  "Family support": "परिवार से मदद",

  // step 3: goals
  "What would you like help with? Pick any.": "आपको किसमें मदद चाहिए? जितने चाहें चुनें।",
  "Tell us your goal": "अपना लक्ष्य बताएँ",

  // goals (GOALS)
  "Save money": "पैसे बचाना",
  "Build an emergency fund": "इमरजेंसी फंड बनाना",
  "Manage monthly expenses": "महीने का खर्च संभालना",
  "Pay off a loan": "लोन चुकाना",
  "Buy a phone or laptop": "फ़ोन या लैपटॉप खरीदना",
  "Buy a vehicle": "गाड़ी खरीदना",
  "Save for education": "पढ़ाई के लिए बचत",
  "Plan a family expense": "परिवार के किसी खर्च की तैयारी",
  "Learn about investing": "निवेश के बारे में सीखना",
  "Understand taxes": "टैक्स समझना",
  "Something else": "कुछ और",

  // step 4: comfort with money (KNOWLEDGE_LEVELS: label and hint)
  "How comfortable are you with money topics?": "पैसों से जुड़ी बातें आप कितनी समझते हैं?",
  "Beginner": "बिल्कुल नया",
  "I'm just starting to learn about money.": "मैंने पैसों के बारे में अभी सीखना शुरू किया है।",
  "Basic": "थोड़ा-बहुत",
  "I know saving and budgeting basics.": "मुझे बचत और बजट की बुनियादी बातें पता हैं।",
  "Intermediate": "ठीक-ठाक",
  "I understand loans, insurance and SIPs.": "मैं लोन, बीमा और SIP समझता/समझती हूँ।",
  "Advanced": "अच्छी समझ",
  "I'm comfortable with taxes and investing.": "मुझे टैक्स और निवेश की अच्छी समझ है।",

  // form fields and buttons
  "(optional)": "(ज़रूरी नहीं)",
  "Prefer not to say": "नहीं बताना चाहते",
  "Choose an amount": "रकम चुनें",
  "Choose one": "एक चुनें",
  "None (₹0)": "कुछ नहीं (₹0)",
  "Other amount: type it": "दूसरी रकम: खुद लिखें",
  "{label}: exact amount": "{label}: सही रकम",
  "Type the amount": "रकम लिखें",
  "Back": "पीछे",
  "Cancel": "रद्द करें",
  "Next": "आगे",
  "Finish": "पूरा करें",
  "Save changes": "बदलाव सेव करें",
  "Saving...": "सेव हो रहा है...",

  // validation (checkStep)
  "Please tell us what you do.": "कृपया बताएँ कि आप क्या करते हैं।",
  "Please enter your monthly income. Enter 0 if you have none.": "कृपया अपनी महीने की आमदनी लिखें। अगर कोई आमदनी नहीं है तो 0 लिखें।",
  "Please enter your approximate monthly expenses.": "कृपया अपना लगभग महीने का खर्च लिखें।",
  "That amount looks too large. Please check it.": "यह रकम बहुत ज़्यादा लग रही है। कृपया एक बार देख लें।",
  "Please enter 20 or fewer dependents.": "कृपया 20 या उससे कम लोग लिखें।",
  "Please choose the option that fits you best.": "कृपया वह विकल्प चुनें जो आप पर सबसे ज़्यादा लागू हो।",

  // ---------- AI setting (AiSettingsCard) ----------
  "AI insights": "AI जानकारी",
  "Lets AI write the insights and next steps on your Home page from your totals, budgets, goals and profile answers.":
    "AI आपके कुल हिसाब, बजट, लक्ष्य और प्रोफ़ाइल के जवाबों से आपके होम पेज की जानकारी और अगले कदम लिखता है।",
  "Your name, email and state are never sent. Turning this off also deletes the AI text saved for you.":
    "आपका नाम, ईमेल और राज्य कभी नहीं भेजे जाते। इसे बंद करने पर आपके लिए सेव किया गया AI का लिखा भी हट जाता है।",
  "On": "चालू",
  "Off": "बंद",
  "AI isn't available right now, so you'll see ArthSaathi's standard insights.":
    "AI अभी उपलब्ध नहीं है, इसलिए आपको ArthSaathi की आम जानकारी दिखेगी।",
  "We couldn't save your choice. Please try again.": "आपकी पसंद सेव नहीं हो पाई। कृपया फिर से कोशिश करें।",

  // ---------- Settings page ----------
  "Your account, your choices and your data.": "आपका अकाउंट, आपकी पसंद और आपका डेटा।",
  "Account": "अकाउंट",
  "Signed in as": "इस नाम से साइन इन",
  "Change password": "पासवर्ड बदलें",
  "Language": "भाषा",
  "Choose the language for ArthSaathi on this device.": "इस डिवाइस पर ArthSaathi की भाषा चुनें।",
  "Your data": "आपका डेटा",
  "Download a copy of everything ArthSaathi stores for you. The file is made for you on the spot and saved to this device.":
    "ArthSaathi में आपका जो भी डेटा रखा है, उसकी कॉपी डाउनलोड करें। फ़ाइल उसी समय बनती है और इसी डिवाइस पर सेव होती है।",
  "Download everything": "सब कुछ डाउनलोड करें",
  "Entries for Excel": "Excel के लिए एंट्री",
  "\"{everything}\" is one file with your profile, entries, budgets, goals and AI text. \"{excel}\" is a simple table of your income and spending.":
    "\"{everything}\" एक फ़ाइल है जिसमें आपकी प्रोफ़ाइल, एंट्री, बजट, लक्ष्य और AI का लिखा सब है। \"{excel}\" आपकी आमदनी और खर्च की एक आसान टेबल है।",
  "Download started": "डाउनलोड शुरू हो गया",
  "We couldn't prepare your download. Please try again.": "आपका डाउनलोड तैयार नहीं हो पाया। कृपया फिर से कोशिश करें।",
  "Delete account": "अकाउंट हटाएँ",
  "Deletes your account and everything stored with it: your profile, entries, budgets, goals and any AI text. This cannot be undone.":
    "आपका अकाउंट और उसके साथ रखा सब कुछ हट जाएगा: आपकी प्रोफ़ाइल, एंट्री, बजट, लक्ष्य और AI का लिखा। इसे वापस नहीं लाया जा सकता।",
  "This is a demo, so there is no account to delete.": "यह डेमो है, इसलिए हटाने के लिए कोई अकाउंट नहीं है।",
  "Delete my account": "मेरा अकाउंट हटाएँ",

  // change password
  "New password": "नया पासवर्ड",
  "At least {count} characters.": "कम से कम {count} अक्षर।",
  "Type it again": "फिर से लिखें",
  "Please wait...": "कृपया रुकें...",
  "Save new password": "नया पासवर्ड सेव करें",
  "Password changed": "पासवर्ड बदल गया",
  "Password must be at least {count} characters.": "पासवर्ड में कम से कम {count} अक्षर होने चाहिए।",
  "The two passwords don't match.": "दोनों पासवर्ड एक जैसे नहीं हैं।",
  "We couldn't change your password. Please choose a stronger one, or sign out and in again and retry.":
    "आपका पासवर्ड नहीं बदल पाया। कृपया ज़्यादा मज़बूत पासवर्ड चुनें, या साइन आउट करके फिर से साइन इन करें और दोबारा कोशिश करें।",

  // delete account
  "Delete your account?": "अपना अकाउंट हटाएँ?",
  "This permanently deletes your profile, every entry, budget and goal, and any AI text saved for you. We cannot bring it back.":
    "इससे आपकी प्रोफ़ाइल, हर एंट्री, बजट और लक्ष्य, और आपके लिए सेव किया गया AI का लिखा हमेशा के लिए हट जाएगा। हम इसे वापस नहीं ला सकते।",
  "If you want a copy, close this and use \"{button}\" first.": "अगर आपको कॉपी चाहिए, तो इसे बंद करें और पहले \"{button}\" का इस्तेमाल करें।",
  "Your password": "आपका पासवर्ड",
  "Type {word} to confirm": "पक्का करने के लिए {word} लिखें",
  "That password is not correct.": "यह पासवर्ड सही नहीं है।",
  "We could not delete your account just now. Please try again.": "अभी आपका अकाउंट नहीं हट पाया। कृपया फिर से कोशिश करें।",
  "Deleting...": "हटाया जा रहा है...",
  "Delete my account forever": "अकाउंट हमेशा के लिए हटाएँ",
  "Keep my account": "अकाउंट रहने दें",
};
