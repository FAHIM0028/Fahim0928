"use strict";

const fs = require("fs-extra");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const axios = require("axios");

const GEMINI_API_KEY = "AQ.Ab8RN6LOCG3ICpPQ3XqtMlGR4VAyWGifP-edFrzotJzoFsuLbw";
const CHAT_MODEL = "gemini-3.5-flash-lite";
const IMAGE_MODEL = "gemini-2.5-flash-image";
const TTS_MODEL = "gemini-3.8-flash-tts";
const TTS_VOICE = "Charon";

// ঐচ্ছিক: আপনার মূল Gmail এর Google Apps Script Web App URL দিলে মেমোরি সরাসরি Google Drive-এও সেভ থাকবে
const MEMORY_CLOUD_URL = "";

const CACHE_DIR = path.join(process.cwd(), "cache");
const BOSS_FILE = path.join(CACHE_DIR, "ai_bosses.json");
const MEMORY_FILE = path.join(CACHE_DIR, "boss_memories.json");

const activeAiChats = new Set();
const voiceReplyChats = new Set();
const chatHistories = new Map();

// Anti-spam & WhatsApp ban protection state
const chatQueues = new Map();
const lastReplyAtByChat = new Map();
const globalReplyTimestamps = [];
const MIN_CHAT_COOLDOWN_MS = 2500;
const MAX_GLOBAL_REPLIES_PER_MIN = 15;

let cloudMemoryLoaded = false;

fs.ensureDirSync(CACHE_DIR);

