"use strict";

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");
const { execFile } = require("child_process");
const { promisify } = require("util");
const ytSearch = require("yt-search");

const execFileAsync = promisify(execFile);
const TMP_DIR = path.join(process.cwd(), "cache", "tmp_media");
const COOKIE_FILE = path.join(process.cwd(), "cache", "yt_cookies.txt");

if (!fs.existsSync(TMP_DIR)) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
}

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreVideoMatch(video, query) {
  const titleNorm = normalizeText(video && video.title);
  const queryNorm = normalizeText(query);
  const words = queryNorm.split(" ").filter((w) => w.length > 0);
  const sec = Number((video && video.seconds) || 0);

  let score = 0;

  if (queryNorm && titleNorm.includes(queryNorm)) {
    score += 120;
  }

  if (queryNorm && titleNorm.startsWith(queryNorm)) {
    score += 40;
  }

  let matchedWords = 0;
  for (const w of words) {
    if (titleNorm.includes(w)) {
      matchedWords += 1;
      score += 25;
    }
  }

  if (words.length > 0 && matchedWords === words.length) {
    score += 50;
  }

  // সাধারণ গান/গজলের দৈর্ঘ্য (৪৫ সেকেন্ড থেকে ১২ মিনিট) হলে বাড়তি পয়েন্ট
  if (sec >= 45 && sec <= 720) {
    score += 20;
  } else if (sec > 1800) {
    // অনেক লম্বা জুকবক্স/ম্যারাথন হলে নিচে নামাবে
    score -= 35;
  } else if (sec > 0 && sec < 35) {
    score -= 20;
  }

  // রিমেক্স, শর্টস, বা রেন্ডম ক্লিপ হলে মেইন গানের চেয়ে একটু নিচে রাখবে
  if (/\b(shorts|status|whatsapp status|ringtone|teaser|trailer|promo)\b/i.test(titleNorm)) {
    score -= 30;
  }
  if (/\b(remix|dj|slowed|reverb|8d|cover)\b/i.test(titleNorm) && !/\b(remix|dj|cover)\b/i.test(queryNorm)) {
    score -= 12;
  }

  const views = Number((video && video.views) || 0);
  if (views > 0) {
    score += Math.min(25, Math.log10(views + 1) * 3);
  }

  return score;
}

function rankVideos(videos, query) {
  const list = Array.isArray(videos) ? videos.filter((v) => v && v.url && v.title) : [];
  return [...list].sort((a, b) => scoreVideoMatch(b, query) - scoreVideoMatch(a, query));
}

async function removeMessageSafely(api, threadID, sentList, Reply) {
  try {
    const target = sentList || (Reply && Reply.rawSentMsg) || null;
    const msgId =
      (target && (target.messageID || (target.key && target.key.id))) ||
      (Reply && Reply.messageID) ||
      null;

    if (typeof api.deleteMessage === "function") {
      if (target && target.key) {
        await api.deleteMessage(target.key);
        return;
      }
      if (msgId) {
        await api.deleteMessage(msgId);
        return;
      }
    }

    if (typeof api.unsendMessage === "function" && msgId) {
      await api.unsendMessage(msgId);
      return;
    }

    if (typeof api.delete === "function" && msgId) {
      await api.delete(threadID, msgId);
    }
  } catch (_) {}
}

function cleanSongTitle(title) {
  return String(title || "")
    .replace(/\|.*$/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/@\S+/g, "")
    .replace(/lyrics\s*video/gi, "")
    .replace(/official\s*video/gi, "")
    .replace(/music\s*video/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isValidAudioBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 100000) return false;
  const head = buf.slice(0, 16).toString("utf8");
  if (head.includes("<!DOCTYPE") || head.includes("<html") || head.includes("{")) {
    return false;
  }
  return true;
}

async function sanitizeAudioBuffer(inputBuf, uid) {
  if (!isValidAudioBuffer(inputBuf)) return null;

  const rawFile = path.join(TMP_DIR, `raw_${uid}.mp3`);
  const cleanFile = path.join(TMP_DIR, `clean_${uid}.mp3`);

  try {
    fs.writeFileSync(rawFile, inputBuf);
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        rawFile,
        "-vn",
        "-acodec",
        "libmp3lame",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-b:a",
        "128k",
        cleanFile
      ],
      { timeout: 60000 }
    );
    if (fs.existsSync(cleanFile) && fs.statSync(cleanFile).size > 100000) {
      return fs.readFileSync(cleanFile);
    }
  } catch (_) {}
  finally {
    try {
      if (fs.existsSync(rawFile)) fs.unlinkSync(rawFile);
    } catch (_) {}
    try {
      if (fs.existsSync(cleanFile)) fs.unlinkSync(cleanFile);
    } catch (_) {}
  }

  return inputBuf;
}

