module.exports = {
  config: {
    name: "ow",
    version: "1.6-wp",
    role: 0,
    author: "siyam",
    description: "Mention kore target set/off kore infinity ok mode",
    category: "fun"
  },

  onStart: async function ({ event, args, message, threadsData }) {
    if (event.isGroup === false) {
      return message.reply("Ei command sudhu group-e kaj kore!");
    }

    const mentionKeys = Object.keys(event.mentions || {});
    if (mentionKeys.length === 0) {
      return message.reply("__\\👾সিয়াম বস");
    }

    const targetId = String(mentionKeys[0]);
    const targetName = event.mentions[targetId] || "Target";
    const data = (await threadsData.get(event.threadID, "data.okTargets", {})) || {};

    const rawText = String(event.body || "").toLowerCase();
    const firstArg = String(args[0] || "").replace(/[^\w]/g, "").toLowerCase();
    const isOffCommand = firstArg === "off" || /\bow\s+off\b/i.test(rawText);

    if (isOffCommand) {
      if (data[targetId]) {
        delete data[targetId];
        await threadsData.set(event.threadID, data, "data.okTargets");
        return message.reply(` 𝗢͟𝗙͟͠𝗙 🏴 ${targetName}`);
      }
      return message.reply(`${targetName} er jonno ok mode on chilo na 🤔`);
    }

    data[targetId] = true;
    await threadsData.set(event.threadID, data, "data.okTargets");
    return message.reply(`𝗟𝗢𝗔𝗗𝗜𝗡𝗚 . . . ...\n ${targetName} in this group ❗🏴`);
  },

  onChat: async function ({ event, message, threadsData }) {
    if (event.isGroup === false) return;
    if (event.fromMe) return;

    const senderId = String(event.senderID || "");
    if (!senderId) return;

    const data = (await threadsData.get(event.threadID, "data.okTargets", {})) || {};
    if (!data || !data[senderId]) return;

    const name = event.senderName || "🩷";
    const okLines = [
      `🐰♡︎𝗕𝗲✨🍥𝗠𝗶𝗻𝗲-!<😻🍭!🧚‍♀️𝗜🐼-𝗪𝗶𝗹𝗹✨🍒𝗸𝗲𝗲𝗽😽𝘆𝗼𝘂-🧸💜-𝗙𝗼𝗿𝗲𝘃𝗲𝗿🌈🍒 ${name}`,
      `𝗟𝗶𝗳𝗲 𝗶𝘀 𝗯𝗲𝗮𝘂𝘁𝗶𝗳𝘂𝗹 𝗶𝗳 𝘆𝗼𝘂 𝗗𝗼𝗻𝘁 𝗙𝗮𝗹𝗹 𝗶𝗻 𝗟𝗼𝘃𝗲 ♡︎_জীবন সুন্দর যদি কারো মায়ায় না পড়ো - ${name}`,
      `একটা তুমি থাকলে নিজেকে ☺️বদলে ফেলতাম༅༊✾︵☺️🤍${name}`,
      ` 🥺💫🌧️\n\n\n\n\n oiiiiiii ${name}`
    ];

    const randomLine = okLines[Math.floor(Math.random() * okLines.length)];
    return message.reply(randomLine);
  }
};
