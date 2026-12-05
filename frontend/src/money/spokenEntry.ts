/**
 * Turns one spoken sentence into a money entry, so the Add entry form can be filled by voice.
 *   "petrol pe 200 kharch kiye"      -> spent ₹200, Transport, "Petrol"
 *   "पेट्रोल पर 200 रुपये खर्च किए"     -> spent ₹200, Transport, "पेट्रोल"
 *   "salary 30000 aayi"              -> received ₹30,000, Salary
 *   "kal sabzi 80"                   -> spent ₹80, Groceries, yesterday
 *
 * Plain word lists, no AI. It only fills the form; the person checks everything before saving.
 * The amount is found with the same rules as Udhaar voice (parseSpoken).
 */
import { parseSpoken } from "../udhaar/voice";
import type { Kind } from "./types";

export type SpokenEntry = {
  kind: Kind | null; // null when the sentence doesn't say (the form keeps what it had)
  amount: number | null;
  category: string | null;
  description: string | null;
  daysAgo: 0 | 1 | null; // "kal"/"yesterday" = 1, "aaj"/"today" = 0, nothing said = null
  monthly: boolean; // "har mahine" / "every month": the person wants it to repeat
};

// Words are matched whole, in English, Roman Hinglish and Devanagari.
const INCOME_WORDS = [
  "salary", "sallery", "tankhwah", "tankha", "income", "received", "receive", "got", "credited", "credit", "earned", "mila", "mili", "mile",
  "aaya", "aayi", "aaye", "aya", "ayi", "pocket money", "allowance", "jeb kharch", "freelance", "bonus",
  "सैलरी", "तनख्वाह", "तनख़्वाह", "इनकम", "मिला", "मिली", "मिले", "आया", "आई", "आए", "आये", "पॉकेट मनी", "जेब खर्च", "बोनस", "फ्रीलांस", "फ़्रीलांस",
];
const EXPENSE_WORDS = [
  "spent", "spend", "paid", "pay", "bought", "buy", "kharch", "kharcha", "diye", "diya", "di", "liya", "liye", "kharida", "kharide", "bhara",
  "खर्च", "खर्चा", "दिए", "दिया", "दी", "लिया", "लिए", "खरीदा", "खरीदे", "भरा",
];

// Category words. Earlier lines win when a sentence matches more than one.
const EXPENSE_CATEGORY_WORDS: [string, string[]][] = [
  ["emi", ["emi", "loan", "kist", "kisht", "installment", "किस्त", "लोन", "ईएमआई"]],
  ["rent", ["rent", "kiraya", "kiraaya", "room rent", "pg", "किराया", "रेंट"]],
  ["medical", ["medicine", "medicines", "dawai", "dawa", "davai", "doctor", "hospital", "chemist", "pharmacy", "दवाई", "दवा", "डॉक्टर", "अस्पताल", "हॉस्पिटल", "मेडिकल"]],
  ["education", ["fees", "fee", "school", "college", "tuition", "coaching", "books", "book", "course", "kitab", "kitaab", "फीस", "स्कूल", "कॉलेज", "ट्यूशन", "कोचिंग", "किताब", "किताबें", "कोर्स"]],
  ["utilities", ["bill", "bijli", "electricity", "recharge", "mobile", "wifi", "internet", "gas", "cylinder", "water bill", "बिल", "बिजली", "रिचार्ज", "मोबाइल", "इंटरनेट", "गैस", "सिलेंडर"]],
  ["transport", ["petrol", "diesel", "auto", "bus", "metro", "train", "uber", "ola", "rapido", "taxi", "cab", "rickshaw", "ticket", "fare", "travel", "पेट्रोल", "डीज़ल", "डीजल", "ऑटो", "बस", "मेट्रो", "ट्रेन", "टैक्सी", "कैब", "रिक्शा", "टिकट"]],
  ["groceries", ["ration", "groceries", "grocery", "sabzi", "sabji", "vegetables", "vegetable", "milk", "doodh", "atta", "rice", "chawal", "dal", "daal", "kirana", "eggs", "anda", "fruits", "राशन", "सब्ज़ी", "सब्जी", "दूध", "आटा", "चावल", "दाल", "किराना", "अंडे", "फल"]],
  ["food", ["food", "khana", "lunch", "dinner", "breakfast", "nashta", "chai", "tea", "coffee", "snacks", "maggi", "zomato", "swiggy", "restaurant", "hotel", "canteen", "pizza", "burger", "खाना", "लंच", "डिनर", "नाश्ता", "चाय", "कॉफ़ी", "कॉफी", "मैगी", "कैंटीन", "होटल"]],
  ["shopping", ["shopping", "clothes", "kapde", "kapda", "shoes", "joote", "shirt", "jeans", "amazon", "flipkart", "meesho", "myntra", "शॉपिंग", "कपड़े", "कपडे", "जूते", "शर्ट"]],
  ["entertainment", ["movie", "film", "netflix", "hotstar", "party", "game", "games", "outing", "trip", "फिल्म", "मूवी", "पार्टी", "घूमना"]],
  ["family", ["family", "ghar", "mummy", "papa", "parents", "maa", "bhai", "behen", "sent home", "घर", "मम्मी", "पापा", "माँ", "मां", "भाई", "बहन", "परिवार"]],
];
const INCOME_CATEGORY_WORDS: [string, string[]][] = [
  ["salary", ["salary", "sallery", "tankhwah", "tankha", "सैलरी", "तनख्वाह", "तनख़्वाह"]],
  ["allowance", ["pocket money", "allowance", "jeb kharch", "पॉकेट मनी", "जेब खर्च"]],
  ["freelance", ["freelance", "project", "client", "part time", "part-time", "फ्रीलांस", "फ़्रीलांस", "प्रोजेक्ट", "क्लाइंट"]],
  ["business", ["business", "dukaan", "dukan", "sale", "sales", "बिज़नेस", "बिजनेस", "दुकान", "बिक्री"]],
];

