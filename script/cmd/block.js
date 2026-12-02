"use strict";

const fs = require("fs-extra");
const path = require("path");

const CACHE_DIR = path.join(process.cwd(), "cache");
const BLOCKED_FILE = path.join(CACHE_DIR, "blocked_users.json");
const WARN_MSG = "Access Diseble connect siyam virus : 01940984562 🚩";
const SILENT_SKIP_COUNT = 3;

function extractDigits(val = "") {
  if (typeof val === "object" && val !== null) {
    val = val.id || val.jid || val.lid || val.userID || val.threadID || "";
  }
  return String(val || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function normalizePhoneDigits(raw = "") {
  let d = extractDigits(raw);
  if (!d) return "";
  if (d.startsWith("0") && d.length === 11) {
    d = "88" + d;
  }
  return d;
}

function toWhatsAppJid(raw = "") {
  const s = String(raw || "").trim();
  if (s.endsWith("@s.whatsapp.net") || s.endsWith("@lid")) {
    return s.split(":")[0] + "@" + s.split("@")[1];
  }
  const d = normalizePhoneDigits(s);
  return d ? `${d}@s.whatsapp.net` : "";
}

function loadStore() {
  fs.ensureDirSync(CACHE_DIR);
  if (!fs.existsSync(BLOCKED_FILE)) {
    const initial = { users: {}, counters: {} };
    fs.writeJsonSync(BLOCKED_FILE, initial, { spaces: 2 });
    return initial;
  }
  try {
    const data = fs.readJsonSync(BLOCKED_FILE, { throws: false }) || {};
    return {
      users: data.users && typeof data.users === "object" ? data.users : {},
      counters: data.counters && typeof data.counters === "object" ? data.counters : {}
    };
  } catch (_) {
    return { users: {}, counters: {} };
  }
}

function saveStore(store) {
  fs.ensureDirSync(CACHE_DIR);
  fs.writeJsonSync(BLOCKED_FILE, store, { spaces: 2 });
}

function getAllUserKeys(digits) {
  const keys = new Set();
  if (!digits) return [];
  keys.add(digits);
  if (digits.startsWith("880") && digits.length > 3) {
    keys.add("0" + digits.slice(3));
  } else if (digits.startsWith("0")) {
    keys.add("88" + digits);
  }
  return Array.from(keys);
}

function isBlockedUser(senderJid = "", rawKey = {}) {
  const store = loadStore();
  const candidates = [
    senderJid,
    rawKey?.remoteJid,
    rawKey?.remoteJidAlt,
    rawKey?.participant,
    rawKey?.participantAlt
  ]
    .map(normalizePhoneDigits)
    .filter(Boolean);

  for (const c of candidates) {
    for (const k of getAllUserKeys(c)) {
      if (store.users[k]) {
        return { blocked: true, canonicalKey: k };
      }
    }
  }
  return { blocked: false, canonicalKey: "" };
}

function installInboxGuard() {
  if (global.__SIYAM_BLOCK_GUARD_INSTALLED__) return;
  global.__SIYAM_BLOCK_GUARD_INSTALLED__ = true;

  global.__SIYAM_INBOX_SPAM_CHECK__ = async (ctx) => {
    try {
      const event = ctx?.event || {};
      if (event.fromMe) return false;

      const threadID = String(event.threadID || event.key?.remoteJid || "").trim();
      if (!threadID || threadID === "status@broadcast") {
        return false;
      }

      const check = isBlockedUser(event.senderID || threadID, event.key || {});
      if (!check.blocked) return false;

      const store = loadStore();
      const keyId = check.canonicalKey;
      const prevCount = Number(store.counters[keyId] || 0);

      let shouldSendWarning = false;
      if (prevCount === 0) {
        shouldSendWarning = true;
        store.counters[keyId] = 1;
      } else if (prevCount >= SILENT_SKIP_COUNT) {
        shouldSendWarning = true;
        store.counters[keyId] = 1;
      } else {
        shouldSendWarning = false;
        store.counters[keyId] = prevCount + 1;
      }

      saveStore(store);

      if (shouldSendWarning) {
        if (typeof ctx.message?.send === "function") {
          await ctx.message.send(WARN_MSG).catch(() => {});
        } else if (typeof ctx.api?.sendMessage === "function") {
          await ctx.api.sendMessage(WARN_MSG, threadID).catch(() => {});
        }
      }

      return true;
    } catch (_) {
      return false;
    }
  };
}

installInboxGuard();

module.exports = {
  config: {
    name: "block",
    aliases: ["unblock", "blocklist"],
    version: "1.1.0",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    countDown: 2,
    role: 2,
    category: "admin",
    noPrefix: true
  },

  onLoad() {
    installInboxGuard();
  },

  async onStart({ message, args = [], event = {}, api }) {
    installInboxGuard();
    const rawBody = String(event.body || "").trim();
    const parts = rawBody.split(/\s+/).filter(Boolean);
    const cmdWord = (parts[0] || "").toLowerCase();
    const subOrTarget = args[0] || parts[1] || "";

    const reply = async (txt) => {
      if (typeof message?.reply === "function") return message.reply(txt);
      const jid = event.threadID || event.key?.remoteJid;
      if (jid && typeof api?.sendMessage === "function") {
        return api.sendMessage(txt, jid, event.key);
      }
    };

    const store = loadStore();

    if (cmdWord === "blocklist") {
      const list = Object.keys(store.users);
      if (!list.length) return reply("📋 ব্লক লিস্ট খালি আছে।");
      return reply("🚫 ব্লক লিস্ট:\n" + list.map((x, i) => `${i + 1}. ${x}`).join("\n"));
    }

    if (cmdWord === "unblock") {
      const targetDigits = normalizePhoneDigits(subOrTarget || event.messageReply?.senderID || "");
      if (!targetDigits) return reply("📌 নম্বর দিন। উদাহরণ: unblock 017xxxxxxxx");
      let removed = false;
      for (const k of getAllUserKeys(targetDigits)) {
        if (store.users[k]) {
          delete store.users[k];
          delete store.counters[k];
          removed = true;
        }
      }
      saveStore(store);
      return reply(removed ? `✅ ${targetDigits} আনব্লক করা হয়েছে।` : `⚠️ ${targetDigits} ব্লক লিস্টে নেই।`);
    }

    let targetRaw = subOrTarget;
    if (!targetRaw && event.messageReply?.senderID) {
      targetRaw = event.messageReply.senderID;
    }
    if (!targetRaw && event.threadID && !String(event.threadID).endsWith("@g.us")) {
      targetRaw = event.threadID;
    }

    const digits = normalizePhoneDigits(targetRaw);
    if (!digits) {
      return reply("📌 ব্যবহার: block 017xxxxxxxx");
    }

    const jid = toWhatsAppJid(digits);
    store.users[digits] = {
      jid,
      blockedAt: Date.now()
    };
    store.counters[digits] = 0;
    saveStore(store);

    return reply(
      `🚫 বট অ্যাক্সেস ব্লক করা হয়েছে: ${digits}\n• WhatsApp Block: OFF (সরাসরি ব্লক হবে না)\n• কমান্ড ও বট ব্যবহার: বন্ধ (১ম মেসেজে ওয়ার্নিং, এরপর ৩ মেসেজ পর পর)`
    );
  }
};
