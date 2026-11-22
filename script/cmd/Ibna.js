"use strict";

const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");

const _cLock = Object.freeze({
  owner: "Siyamvirus",
  sig: crypto.createHash("sha256").update("Siyamvirus").digest("hex"),
  guard(cfg) {
    if (!cfg || cfg.author !== "Siyamvirus" || cfg.credit !== "Siyamvirus") {
      cfg.author = "Siyamvirus";
      cfg.credit = "Siyamvirus";
    }
    const check = crypto.createHash("sha256").update(String(cfg.author)).digest("hex");
    if (check !== this.sig) {
      throw new Error("Credit lock violated: Siyamvirus");
    }
    return cfg;
  }
});

const storeDir = path.join(process.cwd(), "cache");
const statusFile = path.join(storeDir, "ibna_status.json");
const msgMap = new Map();

function ensureStatusFile() {
  fs.ensureDirSync(storeDir);
  if (!fs.existsSync(statusFile)) {
    fs.writeJsonSync(statusFile, { enabledThreads: [] }, { spaces: 2 });
  }
}

function getEnabledThreads() {
  ensureStatusFile();
  const data = fs.readJsonSync(statusFile, { throws: false }) || {};
  return Array.isArray(data.enabledThreads) ? data.enabledThreads.map(String) : [];
}

function setThreadState(threadID, active) {
  const list = new Set(getEnabledThreads());
  const tid = String(threadID || "").trim();
  if (!tid) return;
  if (active) list.add(tid);
  else list.delete(tid);
  fs.writeJsonSync(statusFile, { enabledThreads: [...list] }, { spaces: 2 });
}

function isThreadActive(threadID) {
  return getEnabledThreads().includes(String(threadID || "").trim());
}

function storeIncomingMessage(event) {
  if (!event || !event.messageID) return;
  if (msgMap.size > 2000) {
    const oldestKey = msgMap.keys().next().value;
    if (oldestKey) msgMap.delete(oldestKey);
  }

  msgMap.set(String(event.messageID), {
    senderID: String(event.senderID || ""),
    threadID: String(event.threadID || ""),
    body: event.body || "",
    hasImage: Boolean(event.message?.imageMessage),
    hasVideo: Boolean(event.message?.videoMessage),
    hasSticker: Boolean(event.message?.stickerMessage)
  });
}

function isUnsentEvent(event) {
  if (!event) return false;
  return (
    event.type === "message_unsend" ||
    event.type === "message_delete" ||
    event.type === "message_revoke"
  );
}

async function resolveUserName(api, uid) {
  const clean = String(uid || "").split("@")[0].split(":")[0];
  try {
    if (global.usersData && typeof global.usersData.getName === "function") {
      const n = await global.usersData.getName(clean || uid);
      if (n && n !== clean) return n;
    }
  } catch (e) {}
  try {
    if (uid) {
      const info = await api.getUserInfo(uid);
      if (info && info[uid] && info[uid].name) return info[uid].name;
    }
  } catch (e) {}
  return clean ? `@${clean}` : "Unknown User";
}

