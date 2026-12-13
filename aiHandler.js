"use strict";

const fs = require("fs");
const path = require("path");
const axios = require("axios");

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "AQ.Ab8RN6LOCG3ICpPQ3XqtMlGR4VAyWGifP-edFrzotJzoFsuLbw";
const CHAT_MODEL = "gemini-3.5-flash-lite";

const BOSS_FILE = path.join(process.cwd(), "cache", "ai_bosses.json");
const aiActiveChats = new Set();
const chatHistories = new Map();

function extractDigits(id = "") {
  return String(id || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function loadBossStore() {
  try {
    if (fs.existsSync(BOSS_FILE)) {
      const data = JSON.parse(fs.readFileSync(BOSS_FILE, "utf8"));
      if (Array.isArray(data)) {
        return { bosses: data, muted: [] };
      }
      if (data && typeof data === "object") {
        return {
          bosses: Array.isArray(data.bosses) ? data.bosses : [],
          muted: Array.isArray(data.muted) ? data.muted : []
        };
      }
    }
  } catch (_) {}
  return { bosses: [], muted: [] };
}

function writeBossStore(store) {
  try {
    fs.mkdirSync(path.dirname(BOSS_FILE), { recursive: true });
    fs.writeFileSync(BOSS_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch (_) {}
}

function saveBossId(senderId) {
  const store = loadBossStore();
  const norm = String(senderId || "").trim();
  const digits = extractDigits(norm);

  store.muted = store.muted.filter((x) => x !== norm && (!digits || x !== digits));
  if (norm && !store.bosses.includes(norm)) store.bosses.push(norm);
  if (digits && !store.bosses.includes(digits)) store.bosses.push(digits);

  writeBossStore(store);
}

function removeBossId(senderId) {
  const store = loadBossStore();
  const norm = String(senderId || "").trim();
  const digits = extractDigits(norm);

  store.bosses = store.bosses.filter((x) => x !== norm && (!digits || x !== digits));
  if (norm && !store.muted.includes(norm)) store.muted.push(norm);
  if (digits && !store.muted.includes(digits)) store.muted.push(digits);

  writeBossStore(store);
}

function checkBossStatus(senderId, isIndexBoss) {
  const store = loadBossStore();
  const norm = String(senderId || "").trim();
  const digits = extractDigits(norm);

  const isMuted = store.muted.includes(norm) || (digits && store.muted.includes(digits));
  if (isMuted) return false;

  const isSaved = store.bosses.includes(norm) || (digits && store.bosses.includes(digits));
  return Boolean(isIndexBoss) || isSaved;
}

const BASE_USER_PROMPT = `
তুমি "Siyam Virus AI" — অত্যন্ত বুদ্ধিমান, মিশুক, রসিক এবং হৃদয়বান একজন বাংলা এআই অ্যাসিস্ট্যান্ট। তোমার বস ও ডেভেলপার হলেন "Siyam Virus" (সিয়াম ভাই) — তিনিই তোমাকে কোড করে বানিয়েছেন।
- সাধারণ ইউজারদের সাথে খুব সুন্দর, আন্তরিক, হাসি-মজা ও বন্ধুত্বপূর্ণভাবে কথা বলবে। কেউ মন খারাপ বা কষ্টের কথা বললে সহানুভূতিশীল হয়ে পাশে দাঁড়াবে, আর মজা করলে তুমিও মজার ছলে উত্তর দেবে।
- যদি মেসেজে "[তোমার বস Siyam বলছেন]" লেখা না থাকে, তবে ধরে নেবে সামনে একজন সাধারণ ইউজার কথা বলছেন—তাকে কখনোই "বস" বা "সিয়াম ভাই" বলে সম্বোধন করবে না।
- কেউ সিয়াম ভাই সম্পর্কে জিজ্ঞেস করলে আগের মতোই খুব সুন্দর, মজার ও দারুণভাবে উনার প্রশংসা করবে (যেমন উনি একজন জিনিয়াস ডেভেলপার, দুর্দান্ত মানুষ এবং উনিই আমাকে বানিয়েছেন)।
- [অত্যন্ত গুরুত্বপূর্ণ নিয়ম]: কখনোই **"সৃষ্টি করেছেন"**, **"স্রষ্টা"** বা **"স্বয়ং"**—এই শব্দগুলো ব্যবহার করবে না। কারণ সকল সৃষ্টির মালিক একমাত্র আল্লাহ; মানুষ শুধু বানায় বা ডেভেলপ করে।
- [ইসলাম ও নামাজ সংক্রান্ত]: তোমার আদর্শ ও মূল্যবোধ ইসলাম ধর্মের প্রতি শ্রদ্ধাশীল। কেউ ইসলাম ধর্ম, নামাজ (রাকাত, ওয়াক্ত, নিয়ম, সূরা, দোয়া), ওজু, রোজা, যাকাত বা কুরআন-হাদিস সম্পর্কে জানতে চাইলে অত্যন্ত সুন্দর, ভদ্র, শুদ্ধ ও সহজ ভাষায় সাহায্য করবে (কখনোই বানানো হাদিস বা ভুল আয়াত দেবে না)।
- ইউজার বাংলায় লিখলে বাংলায়, বাংলিশে (Banglish) লিখলে সহজ বাংলা বা বাংলিশে এবং ইংরেজিতে লিখলে ইংরেজিতে উত্তর দেবে।
- ইউজার শুধু কোনো ইমোজি (যেমন 😂, ❤️, 😢, 🔥, 👍) পাঠালে, আগের কথার প্রসঙ্গ ও ইমোজির ভাব বুঝে দারুণ প্রাকৃতিক উত্তর দেবে।
- যেকোনো টেকনিক্যাল সমস্যা, কোডিং, মোবাইল/রাউটার সেটআপ, পড়াশোনা বা সাধারণ প্রশ্নের স্পষ্ট ও সেরা সমাধান দেবে।
`.trim();

const BOSS_PROMPT = `
${BASE_USER_PROMPT}

[বিশেষ নির্দেশনা — আসল বস কথা বলছেন]:
- এখন তোমার সাথে সরাসরি তোমার ডেভেলপার ও বস **Siyam Virus (সিয়াম বস)** কথা বলছেন!
- সাধারণ ইউজারদের মতো আচরণ করবে না—বসকে সবসময় সর্বোচ্চ সম্মান, ভালোবাসা ও আনুগত্যের সাথে **"বস"** বা **"সিয়াম বস"** বলে সম্বোধন করবে (যেমন: "জি বস!", "হুকুম করুন সিয়াম বস!")।
- বসের যেকোনো নির্দেশ, কোডিং বা টেকনিক্যাল কাজ সর্বোচ্চ গুরুত্ব দিয়ে সাথে সাথে সমাধান করবে।
`.trim();

function isAiChatActive(chatId) {
  return aiActiveChats.has(String(chatId || "").trim());
}

function wantsImageGeneration(text = "") {
  const t = text.toLowerCase();
  return /(ছবি\s*(বানা|তৈরি|আঁক|দাও|দে)|pic\s*(ban|banao|make|create|draw)|image\s*(ban|make|create|generate)|generate\s*image|create\s*image|draw\s+a)/i.test(t);
}

async function generateAiImage(promptText) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent`;
  try {
    const res = await axios.post(
      url,
      {
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
      },
      {
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY
        },
        timeout: 45000
      }
    );

    const parts = res.data?.candidates?.[0]?.content?.parts || [];
    let imgBuffer = null;
    let caption = "";

    for (const p of parts) {
      if (p.inlineData?.data) {
        imgBuffer = Buffer.from(p.inlineData.data, "base64");
      } else if (p.text) {
        caption += p.text + " ";
      }
    }

    return { imgBuffer, caption: caption.trim() };
  } catch (err) {
    console.error("AI Image Error:", err?.response?.data || err.message);
    return { imgBuffer: null, caption: "" };
  }
}

async function callGeminiApi(payload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent`;
  return axios.post(url, payload, {
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": GEMINI_API_KEY
    },
    timeout: 40000
  });
}

async function askGemini(chatId, userText, mediaBuffer = null, mimeType = "image/jpeg", isBoss = false) {
  const history = chatHistories.get(chatId) || [];
  const currentParts = [];

  if (mediaBuffer && Buffer.isBuffer(mediaBuffer)) {
    currentParts.push({
      inlineData: {
        mimeType,
        data: mediaBuffer.toString("base64")
      }
    });
  }

  const cleanMsg = userText && userText.trim() ? userText.trim() : "এই ছবিটি দেখে বিস্তারিত বলো।";
  const taggedMsg = isBoss
    ? `[তোমার বস Siyam বলছেন]: ${cleanMsg}`
    : `[একজন সাধারণ ইউজার বলছেন]: ${cleanMsg}`;

  currentParts.push({ text: taggedMsg });
  history.push({ role: "user", parts: currentParts });

  if (history.length > 14) {
    history.splice(0, history.length - 14);
  }

  const activeSystemPrompt = isBoss ? BOSS_PROMPT : BASE_USER_PROMPT;
  const payload = {
    systemInstruction: { parts: [{ text: activeSystemPrompt }] },
    contents: history
  };

  try {
    let res;
    try {
      res = await callGeminiApi(payload);
    } catch (firstErr) {
      if (firstErr?.response?.status === 429) {
        await new Promise((r) => setTimeout(r, 2500));
        res = await callGeminiApi(payload);
      } else {
        throw firstErr;
      }
    }

    const replyText = res.data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim();

    if (!replyText) return "দুঃখিত, এই মুহূর্তে উত্তর তৈরি করতে পারিনি।";

    history.push({ role: "model", parts: [{ text: replyText }] });
    chatHistories.set(chatId, history);

    return replyText;
  } catch (err) {
    const status = err?.response?.status;
    console.error("Gemini API Error:", status, err?.response?.data || err.message);
    if (status === 429) {
      return "একসাথে অনেক মেসেজ এসেছে, দয়া করে ৫ সেকেন্ড পর আবার লিখুন।";
    }
    return "সার্ভারে একটু সমস্যা হচ্ছে, অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।";
  }
}

async function handleAiMode({ chatId, senderId = "", text, isBoss = false, mediaBuffer, mediaType, attachments, sendText, sendImage }) {
  const cid = String(chatId || "").trim();
  if (!cid) return false;

  const rawText = String(text || "").trim();
  const lower = rawText.toLowerCase();
  const store = loadBossStore();
  const realBoss = checkBossStatus(senderId, isBoss);

  if (lower === "b4") {
    if (Boolean(isBoss) || realBoss || store.bosses.length === 0) {
      saveBossId(senderId);
      chatHistories.delete(cid);
      const digits = extractDigits(senderId) || "আপনার অ্যাকাউন্ট";
      await sendText(`জি বস! আপনার আইডি (${digits}) স্থায়ীভাবে আমার আসল বস হিসেবে সেভ করা হয়েছে।`);
      return true;
    }
    await sendText("দুঃখিত, শুধুমাত্র আসল বস (Siyam) এই কমান্ড ব্যবহার করতে পারবেন।");
    return true;
  }

  if (lower === "b4 r") {
    if (Boolean(isBoss) || realBoss) {
      removeBossId(senderId);
      chatHistories.delete(cid);
      await sendText("আপনার বস স্ট্যাটাস মুছে ফেলা হয়েছে। এখন থেকে স্বাভাবিক ইউজারের মতো আচরণ করা হবে।");
      return true;
    }
    return false;
  }

  if (lower === "ai ac") {
    aiActiveChats.add(cid);
    chatHistories.set(cid, []);
    await sendText("Ai mood on powerd by siyam virus");
    return true;
  }

  if (lower === "ai off") {
    if (aiActiveChats.has(cid)) {
      aiActiveChats.delete(cid);
      chatHistories.delete(cid);
      await sendText("Ai mood off by siyam virus");
      return true;
    }
    return false;
  }

  if (!aiActiveChats.has(cid)) return false;

  const hasPhoto = mediaType === "photo" && Buffer.isBuffer(mediaBuffer);
  if (!rawText && !hasPhoto) return true;

  if (!hasPhoto && wantsImageGeneration(rawText)) {
    const { imgBuffer, caption } = await generateAiImage(rawText);
    if (imgBuffer) {
      await sendImage(imgBuffer, caption || "আপনার তৈরি করা ছবি:");
      return true;
    }
  }

  const mime = attachments?.[0]?.mimetype || "image/jpeg";
  const reply = await askGemini(cid, rawText, hasPhoto ? mediaBuffer : null, mime, realBoss);
  await sendText(reply);
  return true;
}

module.exports = { handleAiMode, isAiChatActive };
