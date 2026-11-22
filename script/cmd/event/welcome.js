const axios = require("axios");
const fs = require("fs");
const path = require("path");

global.temp = global.temp || {};
if (!global.temp.welcomeEvent) {
  global.temp.welcomeEvent = {};
}

module.exports = {
  config: {
    name: "welcome",
    version: "3.0",
    author: "MD SIYAM OFFICIAL",
    category: "events"
  },

  langs: {
    en: {
      session1: "morning",
      session2: "noon",
      session3: "afternoon",
      session4: "evening",
      welcomeMessage: "‎𝘽𝙊𝙏 𝘾𝙊𝙉𝙉𝙀𝘾𝙏𝙀𝘿 𝙎𝙐𝙘𝙎𝙀𝙎𝙎𝙁𝙐𝙇𝙇🏴‍☠️📌\n\n𝗟𝗢𝗔𝗗𝗜𝗡𝗚 . . . ...👾🔥😈 /// 𝗔͟𝗖͟͠𝗧𝗜͟͠𝗩𝗘𝗗📨💀⚡▓▓▓▓▓░░░░░ 99% .......\n  ╭────────────◊\n\n🧸—͟͞͞★চলে এসেছি ⚡🧸 তোমাদের মাঝে 👀📌🕸️\nকেমন আছো প্রিয় 🏴‍☠️☄️\n\n—͟͞͞★𝘼𝘾𝙎 𝙒𝙊𝙍𝙇𝘿👀🌪️—͟͞͞★যেকোনোপ্রয়োজনে আমার  সিয়াম ভাইকে নক দিতে পারেন ধন্যবাদ ❤️‍🩹 ⚡ ⚠️\n\n\n📌👀🕸️╰─────────◊",
      defaultWelcomeMessage: `🫧🫧👀 প্রিয় 🫵💗👀\n╭•┄┅════❁🌺❁════┅┄•╮ {userName} \n\n\n╰•┄┅════❁🌺❁════┅┄•╯\nআসসালামুয়ালাইকুম 💚👑\n\nআপনাকে স্বাগতম 🏴‍☠️☄️\n {multiple} আমাদের {boxName} গ্রুপে 💢👑🌪️\n\n👑গ্রুপে সবার সাথে মিলেমিশে☄️ থাকবেন এবং যে কোন প্রয়োজনে আমার বস সিয়াম ভাই কে নক করতে পারেন 💖⚡💢\n\n\n\n𝘽𝙊𝙏 𝘾𝙍𝙀𝘼𝙏𝙊𝙍 : 𝘾𝙀𝙊⚠️🏴‍☠️ 𝙎𝙄𝙔𝘼𝙈 👀⚠️👑`
    }
  },

  onStart: async ({ threadsData, event, api, getLang }) => {
    if (event.logMessageType !== "log:subscribe") return;

    const { threadID } = event;
    const added = event.logMessageData?.addedParticipants || [];
    if (!Array.isArray(added) || added.length === 0) return;

    const botId = typeof api.getCurrentUserID === "function" ? api.getCurrentUserID() : "";
    const botNumber = String(botId || "").split("@")[0].split(":")[0];

    // 🔥 BOT ADD হলে
    if (
      botNumber &&
      added.some((p) => String(p.userFbId || "").split("@")[0].split(":")[0] === botNumber)
    ) {
      if (typeof api.changeNickname === "function") {
        await api.changeNickname("⎯͢➤⃚͜͡➺𝗳ɑ͜͡𝗸𝗲 𝘀𝗺𝗶𝗹𝗶𝗻͜͡𝗴⎯͢✨🩷🪽", threadID, botId);
      }

      const botAddVideo = "https://drive.google.com/uc?id=1rBczX9su4fDd1jtaT6_YyocwwFqzk6WF";
      const videoPath = path.join(__dirname, "bot_add.mp4");

      if (!fs.existsSync(videoPath)) {
        const file = await axios.get(botAddVideo, {
          responseType: "arraybuffer"
        });
        fs.writeFileSync(videoPath, file.data);
      }

      return api.sendMessage(
        {
          body: getLang("welcomeMessage"),
          attachment: fs.createReadStream(videoPath)
        },
        threadID
      );
    }

    // 🔥 MEMBER ADD হলে
    if (!global.temp.welcomeEvent[threadID]) {
      global.temp.welcomeEvent[threadID] = {
        joinTimeout: null,
        dataAddedParticipants: []
      };
    }

    global.temp.welcomeEvent[threadID].dataAddedParticipants.push(...added);
    clearTimeout(global.temp.welcomeEvent[threadID].joinTimeout);

    global.temp.welcomeEvent[threadID].joinTimeout = setTimeout(async () => {
      try {
        const threadInfo = await threadsData.get(threadID);
        if (threadInfo?.settings?.sendWelcomeMessage === false) return;

        const newUsers = global.temp.welcomeEvent[threadID]?.dataAddedParticipants || [];
        const names = [];
        const mentions = [];

        for (const u of newUsers) {
          const jid = u.userFbId;
          const displayName = u.fullName || String(jid || "").split("@")[0];
          if (jid) {
            names.push(displayName);
            mentions.push({ tag: displayName, id: jid });
          }
        }

        if (names.length === 0) return;

        let welcomeMsg = threadInfo?.data?.welcomeMessage || getLang("defaultWelcomeMessage");
        const multi = names.length > 1;
        const boxName = threadInfo?.threadName || "Group";

        welcomeMsg = welcomeMsg
          .replace(/\{userName\}/g, names.join(", "))
          .replace(/\{boxName\}|\{threadName\}/g, boxName)
          .replace(/\{multiple\}/g, multi ? "আপনারা" : "আপনি");

        const memberVideo = "https://drive.google.com/uc?id=1XX4YGkqIpgocvMOEz_CbHI5XFvDSptVW";
        const videoPath = path.join(__dirname, "member_add.mp4");

        if (!fs.existsSync(videoPath)) {
          const file = await axios.get(memberVideo, {
            responseType: "arraybuffer"
          });
          fs.writeFileSync(videoPath, file.data);
        }

        await api.sendMessage(
          {
            body: welcomeMsg,
            attachment: fs.createReadStream(videoPath),
            mentions
          },
          threadID
        );
      } finally {
        delete global.temp.welcomeEvent[threadID];
      }
    }, 1500);
  }
};
