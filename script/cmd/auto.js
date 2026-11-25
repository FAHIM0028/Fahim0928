"use strict";

const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");
const moment = require("moment-timezone");

const CACHE_DIR = path.join(process.cwd(), "cache", "autotime_videos");
const DATA_DIR = path.join(process.cwd(), "cache", "autotime_data");
const EXCLUDED_FILE = path.join(DATA_DIR, "excluded_targets.json");
const SETTING_REPLIES_FILE = path.join(DATA_DIR, "setting_messages.json");
const SENT_SLOTS_FILE = path.join(DATA_DIR, "sent_slots.json");

fs.ensureDirSync(CACHE_DIR);
fs.ensureDirSync(DATA_DIR);

const legacyBrokenCache = path.join(CACHE_DIR, "aHR0cHM6Ly9maWxlcy5jYXRi.mp4");
if (fs.existsSync(legacyBrokenCache)) {
  try {
    fs.unlinkSync(legacyBrokenCache);
  } catch (_) {}
}

function loadExcludedTargets() {
  try {
    if (fs.existsSync(EXCLUDED_FILE)) {
      const arr = JSON.parse(fs.readFileSync(EXCLUDED_FILE, "utf8"));
      if (Array.isArray(arr)) return new Set(arr.map(String));
    }
  } catch (_) {}
  return new Set();
}

function saveExcludedTargets(setObj) {
  try {
    fs.writeFileSync(EXCLUDED_FILE, JSON.stringify([...setObj], null, 2));
  } catch (_) {}
}

function loadSettingMessages() {
  try {
    if (fs.existsSync(SETTING_REPLIES_FILE)) {
      const obj = JSON.parse(fs.readFileSync(SETTING_REPLIES_FILE, "utf8"));
      if (obj && typeof obj === "object") return obj;
    }
  } catch (_) {}
  return {};
}

function saveSettingMessages(obj) {
  try {
    fs.writeFileSync(SETTING_REPLIES_FILE, JSON.stringify(obj, null, 2));
  } catch (_) {}
}

function loadSentSlots() {
  try {
    if (fs.existsSync(SENT_SLOTS_FILE)) {
      const obj = JSON.parse(fs.readFileSync(SENT_SLOTS_FILE, "utf8"));
      if (obj && typeof obj === "object") return obj;
    }
  } catch (_) {}
  return {};
}

function saveSentSlots(obj) {
  try {
    const keys = Object.keys(obj);
    if (keys.length > 60) {
      for (const oldKey of keys.slice(0, keys.length - 60)) {
        delete obj[oldKey];
      }
    }
    fs.writeFileSync(SENT_SLOTS_FILE, JSON.stringify(obj, null, 2));
  } catch (_) {}
}

let excludedTargets = loadExcludedTargets();
let settingReplyMap = loadSettingMessages();
let sentSlotHistory = loadSentSlots();

function formatExtraDesign(timeLabel, bodyText) {
  return (
    `༆-✿「সময় ${timeLabel}」༊࿐•🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«— 💫(✷‿✷)°🐹\n` +
    `╭•┄┅════❁🌺❁════┅┄•╮\n\n` +
    `✢━━━━━━━━━━━━━━━✢\n` +
    `${bodyText}\n\n` +
    `╰•┄┅════❁🌺❁════┅┄•╯\n\n` +
    ` 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n` +
    `╭────────────♡\n` +
    `   彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝙈`
  );
}

const EXTRA_HALF_HOUR_MESSAGES = {
  "09:30 AM": {
    message: formatExtraDesign(
      "9:30 AM",
      "আমার বস সিয়ামের আজ মন ভালো নাই 🫠- বস ঘুরতে গেছে এই মুহূর্তে 🖤😊"
    ),
    attachmentURL: ""
  },
  "10:30 AM": {
    message: formatExtraDesign(
      "10:30 AM",
      "যে পুরুষ যত বেশি ধ্বংশ তা হাঁসি তত বেশি সুন্দর - ( ইবনা-🫠)"
    ),
    attachmentURL: ""
  },
  "11:30 AM": {
    message: formatExtraDesign(
      "11:30 AM",
      "আজ আমার বস ঘুমাচ্ছে কেউ বিরক্ত করিস না 😤😤 তাহলে মেরে ফাটিয়ে ফেলবো একদম আমি সেই জাফর ইকবাল 👀💤"
    ),
    attachmentURL: ""
  },
  "12:30 PM": {
    message: formatExtraDesign(
      "12:30 PM",
      "মেয়ে মানুষের জন্য সিয়াম বসের ইনবক্স চিরতরে নিষিদ্ধ কোন মেয়ে মানুষ আমার বস সিয়াম ভাইয়ের সাথে যোগাযোগ করার একদম চেষ্টা করবেন না সে একদম মেয়েদের রিপ্লাই করে না তারপরও যদি কেউ চেষ্টা করি মেরে কিন্তু একদম ফাটিয়ে ফেলবো😤🙀☠️🤎"
    ),
    attachmentURL: ""
  },
  "01:30 PM": {
    message: formatExtraDesign(
      "1:30 PM",
      "আল্লাহ ছাড়া কোন মাবুদ নাই \nلآ اِلَهَ اِلّا اللّهُ مُحَمَّدٌ رَسُوُل اللّهِ (ﷺ) \n লা-ইলাহা ইল্লাল্লাহু মুহাম্মাদুর রাসূলুল্লাহ (ﷺ) \n\nঅর্থ: আল্লাহ এক আর কোন মাবুদ নেই। হযরত মুহাম্মদ (ﷺ) আল্লাহর প্রেরিত রাসূল।🤎"
    ),
    attachmentURL: ""
  }
};

