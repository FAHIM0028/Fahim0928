"use strict";

const axios = require("axios");

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "AQ.Ab8RN6LOCG3ICpPQ3XqtMlGR4VAyWGifP-edFrzotJzoFsuLbw";
const CHAT_MODEL = "gemini-3.5-flash-lite";

const aiActiveChats = new Set();
const chatHistories = new Map();

const SYSTEM_PROMPT = `
তুমি "Siyam Virus AI" — একজন অত্যন্ত বুদ্ধিমান, বন্ধুত্বপূর্ণ এবং অ্যাডভান্সড এআই অ্যাসিস্ট্যান্ট।
- ইউজার বাংলায় লিখলে বাংলায়, বাংলিশে (Banglish) লিখলে সহজ বাংলা বা বাংলিশে এবং ইংরেজিতে লিখলে ইংরেজিতে উত্তর দেবে।
- ইউজার শুধু কোনো ইমোজি (যেমন 😂, ❤️, 😢, 🔥, 👍) পাঠালে, আগের কথার প্রসঙ্গ ও ইমোজির ভাব বুঝে স্বাভাবিক ও প্রাকৃতিক উত্তর দেবে।
- যেকোনো টেকনিক্যাল সমস্যা, কোডিং, মোবাইল/রাউটার সেটআপ, পড়াশোনা বা সাধারণ প্রশ্নের ধাপে ধাপে স্পষ্ট সমাধান দেবে।
- প্রয়োজনে Google Search ব্যবহার করে সঠিক ও নতুন তথ্য দেবে।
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

async function askGemini(chatId, userText, mediaBuffer = null, mimeType = "image/jpeg") {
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

  currentParts.push({
    text: userText && userText.trim() ? userText.trim() : "এই ছবিটি দেখে বিস্তারিত বলো।"
  });

  history.push({ role: "user", parts: currentParts });

  if (history.length > 14) {
    history.splice(0, history.length - 14);
  }

  try {
    let res;
    try {
      res = await callGeminiApi({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: history,
        tools: [{ googleSearch: {} }]
      });
    } catch (toolErr) {
      // Google Search টুল সাপোর্ট না করলে সাধারণ মোডে অটো রিট্রাই করবে
      res = await callGeminiApi({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: history
      });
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
    console.error("Gemini API Error:", err?.response?.data || err.message);
    return "সার্ভারে একটু সমস্যা হচ্ছে বা API Key ঠিক নেই, অনুগ্রহ করে পরে আবার চেষ্টা করুন।";
  }
}

async function handleAiMode({ chatId, text, mediaBuffer, mediaType, attachments, sendText, sendImage }) {
  const cid = String(chatId || "").trim();
  if (!cid) return false;

  const rawText = String(text || "").trim();
  const lower = rawText.toLowerCase();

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
  const reply = await askGemini(cid, rawText, hasPhoto ? mediaBuffer : null, mime);
  await sendText(reply);
  return true;
}

module.exports = { handleAiMode, isAiChatActive };
