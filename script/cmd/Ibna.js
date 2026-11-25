"use strict";

const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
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

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const DEDUP_WINDOW_MS = 4000;
const storeDir = path.join(__dirname, "cache");
const mediaCacheDir = path.join(storeDir, "ibna_24h_media");
const statusFile = path.join(storeDir, "ibna_status.json");
const cacheIndexFile = path.join(storeDir, "ibna_24h_cache.json");
const msgMap = new Map();
const recentAlertMap = new Map();

function ensureStorage() {
  fs.ensureDirSync(storeDir);
  fs.ensureDirSync(mediaCacheDir);
  if (!fs.existsSync(statusFile)) {
    fs.writeJsonSync(statusFile, { enabledThreads: [] }, { spaces: 2 });
  }
  if (!fs.existsSync(cacheIndexFile)) {
    fs.writeJsonSync(cacheIndexFile, {}, { spaces: 2 });
  }
}

function normalizeId(id) {
  return String(id || "").trim();
}

function stripJidDomain(id) {
  return normalizeId(id).replace(/@.*$/, "").replace(/:\d+$/, "");
}

function getEnabledThreads() {
  ensureStorage();
  const data = fs.readJsonSync(statusFile, { throws: false }) || {};
  return Array.isArray(data.enabledThreads) ? data.enabledThreads.map(String) : [];
}

function setThreadState(threadID, active) {
  ensureStorage();
  const list = new Set(getEnabledThreads());
  const tid = String(threadID);
  if (active) list.add(tid);
  else list.delete(tid);
  fs.writeJsonSync(statusFile, { enabledThreads: [...list] }, { spaces: 2 });
}

function isThreadActive(threadID) {
  return getEnabledThreads().includes(String(threadID));
}

function shouldSkipDuplicateAlert(dedupKey, now = Date.now()) {
  for (const [k, ts] of recentAlertMap.entries()) {
    if (now - ts > DEDUP_WINDOW_MS * 3) {
      recentAlertMap.delete(k);
    }
  }
  const prev = recentAlertMap.get(dedupKey);
  if (prev && now - prev < DEDUP_WINDOW_MS) {
    return true;
  }
  recentAlertMap.set(dedupKey, now);
  return false;
}

function cleanupExpiredCache(now = Date.now()) {
  ensureStorage();
  for (const [msgId, item] of msgMap.entries()) {
    if (!item || !item.timestamp || now - item.timestamp > TWENTY_FOUR_HOURS_MS) {
      if (item && Array.isArray(item.savedMedia)) {
        for (const m of item.savedMedia) {
          try {
            if (m.filePath && fs.existsSync(m.filePath)) fs.unlinkSync(m.filePath);
          } catch (e) {}
        }
      }
      msgMap.delete(msgId);
    }
  }

  const diskCache = fs.readJsonSync(cacheIndexFile, { throws: false }) || {};
  let changed = false;
  for (const [msgId, entry] of Object.entries(diskCache)) {
    if (!entry || !entry.timestamp || now - entry.timestamp > TWENTY_FOUR_HOURS_MS) {
      if (entry && Array.isArray(entry.savedMedia)) {
        for (const m of entry.savedMedia) {
          try {
            if (m.filePath && fs.existsSync(m.filePath)) fs.unlinkSync(m.filePath);
          } catch (e) {}
        }
      }
      delete diskCache[msgId];
      changed = true;
    }
  }

  if (changed) {
    fs.writeJsonSync(cacheIndexFile, diskCache, { spaces: 2 });
  }
}