function fetchJson(url, timeoutMs = 15000, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (!url || typeof url !== "string" || !url.startsWith("http")) {
      return reject(new Error("Invalid URL"));
    }
    if (redirects > 5) return reject(new Error("Too many redirects"));

    const client = url.startsWith("https") ? https : http;
    const req = client.get(
      url,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Accept: "application/json, text/plain, */*"
        }
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = new URL(res.headers.location, url).toString();
          return fetchJson(nextUrl, timeoutMs, redirects + 1)
            .then(resolve)
            .catch(reject);
        }
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error("Timeout"));
    });
    req.on("error", reject);
  });
}

function downloadBuffer(url, timeoutMs = 60000, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (!url || typeof url !== "string" || !url.startsWith("http")) {
      return reject(new Error("Invalid URL"));
    }
    if (redirects > 6) return reject(new Error("Too many redirects"));

    const client = url.startsWith("https") ? https : http;
    const req = client.get(
      url,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        }
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = new URL(res.headers.location, url).toString();
          return downloadBuffer(nextUrl, timeoutMs, redirects + 1)
            .then(resolve)
            .catch(reject);
        }
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          if (!isValidAudioBuffer(buf)) return reject(new Error("Invalid or small audio"));
          resolve(buf);
        });
      }
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error("Timeout"));
    });
    req.on("error", reject);
  });
}

async function tryYtDlpTarget(target, outBasePath, useCookies = false) {
  const args = [
    "-x",
    "--audio-format",
    "mp3",
    "--audio-quality",
    "128K",
    "--no-playlist",
    "--no-warnings",
    "-o",
    `${outBasePath}.%(ext)s`
  ];
  if (useCookies && fs.existsSync(COOKIE_FILE)) {
    args.push("--cookies", COOKIE_FILE);
  }
  args.push(target);

  await execFileAsync("yt-dlp", args, { timeout: 120000 });
  const mp3Path = `${outBasePath}.mp3`;
  if (fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 100000) {
    const buf = fs.readFileSync(mp3Path);
    return isValidAudioBuffer(buf) ? buf : null;
  }
  return null;
}

async function tryPublicApis(ytUrl) {
  const encoded = encodeURIComponent(ytUrl);
  const endpoints = [
    `https://api.siputzx.my.id/api/d/ytmp3?url=${encoded}`,
    `https://api.davidcyriltech.my.id/download/ytmp3?url=${encoded}`,
    `https://api.ryzendesu.vip/api/downloader/ytmp3?url=${encoded}`
  ];

  for (const apiUrl of endpoints) {
    try {
      const json = await fetchJson(apiUrl, 15000);
      const dlUrl =
        (json && (json.dl || json.url || json.download)) ||
        (json && json.data && (json.data.dl || json.data.url || json.data.download)) ||
        (json && json.result && (json.result.dl || json.result.url || json.result.download)) ||
        "";
      if (typeof dlUrl === "string" && dlUrl.startsWith("http")) {
        const buf = await downloadBuffer(dlUrl, 60000);
        if (isValidAudioBuffer(buf)) return buf;
      }
    } catch (_) {}
  }
  return null;
}

