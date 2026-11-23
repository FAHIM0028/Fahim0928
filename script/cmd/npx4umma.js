"use strict";

const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "npx4umma",
    version: "1.3",
    author: "siyam528",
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

    const text = String(body).replace(/\s+/g, "");
    const triggers = ["😼"];

    if (!triggers.includes(text)) return;

    const filePath = path.join(__dirname, "siyam", "umma.mp3");
    if (!fs.existsSync(filePath)) {
      console.log("[NPX4UMMA] Missing file:", filePath);
      return;
    }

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

    if (event?.key || messageID) {
      await api.setMessageReaction(
        "☺️",
        { key: event.key || { id: messageID, remoteJid: threadID } },
        () => {}
      );
    }
  },

  onStart: async function () {}
};