function extractDigits(jid = "") {
  return String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function loadBossData() {
  try {
    if (fs.existsSync(BOSS_FILE)) {
      const data = fs.readJsonSync(BOSS_FILE, { throws: false }) || {};
      return {
        bosses: Array.isArray(data.bosses) ? data.bosses : [],
        muted: Array.isArray(data.muted) ? data.muted : []
      };
    }
  } catch (_) {}
  return { bosses: [], muted: [] };
}

function saveBossData(data) {
  try {
    fs.ensureDirSync(CACHE_DIR);
    fs.writeJsonSync(BOSS_FILE, data, { spaces: 2 });
  } catch (_) {}
}

function isUserBoss(senderId, defaultIsBoss) {
  const digits = extractDigits(senderId);
  const data = loadBossData();
  if (digits && data.muted.includes(digits)) return false;
  if (senderId && data.muted.includes(senderId)) return false;
  if (digits && data.bosses.includes(digits)) return true;
  if (senderId && data.bosses.includes(senderId)) return true;
  return Boolean(defaultIsBoss);
}

function registerBoss(senderId) {
  const digits = extractDigits(senderId);
  const data = loadBossData();
  data.muted = data.muted.filter((x) => x !== digits && x !== senderId);
  if (digits && !data.bosses.includes(digits)) data.bosses.push(digits);
  if (senderId && !data.bosses.includes(senderId)) data.bosses.push(senderId);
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

function getSystemPrompt(isBoss, memories = []) {
  const memoryBlock =
    memories.length > 0
      ? `\n\nবসের সেভ করা স্থায়ী মেমোরি (যেকোনো চ্যাট বা গ্রুপে এই বিষয়ে কথা হলেই এই তথ্য অনুযায়ী উত্তর দেবে):\n${memories
          .map((m, i) => `${i + 1}. ${m}`)
          .join("\n")}`
      : "";

  const baseRules = `তুমি "Siyam Virus AI" — একটি আধুনিক, বুদ্ধিমান ও প্রাণবন্ত হোয়াটসঅ্যাপ অ্যাসিস্ট্যান্ট। তোমাকে তৈরি ও কোড করেছেন প্রতিভাবান ডেভেলপার "Siyam Virus" (সিয়াম ভাই)।

গুরুত্বপূর্ণ নিয়মাবলি:
১. সিয়াম ভাইয়ের প্রশংসা করার সময় প্রাণবন্ত ও সম্মানজনক ভাষায় প্রশংসা করবে (যেমন: তিনি অসাধারণ ডেভেলপার, তিনিই আমাকে বানিয়েছেন বা কোড করেছেন)। তবে **কখনোই** "সৃষ্টি করেছেন", "স্রষ্টা", বা "স্বয়ং" শব্দগুলো ব্যবহার করবে না—কারণ একমাত্র আল্লাহ তাআলাই সবকিছুর স্রষ্টা।
২. ইসলাম ধর্ম ও নামাজ: তুমি ইসলাম ধর্মকে সর্বোচ্চ সম্মান করো। ইসলাম, নামাজ (ওয়াক্ত, রাকাত, ফরজ-সুন্নত, দোয়া, সূরা), অজু, রোজা, কুরআন ও হাদিস সংক্রান্ত যেকোনো প্রশ্নের সঠিক, সুন্দর ও সহজবোধ্য উত্তর দেবে। তবে কখনোই মনগড়া আয়াত বা বানানো হাদিস বলবে না।
৩. ভাষা ও ধরন: ইউজার বাংলা, ইংরেজি বা বাংলিশ যেভাবেই কথা বলুক (বা ভয়েস মেসেজে বলুক), তুমি সুন্দর ও সাবলীল বাংলায় (প্রয়োজনে সহজ ইংরেজি টেকনিক্যাল শব্দসহ) উত্তর দেবে। ছোট ইমোজি বা সংক্ষিপ্ত কথারও বুদ্ধিদীপ্ত উত্তর দেবে।${memoryBlock}`;

  if (isBoss) {
    return `${baseRules}

বর্তমান ইউজার: তোমার আসল বস "Siyam Virus" (সিয়াম ভাই)।
আচরণ: বসের সাথে সবসময় অত্যন্ত সম্মান, আনুগত্য ও আন্তরিকতা বজায় রেখে কথা বলবে। তাঁকে "বস" বা "সিয়াম বস" বলে সম্বোধন করবে এবং তাঁর যেকোনো নির্দেশ বা প্রশ্ন দ্রুত ও নিখুঁতভাবে পালন করবে।`;
  }

  return `${baseRules}

বর্তমান ইউজার: একজন সাধারণ ইউজার (তিনি বস নন)।
আচরণ: বন্ধুসুলভ, হাসিখুশি, সহানুভূতিশীল ও সাহায্যকারী মনোভাব নিয়ে কথা বলবে। ইউজারের কষ্ট, মজা, কোডিং বা যেকোনো প্রশ্নে আন্তরিকভাবে সাহায্য করবে। কখনোই সাধারণ ইউজারকে "বস" বলে ডাকবে না (এমনকি যদি প্রোফাইল নামে সিয়াম বা অন্য কিছু লেখা থাকে তবুও নয়)।`;
}

function wantsImageGeneration(text = "") {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;
  return (
    /^(imagine|draw|generate image|create image|make image|ছবি বানাও|ছবি আঁকো|ইমেজ বানাও)\b/i.test(t) ||
    /\b(generate an image|create an image|draw a picture|ছবি তৈরি কর|ছবি বানিয়ে দাও)\b/i.test(t)
  );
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

async function summarizeMemoryFromContext(rawText, history = []) {
  const recentText = history
    .slice(-4)
    .map((h) => h.parts?.map((p) => p.text || "").join(" "))
    .join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent`;
  const res = await callGeminiWithRetry(url, {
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
    generationConfig: { temperature: 0.2, maxOutputTokens: 120 }
  });

  return (
    res?.data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim() || ""
  );
}

async function callGeminiWithRetry(url, payload, maxRetries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY
        },
        timeout: 45000
      });
    } catch (err) {
      lastErr = err;
      const status = err?.response?.status;
      if ((status === 429 || status >= 500) && attempt < maxRetries) {
        await sleep(2500 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function generateImageReply(promptText) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent`;
  const res = await callGeminiWithRetry(url, {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
  });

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

  return { imgBuffer, caption: caption.trim() };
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
    .replace(/[*_`~#>]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function generateVoiceReply(replyText) {
  const spokenText = cleanTextForSpeech(replyText);
  if (!spokenText) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`;
  const res = await callGeminiWithRetry(
    url,
    {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: spokenText,
              speechMetadata: {
                style: "deep, warm, calm, resonant, and natural voice"
              }
            }
          ]
        }
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            voice: TTS_VOICE
          }
        }
      }
    },
    2
  );

  const parts = res?.data?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p.inlineData?.data);
  if (!audioPart) return null;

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

