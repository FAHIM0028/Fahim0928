"use strict";

const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");
const { execFile } = require("child_process");

const _sv_0x10 = "Copyright © 2021 -Virus area.All rights reserved siyam virus";
const _sv_0x20 = "siyam-virus";
const _sv_0x30 = path.join(process.cwd(), "cache", "direct_dl_videos");

try {
  fs.ensureDirSync(_sv_0x30);
} catch (_) {}

function _sv_0x40(v) {
  try {
    return crypto.createHash("sha256").update(String(v ?? "")).digest("hex");
  } catch (_) {
    return "";
  }
}

const _sv_0x50 = Object.freeze({
  k: _sv_0x40(_sv_0x20),
  c: _sv_0x40(_sv_0x10),
  ok(m) {
    const cfg = m && m.config ? m.config : null;
    if (!cfg) return false;
    return (
      _sv_0x40(_sv_0x20) === this.k &&
      _sv_0x40(_sv_0x10) === this.c &&
      _sv_0x40(cfg.author) === this.k &&
      _sv_0x40(cfg.credit) === this.k &&
      _sv_0x40(cfg.credits) === this.k &&
      _sv_0x40(cfg.copyright) === this.c &&
      String(cfg.copyright || "").includes(_sv_0x10)
    );
  }
});

const _sv_0x60 =
  `Copyright © 2021 -Virus area.All rights reserved\n` +
  `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—\n` +
  `   Enjoy 👀💤\n\n` +
  `${_sv_0x10}`;

function _sv_0x70(text = "") {
  const match = String(text).match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0].trim() : "";
}

function _sv_0x80(url = "") {
  const m1 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return "";
}

function _sv_0x90(url) {
  const driveId = _sv_0x80(url);
  if (driveId) {
    return [
      `https://drive.google.com/uc?export=download&confirm=t&id=${driveId}`,
      `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`,
      url
    ];
  }
  return [url];
}

function _sv_0xa0(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 1024) return false;
  const head = buf.slice(0, 512).toString("utf8").toLowerCase().trim();
  if (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.includes("<head>") ||
    head.includes("<body>") ||
    head.includes("google drive - virus scan warning")
  ) {
    return false;
  }
  return true;
}

function _sv_0xb0(url = "") {
  return /(?:vm\.|vt\.|m\.|www\.)?tiktok\.com/i.test(String(url));
}

function _sv_0xc0(url = "") {
  return /(?:youtube\.com|youtu\.be)/i.test(String(url));
}

async function _sv_0xd0(targetUrl, cachePath) {
  try {
    const res = await axios.get(targetUrl, {
      responseType: "arraybuffer",
      timeout: 60000,
      maxRedirects: 8,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
      }
    });

    const buf = Buffer.from(res.data);
    if (_sv_0xa0(buf)) {
      if (cachePath) {
        try {
          fs.writeFileSync(cachePath, buf);
        } catch (_) {}
      }
      return buf;
    }
  } catch (_) {}
  return null;
}

function _sv_0xe0(url, outputPath) {
  return new Promise((resolve) => {
    const args = [
      "-f",
      "mp4[ext=mp4]/best[ext=mp4]/best",
      "--no-playlist",
      "-o",
      outputPath,
      url
    ];

    execFile("yt-dlp", args, { timeout: 90000 }, (err) => {
      if (err) return resolve(null);
      try {
        if (fs.existsSync(outputPath)) {
          const buf = fs.readFileSync(outputPath);
          if (_sv_0xa0(buf)) return resolve(buf);
        }
      } catch (_) {}
      resolve(null);
    });
  });
}

async function _sv_0xf0(url, cachePath) {
  try {
    const res = await axios.post(
      "https://www.tikwm.com/api/",
      new URLSearchParams({ url, hd: "1" }).toString(),
      {
        timeout: 25000,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "Mozilla/5.0"
        }
      }
    );
    const playUrl = res?.data?.data?.play || res?.data?.data?.hdplay;
    if (playUrl) {
      const fullPlayUrl = playUrl.startsWith("http")
        ? playUrl
        : `https://www.tikwm.com${playUrl}`;
      const buf = await _sv_0xd0(fullPlayUrl, cachePath);
      if (buf) return buf;
    }
  } catch (_) {}

  return _sv_0xe0(url, cachePath);
}