const MESSAGES_BY_MINUTE = {
  "12:00 AM": {
    message:
      "༆-✿「সময় 12:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«— 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____এক আকাশ ভালোবাসা এক মুঠো স্বপ্ন  আর এক জীবনের গল্প—সবই তোমার সাথে🌸🤍\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝙈",
    attachmentURL: ""
  },
  "01:00 AM": {
    message:
      "༆-✿「সময় 1:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____ヅ ♡︎❥一༊❝ভয় নেই প্রিয় আমার গল্পে তুমি কোনদিন অপ্রিয় হবে না-\n╭────────────♡彡🫶 T?🥰\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 - 𝙎𝙀𝙔𝘼𝙈👀🌻\n___________________.",
    attachmentURL: "https://files.catbox.moe/johb76.mp4"
  },
  "02:00 AM": {
    message:
      "༆-✿「সময় 2:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 ︵🌻🖤༉- কারো বিরক্তের কারণ হওয়ার চেয়ে🙃একাকীত্বে হারিয়ে যাওয়া অনেক ভালো !ღ༎🙂🙂\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n\n╰•┄┅════❁🌺❁════┅┄•╯\n╭────────────♡彡\n╰➤😻🍭😽",
    attachmentURL: "https://files.catbox.moe/4r33da.mp4"
  },
  "03:00 AM": {
    message:
      "༆-✿「সময় 3:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢ \n╭────────────♡彡_____✵♡︎___কি হবে  এত  মানুষের প্রিয় হয়ে__🦋🌻__যদি আল্লাহ  প্রিয় না হতে পারি__🙂🦋_____✵♡︎\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝙈👀💫\n\n______________________________",
    attachmentURL: "https://files.catbox.moe/813e6d.mp4"
  },
  "04:00 AM": {
    message:
      "༆-✿「সময় 4:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____🌸💚–সম্পর্কের নাম যাই হোক না কেন–💙🌼.🖤🥀মন খারাপের সময় যে /পাশে থাকে🌺🌼🌺💞সেই প্রিয়  মানুষ ❥━➸➽❥🖤\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n_________________________",
    attachmentURL: "https://files.catbox.moe/johb76.mp4"
  },
  "05:00 AM": {
    message:
      "༆-✿「সময় 5:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•  💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____倫—•♡︎ সাইকোলজি বলে আপনি যখন কারো কথা মন থেকে ভাবেন পৃথিবীর অন্য প্রান্তে বসে সেই মানুষটা ও আপনার কথাই ভাবে🥺✨🎀\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/wjva2a.mp4"
  },
  "06:00 AM": {
    message:
      "༆-✿「সময় 6:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____𝄟✮⃝😅 যদি এক তরফা হতো তাহলে এক কথা ছিলো⎯⃝🥲❥ 𝄟✮͢⃟🙂≛⃝কিন্তু ভালো বাসি কথাটা সেও বলে ছিলো 𝄟✮⃝😅❤️‍🩹╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/g6nu2e.mp4"
  },
  "07:00 AM": {
    message:
      "༆-✿「সময় 7:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____⎯͢⎯⃝💙•—তার চোখে আমিও সুন্দর ছিলাম😊✨•|•যখন আমি তার প্রয়োজন ছিলাম👉💔👌⎯͢⎯⃝💙╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀\n______________________________",
    attachmentURL: "https://files.catbox.moe/ipe48w.mp4"
  },
  "08:00 AM": {
    message:
      "༆-✿「সময় 8:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____𒁍๛⃝ভা্ঁগ্য্ঁ ➤⃚፝͜͡❥̈́͜͡⃝টা্ঁও্ঁ এ্ঁক্ঁদি্ঁন্ঁ ক্লা্ঁন্ত্ঁ হ্ঁয়ে্ঁ 🌺ব্ঁল্ঁবে্ঁ যা্ঁ তো্ঁকে্ঁ‣᭄মু্ঁক্তি্ঁ⎯͢⁹¹⁸ ⸙দি্ঁলা্ঁম্ঁ😞😅╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/yx4yt0.mp4"
  },
  "09:00 AM": {
    message:
      "༆-✿「সময় 9:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 _____⎯͢⎯⃝♡ভালোবাসা কোন বিলাসিতা বা শখ নয় ভালোবাসা হচ্ছে একটা মানুষের  প্রতি নিঃস্বার্থ অনুভূতি🩷⃝✿࿐╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/m4kr62.mp4"
  },
  "10:00 AM": {
    message:
      "༆-✿「সময় 10:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•  💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____এক আকাশ ভালোবাসা এক মুঠো স্বপ্ন  আর এক জীবনের গল্প—সবই তোমার সাথে🌸🤍╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/nz2jz8.mp4"
  },
  "11:00 AM": {
    message:
      "༆-✿「সময় 11:00AM」༊  •—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 _____ヅ ♡︎❥一༊❝ভয় নেই প্রিয় আমার গল্পে তুমি কোনদিন অপ্রিয় হবে না-╭────────────♡彡 🫶 S=? Who nai🥰╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/s2hnpk.mp4"
  },
  "12:00 PM": {
    message:
      "༆-✿「সময় 12:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____👀🩵🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂কেউ প্রেম করতে চাইলে 𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নাম ঠিকানা😇🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂এক কপি ছবি 😊🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নিয়ে inbox করুন😜🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞🥀🍂অফার টি সীমিত🤭🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂সময়ের জন্য😒🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🐸😆🐸😆🐸🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/1tjexq.mp4"
  },
  "01:00 PM": {
    message:
      "༆-✿「সময় 01:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 _____👀🩵আজান দিচ্ছে 🫶🥰সবাই নামাজের জন্য তৈরি হোও😽💝  \n╭────────────♡\n彡\n✢━━━━━━━━━━━━━━━✢\nনামাজ বেহেশতের চাবি 🌈☺️\n✢━━━━━━━━━━━━━━━✢\nনামাজ বাদ দিও না বন্ধু 🫶😽        \n╭────────────♡\n彡এপারের চেয়ে ওপারের জীবন সুন্দর♡彡        \n╭────────────♡彡🫶😽 \n\n╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________ ",
    attachmentURL: "https://files.catbox.moe/wi3pyd.mp4"
  },
  "02:00 PM": {
    message:
      "༆-✿「সময় 2:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____তুমি আমায় যতটা ভালোবাসো 🌈   ╭────────────♡彡আমি বিনা প্রকাশেই তোমায় তার থেকেও   ╭────────────♡彡 বেশি ভালোবাসি ❤️🌈🩵👀\n\n╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/rypdtm.mp4"
  },
  "03:00 PM": {
    message:
      "༆-✿「সময় 3:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____倫—•♡︎ সাইকোলজি বলে আপনি যখন কারো কথা মন থেকে ভাবেন পৃথিবীর অন্য প্রান্তে বসে সেই মানুষটা ও আপনার কথাই ভাবে🥺✨🎀\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/jsb1qj.mp4"
  },
  "04:00 PM": {
    message:
      "༆-✿「সময় 4:00 PM」༊࿐ •—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_________🌺সম্মান🤫_____🤗ভালোবাসা🌺______🌺বিশ্বাস🙄_____💚🌺এগুলো সহজে কাউকে দেওয়া ঠিক নয়😒😥কারণ সবাই এগুলোর মূল্য দিতে পারে না🌺💚____💚\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/johb76.mp4"
  },
  "05:00 PM": {
    message:
      "༆-✿「সময় 5:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____𝄟✮⃝😅 যদি এক তরফা হতো তাহলে এক কথা ছিলো⎯⃝🥲❥ 𝄟✮͢⃟🙂≛⃝কিন্তু ভালো বাসি কথাটা সেও বলে ছিলো 𝄟✮⃝😅❤️‍🩹╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/coa4cg.mp4"
  },
  "06:00 PM": {
    message:
      "༆-✿「সময় 6:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n ✢━━━━━━━━━━━━━━━✢✢\n সিয়াম বস এখন ঘুমায় 😻🍭!🧚‍♀️ আর আমি পাহারা দিয়✢🧸🐰✢ ✢ ✢ ✢ 😻🍭!🧚‍♀️𝗜- তোরা তো  ঘুমাবি না কারন তোরা -কঠিন হাস্যকরভাবে ছ্যাঁকা খাওয়া পাবলিক 🧸\n ✢━━━━━━━━━━━━━━━✢\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡\n彡 ╰➤😻🍭𝐂 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌𓆪🍥🧸",
    attachmentURL: "https://files.catbox.moe/6rhf4i.mp4"
  },
  "07:00 PM": {
    message:
      "༆-✿「সময় 7:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡╰➤\n🌈💫n𝗟𝗶𝗳𝗲 𝗶𝘀 𝗯𝗲𝗮𝘂𝘁𝗶𝗳𝘂𝗹 𝗶𝗳 𝘆𝗼𝘂 𝗗𝗼𝗻𝘁 𝗙𝗮𝗹𝗹 𝗶𝗻𝗟𝗼𝘃𝗲 ♡︎_জীবন সুন্দর যদি কারো মায়ায় না পড়ো -🙂🌈💝\n✢━━━━━━━━━━━━━━━✢\n\n╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡\n彡 ╰➤😻🍭𝐂 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌𓆪🍥🧸",
    attachmentURL: "https://files.catbox.moe/6h5go8.mp4"
  },
  "08:00 PM": {
    message:
      "༆-✿「সময় 8:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n✢━━━━━━━━━━━━━━━✢\n🧸𝙈𝙮 𝘿𝙧𝙚𝙖𝙢𝙨 𝘿𝙤 𝙣𝙤𝙩 𝘾𝙤𝙢𝙚🌸     𝙩𝙧𝙪𝙚 𝙡𝙣 𝙡𝙢𝙖𝙜𝙞𝙣𝙖𝙩𝙞𝙤𝙣__🌼❥\n✢━━━━━━━━━━━━━━━✢\n༊আমার༊স্বপ্নগুলো༊তো༊কল্পনাতেই ভালো༊মানায়༊বাস্তবে༊না༉彡🌺\n\n╰•┄┅════❁🌺❁════┅┄•╯  \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡\n彡 ╰➤😻🍭𝐂 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌𓆪🍥🧸",
    attachmentURL: "https://files.catbox.moe/xnfbr3.mp4"
  },
  "09:00 PM": {
    message:
      "সময় 9:00 PM「 === 「🌈💫」  ===\n--❖-(✷‿✷) --❖--\n✢━━━━━━━━━━━━━━━✢\n\n𝙗𝙚𝙡𝙞𝙚𝙫𝙚 𝙩𝙝𝙞𝙨 𝙡𝙞𝙣𝙚-!!🦋🐭\n\n🐰___🍒🖇️✨___ \n\n😍🦋᭄༊❥ভালো༊থাকার༊᭄ অপেক্ষা༊᭄\n\nকরতে❥করতে༊💜😍\n༊᭄ হয়তো༊᭄একদিন❥┼─༊😒😒💔\n👩‍❤️‍👨༊❥মৃত্যু༊᭄ এসে༊᭄ জীবনটাকে༊᭄থমকে❥┼দিবে─༊😔😔❤️\n\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 : 🏵-𝗕Ø𝗦𝗦• - 𝑺𝑬𝒀𝑨𝑴):<3🌻😽-🏵  」",
    attachmentURL: "https://files.catbox.moe/qba85e.mp4"
  },
  "10:00 PM": {
    message:
      "সময় 10:00 PM╭────────────♡彡 \n╰➤ \n\n💫(✷‿✷)°🐹\n╭•┄┅════❁\n❁════┅┄•\n\n\n__আসতাগ ফিরুল্লাহ__ \nআল্লাহ আমার প্রতি নিওতো করা গুনহা গুলি আপনি মাফ করেন \n\n\n•┄┅════❁🌺❁════┅┄•",
    attachmentURL: "https://files.catbox.moe/2u166p.mp4"
  },
  "11:00 PM": {
    message:
      "সময় 11:00 PM─────♡彡_____👀🩵🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂কেউ প্রেম করতে চাইলে 𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নাম ঠিকানা😇🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂এক কপি ছবি 😊🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নিয়ে inbox করুন😜🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞🥀🍂অফার টি সীমিত🤭🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂সময়ের জন্য😒🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🐸😆🐸😆🐸🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭",
    attachmentURL: "https://files.catbox.moe/ncndl1.mp4"
  }
};

