"use strict";

const axios = require("axios");

module.exports = {
  config: {
    name: "npx1",
    version: "2.7",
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

    const videoURL = "https://files.catbox.moe/c12443.mp4";

    try {
      const response = await axios.get(videoURL, {
        responseType: "arraybuffer",
        timeout: 30000,
        maxRedirects: 5,
        headers: { "User-Agent": "Mozilla/5.0" }
      });

      const buf = Buffer.from(response.data);
      const head = buf.slice(0, 256).toString("utf8").toLowerCase().trim();
      const isHtml =
        head.startsWith("<!doctype html") ||
        head.startsWith("<html") ||
        head.includes("<body");

      if (!buf || buf.length < 1000 || isHtml) {
        throw new Error("Invalid video response");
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