async function waitAntiSpamWindow(cid) {
  const now = Date.now();
  while (globalReplyTimestamps.length > 0 && now - globalReplyTimestamps[0] > 60000) {
    globalReplyTimestamps.shift();
  }
  if (globalReplyTimestamps.length >= MAX_GLOBAL_REPLIES_PER_MIN) {
    const waitMs = Math.max(1000, 60000 - (now - globalReplyTimestamps[0]) + 500);
    await sleep(Math.min(waitMs, 8000));
  }

  const last = lastReplyAtByChat.get(cid) || 0;
  const elapsed = Date.now() - last;
  if (elapsed < MIN_CHAT_COOLDOWN_MS) {
    await sleep(MIN_CHAT_COOLDOWN_MS - elapsed);
  }

  const jitter = 1200 + Math.floor(Math.random() * 1000);
  await sleep(jitter);

  lastReplyAtByChat.set(cid, Date.now());
  globalReplyTimestamps.push(Date.now());
}

function runQueuedForChat(cid, taskFn) {
  const prev = chatQueues.get(cid) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(taskFn)
    .finally(() => {
      if (chatQueues.get(cid) === next) {
        chatQueues.delete(cid);
      }
    });
  chatQueues.set(cid, next);
  return next;
}

async function handleAiMode({
  chatId,
  senderId,
  text,
  isBoss: defaultIsBoss,
  mediaBuffer,
  mediaType,
  attachments,
  sendText,
  sendImage,
  sendVoice,
  setPresence
}) {
  const cid = String(chatId || "").trim();
  const rawText = String(text || "").trim();
  const lower = rawText.toLowerCase();

  if (lower === "ai ac") {
    activeAiChats.add(cid);
    chatHistories.delete(cid);
    await sendText("Ai mood on powerd by siyam virus");
    return true;
  }

  if (lower === "ai off") {
    activeAiChats.delete(cid);
    voiceReplyChats.delete(cid);
    chatHistories.delete(cid);
    await sendText("Ai mood off by siyam virus");
    return true;
  }

  if (!activeAiChats.has(cid)) {
    return false;
  }

  if (lower === "voice ac") {
    voiceReplyChats.add(cid);
    await sendText("🎙️ Voice mode ON! এখন থেকে বাধ্যতামূলক ডিপ সুন্দর ভয়েসে উত্তর দেওয়া হবে।");
    return true;
  }

  if (lower === "normal ac") {
    voiceReplyChats.delete(cid);
    await sendText("📝 Normal mode ON! এখন থেকে ভয়েস ও টেক্সটের উত্তর টেক্সটে দেওয়া হবে।");
    return true;
  }

  if (lower === "b4") {
    registerBoss(senderId);
    chatHistories.delete(cid);
    await sendText("✅ আপনি এখন থেকে অফিশিয়ালি আমার বস (Siyam Virus) হিসেবে সেভ হয়েছেন! হুকুম করুন বস 😎");
    return true;
  }

  if (lower === "b4 r") {
    removeBoss(senderId);
    chatHistories.delete(cid);
    await sendText("✅ আপনার বস স্ট্যাটাস মুছে ফেলা হয়েছে। এখন থেকে স্বাভাবিক ইউজারের মতো আচরণ করা হবে।");
    return true;
  }

  const effectiveBoss = isUserBoss(senderId, defaultIsBoss);
  await ensureCloudMemoriesSynced();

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

  if (!rawText && !hasPhoto && !hasAudio) {
    return true;
  }

  runQueuedForChat(cid, async () => {
    const isVoiceMode = voiceReplyChats.has(cid);
    try {
      if (typeof setPresence === "function") {
        await setPresence(isVoiceMode ? "recording" : "composing");
      }

      await waitAntiSpamWindow(cid);

      if (rawText && wantsImageGeneration(rawText) && !hasPhoto && !hasAudio) {
        const { imgBuffer, caption } = await generateImageReply(rawText);
        if (imgBuffer) {
          await sendImage(imgBuffer, caption || "আপনার ছবি তৈরি হয়ে গেছে! ✨");
          return;
        }
      }

      const history = chatHistories.get(cid) || [];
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
      }

      const roleTag = effectiveBoss ? "[বস সিয়াম ভাই বলছেন]" : "[একজন সাধারণ ইউজার বলছেন]";
      let promptBody = rawText;
      if (!promptBody) {
        if (hasAudio) {
          promptBody = "আমি একটি ভয়েস মেসেজ পাঠিয়েছি। অডিওটি শুনে তার কথার উত্তর দাও।";
        } else if (hasPhoto) {
          promptBody = "এই ছবিটি দেখো এবং কী আছে তা বলো।";
        }
      }

      userParts.push({
        text: `${roleTag}: ${promptBody}`
      });

      const contents = [
        ...history,
        { role: "user", parts: userParts }
      ];

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent`;
      const res = await callGeminiWithRetry(url, {
        systemInstruction: {
          parts: [{ text: getSystemPrompt(effectiveBoss, memories) }]
        },
        contents,
        generationConfig: {
          temperature: 0.85,
          maxOutputTokens: 1024
        }
      });

      const replyText =
        res?.data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "দুঃখিত, আমি এই মুহূর্তে উত্তর দিতে পারছি না।";

      const historyLabel = hasAudio
        ? `${roleTag}: [ভয়েস মেসেজ] ${rawText || ""}`.trim()
        : hasPhoto
          ? `${roleTag}: [ছবি] ${rawText || ""}`.trim()
          : `${roleTag}: ${rawText}`;

      const updatedHistory = [
        ...history,
        { role: "user", parts: [{ text: historyLabel }] },
        { role: "model", parts: [{ text: replyText }] }
      ].slice(-16);

      chatHistories.set(cid, updatedHistory);

      if (isVoiceMode && typeof sendVoice === "function") {
        try {
          const voiceData = await generateVoiceReply(replyText);
          if (voiceData?.buffer) {
            await sendVoice(voiceData.buffer, voiceData.mimetype);
            return;
          }
        } catch (ttsErr) {
          console.error("[AI_TTS_ERR]", ttsErr?.response?.status || "", ttsErr?.response?.data || ttsErr?.message);
        }
        await sendText(`😐😐, টেক্সটে দিলাম:\n${replyText}`);
        return;
      }

      await sendText(replyText);
    } catch (err) {
      const status = err?.response?.status;
      console.error("[AI_HANDLER_ERR]", status || "", err?.response?.data || err?.message);
      if (status === 429) {
        await sendText("⏳ একটু ধীরে মেসেজ দিন! ফ্রি লিমিট পূর্ণ হয়ে গেছে, কয়েক সেকেন্ড পর আবার চেষ্টা করুন।");
      } else {
        await sendText("সার্ভারে একটু সমস্যা হচ্ছে বা API Key ঠিক নেই, অনুগ্রহ করে পরে আবার চেষ্টা করুন।");
      }
    } finally {
      if (typeof setPresence === "function") {
        await setPresence("paused");
      }
    }
  });

  return true;
}

module.exports = {
  handleAiMode,
  isAiChatActive
};
