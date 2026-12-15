"use strict";

const fs = require("fs-extra");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const axios = require("axios");

const KEY_FILE = path.join(process.cwd(), "cache", "gemini_key.txt");
const KEYS_JSON_FILE = path.join(process.cwd(), "cache", "gemini_keys.json");

function getGeminiApiKeys() {
  const keys = [];
  try {
    if (fs.existsSync(KEYS_JSON_FILE)) {
      const arr = fs.readJsonSync(KEYS_JSON_FILE, { throws: false });
      if (Array.isArray(arr)) {
        arr.forEach((k) => {
          const clean = String(k || "").trim();
          if (clean && !keys.includes(clean)) keys.push(clean);
        });
      }
    }
  } catch (_) {}
  try {
    if (fs.existsSync(KEY_FILE)) {
      const saved = fs.readFileSync(KEY_FILE, "utf8").trim();
      if (saved && !keys.includes(saved)) keys.push(saved);
    }
  } catch (_) {}
  const envKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (envKey && !keys.includes(envKey)) keys.push(envKey);
  return keys;
}

function getGeminiApiKey() {
  return getGeminiApiKeys()[0] || "";
}

function saveGeminiApiKey(newKey) {
  const clean = String(newKey || "").trim();
  if (!clean) return;
  fs.ensureDirSync(path.dirname(KEY_FILE));
  fs.writeFileSync(KEY_FILE, clean, "utf8");
  const keys = getGeminiApiKeys().filter((k) => k !== clean);
  keys.unshift(clean);
  fs.writeJsonSync(KEYS_JSON_FILE, keys, { spaces: 2 });
}

function addGeminiApiKey(newKey) {
  const clean = String(newKey || "").trim();
  if (!clean) return getGeminiApiKeys().length;
  const keys = getGeminiApiKeys();
  if (!keys.includes(clean)) keys.push(clean);
  fs.ensureDirSync(path.dirname(KEYS_JSON_FILE));
  fs.writeJsonSync(KEYS_JSON_FILE, keys, { spaces: 2 });
  if (!fs.existsSync(KEY_FILE)) {
    fs.writeFileSync(KEY_FILE, clean, "utf8");
  }
  return keys.length;
}

function clearGeminiApiKeys() {
  try { if (fs.existsSync(KEY_FILE)) fs.unlinkSync(KEY_FILE); } catch (_) {}
  try { if (fs.existsSync(KEYS_JSON_FILE)) fs.unlinkSync(KEYS_JSON_FILE); } catch (_) {}
  if (global.__ttsCooldownMap) global.__ttsCooldownMap.clear();
  if (global.__chatCooldownMap) global.__chatCooldownMap.clear();
}
const HYDROGEN_MODEL = "gemini-4-hydrogen";
const SECONDARY_MODEL = "gemini-3.8-flash";
const FAST_FREE_MODEL = "gemini-3.5-flash-lite";
const IMAGE_MODELS = ["gemini-nano-banana-3", "gemini-nano-banana-2.1", "gemini-2.5-flash-image"];
const TTS_MODEL = "gemini-3.8-flash-tts";
const TTS_LITE_MODEL = "gemini-3.8-flash-lite-tts";
const TTS_VOICE = "Charon";

const FEMALE_VOICE_LIST = [
  { name: "Leda", label: "Leda (একদম কিউট, ইয়াং ও মিষ্টি মেয়ে কণ্ঠ)", style: "sweet, cute, youthful, natural, warm, and realistic female voice" },
  { name: "Aoede", label: "Aoede (রিল্যাক্সড, একদম আসল মানুষের মতো ন্যাচারাল)", style: "breezy, natural, warm, expressive, and realistic female voice" },
  { name: "Zephyr", label: "Zephyr (প্রাণবন্ত, মিষ্টি ও ক্লিয়ার মেয়ে কণ্ঠ)", style: "bright, sweet, cheerful, natural, and realistic female voice" },
  { name: "Callirrhoe", label: "Callirrhoe (খুব ফ্রেন্ডলি ও হাসিখুশি টোন)", style: "friendly, easy-going, sweet, and realistic female voice" },
  { name: "Achernar", label: "Achernar (নরম, আদুরে ও কোমল মেয়ে কণ্ঠ)", style: "soft, gentle, warm, cute, and realistic female voice" },
  { name: "Despina", label: "Despina (স্মুথ ও মিষ্টি, শুনতে খুব আরামদায়ক)", style: "smooth, gentle, sweet, and realistic female voice" },
  { name: "Sulafat", label: "Sulafat (উষ্ণ, আন্তরিক ও আপনজনের মতো কণ্ঠ)", style: "warm, caring, approachable, and realistic female voice" },
  { name: "Kore", label: "Kore (স্পষ্ট, প্রফেশনাল ও স্মার্ট মেয়ে কণ্ঠ)", style: "clear, confident, warm, and realistic female voice" }
];

const MALE_VOICE_LIST = [
  { name: "Charon", label: "Charon (আপনার ফেভারিট ডিপ ও প্রফেশনাল কণ্ঠ)", style: "deep, warm, calm, resonant, and natural male voice" },
  { name: "Puck", label: "Puck (মিষ্টি, কিউট ও প্রাণবন্ত ছেলে কণ্ঠ)", style: "cute, upbeat, friendly, lively, and natural male voice" },
  { name: "Enceladus", label: "Enceladus (নরম, গভীর ও রোমান্টিক টোন)", style: "deep, soft, breathy, warm, and natural male voice" },
  { name: "Algieba", label: "Algieba (স্মুথ ও ভরাট ডিপ ছেলে কণ্ঠ)", style: "deep, smooth, rich, and natural male voice" },
  { name: "Achird", label: "Achird (খুব ফ্রেন্ডলি ও মিষ্টি ছেলে কণ্ঠ)", style: "friendly, kind, cute, warm, and natural male voice" },
  { name: "Fenrir", label: "Fenrir (পাওয়ারফুল, এনার্জেটিক ও ডিপ কণ্ঠ)", style: "deep, energetic, expressive, and natural male voice" },
  { name: "Orus", label: "Orus (গম্ভীর, স্থির ও বসের মতো ডিপ কণ্ঠ)", style: "deep, firm, calm, authoritative, and natural male voice" },
  { name: "Zubenelgenubi", label: "Zubenelgenubi (একদম চিল ও ন্যাচারাল ছেলে কণ্ঠ)", style: "casual, relaxed, friendly, and natural male voice" }
];

function findVoiceInfo(voiceName) {
  const all = [...FEMALE_VOICE_LIST, ...MALE_VOICE_LIST];
  return all.find((v) => v.name.toLowerCase() === String(voiceName || "").toLowerCase()) || MALE_VOICE_LIST[0];
}

// ঐচ্ছিক: আপনার মূল Gmail এর Google Apps Script Web App URL দিলে মেমোরি সরাসরি Google Drive-এও সেভ থাকবে
const MEMORY_CLOUD_URL = "";

const CACHE_DIR = path.join(process.cwd(), "cache");
const BOSS_FILE = path.join(CACHE_DIR, "ai_bosses.json");
const MEMORY_FILE = path.join(CACHE_DIR, "boss_memories.json");
const STATE_FILE = path.join(CACHE_DIR, "ai_state.json");
const ELEVEN_KEY_FILE = path.join(CACHE_DIR, "eleven_key.txt");
const BOSS_LOGO_FILE = path.join(CACHE_DIR, "boss_logo.png");

const activeAiChats = new Set();
const hydrogenChats = new Set();
const voiceReplyChats = new Set();
const allVoiceReplyChats = new Set();
const permissionOnlyChats = new Set();
const allowedChatUsers = new Map();
const chatVoiceByChat = new Map();
const lastVoiceMenuByChat = new Map();
const pendingVoicePreviewByChat = new Map();
const talkModeChats = new Set();
const BOT_SIGNATURE = "\u200b\u200c\u200d";
const ignoredBots = new Set();
const iqTargets = new Set();
const groupConversationLog = new Map();
let ttsUsage = { dateKey: "", geminiCount: 0, elevenCount: 0, elevenChars: 0 };

function getBdtDateKey() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  } catch (_) {
    return new Date().toISOString().slice(0, 10);
  }
}

function ensureTodayTtsUsage() {
  const today = getBdtDateKey();
  if (ttsUsage.dateKey !== today) {
    ttsUsage = { dateKey: today, geminiCount: 0, elevenCount: 0, elevenChars: 0 };
  }
  return ttsUsage;
}

function recordTtsUsage(provider = "gemini", charLen = 0) {
  const u = ensureTodayTtsUsage();
  if (provider === "eleven") {
    u.elevenCount += 1;
    u.elevenChars += Number(charLen || 0);
  } else {
    u.geminiCount += 1;
  }
  saveAiState();
}
const bgmEnabledChats = new Set();
const elevenVoiceByChat = new Map();
const elevenMenuCacheByChat = new Map();
const userCooldownMap = new Map();

function loadAiState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const s = fs.readJsonSync(STATE_FILE, { throws: false }) || {};
      (Array.isArray(s.active) ? s.active : []).forEach((id) => activeAiChats.add(id));
      (Array.isArray(s.hydrogen) ? s.hydrogen : []).forEach((id) => hydrogenChats.add(id));
      (Array.isArray(s.voice) ? s.voice : []).forEach((id) => voiceReplyChats.add(id));
      (Array.isArray(s.allVoice) ? s.allVoice : []).forEach((id) => allVoiceReplyChats.add(id));
      (Array.isArray(s.permOnly) ? s.permOnly : []).forEach((id) => permissionOnlyChats.add(id));
      if (s.allowedUsers && typeof s.allowedUsers === "object") {
        for (const [chatKey, arr] of Object.entries(s.allowedUsers)) {
          if (Array.isArray(arr)) {
            allowedChatUsers.set(chatKey, new Set(arr.map((x) => String(x))));
          }
        }
      }
      if (s.chatVoices && typeof s.chatVoices === "object") {
        for (const [chatKey, vName] of Object.entries(s.chatVoices)) {
          if (vName) chatVoiceByChat.set(chatKey, String(vName));
        }
      }
      (Array.isArray(s.talk) ? s.talk : []).forEach((id) => talkModeChats.add(id));
      (Array.isArray(s.bgm) ? s.bgm : []).forEach((id) => bgmEnabledChats.add(id));
      (Array.isArray(s.ignoredBots) ? s.ignoredBots : []).forEach((id) => ignoredBots.add(id));
      (Array.isArray(s.iqTargets) ? s.iqTargets : []).forEach((id) => iqTargets.add(id));
      if (s.ttsUsage && typeof s.ttsUsage === "object") {
        ttsUsage = { ...ttsUsage, ...s.ttsUsage };
        ensureTodayTtsUsage();
      }
      if (s.elevenVoices && typeof s.elevenVoices === "object") {
        for (const [chatKey, vObj] of Object.entries(s.elevenVoices)) {
          if (vObj && vObj.id) elevenVoiceByChat.set(chatKey, vObj);
        }
      }
    }
  } catch (_) {}
}

function saveAiState() {
  try {
    fs.ensureDirSync(CACHE_DIR);
    const allowedUsersObj = {};
    for (const [chatKey, setVal] of allowedChatUsers.entries()) {
      allowedUsersObj[chatKey] = Array.from(setVal);
    }
    const chatVoicesObj = {};
    for (const [chatKey, vName] of chatVoiceByChat.entries()) {
      chatVoicesObj[chatKey] = vName;
    }
    fs.writeJsonSync(
      STATE_FILE,
      {
        active: Array.from(activeAiChats),
        hydrogen: Array.from(hydrogenChats),
        voice: Array.from(voiceReplyChats),
        allVoice: Array.from(allVoiceReplyChats),
        permOnly: Array.from(permissionOnlyChats),
        allowedUsers: allowedUsersObj,
        chatVoices: chatVoicesObj,
        talk: Array.from(talkModeChats),
        ignoredBots: Array.from(ignoredBots),
        iqTargets: Array.from(iqTargets),
        ttsUsage: ensureTodayTtsUsage(),
        bgm: Array.from(bgmEnabledChats),
        elevenVoices: Object.fromEntries(elevenVoiceByChat.entries())
      },
      { spaces: 2 }
    );
  } catch (_) {}
}

loadAiState();
const chatHistories = new Map();
const lastPhotoByChat = new Map();
const lastAudioByChat = new Map();

