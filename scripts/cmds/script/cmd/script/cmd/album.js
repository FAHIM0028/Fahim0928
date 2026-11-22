const axios = require("axios");
const path = require("path");
const fs = require("fs");

const baseApiUrl = async () => {
  const base = await axios.get(
    "https://raw.githubusercontent.com/Mostakim0978/D1PT0/refs/heads/main/baseApiUrl.json"
  );
  return base.data.api;
};

module.exports = {
  config: {
    name: "album",
    version: "1.0.0-wp",
    role: 0,
    author: "Dipto",
    description: "Displays album options for selection.",
    category: "Media",
    countDown: 5,
    guide: {
      en: "{pn} or {pn} 2 or {pn} list / listall"
    }
  },

  onStart: async function ({ api, event, args }) {
    if (!args[0]) {
      api.setMessageReaction("😘", event.messageID, () => {}, true);
      const albumOptions = [
        "𝗙𝘂𝗻𝗻𝘆 𝘃𝗶𝗱𝗲𝗼",
        "𝗜𝘀𝗹𝗮𝗺𝗶𝗰 𝘃𝗶𝗱𝗲𝗼",
        "𝗦𝗮𝗱 𝘃𝗶𝗱𝗲𝗼",
        "𝗔𝗻𝗶𝗺𝗲 𝘃𝗶𝗱𝗲𝗼",
        "𝗖𝗮𝗿𝘁𝗼𝗼𝗻 𝘃𝗶𝗱𝗲𝗼",
        "𝗟𝗼𝗙𝗶 𝗩𝗶𝗱𝗲𝗼",
        "𝗛𝗼𝗿𝗻𝘆 𝘃𝗶𝗱𝗲𝗼",
        "𝗖𝗼𝘂𝗽𝗹𝗲 𝗩𝗶𝗱𝗲𝗼",
        "𝗙𝗹𝗼𝘄𝗲𝗿 𝗩𝗶𝗱𝗲𝗼",
        "𝗥𝗮𝗻𝗱𝗼𝗺 𝗣𝗵𝗼𝘁𝗼"
      ];
      const text =
        "❤️‍🩹 𝗖𝗵𝗼𝗼𝘀𝗲 𝗮𝗻 𝗼𝗽𝘁𝗶𝗼𝗻𝘀 𝗕𝗮𝗯𝘆 <💝\n" +
        "✿━━━━━━━━━━━━━━━━━━━━━━━✿\n" +
        albumOptions.map((option, index) => `${index + 1}. ${option} 🐤`).join("\n") +
        "\n✿━━━━━━━━━━━━━━━━━━━━━━━✿";

      return api.sendMessage(
        text,
        event.threadID,
        (error, info) => {
          if (info?.messageID && global.GoatBot?.onReply) {
            global.GoatBot.onReply.set(info.messageID, {
              commandName: module.exports.config.name,
              type: "reply",
              messageID: info.messageID,
              author: event.senderID,
              link: albumOptions
            });
          }
        },
        event.messageID
      );
    }

    if (args[0] === "2") {
      api.setMessageReaction("😘", event.messageID, () => {}, true);
      const albumOptions = [
        "𝗔𝗲𝘀𝘁𝗵𝗲𝘁𝗶𝗰 𝗩𝗶𝗱𝗲𝗼",
        "𝗦𝗶𝗴𝗺𝗮 𝗥𝘂𝗹𝗲",
        "𝗟𝘆𝗿𝗶𝗰𝘀 𝗩𝗶𝗱𝗲𝗼",
        "𝗖𝗮𝘁 𝗩𝗶𝗱𝗲𝗼",
        "18+ 𝘃𝗶𝗱𝗲𝗼",
        "𝗙𝗿𝗲𝗲 𝗙𝗶𝗿𝗲 𝘃𝗶𝗱𝗲𝗼",
        "𝗙𝗼𝗼𝘁𝗕𝗮𝗹𝗹 𝘃𝗶𝗱𝗲𝗼",
        "𝗚𝗶𝗿𝗹 𝘃𝗶𝗱𝗲𝗼",
        "𝗙𝗿𝗶𝗲𝗻𝗱𝘀 𝗩𝗶𝗱𝗲𝗼"
      ];
      const text =
        "❤️‍🩹 𝗖𝗵𝗼𝗼𝘀𝗲 𝗮𝗻 𝗼𝗽𝘁𝗶𝗼𝗻𝘀 𝗕𝗮𝗯𝘆 <💝\n" +
        "✿━━━━━━━━━━━━━━━━━━━━━━━✿\n" +
        albumOptions.map((option, index) => `${index + 11}. ${option} 🐤`).join("\n") +
        "\n✿━━━━━━━━━━━━━━━━━━━━━━━✿";

      return api.sendMessage(
        text,
        event.threadID,
        (error, info) => {
          if (info?.messageID && global.GoatBot?.onReply) {
            global.GoatBot.onReply.set(info.messageID, {
              commandName: module.exports.config.name,
              type: "reply",
              messageID: info.messageID,
              author: event.senderID,
              link: albumOptions
            });
          }
        },
        event.messageID
      );
    }

    if (args[0] === "list") {
      try {
        const res = await axios.get(`${await baseApiUrl()}/album?list=dipto`);
        const data = String(res.data?.data || "");
        const nums = data.match(/\d+/g) || [];
        const videoCount = nums.reduce((acc, num) => acc + parseInt(num, 10), 0);
        return api.sendMessage(`𝘁𝗼𝘁𝗮𝗹 𝘃𝗶𝗱𝗲𝗼 𝗰𝗼𝘂𝗻𝘁: ${videoCount}`, event.threadID, event.messageID);
      } catch (error) {
        return api.sendMessage(`${error.message}`, event.threadID, event.messageID);
      }
    }

    if (args[0].toLowerCase() === "listall") {
      try {
        const lRes = await axios.get(`${await baseApiUrl()}/album?list=dipto`);
        const data = String(lRes.data?.data || "");
        const nums = data.match(/\d+/g) || [];
        const videoCount = nums.reduce((acc, num) => acc + parseInt(num, 10), 0);
        return api.sendMessage(
          `🖤 𝗧𝗼𝘁𝗮𝗹 𝘃𝗶𝗱𝗲𝗼 𝗮𝘃𝗮𝗶𝗹𝗮𝗯𝗹𝗲 𝗶𝗻 𝗮𝗹𝗯𝘂𝗺 🩵\n\n${data}\n\n𝘁𝗼𝘁𝗮𝗹 𝘃𝗶𝗱𝗲𝗼 𝗰𝗼𝘂𝗻𝘁: ${videoCount}`,
          event.threadID,
          event.messageID
        );
      } catch (error) {
        return api.sendMessage(`${error.message}`, event.threadID, event.messageID);
      }
    }
  },

  onReply: async function ({ api, event, Reply }) {
    if (Reply?.messageID) {
      api.unsendMessage(Reply.messageID);
    }
    const replyNum = parseInt(event.body, 10);
    if (isNaN(replyNum)) {
      return api.sendMessage("🔰 | Please reply with a number (e.g. 1 - 19)", event.threadID, event.messageID);
    }

    const map = {
      1: { q: "funny", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗙𝘂𝗻𝗻𝘆 𝘃𝗶𝗱𝗲𝗼 <🤣" },
      2: { q: "islamic", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗜𝘀𝗹𝗮𝗺𝗶𝗰 𝘃𝗶𝗱𝗲𝗼 <😇" },
      3: { q: "sad", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗦𝗮𝗱 𝘃𝗶𝗱𝗲𝗼 <🥺" },
      4: { q: "anime", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗮𝗻𝗶𝗺 𝘃𝗶𝗱𝗲𝗼 <😘" },
      5: { q: "video", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗖𝗮𝗿𝘁𝗼𝗼𝗻 𝘃𝗶𝗱𝗲𝗼 <😇" },
      6: { q: "lofi", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗟𝗼𝗳𝗶 𝘃𝗶𝗱𝗲𝗼 <😇" },
      7: { q: "horny", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗛𝗼𝗿𝗻𝘆 𝘃𝗶𝗱𝗲𝗼 <🥵" },
      8: { q: "love", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗟𝗼𝘃𝗲 𝘃𝗶𝗱𝗲𝗼 <😍" },
      9: { q: "baby", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗖𝘂𝘁𝗲 𝗕𝗮𝗯𝘆 𝘃𝗶𝗱𝗲𝗼 <🧑‍🍼" },
      10: { q: "photo", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗥𝗮𝗻𝗱𝗼𝗺 𝗣𝗵𝗼𝘁𝗼 <😙" },
      11: { q: "aesthetic", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗔𝗲𝘀𝘁𝗵𝗲𝘁𝗶𝗰 𝗩𝗶𝗱𝗲𝗼 <😙" },
      12: { q: "sigma", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗦𝗶𝗴𝗺𝗮 𝘃𝗶𝗱𝗲𝗼 <🐤" },
      13: { q: "lyrics", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗟𝘆𝗿𝗶𝗰𝘀 𝘃𝗶𝗱𝗲𝗼 <🥰" },
      14: { q: "cat", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗖𝗮𝘁 𝗩𝗶𝗱𝗲𝗼 <😙" },
      15: { q: "sex", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗦𝗲𝘅 𝘃𝗶𝗱𝗲𝗼 <😙" },
      16: { q: "ff", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗙𝗿𝗲𝗲 𝗙𝗶𝗿𝗲 𝗩𝗶𝗱𝗲𝗼 <😙" },
      17: { q: "football", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗙𝗼𝗼𝘁𝗯𝗮𝗹𝗹 𝘃𝗶𝗱𝗲𝗼<😙" },
      18: { q: "girl", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗚𝗶𝗿𝗹 𝘃𝗶𝗱𝗲𝗼<😙" },
      19: { q: "friend", cp: "𝗡𝗮𝘄 𝗕𝗮𝗯𝘆 𝗙𝗿𝗶𝗲𝗻𝗱𝘀 𝘃𝗶𝗱𝗲𝗼<😙" }
    };

    const selected = map[replyNum];
    if (!selected) return;

    try {
      const res = await axios.get(`${await baseApiUrl()}/album?type=${selected.q}`);
      const imgUrl = res.data?.data;
      if (!imgUrl) {
        return api.sendMessage("Media URL not found.", event.threadID, event.messageID);
      }

      const assetsDir = path.join(__dirname, "assets");
      if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

      const imgRes = await axios.get(imgUrl, {
        responseType: "arraybuffer",
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      const filename = path.join(assetsDir, `dipto_${Date.now()}.mp4`);
      fs.writeFileSync(filename, Buffer.from(imgRes.data));

      return api.sendMessage(
        {
          body: `${selected.cp}\n\n𝗗𝗼𝘄𝗻𝗹𝗼𝗮𝗱 𝗨𝗿𝗹: ${imgUrl}`,
          attachment: filename
        },
        event.threadID,
        () => {
          if (fs.existsSync(filename)) fs.unlinkSync(filename);
        },
        event.messageID
      );
    } catch (error) {
      return api.sendMessage("An error occurred while fetching the media.", event.threadID, event.messageID);
    }
  }
};
