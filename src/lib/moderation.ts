// Checks community text (Let's Discuss posts and replies) before it goes public.
//  - Links are refused outright.
//  - Bad or suspicious words (and phone numbers) are NOT refused: the message is held and only shows
//    publicly after the admin approves it. A wrong guess therefore costs one click, never a lost message.

export type Verdict = { link: boolean; flags: string[] };

// Rude / abusive words (English and Hinglish). Matching is forgiving: capitals, f.u.c.k, f u c k, fuuuck, fvck, $hit all count.
const BAD = [
  "fuck", "fucker", "fucking", "motherfucker", "shit", "bitch", "asshole", "bastard", "dick", "pussy", "slut", "whore", "cunt", "nigga", "nigger", "retard", "faggot", "rape", "rapist",
  "madarchod", "maderchod", "behenchod", "bhenchod", "benchod", "bhosdike", "bhosdi", "bhosda", "chutiya", "chutiye", "chut", "gandu", "gaandu", "gaand", "harami", "haramkhor", "haramzada", "randi", "raand",
  "lund", "lauda", "loda", "lawda", "kutta", "kutti", "kamina", "kamine", "mkc", "bkl", "bsdk", "madarchod", "tatti", "hijra", "chakka",
];
// Words typical of spam, scams and unwanted promotion.
const SUSPICIOUS = [
  "porn", "sex", "xxx", "nude", "nudes", "onlyfans", "casino", "betting", "satta", "matka", "crypto", "bitcoin", "forex", "loan", "investment", "giveaway", "freerobux", "robux", "vbucks", "hack", "hacks", "hacked", "crack", "cracked", "telegram", "whatsapp", "sub4sub", "s4s", "promo", "earn", "scam", "fraud", "nitro", "password", "otp",
  "check my channel", "free money", "click here", "follow me", "sub for sub", "dm me", "contact me", "free gift",
];

const LEET: Record<string, string> = { "@": "a", "$": "s", "0": "o", "1": "i", "!": "i", "3": "e", "4": "a", "5": "s", "7": "t", "v": "v" };
const collapse = (w: string) => w.replace(/(.)\1+/g, "$1");

function plainOf(text: string): string {
  const base = text.normalize("NFKD").replace(/[̀-ͯ​-‏⁠﻿]/g, "").toLowerCase();
  return base.replace(/[@$013457!]/g, (c) => LEET[c] ?? c);
}

function tokensOf(plain: string): string[] {
  const words = plain.split(/[^a-z]+/).filter(Boolean);
  const out = [...words];
  // f u c k -> "fuck": join runs of single letters
  let run = "";
  for (const w of [...words, ""]) {
    if (w.length === 1) run += w;
    else { if (run.length >= 3) out.push(run); run = ""; }
  }
  return out;
}

const TLDS = "com|in|net|org|io|me|co|gg|tv|xyz|ly|app|dev|info|biz|link|site|online|ru|cc|to|be|us|uk|pk|club|shop|store|live|fun|top|vip|ws|page|pages|dev|ai|gl|gd|sh|tk|ml|ga|cf|gq|cn|de|fr|nl|br|id|ae|bd|np|lk";
const LINK_RES = [
  /https?:\/\//i,
  /\bwww\s*\./i,
  new RegExp(`[a-z0-9-]{2,}\\s*(?:\\.|\\(\\s*dot\\s*\\)|\\[\\s*dot\\s*\\]|\\s+dot\\s+)\\s*(?:${TLDS})(?![a-z])`, "i"),
  /\b(?:discord\.gg|t\.me|bit\.ly|youtu\.be|wa\.me|goo\.gl)\b/i,
];

export function hasLink(text: string): boolean {
  const t = text.normalize("NFKC").replace(/[​-‏⁠﻿]/g, "");
  return LINK_RES.some((re) => re.test(t));
}

export function parseWordList(raw: unknown): string[] {
  const src = Array.isArray(raw) ? raw.join("\n") : typeof raw === "string" ? raw : "";
  const seen = new Set<string>();
  for (const part of src.split(/[,\n]+/)) {
    const w = part.trim().toLowerCase().replace(/\s+/g, " ");
    if (w.length >= 2 && w.length <= 40) seen.add(w);
    if (seen.size >= 300) break;
  }
  return [...seen];
}

export function check(text: string, custom: string[] = []): Verdict {
  const link = hasLink(text);
  const plain = plainOf(text);
  const tokens = new Set(tokensOf(plain).map(collapse));
  const compact = collapse(plain.replace(/[^a-z]/g, ""));
  const flags = new Set<string>();

  const test = (word: string, tag: string, strongCompact: boolean) => {
    const w = word.toLowerCase();
    if (w.includes(" ")) { if (plain.replace(/\s+/g, " ").includes(w)) flags.add(tag + w); return; }
    const c = collapse(w);
    if (tokens.has(c)) { flags.add(tag + w); return; }
    // long words are also found glued inside other text (e.g. "xmadarchodx")
    if (strongCompact && c.length >= 6 && compact.includes(c)) flags.add(tag + w);
  };
  for (const w of BAD) test(w, "", true);
  for (const w of SUSPICIOUS) test(w, "", false);
  for (const w of custom) test(w, "", w.replace(/\s/g, "").length >= 6);

  // phone numbers (10+ digits, even with spaces or dashes)
  const digits = text.replace(/[^\d+]/g, " ").replace(/\s{2,}/g, " ");
  if (/(?:\+?\d[\s-]?){10,}/.test(text) || /\d{10,}/.test(digits.replace(/\s/g, ""))) flags.add("phone number");

  return { link, flags: [...flags].slice(0, 12) };
}