const ALL_SLOTS = {
  ...MESSAGES_BY_MINUTE,
  ...EXTRA_HALF_HOUR_MESSAGES
};

let autoIntervalHandle = null;
let isDispatchingSlot = false;
let lastActiveSettingTargets = [];
let lastRemovedTargets = [];
const recentHandledMsgIds = new Set();

function markChatEventHandled(msgId) {
  const id = String(msgId || "").trim();
  if (!id) return false;
  if (recentHandledMsgIds.has(id)) return true;
  recentHandledMsgIds.add(id);
  if (recentHandledMsgIds.size > 500) {
    const oldest = recentHandledMsgIds.values().next().value;
    recentHandledMsgIds.delete(oldest);
  }
  return false;
}

function isSocketConnected(api) {
  try {
    const sock = api?.sock;
    if (!sock || !sock.user) return false;
    const readyState = sock?.ws?.readyState;
    if (typeof readyState === "number" && readyState !== 1) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function normalizeTargetId(raw = "") {
  const cleaned = String(raw).trim();
  if (!cleaned) return "";
  if (cleaned.includes("@")) {
    const [u, d] = cleaned.split("@");
    return `${u.split(":")[0]}@${d}`;
  }
  const digits = cleaned.replace(/\D/g, "");
  return digits ? `${digits}@s.whatsapp.net` : cleaned;
}

function isGroupTarget(jid = "") {
  return String(jid).endsWith("@g.us");
}

function isValidVideoBuf(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 512) return false;
  const head = buf.slice(0, 512).toString("utf8").toLowerCase().trim();
  if (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.includes("<head>") ||
    head.includes("<body>") ||
    head.includes("google drive - virus scan warning")
  ) {
    return false;
  }
  return true;
}

function extractDriveId(url = "") {
  const m1 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return "";
}

function buildCandidateUrls(url) {
  const driveId = extractDriveId(url);
  if (driveId) {
    return [
      `https://drive.google.com/uc?export=download&confirm=t&id=${driveId}`,
      `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`,
      url
    ];
  }
  return [url];
}

async function getVideoAttachment(url) {
  const cleanUrl = String(url || "").trim();
  if (!cleanUrl) return null;

  const fileHash = crypto.createHash("md5").update(cleanUrl).digest("hex");
  const cachedFile = path.join(CACHE_DIR, `${fileHash}.mp4`);

  if (fs.existsSync(cachedFile)) {
    try {
      const existing = fs.readFileSync(cachedFile);
      if (isValidVideoBuf(existing)) return existing;
      fs.unlinkSync(cachedFile);
    } catch (_) {}
  }

  const candidateUrls = buildCandidateUrls(cleanUrl);

  for (let attempt = 1; attempt <= 2; attempt++) {
    for (const targetUrl of candidateUrls) {
      try {
        const res = await axios.get(targetUrl, {
          responseType: "arraybuffer",
          timeout: 35000,
          maxRedirects: 8,
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
          }
        });
        const buf = Buffer.from(res.data);
        if (isValidVideoBuf(buf)) {
          try {
            fs.writeFileSync(cachedFile, buf);
          } catch (_) {}
          return buf;
        }
      } catch (err) {
        console.error(`[AUTO_VIDEO_RETRY_${attempt}]:`, targetUrl, err.message);
      }
    }
  }

  return { url: cleanUrl, filename: `${fileHash}.mp4` };
}

