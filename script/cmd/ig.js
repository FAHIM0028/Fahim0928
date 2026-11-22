const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

module.exports = {
  config: {
    name: "ig",
    version: "1.3-wp",
    author: "siyam22",
    countDown: 5,
    role: 0,
    shortDescription: "Random Caption + video",
    longDescription: "Sends a random styled quote with a random mp4",
    category: "fun",
    usePrefix: false
  },

  onStart: async function ({ api, event }) {
    return sendQuoteWithVideo(api, event);
  },

  onChat: async function ({ api, event }) {
    const body = (event.body || "").toLowerCase().trim();
    if (body === "?") {
      return sendQuoteWithVideo(api, event);
    }
  }
};

function getRandomQuote() {
  const quotes = [
    "== 「𝗣𝗿𝗲𝗳𝗶𝘅 𝐄𝐯𝐞𝐧𝐭」 ===❕✨💫\n--❖🅂🄴🅈🄰🄼-🄱🄾🅃(✷‿✷)\n\n__🖤🦋দিন শেষে সূর্যটাও বুঝিয়ে দেয় সময় শেষ হলে স্থাঁন পরিবর্তন হয়..!!🥰💫\n\n༊_۵༎-𝐂-𝐄-𝐎🩷⃝✨[𝐒𝐄𝐘𝐀𝐌]🌼",
    "=== 「𝗣𝗿𝗲𝗳𝗶𝘅 𝐄𝐯𝐞𝐧𝐭」 ===❕✨💫\n--❖🅂🄴🅈🄰🄼-🄱🄾🅃(✷‿✷)\n\n—সব অনুভূতি হয়না প্রকাশিত। 🙂 ❤︎ —থাক না কিছুটা ব্যক্তিগত-:)🦋🥺\n\n༊_۵༎-𝐂-𝐄-𝐎🩷⃝✨[𝐒𝐄𝐘𝐀𝐌]🌼",
    "=== 「𝗣𝗿𝗲𝗳𝗶𝘅 𝐄𝐯𝐞𝐧𝐭」 ===❕✨💫\n--❖🅂🄴🅈🄰🄼-🄱🄾🅃(✷‿✷)\n\n- 🦋“যার ভাবনা যত সুন্দর; সে মানুষ হিসেবে তত বেশী সুন্দর”😻🌼💚\n\n༊_۵༎-𝐂-𝐄-𝐎🩷⃝✨[𝐒𝐄𝐘𝐀𝐌]🌼"
  ];
  return quotes[Math.floor(Math.random() * quotes.length)];
}

function getRandomVideoURL() {
  const video = [
    "https://i.imgur.com/xFrXAvd.mp4",
    "https://i.imgur.com/2gsrdtE.mp4",
    "https://i.imgur.com/bBE4sie.mp4",
    "https://i.imgur.com/q3rs9Kt.mp4",
    "https://i.imgur.com/aTgKzEy.mp4",
    "https://i.imgur.com/8azruKH.mp4",
    "https://i.imgur.com/S5UOlqE.mp4",
    "https://i.imgur.com/upza1DI.mp4",
    "https://i.imgur.com/HicZwwA.mp4"
  ];
  return video[Math.floor(Math.random() * video.length)];
}

async function sendQuoteWithVideo(api, event) {
  const quote = getRandomQuote();
  const videoUrl = getRandomVideoURL();
  const cacheDir = path.join(__dirname, "cache");
  const vidPath = path.join(cacheDir, `start_mp4_${Date.now()}.mp4`);

  fs.ensureDirSync(cacheDir);

  const res = await axios.get(videoUrl, {
    responseType: "arraybuffer",
    headers: { "User-Agent": "Mozilla/5.0" }
  });
  fs.writeFileSync(vidPath, Buffer.from(res.data));

  return api.sendMessage(
    {
      body: quote,
      attachment: vidPath
    },
    event.threadID,
    () => {
      if (fs.existsSync(vidPath)) fs.unlinkSync(vidPath);
    }
  );
}
