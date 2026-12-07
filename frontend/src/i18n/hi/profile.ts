/** Hindi for this area. Keys are the exact English text passed to t(). */
export const PROFILE: Record<string, string> = {
  // ---------- menu (SignedInApp: NAV labels and the main action) ----------
  "Home": "होम",
  "My Money": "मेरा पैसा",
  "Udhaar": "उधार",
  "Goals": "गोल्स",
  "Profile": "प्रोफ़ाइल",
  "Add entry": "एंट्री जोड़ें",

  // ---------- signed-in app: loading, account box, profile page ----------
  "Loading your profile...": "आपकी प्रोफ़ाइल लोड हो रही है...",
  "Waking up the server. The first visit after a break can take up to a minute.":
    "सर्वर चालू हो रहा है। थोड़े ब्रेक के बाद पहली बार खोलने पर एक मिनट तक लग सकता है।",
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
  "Monthly income": "महीने की इनकम",
  "Income from": "इनकम कहाँ से",
  "Monthly expenses": "महीने का खर्च",
  "Monthly savings": "महीने की बचत",
  "Dependents": "आप पर डिपेंड लोग",
  "Emergency savings": "इमरजेंसी बचत",
  "Comfort with money": "पैसों की समझ",
  "Not shared": "नहीं बताया",
  "Edit my profile": "प्रोफ़ाइल एडिट करें",
  "Settings": "सेटिंग्स",
  "Privacy": "प्राइवेसी",
  "Terms": "टर्म्स और कंडीशंस",
  "Disclaimer": "डिस्क्लेमर",

  // ---------- setup / edit profile (ProfileWizard) ----------
  "Back to home page": "होम पेज पर वापस",
  "This signs you out. Your account stays, and you can finish this later.":
    "इससे आप साइन आउट हो जाएँगे। आपका अकाउंट रहेगा, बाकी आप बाद में पूरा कर सकते हैं।",
  "Let's set up ArthSaathi for you": "चलिए, आपके लिए ArthSaathi सेट करते हैं",
  "Edit your profile": "अपनी प्रोफ़ाइल एडिट करें",
  "Step {step} of {total}": "स्टेप {step} / {total}",
  "Only you can see these answers. You can change them any time.":
    "ये जवाब सिर्फ़ आपको दिखेंगे। इन्हें आप कभी भी बदल सकते हैं।",

  // steps (STEPS: title and hint)
  "About you": "आपके बारे में",
  "A little about who you are": "अपने बारे में थोड़ा बताइए",
  "Your money": "आपका पैसा",
  "Rough monthly amounts": "महीने का मोटा-मोटा हिसाब",
  "Your goals": "आपके गोल्स",
  "What you'd like help with": "किस चीज़ में मदद चाहिए",
  "Your comfort with money": "पैसों की आपकी समझ",
  "So we explain things your way": "ताकि हम आपके हिसाब से समझा सकें",

  // step 1: about you
  "What should we call you?": "आपको किस नाम से बुलाएँ?",
  "What do you do?": "आप क्या काम करते हैं?",
  "Your age range": "आपकी उम्र कितनी है?",
  "Your state": "आप किस राज्य में रहते हैं?",
  "Helps us find government schemes for you later.": "इससे बाद में हम आपके लिए सरकारी स्कीम्स ढूँढ पाएँगे।",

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
    "ये नंबर्स हम सिर्फ़ इसलिए पूछते हैं ताकि आपको आपकी लाइफ़ के हिसाब से सलाह दे सकें। मोटा-मोटा बताना काफ़ी है।",
  "We will never ask for your bank password, UPI PIN, OTP or card PIN.":
    "हम आपसे कभी भी बैंक पासवर्ड, UPI PIN, OTP या कार्ड PIN नहीं माँगेंगे।",
  "Monthly income (or pocket money)": "महीने की इनकम (या पॉकेट मनी)",
  "Where does it come from?": "ये पैसा कहाँ से आता है?",
  "Monthly expenses (approximate)": "महीने का खर्च (लगभग)",
  "How much do you save each month?": "आप हर महीने कितना बचा लेते हैं?",
  "Loan EMIs each month": "हर महीने की लोन EMI",
  "People who depend on you financially": "कितने लोग पैसों के लिए आप पर डिपेंड हैं",
  "Savings kept aside for emergencies": "इमरजेंसी के लिए अलग से रखी बचत",
  "Your expenses, savings and EMIs add up to more than your income. That's okay. You can adjust these any time.":
    "आपका खर्च, बचत और EMI मिलाकर आपकी इनकम से ज़्यादा हो रहा है। कोई बात नहीं, इन्हें आप कभी भी बदल सकते हैं।",

  // income sources (INCOME_SOURCES; Salary, Pocket money, Freelance and Other are in common.ts)
  "Own business": "अपना बिज़नेस",
  "Pension": "पेंशन",
  "Family support": "घरवालों से मदद",

  // step 3: goals
  "What would you like help with? Pick any.": "आपको किसमें मदद चाहिए? जितने चाहें चुन लें।",
  "Tell us your goal": "अपना गोल बताइए",

  // goals (GOALS)
  "Save money": "पैसे बचाना",
  "Build an emergency fund": "इमरजेंसी फंड बनाना",
  "Manage monthly expenses": "महीने का खर्च मैनेज करना",
  "Pay off a loan": "लोन चुकाना",
  "Buy a phone or laptop": "फ़ोन या लैपटॉप खरीदना",
  "Buy a vehicle": "गाड़ी खरीदना",
  "Save for education": "पढ़ाई के लिए सेविंग",
  "Plan a family expense": "घर के किसी खर्च का प्लान बनाना",
  "Learn about investing": "इन्वेस्टिंग के बारे में सीखना",
  "Understand taxes": "टैक्स समझना",
  "Something else": "कुछ और",

  // step 4: comfort with money (KNOWLEDGE_LEVELS: label and hint)
  "How comfortable are you with money topics?": "पैसों की बातें आपको कितनी समझ आती हैं?",
  "Beginner": "बिल्कुल नया",
  "I'm just starting to learn about money.": "मैंने अभी-अभी पैसों के बारे में सीखना शुरू किया है।",
  "Basic": "थोड़ा-बहुत",
  "I know saving and budgeting basics.": "मुझे बचत और बजट की बेसिक बातें पता हैं।",
  "Intermediate": "ठीक-ठाक",
  "I understand loans, insurance and SIPs.": "मैं लोन, इंश्योरेंस और SIP समझता/समझती हूँ।",
  "Advanced": "अच्छी समझ",
  "I'm comfortable with taxes and investing.": "मुझे टैक्स और इन्वेस्टिंग की अच्छी समझ है।",

  // form fields and buttons
  "(optional)": "(ऑप्शनल)",
  "Prefer not to say": "नहीं बताना चाहते",
  "Choose an amount": "अमाउंट चुनें",
  "Choose one": "एक चुनें",
  "None (₹0)": "कुछ नहीं (₹0)",
  "Other amount: type it": "दूसरा अमाउंट: खुद लिखें",
  "{label}: exact amount": "{label}: सही अमाउंट",
  "Type the amount": "अमाउंट लिखें",
  "Back": "पीछे",
  "Cancel": "कैंसल",
  "Next": "आगे",
  "Finish": "हो गया",
  "Save changes": "चेंजेस सेव करें",
  "Saving...": "सेव हो रहा है...",

  // validation (checkStep)
  "Please tell us what you do.": "बताइए आप क्या काम करते हैं।",
  "Please enter your monthly income. Enter 0 if you have none.": "अपनी महीने की इनकम लिखें। अगर इनकम नहीं है तो 0 लिखें।",
  "Please enter your approximate monthly expenses.": "अपना महीने का लगभग खर्च लिखें।",
  "That amount looks too large. Please check it.": "ये अमाउंट बहुत ज़्यादा लग रहा है। एक बार चेक कर लें।",
  "Please enter 20 or fewer dependents.": "20 या उससे कम लोग लिखें।",
  "Please choose the option that fits you best.": "जो ऑप्शन आप पर सबसे ज़्यादा फ़िट हो, वो चुनें।",

  // ---------- AI setting (AiSettingsCard) ----------
  "AI insights": "AI इनसाइट्स",
  "Lets AI write the insights and next steps on your Home page from your totals, budgets, goals and profile answers.":
    "AI आपके टोटल, बजट, गोल्स और प्रोफ़ाइल के जवाब देखकर आपके होम पेज पर इनसाइट्स और अगले स्टेप्स लिखता है।",
  "Your name, email and state are never sent. Turning this off also deletes the AI text saved for you.":
    "आपका नाम, ईमेल और राज्य कभी नहीं भेजा जाता। इसे बंद करने पर आपके लिए सेव किया गया AI वाला टेक्स्ट भी डिलीट हो जाता है।",
  "On": "ऑन",
  "Off": "ऑफ़",
  "AI isn't available right now, so you'll see ArthSaathi's standard insights.":
    "AI अभी नहीं चल रहा, इसलिए आपको ArthSaathi की नॉर्मल इनसाइट्स दिखेंगी।",
  "We couldn't save your choice. Please try again.": "आपकी चॉइस सेव नहीं हो पाई। एक बार फिर ट्राई करें।",

  // ---------- Settings page ----------
  "Your account, your choices and your data.": "आपका अकाउंट, आपकी पसंद और आपका डेटा।",
  "Account": "अकाउंट",
  "Signed in as": "साइन इन किया है",
  "Change password": "पासवर्ड बदलें",
  "Language": "भाषा",
  "Choose the language for ArthSaathi on this device.": "इस डिवाइस पर ArthSaathi की भाषा चुनें।",
  "Your data": "आपका डेटा",
  "Download a copy of everything ArthSaathi stores for you. The file is made for you on the spot and saved to this device.":
    "ArthSaathi में आपका जो भी डेटा है, उसकी पूरी कॉपी डाउनलोड करें। फ़ाइल उसी वक़्त बनती है और इसी डिवाइस पर सेव होती है।",
  "Download everything": "सब कुछ डाउनलोड करें",
  "Entries for Excel": "Excel के लिए एंट्री",
  "\"{everything}\" is one file with your profile, entries, repeating entries, budgets, goals, Udhaar, scheme answers, what ArthSaathi remembers and AI text. \"{excel}\" is a simple table of your income and spending.":
    "\"{everything}\" एक ही फ़ाइल है जिसमें आपकी प्रोफ़ाइल, एंट्री, हर महीने वाली एंट्री, बजट, गोल्स, उधार, स्कीम वाले जवाब, ArthSaathi को याद बातें और AI वाला टेक्स्ट है। \"{excel}\" आपकी इनकम और खर्च की एक सिंपल टेबल है।",
  "Download started": "डाउनलोड शुरू हो गया",
  "We couldn't prepare your download. Please try again.": "आपका डाउनलोड तैयार नहीं हो पाया। एक बार फिर ट्राई करें।",
  "Delete account": "अकाउंट डिलीट करें",
  "Deletes your account and everything stored with it: your profile, entries, budgets, goals and any AI text. This cannot be undone.":
    "आपका अकाउंट और उसमें रखा सब कुछ डिलीट हो जाएगा: प्रोफ़ाइल, एंट्री, बजट, गोल्स और AI वाला टेक्स्ट। ये वापस नहीं आएगा।",
  "This is a demo, so there is no account to delete.": "ये डेमो है, इसलिए डिलीट करने के लिए कोई अकाउंट नहीं है।",
  "Delete my account": "मेरा अकाउंट डिलीट करें",

  // change password
  "New password": "नया पासवर्ड",
  "At least {count} characters.": "कम से कम {count} कैरेक्टर।",
  "Type it again": "फिर से लिखें",
  "Please wait...": "बस एक सेकंड...",
  "Save new password": "नया पासवर्ड सेव करें",
  "Password changed": "पासवर्ड बदल गया",
  "Password must be at least {count} characters.": "पासवर्ड कम से कम {count} कैरेक्टर का होना चाहिए।",
  "The two passwords don't match.": "दोनों पासवर्ड मैच नहीं कर रहे।",
  "We couldn't change your password. Please choose a stronger one, or sign out and in again and retry.":
    "पासवर्ड नहीं बदल पाया। थोड़ा स्ट्रॉन्ग पासवर्ड चुनें, या साइन आउट करके दोबारा साइन इन करें और फिर ट्राई करें।",

  // delete account
  "Delete your account?": "अपना अकाउंट डिलीट करें?",
  "This permanently deletes your profile, every entry, budget and goal, and any AI text saved for you. We cannot bring it back.":
    "इससे आपकी प्रोफ़ाइल, सारी एंट्री, बजट, गोल्स और आपके लिए सेव किया गया AI वाला टेक्स्ट हमेशा के लिए डिलीट हो जाएगा। हम इसे वापस नहीं ला पाएँगे।",
  "If you want a copy, close this and use \"{button}\" first.": "अगर कॉपी चाहिए, तो इसे बंद करके पहले \"{button}\" दबाएँ।",
  "Your password": "आपका पासवर्ड",
  "Type {word} to confirm": "कन्फ़र्म करने के लिए {word} लिखें",
  "That password is not correct.": "ये पासवर्ड सही नहीं है।",
  "We could not delete your account just now. Please try again.": "अभी आपका अकाउंट डिलीट नहीं हो पाया। एक बार फिर ट्राई करें।",
  "Deleting...": "डिलीट हो रहा है...",
  "Delete my account forever": "अकाउंट हमेशा के लिए डिलीट करें",
  "Keep my account": "अकाउंट रहने दें",
};
