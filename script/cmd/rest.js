const fs = require("fs-extra");
const path = require("path");

module.exports = {
  config: {
    name: "rest",
    version: "1.1-wp",
    author: "NTKhang",
    countDown: 5,
    role: 2,
    description: {
      en: "Restart bot",
      bn: "বট রিস্টার্ট করুন"
    },
    category: "Owner"
  },

  onLoad: function ({ api }) {
    const tmpFolder = path.join(__dirname, "tmp");
    if (!fs.existsSync(tmpFolder)) fs.mkdirSync(tmpFolder, { recursive: true });

    const pathFile = path.join(tmpFolder, "restart.txt");
    if (fs.existsSync(pathFile)) {
      const [tid, time] = fs.readFileSync(pathFile, "utf-8").split(" ");
      api.sendMessage(
        "🖤🚩 | 🔔𝗕𝗼𝘁 𝘂𝗽𝘁𝗶𝗺𝗲❗🏴\n⏰ | Time: " + ((Date.now() - Number(time)) / 1000).toFixed(1) + "s",
        tid
      );
      fs.unlinkSync(pathFile);
    }
  },

  onStart: async function ({ message, event }) {
    const tmpFolder = path.join(__dirname, "tmp");
    if (!fs.existsSync(tmpFolder)) fs.mkdirSync(tmpFolder, { recursive: true });

    const pathFile = path.join(tmpFolder, "restart.txt");
    fs.writeFileSync(pathFile, `${event.threadID} ${Date.now()}`);
    await message.reply("🔄 - 𝗥𝗲𝘀𝘁𝗮𝗿𝘁𝗶𝗻𝗴❗....................\n👀🍫");
    process.exit(2);
  },

  onChat: async function ({ event, message }) {
    if ((event.body || "").toLowerCase().trim() === "rest") {
      return this.onStart({ message, event });
    }
  }
};