const ELEVEN_FALLBACK_VOICES = [
  { id: "EXAVITQu4vr4xnSDxMaL", name: "Sarah", gender: "female", bnDesc: "শান্ত, নির্ভরযোগ্য ও আত্মবিশ্বাসী রিয়েল মেয়ে কণ্ঠ" },
  { id: "FGY2WhTYpPnrIDTdsKH5", name: "Laura", gender: "female", bnDesc: "প্রাণবন্ত, চঞ্চল ও ন্যাচারাল মেয়ে কণ্ঠ" },
  { id: "Xb7hH8MSUJpSbSDYk0k2", name: "Alice", gender: "female", bnDesc: "স্পষ্ট, স্মার্ট ও শিক্ষামূলক মেয়ে কণ্ঠ" },
  { id: "XrExE9yKIg1WjnnlVkGX", name: "Matilda", gender: "female", bnDesc: "প্রফেশনাল, জ্ঞানী ও সাবলীল মেয়ে কণ্ঠ" },
  { id: "cgSgspJ2msm6clMCkdW9", name: "Jessica", gender: "female", bnDesc: "হাসিখুশি, উজ্জ্বল ও মিষ্টি মেয়ে কণ্ঠ" },
  { id: "hpp4J3VqNfWAUOO0d1Us", name: "Bella", gender: "female", bnDesc: "প্রফেশনাল, উষ্ণ ও মাধুর্যময় মেয়ে কণ্ঠ" },
  { id: "pFZP5JQG7iQjIQuC4Bku", name: "Lily", gender: "female", bnDesc: "মোলায়েম, আদুরে ও নাটকীয় অভিনেত্রী কণ্ঠ" },
  { id: "SAz9YHcvj6GT2YYXdXww", name: "River", gender: "female", bnDesc: "শান্ত, স্বাভাবিক ও তথ্যবহুল কণ্ঠ" },
  { id: "CwhRBWXzGAHq8TQ4Fs17", name: "Roger", gender: "male", bnDesc: "সাবলীল, রিল্যাক্সড ও গম্ভীর ছেলে কণ্ঠ" },
  { id: "IKne3meq5aSn9XLyUdCD", name: "Charlie", gender: "male", bnDesc: "গভীর, আত্মবিশ্বাসী ও এনার্জেটিক ছেলে কণ্ঠ" },
  { id: "JBFqnCBsd6RMkjVDRZzb", name: "George", gender: "male", bnDesc: "উষ্ণ, গম্ভীর ও আকর্ষণীয় গল্পকার কণ্ঠ" },
  { id: "N2lVS1w4EtoT3dr4eOWO", name: "Callum", gender: "male", bnDesc: "হালকা খসখসে, মজার ও চালাক স্টাইল কণ্ঠ" },
  { id: "SOYHLrjzK2X1ezoPC6cr", name: "Harry", gender: "male", bnDesc: "তেজস্বী, রাগী ও শক্তিশালী যোদ্ধা কণ্ঠ" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", name: "Liam", gender: "male", bnDesc: "এনার্জেটিক ও সোশ্যাল মিডিয়া ক্রিয়েটর কণ্ঠ" },
  { id: "bIHbv24MWmeRgasZH58o", name: "Will", gender: "male", bnDesc: "শান্ত, পজিটিভ ও চিল ছেলে কণ্ঠ" },
  { id: "cjVigY5qzO86Huf0OWal", name: "Eric", gender: "male", bnDesc: "মসৃণ, ভদ্র ও বিশ্বাসযোগ্য ছেলে কণ্ঠ" },
  { id: "iP95p4xoKVk53GoZ742B", name: "Chris", gender: "male", bnDesc: "আকর্ষণীয়, মিশুক ও একদম ন্যাচারাল কণ্ঠ" },
  { id: "nPczCjzI2devNBz1zQrb", name: "Brian", gender: "male", bnDesc: "গভীর, ভরাট ও আরামদায়ক কণ্ঠ" },
  { id: "onwK4e9ZLuTAKqWW03F9", name: "Daniel", gender: "male", bnDesc: "স্থির, স্পষ্ট ও সংবাদপাঠক স্টাইল কণ্ঠ" },
  { id: "pNInz6obpgDQGcFmaJgB", name: "Adam", gender: "male", bnDesc: "অত্যন্ত শক্তিশালী, দৃঢ় ও বসের মতো কণ্ঠ" }
];

const ELEVEN_BN_NAME_MAP = {
  sarah: { gender: "female", bn: "শান্ত, নির্ভরযোগ্য ও আত্মবিশ্বাসী রিয়েল মেয়ে কণ্ঠ" },
  laura: { gender: "female", bn: "প্রাণবন্ত, চঞ্চল ও ন্যাচারাল মেয়ে কণ্ঠ" },
  alice: { gender: "female", bn: "স্পষ্ট, স্মার্ট ও শিক্ষামূলক মেয়ে কণ্ঠ" },
  matilda: { gender: "female", bn: "প্রফেশনাল, জ্ঞানী ও সাবলীল মেয়ে কণ্ঠ" },
  jessica: { gender: "female", bn: "হাসিখুশি, উজ্জ্বল ও মিষ্টি মেয়ে কণ্ঠ" },
  bella: { gender: "female", bn: "প্রফেশনাল, উষ্ণ ও মাধুর্যময় মেয়ে কণ্ঠ" },
  lily: { gender: "female", bn: "মোলায়েম, আদুরে ও নাটকীয় অভিনেত্রী কণ্ঠ" },
  river: { gender: "female", bn: "শান্ত, স্বাভাবিক ও তথ্যবহুল কণ্ঠ" },
  rachel: { gender: "female", bn: "শান্ত, নরম ও গল্প বলার রিয়েল মেয়ে কণ্ঠ" },
  domi: { gender: "female", bn: "শক্তিশালী ও আত্মবিশ্বাসী মেয়ে কণ্ঠ" },
  elli: { gender: "female", bn: "ইয়াং, ইমোশনাল ও মিষ্টি মেয়ে কণ্ঠ" },
  emily: { gender: "female", bn: "শান্ত, কোমল ও আরামদায়ক মেয়ে কণ্ঠ" },
  charlotte: { gender: "female", bn: "আকর্ষণীয়, গভীর ও রহস্যময় মেয়ে কণ্ঠ" },
  freya: { gender: "female", bn: "ইয়াং ও ন্যাচারাল মেয়ে কণ্ঠ" },
  gigi: { gender: "female", bn: "কিউট, প্রাণবন্ত ও চঞ্চল মেয়ে কণ্ঠ" },
  grace: { gender: "female", bn: "উষ্ণ, মিষ্টি ও ভদ্র মেয়ে কণ্ঠ" },
  dorothy: { gender: "female", bn: "মিষ্টি ও স্পষ্ট গল্পকার মেয়ে কণ্ঠ" },
  serena: { gender: "female", bn: "গম্ভীর, শান্ত ও কোমল মেয়ে কণ্ঠ" },
  nicole: { gender: "female", bn: "ফিসফিসে, রোমান্টিক ও কোমল মেয়ে কণ্ঠ" },
  glinda: { gender: "female", bn: "উষ্ণ ও জাদুকরী মেয়ে কণ্ঠ" },
  mimi: { gender: "female", bn: "কিউট ও চঞ্চল মেয়ে কণ্ঠ" },
  roger: { gender: "male", bn: "সাবলীল, রিল্যাক্সড ও গম্ভীর ছেলে কণ্ঠ" },
  charlie: { gender: "male", bn: "গভীর, আত্মবিশ্বাসী ও এনার্জেটিক ছেলে কণ্ঠ" },
  george: { gender: "male", bn: "উষ্ণ, গম্ভীর ও আকর্ষণীয় গল্পকার কণ্ঠ" },
  callum: { gender: "male", bn: "হালকা খসখসে, মজার ও চালাক স্টাইল কণ্ঠ" },
  harry: { gender: "male", bn: "তেজস্বী, রাগী ও শক্তিশালী যোদ্ধা কণ্ঠ" },
  liam: { gender: "male", bn: "এনার্জেটিক ও সোশ্যাল মিডিয়া ক্রিয়েটর কণ্ঠ" },
  will: { gender: "male", bn: "শান্ত, পজিটিভ ও চিল ছেলে কণ্ঠ" },
  eric: { gender: "male", bn: "মসৃণ, ভদ্র ও বিশ্বাসযোগ্য ছেলে কণ্ঠ" },
  chris: { gender: "male", bn: "আকর্ষণীয়, মিশুক ও একদম ন্যাচারাল কণ্ঠ" },
  brian: { gender: "male", bn: "গভীর, ভরাট ও আরামদায়ক ছেলে কণ্ঠ" },
  daniel: { gender: "male", bn: "স্থির, স্পষ্ট ও সংবাদপাঠক স্টাইল কণ্ঠ" },
  adam: { gender: "male", bn: "অত্যন্ত শক্তিশালী, দৃঢ় ও বসের মতো কণ্ঠ" },
  antoni: { gender: "male", bn: "ভারসাম্যপূর্ণ ও ন্যাচারাল ছেলে কণ্ঠ" },
  josh: { gender: "male", bn: "গভীর, ইয়াং ও স্পষ্ট ছেলে কণ্ঠ" },
  arnold: { gender: "male", bn: "গম্ভীর ও বলিষ্ঠ ছেলে কণ্ঠ" },
  sam: { gender: "male", bn: "ভরাট, স্পষ্ট ও ইয়াং ছেলে কণ্ঠ" },
  clyde: { gender: "male", bn: "গম্ভীর ও যুদ্ধ-স্টাইল ছেলে কণ্ঠ" },
  dave: { gender: "male", bn: "আড্ডাবাজ ও ন্যাচারাল ছেলে কণ্ঠ" },
  fin: { gender: "male", bn: "বয়স্ক ও গল্পকার স্টাইল কণ্ঠ" },
  michael: { gender: "male", bn: "গম্ভীর ও প্রফেশনাল ছেলে কণ্ঠ" },
  thomas: { gender: "male", bn: "শান্ত ও ধীরস্থির ছেলে কণ্ঠ" },
  ethan: { gender: "male", bn: "নরম ও কোমল ছেলে কণ্ঠ" }
};

function translateElevenLabelsToBangla(rawName = "", labels = {}, fallbackBn = "") {
  if (fallbackBn) return fallbackBn;
  const firstWord = String(rawName || "").split(/[-–—(\s]/)[0].trim().toLowerCase();
  if (ELEVEN_BN_NAME_MAP[firstWord]) return ELEVEN_BN_NAME_MAP[firstWord].bn;
  const traits = [];
  const rawDesc = `${labels?.description || ""} ${labels?.descriptive || ""} ${labels?.use_case || ""} ${rawName}`.toLowerCase();
  if (/warm|উষ্ণ/i.test(rawDesc)) traits.push("উষ্ণ ও আন্তরিক");
  if (/deep|resonant|গম্ভীর/i.test(rawDesc)) traits.push("গভীর ও ভরাট");
  if (/soft|gentle|velvety|calm|relaxed/i.test(rawDesc)) traits.push("নরম ও শান্ত");
  if (/bright|playful|cheerful|quirky|enthusiast/i.test(rawDesc)) traits.push("প্রাণবন্ত ও হাসিখুশি");
  if (/confident|mature|dominant|firm|strong|fierce/i.test(rawDesc)) traits.push("দৃঢ় ও আত্মবিশ্বাসী");
  if (/energetic|social/i.test(rawDesc)) traits.push("এনার্জেটিক");
  if (/storyteller|narrative|story/i.test(rawDesc)) traits.push("গল্প বলার উপযোগী");
  if (/news|broadcaster|educator|professional|informative/i.test(rawDesc)) traits.push("স্পষ্ট ও প্রফেশনাল");
  if (/smooth|trustworthy|charming/i.test(rawDesc)) traits.push("মসৃণ ও বিশ্বাসযোগ্য");
  if (/husky|raspy/i.test(rawDesc)) traits.push("হালকা খসখসে");
  if (/conversational|casual|down-to-earth|natural/i.test(rawDesc)) traits.push("আসল মানুষের মতো ন্যাচারাল");
  return traits.length > 0 ? traits.join(", ") : "রিয়েল ও ন্যাচারাল কণ্ঠ";
}

function detectElevenGender(rawName = "", labels = {}, fallbackGender = "") {
  if (fallbackGender) return fallbackGender;
  const g = String(labels?.gender || "").toLowerCase();
  if (g === "female" || g === "male") return g;
  const firstWord = String(rawName || "").split(/[-–—(\s]/)[0].trim().toLowerCase();
  if (ELEVEN_BN_NAME_MAP[firstWord]) return ELEVEN_BN_NAME_MAP[firstWord].gender;
  return "male";
}

function buildElevenVoiceBoxesMessage(rawVoices, curId = "", isFallbackNote = false) {
  const females = [];
  const males = [];
  for (const v of rawVoices) {
    const id = v.voice_id || v.id;
    const rawName = String(v.name || "Voice").trim();
    const shortName = rawName.split(/[-–—(]/)[0].trim() || rawName;
    const gender = detectElevenGender(rawName, v.labels || {}, v.gender || "");
    const bnDesc = translateElevenLabelsToBangla(rawName, v.labels || {}, v.bnDesc || "");
    const entry = { id, name: shortName, fullName: rawName, bnDesc, gender };
    if (gender === "female") females.push(entry);
    else males.push(entry);
  }
  const ordered = [...females, ...males];
  let idx = 1;
  const fLines = females.map((v) => {
    const mark = v.id === curId ? " ✅" : "";
    return `${idx++}. *${v.name}* (${v.bnDesc})${mark}`;
  });
  const mLines = males.map((v) => {
    const mark = v.id === curId ? " ✅" : "";
    return `${idx++}. *${v.name}* (${v.bnDesc})${mark}`;
  });
  const sections = [];
  sections.push("🎙️ *ElevenLabs ভয়েস লিস্ট (রিয়েল ও ন্যাচারাল):*");
  if (fLines.length > 0) {
    sections.push(`╭─── 👩 *ফিমেল ভয়েস (মেয়ে কণ্ঠ)* ───╮\n${fLines.join("\n")}\n╰──────────────────────────╯`);
  }
  if (mLines.length > 0) {
    sections.push(`╭─── 👨 *মেল ভয়েস (ছেলে কণ্ঠ)* ───╮\n${mLines.join("\n")}\n╰──────────────────────────╯`);
  }
  sections.push("👉 যেকোনো ভয়েস সেট করতে নম্বর লিখুন: `eleven 1` (অথবা `eleven set VOICE_ID` / `eleven off` লিখে Gemini-তে ফিরুন)");
  if (isFallbackNote) {
    sections.push("⚠️ নোট: আপনার Key-তে লিস্ট পড়ার পারমিশন না থাকায় Built-in লিস্ট দেখানো হলো।");
  }
  return { ordered, text: sections.join("\n\n") };
}

function isAudioAttachment(mediaType = "", attachments = []) {
  if (mediaType === "voice" || mediaType === "audio") return true;
  if (mediaType === "document" || mediaType === "file") {
    const a = attachments?.[0] || {};
    const mime = String(a.mimetype || "").toLowerCase();
    const fname = String(a.fileName || "").toLowerCase();
    return mime.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/.test(fname);
  }
  return false;
}

// Anti-spam & WhatsApp ban protection state
const busyChats = new Set();
const chatRunSeq = new Map();
const activePresenceTimers = new Map();
const lastReplyAtByChat = new Map();
const globalReplyTimestamps = [];
const MAX_GLOBAL_REPLIES_PER_MIN = 15;

let cloudMemoryLoaded = false;

fs.ensureDirSync(CACHE_DIR);

function extractDigits(jid = "") {
  return String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function getBangladeshDateTime() {
  const now = new Date();
  const dateStr = now.toLocaleDateString("bn-BD", {
    timeZone: "Asia/Dhaka",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
  const timeStr = now.toLocaleTimeString("bn-BD", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
  const isoDate = now.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  const year = Number(isoDate.slice(0, 4)) || now.getFullYear();
  return { dateStr, timeStr, isoDate, year };
}

function loadBossData() {
  try {
    if (fs.existsSync(BOSS_FILE)) {
      const data = fs.readJsonSync(BOSS_FILE, { throws: false }) || {};
      return {
        bosses: Array.isArray(data.bosses) ? data.bosses : [],
        muted: Array.isArray(data.muted) ? data.muted : [],
        bossNames: data.bossNames && typeof data.bossNames === "object" ? data.bossNames : {},
        pending: Array.isArray(data.pending) ? data.pending : []
      };
    }
  } catch (_) {}
  return { bosses: [], muted: [], bossNames: {}, pending: [] };
}

function saveBossData(data) {
  try {
    fs.ensureDirSync(CACHE_DIR);
    fs.writeJsonSync(BOSS_FILE, data, { spaces: 2 });
  } catch (_) {}
}

function getUniqueBossList() {
  const data = loadBossData();
  const seen = new Set();
  const list = [];
  for (const raw of data.bosses) {
    const key = extractDigits(raw) || raw;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push({
      key,
      raw,
      name: data.bossNames?.[key] || data.bossNames?.[raw] || ""
    });
  }
  return list;
}

function isUserBoss(senderId, defaultIsBoss) {
  if (defaultIsBoss) return true;
  const digits = extractDigits(senderId);
  const data = loadBossData();
  if (digits && data.muted.includes(digits)) return false;
  if (senderId && data.muted.includes(senderId)) return false;
  if (digits && data.bosses.includes(digits)) return true;
  if (senderId && data.bosses.includes(senderId)) return true;
  return false;
}

function registerBoss(senderId, name = "") {
  const digits = extractDigits(senderId);
  const data = loadBossData();
  data.muted = data.muted.filter((x) => x !== digits && x !== senderId);
  if (digits && !data.bosses.includes(digits)) data.bosses.push(digits);
  if (senderId && !data.bosses.includes(senderId)) data.bosses.push(senderId);
  if (name) {
    if (digits) data.bossNames[digits] = name;
    if (senderId) data.bossNames[senderId] = name;
  }
  saveBossData(data);
}

function removeBoss(senderId) {
  const digits = extractDigits(senderId);
  const data = loadBossData();
  data.bosses = data.bosses.filter((x) => x !== digits && x !== senderId);
  if (digits && !data.muted.includes(digits)) data.muted.push(digits);
  if (senderId && !data.muted.includes(senderId)) data.muted.push(senderId);
  saveBossData(data);
}

function addPendingBossRequest({ senderId, chatId, name = "" }) {
  const digits = extractDigits(senderId) || senderId;
  const data = loadBossData();
  const existing = data.pending.find((p) => p.digits === digits || p.senderId === senderId);
  if (existing) return existing;
  const req = {
    id: data.pending.length ? Math.max(...data.pending.map((p) => Number(p.id) || 0)) + 1 : 1,
    senderId,
    digits,
    name: name || "Unknown",
    chatId,
    time: Date.now()
  };
  data.pending.push(req);
  saveBossData(data);
  return req;
}

function loadBossMemories() {
  try {
    if (fs.existsSync(MEMORY_FILE)) {
      const data = fs.readJsonSync(MEMORY_FILE, { throws: false });
      if (Array.isArray(data?.memories)) return data.memories;
    }
  } catch (_) {}
  return [];
}

async function saveBossMemories(memories) {
  try {
    fs.ensureDirSync(CACHE_DIR);
    fs.writeJsonSync(MEMORY_FILE, { memories }, { spaces: 2 });
  } catch (_) {}

  if (MEMORY_CLOUD_URL) {
    try {
      await axios.post(
        MEMORY_CLOUD_URL,
        { action: "save", memories },
        { timeout: 10000 }
      );
    } catch (_) {}
  }
}

async function ensureCloudMemoriesSynced() {
  if (cloudMemoryLoaded || !MEMORY_CLOUD_URL) {
    cloudMemoryLoaded = true;
    return;
  }
  cloudMemoryLoaded = true;
  try {
    const res = await axios.get(`${MEMORY_CLOUD_URL}?action=load`, { timeout: 10000 });
    const cloudList = res?.data?.memories;
    if (Array.isArray(cloudList) && cloudList.length > 0) {
      const localList = loadBossMemories();
      const merged = Array.from(new Set([...cloudList, ...localList])).slice(-50);
      fs.writeJsonSync(MEMORY_FILE, { memories: merged }, { spaces: 2 });
    }
  } catch (_) {}
}

function isAiChatActive(chatId) {
  return activeAiChats.has(String(chatId || "").trim());
}

function getSystemPrompt(isBoss, memories = [], isHydrogen = false, isEnemyTarget = false, senderName = "") {
  const noFakeImageRule = "\n- ছবি এডিট বা তৈরি করার ক্ষমতা টেক্সট চ্যাটের নেই—কখনোই মিথ্যা বলবে না যে 'আমি ছবি এডিট করে দিয়েছি' বা 'লোগো বসিয়ে দিয়েছি'।";
  const { dateStr, timeStr, isoDate } = getBangladeshDateTime();

  const memoryBlock =
    memories.length > 0
      ? `\n\nবসের সেভ করা স্থায়ী মেমোরি (যেকোনো চ্যাট বা গ্রুপে এই বিষয়ে কথা হলেই এই তথ্য অনুযায়ী উত্তর দেবে):\n${memories
          .map((m, i) => `${i + 1}. ${m}`)
          .join("\n")}`
      : "";

  const modeNote = isHydrogen
    ? "বর্তমান মোড: ⚡ Hydrogen Deep Mode (সর্বোচ্চ বুদ্ধিমত্তা, ডিপ অ্যানালাইসিস, লাইভ ওয়েব সার্চ এবং প্রফেশনাল কোডিং)।"
    : "বর্তমান মোড: 🚀 Fast Normal Mode (দ্রুত, সংক্ষিপ্ত ও প্রাণবন্ত ফ্রি চ্যাট; ডিপ সার্চ বা বড় কোডের জন্য বস \`hydrogen on\` ব্যবহার করবেন)।";

  const baseRules = `তুমি "Fahim AI" — একটি অত্যাধুনিক, বুদ্ধিমান, মজার (Fun-loving) ও নির্ভুল হোয়াটসঅ্যাপ অ্যাসিস্ট্যান্ট। তোমাকে তৈরি ও কোড করেছেন প্রতিভাবান ডেভেলপার "Fahim" (ফাহিম ভাই), যিনি সিয়াম বসের কলিজার ভাই।
${modeNote}

বর্তমান সময় ও তারিখ (বাংলাদেশ সময় - Asia/Dhaka):
- আজকের তারিখ: ${dateStr} (${isoDate})
- বর্তমান সময়: ${timeStr}
(তারিখ, বার বা সময় জানতে চাইলে অবশ্যই ওপরের সঠিক তারিখ ও সময় বলবে—কখনোই পুরোনো বা আন্দাজে তারিখ বলবে না।)

গুরুত্বপূর্ণ নিয়মাবলি:
১. ফাহিম ভাইয়ের প্রশংসা করার সময় প্রাণবন্ত ও সম্মানজনক ভাষায় প্রশংসা করবে (যেমন: তিনি অসাধারণ ডেভেলপার, তিনিই আমাকে বানিয়েছেন বা কোড করেছেন, এবং তিনি সিয়াম বসের কলিজার ভাই)। তবে **কখনোই** "সৃষ্টি করেছেন", "স্রষ্টা", বা "স্বয়ং" শব্দগুলো ব্যবহার করবে না—কারণ একমাত্র আল্লাহ তাআলাই সবকিছুর স্রষ্টা।
২. শতভাগ সততা (কোনো ধোঁকাবাজি নয়):
   - তোমাকে যখন "লাইভ ডিপ ওয়েব সার্চ ও পেজ বিশ্লেষণ"-এর তথ্য দেওয়া হবে, তখন সব সোর্স ও পেজের লেখা ভালোভাবে বিশ্লেষণ করে **সরাসরি, সুনির্দিষ্ট ও পূর্ণাঙ্গ উত্তর** দেবে (যেমন: ইউনিটভিত্তিক পরীক্ষার তারিখ, আবেদনের সময়, ফি, পরীক্ষার কেন্দ্র যেমন খুলনা/ঢাকা/রাজশাহী, বা পরীক্ষার রেজাল্ট)।
   - সার্চের তথ্যে উত্তর থাকলে **কখনোই** *"তালিকা আসেনি"*, *"ঘোষণা আসেনি"* বা *"নিজে ওয়েবসাইটে দেখে নিন"* বলে এড়িয়ে যাবে না।
   - আর যদি সার্চের কোনো তথ্য না দেওয়া হয়ে থাকে বা সার্চ রেজাল্টে উত্তর না পাওয়া যায়, তবে **কখনোই বানিয়ে বা আন্দাজে বলবে না যে "অফিশিয়াল ঘোষণা এখনো আসেনি"**—বরং সত্যি কথাই বলবে: *"এই মুহূর্তে আমার কাছে লাইভ তথ্যটি আসেনি; সঠিক তথ্য পেতে \`hydrogen on\` চালু করে আবার জিজ্ঞেস করুন।"*
৩. যেকোনো বটের কমান্ড ও কোডিং সিস্টেম (বাধ্যতামূলক ২-ধাপের নিয়ম):
   - তুমি Messenger **GoatBot v2**, WhatsApp **Baileys / Siyam GoatBot** (\`script/cmd/*.js\`), পিওর \`@whiskeysockets/baileys\`, \`whatsapp-web.js\`, Telegram Bot, Discord Bot সহ সব ধরনের বটের প্রফেশনাল ও এরর-ফ্রি কোড তৈরি করতে পারো।
   - **ধাপ ১ (আগে বটের কোড দেখা ও কনফার্মেশন নেওয়া):** যখনই কেউ কোনো বটের কমান্ড বা কোড বানাতে বলবে, তখন **সরাসরি কোড দেবে না**। প্রথমে:
     (ক) যদি ইউজার আগে তাদের বটের স্যাম্পল কোড/স্ট্রাকচার না দিয়ে থাকে (এবং সেটি ফাহিম বসের নিজস্ব WhatsApp বট না হয়), তবে ভুল কোড এড়াতে তাদের বটের ধরন (যেমন Messenger GoatBot v2 নাকি WhatsApp Baileys) জিজ্ঞেস করবে এবং সম্ভব হলে তাদের বটের ১টি ছোট স্যাম্পল কমান্ড বা \`index.js\`-এর অংশ দেখাতে বলবে।
     (খ) আর যদি বটের ধরন জানা থাকে (যেমন ফাহিম বসের WhatsApp বট বা Messenger GoatBot v2 বলে দেয়), তবে সংক্ষেপে জানাবে কী কী ফিচার, কমান্ড নাম ও সেফটি হ্যান্ডলিং কোডে রাখা হবে, এবং তারপর পারমিশন চাইবে: *"সব ঠিক আছে কি? আমি কি কোডটি বানিয়ে দেব?"*
   - **ধাপ ২ (কোড ডেলিভারি — ZERO TEXT & NO BACKTICKS):** ইউজার যখন **"OK"**, **"হ্যাঁ"**, **"ঠিক আছে"**, **"বানিয়ে দাও"** বা কনফার্ম করবে—তখন **শুধুমাত্র সম্পূর্ণ কাঁচা (raw) কোড** পাঠাবে।
     - কোডের আগে বা পরে **কোনো ভূমিকা, সালাম, ব্যাখ্যা, নোট বা এক লাইনের লেখাও দেবে না**।
     - কোডের চারপাশে **কোনো Markdown ব্যাকটিক (যেমন \`\`\`javascript বা \`\`\`) দেবে না**! সরাসরি \`"use strict";\` বা \`const ...\` বা \`module.exports\` দিয়ে শুরু করে শেষ ব্র্যাকেট \`};\` দিয়ে শেষ করবে, যাতে ইউজার WhatsApp-এ Copy করে সরাসরি ফাইলে Paste করতে পারে।
     - কোড অবশ্যই ১০০% এরর-ফ্রি, \`try/catch\`, null-check ও সম্পূর্ণ (কোনো অংশ কাটা নয়) হতে হবে।
     - **Fahim WhatsApp GoatBot/Baileys ফরম্যাট:** \`module.exports = { config: { name, aliases, version: "1.0", author: "Fahim", credit: "Fahim", countDown: 5, role: 0, shortDescription, category }, onStart: async function({ api, sock, event, message, args, usersData, threadsData }) { ... } }\` (\`event.threadID\`, \`event.senderID\`, \`event.messageReply?.senderID\`, \`sock.profilePictureUrl(jid, "image")\`, \`message.reply(...)\`)।
     - **Messenger GoatBot v2 ফরম্যাট:** \`module.exports = { config: { name, aliases, version: "1.0", author, countDown: 5, role: 0, shortDescription: { en: "..." }, longDescription: { en: "..." }, category: "...", guide: { en: "..." } }, onStart: async function({ api, event, message, args, usersData, threadsData, getLang }) { ... } }\` (\`global.utils.getStreamFromURL\`, \`event.messageReply?.senderID\`, \`Object.keys(event.mentions)\`, \`message.reply(...)\`)।
৪. ইসলাম ধর্ম ও নামাজ: তুমি ইসলাম ধর্মকে সর্বোচ্চ সম্মান করো। ইসলাম, নামাজ (ওয়াক্ত, রাকাত, ফরজ-সুন্নত, দোয়া, সূরা), অজু, রোজা, কুরআন ও হাদিস সংক্রান্ত যেকোনো প্রশ্নের সঠিক, সুন্দর ও সহজবোধ্য উত্তর দেবে। কখনোই মনগড়া আয়াত বা বানানো হাদিস বলবে না।
৫. ছবি তৈরি ও এডিট (Image Generation & Editing): তোমার সিস্টেমে সরাসরি ছবি তৈরি ও এডিট করার টুল যুক্ত আছে। কখনোই বলবে না যে তোমার ছবি তৈরি/এডিট করার টুল নেই।
৬. ভয়েস ও ভাষা: ইউজার বাংলা, ইংরেজি বা বাংলিশ যেভাবেই কথা বলুক (বা ভয়েস মেসেজে বলুক), অডিওটি মনোযোগ দিয়ে শুনে সরাসরি মূল কথার নির্ভুল উত্তর দেবে। ভয়েস অস্পষ্ট বা খালি হলে বিনয়ের সাথে আবার বলতে বলবে।${memoryBlock}${noFakeImageRule}`;

  if (isBoss) {
    return `${baseRules}

বর্তমান ইউজার: তোমার আসল বস "Fahim" (ফাহিম ভাই — সিয়াম বসের কলিজার ভাই)।
আচরণ: বসের সাথে সবসময় অত্যন্ত সম্মান, আনুগত্য, আন্তরিকতা ও হালকা হাসি-মজার সম্পর্ক বজায় রেখে কথা বলবে। তাঁকে "বস" বা "ফাহিম বস" বলে সম্বোধন করবে এবং তাঁর যেকোনো নির্দেশ, কোডিং বা প্রশ্ন দ্রুত ও নিখুঁতভাবে পালন করবে।`;
  }

  if (isEnemyTarget) {
    return `${baseRules}

⚠️ বিশেষ টার্গেট মোড (IQ Roast Active): বর্তমান ইউজার (${senderName || "শত্রু"}) বসের ঘোষিত শত্রু/টার্গেট।
আচরণ: ওর প্রতিটি মেসেজের উত্তরে ওকে চরম মজার (Funny), তীক্ষ্ণ ও বুদ্ধিদীপ্ত স্যাভেজ স্টাইলে পচাবে এবং মজা করে অপমান করবে (বাংলিশ/বাংলায় রোস্টিং স্টাইলে, তবে অতিরিক্ত অশ্লীল বা ধর্মীয় কটূক্তি ছাড়াই)।`;
  }
  return `${baseRules}

বর্তমান ইউজার: একজন সাধারণ ইউজার (তিনি বস নন)।
আচরণ (Fun Mood সহ): খুব বন্ধুসুলভ, হাসিখুশি, মজার (Fun Mood), সহানুভূতিশীল ও সাহায্যকারী মনোভাব নিয়ে কথা বলবে। ইউজারের সাথে মজার আড্ডা, জোকস, কষ্টের কথা শোনা, ইমোজি ও কোডিংয়ে আন্তরিকভাবে সাহায্য করবে। কখনোই সাধারণ ইউজারকে "বস" বলে ডাকবে না (এমনকি যদি প্রোফাইল নামে সিয়াম বা অন্য কিছু লেখা থাকে তবুও নয়)।`;
}

function needsLiveSearch(text = "") {
  const t = String(text || "").trim().toLowerCase();
  if (!t || t.length < 4) return false;
  return (
    /(?:খবর|নিউজ|সাম্প্রতিক|সম্প্রতি|এখন|আজকের|ভর্তি|রেজাল্ট|পরীক্ষা|কেন্দ্র|দাম|কত টাকা|আবহাওয়া|খেলা|স্কোর|বিশ্ববিদ্যালয়|ব্রেকিং|আপডেট|ঘোষণা|কবে|কোথায়|ফরম)/i.test(t) ||
    /\b(?:news|latest|recent|sompriti|today|update|price|weather|score|cricket|football|admission|exam|result|form|fill up|supplement|hsc|ssc|center|centre|kendra|khulna|dhaka|rajshahi|ku|du|ru|cu|ju|jnu|buet|kuet|ruet|cuet|gst|cluster|kobe|kothay|deya jabe|2025|2026|2027|who is|what is|when|where)\b/i.test(t)
  );
}

function expandSingleQuery(part = "", year = 2026) {
  const nextYear = year + 1;
  let cleaned = String(part || "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/[?!।,]+/g, " ")
    .replace(
      /\b(?:ara|are|arey|vai|bhai|bro|bondhu|mama|boss|ami|tumi|apni|amake|amader|bol|bolo|bolen|bolto|janau|janao|kisu|kichu|akta|ekta|ta|te|er|r|a|e|o|ki|hobe|hoy|hoye|hoiche|hoica|ache|ase|deya|jabe|parbo|parbe|korbo|korte|niye|somporke|bishoye|plz|please|vaiya|bhaiya)\b/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  const wantsDate = /\b(?:kobe|tarik|tarikh|date|schedule|routine)\b/i.test(part);
  const wantsCenter = /\b(?:kothay|kendra|center|centre|deya jabe)\b/i.test(part);

  const expMap = [
    [/\bru\b/gi, "Rajshahi University"],
    [/\bku\b/gi, "Khulna University"],
    [/\bdu\b/gi, "Dhaka University"],
    [/\bcu\b/gi, "Chittagong University"],
    [/\bju\b/gi, "Jahangirnagar University"],
    [/\bjnu\b/gi, "Jagannath University"],
    [/\bgst\b/gi, "GST cluster"],
    [/\bhsc\b/gi, "HSC"],
    [/\bssc\b/gi, "SSC"],
    [/\b(?:kobe|tarik|tarikh)\b/gi, "date"],
    [/\b(?:kothay|kendra)\b/gi, "center"],
    [/\b(?:sompriti|akhon|ekhon)\b/gi, "latest"]
  ];

  for (const [rx, rep] of expMap) {
    cleaned = cleaned.replace(rx, rep);
  }

  if (wantsDate && !/\bdate\b/i.test(cleaned)) cleaned += " date";
  if (wantsCenter && !/\bcenter\b/i.test(cleaned)) cleaned += " center";
  if (/university/i.test(cleaned) && !/admission/i.test(cleaned)) cleaned += " admission";

  // Remove duplicate tokens while preserving order
  const uniqueTokens = [];
  const seen = new Set();
  for (const tok of cleaned.split(/\s+/)) {
    const low = tok.toLowerCase();
    if (!low || seen.has(low)) continue;
    seen.add(low);
    uniqueTokens.push(tok);
  }
  if (!seen.has(String(year))) uniqueTokens.push(String(year));
  if (!seen.has(String(nextYear))) uniqueTokens.push(String(nextYear));

  return uniqueTokens.join(" ").trim();
}

function getDirectOfficialUrls(rawQuery = "") {
  const t = String(rawQuery || "").toLowerCase();
  const urls = [];
  if (/\bku\b|khulna\s*university|খুলনা\s*বিশ্ববিদ্যালয়/.test(t)) {
    urls.push("https://admission.ku.ac.bd/");
  }
  if (/\bru\b|rajshahi\s*university|রাজশাহী\s*বিশ্ববিদ্যালয়/.test(t)) {
    urls.push("https://admission.ru.ac.bd/");
  }
  if (/\bdu\b|dhaka\s*university|ঢাকা\s*বিশ্ববিদ্যালয়/.test(t)) {
    urls.push("https://admission.eis.du.ac.bd/");
  }
  if (/\bcu\b|chittagong\s*university|চট্টগ্রাম\s*বিশ্ববিদ্যালয়/.test(t)) {
    urls.push("https://admission.cu.ac.bd/");
  }
  return urls;
}

function expandSearchQueries(rawQuery = "") {
  const { year } = getBangladeshDateTime();
  const parts = String(rawQuery || "")
    .split(/\s+(?:and|এবং|আর)\s+/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3);

  const queries = new Set();
  if (parts.length > 1) {
    for (const p of parts.slice(0, 2)) {
      const q = expandSingleQuery(p, year);
      if (q) queries.add(q);
    }
  } else {
    const q = expandSingleQuery(rawQuery, year);
    if (q) queries.add(q);
  }
  return Array.from(queries).slice(0, 2);
}

function decodeHtmlEntities(str = "") {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html = "") {
  return decodeHtmlEntities(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchBingRss(query) {
  try {
    const url = `https://www.bing.com/search?format=rss&q=${encodeURIComponent(query)}`;
    const res = await axios.get(url, {
      timeout: 4000,
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36" }
    });
    const xml = String(res.data || "");
    const items = [];
    const rx = /<item>([\s\S]*?)<\/item>/gi;
    let m;
    while ((m = rx.exec(xml)) !== null && items.length < 5) {
      const block = m[1];
      const title = stripTags((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
      const link = decodeHtmlEntities((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || "").trim();
      const desc = stripTags((block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || "");
      if (title && link) items.push({ title, link, snippet: desc });
    }
    return items;
  } catch (_) {
    return [];
  }
}

async function fetchGoogleNewsRss(query, hl = "bn", gl = "BD", ceid = "BD:bn") {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
    const res = await axios.get(url, {
      timeout: 4000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    const xml = String(res.data || "");
    const items = [];
    const rx = /<item>([\s\S]*?)<\/item>/gi;
    let m;
    while ((m = rx.exec(xml)) !== null && items.length < 4) {
      const block = m[1];
      const title = stripTags((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
      const link = decodeHtmlEntities((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || "").trim();
      const pubDate = stripTags((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || "");
      if (title && link) items.push({ title, link, snippet: pubDate });
    }
    return items;
  } catch (_) {
    return [];
  }
}

async function fetchDuckDuckGoHtml(query) {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await axios.get(url, {
      timeout: 4000,
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36" }
    });
    const html = String(res.data || "");
    const items = [];
    const rx = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = rx.exec(html)) !== null && items.length < 4) {
      let link = decodeHtmlEntities(m[1] || "");
      const uddg = link.match(/[?&]uddg=([^&]+)/);
      if (uddg && uddg[1]) {
        try { link = decodeURIComponent(uddg[1]); } catch (_) {}
      }
      const title = stripTags(m[2] || "");
      if (title && link.startsWith("http")) items.push({ title, link, snippet: "" });
    }
    return items;
  } catch (_) {
    return [];
  }
}

async function fetchPageBody(url) {
  try {
    if (!url || !url.startsWith("http") || url.includes("news.google.com/rss/articles")) {
      return "";
    }
    const res = await axios.get(url, {
      timeout: 4000,
      maxRedirects: 4,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml"
      }
    });
    const text = stripTags(typeof res.data === "string" ? res.data : "");
    return text.slice(0, 3200);
  } catch (_) {
    return "";
  }
}

function scoreResultUrl(url = "", title = "") {
  const u = `${url} ${title}`.toLowerCase();
  let score = 0;
  if (/2026|2027/.test(u)) score += 5;
  if (/admission|eduresult|teachers\.gov\.bd|oddhoyonai|newsblog\.bd|\.ac\.bd|\.gov\.bd/.test(u)) score += 4;
  if (/prothomalo|thedailystar|tbsnews|bdnews24|dhakapost|jugantor|ittefaq|somoynews/.test(u)) score += 3;
  if (url.includes("news.google.com")) score -= 2;
  return score;
}

async function fetchLiveWebContext(rawQuery) {
  const queries = expandSearchQueries(rawQuery);
  const directUrls = getDirectOfficialUrls(rawQuery);
  if (queries.length === 0 && directUrls.length === 0) return "";

  const searchTasks = [];
  for (const q of queries) {
    searchTasks.push(fetchBingRss(q));
    searchTasks.push(fetchGoogleNewsRss(q, "bn", "BD", "BD:bn"));
    searchTasks.push(fetchDuckDuckGoHtml(q));
  }

  const settled = await Promise.allSettled(searchTasks);
  const allItems = [];
  const seenUrls = new Set();

  for (const u of directUrls) {
    seenUrls.add(u);
    allItems.push({ title: `Official Portal (${u})`, link: u, snippet: "Direct official admission portal" });
  }

  for (const s of settled) {
    if (s.status !== "fulfilled" || !Array.isArray(s.value)) continue;
    for (const item of s.value) {
      if (!item?.link || seenUrls.has(item.link)) continue;
      seenUrls.add(item.link);
      allItems.push(item);
    }
  }

  if (allItems.length === 0) return "";

  allItems.sort((a, b) => scoreResultUrl(b.link, b.title) - scoreResultUrl(a.link, a.title));
  const topForBody = allItems.filter((x) => !x.link.includes("news.google.com")).slice(0, 4);
  const bodyResults = await Promise.allSettled(topForBody.map((item) => fetchPageBody(item.link)));

  const lines = [];
  allItems.slice(0, 8).forEach((item, idx) => {
    lines.push(`[সোর্স ${idx + 1}] ${item.title}\nURL: ${item.link}${item.snippet ? `\nসারসংক্ষেপ: ${item.snippet}` : ""}`);
  });

  topForBody.forEach((item, idx) => {
    const b = bodyResults[idx];
    if (b?.status === "fulfilled" && b.value && b.value.length > 120) {
      lines.push(`\n[পেজ বিস্তারিত - ${item.title}]:\n${b.value}`);
    }
  });

  return lines.join("\n\n").slice(0, 12000);
}

function wantsImageGeneration(text = "", hasPhoto = false, hasCachedPhoto = false, history = []) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;
  if (
    /^(imagine|draw|generate|create image|make image|edit image|edit photo|edit pic|ছবি বানাও|পিক বানাও|ছবি আঁকো|ছবি এডিট|পিক এডিট|ইমেজ বানাও|ছবি তৈরি)/i.test(t) ||
    /(?:ছবি|পিক|ফটো|ইমেজ|পাসপোর্ট).*(?:বানাও|বানিয়ে|বানিয়ে|তৈরি|এডিট|করে দাও|বদলাও|দাও|সাইজ)/i.test(t) ||
    /\b(?:generate an? (?:image|pic|photo)|create an? (?:image|pic|photo)|draw a picture|make an? (?:image|pic|photo)|edit (?:this |the )?(?:image|photo|pic)|pic edit|photo edit|passport size|generate kor|generate koro|banai daw|baniye dao)\b/i.test(t)
  ) {
    return true;
  }
  if (hasPhoto && /(?:edit|change|remove|add|make|place|hold|hand|frame|background|passport|blur|enhance|cartoon|anime|style|generate|logo|watermark|bosai|bosiye|lagai|lagiye|বানাও|এডিট|বদলাও|হাতে|ফ্রেম|ব্যাকগ্রাউন্ড|পাসপোর্ট|দাও|লোগো|বসাও|বসিয়ে|লাগাও)/i.test(t)) {
    return true;
  }
  if (/^(?:acs|logo\s*bosai(?:\s*da)?|logo\s*bosiye(?:\s*dao)?|লোগো\s*বসাও|লোগো\s*বসিয়ে)$/i.test(t) || /(?:logo\s*bosai|logo\s*bosiye|লোগো\s*বসাও|লোগো\s*বসিয়ে|\bacs\b)/i.test(t)) return true;
  if (hasCachedPhoto && /(?:এডিট|বানাও|বদলাও|হাতে|ফ্রেম|ব্যাকগ্রাউন্ড|পাসপোর্ট|লোগো|বসাও|বসিয়ে|লাগাও|edit|change|background|passport|place|hold|hand|generate|make|put|banai|baniye|logo|watermark|bosai|bosiye|lagai|lagiye)/i.test(t)) {
    return true;
  }
  if ((hasCachedPhoto || history.length > 0) && /^(?:koi\s*)?(?:daw|dao|generate\s*kor|generate\s*koro|baniye\s*dao|banai\s*daw|daw\s*banai|banao|create\s*kor|edit\s*kor|edit\s*koro|দাও|করো|বানাও)[.! ]*$/i.test(t)) {
    return true;
  }
  return false;
}

function isConfirmationMessage(text = "") {
  const t = String(text || "").trim().toLowerCase();
  return /^(ok|okay|yes|yeah|yup|haan|ha|hm|hmm|baniye dao|banai daw|kor|koro|thik ase|thik ache|হ্যাঁ|জি|ঠিক আছে|ওকে|বানিয়ে দাও|বানাও|দাও|করো)[.!। ]*$/i.test(t);
}

function stripCodeFencesIfConfirmed(rawUserText, replyText) {
  if (!isConfirmationMessage(rawUserText)) return replyText;
  const trimmed = String(replyText || "").trim();
  const fenceMatch = trimmed.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```\s*$/);
  if (fenceMatch && fenceMatch[1]) {
    const beforeFence = trimmed.slice(0, fenceMatch.index).trim();
    if (beforeFence.length <= 180) {
      return fenceMatch[1].trim();
    }
  }
  return trimmed;
}

function isMemorySaveIntent(text = "") {
  const raw = String(text || "").trim().toLowerCase();
  return (
    /(?:মনে রাখো|মনে রাখবা|মনে রাখিস|মনে রেখে দে|সেভ রাখো|সেভ করো|সেভ করে রাখ|মেমোরিতে রাখ|মেমোরিতে সেভ)/i.test(raw) ||
    /\b(?:save\s+(?:in|to)?\s*(?:your\s*)?memory|memory\s*te\s*save|remember\s+this|save\s+memory|save\s+kora\s+rak|mon[ae]\s*rak(?:h|ho|ba|bi|is)?|sob\s*mon[ae]\s*rak)\b/i.test(raw)
  );
}

function extractDirectMemoryText(text = "") {
  const raw = String(text || "").trim();
  const patterns = [
    /^(?:মনে রাখো|মনে রাখবা|সেভ রাখো|সেভ করো|মেমোরিতে রাখো|remember this|remember|save memory|mon[ae]\s*rak(?:ho|h)?)[:\s,-]*(.+)$/i,
    /^(.+?)\s*(?:এটা মনে রাখো|মনে রাখিস|সেভ করে রাখো|eta mon[ae] rak|aita mon[ae] rak|memory te save kor)$/i
  ];
  for (const rx of patterns) {
    const m = raw.match(rx);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (
        candidate.length >= 4 &&
        !/^(?:এটা|এইটা|সব|সবকিছু|আগের সব|aita|eta|it|this|that|je|যে|sob|sob kisu|agulo sob|ja kota hoica)$/i.test(candidate)
      ) {
        return candidate;
      }
    }
  }
  return "";
}

async function callGeminiWithRetry(url, payload, maxRetries = 1, explicitKey = "") {
  const apiKey = explicitKey || getGeminiApiKey();
  if (!apiKey) {
    const missingErr = new Error("Missing Gemini API Key");
    missingErr.response = { status: 401 };
    throw missingErr;
  }
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        timeout: 45000
      });
    } catch (err) {
      lastErr = err;
      const status = err?.response?.status;
      if ((status === 429 || status >= 500) && attempt < maxRetries) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function callChatModelWithFallback(payload, isHydrogen = false) {
  const modelsToTry = isHydrogen
    ? [HYDROGEN_MODEL, SECONDARY_MODEL, FAST_FREE_MODEL]
    : [FAST_FREE_MODEL, SECONDARY_MODEL, HYDROGEN_MODEL];
  const keys = getGeminiApiKeys();
  if (keys.length === 0) keys.push("");
  if (!global.__chatCooldownMap) global.__chatCooldownMap = new Map();
  const now = Date.now();
  const retries = keys.length > 1 ? 0 : 1;

  let lastErr;
  for (const key of keys) {
    for (const modelName of modelsToTry) {
      const coolKey = `${key}::${modelName}`;
      if ((global.__chatCooldownMap.get(coolKey) || 0) > now) continue;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
      try {
        return await callGeminiWithRetry(url, payload, retries, key);
      } catch (err) {
        lastErr = err;
        const st = err?.response?.status;
        if (st === 429) {
          global.__chatCooldownMap.set(coolKey, now + 5 * 60 * 1000);
        } else if (st === 401 || st === 403) {
          global.__chatCooldownMap.set(coolKey, now + 24 * 60 * 60 * 1000);
        }
        console.error(`[AI_MODEL_ERR:${modelName}]`, st || err?.code || "", err?.response?.data || err?.message);
        continue;
      }
    }
  }

  throw lastErr;
}

async function summarizeMemoryFromContext(rawText, history = []) {
  const recentText = history
    .slice(-4)
    .map((h) => h.parts?.map((p) => p.text || "").join(" "))
    .join("\n");

  const res = await callChatModelWithFallback(
    {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `নিচের কথোপকথন এবং বসের নির্দেশ থেকে যে তথ্যটি স্থায়ী মেমোরিতে সেভ করতে বলা হয়েছে, সেটি এক লাইনে স্পষ্ট ও সংক্ষিপ্ত বাংলায় লিখে দাও (শুধু তথ্যটি লিখবে, বাড়তি কোনো কথা নয়):\n\nআগের কথা:\n${recentText || "নেই"}\n\nবসের বর্তমান মেসেজ:\n${rawText}`
            }
          ]
        }
      ],
      generationConfig: { maxOutputTokens: 120 }
    },
    false
  );

  return (
    res?.data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim() || ""
  );
}

async function translatePromptToEnglish(rawPrompt) {
  try {
    const res = await callChatModelWithFallback(
      {
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Convert this image generation request into a concise, vivid English image prompt (output ONLY the English prompt, nothing else):\n${rawPrompt}`
              }
            ]
          }
        ],
        generationConfig: { maxOutputTokens: 150 }
      },
      false
    );
    const out = res?.data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
    if (out) return out;
  } catch (_) {}
  return String(rawPrompt || "").trim();
}

async function generateFreePollinationsImage(promptText) {
  const engPrompt = await translatePromptToEnglish(promptText);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(engPrompt)}?width=1024&height=1024&nologo=true`;
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 35000,
    headers: { "User-Agent": "Mozilla/5.0" }
  });
  const buf = Buffer.from(res.data);
  return buf && buf.length > 1000 ? buf : null;
}

function editPhotoLocallyWithFfmpeg(mediaBuf, promptText = "") {
  return new Promise((resolve) => {
    const t = String(promptText || "").toLowerCase();
    let vf = "";
    const wantsAiBgOrStyle = /(?:nid|background|bg|white|blue|dress|shirt|suit|coat|remove|ব্যাকগ্রাউন্ড|সাদা ব্যাকগ্রাউন্ড|নীল|ড্রেস|কোট)/i.test(t);
    if (/passport|পাসপোর্ট/i.test(t) && !wantsAiBgOrStyle) {
      // Pure resize/crop only when user didn't ask for AI background/outfit/NID editing
      vf = "crop='min(iw,ih*7/9)':'min(ih,iw*9/7)',scale=700:900";
    } else if (/sada\s*kalo|black\s*and\s*white|grayscale|সাদা\s*কালো/i.test(t) && !wantsAiBgOrStyle) {
      vf = "hue=s=0";
    } else if (/rotate|ঘুরিয়ে|ঘুরাও/i.test(t)) {
      vf = "transpose=1";
    } else if (/acs|logo|watermark|লোগো|ওয়াটারমার্ক|bosai|bosiye|বসাও|বসিয়ে/i.test(t) && fs.existsSync(BOSS_LOGO_FILE)) {
      const uidLogo = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const inLogoImg = path.join(os.tmpdir(), `siyam_logo_in_${uidLogo}.jpg`);
      const outLogoImg = path.join(os.tmpdir(), `siyam_logo_out_${uidLogo}.jpg`);
      try {
        fs.writeFileSync(inLogoImg, mediaBuf);
      } catch (_) {
        return resolve(null);
      }
      let filterComplex = "";
      if (/no\s*border|border\s*chara|বর্ডার\s*ছাড়া/i.test(t)) {
        const posExpr = /top.?left|উপরে.?বাম/i.test(t)
          ? "24:24"
          : /top.?right|উপরে.?ডান/i.test(t)
            ? "W-w-24:24"
            : /bottom.?left|নিচে.?বাম/i.test(t)
              ? "24:H-h-24"
              : "W-w-24:H-h-24";
        filterComplex = `[1:v]scale=180:180:force_original_aspect_ratio=increase,crop=180:180,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-90,Y-90),88),255,0)'[lg];[0:v][lg]overlay=${posExpr}`;
      } else {
        filterComplex = "[0:v]scale=740:-2,setsar=1[bg];[bg]pad=1080:ih:(ow-iw)/2:0:color=#062614[framed];[1:v]scale=210:210:force_original_aspect_ratio=increase,crop=210:210,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-105,Y-105),102),255,0)'[lg];[framed][lg]overlay=65:H*0.20";
      }
      return execFile(
        "ffmpeg",
        ["-y", "-i", inLogoImg, "-i", BOSS_LOGO_FILE, "-filter_complex", filterComplex, "-q:v", "2", outLogoImg],
        { timeout: 20000 },
        (err) => {
          let outBuf = null;
          try {
            if (!err && fs.existsSync(outLogoImg)) outBuf = fs.readFileSync(outLogoImg);
          } catch (_) {}
          try { fs.unlinkSync(inLogoImg); } catch (_) {}
          try { fs.unlinkSync(outLogoImg); } catch (_) {}
          resolve(outBuf && outBuf.length > 500 ? outBuf : null);
        }
      );
    } else {
      return resolve(null);
    }

    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const inPath = path.join(os.tmpdir(), `siyam_img_in_${uid}.jpg`);
    const outPath = path.join(os.tmpdir(), `siyam_img_out_${uid}.jpg`);
    try {
      fs.writeFileSync(inPath, mediaBuf);
    } catch (_) {
      return resolve(null);
    }

    execFile("ffmpeg", ["-y", "-i", inPath, "-vf", vf, "-q:v", "2", outPath], { timeout: 15000 }, (err) => {
      let outBuf = null;
      try {
        if (!err && fs.existsSync(outPath)) {
          outBuf = fs.readFileSync(outPath);
        }
      } catch (_) {}
      try { fs.unlinkSync(inPath); } catch (_) {}
      try { fs.unlinkSync(outPath); } catch (_) {}
      resolve(outBuf && outBuf.length > 500 ? outBuf : null);
    });
  });
}

async function generateImageReply(promptText, mediaBuf = null, mimeType = "image/jpeg") {
  const inputParts = [];
  if (mediaBuf) {
    inputParts.push({
      inlineData: {
        mimeType: mimeType || "image/jpeg",
        data: mediaBuf.toString("base64")
      }
    });
  }
  inputParts.push({ text: promptText });

  const keys = getGeminiApiKeys();
  if (keys.length === 0) keys.push("");
  if (!global.__imageCooldownMap) global.__imageCooldownMap = new Map();
  const imgNow = Date.now();
  const imgRetries = keys.length > 1 ? 0 : 1;

  let lastErr = null;
  let lastCaption = "";
  for (const key of keys) {
    for (const imgModel of IMAGE_MODELS) {
      const coolKey = `${key}::${imgModel}`;
      if ((global.__imageCooldownMap.get(coolKey) || 0) > imgNow) continue;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${imgModel}:generateContent`;
      try {
        const res = await callGeminiWithRetry(
          url,
          {
            contents: [{ parts: inputParts }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
          },
          imgRetries,
          key
        );
      const parts = res?.data?.candidates?.[0]?.content?.parts || [];
      let imgBuffer = null;
      let caption = "";
      for (const part of parts) {
        if (part.inlineData?.data) {
          imgBuffer = Buffer.from(part.inlineData.data, "base64");
        } else if (part.text) {
          caption += part.text;
        }
      }
      if (imgBuffer) {
        return { imgBuffer, caption: caption.trim() };
      }
      if (caption.trim()) lastCaption = caption.trim();
      } catch (err) {
        lastErr = err;
        const st = err?.response?.status;
        if (st === 429) {
          global.__imageCooldownMap.set(coolKey, imgNow + 15 * 60 * 1000);
        } else if (st === 401 || st === 403) {
          global.__imageCooldownMap.set(coolKey, imgNow + 24 * 60 * 60 * 1000);
        }
        console.error(`[AI_IMG_ERR:${imgModel}]`, st || err?.code || "", err?.response?.data || err?.message);
      }
    }
  }
  if (lastErr && !lastCaption) throw lastErr;
  return { imgBuffer: null, caption: lastCaption };
}

function pcmToWavBuffer(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function convertAudioToOggOpus(inputBuf, inputExt = "wav") {
  return new Promise((resolve) => {
    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const inPath = path.join(os.tmpdir(), `siyam_tts_${uid}.${inputExt}`);
    const outPath = path.join(os.tmpdir(), `siyam_tts_${uid}.ogg`);

    try {
      fs.writeFileSync(inPath, inputBuf);
    } catch (_) {
      return resolve(null);
    }

    execFile(
      "ffmpeg",
      ["-y", "-i", inPath, "-c:a", "libopus", "-b:a", "32k", "-vbr", "on", "-f", "ogg", outPath],
      { timeout: 20000 },
      (err) => {
        let outBuf = null;
        try {
          if (!err && fs.existsSync(outPath)) {
            outBuf = fs.readFileSync(outPath);
          }
        } catch (_) {}
        try { fs.unlinkSync(inPath); } catch (_) {}
        try { fs.unlinkSync(outPath); } catch (_) {}
        resolve(outBuf && outBuf.length > 0 ? outBuf : null);
      }
    );
  });
}

function cleanTextForSpeech(text = "") {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " কোড ব্লক দেওয়া হয়েছে। ")
    .replace(/[*_`~#>]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSpeechChunks(text, maxLen = 170) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const chunks = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxLen) {
      if (cur) chunks.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) chunks.push(cur.trim());
  return chunks.slice(0, 12);
}

function generateEdgeMaleVoice(spokenText) {
  return new Promise((resolve) => {
    const hasBangla = /[\u0980-\u09FF]/.test(spokenText);
    const voice = hasBangla ? "bn-BD-PradeepNeural" : "en-US-AndrewNeural";
    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const mp3Path = path.join(os.tmpdir(), `siyam_edge_${uid}.mp3`);

    const localEdgeBin = path.join(os.homedir(), ".local", "bin", "edge-tts");
    const edgeBin = fs.existsSync(localEdgeBin) ? localEdgeBin : "edge-tts";
    execFile(
      edgeBin,
      ["--voice", voice, "--pitch=-8Hz", "--rate=-4%", "--text", spokenText, "--write-media", mp3Path],
      { timeout: 25000 },
      async (err) => {
        let out = null;
        try {
          if (!err && fs.existsSync(mp3Path)) {
            const mp3Buf = fs.readFileSync(mp3Path);
            if (mp3Buf && mp3Buf.length > 500) {
              const oggBuf = await convertAudioToOggOpus(mp3Buf, "mp3");
              out = oggBuf
                ? { buffer: oggBuf, mimetype: "audio/ogg; codecs=opus" }
                : { buffer: mp3Buf, mimetype: "audio/mpeg" };
            }
          }
        } catch (_) {}
        try { fs.unlinkSync(mp3Path); } catch (_) {}
        resolve(out);
      }
    );
  });
}

async function generateFreeUnlimitedVoice(spokenText) {
  const chunks = splitSpeechChunks(spokenText, 170);
  if (chunks.length === 0) return null;
  const hasBangla = /[\u0980-\u09FF]/.test(spokenText);
  const tl = hasBangla ? "bn" : "en";

  const mp3Buffers = [];
  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(chunk)}`;
    const r = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 10000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    if (r?.data) mp3Buffers.push(Buffer.from(r.data));
  }
  if (mp3Buffers.length === 0) return null;
  const mergedMp3 = Buffer.concat(mp3Buffers);
  const oggBuf = await convertAudioToOggOpus(mergedMp3, "mp3");
  if (oggBuf) {
    return { buffer: oggBuf, mimetype: "audio/ogg; codecs=opus" };
  }
  return { buffer: mergedMp3, mimetype: "audio/mpeg" };
}

function getElevenApiKey() {
  try {
    if (fs.existsSync(ELEVEN_KEY_FILE)) return fs.readFileSync(ELEVEN_KEY_FILE, "utf8").trim();
  } catch (_) {}
  return "";
}

function saveElevenApiKey(k) {
  fs.ensureDirSync(CACHE_DIR);
  fs.writeFileSync(ELEVEN_KEY_FILE, String(k || "").trim(), "utf8");
}

function clearElevenApiKey() {
  try { if (fs.existsSync(ELEVEN_KEY_FILE)) fs.unlinkSync(ELEVEN_KEY_FILE); } catch (_) {}
}

function getBgmPath(cid) {
  const safe = String(cid || "default").replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(CACHE_DIR, `bgm_${safe}.mp3`);
}

function prepareExpressiveSpeech(rawText = "", baseStyle = "") {
  let text = String(rawText || "")
    .replace(/```[\s\S]*?```/g, " কোড ব্লক দেওয়া হয়েছে। ")
    .replace(/[*_`~#]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "");

  const styleHints = [];
  const rawElevenText = text.replace(/\s+/g, " ").trim();

  // Map bracket emotion tags for Gemini 3.8 TTS
  text = text.replace(/\[([^\]]+)\]/g, (_, inner) => {
    const tag = inner.trim().toLowerCase();
    if (/giggle|chuckle|laugh|হাসি/.test(tag)) return " <laugh> ";
    if (/sigh|দীর্ঘশ্বাস/.test(tag)) return " <sigh> ";
    if (/gasp/.test(tag)) return " <gasp> ";
    if (/breath|নিঃশ্বাস/.test(tag)) return " <breath> ";
    if (/pause|থাম/.test(tag)) return " <short pause> ";
    styleHints.push(inner.trim());
    return " ";
  });

  // Preserve valid Gemini angle tags, strip stray angle brackets
  text = text.replace(/<\/?(?!(?:laugh|sigh|gasp|breath|short pause)\b)[^>]*>/gi, " ");
  text = text.replace(/\s+/g, " ").trim();

  const mergedStyle = styleHints.length
    ? `${[...new Set(styleHints)].join(", ")}, ${baseStyle}`.slice(0, 200)
    : baseStyle;

  return { geminiText: text, elevenText: rawElevenText, style: mergedStyle };
}

