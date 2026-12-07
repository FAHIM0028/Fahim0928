"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const CACHE_DIR = path.join(process.cwd(), "cache");
const HISTORY_FILE = path.join(CACHE_DIR, "gmail_gen_history.json");

if (!fs.existsSync(CACHE_DIR)) {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  } catch (_) {}
}

// "gmail_only" অথবা "gmail_pass"
const userModes = new Map();
const processedIds = new Map();

// একবার ব্যবহৃত ঠিকানা বা কোনো অংশ যেন আর না আসে সেজন্য মেমোরি + ফাইল ট্র্যাকিং
const usedExactEmails = new Set();
const usedChunks = new Set();

function loadHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) {
      return { emails: [], chunks: [] };
    }
    const raw = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
    return {
      emails: Array.isArray(raw?.emails) ? raw.emails : [],
      chunks: Array.isArray(raw?.chunks) ? raw.chunks : []
    };
  } catch (_) {
    return { emails: [], chunks: [] };
  }
}

function saveHistory() {
  try {
    const emails = Array.from(usedExactEmails).slice(-5000);
    const chunks = Array.from(usedChunks).slice(-15000);
    fs.writeFileSync(
      HISTORY_FILE,
      JSON.stringify({ emails, chunks }, null, 2),
      "utf8"
    );
  } catch (_) {}
}

function hydrateHistory() {
  const hist = loadHistory();
  for (const e of hist.emails) usedExactEmails.add(String(e).toLowerCase());
  for (const c of hist.chunks) usedChunks.add(String(c).toLowerCase());
}

hydrateHistory();

function isDuplicateEvent(event = {}, message = {}) {
  const id = String(
    event?.key?.id ||
      event?.messageID ||
      message?.messageID ||
      message?.key?.id ||
      ""
  ).trim();
  if (!id) return false;

  const now = Date.now();
  for (const [k, ts] of processedIds.entries()) {
    if (now - ts > 12000) processedIds.delete(k);
  }
  if (processedIds.has(id)) return true;
  processedIds.set(id, now);
  return false;
}

function getSenderId(event = {}, message = {}) {
  return String(
    event?.senderID ||
      event?.author ||
      event?.key?.participant ||
      event?.key?.remoteJid ||
      event?.participant ||
      message?.senderID ||
      message?.key?.participant ||
      message?.key?.remoteJid ||
      "default_user"
  );
}

async function sendLine(text, message, event, api) {
  try {
    if (typeof message?.reply === "function") {
      return await message.reply(text);
    }
    const jid =
      event?.threadID ||
      event?.key?.remoteJid ||
      message?.threadID ||
      null;
    if (jid && typeof api?.sendMessage === "function") {
      return await api.sendMessage(text, jid);
    }
  } catch (_) {}
}

function randomInt(max) {
  return crypto.randomInt(0, max);
}

function generateUniqueGmail() {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const digits = "0123456789";

  for (let attempt = 0; attempt < 200; attempt++) {
    // 5-7 অক্ষরের র‍্যান্ডম প্রিফিক্স + 4-5 সংখ্যার র‍্যান্ডম মিডল + 1-2 অক্ষরের র‍্যান্ডম সাফিক্স
    const prefixLen = 5 + randomInt(3);
    const numLen = 4 + randomInt(2);
    const suffixLen = 1 + randomInt(2);

    let prefix = "";
    for (let i = 0; i < prefixLen; i++) {
      prefix += letters[randomInt(letters.length)];
    }

    let nums = "";
    for (let i = 0; i < numLen; i++) {
      nums += digits[randomInt(digits.length)];
    }

    let suffix = "";
    for (let i = 0; i < suffixLen; i++) {
      suffix += letters[randomInt(letters.length)];
    }

    const localPart = `${prefix}${nums}${suffix}`;
    const email = `${localPart}@gmail.com`;

    // কোনো অংশ বা পুরো ইমেইল আগে ব্যবহৃত হয়ে থাকলে স্কিপ
    if (
      usedExactEmails.has(email) ||
      usedChunks.has(prefix) ||
      usedChunks.has(nums) ||
      usedChunks.has(localPart)
    ) {
      continue;
    }

    usedExactEmails.add(email);
    usedChunks.add(prefix);
    usedChunks.add(nums);
    usedChunks.add(localPart);
    saveHistory();

    return email;
  }

  const fallbackLocal = `u${crypto.randomBytes(6).toString("hex")}`;
  const fallbackEmail = `${fallbackLocal}@gmail.com`;
  usedExactEmails.add(fallbackEmail);
  usedChunks.add(fallbackLocal);
  saveHistory();
  return fallbackEmail;
}

// ছোট (9 ক্যারেক্টার) কিন্তু আপারকেস, লোয়ারকেস, সংখ্যা ও সিম্বলসহ হাই-এন্ট্রপি পাসওয়ার্ড
function generateCompactStrongPassword(length = 9) {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const nums = "23456789";
  const syms = "@#$%&*!";
  const all = upper + lower + nums + syms;

  const chars = [
    upper[randomInt(upper.length)],
    lower[randomInt(lower.length)],
    nums[randomInt(nums.length)],
    syms[randomInt(syms.length)]
  ];

  while (chars.length < length) {
    chars.push(all[randomInt(all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

module.exports = {
  config: {
    name: "gmilgen",
    aliases: ["gmil", "gmailgen"],
    version: "1.0.0",
    role: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    description: "Unique random @gmail.com and optional compact strong password generator on '9'",
    category: "utility",
    countDown: 1,
    noPrefix: true
  },

  onChat: async ({ message, event = {}, api = null }) => {
    if (isDuplicateEvent(event, message)) return;

    const raw = String(event?.body || message?.body || "").trim();
    if (!raw) return;

    const lower = raw.toLowerCase();
    const senderID = getSenderId(event, message);

    if (lower === "gmil ac" || lower === "gmail ac") {
      userModes.set(senderID, "gmail_only");
      return sendLine("✅ gmil ac", message, event, api);
    }

    if (lower === "gmil,pass ac" || lower === "gmail,pass ac") {
      userModes.set(senderID, "gmail_pass");
      return sendLine("✅ gmil,pass ac", message, event, api);
    }

    if (lower === "gmil off" || lower === "gmail off") {
      userModes.delete(senderID);
      return sendLine("🛑 gmil off", message, event, api);
    }

    if (raw === "9") {
      const mode = userModes.get(senderID);
      if (!mode) return;

      const email = generateUniqueGmail();
      await sendLine(email, message, event, api);

      if (mode === "gmail_pass") {
        const pass = generateCompactStrongPassword(9);
        await sendLine(pass, message, event, api);
      }
    }
  },

  onStart: async ({ message, args = [], event = {}, api = null }) => {
    if (isDuplicateEvent(event, message)) return;

    const sub = (Array.isArray(args) ? args.join(" ") : "").trim().toLowerCase();
    const senderID = getSenderId(event, message);

    if (sub === "off" || sub === "stop") {
      userModes.delete(senderID);
      return sendLine("🛑 gmil off", message, event, api);
    }

    if (sub === "pass" || sub === "gmil,pass") {
      userModes.set(senderID, "gmail_pass");
      return sendLine("✅ gmil,pass ac", message, event, api);
    }

    userModes.set(senderID, "gmail_only");
    return sendLine("✅ gmil ac", message, event, api);
  }
};
