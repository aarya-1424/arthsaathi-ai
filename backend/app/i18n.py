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
    "Please sign in to continue.": "आगे बढ़ने के लिए साइन इन करें।",
    "Some details are not valid. Please check and try again.": "कुछ डिटेल्स सही नहीं हैं। एक बार चेक करके फिर ट्राई करें।",
    "Something went wrong. Please try again.": "कुछ गड़बड़ हो गई। एक बार फिर ट्राई करें।",
    "We could not reach the database. Please try again in a moment.": "अभी डेटा लोड नहीं हो पा रहा। थोड़ी देर में फिर ट्राई करें।",
    "We couldn't find that entry. It may have been deleted.": "ये एंट्री नहीं मिली। शायद डिलीट हो चुकी है।",
    "We couldn't find that repeating entry. It may have been deleted.": "ये हर महीने वाली एंट्री नहीं मिली। शायद डिलीट हो चुकी है।",
    "You can have up to 50 repeating entries.": "हर महीने वाली एंट्रीज़ ज़्यादा से ज़्यादा 50 हो सकती हैं।",
    "We couldn't find that. It may have been deleted.": "ये नहीं मिला। शायद डिलीट हो चुका है।",
    "You can keep up to 30 notes. Delete one to add another.": "ज़्यादा से ज़्यादा 30 बातें रख सकते हैं। नई जोड़ने के लिए कोई एक डिलीट करें।",
    "That suggestion is no longer available.": "ये सुझाव अब नहीं है।",
    "We couldn't read this document just now. Please try again, or add the entry by typing.": "अभी ये डॉक्यूमेंट पढ़ नहीं पाए। फिर ट्राई करें, या एंट्री टाइप करके जोड़ दें।",
    "Reading documents is not available right now. Please add the entry by typing.": "डॉक्यूमेंट पढ़ना अभी बंद है। एंट्री टाइप करके जोड़ दें।",
    "You've reached today's limit for reading documents. Please try again tomorrow.": "आज के डॉक्यूमेंट पढ़ने की लिमिट पूरी हो गई। कल फिर ट्राई करें।",
    "We couldn't find any text in this document. Please try a clearer photo.": "इस डॉक्यूमेंट में कुछ पढ़ने लायक नहीं मिला। थोड़ी साफ़ फ़ोटो ट्राई करें।",
    "Please write between 3 and 150 characters.": "3 से 150 अक्षरों में लिखें।",
    "Your salary comes on day {day} of every month.": "आपकी सैलरी हर महीने {day} तारीख को आती है।",
    "Your salary usually comes around day {day} of the month.": "आपकी सैलरी अक्सर महीने की {day} तारीख के आसपास आती है।",
    "You pay rent every month.": "आप हर महीने किराया भरते हैं।",
    "You pay a loan EMI every month.": "आप हर महीने लोन की EMI भरते हैं।",
    "You send money to your family most months.": "आप ज़्यादातर महीनों में घर पैसे भेजते हैं।",
    "Most of your spending usually goes on {category}.": "आपका सबसे ज़्यादा खर्च अक्सर {category} पर होता है।",
    "We couldn't find that goal. It may have been deleted.": "ये गोल नहीं मिला। शायद डिलीट हो चुका है।",
    "We couldn't find that shop. It may have been deleted.": "ये दुकान नहीं मिली। शायद डिलीट हो चुकी है।",
    "We couldn't find that line. It may have been deleted.": "ये लाइन नहीं मिली। शायद डिलीट हो चुकी है।",
    "We could not save that payment. Please try again in a moment.": "पेमेंट सेव नहीं हो पाया। थोड़ी देर में फिर ट्राई करें।",
    "You can keep up to 20 shops. Delete one you no longer use to add another.": "ज़्यादा से ज़्यादा 20 दुकानें रख सकते हैं। नई जोड़नी है तो कोई पुरानी डिलीट कर दें।",
    "Please enter your password again to delete your account.": "अकाउंट डिलीट करने के लिए एक बार फिर पासवर्ड डालें।",
    "We could not delete your account just now. Please try again in a moment.": "अभी अकाउंट डिलीट नहीं हो पाया। थोड़ी देर में फिर ट्राई करें।",
    "Based on the entries you recorded for {month}.": "{month} की आपकी एंट्री से।",
    "You've spent {amount} more than you received in {month}.": "{month} में जितना पैसा आया, उससे {amount} ज़्यादा खर्च हो गया है।",
    "{category} is {amount} over its {limit} budget.": "{category} का {limit} का बजट {amount} ऊपर चला गया है।",
    "Your {month} budget and the spending you recorded.": "{month} का आपका बजट और आपका खर्च।",
    "{category} has {amount} left of its {limit} budget.": "{category} के {limit} के बजट में बस {amount} बचे हैं।",
    "You've kept {amount} of the {income} you received in {month} ({percent}%).": "{month} में आए {income} में से आपने {amount} बचा लिए ({percent}%)।",
    "Money received minus money spent, from your recorded entries.": "आपकी एंट्री से: जितना आया, उसमें से खर्च घटाकर।",
    " {month} isn't over yet, so this can still change.": " {month} अभी खत्म नहीं हुआ, तो ये बदल भी सकता है।",
    "You've spent {amount} more than in {last}.": "{last} से {amount} ज़्यादा खर्च हो चुका है।",
    "You spent {amount} more than in {last}.": "{last} से {amount} ज़्यादा खर्च हुआ।",
    "So far you've spent {amount} less than in {last}.": "अब तक {last} से {amount} कम खर्च हुआ है।",
    "You spent {amount} less than in {last}.": "{last} से {amount} कम खर्च हुआ।",
    "Compares your recorded spending in {month} and {last}.{note}": "{month} और {last} के आपके खर्च का कंपैरिज़न।{note}",
    "{category} is your biggest expense in {month}: {amount} ({percent}% of your spending).": "{month} में सबसे ज़्यादा खर्च {category} पर हुआ: {amount} (कुल खर्च का {percent}%)।",
    "At {amount} a month, you could reach \"{goal}\" around {when}.": "हर महीने {amount} बचाते रहे, तो \"{goal}\" लगभग {when} तक पूरा हो जाएगा।",
    "Assumes you save the same amount every month, and doesn't count any interest.": "ये मानकर कि आप हर महीने इतना ही बचाएँगे। इसमें कोई ब्याज नहीं जोड़ा गया।",
    "Your emergency savings of {amount} would cover about {months} {unit} of your usual expenses.": "आपका {amount} का इमरजेंसी फंड आपके नॉर्मल खर्च के लगभग {months} {unit} चला देगा।",
    "month": "महीने",
    "months": "महीने",
    "Uses the {amount} monthly expenses from your profile.": "आपकी प्रोफ़ाइल के {amount} महीने के खर्च के हिसाब से।",
    "Add what you received and spent in {month}": "{month} में आए और खर्च हुए पैसे जोड़ें",
    "Review your {category} spending": "अपना {category} का खर्च चेक करें",
    "Set a monthly budget": "महीने का बजट बनाएँ",
    "Create your first savings goal": "अपना पहला सेविंग गोल बनाएँ",
    "Create an emergency fund goal": "इमरजेंसी फंड का गोल बनाएँ",
    "Set a new date for \"{goal}\"": "\"{goal}\" के लिए नई डेट रखें",
    "Keep your profile up to date": "अपनी प्रोफ़ाइल अपडेट रखें",
    "Rent": "किराया",
    "Food": "खाना",
    "Groceries": "राशन",
    "Transport": "आना-जाना",
    "Education": "पढ़ाई",
    "Medical": "मेडिकल",
    "Bills and utilities": "बिल्स",
    "Shopping": "शॉपिंग",
    "Family": "परिवार",
    "Entertainment": "एंटरटेनमेंट",
    "Loan EMIs": "लोन EMI",
    "Other spending": "बाकी खर्च",
    "{left} left of your {limit} udhaar limit for {month}.": "{month} की {limit} की उधार लिमिट में अभी {left} बाकी हैं।",
    "You're close to your udhaar limit for {month}: only {left} left of {limit}.": "{month} की उधार लिमिट लगभग पूरी होने वाली है: {limit} में से बस {left} बचे हैं।",
    "You've reached your {limit} udhaar limit for {month}.": "{month} की आपकी {limit} की उधार लिमिट पूरी हो गई है।",
    "You planned {limit} of udhaar for {month}. You're now at {taken}, which is {over} over.": "{month} में {limit} तक का उधार सोचा था। अब {taken} हो गया है, यानी {over} ज़्यादा।",
    "Based on your entries, budgets, goals and profile.": "आपकी एंट्री, बजट, गोल्स और प्रोफ़ाइल के हिसाब से।",
}
