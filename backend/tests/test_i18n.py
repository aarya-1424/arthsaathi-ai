import pathlib
import re
import string
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.auth import CurrentUser, get_current_user
from app.dashboard import ai_insights as ai
from app.dashboard.insights import build_actions, build_insights, label, month_and_year, month_name
from app.i18n import HI, get_lang, tr
from app.main import app
from app.money.calc import Entry, Limit, summarize
from app.udhaar.calc import limit_status

APP_DIR = pathlib.Path(__file__).resolve().parents[1] / "app"
TODAY = date(2026, 12, 2)


def fields(text: str) -> list[str]:
    return sorted(name for _, name, _, _ in string.Formatter().parse(text) if name)


# ---------- the dictionary ----------

def test_every_server_text_passed_to_tr_has_a_hindi_version():
    used = set()
    for path in APP_DIR.rglob("*.py"):
        used |= set(re.findall(r'tr\(\s*"((?:[^"\\]|\\.)*)"', path.read_text(encoding="utf-8")))
    used = {u.replace('\\"', '"') for u in used}
    assert len(used) > 20
    assert sorted(u for u in used if u not in HI) == []


def test_every_error_message_raised_has_a_hindi_version():
    raised = set()
    for path in APP_DIR.rglob("*.py"):
        raised |= set(re.findall(r'HTTPException\([^)]*?"([A-Z][^"]+)"', path.read_text(encoding="utf-8"), flags=re.S))
    assert len(raised) >= 10
    assert sorted(r for r in raised if r not in HI) == []


def test_hindi_keeps_the_same_placeholders():
    assert [en for en, hi in HI.items() if fields(en) != fields(hi)] == []


def test_language_comes_only_from_a_clear_hindi_choice():
    assert get_lang("hi") == "hi" and get_lang(" HI ") == "hi"
    for value in (None, "", "en", "fr", "hi-IN", "<script>"):
        assert get_lang(value) == "en"
    assert tr("Something went wrong. Please try again.", "hi") == "कुछ गड़बड़ हो गई। एक बार फिर ट्राई करें।"
    assert tr("Not in the dictionary", "hi") == "Not in the dictionary"


# ---------- insights and next steps ----------

def test_month_and_category_names_in_hindi():
    assert (month_name("2026-11", "hi"), month_and_year("2027-08", "hi")) == ("नवंबर", "अगस्त 2027")
    assert (label("food", "hi"), label("emi", "hi"), label("food")) == ("खाना", "लोन EMI", "Food")


def test_insights_are_written_in_hindi_with_the_same_numbers():
    s = summarize("2026-11", [Entry("income", 28000, "salary"), Entry("expense", 3800, "shopping"), Entry("expense", 12000, "rent")],
                  [Limit("shopping", 3000)], [Entry("expense", 10000, "rent")])
    en = {i.id: i for i in build_insights(s, [], {"emergency_fund": 50000, "monthly_expenses": 20000}, TODAY)}
    hi = {i.id: i for i in build_insights(s, [], {"emergency_fund": 50000, "monthly_expenses": 20000}, TODAY, "hi")}
    assert en.keys() == hi.keys()
    assert hi["over-shopping"].text == "शॉपिंग का ₹3,000 का बजट ₹800 ऊपर चला गया है।"
    assert hi["kept"].text == "नवंबर में आए ₹28,000 में से आपने ₹12,200 बचा लिए (43.6%)।"
    assert hi["more-than-last-month"].text == "अक्टूबर से ₹5,800 ज़्यादा खर्च हुआ।"
    for i in hi.values():  # every amount in the English sentence is also in the Hindi one
        assert re.findall(r"₹[\d,]+", i.text) and set(re.findall(r"₹[\d,]+", en[i.id].text)) == set(re.findall(r"₹[\d,]+", i.text))


def test_emergency_cover_in_hindi():
    cover = next(i for i in build_insights(summarize("2026-11", []), [], {"emergency_fund": 50000, "monthly_expenses": 20000}, TODAY, "hi") if i.id == "emergency-cover")
    assert cover.text == "आपका ₹50,000 का इमरजेंसी फंड आपके नॉर्मल खर्च के लगभग 2.5 महीने चला देगा।"
    assert cover.basis == "आपकी प्रोफ़ाइल के ₹20,000 महीने के खर्च के हिसाब से।"


def test_next_steps_in_hindi():
    s = summarize("2026-11", [])
    assert [a.text for a in build_actions(s, [], None, "hi")] == ["नवंबर में आए और खर्च हुए पैसे जोड़ें", "अपना पहला सेविंग गोल बनाएँ"]


def test_dashboard_answers_in_the_language_asked_for(monkeypatch):
    from app.api.dashboard import get_profile_numbers
    from app.goals.repo import get_goals_repo
    from app.money.repo import get_money_repo
    from app.schemas.money import today_in_india

    class Money:
        def list_entries(self, *a, **k):
            return []

        def budgets(self, *a):
            return []

    app.dependency_overrides.update({
        get_current_user: lambda: CurrentUser(id="u", email="e", token="t"), get_money_repo: Money,
        get_goals_repo: lambda: type("G", (), {"list": lambda self: []})(), get_profile_numbers: lambda: None, today_in_india: lambda: TODAY,
    })
    try:
        client = TestClient(app)
        assert client.get("/api/dashboard?month=2026-12").json()["actions"][0]["text"] == "Add what you received and spent in December"
        assert client.get("/api/dashboard?month=2026-12", headers={"X-Lang": "hi"}).json()["actions"][0]["text"] == "दिसंबर में आए और खर्च हुए पैसे जोड़ें"
    finally:
        app.dependency_overrides.clear()


