"use strict";

const https = require("https");
const http = require("http");

let sharp = null;
try {
  sharp = require("sharp");
} catch {}

// 8K UHD max dimensions (7680 x 4320)
const TARGET_8K_W = 7680;
const TARGET_8K_H = 4320;

function safeStr(v) {
  if (v == null) return "";
  if (typeof v === "object") {
    return String(v.id || v.jid || v.lid || v.userID || v.threadID || "");
  }
  return String(v).trim();
}

function downloadBuffer(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    const req = client.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(downloadBuffer(res.headers.location));
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", reject);
    });
    req.setTimeout(20000, () => {
      req.destroy(new Error("Download timeout"));
    });
    req.on("error", reject);
  });
}

function findQuotedImageMessage(event) {
  const candidates = [
    event?.messageReply?.message?.imageMessage,
    event?.messageReply?.imageMessage,
    event?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage,
    event?.message?.contextInfo?.quotedMessage?.imageMessage,
    event?.message?.imageMessage
  ];
  for (const c of candidates) {
    if (c && typeof c === "object") return c;
  }

  function scan(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 5) return null;
    if (obj.imageMessage && typeof obj.imageMessage === "object") return obj.imageMessage;
    for (const k of Object.keys(obj)) {
      const found = scan(obj[k], depth + 1);
      if (found) return found;
    }
    return null;
  }
  return scan(event);
}

async function extractImageBuffer(api, event) {
  const sock = api?.sock || api;
  const imgMsg = findQuotedImageMessage(event);
  if (!imgMsg) return null;

  try {
    const baileys = require("@whiskeysockets/baileys");
    if (typeof baileys?.downloadContentFromMessage === "function") {
      const stream = await baileys.downloadContentFromMessage(imgMsg, "image");
      const chunks = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      if (chunks.length > 0) return Buffer.concat(chunks);
    }
  } catch {}

  for (const fn of [api?.downloadMediaMessage, sock?.downloadMediaMessage]) {
    if (typeof fn === "function") {
      try {
        const buf = await fn({ message: { imageMessage: imgMsg } });
        if (Buffer.isBuffer(buf) && buf.length > 0) return buf;
      } catch {}
    }
  }

  if (imgMsg?.url) {
    try {
      return await downloadBuffer(imgMsg.url);
    } catch {}
  }

  return null;
}

async function render8KBuffer(imgBuffer) {
  if (!sharp) {
    throw new Error("sharp package not loaded");
  }

  const meta = await sharp(imgBuffer, { limitInputPixels: false }).metadata();
  const origW = Number(meta?.width) || 1280;
  const origH = Number(meta?.height) || 720;

  const scale = Math.min(TARGET_8K_W / origW, TARGET_8K_H / origH);
  const outW = Math.max(1, Math.round(origW * scale));
  const outH = Math.max(1, Math.round(origH * scale));

  const outBuffer = await sharp(imgBuffer, { limitInputPixels: false })
    .resize(outW, outH, {
      kernel: sharp.kernel.lanczos3,
      fastShrinkOnLoad: false,
      withoutEnlargement: false
    })
    .normalize()
    .modulate({ brightness: 1.06, saturation: 1.25 })
    .sharpen({ sigma: 2.0, m1: 1.4, m2: 3.2 })
    .jpeg({ quality: 96, mozjpeg: true, chromaSubsampling: "4:4:4" })
    .toBuffer();

  return {
    buffer: outBuffer,
    origW,
    origH,
    outW,
    outH
  };
}

module.exports = {
  config: {
    name: "8k",
    aliases: [],
    version: "2.1",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    countDown: 5,
    role: 0,
    category: "fun",
    noPrefix: true
  },

  async onStart({ api, event, message }) {
    const ev = event || {};
    const sock = api?.sock || api;
    const threadID = safeStr(ev.threadID || ev.key?.remoteJid || "");

    const rawBuf = await extractImageBuffer(api, ev);
    if (!rawBuf) {
      const msg = "যেকোনো ছবির মেসেজে Reply দিয়ে `8k` লিখুন।";
      if (message?.reply) return message.reply(msg);
      if (sock?.sendMessage && threadID) {
        return sock.sendMessage(threadID, { text: msg }, { quoted: ev });
      }
      return null;
    }

    try {
      const res = await render8KBuffer(rawBuf);
      const caption =
        `✨ *8K UHD Enhanced*\n` +
        `📥 *Input:* ${res.origW}×${res.origH}\n` +
        `📤 *Output:* ${res.outW}×${res.outH}\n` +
        `🎛️ *Engine:* Sharp Lanczos3 (8K)\n` +
        `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—`;

      if (sock?.sendMessage && threadID) {
        return sock.sendMessage(threadID, { image: res.buffer, caption }, { quoted: ev });
      }
      if (message?.reply) {
        return message.reply({ body: caption, attachment: res.buffer });
      }
    } catch (err) {
      const errMsg = `❌ 8K প্রসেসে সমস্যা হয়েছে: ${err?.message || "Unknown error"}`;
      if (message?.reply) return message.reply(errMsg);
      if (sock?.sendMessage && threadID) {
        return sock.sendMessage(threadID, { text: errMsg }, { quoted: ev });
      }
    }
  }
};
