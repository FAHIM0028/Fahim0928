"use strict";

const fs = require("fs");
const path = require("path");

const CACHE_DIR = path.join(process.cwd(), "cache");
const BLOCK_DB_FILE = path.join(CACHE_DIR, "siyam_inbox_blocked.json");
const BT = String.fromCharCode(96);

const OWNER_NUMBER = "8801940984562";
const OWNER_JID = `${OWNER_NUMBER}@s.whatsapp.net`;
const BLOCK_MSG = "Access Diseble connect siyam virus : 01940984562 🚩";

const WINDOW_MS = 8000;
const SAME_TEXT_THRESHOLD = 4;
const ANY_MSG_BURST_THRESHOLD = 7;
const ALERT_COOLDOWN_MS = 2000;
const BLOCKED_WARN_EVERY_N_MSGS = 3;

if (!global.__SIYAM_INBOX_SPAM_TRACKER__) global.__SIYAM_INBOX_SPAM_TRACKER__ = new Map();
if (!global.__SIYAM_INBOX_ALERT_CD__) global.__SIYAM_INBOX_ALERT_CD__ = new Map();
if (!global.__SIYAM_BLOCKED_MSG_COUNTER__) global.__SIYAM_BLOCKED_MSG_COUNTER__ = new Map();
if (!global.__SIYAM_LAST_SPAM_ALERT__) global.__SIYAM_LAST_SPAM_ALERT__ = null;

function safeStr(v) {
  if (v == null) return "";
  if (typeof v === "object") return String(v.id || v.jid || v.userID || v.threadID || "");
  return String(v);
}

function onlyDigits(raw = "") {
  const s = safeStr(raw).trim();
  if (!s) return "";
  const left = s.split(":")[0].split("@")[0];
  return left.replace(/[^0-9]/g, "");
}

