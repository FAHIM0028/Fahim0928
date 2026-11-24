"use strict";

const crypto = require("crypto");
const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

const _sv_k = "siyam-virus";
const _sv_c = "Copyright © 2021 -Virus area.All rights reserved༊⸙𝐒𝐄𝐘𝐀𝐌☠️";
const _sv_dir = path.join(process.cwd(), "cache", "sv_pp_8k");
fs.ensureDirSync(_sv_dir);

function _sv_h(v) {
  return crypto.createHash("sha256").update(String(v || "")).digest("hex");
}

const _sv_lock = Object.freeze({
  owner: _sv_k,
  sig: _sv_h(_sv_k),
  guard(cfg) {
    if (!cfg || cfg.author !== _sv_k || cfg.credit !== _sv_k || cfg.credits !== _sv_k) {
      throw new Error(_sv_c);
    }
    if (_sv_h(cfg.author) !== this.sig || _sv_h(cfg.credit) !== this.sig) {
      throw new Error(_sv_c);
    }
    if (!String(cfg.copyright || "").includes("2021 -Virus area.All rights reserved")) {
      throw new Error(_sv_c);
    }
    return cfg;
  }
});

function _sv_digits(raw = "") {
  return String(raw || "").split(":")[0].split("@")[0].replace(/\D/g, "");
}

function _sv_toJid(raw = "") {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.includes("@")) return s.split(":")[0];
  const d = s.replace(/\D/g, "");
  return d ? `${d}@s.whatsapp.net` : "";
}

function _sv_extractTarget(args = [], event = {}, message = {}) {
  const mPool = [
    event?.mentions,
    event?.mentionedJid,
    event?.message?.extendedTextMessage?.contextInfo?.mentionedJid,
    message?.mentionedJid
  ];

  for (const m of mPool) {
    if (!m) continue;
    if (Array.isArray(m) && m.length > 0) {
      const first = typeof m[0] === "string" ? m[0] : m[0]?.jid || m[0]?.id || "";
      if (first) return _sv_toJid(first);
    } else if (typeof m === "object") {
      const keys = Object.keys(m);
      if (keys.length > 0) return _sv_toJid(keys[0]);
    }
  }

  const replyId =
    event?.messageReply?.senderID ||
    event?.messageReply?.participant ||
    event?.quotedMsg?.senderID ||
    event?.quotedMsg?.participant ||
    "";
  if (replyId) return _sv_toJid(replyId);

  const argDigits = _sv_digits(args[0] || "");
  if (argDigits.length >= 6) return `${argDigits}@s.whatsapp.net`;

  const senderId = event?.senderID || event?.key?.participant || event?.key?.remoteJid || message?.senderID || "";
  return _sv_toJid(senderId);
}

async function _sv_getWpAvatar(api, usersData, targetJid) {
  const cleanNum = _sv_digits(targetJid);
  const sock = api?.sock;

  if (sock && typeof sock.profilePictureUrl === "function") {
    const candidates = [targetJid];
    if (cleanNum) candidates.push(`${cleanNum}@s.whatsapp.net`, `${cleanNum}@lid`);
    for (const c of candidates) {
      if (!c) continue;
      try {
        const url = await sock.profilePictureUrl(c, "image");
        if (url) return url;
      } catch (_) {}
    }
  }

  if (typeof api?.getProfilePictureUrl === "function") {
    try {
      const url = await api.getProfilePictureUrl(targetJid);
      if (url) return url;
    } catch (_) {}
  }

  if (usersData && typeof usersData.getAvatarUrl === "function") {
    try {
      const url = await usersData.getAvatarUrl(cleanNum || targetJid);
      if (url) return url;
    } catch (_) {}
  }

  return null;
}

async function _sv_toBuffer(source) {
  if (!source) return null;
  if (Buffer.isBuffer(source)) return source;

  if (typeof source === "string" && /^https?:\/\//i.test(source)) {
    const res = await axios.get(source, {
      responseType: "arraybuffer",
      timeout: 30000,
      maxRedirects: 6,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
      }
    });
    return Buffer.from(res.data);
  }

  if (typeof source === "object" && source.url) {
    return _sv_toBuffer(source.url);
  }

  return null;
}

async function _sv_enhance8k(imgBuf) {
  if (!Buffer.isBuffer(imgBuf) || imgBuf.length === 0) return null;

  try {
    const sharp = require("sharp");
    return await sharp(imgBuf)
      .resize({
        width: 4320,
        height: 7680,
        fit: "inside",
        withoutEnlargement: false,
        kernel: sharp.kernel.lanczos3
      })
      .sharpen({ sigma: 1.2, m1: 1.0, m2: 2.0 })
      .png({ quality: 100, compressionLevel: 6 })
      .toBuffer();
  } catch (_) {
    return imgBuf;
  }
}