const YESTERDAY = ["kal", "yesterday", "कल"];
const MONTHLY = ["every month", "each month", "monthly", "per month", "har mahine", "har mahina", "har month", "हर महीने", "हर महीना", "हर मंथ", "मंथली"];
const TODAY = ["aaj", "today", "आज"];

// Little words that carry no meaning in a description ("on", "pe", "ke liye", "rupees" etc.).
const FILLER = [
  "on", "for", "of", "the", "a", "i", "me", "my", "maine", "mene", "mujhe", "ko", "pe", "par", "pr", "mein", "me", "main", "ka", "ki", "ke",
  "ke liye", "liye", "kiye", "kiya", "kie", "hai", "hain", "ho", "gaye", "gaya", "gayi", "huye", "hue", "hua", "the", "tha", "and", "aur", "rupees", "rupee", "rs",
  "मैंने", "मेने", "मुझे", "को", "पे", "पर", "में", "का", "की", "के", "के लिए", "लिए", "किए", "किये", "किया", "है", "हैं", "हो", "गए", "गया", "गई", "हुए", "हुआ", "था", "थे", "और", "रुपये", "रुपए",
];

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A whole word or phrase: not touching other letters (works for Devanagari, whose vowel signs break \b).
const wordRe = (words: string[]) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${words.map(escape).sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\p{M}])`, "giu");

const has = (text: string, words: string[]) => wordRe(words).test(text);

function findCategory(text: string, list: [string, string[]][]): string | null {
  return list.find(([, words]) => has(text, words))?.[0] ?? null;
}

export function parseSpokenEntry(spoken: string): SpokenEntry {
  const { item, amount } = parseSpoken(spoken);
  const text = spoken.toLowerCase();

  const incomeHint = has(text, INCOME_WORDS);
  const expenseHint = has(text, EXPENSE_WORDS);
  const incomeCategory = findCategory(text, INCOME_CATEGORY_WORDS);
  let kind: Kind | null = null;
  if (incomeCategory || (incomeHint && !expenseHint)) kind = "income";
  else if (expenseHint || findCategory(text, EXPENSE_CATEGORY_WORDS)) kind = "expense";

  const category = kind === "income" ? incomeCategory : kind === "expense" ? findCategory(text, EXPENSE_CATEGORY_WORDS) : null;
  const daysAgo: 0 | 1 | null = has(text, YESTERDAY) ? 1 : has(text, TODAY) ? 0 : null;
  const monthly = has(text, MONTHLY);

  // What is left after taking out the kind, date and filler words becomes the description.
  let rest = item;
  for (const words of [MONTHLY, INCOME_WORDS, EXPENSE_WORDS, YESTERDAY, TODAY, FILLER]) rest = rest.replace(wordRe(words), " ");
  rest = rest.replace(/[.,;:!?।]+/g, " ").replace(/\s+/g, " ").trim();
  const description = rest ? (rest[0].toUpperCase() + rest.slice(1)).slice(0, 120) : null;

  return { kind, amount, category, description, daysAgo, monthly };
}