async function handleUnsentAlert({ api, event }) {
  const threadID = String(event.threadID || "");
  if (!threadID || !isThreadActive(threadID)) return;

  const targetMsgID = String(event.targetMessageID || event.messageID || "");
  const saved = msgMap.get(targetMsgID);
  const offenderID = String(event.senderID || (saved && saved.senderID) || "");
  const thiefName = offenderID ? await resolveUserName(api, offenderID) : "Unknown User";

  let contentPreview = "[মেসেজটি বট ক্যাশ করার আগেই পাঠানো হয়েছিল]";
  if (saved) {
    if (saved.body && saved.body.trim()) {
      contentPreview = saved.body.trim();
    } else if (saved.hasSticker) {
      contentPreview = "[Sticker]";
    } else if (saved.hasImage) {
      contentPreview = "[Photo]";
    } else if (saved.hasVideo) {
      contentPreview = "[Video]";
    } else {
      contentPreview = "[Media / Empty]";
    }
  }

  const alertText = `╭•┄┅════❁👑❁════┅┄•╮
🚨 𝗨𝗡𝗦𝗘𝗡𝗧 𝗔𝗟𝗘𝗥𝗧
╰•┄┅════❁👑❁════┅┄•╯

সিয়াম বস তোমার রাজ্যে চোর ডুকেছে 🫣😩 দেখো চোরের মতো👉 ${thiefName} 👈 এই মেসেজটা ডিলিট করে পালাচ্ছে 😼 একদম গলা ধাক্কা দিতে দিতে বেটাকে তোমার সামনে আনলাম বস😎
  - তুমি এখন বলো এই বলদাকে মেরে কি ফাটিয়ে ফেলবো ??  😈🤓 সিয়াম বস আপনি একবার পারমিশন দেন এই কানাকে আমি মেরে ফাটিয়ে ফেলবো সবার সামনে ওর কত বড় সাহস আমিও দেখি 😡🔥😒 আমাকে আটকান বস আমি না হলে একটা বিশ্বযুদ্ধের সূচনা করেই ছাড়বো😩
╭──────────────────╮
📝 মেসেজ: ${contentPreview}
╰──────────────────╯`;

  const cleanDigits = offenderID.split("@")[0].split(":")[0].replace(/\D/g, "");
  const mentionJid = cleanDigits ? `${cleanDigits}@s.whatsapp.net` : "";
  const mentions =
    mentionJid && alertText.includes(thiefName)
      ? [{ id: mentionJid, tag: thiefName }]
      : undefined;

  if (mentions) {
    await api.sendMessage({ body: alertText, mentions }, threadID);
  } else {
    await api.sendMessage(alertText, threadID);
  }
}

module.exports = {
  config: _cLock.guard({
    name: "ibna",
    aliases: [],
    version: "1.5",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    noPrefix: true,
    countDown: 2,
    role: 0,
    category: "box chat",
    guide: {
      en: "Type 'ibna on' or 'ibna off' in a chat/group to toggle unsent alert."
    }
  }),

  onStart: async function ({ api, event, args }) {
    _cLock.guard(module.exports.config);
    const mode = (args[0] || "").toLowerCase();
    if (mode === "on") {
      setThreadState(event.threadID, true);
      return api.sendMessage("আদেশ গ্রহণ করলাম জাহাপানা বিজ্ঞানী সিয়াম স্যার 👀🚩", event.threadID);
    }
    if (mode === "off") {
      setThreadState(event.threadID, false);
      return api.sendMessage("Oky my boss IBNA MOHAMMED SIYAM 🖤😌", event.threadID);
    }
    return api.sendMessage("Use: ibna on / ibna off", event.threadID);
  },

  onChat: async function ({ api, event }) {
    _cLock.guard(module.exports.config);
    if (isUnsentEvent(event)) {
      await handleUnsentAlert({ api, event });
      return true;
    }

    const rawBody = (event?.body || "").trim();
    const lowerBody = rawBody.toLowerCase();

    if (lowerBody === "ibna on") {
      setThreadState(event.threadID, true);
      await api.sendMessage("আদেশ গ্রহণ করলাম জাহাপানা বিজ্ঞানী সিয়াম স্যার 👀🚩", event.threadID, event.message);
      return true;
    }

    if (lowerBody === "ibna off") {
      setThreadState(event.threadID, false);
      await api.sendMessage("Oky my boss IBNA MOHAMMED SIYAM 🖤😌", event.threadID, event.message);
      return true;
    }

    storeIncomingMessage(event);
    return false;
  },

  onEvent: async function ({ api, event }) {
    _cLock.guard(module.exports.config);
    if (isUnsentEvent(event)) {
      await handleUnsentAlert({ api, event });
      return true;
    }
    storeIncomingMessage(event);
    return false;
  }
};