# ---------- udhaar limit ----------

@pytest.mark.parametrize("taken,hindi", [
    (400, "दिसंबर की ₹1,000 की उधार लिमिट में अभी ₹600 बाकी हैं।"),
    (800, "दिसंबर की उधार लिमिट लगभग पूरी होने वाली है: ₹1,000 में से बस ₹200 बचे हैं।"),
    (1000, "दिसंबर की आपकी ₹1,000 की उधार लिमिट पूरी हो गई है।"),
    (1500, "दिसंबर में ₹1,000 तक का उधार सोचा था। अब ₹1,500 हो गया है, यानी ₹500 ज़्यादा।"),
])
def test_udhaar_limit_messages_in_hindi(taken, hindi):
    assert limit_status(1000, taken, "2026-12", "hi").message == hindi
    assert limit_status(1000, taken, "2026-12").message.endswith(".")  # English unchanged


# ---------- errors ----------

def test_errors_come_back_in_the_chosen_language():
    client = TestClient(app)
    assert client.get("/api/me").json()["detail"] == "Please sign in to continue."
    assert client.get("/api/me", headers={"X-Lang": "hi"}).json()["detail"] == "आगे बढ़ने के लिए साइन इन करें।"
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(id="u", email="e", token="t")
    try:
        r = client.put("/api/udhaar/limit", json={"monthly_limit": "lots"}, headers={"X-Lang": "hi"})
        assert r.status_code == 422 and r.json()["detail"] == "कुछ डिटेल्स सही नहीं हैं। एक बार चेक करके फिर ट्राई करें।"
        assert r.json()["fields"] == ["monthly_limit"]
    finally:
        app.dependency_overrides.clear()


def test_the_website_is_allowed_to_send_the_language_header():
    r = TestClient(app).options("/api/me", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "x-lang"})
    assert r.status_code == 200 and "x-lang" in r.headers["access-control-allow-headers"].lower()


# ---------- AI insights in Hindi ----------

def test_ai_is_told_to_write_hindi_only_when_hindi_is_chosen():
    assert "Devanagari" in ai.system_prompt("hi") and ai.system_prompt("hi").startswith(ai.SYSTEM_PROMPT)
    assert ai.system_prompt("en") == ai.SYSTEM_PROMPT


def test_a_hindi_answer_is_saved_separately_from_an_english_one():
    facts = {"this_month": {"money_spent": 100}}
    assert ai.facts_hash(facts, "m", "hi") != ai.facts_hash(facts, "m", "en")


FACTS = {"this_month": {"money_spent": 16300, "money_received": 28000}, "budgets": [{"category": "Food", "over_by": 600, "limit": 5000}]}


@pytest.mark.parametrize("text", [
    "इस महीने खाने पर आपका खर्च ₹5,000 के बजट से ₹600 ऊपर है।",
    "आपको ₹28,000 मिले और अब तक ₹16,300 खर्च हुए हैं।",
])
def test_good_hindi_sentences_pass_the_checks(text):
    insights, _ = ai.validate({"insights": [{"tone": "warn", "text": text, "basis": "आपका बजट और आपका दर्ज खर्च।"}], "actions": []}, FACTS, lang="hi")
    assert [i.text for i in insights] == [text]


@pytest.mark.parametrize("text", [
    "बचे हुए पैसे म्यूचुअल फंड में डालने के बारे में सोचें।",
    "हर महीने थोड़ा सोना खरीदना अच्छा रहेगा, ₹600 से शुरू करें।",
    "अपने परिवार के लिए बीमा ज़रूर लें, यह ज़रूरी है।",
    "आपने अपनी आमदनी का आधा हिस्सा खर्च कर दिया है।",
    "आपने खाने पर लगभग पाँच हज़ार रुपये खर्च किए।",
    "आपने खाने पर ₹7,000 खर्च किए, जो बहुत ज़्यादा है।",
])
def test_hindi_product_talk_number_words_and_invented_numbers_are_dropped(text):
    assert ai.validate({"insights": [{"tone": "info", "text": text, "basis": "आपका खर्च।"}], "actions": []}, FACTS, lang="hi") == ([], [])


def test_a_bad_basis_line_is_replaced_by_a_hindi_one_in_hindi():
    insights, _ = ai.validate({"insights": [{"tone": "info", "text": "आपको ₹28,000 मिले और अब तक ₹16,300 खर्च हुए हैं।", "basis": "money_spent"}], "actions": []}, FACTS, lang="hi")
    assert insights[0].basis == "आपकी एंट्री, बजट, गोल्स और प्रोफ़ाइल के हिसाब से।"


def test_hindi_words_that_merely_contain_a_number_word_are_fine():
    # "दस्तावेज़" (document) starts with "दस" (ten) but is not a number.
    assert ai._hindi_problem("आपके दस्तावेज़ ठीक हैं") is None


def test_server_hindi_is_casual_not_formal():
    # The founder asked for everyday Hinglish, not textbook Hindi.
    formal = ("सीमा", "लक्ष्य", "योजना", "कृपया", "राशि", "व्यय", "आय ", "भुगतान", "प्रविष्टि")
    assert [v for v in HI.values() if any(w in v for w in formal)] == []
    assert "Hinglish" in ai.HINDI_INSTRUCTIONS and "सीमा" in ai.HINDI_INSTRUCTIONS  # it is told to avoid the formal words
