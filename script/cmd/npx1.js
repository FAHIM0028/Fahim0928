"use strict";

const axios = require("axios");
const fs = require("fs");
const path = require("path");

function extractDriveId(url = "") {
  const m1 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return "";
}

function isHtmlResponse(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return true;
  const head = buf.slice(0, 512).toString("utf8").toLowerCase().trim();
  return (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.includes("google drive - virus scan warning") ||
    head.includes("<body")
  );
}

async function downloadDriveVideoBuffer(url) {
  const fileId = extractDriveId(url);
  const endpoints = fileId
    ? [
        `https://drive.google.com/uc?export=download&confirm=t&id=${fileId}`,
        `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`,
        url
      ]
    : [url];

  for (const targetUrl of endpoints) {
    try {
      const res = await axios.get(targetUrl, {
        responseType: "arraybuffer",
        timeout: 35000,
        maxRedirects: 8,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        }
      });
      const buf = Buffer.from(res.data);
      if (buf && buf.length > 5000 && !isHtmlResponse(buf)) {
        return buf;
      }
    } catch (_) {}
  }

  return null;
}

module.exports = {
  config: {
    name: "npx1",
    version: "2.3",
    author: "siyam883381",
    countDown: 5,
    role: 0,
    shortDescription: "auto reply video",
    longDescription: "Replies with video when exact words or emojis are sent",
    category: "reply"
  },

  onStart: async function () {},

  onChat: async function ({ event, message }) {
    if (!event || !event.body) return;

    const triggers = ["🙂", "🥺", "😊", "💗", "😅"];
    const text = String(event.body).trim().toLowerCase();

    if (!triggers.includes(text)) return;

    const videoURL = "https://drive.google.com/file/d/12nRhHYKAISMy6ITkpvXQ__GmGV-RNtkh/view?usp=drivesdk";
    const filePath = path.join(__dirname, "npx1_temp_video.mp4");

    try {
      const buf = await downloadDriveVideoBuffer(videoURL);
      if (!buf) {
        throw new Error("Could not fetch valid video buffer from Drive");
      }

      fs.writeFileSync(filePath, buf);

      await message.reply({
        body: `💖🥰\n\n___𝗢𝗻𝗰𝗲 𝗮 𝗽𝗲𝗿𝘀𝗼𝗻 𝗹𝗲𝗮𝗿𝗻𝘀 𝘁𝗼 𝗸𝗻𝗼𝘄 𝘁𝗵𝗮𝘁 𝘁𝗵𝗲 𝘀𝘄𝗲𝗲𝘁 𝗵𝗲𝗮𝗿𝘁 𝘄𝗶𝗹𝗹 𝗻𝗼𝘁 𝗴𝗼 𝘄𝗶𝘁𝗵 𝗮𝗻𝘆𝗼𝗻𝗲, 𝘁𝗵𝗲𝗻 𝗵𝗲 𝘄𝗶𝗹𝗹 𝘁𝗲𝗹𝗹 𝗵𝗶𝗺𝘀𝗲𝗹𝗳 𝘁𝗵𝗮𝘁 𝗶𝘁 𝗶𝘀 𝗯𝗲𝘀𝘁 𝘁𝗼 𝗯𝗲 𝗮𝗹𝗼𝗻𝗲.\n___________________👑🥺`,
        attachment: buf,
        isVideo: true,
        type: "video"
      });
    } catch (error) {
      console.error("[NPX1] Error:", error.message);
      await message.reply("⚠️ not else retun to siyam api ....");
    } finally {
      setTimeout(() => {
        try {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        } catch (_) {}
      }, 5000);
    }
  }
};