async function collectAllTargets(api) {
  const targets = new Set();

  if (global.threadsData && typeof global.threadsData.getAll === "function") {
    try {
      const allSaved = await global.threadsData.getAll();
      for (const item of allSaved) {
        const tid = normalizeTargetId(item?.threadID || "");
        if (tid && !tid.endsWith("@broadcast") && !tid.includes("status")) {
          targets.add(tid);
        }
      }
    } catch (_) {}
  }

  if (api && typeof api.getThreadList === "function" && isSocketConnected(api)) {
    try {
      const groups = await api.getThreadList(100);
      for (const g of groups) {
        const tid = normalizeTargetId(g?.threadID || "");
        if (tid) targets.add(tid);
      }
    } catch (_) {}
  }

  if (api && api.sock && api.sock.chats && typeof api.sock.chats === "object") {
    try {
      for (const chatId of Object.keys(api.sock.chats)) {
        const tid = normalizeTargetId(chatId);
        if (tid && !tid.endsWith("@broadcast") && !tid.includes("status")) {
          targets.add(tid);
        }
      }
    } catch (_) {}
  }

  return [...targets];
}

function getActiveTargets(allTargets) {
  return allTargets.filter((t) => !excludedTargets.has(String(t)));
}

async function dispatchWithVideo(api, entry, targets) {
  if (!isSocketConnected(api)) {
    return { sentCount: 0, videoAttached: false };
  }

  const activeTargets = getActiveTargets(targets);
  const hasVideoUrl = Boolean(String(entry.attachmentURL || "").trim());
  const videoPayload = hasVideoUrl ? await getVideoAttachment(entry.attachmentURL) : null;

  let sentCount = 0;
  for (const threadID of activeTargets) {
    if (!isSocketConnected(api)) break;
    try {
      if (videoPayload) {
        await api.sendMessage(
          {
            body: entry.message,
            attachment: videoPayload,
            video: videoPayload,
            isVideo: true
          },
          threadID
        );
        sentCount++;
      } else {
        await api.sendMessage(entry.message, threadID);
        sentCount++;
      }
    } catch (err) {
      const errMsg = String(err?.message || err || "");
      if (errMsg.toLowerCase().includes("connection closed")) {
        break;
      }
      console.error("[AUTO_SEND_ERR]:", threadID, errMsg);
    }
  }

  return { sentCount, videoAttached: Boolean(videoPayload) };
}

