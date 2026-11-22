"use strict";

const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "npx110",
    version: "1.0",
    author: "shakilq",
    countDown: 5,
    role: 0,
    description: {
      en: "Auto play audio when trigger emojis are detected"
    },
    category: "no prefix",
    guide: {
      en: "Only trigger emoji will send voice"
    }
  },

  onChat: async function ({ api, event }) {
    const { threadID, messageID, body } = event;
    if (!body) return;

    const text = body.replace(/\s+/g, "");
    const triggers = ["😒", "😤", "👏"];

    if (triggers.includes(text)) {
      const filePath = path.join(__dirname, "siyam", "siyamvirus.mp3");
      if (!fs.existsSync(filePath)) return;

      await api.sendMessage(
        {
          body: "😻🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪🍥🧸",
          attachment: fs.createReadStream(filePath),
          isAudio: true,
          ptt: true
        },
        threadID,
        event.key || messageID
      );

      await api.setMessageReaction("😽", { key: event.key || { id: messageID, remoteJid: threadID } }, () => {});
    }
  },

  onStart: async function () {}
};
