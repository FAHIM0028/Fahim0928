"use strict";

const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");
const { execFile } = require("child_process");

const DL_CACHE_DIR = path.join(process.cwd(), "cache", "direct_dl_videos");

try {
  fs.ensureDirSync(DL_CACHE_DIR);
} catch (_) {}

const CAPTION_HEADER =
  `Copyright © 2021 -Virus area.All rights reserved\n` +
  `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—\n` +
  `   Enjoy 👀💤`;

function extractUrl(text = "") {
  const match = String(text).match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0].trim() : "";
}

function extractDriveId(url = "") {
  const m1 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return "";
}

function buildDownloadUrls(url) {
  const driveId = extractDriveId(url);
  if (driveId) {
    return [
      `https://drive.google.com/uc?export=download&confirm=t&id=${driveId}`,
      `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`,
      url
    ];
  }
  return [url];
}

function isValidVideoBuffer(buf) {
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

function isTikTokUrl(url = "") {
  return /(?:vm\.|vt\.|m\.|www\.)?tiktok\.com/i.test(String(url));
}

function isYouTubeUrl(url = "") {
  return /(?:youtube\.com|youtu\.be)/i.test(String(url));
}

async function downloadBufferFromDirectUrl(targetUrl, cachePath) {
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
    if (isValidVideoBuffer(buf)) {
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

function downloadWithYtDlp(url, outputPath) {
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
          if (isValidVideoBuffer(buf)) return resolve(buf);
        }
      } catch (_) {}
      resolve(null);
    });
  });
}

async function fetchTikTokBuffer(url, cachePath) {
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
      const buf = await downloadBufferFromDirectUrl(fullPlayUrl, cachePath);
      if (buf) return buf;
    }
  } catch (_) {}

  return downloadWithYtDlp(url, cachePath);
}

async function fetchYouTubeBuffer(url, cachePath) {
  const ytDlpBuf = await downloadWithYtDlp(url, cachePath);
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
      const buf = await downloadBufferFromDirectUrl(dlUrl, cachePath);
      if (buf) return buf;
    }
  } catch (_) {}

  return null;
}

async function fetchVideoPayload(rawUrl) {
  const cleanUrl = String(rawUrl || "").trim();
  if (!cleanUrl) return null;

  const hash = crypto.createHash("md5").update(cleanUrl).digest("hex");
  const cachePath = path.join(DL_CACHE_DIR, `${hash}.mp4`);

  if (fs.existsSync(cachePath)) {
    try {
      const cachedBuf = fs.readFileSync(cachePath);
      if (isValidVideoBuffer(cachedBuf)) {
        return cachedBuf;
      }
      fs.unlinkSync(cachePath);
    } catch (_) {}
  }

  if (isTikTokUrl(cleanUrl)) {
    const ttBuf = await fetchTikTokBuffer(cleanUrl, cachePath);
    if (ttBuf) return ttBuf;
    return null;
  }

  if (isYouTubeUrl(cleanUrl)) {
    const ytBuf = await fetchYouTubeBuffer(cleanUrl, cachePath);
    if (ytBuf) return ytBuf;
    return null;
  }

  const candidates = buildDownloadUrls(cleanUrl);
  for (const targetUrl of candidates) {
    const buf = await downloadBufferFromDirectUrl(targetUrl, cachePath);
    if (buf) return buf;
  }

  return { url: cleanUrl, filename: `${hash}.mp4` };
}

async function sendReply(payload, message, event, api) {
  try {
    if (typeof message?.reply === "function") {
      return await message.reply(payload);
    }
    const jid = event?.threadID || event?.key?.remoteJid || message?.threadID;
    if (jid && typeof api?.sendMessage === "function") {
      return await api.sendMessage(payload, jid, event?.messageID || event?.key);
    }
  } catch (_) {}
}

async function handleVideoDownload(message, rawInput, event = {}, api = null) {
  const url = extractUrl(rawInput);
  if (!url) {
    return sendReply("⚠️ দয়া করে একটি valid ভিডিও লিংক দিন।", message, event, api);
  }

  const videoPayload = await fetchVideoPayload(url);
  if (!videoPayload) {
    return sendReply(
      "⚠️ এই লিংক থেকে ভিডিও ডাউনলোড করা যায়নি (সার্ভারে yt-dlp ইনস্টল থাকলে YouTube/TikTok আরও ভালো কাজ করবে)।",
      message,
      event,
      api
    );
  }

  return sendReply(
    {
      body: CAPTION_HEADER,
      attachment: videoPayload,
      video: videoPayload,
      isVideo: true
    },
    message,
    event,
    api
  );
}

module.exports = {
  config: {
    name: "dl",
    aliases: ["video", "vdl", "download", "tt", "yt"],
    version: "2.0.2",
    role: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    description: "Download Direct, Google Drive, TikTok, and YouTube videos with custom header",
    category: "media",
    countDown: 2,
    noPrefix: true
  },

  onLoad: async function () {
    try {
      fs.ensureDirSync(DL_CACHE_DIR);
    } catch (_) {}
  },

  onChat: async ({ message, event = {}, api = null }) => {
    const body = String(event?.body || message?.body || "").trim();
    if (!body) return;

    const url = extractUrl(body);
    if (!url) return;

    const withoutCmd = body
      .replace(/^(dl|video|vdl|download|tt|yt)\s+/i, "")
      .trim();
    if (withoutCmd === url || body.trim() === url) {
      await handleVideoDownload(message, url, event, api);
    }
  },

  onStart: async ({ message, args = [], event = {}, api = null }) => {
    const combined =
      (Array.isArray(args) ? args.join(" ") : "") ||
      event?.body ||
      message?.body ||
      "";
    await handleVideoDownload(message, combined, event, api);
  }
};