async function checkAndSendAutoTime(api) {
  if (isDispatchingSlot) return;
  if (!isSocketConnected(api)) return;

  try {
    const now = moment().tz("Asia/Dhaka");
    const currentMinuteLabel = now.format("hh:mm A");
    const slotKey = now.format("YYYY-MM-DD HH:mm");

    const entry = ALL_SLOTS[currentMinuteLabel];
    if (!entry || sentSlotHistory[slotKey]) return;

    isDispatchingSlot = true;
    sentSlotHistory[slotKey] = Date.now();
    saveSentSlots(sentSlotHistory);

    const targets = await collectAllTargets(api);
    const result = await dispatchWithVideo(api, entry, targets);

    if (result.sentCount === 0 && getActiveTargets(targets).length > 0 && !isSocketConnected(api)) {
      delete sentSlotHistory[slotKey];
      saveSentSlots(sentSlotHistory);
    }
  } catch (err) {
    console.error("[AUTO_TIME_ERROR]:", err.message);
  } finally {
    isDispatchingSlot = false;
  }
}

function mapWeatherCode(code) {
  const c = Number(code);
  if (c === 0) return { label: "পরিষ্কার আকাশ", icon: "☀️" };
  if ([1, 2].includes(c)) return { label: "আংশিক মেঘলা", icon: "⛅" };
  if (c === 3) return { label: "মেঘলা আকাশ", icon: "☁️" };
  if ([45, 48].includes(c)) return { label: "কুয়াশাচ্ছন্ন", icon: "🌫️" };
  if ([51, 53, 55, 56, 57].includes(c)) return { label: "গুঁড়ি গুঁড়ি বৃষ্টি", icon: "🌦️" };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(c)) return { label: "বৃষ্টি", icon: "🌧️" };
  if ([95, 96, 99].includes(c)) return { label: "বজ্রবৃষ্টি/ঝড়", icon: "⛈️" };
  return { label: "স্বাভাবিক আবহাওয়া", icon: "☁️" };
}

async function getCurrentWeather() {
  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=22.45&longitude=89.08&current=temperature_2m,weather_code&current_weather=true&timezone=Asia%2FDhaka&_t=" +
    Date.now();
  try {
    const res = await axios.get(url, {
      timeout: 10000,
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
        Expires: "0"
      }
    });
    const cur = res?.data?.current;
    const cw = res?.data?.current_weather;
    const rawTemp =
      typeof cur?.temperature_2m === "number"
        ? cur.temperature_2m
        : typeof cw?.temperature === "number"
        ? cw.temperature
        : null;
    const rawCode =
      typeof cur?.weather_code === "number"
        ? cur.weather_code
        : typeof cw?.weathercode === "number"
        ? cw.weathercode
        : 3;

    if (rawTemp !== null) {
      const info = mapWeatherCode(rawCode);
      return {
        temp: `${rawTemp}°C`,
        sky: `${info.icon} ${info.label}`
      };
    }
  } catch (_) {}
  return {
    temp: "N/A",
    sky: "☁️ তথ্য পাওয়া যায়নি"
  };
}