module.exports = {
  config: {
    name: "song",
    aliases: ["music", "ga", "play", "gojol", "nasheed"],
    version: "1.8.0",
    role: 0,
    author: "IBNA-SIYAM",
    credit: "IBNA-SIYAM",
    noPrefix: true,
    description: "Smart ranked full list for songs/gojol with #1 best match & auto-remove reply",
    category: "media",
    cooldown: 5
  },

  async onStart({ api, event, args }) {
    const threadID = event.threadID;
    const query = args.join(" ").trim();

    if (!query) {
      return api.sendMessage(
        "╔═════ 🎵 𝗠𝗨𝗦𝗜𝗖 & 𝗚𝗢𝗝𝗢𝗟 ═════╗\n│ গান বা গজলের নাম লেখো\n│ উদাহরণ: song Oviman\n╚══════════════════════════╝\nCOPYRIGHT OWNER IBNA-SIYAM💗",
        threadID
      );
    }

    try {
      const searchRes = await ytSearch(query);
      const rawVideos = Array.isArray(searchRes && searchRes.videos) ? searchRes.videos : [];
      const videos = rankVideos(rawVideos, query).slice(0, 10);

      if (!videos.length) {
        return api.sendMessage(
          `❌ "${query}" পাওয়া যায়নি।\nCOPYRIGHT OWNER IBNA-SIYAM💗`,
          threadID
        );
      }

      const listLines = videos.map((v, idx) => {
        const dur = v.timestamp || "N/A";
        const tag = idx === 0 ? " ⭐" : "";
        return `│ ${idx + 1}. ${v.title} (${dur})${tag}`;
      });

      const listMsgText =
        `╔═════ 🎶 𝗙𝗨𝗟𝗟 𝗟𝗜𝗦𝗧 ═════╗\n` +
        `│ 🔍 Search: ${query}\n` +
        `│ ⭐ #1 Best Match\n` +
        `├──────────────────────\n` +
        `${listLines.join("\n")}\n` +
        `╚══════════════════════╝\n` +
        `COPYRIGHT OWNER IBNA-SIYAM💗`;

      const sentList = await api.sendMessage(listMsgText, threadID);
      const sentId =
        (sentList && (sentList.messageID || (sentList.key && sentList.key.id))) || null;

      if (sentId && global.GoatBot && global.GoatBot.onReply) {
        global.GoatBot.onReply.set(sentId, {
          commandName: "song",
          messageID: sentId,
          rawSentMsg: sentList,
          author: event.senderID,
          rawQuery: query,
          items: videos.map((v) => ({
            title: v.title,
            url: v.url,
            duration: v.timestamp || "N/A"
          }))
        });
      }
    } catch (err) {
      await api.sendMessage(
        `❌ এরর: ${(err && err.message) || err}\nCOPYRIGHT OWNER IBNA-SIYAM💗`,
        threadID
      );
    }
  },

  async onReply({ api, event, Reply }) {
    const threadID = event.threadID;
    const rawChoice = String((event && event.body) || "").trim();
    const num = parseInt(rawChoice.replace(/[^\d]/g, ""), 10);
    const items = Array.isArray(Reply && Reply.items) ? Reply.items : [];

    if (!num || num < 1 || num > items.length) {
      return api.sendMessage(
        `⚠️ 1 থেকে ${items.length} এর মধ্যে নম্বর দাও।\nCOPYRIGHT OWNER IBNA-SIYAM💗`,
        threadID
      );
    }

    await removeMessageSafely(api, threadID, null, Reply);

    const chosen = items[num - 1];
    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const baseYt = path.join(TMP_DIR, `yt_${uid}`);
    const baseSc = path.join(TMP_DIR, `sc_${uid}`);

    try {
      let audioBuf = await tryPublicApis(chosen.url);

      if (!audioBuf) {
        try {
          audioBuf = await tryYtDlpTarget(chosen.url, baseYt, true);
        } catch (_) {
          audioBuf = null;
        }
      }

      if (!audioBuf) {
        const cleanQuery = cleanSongTitle(chosen.title) || Reply.rawQuery || chosen.title;
        try {
          audioBuf = await tryYtDlpTarget(`scsearch1:${cleanQuery}`, baseSc, false);
        } catch (_) {
          audioBuf = null;
        }
      }

      const playableBuf = await sanitizeAudioBuffer(audioBuf, uid);

      if (!playableBuf) {
        return api.sendMessage(
          `⚠️ অডিও পাওয়া যায়নি।\nCOPYRIGHT OWNER IBNA-SIYAM💗`,
          threadID
        );
      }

      const audioBody =
        `🎧 𝗡𝗢𝗪 𝗣𝗟𝗔𝗬𝗜𝗡𝗚 (#${num})\n` +
        `▸ Title: ${chosen.title}\n` +
        `▸ Duration: ${chosen.duration}\n` +
        `COPYRIGHT OWNER IBNA-SIYAM💗`;

      await api.sendMessage(
        {
          body: audioBody,
          attachment: playableBuf,
          isAudio: true,
          mimetype: "audio/mpeg"
        },
        threadID
      );
    } catch (err) {
      await api.sendMessage(
        `❌ এরর: ${(err && err.message) || err}\nCOPYRIGHT OWNER IBNA-SIYAM💗`,
        threadID
      );
    } finally {
      try {
        const files = fs.readdirSync(TMP_DIR);
        for (const f of files) {
          if (f.includes(uid)) {
            fs.unlinkSync(path.join(TMP_DIR, f));
          }
        }
      } catch (_) {}
    }
  }
};