function _sv_findRepliedImage(event = {}, message = {}) {
  const candidates = [
    event?.messageReply,
    event?.quotedMsg,
    event?.message?.extendedTextMessage?.contextInfo?.quotedMessage,
    message?.messageReply
  ];

  for (const item of candidates) {
    if (!item) continue;

    if (Array.isArray(item.attachments)) {
      const imgAtt = item.attachments.find(
        (a) => a && (a.type === "photo" || a.type === "image" || /image/i.test(String(a.mimetype || "")))
      );
      if (imgAtt) {
        return imgAtt.url || imgAtt.path || imgAtt.buffer || imgAtt.data || null;
      }
    }

    if (item.imageMessage) {
      return (
        item.imageMessage.url ||
        item.imageMessage.directPath ||
        item.imageMessage.jpegThumbnail ||
        null
      );
    }

    if (Buffer.isBuffer(item.buffer)) return item.buffer;
    if (item.url && /^https?:\/\//i.test(String(item.url))) return item.url;
  }

  return null;
}

async function _sv_downloadQuotedMediaBuffer(api, event = {}, message = {}) {
  const direct = _sv_findRepliedImage(event, message);
  if (direct) {
    if (Buffer.isBuffer(direct)) return direct;
    if (typeof direct === "string" && fs.existsSync(direct)) {
      return fs.readFileSync(direct);
    }
    if (typeof direct === "string" && /^https?:\/\//i.test(direct)) {
      return _sv_toBuffer(direct);
    }
  }

  const sock = api?.sock;
  const quotedObj =
    event?.messageReply?.rawMessage ||
    event?.messageReply?.message ||
    event?.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
    null;

  if (quotedObj && quotedObj.imageMessage && sock && typeof sock.downloadMediaMessage === "function") {
    try {
      const buf = await sock.downloadMediaMessage(
        { message: quotedObj },
        "buffer",
        {},
        { logger: { info() {}, warn() {}, error() {}, debug() {}, trace() {}, child() { return this; } } }
      );
      if (Buffer.isBuffer(buf)) return buf;
    } catch (_) {}
  }

  return null;
}

async function _sv_sendMedia(api, message, event, payload) {
  if (typeof message?.reply === "function") {
    return message.reply(payload);
  }
  const tid = event?.threadID || event?.key?.remoteJid || message?.threadID;
  if (tid && typeof api?.sendMessage === "function") {
    return api.sendMessage(payload, tid, event?.messageID || event?.key);
  }
}

async function _sv_runPp({ api, event = {}, message = {}, usersData, args = [] }) {
  _sv_lock.guard(config);

  const targetJid = _sv_extractTarget(args, event, message);
  if (!targetJid) {
    return _sv_sendMedia(api, message, event, {
      body: `⚠️ প্রোফাইল ছবি পাওয়া যায়নি।\n\n${_sv_c}`
    });
  }

  const avatarUrl = await _sv_getWpAvatar(api, usersData, targetJid);
  if (!avatarUrl) {
    return _sv_sendMedia(api, message, event, {
      body: `⚠️ এই আইডি/নম্বরের প্রোফাইল ছবি নেই বা প্রাইভেট।\n\n${_sv_c}`
    });
  }

  const imgBuf = await _sv_toBuffer(avatarUrl);
  if (!imgBuf) {
    return _sv_sendMedia(api, message, event, {
      body: `⚠️ প্রোফাইল ছবি লোড করা যায়নি।\n\n${_sv_c}`
    });
  }

  return _sv_sendMedia(api, message, event, {
    body: _sv_c,
    attachment: imgBuf,
    image: imgBuf,
    isImage: true
  });
}

async function _sv_run8k({ api, event = {}, message = {} }) {
  _sv_lock.guard(config);

  const rawImg = await _sv_downloadQuotedMediaBuffer(api, event, message);
  if (!rawImg) {
    return _sv_sendMedia(api, message, event, {
      body: `⚠️ কোনো ছবির মেসেজে Reply দিয়ে 8k লিখুন।\n\n${_sv_c}`
    });
  }

  const outBuf = await _sv_enhance8k(rawImg);
  if (!outBuf) {
    return _sv_sendMedia(api, message, event, {
      body: `⚠️ ছবি প্রসেস করা যায়নি।\n\n${_sv_c}`
    });
  }

  return _sv_sendMedia(api, message, event, {
    body: _sv_c,
    attachment: outBuf,
    image: outBuf,
    isImage: true
  });
}

async function onStart(ctx) {
  _sv_lock.guard(config);
  const rawBody = String(ctx.event?.body || ctx.message?.body || "").trim().toLowerCase();
  if (rawBody === "8k") {
    return _sv_run8k(ctx);
  }
  return _sv_runPp(ctx);
}

async function onChat(ctx) {
  _sv_lock.guard(config);
  const raw = String(ctx.event?.body || ctx.message?.body || "").trim();
  if (!raw) return;

  const lower = raw.toLowerCase();
  if (lower === "8k") {
    return _sv_run8k(ctx);
  }

  const parts = raw.split(/\s+/);
  const head = (parts[0] || "").toLowerCase();
  if (head === "pp" || head === "profile") {
    return _sv_runPp({ ...ctx, args: parts.slice(1) });
  }
}

const config = _sv_lock.guard({
  name: "pp",
  aliases: ["profile", "8k"],
  version: "1.2.0",
  author: "siyam-virus",
  credits: "siyam-virus",
  credit: "siyam-virus",
  copyright: "Copyright © 2021 -Virus area.All rights reserved༊⸙𝐒𝐄𝐘𝐀𝐌☠️",
  noPrefix: true,
  countDown: 5,
  role: 0,
  shortDescription: "profile image & 8k image enhancer",
  longDescription: "Get WhatsApp profile image or enhance replied image to 8k",
  category: "tools",
  guide: { en: " {pn} @tag | reply pic + 8k" }
});

module.exports = { config, onStart, onChat };