function isPlaceholderName(name, rawId, str) {
  const n = String(name || "").trim();
  if (!n) return true;
  if (n === str || n === rawId) return true;
  if (/^\d+$/.test(n)) return true;
  if (/^\d+@(s\.whatsapp\.net|lid|g\.us)$/.test(n)) return true;
  if (["unknown", "user", "unnamed user", "unnamed group", "member"].includes(n.toLowerCase())) {
    return true;
  }
  return false;
}

function pickNameFromObj(obj, rawId, str) {
  if (!obj || typeof obj !== "object") return "";
  const candidates = [
    obj.name,
    obj.pushName,
    obj.notify,
    obj.verifiedName,
    obj.subject,
    obj.userName,
    obj.username,
    obj.data?.name,
    obj.data?.pushName,
    obj.data?.notify
  ];
  for (const cand of candidates) {
    if (cand && !isPlaceholderName(cand, rawId, str)) {
      return String(cand).trim();
    }
  }
  return "";
}

function findNameInStoreMap(storeObj, keysToCheck, rawId, str) {
  if (!storeObj || typeof storeObj !== "object") return "";
  for (const k of keysToCheck) {
    if (!k) continue;
    const val = storeObj[k];
    if (typeof val === "string" && !isPlaceholderName(val, rawId, str)) {
      return val.trim();
    }
    const picked = pickNameFromObj(val, rawId, str);
    if (picked) return picked;
  }
  return "";
}

async function resolveContactDetails(api, jid) {
  const str = String(jid || "").trim();
  const rawIdPart = str.split("@")[0].split(":")[0];
  let displayName = "";
  let phoneNumber = "";

  if (/^\d{7,15}$/.test(rawIdPart) && !str.endsWith("@lid") && !isGroupTarget(str)) {
    phoneNumber = rawIdPart;
  }

  try {
    const sock = api?.sock;
    const altKeys = [
      str,
      rawIdPart,
      phoneNumber,
      rawIdPart ? `${rawIdPart}@s.whatsapp.net` : "",
      rawIdPart ? `${rawIdPart}@lid` : "",
      phoneNumber ? `${phoneNumber}@s.whatsapp.net` : ""
    ].filter(Boolean);

    if (!phoneNumber && str.endsWith("@lid") && sock?.signalRepository?.lidMapping) {
      try {
        const mappedPn = await sock.signalRepository.lidMapping.getPNForLID(str);
        if (mappedPn) {
          phoneNumber = String(mappedPn).split("@")[0].replace(/\D/g, "");
          if (phoneNumber) altKeys.push(phoneNumber, `${phoneNumber}@s.whatsapp.net`);
        }
      } catch (_) {}
    }

    displayName =
      findNameInStoreMap(sock?.chats, altKeys, rawIdPart, str) ||
      findNameInStoreMap(sock?.contacts, altKeys, rawIdPart, str);

    if (!displayName && global.dbState?.users && typeof global.dbState.users === "object") {
      displayName = findNameInStoreMap(global.dbState.users, altKeys, rawIdPart, str);
    }

    if (!displayName && global.dbState?.threads && typeof global.dbState.threads === "object") {
      displayName = findNameInStoreMap(global.dbState.threads, altKeys, rawIdPart, str);
    }

    if (isGroupTarget(str)) {
      if (!displayName && global.threadsData && typeof global.threadsData.get === "function") {
        try {
          const tData = await global.threadsData.get(str);
          displayName = pickNameFromObj(tData, rawIdPart, str);
        } catch (_) {}
      }
      if (!displayName && api && typeof api.getThreadInfo === "function" && isSocketConnected(api)) {
        try {
          const info = await api.getThreadInfo(str);
          displayName = pickNameFromObj(info, rawIdPart, str);
        } catch (_) {}
      }
    } else {
      const lookupIds = [...new Set([phoneNumber, rawIdPart, str].filter(Boolean))];
      for (const idCand of lookupIds) {
        if (displayName) break;
        if (global.usersData && typeof global.usersData.get === "function") {
          try {
            const uData = await global.usersData.get(idCand);
            displayName = pickNameFromObj(uData, rawIdPart, str);
          } catch (_) {}
        }
        if (!displayName && global.usersData && typeof global.usersData.getName === "function") {
          try {
            const uName = await global.usersData.getName(idCand);
            if (!isPlaceholderName(uName, rawIdPart, str)) {
              displayName = String(uName).trim();
            }
          } catch (_) {}
        }
        if (!displayName && global.threadsData && typeof global.threadsData.get === "function") {
          try {
            const tData = await global.threadsData.get(idCand);
            displayName = pickNameFromObj(tData, rawIdPart, str);
          } catch (_) {}
        }
      }

      if (!displayName && api && typeof api.getUserInfo === "function" && isSocketConnected(api)) {
        try {
          const uInfo = await api.getUserInfo(phoneNumber || rawIdPart || str);
          if (uInfo && typeof uInfo === "object") {
            const entry = uInfo[str] || uInfo[phoneNumber] || uInfo[rawIdPart] || Object.values(uInfo)[0];
            displayName = pickNameFromObj(entry, rawIdPart, str);
          }
        } catch (_) {}
      }
    }
  } catch (_) {}

  const cleanName = displayName || (isGroupTarget(str) ? "Unnamed Group" : "Unnamed User");
  const idLabel = isGroupTarget(str)
    ? str
    : phoneNumber && phoneNumber !== rawIdPart
    ? `${phoneNumber} (${rawIdPart})`
    : phoneNumber || rawIdPart || str;

  return {
    name: cleanName,
    idLabel,
    jid: str
  };
}