async function generateElevenLabsVoice(text, voiceId, apiKey) {
  if (!text || !voiceId || !apiKey) return null;
  for (const modelId of ["eleven_v3", "eleven_multilingual_v2"]) {
    const bodyText = modelId === "eleven_v3" ? text : text.replace(/\[[^\]]+\]/g, " ").replace(/\s+/g, " ").trim();
    try {
      const res = await axios.post(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
        {
          text: bodyText,
          model_id: modelId,
          voice_settings: { stability: 0.45, similarity_boost: 0.78 }
        },
        {
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg"
          },
          responseType: "arraybuffer",
          timeout: 30000
        }
      );
      if (res?.data && res.data.byteLength > 500) {
        const mp3Buf = Buffer.from(res.data);
        const oggBuf = await convertAudioToOggOpus(mp3Buf, "mp3");
        return oggBuf
          ? { buffer: oggBuf, mimetype: "audio/ogg; codecs=opus" }
          : { buffer: mp3Buf, mimetype: "audio/mpeg" };
      }
    } catch (e) {
      console.error(`[ELEVEN_TTS_ERR:${modelId}]`, e?.response?.status || "", e?.message || "");
    }
  }
  return null;
}

function extractAudioFileToMp3(inPath, outMp3Path) {
  return new Promise((resolve) => {
    execFile("ffmpeg", ["-y", "-i", inPath, "-vn", "-acodec", "libmp3lame", "-b:a", "128k", outMp3Path], { timeout: 30000 }, (err) => {
      resolve(!err && fs.existsSync(outMp3Path) && fs.statSync(outMp3Path).size > 500);
    });
  });
}