function persistCachedMessage(msgId, payload) {
  ensureStorage();
  const diskCache = fs.readJsonSync(cacheIndexFile, { throws: false }) || {};
  diskCache[msgId] = {
    senderID: payload.senderID,
    threadID: payload.threadID,
    body: payload.body,
    timestamp: payload.timestamp,
    attachments: payload.attachments,
    savedMedia: payload.savedMedia || []
  };

  const keys = Object.keys(diskCache);
  if (keys.length > 2500) {
    const sorted = keys.sort((a, b) => (diskCache[a]?.timestamp || 0) - (diskCache[b]?.timestamp || 0));
    const overflow = sorted.slice(0, keys.length - 2500);
    for (const oldKey of overflow) {
      const oldItem = diskCache[oldKey];
      if (oldItem && Array.isArray(oldItem.savedMedia)) {
        for (const m of oldItem.savedMedia) {
          try {
            if (m.filePath && fs.existsSync(m.filePath)) fs.unlinkSync(m.filePath);
          } catch (e) {}
        }
      }
      delete diskCache[oldKey];
    }
  }

  fs.writeJsonSync(cacheIndexFile, diskCache, { spaces: 2 });
}

function detectExtension(type, url = "") {
  const t = String(type || "").toLowerCase();
  if (t.includes("audio") || t.includes("voice") || t.includes("ptt")) {
    if (url.includes(".mp3")) return ".mp3";
    if (url.includes(".m4a")) return ".m4a";
    if (url.includes(".wav")) return ".wav";
    return ".ogg";
  }
  if (t.includes("photo") || t.includes("image") || t.includes("sticker")) {
    if (url.includes(".png")) return ".png";
    if (url.includes(".webp")) return ".webp";
    return ".jpg";
  }
  if (t.includes("video")) return ".mp4";
  return ".bin";
}