async function buildRemovedListText(api, allTargets) {
  const removedTargets = allTargets.filter((jid) => excludedTargets.has(String(jid)));
  lastRemovedTargets = [...removedTargets];

  const removedList = [];
  for (let i = 0; i < removedTargets.length; i++) {
    const jid = removedTargets[i];
    const serial = i + 1;
    const info = await resolveContactDetails(api, jid);
    if (isGroupTarget(jid)) {
      removedList.push(`${serial}. ${info.name} — ${info.idLabel} (❌ OFF)`);
    } else {
      removedList.push(`${serial}. ${info.name} | ${info.idLabel} (❌ OFF)`);
    }
  }

  return (
    `╭•┄┅════❁🚫❁════┅┄•╮\n` +
    `   𝗥𝗘𝗠𝗢𝗩𝗘𝗗 / 𝗢𝗙𝗙 𝗟𝗜𝗦𝗧\n` +
    `╰•┄┅════❁🚫❁════┅┄•╯\n\n` +
    `🚫 Total Removed: ${removedList.length}\n\n` +
    `${removedList.length ? removedList.join("\n") : "• কোনো টার্গেট রিমুভ করা নেই"}\n\n` +
    `━━━━━━━━━━━━━━━\n` +
    `Copyright © 2021 -Virus area.All rights reserved\n` +
    `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—`
  );
}

async function buildTimeSettingList(api, allTargets) {
  const activeTargets = getActiveTargets(allTargets);
  lastActiveSettingTargets = [...activeTargets];

  const inboxList = [];
  const groupList = [];

  for (let idx = 0; idx < activeTargets.length; idx++) {
    const jid = activeTargets[idx];
    const serial = idx + 1;
    const info = await resolveContactDetails(api, jid);

    if (isGroupTarget(jid)) {
      groupList.push(`${serial}. ${info.name} — ${info.idLabel} (✅ ON)`);
    } else {
      inboxList.push(`${serial}. ${info.name} | ${info.idLabel} (✅ ON)`);
    }
  }

  return (
    `╭•┄┅════❁⚙️❁════┅┄•╮\n` +
    `   🕒 𝗔𝗨𝗧𝗢 𝗧𝗜𝗠𝗘 𝗦𝗘𝗧𝗧𝗜𝗡𝗚\n` +
    `╰•┄┅════❁⚙️❁════┅┄•╯\n\n` +
    `📊 Active: ${activeTargets.length}/${allTargets.length}\n\n` +
    `📥 𝗜𝗻𝗯𝗼𝘅 𝗟𝗶𝘀𝘁 (${inboxList.length}):\n` +
    `${inboxList.length ? inboxList.join("\n") : "• কোনো ইনবক্স পাওয়া যায়নি"}\n\n` +
    `👥 𝗚𝗿𝗼𝘂𝗽 𝗟𝗶𝘀𝘁 (${groupList.length}):\n` +
    `${groupList.length ? groupList.join("\n") : "• কোনো গ্রুপ পাওয়া যায়নি"}\n\n` +
    `━━━━━━━━━━━━━━━\n` +
    `Copyright © 2021 -Virus area.All rights reserved\n` +
    `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—`
  );
}

function resolveTargetInput(inputStr, mode = "active") {
  const raw = String(inputStr || "").trim();
  if (!raw) return "";

  const pool = mode === "removed" ? lastRemovedTargets : lastActiveSettingTargets;

  if (/^\d+$/.test(raw) && raw.length <= 4) {
    const numIndex = Number(raw);
    if (numIndex >= 1 && numIndex <= pool.length) {
      return pool[numIndex - 1];
    }
  }

  if (raw.includes("@")) return normalizeTargetId(raw);

  const digits = raw.replace(/\D/g, "");
  if (digits) {
    const matched = pool.find((t) => String(t).includes(digits));
    if (matched) return matched;
    return `${digits}@s.whatsapp.net`;
  }

  return normalizeTargetId(raw);
}

