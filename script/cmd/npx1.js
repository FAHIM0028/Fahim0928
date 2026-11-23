"use strict";

const axios = require("axios");

module.exports = {
  config: {
    name: "npx1",
    version: "2.5",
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

    const driveId = "12nRhHYKAISMy6ITkpvXQ__GmGV-RNtkh";
    const ucUrl = `https://drive.google.com/uc?export=download&confirm=t&id=${driveId}`;
    const userContentUrl = `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`;

    try {
      let buf = null;

      for (const targetUrl of [ucUrl, userContentUrl]) {
        try {
          const response = await axios.get(targetUrl, {
            responseType: "arraybuffer",
            timeout: 35000,
            maxRedirects: 8,
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
            }
          });

          const candidate = Buffer.from(response.data);
          const head = candidate.slice(0, 256).toString("utf8").toLowerCase().trim();
          const looksLikeHtml =
            head.startsWith("<!doctype html") ||
            head.startsWith("<html") ||
            head.includes("google drive - virus scan warning");

          if (candidate && candidate.length > 5000 && !looksLikeHtml) {
            buf = candidate;
            break;
          }
        } catch (_) {}
      }

      if (!buf) {
        throw new Error("UC download did not return valid video buffer");
      }

      await message.reply({
        body: `💖🥰\n\n___𝗢𝗻𝗰𝗲 𝗮 𝗽𝗲𝗿𝘀𝗼𝗻 𝗹𝗲𝗮𝗿𝗻𝘀 𝘁𝗼 𝗸𝗻𝗼𝘄 𝘁𝗵𝗮𝘁 𝘁𝗵𝗲 𝘀𝘄𝗲𝗲𝘁 𝗵𝗲𝗮𝗿𝘁 𝘄𝗶𝗹𝗹 𝗻𝗼𝘁 𝗴𝗼 𝘄𝗶𝘁𝗵 𝗮𝗻𝘆𝗼𝗻𝗲, 𝘁𝗵𝗲𝗻 𝗵𝗲 𝘄𝗶𝗹𝗹 𝘁𝗲𝗹𝗹 𝗵𝗶𝗺𝘀𝗲𝗹𝗳 𝘁𝗵𝗮𝘁 𝗶𝘁 𝗶𝘀 𝗯𝗲𝘀𝘁 𝘁𝗼 𝗯𝗲 𝗮𝗹𝗼𝗻𝗲.\n___________________👑🥺`,
        attachment: buf,
        isVideo: true,
        type: "video"
      });
    } catch (error) {
      console.error("[NPX1] Error:", error.message);
      await message.reply("⚠️ not else retun to siyam api ....");
    }
  }
};