function toBuffer(raw) {
  if (!raw) return null;
  if (Buffer.isBuffer(raw) && raw.length > 0) return raw;
  if (raw?.type === "Buffer" && Array.isArray(raw?.data) && raw.data.length > 0) {
    return Buffer.from(raw.data);
  }
  if (ArrayBuffer.isView(raw) && raw.byteLength > 0) {
    return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  return null;
}

async function cacheMediaAttachments(messageID, attachments, fallbackBuffer = null, fallbackMediaType = "") {
  const list = Array.isArray(attachments) && attachments.length > 0
    ? attachments
    : fallbackBuffer
    ? [{ type: fallbackMediaType || "file", buffer: fallbackBuffer }]
    : [];

  if (list.length === 0) return [];
  ensureStorage();
  const savedMedia = [];

  for (let i = 0; i < list.length; i++) {
    const att = list[i];
    if (!att) continue;
    const rawType = String(att.type || att.mimetype || fallbackMediaType || "file").toLowerCase();
    const url = att.url || (att.payload && att.payload.url) || "";
    const stickerID = att.stickerID || (att.payload && att.payload.stickerID) || null;
    const directBuf = toBuffer(att.buffer) || (i === 0 ? toBuffer(fallbackBuffer) : null);
    const isAudio = rawType.includes("audio") || rawType.includes("voice") || rawType.includes("ptt");
    const isPhoto = rawType.includes("photo") || rawType.includes("image");
    const isVideo = rawType.includes("video");
    const isSticker = rawType.includes("sticker");

    if (!url && !stickerID && !directBuf) continue;

    if (directBuf) {
      const ext = detectExtension(rawType, url);
      const fileName = `msg_${messageID}_${i}_${Date.now()}${ext}`;
      const filePath = path.join(mediaCacheDir, fileName);
      try {
        fs.writeFileSync(filePath, directBuf);
        savedMedia.push({
          type: rawType,
          filePath,
          stickerID,
          isAudio,
          isPhoto,
          isVideo,
          isSticker
        });
        continue;
      } catch (e) {}
    }

    if (url) {
      const ext = detectExtension(rawType, url);
      const fileName = `msg_${messageID}_${i}_${Date.now()}${ext}`;
      const filePath = path.join(mediaCacheDir, fileName);
      try {
        const res = await axios.get(url, { responseType: "arraybuffer", timeout: 20000 });
        fs.writeFileSync(filePath, Buffer.from(res.data));
        savedMedia.push({
          type: rawType,
          filePath,
          stickerID,
          isAudio,
          isPhoto,
          isVideo,
          isSticker
        });
        continue;
      } catch (e) {}
    }

    savedMedia.push({
      type: rawType,
      filePath: "",
      url,
      stickerID,
      isAudio,
      isPhoto,
      isVideo,
      isSticker
    });
  }

  return savedMedia;
}

async function storeIncomingMessage(event) {
  if (!event || !event.messageID) return;
  const now = Date.now();
  cleanupExpiredCache(now);

  const msgId = String(event.messageID);
  const rawAttachments = Array.isArray(event.attachments) ? event.attachments : [];
  const attachments = rawAttachments.map((att) => ({
    type: att.type || att.mimetype || event.mediaType || "file",
    url: att.url || (att.payload && att.payload.url) || "",
    stickerID: att.stickerID || (att.payload && att.payload.stickerID) || null
  }));

  const savedMedia = await cacheMediaAttachments(
    msgId,
    rawAttachments,
    event.buffer || null,
    event.mediaType || ""
  );

  if (msgMap.size > 2500) {
    const oldestKey = msgMap.keys().next().value;
    if (oldestKey) msgMap.delete(oldestKey);
  }

  const record = {
    senderID: String(event.senderID || ""),
    threadID: String(event.threadID || ""),
    body: event.body || "",
    timestamp: now,
    attachments,
    savedMedia
  };

  msgMap.set(msgId, record);
  persistCachedMessage(msgId, record);
}

function getCachedMessage(messageID) {
  cleanupExpiredCache(Date.now());
  const id = String(messageID || "");
  if (!id) return null;
  if (msgMap.has(id)) {
    return msgMap.get(id);
  }
  ensureStorage();
  const diskCache = fs.readJsonSync(cacheIndexFile, { throws: false }) || {};
  if (diskCache[id]) {
    msgMap.set(id, diskCache[id]);
    return diskCache[id];
  }
  return null;
}

function isUnsentEvent(event) {
  if (!event) return false;
  if (
    event.type === "message_unsend" ||
    event.type === "message_delete" ||
    event.type === "message_revoke" ||
    event.type === "message_revoke_everyone"
  ) {
    return Boolean(event.messageID);
  }
  if (event.logMessageType === "log:unsubscribe" && event.messageID) {
    return true;
  }
  return false;
}

function isScreenshotEvent(event) {
  if (!event) return false;
  const evType = String(event.type || "").toLowerCase();
  const logType = String(event.logMessageType || "").toLowerCase();
  const bodyText = String(event.body || "").toLowerCase();

  if (
    evType.includes("screenshot") ||
    logType.includes("screenshot") ||
    event.isScreenshot === true ||
    event.screenshot === true
  ) {
    return true;
  }

  if (
    bodyText.includes("took a screenshot") ||
    bodyText.includes("screenshot of chat") ||
    bodyText.includes("স্ক্রিনশট নিয়েছে") ||
    bodyText.includes("স্ক্রিনশট নিয়েছে")
  ) {
    return true;
  }

  return false;
}

function isGroupThread(event) {
  const tid = String(event?.threadID || "");
  if (typeof event?.isGroup === "boolean") return event.isGroup;
  return tid.endsWith("@g.us");
}

async function isAdminUser(api, event, offenderID) {
  if (event && event.fromMe) return true;
  const targetClean = stripJidDomain(offenderID);
  if (!targetClean) return false;

  try {
    const botId =
      (api && typeof api.getCurrentUserID === "function" && (await api.getCurrentUserID())) ||
      (api && api.user && api.user.id) ||
      "";
    if (botId && stripJidDomain(botId) === targetClean) {
      return true;
    }
  } catch (e) {}

  try {
    const cfgAdmin = global.client?.config?.ADMINBOT || global.config?.ADMINBOT || [];
    if (Array.isArray(cfgAdmin) && cfgAdmin.some((id) => stripJidDomain(id) === targetClean)) {
      return true;
    }
  } catch (e) {}

  try {
    if (global.usersData && typeof global.usersData.get === "function") {
      const uData = await global.usersData.get(offenderID);
      if (uData && (uData.role >= 1 || uData.isAdmin || uData.admin)) {
        return true;
      }
    }
  } catch (e) {}

  try {
    const threadID = String(event?.threadID || "");
    if (threadID && global.threadsData && typeof global.threadsData.get === "function") {
      const tData = await global.threadsData.get(threadID);
      const adminList = tData?.adminIDs || tData?.admins || tData?.threadInfo?.adminIDs || [];
      if (Array.isArray(adminList)) {
        const matched = adminList.some((item) => {
          const raw = typeof item === "object" ? item?.id || item?.userID || item?.jid || "" : item;
          return stripJidDomain(raw) === targetClean;
        });
        if (matched) return true;
      }
    }
  } catch (e) {}

  try {
    const threadID = String(event?.threadID || "");
    if (threadID && api && typeof api.getThreadInfo === "function") {
      const info = await api.getThreadInfo(threadID);
      const adminList = info?.adminIDs || info?.admins || [];
      if (Array.isArray(adminList)) {
        const matched = adminList.some((item) => {
          const raw = typeof item === "object" ? item?.id || item?.userID || item?.jid || "" : item;
          return stripJidDomain(raw) === targetClean;
        });
        if (matched) return true;
      }
    }
  } catch (e) {}

  try {
    const threadID = String(event?.threadID || "");
    if (threadID && api && api.sock && typeof api.sock.groupMetadata === "function" && threadID.endsWith("@g.us")) {
      const meta = await api.sock.groupMetadata(threadID);
      const participants = meta?.participants || [];
      const found = participants.find((p) => stripJidDomain(p.id || p.jid || "") === targetClean);
      if (found && (found.admin === "admin" || found.admin === "superadmin" || found.isAdmin)) {
        return true;
      }
    }
  } catch (e) {}

  return false;
}

async function resolveUserName(api, uid) {
  try {
    if (global.usersData && typeof global.usersData.getName === "function") {
      const n = await global.usersData.getName(uid);
      if (n) return n;
    }
  } catch (e) {}
  try {
    const info = await api.getUserInfo(uid);
    if (info && info[uid] && info[uid].name) return info[uid].name;
  } catch (e) {}
  return String(uid || "").split("@")[0] || `User (${uid})`;
}

async function buildRecoveryPayload(saved) {
  const streams = [];
  const tempPaths = [];
  const stickers = [];
  const audioItems = [];

  if (!saved) {
    return { streams, tempPaths, stickers, audioItems };
  }

  if (Array.isArray(saved.savedMedia) && saved.savedMedia.length) {
    for (let i = 0; i < saved.savedMedia.length; i++) {
      const m = saved.savedMedia[i];
      if (!m) continue;

      if (m.isSticker && m.stickerID) {
        stickers.push(m.stickerID);
        continue;
      }

      if (m.filePath && fs.existsSync(m.filePath)) {
        if (m.isAudio) {
          audioItems.push(m.filePath);
        } else {
          streams.push(fs.createReadStream(m.filePath));
        }
        continue;
      }

      if (m.url) {
        const ext = detectExtension(m.type, m.url);
        const tempPath = path.join(storeDir, `unsent_${Date.now()}_${i}${ext}`);
        try {
          const res = await axios.get(m.url, { responseType: "arraybuffer", timeout: 20000 });
          fs.writeFileSync(tempPath, Buffer.from(res.data));
          tempPaths.push(tempPath);
          if (m.isAudio) {
            audioItems.push(tempPath);
          } else {
            streams.push(fs.createReadStream(tempPath));
          }
        } catch (e) {}
      }
    }
  } else if (Array.isArray(saved.attachments) && saved.attachments.length) {
    for (let i = 0; i < saved.attachments.length; i++) {
      const att = saved.attachments[i];
      if (!att) continue;
      const rawType = String(att.type || att.mimetype || "file").toLowerCase();
      if (rawType.includes("sticker") && att.stickerID) {
        stickers.push(att.stickerID);
        continue;
      }
      if (!att.url) continue;
      const ext = detectExtension(rawType, att.url);
      const tempPath = path.join(storeDir, `unsent_${Date.now()}_${i}${ext}`);
      try {
        const res = await axios.get(att.url, { responseType: "arraybuffer", timeout: 20000 });
        fs.writeFileSync(tempPath, Buffer.from(res.data));
        tempPaths.push(tempPath);
        if (rawType.includes("audio") || rawType.includes("voice") || rawType.includes("ptt")) {
          audioItems.push(tempPath);
        } else {
          streams.push(fs.createReadStream(tempPath));
        }
      } catch (e) {}
    }
  }

  return { streams, tempPaths, stickers, audioItems };
}

function cleanupTemp(tempPaths) {
  for (const p of tempPaths) {
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch (e) {}
  }
}

function buildMentionPayload(text, targetName, uid) {
  if (!uid || !targetName) return undefined;
  const fromIndex = text.indexOf(targetName);
  if (fromIndex === -1) return undefined;
  return [{
    id: String(uid),
    tag: targetName,
    fromIndex
  }];
}

async function handleScreenshotAlert({ api, event }) {
  const now = Date.now();
  cleanupExpiredCache(now);

  const threadID = String(event.threadID || "");
  if (!isThreadActive(threadID)) return;

  const offenderID = String(event.senderID || event.author || "");
  if (offenderID && (await isAdminUser(api, event, offenderID))) {
    return;
  }

  const dedupKey = `ss:${threadID}:${offenderID || "unknown"}:${event.messageID || "instant"}`;
  if (shouldSkipDuplicateAlert(dedupKey, now)) {
    return;
  }

  const thiefName = offenderID ? await resolveUserName(api, offenderID) : "Unknown User";
  const placeLabel = isGroupThread(event) ? "গ্রুপ" : "ইনবক্স";

  const alertText = `╭•┄┅════❁👑❁════┅┄•╮
🚨 বস - বস - বস👀🚩 
╰•┄┅════❁👑❁════┅┄•╯

সিয়াম বস তোমার রাজ্যে চোর ডুকেছে 🫣😩 দেখো চোরের মতো👉 ${thiefName} 👈 তোমার ${placeLabel} (Screenshot) নিয়েছে এবং পালাচ্ছে 😼 একদম গলা ধাক্কা দিতে দিতে বেটাকে তোমার সামনে আনলাম বস😎
  - তুমি এখন বলো এই বলদাকে মেরে কি ফাটিয়ে ফেলবো ??  😈🤓 সিয়াম বস আপনি একবার পারমিশন দেন এই কানাকে আমি মেরে ফাটিয়ে ফেলবো সবার সামনে ওর কত বড় সাহস আমিও দেখি 😡🔥😒 আমাকে আটকান বস আমি না হলে একটা বিশ্বযুদ্ধের সূচনা করেই ছাড়বো😩 দেখুন বস এই স্ক্রিন সর্ট নিয়েছে এই বলদা😼
╭──────────────────╮
╰──────────────────╯`;

  const mentions = buildMentionPayload(alertText, thiefName, offenderID);

  try {
    const finalMsg = mentions ? { body: alertText, mentions } : alertText;
    await api.sendMessage(finalMsg, threadID);
  } catch (err) {}
}

async function handleUnsentAlert({ api, event }) {
  const now = Date.now();
  cleanupExpiredCache(now);

  const threadID = String(event.threadID || "");
  if (!isThreadActive(threadID)) return;

  const targetMsgID = String(event.messageID || "");
  const saved = getCachedMessage(targetMsgID);
  const offenderID = String(event.senderID || (saved && saved.senderID) || "");

  if (offenderID && (await isAdminUser(api, event, offenderID))) {
    return;
  }

  const dedupKey = `del:${threadID}:${targetMsgID || offenderID}`;
  if (shouldSkipDuplicateAlert(dedupKey, now)) {
    return;
  }

  const thiefName = offenderID ? await resolveUserName(api, offenderID) : "Unknown User";

  let contentPreview = "[Message was sent before bot cached it]";
  let hasVoice = false;

  if (saved) {
    const mediaList = Array.isArray(saved.savedMedia) && saved.savedMedia.length
      ? saved.savedMedia
      : Array.isArray(saved.attachments)
      ? saved.attachments
      : [];

    hasVoice = mediaList.some((a) => {
      const t = String(a?.type || "").toLowerCase();
      return Boolean(a?.isAudio) || t.includes("audio") || t.includes("voice") || t.includes("ptt");
    });

    if (saved.body && saved.body.trim()) {
      contentPreview = saved.body.trim();
    } else if (mediaList.length) {
      const types = mediaList.map((a) => {
        const t = String(a.type || "file").toLowerCase();
        if (a.isAudio || t.includes("audio") || t.includes("voice") || t.includes("ptt")) return "voice";
        if (a.isPhoto || t.includes("photo") || t.includes("image")) return "photo";
        if (a.isVideo || t.includes("video")) return "video";
        if (a.isSticker || t.includes("sticker")) return "sticker";
        return a.type || "file";
      });
      contentPreview = types.includes("sticker")
        ? "[Sticker]"
        : types.includes("photo")
        ? "[Photo]"
        : types.includes("video")
        ? "[video]"
        : types.includes("voice")
        ? "[Voice]"
        : `[${types.join(", ")}]`;
    } else {
      contentPreview = "[Empty / Media]";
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

  const mentions = buildMentionPayload(alertText, thiefName, offenderID);

  let tempPaths = [];
  try {
    const recovered = await buildRecoveryPayload(saved);
    tempPaths = recovered.tempPaths;

    if (recovered.stickers.length && !saved?.body) {
      const msgObj = mentions ? { body: alertText, mentions } : alertText;
      await api.sendMessage(msgObj, threadID);
      for (const stickerID of recovered.stickers) {
        await api.sendMessage({ sticker: stickerID }, threadID);
      }
      return;
    }

    if (recovered.streams.length) {
      const payload = { body: alertText, attachment: recovered.streams };
      if (mentions) payload.mentions = mentions;
      await api.sendMessage(payload, threadID);
    } else {
      const finalMsg = mentions ? { body: alertText, mentions } : alertText;
      await api.sendMessage(finalMsg, threadID);
    }

    for (const audioPath of recovered.audioItems) {
      if (fs.existsSync(audioPath)) {
        const audioStream = fs.createReadStream(audioPath);
        try {
          await api.sendMessage(
            {
              body: hasVoice ? `🎤 ডিলিট হওয়া ভয়েস (${thiefName}):` : `🔊 ডিলিট হওয়া অডিও (${thiefName}):`,
              attachment: audioStream,
              isAudio: true,
              ptt: true
            },
            threadID
          );
        } catch (e) {
          await api.sendMessage(
            {
              body: `🎤 ডিলিট হওয়া ভয়েস (${thiefName}):`,
              attachment: fs.createReadStream(audioPath),
              isAudio: true
            },
            threadID
          );
        }
      }
    }

    cleanupTemp(tempPaths);
  } catch (err) {
    cleanupTemp(tempPaths);
  }
}

module.exports = {
  config: _cLock.guard({
    name: "ibna",
    aliases: [],
    version: "1.8",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    noPrefix: true,
    countDown: 2,
    role: 0,
    category: "box chat",
    guide: {
      en: "Type 'ibna on' or 'ibna off' (no prefix) to toggle unsent and screenshot catcher."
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
      return handleUnsentAlert({ api, event });
    }
    if (isScreenshotEvent(event)) {
      return handleScreenshotAlert({ api, event });
    }

    const rawBody = (event?.body || "").trim();
    const lowerBody = rawBody.toLowerCase();

    if (lowerBody === "ibna on") {
      setThreadState(event.threadID, true);
      return api.sendMessage("আদেশ গ্রহণ করলাম জাহাপানা বিজ্ঞানী সিয়াম স্যার 👀🚩", event.threadID, event.messageID);
    }

    if (lowerBody === "ibna off") {
      setThreadState(event.threadID, false);
      return api.sendMessage("Oky my boss IBNA MOHAMMED SIYAM 🖤😌", event.threadID, event.messageID);
    }

    await storeIncomingMessage(event);
  },

  onEvent: async function ({ api, event }) {
    _cLock.guard(module.exports.config);
    if (isUnsentEvent(event)) {
      return handleUnsentAlert({ api, event });
    }
    if (isScreenshotEvent(event)) {
      return handleScreenshotAlert({ api, event });
    }
    await storeIncomingMessage(event);
  }
};