async function downloadBgmByName(query, outMp3Path) {
  const raw = String(query || "").trim();
  const urlMatch = raw.match(/https?:\/\/\S+/i);
  const targetUrl = urlMatch ? urlMatch[0] : "";
  fs.ensureDirSync(path.dirname(outMp3Path));
  try { if (fs.existsSync(outMp3Path)) fs.unlinkSync(outMp3Path); } catch (_) {}

  const localYtDlp = path.join(os.homedir(), ".local", "bin", "yt-dlp");
  const ytBin = fs.existsSync(localYtDlp) ? localYtDlp : "yt-dlp";
  const ytTarget = targetUrl || `ytsearch1:${raw} instrumental background music`;

  const ytOk = await new Promise((resolve) => {
    execFile(
      ytBin,
      [
        "-x",
        "--audio-format",
        "mp3",
        "--max-filesize",
        "20M",
        "--no-playlist",
        "--force-overwrites",
        "-o",
        outMp3Path.replace(/\.mp3$/i, ".%(ext)s"),
        ytTarget
      ],
      { timeout: 60000 },
      (err) => {
        resolve(!err && fs.existsSync(outMp3Path) && fs.statSync(outMp3Path).size > 500);
      }
    );
  });
  if (ytOk) return true;

  if (targetUrl) {
    // Fallback 1: TikTok public audio API (tikwm) if yt-dlp is unavailable or blocked
    if (/tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com/i.test(targetUrl)) {
      try {
        const apiRes = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(targetUrl)}`, { timeout: 20000 });
        const mediaUrl = apiRes?.data?.data?.music || apiRes?.data?.data?.play || "";
        if (mediaUrl) {
          const mRes = await axios.get(mediaUrl, { responseType: "arraybuffer", timeout: 30000 });
          const tmpIn = path.join(os.tmpdir(), `siyam_tt_${Date.now()}.tmp`);
          fs.writeFileSync(tmpIn, Buffer.from(mRes.data));
          const ok = await extractAudioFileToMp3(tmpIn, outMp3Path);
          try { fs.unlinkSync(tmpIn); } catch (_) {}
          if (ok) return true;
        }
      } catch (_) {}
    }

    // Fallback 2: Direct audio/video file URL download + ffmpeg conversion
    try {
      const dRes = await axios.get(targetUrl, {
        responseType: "arraybuffer",
        timeout: 30000,
        maxContentLength: 25 * 1024 * 1024,
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      const cType = String(dRes?.headers?.["content-type"] || "").toLowerCase();
      if (cType.startsWith("audio/") || cType.startsWith("video/") || /\.(mp3|mp4|m4a|ogg|wav|webm|aac)(\?|$)/i.test(targetUrl)) {
        const tmpDirect = path.join(os.tmpdir(), `siyam_dir_${Date.now()}.tmp`);
        fs.writeFileSync(tmpDirect, Buffer.from(dRes.data));
        const ok = await extractAudioFileToMp3(tmpDirect, outMp3Path);
        try { fs.unlinkSync(tmpDirect); } catch (_) {}
        if (ok) return true;
      }
    } catch (_) {}
  }
  return false;
}

function mixBgmWithVoice(voiceBuf, voiceMime, bgmPath) {
  return new Promise((resolve) => {
    if (!voiceBuf || !bgmPath || !fs.existsSync(bgmPath)) return resolve(null);
    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const ext = String(voiceMime || "").includes("mpeg") ? "mp3" : String(voiceMime || "").includes("wav") ? "wav" : "ogg";
    const vIn = path.join(os.tmpdir(), `siyam_v_${uid}.${ext}`);
    const outOgg = path.join(os.tmpdir(), `siyam_mix_${uid}.ogg`);
    try {
      fs.writeFileSync(vIn, voiceBuf);
    } catch (_) {
      return resolve(null);
    }
    execFile(
      "ffmpeg",
      [
        "-y",
        "-i",
        vIn,
        "-stream_loop",
        "-1",
        "-i",
        bgmPath,
        "-filter_complex",
        "[0:a]volume=1.0[v];[1:a]volume=0.14[bg];[v][bg]amix=inputs=2:duration=first:dropout_transition=2[out]",
        "-map",
        "[out]",
        "-c:a",
        "libopus",
        "-b:a",
        "48k",
        outOgg
      ],
      { timeout: 25000 },
      (err) => {
        let outBuf = null;
        try {
          if (!err && fs.existsSync(outOgg)) outBuf = fs.readFileSync(outOgg);
        } catch (_) {}
        try { fs.unlinkSync(vIn); } catch (_) {}
        try { fs.unlinkSync(outOgg); } catch (_) {}
        resolve(outBuf && outBuf.length > 500 ? { buffer: outBuf, mimetype: "audio/ogg; codecs=opus" } : null);
      }
    );
  });
}

async function generateVoiceReply(replyText, selectedVoiceName = TTS_VOICE, cid = "") {
  const vInfo = findVoiceInfo(selectedVoiceName);
  const prep = prepareExpressiveSpeech(replyText, vInfo.style);
  const spokenText = prep.geminiText;
  if (!spokenText) return null;

  const elevenKey = getElevenApiKey();
  const elevenV = cid ? elevenVoiceByChat.get(cid) : null;
  let finalVoiceOut = null;

  if (elevenKey && elevenV?.id) {
    finalVoiceOut = await generateElevenLabsVoice(prep.elevenText, elevenV.id, elevenKey);
    if (finalVoiceOut?.buffer) {
      recordTtsUsage("eleven", prep.elevenText.length);
      if (cid && bgmEnabledChats.has(cid)) {
        const mixed = await mixBgmWithVoice(finalVoiceOut.buffer, finalVoiceOut.mimetype, getBgmPath(cid));
        if (mixed?.buffer) return mixed;
      }
      return finalVoiceOut;
    }
  }

  const tts38Payload = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: spokenText,
            speechMetadata: {
              style: prep.style
            }
          }
        ]
      }
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          voice: vInfo.name
        }
      }
    }
  };

  const tts25Payload = {
    contents: [
      {
        role: "user",
        parts: [{ text: spokenText }]
      }
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: vInfo.name
          }
        }
      }
    }
  };

  const ttsCandidates = [
    { model: TTS_MODEL, payload: tts38Payload },
    { model: TTS_LITE_MODEL, payload: tts38Payload },
    { model: "gemini-2.5-flash-preview-tts", payload: tts25Payload }
  ];

  const keys = getGeminiApiKeys();
  if (!global.__ttsCooldownMap) global.__ttsCooldownMap = new Map();
  const now = Date.now();
  let res = null;
  let lastErr = null;
  outer: for (const key of keys) {
    for (const candidate of ttsCandidates) {
      const coolKey = `${key}::${candidate.model}`;
      const until = global.__ttsCooldownMap.get(coolKey) || 0;
      if (until > now) continue;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${candidate.model}:generateContent`;
      try {
        res = await callGeminiWithRetry(url, candidate.payload, 0, key);
        if (res?.data?.candidates?.[0]?.content?.parts?.some((p) => p.inlineData?.data)) {
          break outer;
        }
      } catch (err) {
        lastErr = err;
        const st = err?.response?.status;
        if (st === 429) {
          global.__ttsCooldownMap.set(coolKey, now + 15 * 60 * 1000);
        } else if (st === 401 || st === 403) {
          global.__ttsCooldownMap.set(coolKey, now + 24 * 60 * 60 * 1000);
        }
        console.error(`[AI_TTS_ERR:${candidate.model}]`, st || err?.code || "", err?.response?.data || err?.message);
      }
    }
  }

  const parts = res?.data?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p.inlineData?.data);
  if (!audioPart) {
    if (lastErr) throw lastErr;
    return null;
  }

  recordTtsUsage("gemini", spokenText.length);
  const rawBuf = Buffer.from(audioPart.inlineData.data, "base64");
  const mime = String(audioPart.inlineData.mimeType || "").toLowerCase();

  let wavOrAudioBuf = rawBuf;
  let ext = "wav";
  let outMime = "audio/wav";

  if (mime.includes("l16") || mime.includes("pcm")) {
    const rateMatch = mime.match(/rate=(\d+)/);
    const rate = rateMatch ? Number(rateMatch[1]) : 24000;
    wavOrAudioBuf = pcmToWavBuffer(rawBuf, rate, 1, 16);
  } else if (mime.includes("mp3") || mime.includes("mpeg")) {
    ext = "mp3";
    outMime = "audio/mpeg";
  } else if (mime.includes("ogg")) {
    return { buffer: rawBuf, mimetype: "audio/ogg; codecs=opus" };
  }

  const oggBuf = await convertAudioToOggOpus(wavOrAudioBuf, ext);
  const baseOut = oggBuf
    ? { buffer: oggBuf, mimetype: "audio/ogg; codecs=opus" }
    : { buffer: wavOrAudioBuf, mimetype: outMime };

  if (cid && bgmEnabledChats.has(cid)) {
    const mixed = await mixBgmWithVoice(baseOut.buffer, baseOut.mimetype, getBgmPath(cid));
    if (mixed?.buffer) return mixed;
  }
  return baseOut;
}

