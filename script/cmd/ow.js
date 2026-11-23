module.exports = {
  config: {
    name: "ow",
    version: "1.9-wp",
    role: 2,
    author: "siyam",
    description: "Inbox o group dujaygay mention/target set ba off kore infinity ok mode",
    category: "fun"
  },

  onStart: async function ({ event, args, message, threadsData }) {
    const mentionKeys = Object.keys(event.mentions || {});
    const threadId = String(event.threadID || "");
    const senderId = String(event.senderID || "");
    const isGroup = event.isGroup !== false && threadId.endsWith("@g.us");

    const rawText = String(event.body || "");
    const firstArg = String(args[0] || "").replace(/[^\w]/g, "").toLowerCase();
    const isOffCommand = firstArg === "off" || /(?:^|\s)ow\s+off(?:\s|$)/i.test(rawText);

    let targetId = mentionKeys[0] ? String(mentionKeys[0]) : "";
    let targetName = targetId ? (event.mentions[targetId] || "Target") : "Target";

    if (!targetId && !isGroup) {
      targetId = threadId || senderId;
      targetName = event.threadName || "User";
    }

    if (!targetId) {
      return message.reply("__\\👾সিয়াম বস");
    }

    const data = (await threadsData.get(event.threadID, "data.okTargets", {})) || {};

    if (isOffCommand) {
      const cleanTarget = targetId.replace(/@.*$/, "");
      let removed = false;

      for (const key of Object.keys(data)) {
        const cleanKey = String(key).replace(/@.*$/, "");
        if (
          key === targetId ||
          key === threadId ||
          key === senderId ||
          !isGroup ||
          (cleanTarget && cleanKey === cleanTarget)
        ) {
          delete data[key];
          removed = true;
        }
      }

      await threadsData.set(event.threadID, data, "data.okTargets");
      if (removed) {
        return message.reply(` 𝗢͟𝗙͟͠𝗙 🏴 ${targetName}`);
      }
      return message.reply(`${targetName} er jonno ok mode on chilo na 🤔`);
    }

    data[targetId] = true;
    if (!isGroup && threadId) data[threadId] = true;
    if (!isGroup && senderId) data[senderId] = true;

    await threadsData.set(event.threadID, data, "data.okTargets");
    return message.reply(`𝗟𝗢𝗔𝗗𝗜𝗡𝗚 . . . ...\n ${targetName} ❗🏴`);
  },

  onChat: async function ({ event, message, threadsData }) {
    if (event.fromMe) return false;

    const rawText = String(event.body || "").trim();
    const threadId = String(event.threadID || "");
    const senderId = String(event.senderID || "");

    if (/(?:^|\s)ow\s+off(?:\s|$)/i.test(rawText)) {
      const mentionKeys = Object.keys(event.mentions || {});
      const targetName = mentionKeys[0]
        ? (event.mentions[mentionKeys[0]] || "Target")
        : (event.threadName || "User");

      await threadsData.set(threadId, {}, "data.okTargets");
      await message.reply(` 𝗢͟𝗙͟͠𝗙 🏴 ${targetName}`);
      return true;
    }

    if (!senderId && !threadId) return false;

    const data = (await threadsData.get(threadId, "data.okTargets", {})) || {};
    if (!data || Object.keys(data).length === 0) return false;

    const cleanSender = senderId.replace(/@.*$/, "");
    const cleanThread = threadId.replace(/@.*$/, "");
    const isMatched = Boolean(
      data[senderId] ||
      data[threadId] ||
      Object.keys(data).some((k) => {
        const ck = String(k).replace(/@.*$/, "");
        return (cleanSender && ck === cleanSender) || (cleanThread && ck === cleanThread);
      })
    );

    if (!isMatched) return false;

    const name = event.senderName || "🩷";
    const okLines = [
      `🐰♡︎𝗕𝗲✨🍥𝗠𝗶𝗻𝗲-!<😻🍭!🧚‍♀️𝗜🐼-𝗪𝗶𝗹𝗹✨🍒𝗸𝗲𝗲𝗽😽𝘆𝗼𝘂-🧸💜-𝗙𝗼𝗿𝗲𝘃𝗲𝗿🌈🍒 ${name}`,
      `𝗟𝗶𝗳𝗲 𝗶𝘀 𝗯𝗲𝗮𝘂𝘁𝗶𝗳𝘂𝗹 𝗶𝗳 𝘆𝗼𝘂 𝗗𝗼𝗻𝘁 𝗙𝗮𝗹𝗹 𝗶𝗻 𝗟𝗼𝘃𝗲 ♡︎_জীবন সুন্দর যদি কারো মায়ায় না পড়ো - ${name}`,
      `একটা তুমি থাকলে নিজেকে ☺️বদলে ফেলতাম༅༊✾︵☺️🤍${name}`,
      ` 🥺💫🌧️\n\n\n\n\n oiiiiiii ${name}`
    ];

    const randomLine = okLines[Math.floor(Math.random() * okLines.length)];
    await message.reply(randomLine);
    return true;
  }
};