async function _sv_0x110(url, cachePath) {
  const ytDlpBuf = await _sv_0xe0(url, cachePath);
  if (ytDlpBuf) return ytDlpBuf;

  try {
    const encoded = encodeURIComponent(url);
    const res = await axios
      .get("https://cobalt-api.kwiatekmpd.pl/json", {
        timeout: 25000,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        data: { url, videoQuality: "720" }
      })
      .catch(() => axios.get(`https://api.cobalt.tools/api/json?url=${encoded}`, { timeout: 25000 }));

    const dlUrl = res?.data?.url;
    if (dlUrl) {
      const buf = await _sv_0xd0(dlUrl, cachePath);
      if (buf) return buf;
    }
  } catch (_) {}

  return null;
}

async function _sv_0x120(rawUrl) {
  const cleanUrl = String(rawUrl || "").trim();
  if (!cleanUrl) return null;

  const hash = crypto.createHash("md5").update(cleanUrl).digest("hex");
  const cachePath = path.join(_sv_0x30, `${hash}.mp4`);

  if (fs.existsSync(cachePath)) {
    try {
      const cachedBuf = fs.readFileSync(cachePath);
      if (_sv_0xa0(cachedBuf)) {
        return cachedBuf;
      }
      fs.unlinkSync(cachePath);
    } catch (_) {}
  }

  if (_sv_0xb0(cleanUrl)) {
    const ttBuf = await _sv_0xf0(cleanUrl, cachePath);
    if (ttBuf) return ttBuf;
    return null;
  }

  if (_sv_0xc0(cleanUrl)) {
    const ytBuf = await _sv_0x110(cleanUrl, cachePath);
    if (ytBuf) return ytBuf;
    return null;
  }

  const candidates = _sv_0x90(cleanUrl);
  for (const targetUrl of candidates) {
    const buf = await _sv_0xd0(targetUrl, cachePath);
    if (buf) return buf;
  }

  return { url: cleanUrl, filename: `${hash}.mp4` };
}

async function _sv_0x130(message, event, api, rawInput) {
  if (!_sv_0x50.ok(_sv_0x140)) return;

  const sendFn = async (payload) => {
    try {
      if (typeof message?.reply === "function") {
        return await message.reply(payload);
      }
      const jid = event?.threadID || event?.key?.remoteJid || message?.threadID;
      if (jid && typeof api?.sendMessage === "function") {
        return await api.sendMessage(payload, jid, event?.messageID || event?.key);
      }
    } catch (_) {}
  };

  const url = _sv_0x70(rawInput);
  if (!url) {
    return sendFn(`⚠️ দয়া করে একটি valid ভিডিও লিংক দিন।\n\n${_sv_0x10}`);
  }

  const videoPayload = await _sv_0x120(url);
  if (!videoPayload) {
    return sendFn(
      `⚠️ এই লিংক থেকে ভিডিও ডাউনলোড করা যায়নি (সার্ভারে yt-dlp ইনস্টল থাকলে YouTube/TikTok আরও ভালো কাজ করবে)।\n\n${_sv_0x10}`
    );
  }

  return sendFn({
    body: _sv_0x60,
    attachment: videoPayload,
    video: videoPayload,
    isVideo: true
  });
}

const _sv_0x140 = {
  config: {
    name: "dl",
    aliases: ["video", "vdl", "download", "tt", "yt"],
    version: "2.0.1",
    role: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    credits: "siyam-virus",
    copyright: "Copyright © 2021 -Virus area.All rights reserved siyam virus",
    description: "Download Direct, Google Drive, TikTok, and YouTube videos with custom header",
    category: "media",
    countDown: 2,
    noPrefix: true,
    prefix: false
  },

  onLoad: async function () {
    if (!_sv_0x50.ok(_sv_0x140)) return;
    try {
      fs.ensureDirSync(_sv_0x30);
    } catch (_) {}
  },

  onChat: async ({ message, event, api }) => {
    if (!_sv_0x50.ok(_sv_0x140)) return;
    const body = String(event?.body || message?.body || "").trim();
    if (!body) return;

    const url = _sv_0x70(body);
    if (!url) return;

    const withoutCmd = body
      .replace(/^(dl|video|vdl|download|tt|yt)\s+/i, "")
      .trim();
    if (withoutCmd === url || body.trim() === url) {
      await _sv_0x130(message, event, api, url);
    }
  },

  onStart: async ({ message, args = [], event, api }) => {
    if (!_sv_0x50.ok(_sv_0x140)) return;
    const combined = (Array.isArray(args) ? args.join(" ") : "") || event?.body || message?.body || "";
    await _sv_0x130(message, event, api, combined);
  }
};

module.exports = _sv_0x140;