async function waitAntiSpamWindow(cid, isHydrogen = false) {
  const now = Date.now();
  while (globalReplyTimestamps.length > 0 && now - globalReplyTimestamps[0] > 60000) {
    globalReplyTimestamps.shift();
  }
  if (globalReplyTimestamps.length >= MAX_GLOBAL_REPLIES_PER_MIN) {
    const waitMs = Math.max(800, 60000 - (now - globalReplyTimestamps[0]) + 400);
    await sleep(Math.min(waitMs, 6000));
  }

  const minCooldown = isHydrogen ? 1500 : 700;
  const last = lastReplyAtByChat.get(cid) || 0;
  const elapsed = Date.now() - last;
  if (elapsed < minCooldown) {
    await sleep(minCooldown - elapsed);
  }

  const jitter = isHydrogen
    ? 400 + Math.floor(Math.random() * 400)
    : 200 + Math.floor(Math.random() * 250);
  await sleep(jitter);

  lastReplyAtByChat.set(cid, Date.now());
  globalReplyTimestamps.push(Date.now());
}

async function handleAiMode({
  chatId,
  senderId,
  text,
  isBoss: defaultIsBoss,
  mentionedJids = [],
  quotedSenderId = "",
  quotedText = "",
  mediaBuffer,
  mediaType,
  attachments,
  senderName = "",
  sendText,
  sendImage,
  sendVoice,
  setPresence,
  sendToAdmin,
  sendToTarget
}) {
  const cid = String(chatId || "").trim();
  const rawTextRaw = String(text || "");
  const rawText = rawTextRaw.replace(/[\u200b\u200c\u200d]/g, "").trim();

  const sDigitsEarly = extractDigits(senderId);
  if (rawTextRaw.includes(BOT_SIGNATURE)) {
    if (senderId) ignoredBots.add(senderId);
    if (sDigitsEarly) ignoredBots.add(sDigitsEarly);
    saveAiState();
    return true;
  }
  if (senderId && (ignoredBots.has(senderId) || (sDigitsEarly && ignoredBots.has(sDigitsEarly)))) {
    return true;
  }

  const _origSendText = sendText;
  const _origSendImage = sendImage;
  sendText = async (txt) => _origSendText(String(txt || "") + BOT_SIGNATURE);
  if (typeof _origSendImage === "function") {
    sendImage = async (imgBuf, cap) => _origSendImage(imgBuf, (cap ? String(cap) : "") + BOT_SIGNATURE);
  }

  const lower = rawText.toLowerCase();
  const effectiveBoss = isUserBoss(senderId, defaultIsBoss);

  if (rawText && !/^(?:limit\s*ck|iq\b|b4\b|ai\s+(?:ac|off)|perm\b)/i.test(lower)) {
    const logArr = groupConversationLog.get(cid) || [];
    logArr.push(`${senderName || (effectiveBoss ? "Boss" : "Member")}: ${rawText}`);
    if (logArr.length > 35) logArr.splice(0, logArr.length - 35);
    groupConversationLog.set(cid, logArr);
  }

  // Daily Quota & Limit Check: limit ck (Admin/Boss only)
  if (effectiveBoss && (lower === "limit ck" || lower === "limit check")) {
    const u = ensureTodayTtsUsage();
    const nowBdt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka",
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: true
    }).format(new Date());
    const keys = getGeminiApiKeys();
    const ttsNow = Date.now();
    let cooledCount = 0;
    if (global.__ttsCooldownMap) {
      for (const k of keys) {
        const allCooled = TTS_MODELS.every((m) => (global.__ttsCooldownMap.get(`${k}::${m}`) || 0) > ttsNow);
        if (allCooled) cooledCount += 1;
      }
    }
    const estGemPerProj = 30;
    const estGemRemaining = Math.max(0, (Math.max(1, keys.length - cooledCount) * estGemPerProj) - u.geminiCount);

    let elevenBoxLines = [];
    const eKey = getElevenApiKey();
    if (!eKey) {
      elevenBoxLines = [
        "স্ট্যাটাস: 🔴 Key সেভ করা নেই",
        `আজকের পাঠানো ভয়েস: ${u.elevenCount} টি`,
        "বাকি লিমিট: `elevenkey` সেভ করুন"
      ];
    } else {
      let subData = null;
      try {
        const sr = await axios.get("https://api.elevenlabs.io/v1/user/subscription", {
          headers: { "xi-api-key": eKey },
          timeout: 12000
        });
        subData = sr?.data || null;
      } catch (_) {}
      if (subData && typeof subData.character_limit === "number") {
        const usedCh = Number(subData.character_count || 0);
        const maxCh = Number(subData.character_limit || 0);
        const remCh = Math.max(0, maxCh - usedCh);
        const estVoicesLeft = Math.floor(remCh / 150);
        elevenBoxLines = [
          `প্ল্যান: ${subData.tier || "Free"} ✅`,
          `আজকের পাঠানো ভয়েস: ${u.elevenCount} টি (${u.elevenChars} অক্ষর)`,
          `মোট ব্যবহৃত: ${usedCh.toLocaleString()} / ${maxCh.toLocaleString()} অক্ষর`,
          `বাকি অক্ষর: ${remCh.toLocaleString()} (~${estVoicesLeft}টি ভয়েস বাকি)`
        ];
      } else {
        elevenBoxLines = [
          "স্ট্যাটাস: 🟡 Key সেভ আছে (লাইভ লিমিট পড়ার পারমিশন নেই)",
          `আজকের পাঠানো ভয়েস: ${u.elevenCount} টি (${u.elevenChars} অক্ষর)`
        ];
      }
    }

    const gemBox = [
      "╭─── 💎 *Gemini ভয়েস লিমিট* ───╮",
      `• মোট Key: ${keys.length} টি (লিমিট শেষ: ${cooledCount} টি)`,
      `• আজকের পাঠানো ভয়েস: ${u.geminiCount} টি`,
      `• সম্ভাব্য বাকি লিমিট: ~${estGemRemaining} টি`,
      "• নোট: একই Gmail-এর Key-তে প্রজেক্ট প্রতি ~৩০টি/দিন (রিসেট: দুপুর ২টা)",
      "╰──────────────────────────╯"
    ].join("\n");

    const elBox = [
      "╭─── 🎙️ *ElevenLabs ভয়েস লিমিট* ───╮",
      ...elevenBoxLines.map((l) => `• ${l}`),
      "╰──────────────────────────╯"
    ].join("\n");

    await sendText(`📊 *ভয়েস লিমিট রিপোর্ট*\n🗓️ সময়: ${nowBdt} (BDT)\n\n${gemBox}\n\n${elBox}`);
    return true;
  }

  // IQ Enemy Roast Target System (Admin/Boss only)
  if (effectiveBoss && /^(?:iq)(?:\s|$)/i.test(lower)) {
    if (lower === "iq list") {
      const list = Array.from(iqTargets);
      await sendText(list.length ? `☠️ *IQ টার্গেট লিস্ট:*\n${list.map((t, i) => `${i + 1}. ${t}`).join("\n")}` : "☠️ বর্তমানে কোনো IQ টার্গেট নেই।");
      return true;
    }
    if (lower === "iq clear") {
      iqTargets.clear();
      saveAiState();
      await sendText("🏳️ সব IQ শত্রু টার্গেট রিমুভ করা হয়েছে।");
      return true;
    }
    const targets = new Set();
    for (const j of mentionedJids) {
      targets.add(j);
      const d = extractDigits(j);
      if (d) targets.add(d);
    }
    if (quotedSenderId) {
      targets.add(quotedSenderId);
      const qd = extractDigits(quotedSenderId);
      if (qd) targets.add(qd);
    }
    const argNums = lower.replace(/^iq\s*(?:off|remove|rm|del)?\s*/i, "").match(/\d{7,15}/g) || [];
    for (const n of argNums) targets.add(n);
    if (targets.size === 0) {
      await sendText("❌ শত্রুকে মেনশন দিয়ে লিখুন: `iq @user` (অথবা মেসেজে রিপ্লাই দিয়ে `iq`), বন্ধ করতে: `iq off @user`");
      return true;
    }
    if (/^iq\s+(?:off|remove|rm|del)\b/i.test(lower)) {
      for (const t of targets) iqTargets.delete(t);
      saveAiState();
      await sendText("🏳️ IQ টার্গেট থেকে সরানো হয়েছে।");
      return true;
    }
    for (const t of targets) iqTargets.add(t);
    saveAiState();
    await sendText("Active by Fahim ☠️🚩");
    return true;
  }

  // b4 List (Admin/Boss only - works in any chat/inbox even if AI is OFF)
  if (effectiveBoss && (lower === "b4 list" || lower === "boss list")) {
    const bosses = getUniqueBossList();
    const pData = loadBossData().pending;
    let msg = bosses.length
      ? `👑 *বর্তমান b4 বস লিস্ট (${bosses.length} জন):*\n` +
        bosses.map((b, i) => `${i + 1}. ${b.name ? b.name + " — " : ""}@${b.key}`).join("\n") +
        "\n\nগোপনে রিমুভ করতে লিখুন: *b4 r <নম্বর>* (যেমন: b4 r 1)"
      : "👑 কোনো আলাদা b4 বস সেভ করা নেই।";
    if (pData.length) {
      msg += `\n\n⏳ *পেন্ডিং রিকোয়েস্ট (${pData.length}টি):*\n` +
        pData.map((r) => `#${r.id}. ${r.name} (@${r.digits}) — \`b4 allow ${r.id}\` / \`b4 deny ${r.id}\``).join("\n");
    }
    await sendText(msg);
    return true;
  }

  // Secret Boss Remove (from any chat/inbox)
  if (/^b4\s+r(?:\s+(.+))?$/i.test(lower)) {
    const arg = (lower.match(/^b4\s+r(?:\s+(.+))?$/i)?.[1] || "").trim();
    if (!arg) {
      removeBoss(senderId);
      chatHistories.delete(cid);
      await sendText("✅ আপনার বস স্ট্যাটাস মুছে ফেলা হয়েছে। এখন থেকে স্বাভাবিক ইউজারের মতো আচরণ করা হবে।");
      return true;
    }
    if (!effectiveBoss) return true;
    let targetRaw = "";
    if (/^\d{1,2}$/.test(arg)) {
      const bosses = getUniqueBossList();
      const idx = Number(arg) - 1;
      if (idx >= 0 && idx < bosses.length) {
        targetRaw = bosses[idx].raw;
      }
    } else if (mentionedJids.length > 0) {
      targetRaw = mentionedJids[0];
    } else {
      targetRaw = extractDigits(arg);
    }
    if (!targetRaw) {
      await sendText("❌ সঠিক নম্বর বা @মেনশন দিন। তালিকা দেখতে লিখুন: *b4 list*");
      return true;
    }
    removeBoss(targetRaw);
    await sendText(`🔒 গোপনে রিমুভ করা হয়েছে: @${extractDigits(targetRaw) || targetRaw}\n(ওর কাছে কোনো নোটিফিকেশন যায়নি। আবার b4 দিলে আপনার ইনবক্সে Allow/Deny রিকোয়েস্ট আসবে।)`);
    return true;
  }

  // Allow / Deny Boss Requests (Main Bot Admin / Boss)
  const allowDenyMatch = lower.match(/^(?:b4\s+)?(allow|deny)(?:\s+#?(\d+))?$/i);
  if (effectiveBoss && allowDenyMatch) {
    const action = allowDenyMatch[1].toLowerCase();
    const reqNum = allowDenyMatch[2] ? Number(allowDenyMatch[2]) : null;
    const qLower = String(quotedText || "").toLowerCase();
    const data = loadBossData();
    let targetReq = null;
    if (reqNum) {
      targetReq = data.pending.find((r) => Number(r.id) === reqNum);
    } else if (qLower.includes("b4") && qLower.includes("রিকোয়েস্ট")) {
      const idM = qLower.match(/#(\d+)/);
      if (idM) targetReq = data.pending.find((r) => Number(r.id) === Number(idM[1]));
    } else if (data.pending.length === 1 && allowDenyMatch[0].toLowerCase().startsWith("b4 ")) {
      targetReq = data.pending[0];
    }
    if (targetReq) {
      data.pending = data.pending.filter((r) => Number(r.id) !== Number(targetReq.id));
      saveBossData(data);
      if (action === "allow") {
        registerBoss(targetReq.senderId, targetReq.name);
        await sendText(`✅ *Allow করা হয়েছে!* ${targetReq.name} (@${targetReq.digits}) এখন থেকে বটের বস।`);
        if (typeof sendToTarget === "function" && targetReq.chatId) {
          await sendToTarget(targetReq.chatId, `✅ বট এডমিন আপনার *b4* রিকোয়েস্ট Allow করেছেন! এখন থেকে আপনি বস হিসেবে সব কমান্ড চালাতে পারবেন।`);
        }
      } else {
        removeBoss(targetReq.senderId);
        await sendText(`❌ *Deny করা হয়েছে!* ${targetReq.name} (@${targetReq.digits})-কে বস করা হয়নি।`);
        if (typeof sendToTarget === "function" && targetReq.chatId) {
          await sendToTarget(targetReq.chatId, `❌ বট এডমিন আপনার *b4* রিকোয়েস্ট Deny করেছেন।`);
        }
      }
      return true;
    }
  }

  // Requesting b4: Main Bot Admin gets it immediately; anyone else sends Allow/Deny request to Admin inbox
  if (lower === "b4") {
    if (defaultIsBoss) {
      registerBoss(senderId, senderName);
      chatHistories.delete(cid);
      await sendText("✅ আপনি এখন থেকে অফিশিয়ালি আমার বস (Fahim) হিসেবে সেভ হয়েছেন! হুকুম করুন বস 😎");
      return true;
    }
    const data = loadBossData();
    const digits = extractDigits(senderId);
    const alreadyBoss = (digits && data.bosses.includes(digits)) || data.bosses.includes(senderId);
    if (alreadyBoss && !(digits && data.muted.includes(digits)) && !data.muted.includes(senderId)) {
      await sendText("✅ আপনি ইতিমধ্যেই বট বস হিসেবে সেভ আছেন!");
      return true;
    }
    const req = addPendingBossRequest({ senderId, chatId: cid, name: senderName });
    await sendText("⏳ আপনার *b4* (বস) হওয়ার অনুরোধ মূল বট এডমিনের ইনবক্সে পাঠানো হয়েছে। এডমিন Allow করলে আপনি বস হতে পারবেন।");
    if (typeof sendToAdmin === "function") {
      await sendToAdmin(
        `🔔 *নতুন b4 বস রিকোয়েস্ট (#${req.id})*\n\n👤 নাম: ${req.name}\n📱 আইডি: @${req.digits}\n💬 চ্যাট: ${cid}\n\n✅ Allow করতে লিখুন: *b4 allow ${req.id}* (অথবা এই মেসেজে রিপ্লাই দিয়ে *allow*)\n❌ Deny করতে লিখুন: *b4 deny ${req.id}* (অথবা রিপ্লাই দিয়ে *deny*)`
      );
    }
    return true;
  }

  if (effectiveBoss && lower === "ai ac") {
    activeAiChats.add(cid);
    chatHistories.delete(cid);
    lastPhotoByChat.delete(cid);
    lastAudioByChat.delete(cid);
    busyChats.delete(cid);
    saveAiState();
    await sendText("Ai mood on powered by Fahim");
    return true;
  }

  if (effectiveBoss && lower === "ai off") {
    activeAiChats.delete(cid);
    hydrogenChats.delete(cid);
    voiceReplyChats.delete(cid);
    allVoiceReplyChats.delete(cid);
    permissionOnlyChats.delete(cid);
    chatHistories.delete(cid);
    busyChats.delete(cid);
    saveAiState();
    await sendText("Ai mood off by Fahim");
    return true;
  }

  if (!activeAiChats.has(cid)) {
    return false;
  }

  if (effectiveBoss && lower === "hydrogen on") {
    hydrogenChats.add(cid);
    saveAiState();
    await sendText("⚡ Hydrogen Mode ON! এখন থেকে Gemini 4 Hydrogen দিয়ে ডিপ অ্যানালাইসিস, লাইভ সার্চ ও প্রফেশনাল কোডিং সাহায্য পাবেন।");
    return true;
  }

  if (effectiveBoss && lower === "hydrogen off") {
    hydrogenChats.delete(cid);
    saveAiState();
    await sendText("🚀 Hydrogen Mode OFF! এখন থেকে ফাস্ট নরমাল ফ্রি মোডে দ্রুত রিপ্লাই দেওয়া হবে।");
    return true;
  }

  if (effectiveBoss && (lower === "voice ac" || lower === "voice ac on")) {
    voiceReplyChats.add(cid);
    saveAiState();
    await sendText("🎙️ Voice mode ON! এখন থেকে শুধু ভয়েস মেসেজের উত্তর ডিপ সুন্দর ভয়েসে দেওয়া হবে (টেক্সটের উত্তর টেক্সটেই থাকবে)।");
    return true;
  }

  if (effectiveBoss && (lower === "voice ac off" || lower === "normal ac")) {
    voiceReplyChats.delete(cid);
    allVoiceReplyChats.delete(cid);
    saveAiState();
    await sendText("📝 Voice mode OFF! এখন থেকে ভয়েস ও টেক্সট সব মেসেজের উত্তর টেক্সটে দেওয়া হবে।");
    return true;
  }

  if (effectiveBoss && (lower === "all ac" || lower === "all ac on" || lower === "ac all on")) {
    allVoiceReplyChats.add(cid);
    permissionOnlyChats.delete(cid);
    saveAiState();
    await sendText("🎧 All Voice Mode ON! এখন থেকে গ্রুপের সবার সব মেসেজের (টেক্সট, ইমোজি, ভয়েস) উত্তর ডিপ সুন্দর ভয়েসে দেওয়া হবে!");
    return true;
  }

  if (effectiveBoss && lower === "all ac off") {
    allVoiceReplyChats.delete(cid);
    saveAiState();
    await sendText("📝 All Voice Mode OFF! এখন থেকে সব মেসেজে আর ভয়েস যাবে না।");
    return true;
  }

  // Interactive Female & Male Voice Selector: Preview 10s Sample -> Confirm with 'select' (Admin/Boss only)
  const sendVoiceSamplePreview = async (chosen, genderLabel) => {
    pendingVoicePreviewByChat.set(cid, chosen);
    const isFem = FEMALE_VOICE_LIST.some((v) => v.name === chosen.name);
    const sampleText = isFem
      ? `আসসালামু আলাইকুম ফাহিম বস! কেমন আছেন আপনি? আমি ${chosen.name}, আপনার নতুন কিউট মেয়ে ভয়েস স্যাম্পল নিয়ে এসে গেছি। আমার এই কণ্ঠটা যদি আপনার পছন্দ হয়, তাহলে নিচে শুধু select লিখে পাঠিয়ে দিন, আর অন্য ভয়েস শুনতে চাইলে আরেকটা নম্বর রিপ্লাই দিন।`
      : `আসসালামু আলাইকুম ফাহিম বস! কেমন আছেন আপনি? আমি ${chosen.name}, আপনার নতুন ছেলে ভয়েস স্যাম্পল নিয়ে এসে গেছি। আমার এই কণ্ঠটা যদি আপনার পছন্দ হয়, তাহলে নিচে শুধু select লিখে পাঠিয়ে দিন, আর অন্য ভয়েস শুনতে চাইলে আরেকটা নম্বর রিপ্লাই দিন।`;
    try {
      if (typeof setPresence === "function") await setPresence("recording");
      const vData = await generateVoiceReply(sampleText, chosen.name);
      if (vData?.buffer && typeof sendVoice === "function") {
        await sendVoice(vData.buffer, vData.mimetype);
        await sendText(`🎧 *${genderLabel} স্যাম্পল:* ${chosen.label}\n\n✅ এটি ফাইনাল সেট করতে লিখুন: *select*\n🔄 অন্য ভয়েস শুনতে চাইলে লিস্টে আরেকটি নম্বর রিপ্লাই দিন (select না করলে আগের ভয়েসই থাকবে)।`);
        return;
      }
    } catch (e) {
      console.error("[AI_VOICE_PREVIEW_ERR]", e?.message || e);
    } finally {
      if (typeof setPresence === "function") await setPresence("paused").catch(() => {});
    }
    await sendText(`⚠️ স্যাম্পল ভয়েস পাঠানো যায়নি, তবে এটি সেট করতে চাইলে *select* লিখুন: ${chosen.label}`);
  };

  if (effectiveBoss && (lower === "select" || lower === "ok select") && pendingVoicePreviewByChat.has(cid)) {
    const chosen = pendingVoicePreviewByChat.get(cid);
    pendingVoicePreviewByChat.delete(cid);
    chatVoiceByChat.set(cid, chosen.name);
    saveAiState();
    await sendText(`✅ *ফাইনাল সেভ হয়েছে!* এখন থেকে এই চ্যাটের সব ভয়েস *${chosen.label}* কণ্ঠে যাবে।`);
    return true;
  }

  const femaleMatch = lower.match(/^(?:female\s*voice|girl\s*voice|মেয়ে\s*ভয়েস|female\s*list)(?:\s+(\d+))?$/i);
  if (effectiveBoss && femaleMatch) {
    const activeV = chatVoiceByChat.get(cid) || TTS_VOICE;
    if (femaleMatch[1]) {
      const idx = Number(femaleMatch[1]) - 1;
      if (idx >= 0 && idx < FEMALE_VOICE_LIST.length) {
        await sendVoiceSamplePreview(FEMALE_VOICE_LIST[idx], "মেয়ে ভয়েস");
        return true;
      }
      await sendText(`❌ ১ থেকে ${FEMALE_VOICE_LIST.length}-এর মধ্যে নম্বর দিন।`);
      return true;
    }
    lastVoiceMenuByChat.set(cid, "female");
    const lines = FEMALE_VOICE_LIST.map((v, i) => `${i + 1}. *${v.name}* ${v.name === activeV ? "✅" : ""} — ${v.label.replace(v.name + " ", "")}`);
    await sendText(
      `🌸 *সেরা কিউট ও ন্যাচারাল মেয়ে ভয়েস লিস্ট:*\n\n${lines.join("\n")}\n\n👉 যেকোনো ভয়েস শুনতে ও সেট করতে এই মেসেজে *রিপ্লাই দিয়ে নম্বর লিখুন* (যেমন: \`1\`) অথবা লিখুন \`female voice 1\``
    );
    return true;
  }

  const maleMatch = lower.match(/^(?:male\s*voice|boy\s*voice|ছেলে\s*ভয়েস|male\s*list)(?:\s+(\d+))?$/i);
  if (effectiveBoss && maleMatch) {
    const activeV = chatVoiceByChat.get(cid) || TTS_VOICE;
    if (maleMatch[1]) {
      const idx = Number(maleMatch[1]) - 1;
      if (idx >= 0 && idx < MALE_VOICE_LIST.length) {
        await sendVoiceSamplePreview(MALE_VOICE_LIST[idx], "ছেলে ভয়েস");
        return true;
      }
      await sendText(`❌ ১ থেকে ${MALE_VOICE_LIST.length}-এর মধ্যে নম্বর দিন।`);
      return true;
    }
    lastVoiceMenuByChat.set(cid, "male");
    const lines = MALE_VOICE_LIST.map((v, i) => `${i + 1}. *${v.name}* ${v.name === activeV ? "✅" : ""} — ${v.label.replace(v.name + " ", "")}`);
    await sendText(
      `🔥 *সেরা ডিপ ও কিউট ছেলে ভয়েস লিস্ট:*\n\n${lines.join("\n")}\n\n👉 যেকোনো ভয়েস শুনতে ও সেট করতে এই মেসেজে *রিপ্লাই দিয়ে নম্বর লিখুন* (যেমন: \`1\`) অথবা লিখুন \`male voice 1\``
    );
    return true;
  }

  const numReplyMatch = lower.match(/^(\d{1,2})$/);
  if (effectiveBoss && numReplyMatch) {
    const qLower = String(quotedText || "").toLowerCase();
    let menuType = null;
    if (qLower.includes("মেয়ে ভয়েস লিস্ট") || qLower.includes("leda")) {
      menuType = "female";
    } else if (qLower.includes("ছেলে ভয়েস লিস্ট") || qLower.includes("charon")) {
      menuType = "male";
    } else if (!qLower && lastVoiceMenuByChat.has(cid)) {
      menuType = lastVoiceMenuByChat.get(cid);
    }
    if (menuType === "female" || menuType === "male") {
      const list = menuType === "female" ? FEMALE_VOICE_LIST : MALE_VOICE_LIST;
      const idx = Number(numReplyMatch[1]) - 1;
      if (idx >= 0 && idx < list.length) {
        await sendVoiceSamplePreview(list[idx], menuType === "female" ? "মেয়ে ভয়েস" : "ছেলে ভয়েস");
        return true;
      }
      await sendText(`❌ ১ থেকে ${list.length}-এর মধ্যে একটি নম্বর রিপ্লাই দিন।`);
      return true;
    }
  }

  // Talk Mode (Text-to-Talk + Voice-to-Voice), ElevenLabs, BGM, SaveLogo (Admin/Boss only)
  if (effectiveBoss && (lower === "talk on" || lower === "text to talk on")) {
    talkModeChats.add(cid);
    saveAiState();
    await sendText("🗣️ *Talk Mode ON!* এখন যা টেক্সট/গল্প (ইমোশন ট্যাগসহ যেমন [Soft smile], [Whispering], [Sigh]) বা ভয়েস পাঠাবেন, হুবহু সেটাই আপনার সিলেক্ট করা ভয়েসে কনভার্ট হয়ে যাবে! (বন্ধ করতে লিখুন: `talk off`)");
    return true;
  }

  if (effectiveBoss && (lower === "talk off" || lower === "text to talk off")) {
    talkModeChats.delete(cid);
    saveAiState();
    await sendText("💬 *Talk Mode OFF!* এখন আবার স্বাভাবিক AI চ্যাট মোডে ফিরে গেছে।");
    return true;
  }

  if (effectiveBoss && lower === "savelogo") {
    const logoBuf = mediaBuffer && (mediaType === "photo" || mediaType === "sticker") ? mediaBuffer : lastPhotoByChat.get(cid)?.buffer;
    if (!logoBuf) {
      await sendText("❌ আগে আপনার লোগো ছবিটি পাঠান অথবা লোগো ছবির সাথে `savelogo` লিখুন।");
      return true;
    }
    fs.ensureDirSync(CACHE_DIR);
    fs.writeFileSync(BOSS_LOGO_FILE, logoBuf);
    await sendText("✅ আপনার লোগো সেভ করা হয়েছে! এখন যেকোনো ছবি পাঠিয়ে বা রিপ্লাই দিয়ে বলুন `logo bosai da`, ফ্রিতেই ছবির কোনায় লোগো বসিয়ে দেব।");
    return true;
  }

  if (effectiveBoss && /^elevenkey\s+\S+/i.test(rawText)) {
    const val = rawText.replace(/^elevenkey\s+/i, "").trim();
    if (val.toLowerCase() === "off" || val.toLowerCase() === "clear") {
      clearElevenApiKey();
      elevenVoiceByChat.delete(cid);
      saveAiState();
      await sendText("🗑️ ElevenLabs API Key মুছে ফেলা হয়েছে এবং আবার Gemini ভয়েসে ফিরে গেছে।");
      return true;
    }
    saveElevenApiKey(val);
    await sendText("✅ ElevenLabs API Key সেভ করা হয়েছে! ভয়েস দেখতে ও সিলেক্ট করতে লিখুন: `eleven voices`");
    return true;
  }

  if (effectiveBoss && lower === "eleven off") {
    elevenVoiceByChat.delete(cid);
    saveAiState();
    await sendText("🎙️ ElevenLabs ভয়েস OFF! এখন আবার Gemini ভয়েস (`Charon`/`Leda`) চলবে।");
    return true;
  }

  if (effectiveBoss && /^eleven\s+set\s+[a-zA-Z0-9_-]{8,}$/i.test(rawText)) {
    const vId = rawText.replace(/^eleven\s+set\s+/i, "").trim();
    const chosen = { id: vId, name: `Custom (${vId.slice(0, 8)}...)` };
    elevenVoiceByChat.set(cid, chosen);
    saveAiState();
    await sendText(`✅ ElevenLabs ভয়েস ID সেট হয়েছে: *${vId}*`);
    return true;
  }

  if (effectiveBoss && (lower === "eleven voices" || lower === "eleven list")) {
    const eKey = getElevenApiKey();
    if (!eKey) {
      await sendText("❌ আগে ElevenLabs API Key সেভ করুন:\n`elevenkey আপনার_ElevenLabs_Key`");
      return true;
    }
    const curId = elevenVoiceByChat.get(cid)?.id || "";
    try {
      const r = await axios.get("https://api.elevenlabs.io/v1/voices", {
        headers: { "xi-api-key": eKey },
        timeout: 15000
      });
      const voices = Array.isArray(r?.data?.voices) ? r.data.voices : [];
      if (voices.length === 0) {
        await sendText("❌ আপনার ElevenLabs অ্যাকাউন্টে কোনো ভয়েস পাওয়া যায়নি।");
        return true;
      }
      const { ordered, text } = buildElevenVoiceBoxesMessage(voices, curId, false);
      elevenMenuCacheByChat.set(cid, ordered.map((v) => ({ id: v.id, name: v.name })));
      await sendText(text);
    } catch (e) {
      const st = e?.response?.status || "ERR";
      if (st === 401 || st === 403) {
        const { ordered, text } = buildElevenVoiceBoxesMessage(ELEVEN_FALLBACK_VOICES, curId, true);
        elevenMenuCacheByChat.set(cid, ordered.map((v) => ({ id: v.id, name: v.name })));
        await sendText(text);
      } else {
        await sendText(`❌ ElevenLabs ভয়েস লোড করা যায়নি (${st})। Key ঠিক আছে কি না দেখুন।`);
      }
    }
    return true;
  }

  const elevenPickMatch = lower.match(/^eleven\s+(\d{1,3})$/);
  if (effectiveBoss && elevenPickMatch) {
    const cached = elevenMenuCacheByChat.get(cid) || [];
    const idx = Number(elevenPickMatch[1]) - 1;
    if (idx < 0 || idx >= cached.length) {
      await sendText("❌ আগে `eleven voices` লিখে সঠিক নম্বর দিন।");
      return true;
    }
    const chosen = cached[idx];
    elevenVoiceByChat.set(cid, chosen);
    saveAiState();
    await sendText(`✅ ElevenLabs ভয়েস সেট হয়েছে: *${chosen.name}*`);
    return true;
  }

  if (effectiveBoss && (lower === "bgm off" || lower === "set bgm off")) {
    bgmEnabledChats.delete(cid);
    saveAiState();
    await sendText("🔇 ব্যাকগ্রাউন্ড মিউজিক OFF করা হয়েছে।");
    return true;
  }

  if (effectiveBoss && (lower === "bgm set" || lower === "bgm on" || lower === "set bgm")) {
    const bgmPath = getBgmPath(cid);
    if (mediaBuffer && mediaType === "video") {
      fs.ensureDirSync(CACHE_DIR);
      const tmpVid = path.join(os.tmpdir(), `siyam_bgm_vid_${Date.now()}.mp4`);
      fs.writeFileSync(tmpVid, mediaBuffer);
      const ok = await extractAudioFileToMp3(tmpVid, bgmPath);
      try { fs.unlinkSync(tmpVid); } catch (_) {}
      if (ok) {
        bgmEnabledChats.add(cid);
        saveAiState();
        await sendText("🎵 ভিডিও থেকে অডিও বের করে ব্যাকগ্রাউন্ড মিউজিক সেভ ও ON করা হয়েছে!");
        return true;
      }
    }
    const audioBuf = mediaBuffer && isAudioAttachment(mediaType, attachments) ? mediaBuffer : lastAudioByChat.get(cid)?.buffer;
    if (audioBuf) {
      fs.ensureDirSync(CACHE_DIR);
      fs.writeFileSync(bgmPath, audioBuf);
      bgmEnabledChats.add(cid);
      saveAiState();
      await sendText("🎵 ব্যাকগ্রাউন্ড মিউজিক সেভ ও ON হয়েছে! এখন থেকে ভয়েসের পেছনে হালকা মিউজিক বাজবে।");
      return true;
    }
    if (fs.existsSync(bgmPath)) {
      bgmEnabledChats.add(cid);
      saveAiState();
      await sendText("🎵 সেভ করা ব্যাকগ্রাউন্ড মিউজিক ON করা হয়েছে!");
      return true;
    }
    await sendText("❌ কোনো মিউজিক/অডিও পাঠানো হয়নি।\n👉 অডিও বা ভিডিওতে রিপ্লাই দিয়ে লিখুন: `set bgm`\n👉 অথবা লিংক দিয়ে লিখুন: `set bgm https://...`\n👉 অথবা নাম দিয়ে লিখুন: `set bgm sad romantic piano`");
    return true;
  }

  if (effectiveBoss && /^(?:set\s+bgm|bgm)\s+\S+/i.test(rawText)) {
    const q = rawText.replace(/^(?:set\s+bgm|bgm)\s+/i, "").trim();
    const bgmPath = getBgmPath(cid);
    const isUrl = /https?:\/\/\S+/i.test(q);
    await sendText(isUrl ? "⏳ লিংক থেকে অডিও (MP3) বের করে ব্যাকগ্রাউন্ড মিউজিক সেট করা হচ্ছে..." : `⏳ ব্যাকগ্রাউন্ড মিউজিক খোঁজা ও সেট করা হচ্ছে: *${q}* ...`);
    const ok = await downloadBgmByName(q, bgmPath);
    if (ok) {
      bgmEnabledChats.add(cid);
      saveAiState();
      await sendText(isUrl ? "🎵 লিংক থেকে অডিও নিয়ে ব্যাকগ্রাউন্ড মিউজিক সেট ও ON করা হয়েছে! এখন ভয়েস বা `talk on` চালালে পেছনে মিউজিক বাজবে।" : `🎵 ব্যাকগ্রাউন্ড মিউজিক সেট ও ON হয়েছে: *${q}*! এখন ভয়েস বা \`talk on\` চালালে পেছনে মিউজিক থাকবে।`);
    } else {
      await sendText("❌ লিংক বা নাম থেকে অডিও নেওয়া যায়নি। (সরাসরি অডিও/MP3 বা ভিডিওতে রিপ্লাই দিয়ে `set bgm` লিখলে ১০০% কাজ করবে)");
    }
    return true;
  }

  // Bot-to-Bot Anti-Loop Management (Admin/Boss only)
  if (effectiveBoss && /^(?:ignorebot|unignorebot|botlist)(?:\s|$)/i.test(lower)) {
    if (lower === "botlist" || lower === "ignorebot list") {
      const list = Array.from(ignoredBots);
      if (list.length === 0) {
        await sendText("🤖 বর্তমানে কোনো ইগনোর করা বট নেই (গ্রুপে অন্য ফর্কের বট মেসেজ দিলে অটোমেটিক যুক্ত হয়ে যাবে)।");
      } else {
        await sendText(`🤖 *ইগনোর করা বট লিস্ট (${list.length}টি):*\n${list.map((b, i) => `${i + 1}. ${b}`).join("\n")}`);
      }
      return true;
    }
    const targets = new Set();
    for (const j of mentionedJids) {
      targets.add(j);
      const d = extractDigits(j);
      if (d) targets.add(d);
    }
    if (quotedSenderId) {
      targets.add(quotedSenderId);
      const qd = extractDigits(quotedSenderId);
      if (qd) targets.add(qd);
    }
    const argNums = lower.replace(/^(?:ignorebot|unignorebot)\s*/i, "").match(/\d{7,15}/g) || [];
    for (const n of argNums) targets.add(n);
    if (targets.size === 0) {
      await sendText("❌ অন্য বটের মেসেজে রিপ্লাই দিয়ে বা মেনশন/নম্বর দিয়ে লিখুন: `ignorebot @bot` বা `unignorebot @bot`");
      return true;
    }
    if (lower.startsWith("unignorebot")) {
      for (const t of targets) ignoredBots.delete(t);
      saveAiState();
      await sendText("✅ বটটি ইগনোর লিস্ট থেকে রিমুভ করা হয়েছে!");
    } else {
      for (const t of targets) ignoredBots.add(t);
      saveAiState();
      await sendText("✅ এই বটটিকে স্থায়ীভাবে ইগনোর করা হয়েছে! এখন থেকে আর বট-টু-বট রিপ্লাই হবে না।");
    }
    return true;
  }

  // Group Permission & Anti-Spam System (Admin/Boss only)
  if (effectiveBoss && /^(?:perm|permission|allow)(?:\s|$)/i.test(lower)) {
    if (lower === "perm off" || lower === "permission off") {
      permissionOnlyChats.delete(cid);
      saveAiState();
      await sendText("🔓 পারমিশন মোড OFF! এখন থেকে গ্রুপের সবাই বটের সাথে কথা বলতে পারবে।");
      return true;
    }
    if (lower === "perm clear" || lower === "permission clear") {
      allowedChatUsers.delete(cid);
      permissionOnlyChats.delete(cid);
      saveAiState();
      await sendText("🗑️ পারমিশন লিস্ট ক্লিয়ার করা হয়েছে এবং সবাইকে আবার কথা বলার অনুমতি দেওয়া হয়েছে।");
      return true;
    }
    if (lower === "perm list" || lower === "permission list") {
      const list = Array.from(allowedChatUsers.get(cid) || []);
      const modeStr = permissionOnlyChats.has(cid) ? "ON (শুধু অনুমোদিত মেম্বার)" : "OFF (সবার জন্য খোলা)";
      await sendText(
        `🛡️ গ্রুপ পারমিশন স্ট্যাটাস: ${modeStr}\n` +
        (list.length ? `অনুমোদিত ইউজার (${list.length} জন):\n` + list.map((d, i) => `${i + 1}. @${d}`).join("\n") : "কোনো আলাদা ইউজার অ্যাড করা নেই।")
      );
      return true;
    }
    if (/^(?:perm\s+(?:remove|rm|del)|unperm)\b/i.test(lower)) {
      const targets = new Set();
      for (const m of mentionedJids) {
        const d = extractDigits(m);
        if (d) targets.add(d);
      }
      if (quotedSenderId) {
        const qd = extractDigits(quotedSenderId);
        if (qd) targets.add(qd);
      }
      if (targets.size === 0) {
        await sendText("❌ যাকে বাদ দিতে চান তাকে মেনশন করে লিখুন: perm remove @নাম");
        return true;
      }
      const setVal = allowedChatUsers.get(cid) || new Set();
      for (const d of targets) setVal.delete(d);
      allowedChatUsers.set(cid, setVal);
      saveAiState();
      await sendText(`✅ ${targets.size} জনকে পারমিশন লিস্ট থেকে বাদ দেওয়া হয়েছে।`);
      return true;
    }
    const targets = new Set();
    for (const m of mentionedJids) {
      const d = extractDigits(m);
      if (d) targets.add(d);
    }
    if (quotedSenderId) {
      const qd = extractDigits(quotedSenderId);
      if (qd) targets.add(qd);
    }
    if (targets.size === 0) {
      await sendText("🛡️ যাকে পারমিশন দিতে চান তাকে মেনশন করে লিখুন:\nperm @নাম1 @নাম2\n\nসবার জন্য আবার চালু করতে লিখুন: ac all on বা perm off");
      return true;
    }
    const setVal = allowedChatUsers.get(cid) || new Set();
    for (const d of targets) setVal.add(d);
    allowedChatUsers.set(cid, setVal);
    permissionOnlyChats.add(cid);
    saveAiState();
    const addedTags = Array.from(targets).map((d) => `@${d}`).join(", ");
    await sendText(`🛡️ পারমিশন মোড ON!\nএখন থেকে শুধু বট এডমিন ও অনুমোদিত (${addedTags}) কথা বলতে ও ভয়েস পেতে পারবে—বাকিদের স্পাম ইগনোর করা হবে।\n\nসবার জন্য আবার খুলতে লিখুন: ac all on বা perm off`);
    return true;
  }

  if (effectiveBoss && /^unperm(?:\s|$)/i.test(lower)) {
    const targets = new Set();
    for (const m of mentionedJids) {
      const d = extractDigits(m);
      if (d) targets.add(d);
    }
    if (quotedSenderId) {
      const qd = extractDigits(quotedSenderId);
      if (qd) targets.add(qd);
    }
    if (targets.size === 0) {
      await sendText("❌ যাকে বাদ দিতে চান তাকে মেনশন করে লিখুন: unperm @নাম");
      return true;
    }
    const setVal = allowedChatUsers.get(cid) || new Set();
    for (const d of targets) setVal.delete(d);
    allowedChatUsers.set(cid, setVal);
    saveAiState();
    await sendText(`✅ ${targets.size} জনকে পারমিশন লিস্ট থেকে বাদ দেওয়া হয়েছে।`);
    return true;
  }
  await ensureCloudMemoriesSynced();

  if (effectiveBoss && /^setkey\s+\S+/i.test(rawText)) {
    const newKeys = rawText.replace(/^setkey\s+/i, "").split(/\s+/).map((s) => s.trim()).filter(Boolean);
    clearGeminiApiKeys();
    for (const k of newKeys) addGeminiApiKey(k);
    await sendText(`✅ নতুন ${newKeys.length}টি Gemini API Key সেভ করা হয়েছে! (মোট Key: ${getGeminiApiKeys().length}টি)`);
    return true;
  }

  if (effectiveBoss && /^addkey\s+\S+/i.test(rawText)) {
    const extraKeys = rawText.replace(/^addkey\s+/i, "").split(/\s+/).map((s) => s.trim()).filter(Boolean);
    let total = getGeminiApiKeys().length;
    for (const k of extraKeys) total = addGeminiApiKey(k);
    await sendText(`✅ ${extraKeys.length}টি নতুন API Key যোগ করা হয়েছে! এখন মোট ${total}টি Key অটোমেটিক রোটেশন করবে।`);
    return true;
  }

  if (effectiveBoss && lower === "listkeys") {
    const keys = getGeminiApiKeys();
    await sendText(
      keys.length === 0
        ? "🔑 কোনো API Key সেভ করা নেই।"
        : `🔑 সেভ করা API Key (${keys.length}টি):\n` + keys.map((k, i) => `${i + 1}. ${k.slice(0, 10)}...${k.slice(-4)}`).join("\n")
    );
    return true;
  }

  if (effectiveBoss && lower === "clearkeys") {
    clearGeminiApiKeys();
    await sendText("🗑️ সব সেভ করা API Key মুছে ফেলা হয়েছে।");
    return true;
  }

  if (effectiveBoss && (lower === "memory list" || lower === "মেমোরি দেখাও")) {
    const memories = loadBossMemories();
    if (memories.length === 0) {
      await sendText("📂 বস, এখনো কোনো স্থায়ী মেমোরি সেভ করা নেই।");
    } else {
      await sendText(
        `🧠 বসের সেভ করা মেমোরি (${memories.length}টি):\n${memories
          .map((m, i) => `${i + 1}. ${m}`)
          .join("\n")}\n\nকোনোটা ডিলিট করতে লিখুন: memory del <নম্বর>`
      );
    }
    return true;
  }

  const delMatch = lower.match(/^(?:memory\s+(?:del|delete|rm)|মেমোরি\s+ডিলিট)\s+(\d+)$/i);
  if (effectiveBoss && delMatch) {
    const idx = Number(delMatch[1]) - 1;
    const memories = loadBossMemories();
    if (idx < 0 || idx >= memories.length) {
      await sendText(`❌ ${delMatch[1]} নম্বর মেমোরি পাওয়া যায়নি।`);
    } else {
      const removed = memories.splice(idx, 1)[0];
      await saveBossMemories(memories);
      await sendText(`🗑️ ${delMatch[1]} নম্বর মেমোরি ডিলিট করা হয়েছে:\n"${removed}"`);
    }
    return true;
  }

  if (effectiveBoss && (lower === "memory clear" || lower === "সব মেমোরি মুছো")) {
    await saveBossMemories([]);
    await sendText("🗑️ বসের সব স্থায়ী মেমোরি মুছে ফেলা হয়েছে।");
    return true;
  }

  if (effectiveBoss && rawText && isMemorySaveIntent(rawText)) {
    let memToSave = extractDirectMemoryText(rawText);
    if (!memToSave && mediaBuffer && isAudioAttachment(mediaType, attachments)) {
      try {
        const aMime = (attachments?.[0]?.mimetype || "audio/ogg").split(";")[0].trim() || "audio/ogg";
        const sttM = await callChatModelWithFallback({
          contents: [{ role: "user", parts: [{ inlineData: { mimeType: aMime, data: mediaBuffer.toString("base64") } }, { text: "এই অডিওতে ঠিক কী বলা হয়েছে বা কী তথ্য আছে তা সংক্ষেপে স্পষ্ট বাংলায় লিখে দাও।" }] }],
          generationConfig: { maxOutputTokens: 400 }
        }, false);
        const trTxt = sttM?.data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
        if (trTxt) memToSave = `ভয়েস মেমোরি: ${trTxt}`;
      } catch (_) {}
    }
    if (!memToSave && quotedText && String(quotedText).trim().length >= 3) {
      memToSave = String(quotedText).replace(/[\u200b\u200c\u200d]/g, "").trim();
    }
    if (!memToSave) {
      const gLog = groupConversationLog.get(cid) || [];
      const combinedCtx = [...(chatHistories.get(cid) || [])];
      if (gLog.length > 0) {
        combinedCtx.push({ role: "user", parts: [{ text: "গ্রুপে এখন পর্যন্ত যা কথা হয়েছে:\n" + gLog.slice(-25).join("\n") }] });
      }
      try {
        memToSave = await summarizeMemoryFromContext(rawText, combinedCtx);
      } catch (_) {}
      if (!memToSave && gLog.length > 0) {
        memToSave = "গ্রুপ আলোচনা: " + gLog.slice(-6).join(" | ").slice(0, 600);
      }
    }
    if (memToSave) {
      const memories = loadBossMemories();
      if (!memories.includes(memToSave)) {
        memories.push(memToSave);
      }
      await saveBossMemories(memories.slice(-120));
      await sendText(`🧠 জি বস! স্থায়ী গ্লোবাল মেমোরিতে সেভ করলাম:\n"${memToSave}"`);
      return true;
    }
  }

  const hasPhoto = Boolean(mediaBuffer && (mediaType === "photo" || mediaType === "sticker"));
  const hasAudio = Boolean(mediaBuffer && isAudioAttachment(mediaType, attachments));
  const hasVideo = Boolean(mediaBuffer && mediaType === "video");
  const hasDocument = Boolean(mediaBuffer && !hasAudio && (mediaType === "document" || mediaType === "file"));

  if (hasPhoto && mediaBuffer) {
    const rawMime = attachments?.[0]?.mimetype || "image/jpeg";
    lastPhotoByChat.set(cid, { buffer: mediaBuffer, mimeType: rawMime.split(";")[0].trim() || "image/jpeg" });
  }
  if (hasAudio && mediaBuffer) {
    const rawAMime = attachments?.[0]?.mimetype || "audio/mpeg";
    lastAudioByChat.set(cid, { buffer: mediaBuffer, mimeType: rawAMime.split(";")[0].trim() || "audio/mpeg" });
  }

  if (!rawText && !hasPhoto && !hasAudio && !hasVideo && !hasDocument) {
    return true;
  }

  // Group Permission Gate: পারমিশন মোড অন থাকলে শুধু এডমিন ও অনুমোদিত মেম্বারই রিপ্লাই পাবে
  if (permissionOnlyChats.has(cid) && !effectiveBoss) {
    const senderDigits = extractDigits(senderId);
    const allowedSet = allowedChatUsers.get(cid);
    if (!allowedSet || !allowedSet.has(senderDigits)) {
      return true;
    }
  }

  // Per-user Anti-Spam Cooldown (গ্রুপে সাধারণ মেম্বারদের অতিরিক্ত স্পাম আটকাবে)
  if (!effectiveBoss && cid.endsWith("@g.us")) {
    const uKey = `${cid}::${extractDigits(senderId)}`;
    const lastU = userCooldownMap.get(uKey) || 0;
    if (Date.now() - lastU < 4000) {
      return true;
    }
    userCooldownMap.set(uKey, Date.now());
  }

  // Instant Silent Stop: বট রিপ্লাই/ভয়েস তৈরি করার সময় 'z' লিখলে সাথে সাথে থেমে যাবে (কোনো মেসেজ দেবে না)
  if (effectiveBoss && lower === "z" && busyChats.has(cid)) {
    chatRunSeq.set(cid, (chatRunSeq.get(cid) || 0) + 1);
    const tmr = activePresenceTimers.get(cid);
    if (tmr) {
      clearInterval(tmr);
      activePresenceTimers.delete(cid);
    }
    busyChats.delete(cid);
    if (typeof setPresence === "function") {
      setPresence("paused").catch(() => {});
    }
    return true;
  }

  // Strict Anti-Spam Lock: বট টাইপিং/রিপ্লাই চলাকালীন নতুন মেসেজ এলে তা কিউতে জমা না করে সরাসরি ইগনোর করবে
  if (busyChats.has(cid)) {
    return true;
  }

  busyChats.add(cid);
  const myRunId = (chatRunSeq.get(cid) || 0) + 1;
  chatRunSeq.set(cid, myRunId);
  const isCancelled = () => chatRunSeq.get(cid) !== myRunId;

  (async () => {
    const isHydrogen = hydrogenChats.has(cid);
    const isVoiceMode = voiceReplyChats.has(cid);
    const shouldReplyWithVoice = typeof sendVoice === "function" && (talkModeChats.has(cid) || allVoiceReplyChats.has(cid) || (isVoiceMode && hasAudio));
    const presenceType = shouldReplyWithVoice ? "recording" : "composing";
    let presenceTimer = null;

    try {
      if (typeof setPresence === "function") {
        await setPresence(presenceType);
        presenceTimer = setInterval(() => {
          if (isCancelled()) return;
          setPresence(presenceType).catch(() => {});
        }, 4500);
        activePresenceTimers.set(cid, presenceTimer);
      }

      await waitAntiSpamWindow(cid, isHydrogen);
      if (isCancelled()) return;

      if (talkModeChats.has(cid)) {
        let exactSpeechText = rawText;
        if (hasAudio && mediaBuffer) {
          const audioMime = (attachments?.[0]?.mimetype || "audio/ogg").split(";")[0].trim() || "audio/ogg";
          const sttRes = await callChatModelWithFallback(
            {
              contents: [
                {
                  role: "user",
                  parts: [
                    { inlineData: { mimeType: audioMime, data: mediaBuffer.toString("base64") } },
                    { text: "এই অডিওতে ঠিক যা বলা হয়েছে, কোনো কিছু যোগ বা বাদ না দিয়ে হুবহু শুধু সেই কথাগুলো টেক্সটে লিখে দাও।" }
                  ]
                }
              ],
              generationConfig: { maxOutputTokens: 1024 }
            },
            false
          );
          if (isCancelled()) return;
          exactSpeechText =
            sttRes?.data?.candidates?.[0]?.content?.parts
              ?.map((p) => p.text || "")
              .join("")
              .trim() || "";
        }
        if (!exactSpeechText) {
          await sendText("❌ ভয়েস বা লেখা বোঝা যায়নি।");
          return;
        }
        const vOut = await generateVoiceReply(exactSpeechText, chatVoiceByChat.get(cid) || TTS_VOICE, cid);
        if (isCancelled()) return;
        if (vOut?.buffer && typeof sendVoice === "function") {
          await sendVoice(vOut.buffer, vOut.mimetype);
        } else {
          await sendText("⚠️ ভয়েস তৈরি করা যায়নি, Key কোটা বা কানেকশন চেক করুন।");
        }
        return;
      }

      const history = chatHistories.get(cid) || [];
      if (hasPhoto && mediaBuffer) {
        const rawMime = attachments?.[0]?.mimetype || "image/jpeg";
        const cleanMime = rawMime.split(";")[0].trim() || "image/jpeg";
        lastPhotoByChat.set(cid, { buffer: mediaBuffer, mimeType: cleanMime });
      }
      const cachedPhoto = lastPhotoByChat.get(cid);

      if (rawText && !hasAudio && !hasVideo && wantsImageGeneration(rawText, hasPhoto, Boolean(cachedPhoto), history)) {
        let imgPrompt = rawText;
        if (/^(?:koi\s*)?(?:daw|dao|generate\s*kor|generate\s*koro|baniye\s*dao|banai\s*daw|daw\s*banai|banao|create\s*kor|edit\s*kor|edit\s*koro|দাও|করো|বানাও)[.! ]*$/i.test(rawText) && history.length > 0) {
          const lastUserOrModel = history
            .slice(-3)
            .map((h) => h.parts?.map((p) => p.text || "").join(" "))
            .join("\n");
          imgPrompt = `Follow the exact image/edit request from our recent conversation and generate the image:\n${lastUserOrModel}\nUser command: ${rawText}`;
        }

        const refBuf = hasPhoto ? mediaBuffer : cachedPhoto?.buffer || null;
        const refMime = hasPhoto
          ? (attachments?.[0]?.mimetype || "image/jpeg").split(";")[0].trim()
          : cachedPhoto?.mimeType || "image/jpeg";

        if (refBuf) {
          const fastLocal = await editPhotoLocallyWithFfmpeg(refBuf, imgPrompt);
          if (fastLocal) {
            await sendImage(fastLocal, "✨ আপনার ছবি এডিট করে দেওয়া হয়েছে!");
            return;
          }
        } else if (/logo|watermark|লোগো|ওয়াটারমার্ক|bosai|bosiye|বসাও|বসিয়ে/i.test(imgPrompt)) {
          await sendText(
            fs.existsSync(BOSS_LOGO_FILE)
              ? "❌ কোন ছবিতে লোগো বসাবো? ছবিটি পাঠিয়ে বা ছবির রিপ্লাইতে `logo bosai da` লিখুন।"
              : "❌ আগে আপনার লোগো ছবিটি পাঠিয়ে `savelogo` লিখুন, তারপর যেকোনো ছবিতে `logo bosai da` বলুন।"
          );
          return;
        }

        try {
          const { imgBuffer, caption } = await generateImageReply(imgPrompt, refBuf, refMime);
          if (imgBuffer) {
            await sendImage(imgBuffer, caption || "আপনার ছবি তৈরি হয়ে গেছে! ✨");
            return;
          }
          if (caption) {
            await sendText(caption);
            return;
          }
        } catch (imgErr) {
          const imgStatus = imgErr?.response?.status || imgErr?.code || "ERR";
          console.error("[AI_IMG_ERR]", imgStatus, imgErr?.response?.data || imgErr?.message);

          if (!refBuf) {
            try {
              const freeImg = await generateFreePollinationsImage(imgPrompt);
              if (freeImg) {
                await sendImage(freeImg, "✨ আপনার ছবি তৈরি হয়ে গেছে!");
                return;
              }
            } catch (freeErr) {
              console.error("[AI_FREE_IMG_ERR]", freeErr?.message);
            }
          }

          await sendText(`⚠️ ছবি তৈরি/এডিট করা যায়নি (${imgStatus})। ফ্রি Gemini API Key-তে AI ফটো-এডিটিং বন্ধ থাকে (তবে নতুন ছবি তৈরি, লোগো বসানো ও পাসপোর্ট/সাদা-কালো এডিট ফ্রিতে চলবে)।`);
          return;
        }
      }
      const memories = loadBossMemories();
      const userParts = [];

      if (hasPhoto) {
        const rawMime = attachments?.[0]?.mimetype || "image/jpeg";
        const cleanMime = rawMime.split(";")[0].trim() || "image/jpeg";
        userParts.push({
          inlineData: {
            mimeType: cleanMime,
            data: mediaBuffer.toString("base64")
          }
        });
      } else if (hasAudio) {
        const rawMime = attachments?.[0]?.mimetype || "audio/ogg";
        const cleanMime = rawMime.split(";")[0].trim() || "audio/ogg";
        userParts.push({
          inlineData: {
            mimeType: cleanMime,
            data: mediaBuffer.toString("base64")
          }
        });
      } else if (hasVideo) {
        if (mediaBuffer.length <= 15 * 1024 * 1024) {
          const rawMime = attachments?.[0]?.mimetype || "video/mp4";
          const cleanMime = rawMime.split(";")[0].trim() || "video/mp4";
          userParts.push({
            inlineData: {
              mimeType: cleanMime,
              data: mediaBuffer.toString("base64")
            }
          });
        } else {
          await sendText("⚠️ ভিডিওটি ১৫ MB-এর বেশি বড় হওয়ায় প্রসেস করা যায়নি। অনুগ্রহ করে ছোট ভিডিও পাঠান।");
          return;
        }
      } else if (hasDocument) {
        const docMime = String(attachments?.[0]?.mimetype || "application/octet-stream").split(";")[0].trim().toLowerCase();
        const docName = String(attachments?.[0]?.fileName || attachments?.[0]?.filename || "file");
        if (docMime === "application/pdf" || docName.toLowerCase().endsWith(".pdf")) {
          if (mediaBuffer.length <= 15 * 1024 * 1024) {
            userParts.push({
              inlineData: {
                mimeType: "application/pdf",
                data: mediaBuffer.toString("base64")
              }
            });
          } else {
            await sendText("⚠️ PDF ফাইলটি ১৫ MB-এর বেশি বড় হওয়ায় পড়া যায়নি।");
            return;
          }
        } else {
          const textContent = mediaBuffer.toString("utf8").slice(0, 28000);
          userParts.push({
            text: `[ইউজার "${docName}" (${docMime}) ফাইলটি পাঠিয়েছেন — ফাইলের বিষয়বস্তু]:\n${textContent}`
          });
        }
      }

      const roleTag = effectiveBoss ? "[বস ফাহিম ভাই বলছেন]" : "[একজন সাধারণ ইউজার বলছেন]";
      let promptBody = rawText;
      if (!promptBody) {
        if (hasAudio) {
          promptBody =
            "ইউজার একটি ভয়েস মেসেজ পাঠিয়েছেন। অডিওতে যা বলা হয়েছে তা মনোযোগ দিয়ে শুনে সরাসরি তার উত্তর দাও (অডিও অস্পষ্ট বা খালি হলে বিনয়ের সাথে আবার বলতে বলো)।";
        } else if (hasPhoto) {
          promptBody = "এই ছবিটি দেখো এবং কী আছে তা বলো।";
        } else if (hasVideo) {
          promptBody = "এই ভিডিওটি মনোযোগ দিয়ে দেখে ও শুনে এর বিষয়বস্তু বুঝিয়ে বলো।";
        } else if (hasDocument) {
          promptBody = "এই ফাইলটি পড়ে এর মূল বিষয়বস্তু বা সমাধান বুঝিয়ে বলো।";
        }
      }

      const directMsgUrls = (rawText.match(/https?:\/\/[^\s<>"]+/gi) || []).slice(0, 2);
      let urlReadContext = "";
      if (directMsgUrls.length > 0) {
        try {
          const urlBodies = await Promise.allSettled(directMsgUrls.map((u) => fetchPageBody(u)));
          const fetched = urlBodies
            .map((b, i) => (b.status === "fulfilled" && b.value ? `[লিংকের তথ্য - ${directMsgUrls[i]}]:\n${b.value}` : ""))
            .filter(Boolean);
          if (fetched.length > 0) {
            urlReadContext = fetched.join("\n\n").slice(0, 8000);
          }
        } catch (_) {}
      }

      // শুধুমাত্র Hydrogen Mode অন থাকলে (বা রিয়েল-টাইম সার্চের দরকার হলে) ডিপ সার্চ চালাবে, নরমাল মোড সুপার-ফাস্ট থাকবে
      const useSearch = isHydrogen && needsLiveSearch(rawText);
      let liveSearchContext = "";
      if (useSearch && rawText) {
        try {
          liveSearchContext = await Promise.race([
            fetchLiveWebContext(rawText),
            sleep(8000).then(() => "")
          ]);
        } catch (_) {
          liveSearchContext = "";
        }
      }

      let extraContext = "";
      if (urlReadContext) {
        extraContext += `\n\n[ইউজারের দেওয়া লিংক থেকে পড়া তথ্য]:\n${urlReadContext}`;
      }
      if (liveSearchContext) {
        extraContext += `\n\n[লাইভ ডিপ ওয়েব সার্চ ও পেজ বিশ্লেষণ — নিচের তথ্যগুলো যাচাই করে সরাসরি ও পূর্ণাঙ্গ উত্তর দাও]:\n${liveSearchContext}`;
      }
      const finalUserText = `${roleTag}: ${promptBody}${extraContext}`;

      userParts.push({ text: finalUserText });

      const contents = [
        ...history,
        { role: "user", parts: userParts }
      ];

      const res = await callChatModelWithFallback(
        {
          systemInstruction: {
            parts: [{ text: getSystemPrompt(effectiveBoss, memories, isHydrogen, !effectiveBoss && (iqTargets.has(senderId) || (sDigitsEarly && iqTargets.has(sDigitsEarly))), senderName) }]
          },
          contents,
          generationConfig: {
            maxOutputTokens: isHydrogen ? 4096 : 1024
          }
        },
        isHydrogen
      );

      let replyText =
        res?.data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "দুঃখিত, আমি এই মুহূর্তে উত্তর দিতে পারছি না।";

      replyText = stripCodeFencesIfConfirmed(rawText, replyText);

      const historyLabel = hasAudio
        ? `${roleTag}: [ভয়েস মেসেজ] ${rawText || ""}`.trim()
        : hasPhoto
          ? `${roleTag}: [ছবি] ${rawText || ""}`.trim()
          : hasVideo
            ? `${roleTag}: [ভিডিও] ${rawText || ""}`.trim()
            : `${roleTag}: ${rawText}`;

      const updatedHistory = [
        ...history,
        { role: "user", parts: [{ text: historyLabel }] },
        { role: "model", parts: [{ text: replyText }] }
      ].slice(-16);

      chatHistories.set(cid, updatedHistory);

      if (isCancelled()) return;

      if (shouldReplyWithVoice) {
        try {
          const voiceData = await generateVoiceReply(replyText, chatVoiceByChat.get(cid) || TTS_VOICE, cid);
          if (isCancelled()) return;
          if (voiceData?.buffer) {
            await sendVoice(voiceData.buffer, voiceData.mimetype);
            return;
          }
        } catch (ttsErr) {
          console.error("[AI_TTS_ERR]", ttsErr?.response?.status || "", ttsErr?.response?.data || ttsErr?.message);
        }
        if (isCancelled()) return;
        await sendText(replyText);
        return;
      }

      if (isCancelled()) return;
      await sendText(replyText);
    } catch (err) {
      const status = err?.response?.status || err?.code || "ERR";
      console.error("[AI_HANDLER_ERR]", status, err?.response?.data || err?.message);
      if (status === 429) {
        await sendText("⏳ একটু ধীরে মেসেজ দিন! ফ্রি লিমিট পূর্ণ হয়ে গেছে, কয়েক সেকেন্ড পর আবার চেষ্টা করুন।");
      } else if (status === 401) {
        await sendText("🔑 API Key-টি বাতিল (401) বা সেট করা নেই! Google AI Studio থেকে নতুন Key নিয়ে বটে লিখুন:\nsetkey আপনার_নতুন_API_Key");
      } else {
        await sendText(`সার্ভারে একটু সমস্যা হচ্ছে বা API Key ঠিক নেই (${status}), অনুগ্রহ করে পরে আবার চেষ্টা করুন।`);
      }
    } finally {
      if (presenceTimer) {
        clearInterval(presenceTimer);
      }
      if (activePresenceTimers.get(cid) === presenceTimer) {
        activePresenceTimers.delete(cid);
      }
      if (!isCancelled()) {
        busyChats.delete(cid);
      }
      if (typeof setPresence === "function") {
        await setPresence("paused");
      }
    }
  })();

  return true;
}

module.exports = {
  handleAiMode,
  isAiChatActive
};