function normalizeText(raw = "") {
  return safeStr(raw)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function loadBlockedDB() {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  if (!fs.existsSync(BLOCK_DB_FILE)) {
    const initial = { blocked: {} };
    fs.writeFileSync(BLOCK_DB_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  try {
    const raw = fs.readFileSync(BLOCK_DB_FILE, "utf8");
    if (!raw || !raw.trim()) return { blocked: {} };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.blocked && typeof parsed.blocked === "object") {
      return { blocked: parsed.blocked };
    }
    return { blocked: {} };
  } catch {
    return { blocked: {} };
  }
}

function saveBlockedDB(db) {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  const payload = { blocked: db?.blocked && typeof db.blocked === "object" ? db.blocked : {} };
  const tmp = `${BLOCK_DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
  fs.renameSync(tmp, BLOCK_DB_FILE);
}

function isPrivateInbox(ev = {}) {
  const threadID = safeStr(ev.threadID || ev.key?.remoteJid || ev.remoteJid || "").trim();
  if (!threadID) return false;
  if (
    threadID.endsWith("@g.us") ||
    threadID.endsWith("@broadcast") ||
    threadID.endsWith("@newsletter") ||
    threadID === "status@broadcast"
  ) {
    return false;
  }
  return true;
}

function extractUserNumber(ev = {}, ctx = {}) {
  const candidates = [
    ev.key?.remoteJidAlt,
    ev.key?.participantAlt,
    ev.senderID,
    ev.author,
    ev.participant,
    ev.key?.participant,
    ev.key?.remoteJid,
    ev.remoteJid,
    ev.threadID,
    ctx.senderID,
    ctx.userID
  ];
  for (const item of candidates) {
    const d = onlyDigits(item);
    if (d && d.length >= 6) return d;
  }
  return "";
}

function isLikelyRealName(val) {
  const s = safeStr(val).trim();
  if (!s) return false;
  if (/^\+?\d{6,}$/.test(s)) return false;
  if (s.includes("@s.whatsapp.net") || s.includes("@lid")) return false;
  if (s.toLowerCase() === "unknown user") return false;
  return true;
}

async function resolveUserName(api, usersData, num, ev = {}, ctx = {}) {
  const nameCandidates = [
    ev.pushName,
    ev.senderName,
    ev.name,
    ev.notify,
    ctx.pushName,
    ctx.senderName,
    ctx.name
  ];

  for (const cand of nameCandidates) {
    if (isLikelyRealName(cand)) return safeStr(cand).trim();
  }

  try {
    if (usersData?.getName && num) {
      const uName = await usersData.getName(num);
      if (isLikelyRealName(uName)) return safeStr(uName).trim();
    }
  } catch {}

  try {
    if (usersData?.get && num) {
      const u = await usersData.get(num);
      const uName = u?.name || u?.pushName || "";
      if (isLikelyRealName(uName)) return safeStr(uName).trim();
    }
  } catch {}

  try {
    const storePath = path.join(process.cwd(), "cache", "bot_store.json");
    if (fs.existsSync(storePath)) {
      const store = JSON.parse(fs.readFileSync(storePath, "utf8"));
      const rawIds = [
        num,
        ev.senderID,
        ev.threadID,
        ev.key?.remoteJid,
        ev.key?.participant
      ];
      for (const rId of rawIds) {
        const cleanR = safeStr(rId).trim();
        const digR = onlyDigits(cleanR);
        const byRaw = store?.users?.[cleanR]?.name;
        const byDig = store?.users?.[digR]?.name;
        const byThread = store?.threads?.[cleanR]?.name;
        if (isLikelyRealName(byRaw)) return safeStr(byRaw).trim();
        if (isLikelyRealName(byDig)) return safeStr(byDig).trim();
        if (isLikelyRealName(byThread)) return safeStr(byThread).trim();
      }
    }
  } catch {}

  try {
    const jids = [
      `${num}@s.whatsapp.net`,
      `${num}@lid`,
      safeStr(ev.senderID || "").trim(),
      safeStr(ev.threadID || "").trim()
    ].filter(Boolean);

    for (const jid of jids) {
      const c = api?.sock?.contacts?.[jid];
      const cName = c?.name || c?.verifiedName || c?.notify || "";
      if (isLikelyRealName(cName)) return safeStr(cName).trim();
    }
  } catch {}

  return `User (${num})`;
}

function isOwnerSender(senderNum) {
  const d = onlyDigits(senderNum);
  return d === "8801940984562" || d === "01940984562";
}

function isUserBlocked(num) {
  if (!num) return false;
  const db = loadBlockedDB();
  return Boolean(db.blocked?.[num]);
}

function blockUser(num, name = "User", sampleText = "") {
  const cleanNum = onlyDigits(num);
  if (!cleanNum) return false;
  const db = loadBlockedDB();
  db.blocked[cleanNum] = {
    name: safeStr(name).trim() || `User (${cleanNum})`,
    number: cleanNum,
    blockedAt: new Date().toISOString(),
    reason: safeStr(sampleText).slice(0, 100)
  };
  saveBlockedDB(db);
  global.__SIYAM_BLOCKED_MSG_COUNTER__.set(cleanNum, 0);
  return true;
}

function unblockUser(num) {
  const cleanNum = onlyDigits(num);
  if (!cleanNum) return false;
  const db = loadBlockedDB();
  if (!db.blocked?.[cleanNum]) return false;
  delete db.blocked[cleanNum];
  saveBlockedDB(db);
  global.__SIYAM_BLOCKED_MSG_COUNTER__.delete(cleanNum);
  return true;
}

function detectReplyAction(rawText = "") {
  const s = safeStr(rawText).trim().toLowerCase().replace(/^[/.!]+/, "");
  if (!s) return "";
  if (s.includes("unblock") || s.includes("আনব্লক")) return "unblock";
  if (s.includes("block") || s.includes("ব্লক")) return "block";
  return "";
}

async function sendTextToChat(api, message, jidOrThreadId, text, quoteEvent = null) {
  if (quoteEvent && message && typeof message.reply === "function") {
    return await message.reply(text);
  }
  if (api && typeof api.sendMessage === "function") {
    return await api.sendMessage(text, jidOrThreadId);
  }
  if (api?.sock && typeof api.sock.sendMessage === "function") {
    return await api.sock.sendMessage(jidOrThreadId, { text });
  }
  return null;
}

async function registerReplyPayload(api, sent, payload) {
  const ids = [
    sent?.messageID,
    sent?.key?.id,
    sent?.id,
    sent?.stanzaId
  ]
    .map((x) => safeStr(x).trim())
    .filter(Boolean);

  global.__SIYAM_LAST_SPAM_ALERT__ = { ...payload, registeredAt: Date.now() };

  if (global.GoatBot?.onReply) {
    for (const id of ids) {
      global.GoatBot.onReply.set(id, {
        ...payload,
        messageID: id
      });
    }
  }
}

async function notifyOwnerSpam(api, spamInfo) {
  const alertText =
    `🚨 *INBOX SPAM ALERT* 🚨\n\n` +
    `👤 *Name:* ${spamInfo.name}\n` +
    `📱 *Number:* ${BT}${spamInfo.number}${BT}\n` +
    `📌 *Type:* ${spamInfo.reasonType}\n` +
    `🔁 *Count:* ${spamInfo.count} টি (৮ সেকেন্ডে)\n` +
    `💬 *Sample:* ${BT}${spamInfo.sampleText}${BT}\n\n` +
    `⚡ এই মেসেজের *Reply* দিয়ে লিখুন: ${BT}ব্লক${BT} / ${BT}block${BT}\n` +
    `🔓 আনব্লক করতে *Reply* দিয়ে লিখুন: ${BT}আনব্লক${BT} / ${BT}unblock${BT}`;

  try {
    const sent = await sendTextToChat(api, null, OWNER_JID, alertText, null);
    await registerReplyPayload(api, sent, {
      commandName: "antispam",
      author: OWNER_NUMBER,
      targetNumber: spamInfo.number,
      targetName: spamInfo.name,
      sampleText: spamInfo.sampleText
    });
  } catch {}
}

async function processBlockUnblockAction({ action, targetNum, targetName, sampleText, message, api }) {
  const cleanNum = onlyDigits(targetNum);
  const cleanName = safeStr(targetName).trim() || `User (${cleanNum})`;

  if (!cleanNum) {
    return message.reply("❌ ইউজারের নম্বর পাওয়া যায়নি।");
  }

  if (action === "block") {
    blockUser(cleanNum, cleanName, sampleText || "");
    const sent = await message.reply(
      `✅ *User Blocked!*\n` +
      `👤 *Name:* ${cleanName}\n` +
      `📱 *Number:* ${BT}${cleanNum}${BT}\n` +
      `🚫 এখন ইউজার ৩টি মেসেজ দিলে পাবে:\n${BLOCK_MSG}\n\n` +
      `🔓 আনব্লক করতে এই মেসেজের *Reply* দিয়ে লিখুন: ${BT}আনব্লক${BT} বা ${BT}unblock${BT}`
    );
    await registerReplyPayload(api, sent, {
      commandName: "antispam",
      author: OWNER_NUMBER,
      targetNumber: cleanNum,
      targetName: cleanName,
      sampleText: sampleText || ""
    });
    return sent;
  }

  if (action === "unblock") {
    if (unblockUser(cleanNum)) {
      return message.reply(
        `✅ *User Unblocked!*\n` +
        `👤 *Name:* ${cleanName}\n` +
        `📱 *Number:* ${BT}${cleanNum}${BT}\n` +
        `🔓 এখন ইউজার আবার স্বাভাবিকভাবে মেসেজ ও কমান্ড পাঠাতে পারবে।`
      );
    }
    return message.reply(`ℹ️ ${BT}${cleanNum}${BT} ইতিমধ্যে আনব্লক করা আছে।`);
  }
}

async function handleInboxSpamCheck(ctx) {
  try {
    const ev = ctx?.event || {};
    const api = ctx?.api;
    const message = ctx?.message;
    const usersData = ctx?.usersData;

    if (!isPrivateInbox(ev)) return false;

    const userNum = extractUserNumber(ev, ctx);
    if (!userNum) return false;

    if (isOwnerSender(userNum)) return false;

    if (isUserBlocked(userNum)) {
      const nextCount = (global.__SIYAM_BLOCKED_MSG_COUNTER__.get(userNum) || 0) + 1;
      if (nextCount >= BLOCKED_WARN_EVERY_N_MSGS) {
        global.__SIYAM_BLOCKED_MSG_COUNTER__.set(userNum, 0);
        await sendTextToChat(
          api,
          message,
          ev.threadID || `${userNum}@s.whatsapp.net`,
          BLOCK_MSG,
          true
        );
      } else {
        global.__SIYAM_BLOCKED_MSG_COUNTER__.set(userNum, nextCount);
      }
      return true;
    }

    const body = safeStr(
      ev.body || ev.message?.conversation || ev.message?.extendedTextMessage?.text || ""
    ).trim();
    const normBody = normalizeText(body);
    if (!normBody) return false;

    const now = Date.now();
    const prev = global.__SIYAM_INBOX_SPAM_TRACKER__.get(userNum) || {
      allTimestamps: [],
      sameMap: new Map()
    };

    prev.allTimestamps = (prev.allTimestamps || []).filter((ts) => now - ts <= WINDOW_MS);
    prev.allTimestamps.push(now);

    const sameMap = prev.sameMap instanceof Map ? prev.sameMap : new Map();
    const sameList = (sameMap.get(normBody) || []).filter((ts) => now - ts <= WINDOW_MS);
    sameList.push(now);
    sameMap.set(normBody, sameList);
    prev.sameMap = sameMap;

    global.__SIYAM_INBOX_SPAM_TRACKER__.set(userNum, prev);

    let triggerReason = "";
    let triggerCount = 0;

    if (sameList.length >= SAME_TEXT_THRESHOLD) {
      triggerReason = "একই মেসেজ/কমান্ড বারবার কপি ও স্প্যাম";
      triggerCount = sameList.length;
    } else if (prev.allTimestamps.length >= ANY_MSG_BURST_THRESHOLD) {
      triggerReason = "ভিন্ন ভিন্ন মেসেজ/কমান্ডে অতিরিক্ত স্পিড স্প্যাম";
      triggerCount = prev.allTimestamps.length;
    }

    if (triggerReason) {
      const lastAlert = global.__SIYAM_INBOX_ALERT_CD__.get(userNum) || 0;
      if (now - lastAlert >= ALERT_COOLDOWN_MS) {
        global.__SIYAM_INBOX_ALERT_CD__.set(userNum, now);
        const userName = await resolveUserName(api, usersData, userNum, ev, ctx);
        await notifyOwnerSpam(api, {
          name: userName,
          number: userNum,
          reasonType: triggerReason,
          count: triggerCount,
          sampleText: body.slice(0, 60)
        });
      }
      prev.allTimestamps = [];
      sameMap.set(normBody, []);
      global.__SIYAM_INBOX_SPAM_TRACKER__.set(userNum, prev);
    }

    return false;
  } catch {
    return false;
  }
}

global.__SIYAM_INBOX_SPAM_CHECK__ = handleInboxSpamCheck;

module.exports = {
  config: {
    name: "antispam",
    aliases: ["inboxblock", "spamguard"],
    version: "1.7",
    author: "Siyam",
    countDown: 2,
    role: 2,
    category: "owner",
    noPrefix: true
  },

  async onStart({ message, api, args }) {
    const sub = safeStr(args?.[0]).trim().toLowerCase();
    const db = loadBlockedDB();
    const entries = Object.entries(db.blocked || {});

    if (sub === "block" && args?.[1]) {
      const targetNum = onlyDigits(args[1]);
      const targetName = args.slice(2).join(" ").trim() || `User (${targetNum})`;
      return processBlockUnblockAction({
        action: "block",
        targetNum,
        targetName,
        sampleText: "Manual block",
        message,
        api
      });
    }

    if (sub === "unblock" && args?.[1]) {
      const targetNum = onlyDigits(args[1]);
      return processBlockUnblockAction({
        action: "unblock",
        targetNum,
        targetName: db.blocked?.[targetNum]?.name || `User (${targetNum})`,
        sampleText: "",
        message,
        api
      });
    }

    if (!entries.length) {
      return message.reply("📭 বর্তমানে কোনো ইনবক্স স্প্যামার ব্লক করা নেই।");
    }

    let text = `╭━━〔 🚫 𝐁𝐋𝐎𝐂𝐊𝐄𝐃 𝐒𝐏𝐀𝐌𝐌𝐄𝐑𝐒 (${entries.length}) 🚫 〕━━╮\n\n`;
    entries.forEach(([num, info], idx) => {
      text += `${idx + 1}. *${info.name || `User (${num})`}* (${BT}${num}${BT})\n`;
    });
    text += `\n💡 আনব্লক করতে লিখুন: ${BT}antispam unblock [number]${BT}`;
    return message.reply(text);
  },

  async onChat(ctx) {
    return await handleInboxSpamCheck(ctx);
  },

  async onReply({ message, api, event, Reply }) {
    const senderNum = onlyDigits(
      event?.senderID ||
      event?.key?.participant ||
      event?.key?.participantAlt ||
      event?.key?.remoteJidAlt ||
      event?.key?.remoteJid ||
      ""
    );

    if (!isOwnerSender(senderNum) && !event?.key?.fromMe) return;

    const action = detectReplyAction(event?.body);
    if (!action) return;

    const quotedBody = safeStr(
      event?.messageReply?.body ||
      event?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
      event?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
      ""
    );
    const quotedNumMatch = quotedBody.match(/(\d{8,16})/);
    const fallbackAlert = global.__SIYAM_LAST_SPAM_ALERT__;

    const targetNum = onlyDigits(
      Reply?.targetNumber ||
      (quotedNumMatch ? quotedNumMatch[1] : "") ||
      fallbackAlert?.targetNumber ||
      ""
    );

    const targetName = safeStr(
      Reply?.targetName ||
      fallbackAlert?.targetName ||
      `User (${targetNum})`
    ).trim();

    const sampleText = safeStr(
      Reply?.sampleText ||
      fallbackAlert?.sampleText ||
      ""
    );

    return processBlockUnblockAction({
      action,
      targetNum,
      targetName,
      sampleText,
      message,
      api
    });
  }
};
