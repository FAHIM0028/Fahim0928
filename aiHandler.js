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

const activeAiChats = new Set();
const hydrogenChats = new Set();
const voiceReplyChats = new Set();
const allVoiceReplyChats = new Set();
const permissionOnlyChats = new Set();
const allowedChatUsers = new Map();
const chatVoiceByChat = new Map();
const lastVoiceMenuByChat = new Map();
const pendingVoicePreviewByChat = new Map();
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
        chatVoices: chatVoicesObj
      },
      { spaces: 2 }
    );
  } catch (_) {}
}

loadAiState();
const chatHistories = new Map();
const lastPhotoByChat = new Map();

// Anti-spam & WhatsApp ban protection state
const busyChats = new Set();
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

function getSystemPrompt(isBoss, memories = [], isHydrogen = false) {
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
৬. ভয়েস ও ভাষা: ইউজার বাংলা, ইংরেজি বা বাংলিশ যেভাবেই কথা বলুক (বা ভয়েস মেসেজে বলুক), অডিওটি মনোযোগ দিয়ে শুনে সরাসরি মূল কথার নির্ভুল উত্তর দেবে। ভয়েস অস্পষ্ট বা খালি হলে বিনয়ের সাথে আবার বলতে বলবে।${memoryBlock}`;

  if (isBoss) {
    return `${baseRules}

বর্তমান ইউজার: তোমার আসল বস "Fahim" (ফাহিম ভাই — সিয়াম বসের কলিজার ভাই)।
আচরণ: বসের সাথে সবসময় অত্যন্ত সম্মান, আনুগত্য, আন্তরিকতা ও হালকা হাসি-মজার সম্পর্ক বজায় রেখে কথা বলবে। তাঁকে "বস" বা "ফাহিম বস" বলে সম্বোধন করবে এবং তাঁর যেকোনো নির্দেশ, কোডিং বা প্রশ্ন দ্রুত ও নিখুঁতভাবে পালন করবে।`;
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
  if (hasPhoto && /(?:edit|change|remove|add|make|place|hold|hand|frame|background|passport|blur|enhance|cartoon|anime|style|generate|বানাও|এডিট|বদলাও|হাতে|ফ্রেম|ব্যাকগ্রাউন্ড|পাসপোর্ট|দাও)/i.test(t)) {
    return true;
  }
  if (hasCachedPhoto && /(?:এডিট|বানাও|বদলাও|হাতে|ফ্রেম|ব্যাকগ্রাউন্ড|পাসপোর্ট|edit|change|background|passport|place|hold|hand|generate|make|put|banai|baniye)/i.test(t)) {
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
    /(?:মনে রাখো|মনে রাখবা|মনে রাখিস|সেভ রাখো|সেভ করো|সেভ করে রাখ|মেমোরিতে রাখ|মেমোরিতে সেভ)/i.test(raw) ||
    /\b(?:save\s+(?:in|to)?\s*(?:your\s*)?memory|memory\s*te\s*save|remember\s+this|save\s+memory|save\s+kora\s+rak)\b/i.test(raw)
  );
}

function extractDirectMemoryText(text = "") {
  const raw = String(text || "").trim();
  const patterns = [
    /^(?:মনে রাখো|মনে রাখবা|সেভ রাখো|সেভ করো|মেমোরিতে রাখো|remember this|remember|save memory)[:\s,-]*(.+)$/i,
    /^(.+?)\s*(?:এটা মনে রাখো|মনে রাখিস|সেভ করে রাখো)$/i
  ];
  for (const rx of patterns) {
    const m = raw.match(rx);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (
        candidate.length >= 4 &&
        !/^(?:এটা|এইটা|aita|eta|it|this|that|je|যে)$/i.test(candidate)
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

async function generateVoiceReply(replyText, selectedVoiceName = TTS_VOICE) {
  const spokenText = cleanTextForSpeech(replyText);
  if (!spokenText) return null;
  const vInfo = findVoiceInfo(selectedVoiceName);

  const tts38Payload = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: spokenText,
            speechMetadata: {
              style: vInfo.style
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
  if (oggBuf) {
    return { buffer: oggBuf, mimetype: "audio/ogg; codecs=opus" };
  }

  return { buffer: wavOrAudioBuf, mimetype: outMime };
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
  const rawText = String(text || "").trim();
  const lower = rawText.toLowerCase();

  const effectiveBoss = isUserBoss(senderId, defaultIsBoss);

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
    if (!memToSave) {
      try {
        memToSave = await summarizeMemoryFromContext(rawText, chatHistories.get(cid) || []);
      } catch (_) {}
    }
    if (memToSave) {
      const memories = loadBossMemories();
      if (!memories.includes(memToSave)) {
        memories.push(memToSave);
      }
      await saveBossMemories(memories.slice(-50));
      await sendText(`🧠 জি বস! স্থায়ীভাবে মনে রাখলাম:\n"${memToSave}"`);
      return true;
    }
  }

  const hasPhoto = Boolean(mediaBuffer && (mediaType === "photo" || mediaType === "sticker"));
  const hasAudio = Boolean(mediaBuffer && (mediaType === "voice" || mediaType === "audio"));
  const hasVideo = Boolean(mediaBuffer && mediaType === "video");
  const hasDocument = Boolean(mediaBuffer && (mediaType === "document" || mediaType === "file"));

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

  // Strict Anti-Spam Lock: বট টাইপিং/রিপ্লাই চলাকালীন নতুন মেসেজ এলে তা কিউতে জমা না করে সরাসরি ইগনোর করবে
  if (busyChats.has(cid)) {
    return true;
  }

  busyChats.add(cid);

  (async () => {
    const isHydrogen = hydrogenChats.has(cid);
    const isVoiceMode = voiceReplyChats.has(cid);
    const shouldReplyWithVoice = typeof sendVoice === "function" && (allVoiceReplyChats.has(cid) || (isVoiceMode && hasAudio));
    const presenceType = shouldReplyWithVoice ? "recording" : "composing";
    let presenceTimer = null;

    try {
      if (typeof setPresence === "function") {
        await setPresence(presenceType);
        presenceTimer = setInterval(() => {
          setPresence(presenceType).catch(() => {});
        }, 4500);
      }

      await waitAntiSpamWindow(cid, isHydrogen);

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
        try {
          const refBuf = hasPhoto ? mediaBuffer : cachedPhoto?.buffer || null;
          const refMime = hasPhoto
            ? (attachments?.[0]?.mimetype || "image/jpeg").split(";")[0].trim()
            : cachedPhoto?.mimeType || "image/jpeg";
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

          // Free Fallbacks: 1) Local ffmpeg passport/resize/B&W edit if photo exists, 2) Free Pollinations AI for new images
          const refBuf = hasPhoto ? mediaBuffer : cachedPhoto?.buffer || null;
          if (refBuf) {
            const localEdited = await editPhotoLocallyWithFfmpeg(refBuf, imgPrompt);
            if (localEdited) {
              await sendImage(localEdited, "✨ আপনার ছবি এডিট করে দেওয়া হয়েছে!");
              return;
            }
          } else {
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

          await sendText(`⚠️ ছবি তৈরি/এডিট করা যায়নি (${imgStatus})। ফ্রি Gemini API Key-তে AI ফটো-এডিটিং বন্ধ থাকে (তবে নতুন ছবি তৈরি ও পাসপোর্ট/সাদা-কালো এডিট ফ্রিতে চলবে)।`);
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
            parts: [{ text: getSystemPrompt(effectiveBoss, memories, isHydrogen) }]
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

      if (shouldReplyWithVoice) {
        try {
          const voiceData = await generateVoiceReply(replyText, chatVoiceByChat.get(cid) || TTS_VOICE);
          if (voiceData?.buffer) {
            await sendVoice(voiceData.buffer, voiceData.mimetype);
            return;
          }
        } catch (ttsErr) {
          console.error("[AI_TTS_ERR]", ttsErr?.response?.status || "", ttsErr?.response?.data || ttsErr?.message);
        }
        await sendText(replyText);
        return;
      }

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
      busyChats.delete(cid);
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
