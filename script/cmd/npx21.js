"use strict";

const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "npx21",
    version: "1.3",
    author: "siyamssd1",
    countDown: 5,
    role: 2,
    description: {
      en: "Auto play audio when specific text or emoji triggers are detected"
    },
    category: "no prefix",
    guide: {
      en: "Type Siyam3, King3, or send 😁 to trigger the voice"
    }
  },

  onChat: async function ({ api, event }) {
    const { threadID, messageID, body } = event;
    if (!body) return;

    const text = String(body).trim().toLowerCase();
    const originalBody = String(body).trim();

    const textTriggers = ["siyam3", "king3"];
    const emojiTrigger = "😁";

    if (textTriggers.includes(text) || originalBody === emojiTrigger) {
      const filePath = path.join(__dirname, "siyam", "siyam3.mp3");

      if (fs.existsSync(filePath)) {
        const audioBuf = fs.readFileSync(filePath);
        if (!audioBuf || audioBuf.length < 100) return;

        await api.sendMessage(
          {
            body: "😻🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪🍥🧸",
            attachment: audioBuf,
            isAudio: true,
            type: "audio",
            mimetype: "audio/mpeg",
            ptt: false
          },
          threadID
        );

        await api.setMessageReaction(
          "👀",
          { key: event.key || { id: messageID, remoteJid: threadID } },
          () => {}
        );
      } else {
        console.error("Error: Audio file not found at " + filePath);
        await api.sendMessage("..... siyam boss api 729।", threadID);
      }
    }
  },

  onStart: async function () {}
};
