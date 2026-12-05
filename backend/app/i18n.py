"""Hindi and English for everything the server says to people.

The website sends the chosen language in the X-Lang header ("en" or "hi"). Server text is written
in English and passed through tr(); in Hindi mode it is looked up in HI below. Anything missing
falls back to English. Values go in braces, for example the text "{amount} left" with amount="₹500".

Error messages need no changes where they are raised: main.py translates every error's `detail`
on the way out, using this same dictionary.
"""
from typing import Annotated, Literal

from fastapi import Header

Lang = Literal["en", "hi"]

MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"]


def get_lang(x_lang: Annotated[str | None, Header()] = None) -> Lang:
    """The language the person chose on the website. Anything unexpected means English."""
    return "hi" if (x_lang or "").strip().lower() == "hi" else "en"


def tr(english: str, lang: Lang, **values: object) -> str:
    text = HI.get(english, english) if lang == "hi" else english
    return text.format(**values) if values else text


HI: dict[str, str] = {
    # ---------- errors ----------
    "Please sign in to continue.": "आगे बढ़ने के लिए कृपया साइन इन करें।",
    "Some details are not valid. Please check and try again.": "कुछ जानकारी सही नहीं है। कृपया देखकर फिर से कोशिश करें।",
    "Something went wrong. Please try again.": "कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।",
    "We could not reach the database. Please try again in a moment.": "अभी डेटा तक नहीं पहुँच पाए। कृपया थोड़ी देर में फिर से कोशिश करें।",
    "We couldn't find that entry. It may have been deleted.": "यह एंट्री नहीं मिली। शायद इसे हटा दिया गया है।",
    "We couldn't find that goal. It may have been deleted.": "यह लक्ष्य नहीं मिला। शायद इसे हटा दिया गया है।",
    "We couldn't find that shop. It may have been deleted.": "यह दुकान नहीं मिली। शायद इसे हटा दिया गया है।",
    "We couldn't find that line. It may have been deleted.": "यह लाइन नहीं मिली। शायद इसे हटा दिया गया है।",
    "We could not save that payment. Please try again in a moment.": "यह भुगतान सेव नहीं हो पाया। कृपया थोड़ी देर में फिर से कोशिश करें।",
    "You can keep up to 20 shops. Delete one you no longer use to add another.": "आप ज़्यादा से ज़्यादा 20 दुकानें रख सकते हैं। नई जोड़ने के लिए कोई पुरानी दुकान हटाएँ।",
    "Please enter your password again to delete your account.": "अकाउंट हटाने के लिए कृपया अपना पासवर्ड फिर से डालें।",
    "We could not delete your account just now. Please try again in a moment.": "अभी आपका अकाउंट नहीं हट पाया। कृपया थोड़ी देर में फिर से कोशिश करें।",

    # ---------- insights (dashboard/insights.py) ----------
    "Based on the entries you recorded for {month}.": "{month} में आपकी दर्ज की गई एंट्री के आधार पर।",
    "You've spent {amount} more than you received in {month}.": "{month} में आपने जितना मिला, उससे {amount} ज़्यादा खर्च किया है।",
    "{category} is {amount} over its {limit} budget.": "{category} अपने {limit} के बजट से {amount} ऊपर है।",
    "Your {month} budget and the spending you recorded.": "{month} का आपका बजट और आपका दर्ज खर्च।",
    "{category} has {amount} left of its {limit} budget.": "{category} के {limit} के बजट में {amount} बचे हैं।",
    "You've kept {amount} of the {income} you received in {month} ({percent}%).": "{month} में मिले {income} में से आपने {amount} बचाए हैं ({percent}%)।",
    "Money received minus money spent, from your recorded entries.": "मिले पैसे में से खर्च घटाकर, आपकी दर्ज एंट्री से।",
    " {month} isn't over yet, so this can still change.": " {month} अभी खत्म नहीं हुआ है, इसलिए यह बदल सकता है।",
    "You've spent {amount} more than in {last}.": "आपने {last} से {amount} ज़्यादा खर्च किया है।",
    "You spent {amount} more than in {last}.": "आपने {last} से {amount} ज़्यादा खर्च किया।",
    "So far you've spent {amount} less than in {last}.": "अब तक आपने {last} से {amount} कम खर्च किया है।",
    "You spent {amount} less than in {last}.": "आपने {last} से {amount} कम खर्च किया।",
    "Compares your recorded spending in {month} and {last}.{note}": "{month} और {last} के आपके दर्ज खर्च की तुलना।{note}",
    "{category} is your biggest expense in {month}: {amount} ({percent}% of your spending).": "{month} में आपका सबसे बड़ा खर्च {category} है: {amount} (आपके खर्च का {percent}%)।",
    "At {amount} a month, you could reach \"{goal}\" around {when}.": "हर महीने {amount} बचाकर आप \"{goal}\" तक लगभग {when} तक पहुँच सकते हैं।",
    "Assumes you save the same amount every month, and doesn't count any interest.": "मान कर चलते हैं कि आप हर महीने इतना ही बचाएँगे, और इसमें कोई ब्याज नहीं जोड़ा गया है।",
    "Your emergency savings of {amount} would cover about {months} {unit} of your usual expenses.": "आपकी {amount} की इमरजेंसी बचत आपके आम खर्च के लगभग {months} {unit} चला सकती है।",
    "month": "महीने",
    "months": "महीने",
    "Uses the {amount} monthly expenses from your profile.": "आपकी प्रोफ़ाइल में लिखे {amount} के महीने के खर्च के आधार पर।",

    # ---------- next steps ----------
    "Add what you received and spent in {month}": "{month} में मिला और खर्च हुआ पैसा जोड़ें",
    "Review your {category} spending": "अपना {category} खर्च देखें",
    "Set a monthly budget": "महीने का बजट बनाएँ",
    "Create your first savings goal": "अपना पहला बचत लक्ष्य बनाएँ",
    "Create an emergency fund goal": "इमरजेंसी फंड का लक्ष्य बनाएँ",
    "Set a new date for \"{goal}\"": "\"{goal}\" के लिए नई तारीख रखें",
    "Keep your profile up to date": "अपनी प्रोफ़ाइल अपडेट रखें",

    # ---------- expense categories in sentences ----------
    "Rent": "किराया", "Food": "खाना", "Groceries": "राशन", "Transport": "आना-जाना", "Education": "पढ़ाई",
    "Medical": "दवा-इलाज", "Bills and utilities": "बिल", "Shopping": "शॉपिंग", "Family": "परिवार",
    "Entertainment": "मनोरंजन", "Loan EMIs": "लोन EMI", "Other spending": "अन्य खर्च",

    # ---------- udhaar limit (udhaar/calc.py) ----------
    "{left} left of your {limit} udhaar limit for {month}.": "{month} की आपकी {limit} की उधार सीमा में {left} बचे हैं।",
    "You're close to your udhaar limit for {month}: only {left} left of {limit}.": "आप {month} की उधार सीमा के पास हैं: {limit} में से सिर्फ़ {left} बचे हैं।",
    "You've reached your {limit} udhaar limit for {month}.": "आप {month} की अपनी {limit} की उधार सीमा तक पहुँच गए हैं।",
    "You planned {limit} of udhaar for {month}. You're now at {taken}, which is {over} over.":
        "आपने {month} के लिए {limit} का उधार सोचा था। अब आप {taken} पर हैं, यानी {over} ज़्यादा।",

    # ---------- AI insights ----------
    "Based on your entries, budgets, goals and profile.": "आपकी एंट्री, बजट, लक्ष्य और प्रोफ़ाइल के आधार पर।",
}