function splitBulkTokens(rawArgsStr) {
  return String(rawArgsStr || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

module.exports = {
  config: {
    name: "auto",
    version: "3.0.0",
    role: 0,
    author: "Siyamvirus",
    credit: "Siyamvirus",
    description: "AutoTime with half-hour slots, time setting reply control, ls removed list, and live time/weather",
    category: "autotime",
    countDown: 2,
    noPrefix: true
  },

  onLoad: async ({ api }) => {
    if (autoIntervalHandle) {
      clearInterval(autoIntervalHandle);
      autoIntervalHandle = null;
    }
    await checkAndSendAutoTime(api);
    autoIntervalHandle = setInterval(() => {
      checkAndSendAutoTime(api);
    }, 15000);
  },

  onChat: async ({ api, message, event }) => {
    const body = String(event?.body || bodyTextFallback(message) || "").trim();
    if (!body) return false;
    const lower = body.toLowerCase();

    const repliedMsgId =
      event?.messageReply?.messageID ||
      event?.quotedMsg?.id ||
      event?.contextInfo?.stanzaId ||
      "";

    const replyType = repliedMsgId ? settingReplyMap[repliedMsgId] : "";

    if (replyType) {
      if (lower === "ls") {
        if (markChatEventHandled(event?.messageID)) return true;
        const targets = await collectAllTargets(api);
        const removedText = await buildRemovedListText(api, targets);
        const sent = await message.reply(removedText);
        const sentId = sent?.messageID || sent?.key?.id;
        if (sentId) {
          settingReplyMap[sentId] = "removed";
          saveSettingMessages(settingReplyMap);
        }
        return true;
      }

      const removeMatch = body.match(/^(?:remove|remo|rem|rm)\s+(.+)$/i);
      const addMatch = body.match(/^(?:add|ad)\s+(.+)$/i);

      if (removeMatch) {
        if (markChatEventHandled(event?.messageID)) return true;
        const tokens = splitBulkTokens(removeMatch[1]);
        const resolvedList = [];
        const seenJids = new Set();

        for (const tok of tokens) {
          const targetJid = resolveTargetInput(tok, "active");
          if (targetJid && !seenJids.has(String(targetJid))) {
            seenJids.add(String(targetJid));
            excludedTargets.add(String(targetJid));
            const info = await resolveContactDetails(api, targetJid);
            resolvedList.push(`${info.name} (${info.idLabel})`);
          }
        }

        if (!resolvedList.length) {
          await message.reply("⚠️ boss please send correct information and fixed it ।");
          return true;
        }

        saveExcludedTargets(excludedTargets);
        await message.reply(
          `🚫 Access removed by siyam virus 🌡️:\n${resolvedList.map((x, i) => `${i + 1}. ${x}`).join("\n")}\nCopyright © 2021 -Virus area.All rights reserved༊⸙𝐒𝐄𝐘𝐀𝐌`
        );
        return true;
      }

      if (addMatch) {
        if (markChatEventHandled(event?.messageID)) return true;
        const tokens = splitBulkTokens(addMatch[1]);
        const resolvedList = [];
        const seenJids = new Set();
        const mode = replyType === "removed" ? "removed" : "active";

        for (const tok of tokens) {
          const targetJid = resolveTargetInput(tok, mode);
          if (targetJid && !seenJids.has(String(targetJid))) {
            seenJids.add(String(targetJid));
            excludedTargets.delete(String(targetJid));
            const info = await resolveContactDetails(api, targetJid);
            resolvedList.push(`${info.name} (${info.idLabel})`);
          }
        }

        if (!resolvedList.length) {
          await message.reply("⚠️ incorrect number boss please send the correct key - and fixec source 💤");
          return true;
        }

        saveExcludedTargets(excludedTargets);
        await message.reply(
          `✅ again added by siyam virus :\n${resolvedList.map((x, i) => `${i + 1}. ${x}`).join("\n")}\nএখন থেকে এখানে নিয়মিত AutoTime যাবে।`
        );
        return true;
      }
    }

    if (lower === "time setting") {
      if (markChatEventHandled(event?.messageID)) return true;
      const targets = await collectAllTargets(api);
      const text = await buildTimeSettingList(api, targets);
      const sent = await message.reply(text);
      const sentId = sent?.messageID || sent?.key?.id;
      if (sentId) {
        settingReplyMap[sentId] = "setting";
        saveSettingMessages(settingReplyMap);
      }
      return true;
    }

    if (lower === "time") {
      if (markChatEventHandled(event?.messageID)) return true;
      const now = moment().tz("Asia/Dhaka");
      const weather = await getCurrentWeather();
      await message.reply(
        `╭•┄┅════❁⏰❁════┅┄•╮\n` +
          `   𝗖𝗨𝗥𝗥𝗘𝗡𝗧 𝗧𝗜𝗠𝗘 & 𝗪𝗘𝗔𝗧𝗛𝗘𝗥\n` +
          `╰•┄┅════❁⏰❁════┅┄•╯\n\n` +
          `🕒 Time: ${now.format("hh:mm:ss A")} (${now.format("HH:mm:ss")})\n` +
          `⏱️ Hour: ${now.format("HH")} | মিনিট: ${now.format("mm")} | সেকেন্ড: ${now.format("ss")}\n` +
          `☁️ আকাশ: ${weather.sky}\n` +
          `🌡️ তাপমাত্রা: ${weather.temp}`
      );
      return true;
    }

    return false;
  },

  onStart: async ({ api, message, args, event }) => {
    const rawBody = String(event?.body || "").trim().toLowerCase();
    if (rawBody === "time setting" || rawBody === "time") {
      return module.exports.onChat({ api, message, event });
    }

    const sub = String(args[0] || "").toLowerCase().trim();
    const now = moment().tz("Asia/Dhaka");
    const targets = await collectAllTargets(api);

    if (sub === "now") {
      const requestedSlot = args.slice(1).join(" ").toUpperCase().trim();
      const slotKey =
        requestedSlot && ALL_SLOTS[requestedSlot]
          ? requestedSlot
          : ALL_SLOTS[now.format("hh:mm A")]
          ? now.format("hh:mm A")
          : "11:00 PM";

      const slot = ALL_SLOTS[slotKey];
      const res = await dispatchWithVideo(api, slot, targets);
      return message.reply(
        `✅ [${slotKey}] AutoTime send(${res.sentCount}/${getActiveTargets(targets).length} active targets)`
      );
    }

    return message.reply(
      `🕒 AutoTime Active (Asia/Dhaka)\n` +
        `• Now: ${now.format("hh:mm:ss A")}\n` +
        `• Active Targets: ${getActiveTargets(targets).length}/${targets.length}\n` +
        `• : time setting\n` +
        `• : time\n` +
        `• : auto now বা auto now 09:30 AM`
    );
  }
};

function bodyTextFallback(message) {
  return message?.body || "";
}
