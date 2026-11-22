const isWarOn = true;

module.exports = {
  config: {
    name: "atim",
    version: "3.0-wp",
    author: "Siyam + ChatGPT",
    role: 2,
    category: "admin",
    noPrefix: true
  },

  onStart: async function () {},

  onChat: async function ({ api, event }) {
    const text = (event.body || "").toLowerCase().trim();
    if (!text.startsWith("atim")) return;

    if (text === "atim") {
      api.setMessageReaction("🔥", event.messageID, () => {}, true);
      return;
    }

    const mentionsObj = event.mentions || {};
    const mentionKeys = Object.keys(mentionsObj);

    if (text.startsWith("atim sudo") && mentionKeys.length === 0) {
      return api.sendMessage("⚠️ | সিয়াম বস, কাউকে মেনশন দিন 💚🖇️", event.threadID, event.messageID);
    }

    if (!isWarOn || mentionKeys.length === 0) return;

    const mention = mentionKeys[0];
    const name = mentionsObj[mention];
    const tag = [{ id: mention, tag: name }];

    const messages = [
      `𝗟𝗢𝗔𝗗𝗜𝗡𝗚 ▓▓▓▓▓░░░░░ 99% ..\n👾🔥𝗔͟𝗖͟͠𝗧𝗜͟͠𝗩𝗘𝗗❔🍷👀\n\n███████████████ 100% 🎭⚠️𝗦𝗬͜͡𝗦͟𝗧͟͠𝗘͟𝗠 𝗟͟𝗢͟͠𝗖͟𝗞͟͠𝗘͟𝗗 ⚠️ ${name}`,
      `সিয়াম বসের সিস্টেম অন হয়ে গেছে ${name}`,
      `সতর্কবার্তা! সিয়াম বসের সাথে কথা বুঝে বলো ${name}`,
      `এখনো সময় আছে, সিয়াম বসের কাছে ক্ষমা চেয়ে নাও ${name}`
    ];

    messages.forEach((msg, i) => {
      setTimeout(() => {
        api.sendMessage({ body: msg, mentions: tag }, event.threadID);
      }, 1800 * i);
    });
  }
};
