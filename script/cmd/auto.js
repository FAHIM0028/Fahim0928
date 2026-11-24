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
const CONTACT_NAMES_FILE = path.join(DATA_DIR, "contact_names.json");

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

function loadContactNames() {
  try {
    if (fs.existsSync(CONTACT_NAMES_FILE)) {
      const obj = JSON.parse(fs.readFileSync(CONTACT_NAMES_FILE, "utf8"));
      if (obj && typeof obj === "object") return obj;
    }
  } catch (_) {}
  return {};
}

function saveContactNames(obj) {
  try {
    fs.writeFileSync(CONTACT_NAMES_FILE, JSON.stringify(obj, null, 2));
  } catch (_) {}
}

let excludedTargets = loadExcludedTargets();
let settingReplyMap = loadSettingMessages();
let contactNameMap = loadContactNames();

function recordNameEntry(key, name) {
  const k = String(key || "").trim();
  const n = String(name || "").trim();
  if (!k || !n || n.toLowerCase() === "unknown") return false;
  if (contactNameMap[k] !== n) {
    contactNameMap[k] = n;
    return true;
  }
  return false;
}

function captureIncomingNames(api, event = {}, message = {}) {
  let changed = false;
  const senderJid = String(
    event?.senderID ||
      event?.key?.participant ||
      event?.author ||
      message?.senderID ||
      ""
  ).trim();
  const threadJid = String(
    event?.threadID ||
      event?.key?.remoteJid ||
      message?.threadID ||
      ""
  ).trim();

  const pushName =
    event?.pushName ||
    event?.message?.pushName ||
    message?.pushName ||
    api?.sock?.chats?.[senderJid]?.pushName ||
    "";

  if (senderJid && pushName) {
    if (recordNameEntry(senderJid, pushName)) changed = true;
    const digits = senderJid.split(":")[0].split("@")[0].replace(/\D/g, "");
    if (digits && recordNameEntry(digits, pushName)) changed = true;
  }

  if (threadJid && !isGroupTarget(threadJid) && pushName) {
    if (recordNameEntry(threadJid, pushName)) changed = true;
    const tDigits = threadJid.split(":")[0].split("@")[0].replace(/\D/g, "");
    if (tDigits && recordNameEntry(tDigits, pushName)) changed = true;
  }

  const sockChats = api?.sock?.chats;
  if (sockChats && typeof sockChats === "object") {
    for (const [cid, cObj] of Object.entries(sockChats)) {
      if (!cObj || typeof cObj !== "object") continue;
      const cName = cObj.name || cObj.subject || cObj.notify || cObj.verifiedName || cObj.pushName;
      if (cName) {
        if (recordNameEntry(cid, cName)) changed = true;
        const cDigits = String(cid).split(":")[0].split("@")[0].replace(/\D/g, "");
        if (cDigits && recordNameEntry(cDigits, cName)) changed = true;
      }
      if (cObj.phoneNumber && cName) {
        const pnDigits = String(cObj.phoneNumber).replace(/\D/g, "");
        if (pnDigits && recordNameEntry(pnDigits, cName)) changed = true;
      }
    }
  }

  const sockContacts = api?.sock?.contacts;
  if (sockContacts && typeof sockContacts === "object") {
    for (const [ctId, ctObj] of Object.entries(sockContacts)) {
      if (!ctObj || typeof ctObj !== "object") continue;
      const ctName = ctObj.name || ctObj.notify || ctObj.verifiedName || ctObj.pushName;
      if (ctName) {
        if (recordNameEntry(ctId, ctName)) changed = true;
        const ctDigits = String(ctId).split(":")[0].split("@")[0].replace(/\D/g, "");
        if (ctDigits && recordNameEntry(ctDigits, ctName)) changed = true;
      }
      if (ctObj.phoneNumber && ctName) {
        const pnDigits = String(ctObj.phoneNumber).replace(/\D/g, "");
        if (pnDigits && recordNameEntry(pnDigits, ctName)) changed = true;
      }
    }
  }

  if (changed) {
    saveContactNames(contactNameMap);
  }
}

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
      "༆-✿「সময় 12:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«— 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____এক আকাশ ভালোবাসা এক মুঠো স্বপ্ন  আর এক জীবনের গল্প—সবই তোমার সাথে🌸🤍\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝐌",
    attachmentURL: ""
  },
  "01:00 AM": {
    message:
      "༆-✿「সময় 1:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____ヅ ♡︎❥一༊❝ভয় নেই প্রিয় আমার গল্পে তুমি কোনদিন অপ্রিয় হবে না-\n╭────────────♡彡🫶 T?🥰\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 - 𝙎𝙀𝙔𝘼𝙈👀🌻\n___________________.",
    attachmentURL: "https://files.catbox.moe/johb76.mp4"
  },
  "02:00 AM": {
    message:
      "༆-✿「সময় 2:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 ︵🌻🖤༉- কারো বিরক্তের কারণ হওয়ার চেয়ে🙃একাকীত্বে হারিয়ে যাওয়া অনেক ভালো !ღ༎🙂🙂\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝘼𝙈👀🌻\n\n╰•┄┅════❁🌺❁════┅┄•╯\n╭────────────♡彡\n╰➤😻🍭😽",
    attachmentURL: "https://files.catbox.moe/4r33da.mp4"
  },
  "03:00 AM": {
    message:
      "༆-✿「সময় 3:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢ \n╭────────────♡彡_____✵♡︎___কি হবে  এত  মানুষের প্রিয় হয়ে__🦋🌻__যদি আল্লাহ  প্রিয় না হতে পারি__🙂🦋_____✵♡︎\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀💫\n\n______________________________",
    attachmentURL: "https://files.catbox.moe/813e6d.mp4"
  },
  "04:00 AM": {
    message:
      "༆-✿「সময় 4:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____🌸💚–সম্পর্কের নাম যাই হোক না কেন–💙🌼.🖤🥀মন খারাপের সময় যে /পাশে থাকে🌺🌼🌺💞সেই প্রিয়  মানুষ ❥━➸➽❥🖤\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n_________________________",
    attachmentURL: "https://files.catbox.moe/johb76.mp4"
  },
  "05:00 AM": {
    message:
      "༆-✿「সময় 5:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•  💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____倫—•♡︎ সাইকোলজি বলে আপনি যখন কারো কথা মন থেকে ভাবেন পৃথিবীর অন্য প্রান্তে বসে সেই মানুষটা ও আপনার কথাই ভাবে🥺✨🎀\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/wjva2a.mp4"
  },
  "06:00 AM": {
    message:
      "༆-✿「সময় 6:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____𝄟✮⃝😅 যদি এক তরফা হতো তাহলে এক কথা ছিলো⎯⃝🥲❥ 𝄟✮͢⃟🙂≛⃝কিন্তু ভালো বাসি কথাটা সেও বলে ছিলো 𝄟✮⃝😅❤️‍🩹╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/g6nu2e.mp4"
  },
  "07:00 AM": {
    message:
      "༆-✿「সময় 7:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____⎯͢⎯⃝💙•—তার চোখে আমিও সুন্দর ছিলাম😊✨•|•যখন আমি তার প্রয়োজন ছিলাম👉💔👌⎯͢⎯⃝💙╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀\n______________________________",
    attachmentURL: "https://files.catbox.moe/ipe48w.mp4"
  },
  "08:00 AM": {
    message:
      "༆-✿「সময় 8:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____𒁍๛⃝ভা্ঁগ্য্ঁ ➤⃚፝͜͡❥̈́͜͡⃝টা্ঁও্ঁ এ্ঁক্ঁদি্ঁন্ঁ ক্লা্ঁন্ত্ঁ হ্ঁয়ে্ঁ 🌺ব্ঁল্ঁবে্ঁ যা্ঁ তো্ঁকে্ঁ‣᭄মু্ঁক্তি্ঁ⎯͢⁹¹⁸ ⸙দি্ঁলা্ঁম্ঁ😞😅╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/yx4yt0.mp4"
  },
  "09:00 AM": {
    message:
      "༆-✿「সময় 9:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 _____⎯͢⎯⃝♡ভালোবাসা কোন বিলাসিতা বা শখ নয় ভালোবাসা হচ্ছে একটা মানুষের  প্রতি নিঃস্বার্থ অনুভূতি🩷⃝✿࿐╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/m4kr62.mp4"
  },
  "10:00 AM": {
    message:
      "༆-✿「সময় 10:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•  💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____এক আকাশ ভালোবাসা এক মুঠো স্বপ্ন  আর এক জীবনের গল্প—সবই তোমার সাথে🌸🤍╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/nz2jz8.mp4"
  },
  "11:00 AM": {
    message:
      "༆-✿「সময় 11:00AM」༊  •—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 _____ヅ ♡︎❥一༊❝ভয় নেই প্রিয় আমার গল্পে তুমি কোনদিন অপ্রিয় হবে না-╭────────────♡彡 🫶 S=? Who nai🥰╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/s2hnpk.mp4"
  },
  "12:00 PM": {
    message:
      "༆-✿「সময় 12:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____👀🩵🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂কেউ প্রেম করতে চাইলে 𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নাম ঠিকানা😇🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂এক কপি ছবি 😊🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নিয়ে inbox করুন😜🍂🥀𝄞⋆⃝⋆⃝𝄞♡🍂🥀𝄞⋆⃝⋆⃝𝄞🥀🍂অফার টি সীমিত🤭🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂সময়ের জন্য😒🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🐸😆🐸😆🐸🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/1tjexq.mp4"
  },
  "01:00 PM": {
    message:
      "༆-✿「সময় 01:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡 _____👀🩵আজান দিচ্ছে 🫶🥰সবাই নামাজের জন্য তৈরি হোও😽💝  \n╭────────────♡\n彡\n✢━━━━━━━━━━━━━━━✢\nনামাজ বেহেশতের চাবি 🌈☺️\n✢━━━━━━━━━━━━━━━✢\nনামাজ বাদ দিও না বন্ধু 🫶😽        \n╭────────────♡\n彡এপারের চেয়ে ওপারের জীবন সুন্দর♡彡        \n╭────────────♡彡🫶😽 \n\n╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________ ",
    attachmentURL: "https://files.catbox.moe/wi3pyd.mp4"
  },
  "02:00 PM": {
    message:
      "༆-✿「সময় 2:00 AM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____তুমি আমায় যতটা ভালোবাসো 🌈   ╭────────────♡彡আমি বিনা প্রকাশেই তোমায় তার থেকেও   ╭────────────♡彡 বেশি ভালোবাসি ❤️🌈🩵👀\n\n╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/rypdtm.mp4"
  },
  "03:00 PM": {
    message:
      "༆-✿「সময় 3:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____倫—•♡︎ সাইকোলজি বলে আপনি যখন কারো কথা মন থেকে ভাবেন পৃথিবীর অন্য প্রান্তে বসে সেই মানুষটা ও আপনার কথাই ভাবে🥺✨🎀\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/jsb1qj.mp4"
  },
  "04:00 PM": {
    message:
      "༆-✿「সময় 4:00 PM」༊࿐ •—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_________🌺সম্মান🤫_____🤗ভালোবাসা🌺______🌺বিশ্বাস🙄_____💚🌺এগুলো সহজে কাউকে দেওয়া ঠিক নয়😒😥কারণ সবাই এগুলোর মূল্য দিতে পারে না🌺💚____💚\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/johb76.mp4"
  },
  "05:00 PM": {
    message:
      "༆-✿「সময় 5:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡_____𝄟✮⃝😅 যদি এক তরফা হতো তাহলে এক কথা ছিলো⎯⃝🥲❥ 𝄟✮͢⃟🙂≛⃝কিন্তু ভালো বাসি কথাটা সেও বলে ছিলো 𝄟✮⃝😅❤️‍🩹╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭𝘾 𝙀 𝙊 -𝙎𝙀𝙔𝐀𝐌👀🌻\n______________________________",
    attachmentURL: "https://files.catbox.moe/coa4cg.mp4"
  },
  "06:00 PM": {
    message:
      "༆-✿「সময় 6:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n ✢━━━━━━━━━━━━━━━✢✢\n সিয়াম বস এখন ঘুমায় 😻🍭!🧚‍♀️ আর আমি পাহারা দিয়✢🧸🐰✢ ✢ ✢ ✢ 😻🍭!🧚‍♀️𝗜- তোরা তো  ঘুমাবি না কারন তোরা -কঠিন হাস্যকরভাবে ছ্যাঁকা খাওয়া পাবলিক 🧸\n ✢━━━━━━━━━━━━━━━✢\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡\n彡 ╰➤😻🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪🍥🧸",
    attachmentURL: "https://files.catbox.moe/6rhf4i.mp4"
  },
  "07:00 PM": {
    message:
      "༆-✿「সময় 7:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—• 💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n╭────────────♡彡╰➤\n🌈💫n𝗟𝗶𝗳𝗲 𝗶𝘀 𝗯𝗲𝗮𝘂𝘁𝗶𝗳𝘂𝗹 𝗶𝗳 𝘆𝗼𝘂 𝗗𝗼𝗻𝘁 𝗙𝗮𝗹𝗹 𝗶𝗻𝗟𝗼𝘃𝗲 ♡︎_জীবন সুন্দর যদি কারো মায়ায় না পড়ো -🙂🌈💝\n✢━━━━━━━━━━━━━━━✢\n\n╰•┄┅════❁🌺❁════┅┄•╯ \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡\n彡 ╰➤😻🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪🍥🧸",
    attachmentURL: "https://files.catbox.moe/6h5go8.mp4"
  },
  "08:00 PM": {
    message:
      "༆-✿「সময় 8:00 PM」༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—•💫(✷‿✷)°🐹\n╭•┄┅════❁🌺❁════┅┄•╮\n\n✢━━━━━━━━━━━━━━━✢\n✢━━━━━━━━━━━━━━━✢\n🧸𝙈𝙮 𝘿𝙧𝙚𝙖𝙢𝙨 𝘿𝙤 𝙣𝙤𝙩 𝘾𝙤𝙢𝙚🌸     𝙩𝙧𝙪𝙚 𝙡𝙣 𝙡𝙢𝙖𝙜𝙞𝙣𝙖𝙩𝙞𝙤𝙣__🌼❥\n✢━━━━━━━━━━━━━━━✢\n༊আমার༊স্বপ্নগুলো༊তো༊কল্পনাতেই ভালো༊মানায়༊বাস্তবে༊না༉彡🌺\n\n╰•┄┅════❁🌺❁════┅┄•╯  \n\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡\n彡 ╰➤😻🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪🍥🧸",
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
      "সময় 11:00 PM─────♡彡_____👀🩵🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂কেউ প্রেম করতে চাইলে 𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নাম ঠিকানা😇🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂এক কপি ছবি 😊🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂নিয়ে inbox করুন😜🍂🥀𝄞⋆⃝⋆⃝𝄞♡🍂🥀𝄞⋆⃝⋆⃝𝄞🥀🍂অফার টি সীমিত🤭🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂সময়ের জন্য😒🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂🐸😆🐸😆🐸🍂🥀𝄞⋆⃝⋆⃝𝄞♡🥀🍂\n\n╰•┄┅════❁🌺❁════┅┄•╯\n\n 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 ✨🍥🌈\n\n╭────────────♡彡 ╰➤😻🍭",
    attachmentURL: "https://files.catbox.moe/ncndl1.mp4"
  }
};

const ALL_SLOTS = {
  ...MESSAGES_BY_MINUTE,
  ...EXTRA_HALF_HOUR_MESSAGES
};

let autoIntervalStarted = false;
let lastSentSlot = "";
let lastListedTargets = [];
let cdIsRunning = false;
let lastCdTriggerKey = "";
let lastCdTriggerTime = 0;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isValidCdTarget(jid = "") {
  const s = String(jid || "").trim();
  if (!s) return false;
  if (s.endsWith("@broadcast") || s.includes("status") || s.endsWith("@newsletter")) {
    return false;
  }
  return true;
}

function extractCoreDigits(jid = "") {
  return String(jid || "").split(":")[0].split("@")[0].replace(/\D/g, "");
}

function isBotOwnJid(api, jid = "") {
  const targetDigits = extractCoreDigits(jid);
  const botId = String(api?.sock?.user?.id || "");
  const botLid = String(api?.sock?.user?.lid || "");
  const botDigits = extractCoreDigits(botId);
  const botLidDigits = extractCoreDigits(botLid);
  return Boolean(
    targetDigits &&
      ((botDigits && targetDigits === botDigits) ||
        (botLidDigits && targetDigits === botLidDigits))
  );
}

async function collectInboxAndGroupTargets(api) {
  const uniqueList = [];
  const seenJids = new Set();
  const seenDigits = new Set();

  const addJid = (raw) => {
    const jid = String(raw || "").trim();
    if (!jid || !isValidCdTarget(jid)) return;
    if (isBotOwnJid(api, jid)) return;
    if (seenJids.has(jid)) return;

    const digits = extractCoreDigits(jid);
    if (!isGroupTarget(jid) && digits && seenDigits.has(digits)) return;

    seenJids.add(jid);
    if (!isGroupTarget(jid) && digits) seenDigits.add(digits);
    uniqueList.push(jid);
  };

  if (global.threadsData && typeof global.threadsData.getAll === "function") {
    try {
      const allSaved = await global.threadsData.getAll();
      for (const item of allSaved || []) {
        addJid(item?.threadID);
      }
    } catch (_) {}
  }

  if (api && typeof api.getThreadList === "function") {
    try {
      const groups = await api.getThreadList(100);
      for (const g of groups || []) {
        addJid(g?.threadID);
      }
    } catch (_) {}
  }

  if (api && api.sock && api.sock.chats && typeof api.sock.chats === "object") {
    for (const chatId of Object.keys(api.sock.chats)) {
      addJid(chatId);
    }
  }

  return uniqueList;
}

async function sendSingleCdMessage(api, message, jid, text) {
  if (typeof message?.send === "function") {
    await message.send(text, jid);
    return;
  }
  if (typeof api?.sendMessage === "function") {
    await api.sendMessage(text, jid);
    return;
  }
  if (api?.sock && typeof api.sock.sendMessage === "function") {
    await api.sock.sendMessage(jid, { text });
  }
}

async function runCdOnceToAll(api, message, msgText, event = {}) {
  const msgId = String(event?.messageID || event?.key?.id || "").trim();
  const triggerKey = `${msgId}::${msgText}`;
  const nowTs = Date.now();

  if (cdIsRunning) {
    return;
  }

  if (triggerKey && lastCdTriggerKey === triggerKey && nowTs - lastCdTriggerTime < 15000) {
    return;
  }

  cdIsRunning = true;
  lastCdTriggerKey = triggerKey;
  lastCdTriggerTime = nowTs;

  let sentCount = 0;
  let failedCount = 0;
  let totalCount = 0;

  try {
    const targets = await collectInboxAndGroupTargets(api);
    totalCount = targets.length;

    if (totalCount === 0) {
      return message.reply(
        `📊 CD শেষ (অফ করা হয়েছে)\n• মোট পাঠানো হয়েছে: 0 জন/গ্রুপ\n• মোট টার্গেট: 0`
      );
    }

    const alreadySentOnce = new Set();

    for (let i = 0; i < targets.length; i++) {
      const jid = targets[i];
      if (alreadySentOnce.has(jid)) continue;
      alreadySentOnce.add(jid);

      try {
        await sendSingleCdMessage(api, message, jid, msgText);
        sentCount++;
      } catch (_) {
        failedCount++;
      }

      if (i < targets.length - 1) {
        await delay(3000);
      }
    }

    return message.reply(
      `✅ CD সম্পন্ন ও অফ করা হয়েছে\n` +
        `• মোট পাঠানো হয়েছে: ${sentCount} জন/গ্রুপ\n` +
        `• ব্যর্থ: ${failedCount}\n` +
        `• মোট হিসাব: ${sentCount}/${totalCount}`
    );
  } finally {
    cdIsRunning = false;
  }
}

function normalizeTargetId(raw = "") {
  const cleaned = String(raw).trim();
  if (!cleaned) return "";
  if (cleaned.includes("@")) return cleaned;
  const digits = cleaned.replace(/\D/g, "");
  return digits || cleaned;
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
        if (item?.threadID) targets.add(String(item.threadID));
      }
    } catch (_) {}
  }

  if (api && typeof api.getThreadList === "function") {
    try {
      const groups = await api.getThreadList(100);
      for (const g of groups) {
        if (g?.threadID) targets.add(String(g.threadID));
      }
    } catch (_) {}
  }

  if (api && api.sock && api.sock.chats && typeof api.sock.chats === "object") {
    try {
      for (const chatId of Object.keys(api.sock.chats)) {
        if (chatId && !chatId.endsWith("@broadcast") && !chatId.includes("status")) {
          targets.add(String(chatId));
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
  const activeTargets = getActiveTargets(targets);
  const hasVideoUrl = Boolean(String(entry.attachmentURL || "").trim());
  const videoPayload = hasVideoUrl ? await getVideoAttachment(entry.attachmentURL) : null;

  let sentCount = 0;
  for (const threadID of activeTargets) {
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
      console.error("[AUTO_SEND_ERR]:", threadID, err.message);
    }
  }

  return { sentCount, videoAttached: Boolean(videoPayload) };
}

async function checkAndSendAutoTime(api) {
  try {
    const now = moment().tz("Asia/Dhaka");
    const currentMinuteLabel = now.format("hh:mm A");
    const slotKey = now.format("YYYY-MM-DD HH:mm");

    const entry = ALL_SLOTS[currentMinuteLabel];
    if (!entry || lastSentSlot === slotKey) return;

    const targets = await collectAllTargets(api);
    const result = await dispatchWithVideo(api, entry, targets);

    if (result.sentCount > 0) {
      lastSentSlot = slotKey;
    }
  } catch (err) {
    console.error("[AUTO_TIME_ERROR]:", err.message);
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
  try {
    const res = await axios.get(
      "https://api.open-meteo.com/v1/forecast?latitude=22.45&longitude=89.08&current_weather=true&timezone=Asia%2FDhaka",
      { timeout: 10000 }
    );
    const cw = res?.data?.current_weather;
    if (cw) {
      const info = mapWeatherCode(cw.weathercode);
      return {
        temp: `${cw.temperature}°C`,
        sky: `${info.icon} ${info.label}`
      };
    }
  } catch (_) {}
  return {
    temp: "N/A",
    sky: "☁️ তথ্য পাওয়া যায়নি"
  };
}

function findCachedName(keys = []) {
  for (const k of keys) {
    if (!k) continue;
    const val = contactNameMap[String(k).trim()];
    if (val && String(val).trim() && String(val).toLowerCase() !== "unknown") {
      return String(val).trim();
    }
  }
  return "";
}

async function resolveContactDetails(api, jid) {
  const str = String(jid || "").trim();
  const rawIdPart = str.split("@")[0];
  let displayName = "";
  let phoneNumber = "";

  if (/^\d{7,15}$/.test(rawIdPart) && !str.endsWith("@lid")) {
    phoneNumber = rawIdPart;
  }

  try {
    const sock = api?.sock;

    if (!phoneNumber && str.endsWith("@lid") && sock?.signalRepository?.lidMapping) {
      try {
        const mappedPn = await sock.signalRepository.lidMapping.getPNForLID(str);
        if (mappedPn) {
          phoneNumber = String(mappedPn).split("@")[0].replace(/\D/g, "");
        }
      } catch (_) {}
    }

    const candidateKeys = [
      str,
      rawIdPart,
      phoneNumber ? `${phoneNumber}@s.whatsapp.net` : "",
      phoneNumber
    ].filter(Boolean);

    displayName = findCachedName(candidateKeys);

    for (const key of candidateKeys) {
      if (displayName) break;
      const chatObj = sock?.chats?.[key];
      if (chatObj) {
        displayName =
          chatObj.name ||
          chatObj.subject ||
          chatObj.notify ||
          chatObj.verifiedName ||
          chatObj.pushName ||
          "";
        if (!phoneNumber && chatObj.phoneNumber) {
          phoneNumber = String(chatObj.phoneNumber).replace(/\D/g, "");
        }
        if (!phoneNumber && typeof chatObj.jid === "string" && chatObj.jid.endsWith("@s.whatsapp.net")) {
          phoneNumber = chatObj.jid.split("@")[0].replace(/\D/g, "");
        }
      }
    }

    for (const key of candidateKeys) {
      if (displayName) break;
      const contactObj = sock?.contacts?.[key];
      if (contactObj) {
        displayName =
          contactObj.name ||
          contactObj.notify ||
          contactObj.verifiedName ||
          contactObj.pushName ||
          "";
        if (!phoneNumber && contactObj.phoneNumber) {
          phoneNumber = String(contactObj.phoneNumber).replace(/\D/g, "");
        }
      }
    }

    if (!displayName && isGroupTarget(str) && typeof sock?.groupMetadata === "function") {
      try {
        const meta = await sock.groupMetadata(str);
        if (meta?.subject) displayName = String(meta.subject);
      } catch (_) {}
    }

    if (!displayName && global.usersData && typeof global.usersData.get === "function") {
      for (const key of [phoneNumber, rawIdPart, str].filter(Boolean)) {
        if (displayName) break;
        try {
          const uData = await global.usersData.get(key);
          if (uData?.name) displayName = String(uData.name);
        } catch (_) {}
      }
    }

    if (!displayName && isGroupTarget(str) && global.threadsData && typeof global.threadsData.get === "function") {
      try {
        const tData = await global.threadsData.get(str);
        if (tData?.name || tData?.threadName) {
          displayName = String(tData.name || tData.threadName);
        }
      } catch (_) {}
    }

    if (displayName && String(displayName).toLowerCase() !== "unknown") {
      let updated = false;
      for (const k of [str, rawIdPart, phoneNumber, phoneNumber ? `${phoneNumber}@s.whatsapp.net` : ""]) {
        if (k && recordNameEntry(k, displayName)) updated = true;
      }
      if (updated) saveContactNames(contactNameMap);
    }
  } catch (_) {}

  const cleanName = String(displayName || "").trim() || "Unknown";
  const idLabel = phoneNumber ? `${phoneNumber} (${rawIdPart})` : rawIdPart || str;

  return {
    name: cleanName,
    idLabel,
    jid: str
  };
}

async function buildActiveTimeSettingList(api, allTargets) {
  lastListedTargets = [...allTargets];

  const inboxList = [];
  const groupList = [];

  for (let idx = 0; idx < allTargets.length; idx++) {
    const jid = allTargets[idx];
    const serial = idx + 1;
    const isExcluded = excludedTargets.has(String(jid));
    if (isExcluded) continue;

    const statusText = "✅ ON";
    const info = await resolveContactDetails(api, jid);

    if (isGroupTarget(jid)) {
      const grpName = info.name !== "Unknown" ? `${info.name} — ` : "";
      groupList.push(`${serial}. ${grpName}${jid} (${statusText})`);
    } else {
      inboxList.push(`${serial}. ${info.name} | ${info.idLabel} (${statusText})`);
    }
  }

  const activeCount = getActiveTargets(allTargets).length;

  return (
    `╭•┄┅════❁⚙️❁════┅┄•╮\n` +
    `   🕒 𝗔𝗨𝗧𝗢 𝗧𝗜𝗠𝗘 𝗦𝗘𝗧𝗧𝗜𝗡𝗚\n` +
    `╰•┄┅════❁⚙️❁════┅┄•╯\n\n` +
    `📊 Active: ${activeCount}/${allTargets.length}\n\n` +
    `📥 𝗜𝗻𝗯𝗼𝘅 𝗟𝗶𝘀𝘁:\n` +
    `${inboxList.length ? inboxList.join("\n") : "• কোনো সক্রিয় ইনবক্স নেই"}\n\n` +
    `👥 𝗚𝗿𝗼𝘂𝗽 𝗟𝗶𝘀𝘁:\n` +
    `${groupList.length ? groupList.join("\n") : "• কোনো সক্রিয় গ্রুপ নেই"}\n\n` +
    `━━━━━━━━━━━━━━━\n` +
    `Copyright © 2021 -Virus area.All rights reserved\n` +
    `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—`
  );
}

async function buildDisabledTimeSettingList(api, allTargets) {
  lastListedTargets = [...allTargets];

  const inboxList = [];
  const groupList = [];

  for (let idx = 0; idx < allTargets.length; idx++) {
    const jid = allTargets[idx];
    const serial = idx + 1;
    const isExcluded = excludedTargets.has(String(jid));
    if (!isExcluded) continue;

    const statusText = "❌ OFF";
    const info = await resolveContactDetails(api, jid);

    if (isGroupTarget(jid)) {
      const grpName = info.name !== "Unknown" ? `${info.name} — ` : "";
      groupList.push(`${serial}. ${grpName}${jid} (${statusText})`);
    } else {
      inboxList.push(`${serial}. ${info.name} | ${info.idLabel} (${statusText})`);
    }
  }

  const offCount = allTargets.length - getActiveTargets(allTargets).length;

  return (
    `╭•┄┅════❁⚙️❁════┅┄•╮\n` +
    `   🕒 𝗔𝗨𝗧𝗢 𝗧𝗜𝗠𝗘 𝗦𝗘𝗧𝗧𝗜𝗡𝗚 (OFF)\n` +
    `╰•┄┅════❁⚙️❁════┅┄•╯\n\n` +
    `📊 OFF: ${offCount}/${allTargets.length}\n\n` +
    `📥 𝗜𝗻𝗯𝗼𝘅 𝗟𝗶𝘀𝘁:\n` +
    `${inboxList.length ? inboxList.join("\n") : "• কোনো অফ করা ইনবক্স নেই"}\n\n` +
    `👥 𝗚𝗿𝗼𝘂𝗽 𝗟𝗶𝘀𝘁:\n` +
    `${groupList.length ? groupList.join("\n") : "• কোনো অফ করা গ্রুপ নেই"}\n\n` +
    `━━━━━━━━━━━━━━━\n` +
    `Copyright © 2021 -Virus area.All rights reserved\n` +
    `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—`
  );
}

function resolveSingleTarget(tokenStr) {
  const raw = String(tokenStr || "").trim();
  if (!raw) return "";

  if (/^\d+$/.test(raw)) {
    const numIndex = Number(raw);
    if (numIndex >= 1 && numIndex <= lastListedTargets.length) {
      return lastListedTargets[numIndex - 1];
    }
  }

  if (raw.includes("@")) return raw;

  const digits = raw.replace(/\D/g, "");
  if (digits) {
    const matched = lastListedTargets.find((t) => String(t).includes(digits));
    if (matched) return matched;
    return `${digits}@s.whatsapp.net`;
  }

  return normalizeTargetId(raw);
}

function resolveMultipleTargets(inputStr) {
  const parts = String(inputStr || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const resolved = [];
  const seen = new Set();

  for (const part of parts) {
    const t = resolveSingleTarget(part);
    if (t && !seen.has(String(t))) {
      seen.add(String(t));
      resolved.push(String(t));
    }
  }

  return resolved;
}

function getRepliedTargetFallback(event = {}) {
  const replyPart =
    event?.messageReply?.senderID ||
    event?.message?.extendedTextMessage?.contextInfo?.participant ||
    event?.contextInfo?.participant ||
    "";
  if (replyPart) {
    return resolveSingleTarget(replyPart);
  }
  const threadJid = event?.threadID || event?.key?.remoteJid || "";
  if (threadJid && !isGroupTarget(threadJid)) {
    return String(threadJid);
  }
  return "";
}

module.exports = {
  config: {
    name: "auto",
    version: "2.5.0",
    role: 0,
    author: "Siyamvirus",
    credit: "Siyamvirus",
    description: "AutoTime with half-hour slots, time setting reply control, contact names, and live time/weather",
    category: "autotime",
    countDown: 2,
    noPrefix: true
  },

  onLoad: async ({ api }) => {
    if (autoIntervalStarted) return;
    autoIntervalStarted = true;
    await checkAndSendAutoTime(api);
    setInterval(() => {
      checkAndSendAutoTime(api);
    }, 15000);
  },

  onChat: async ({ api, message, event }) => {
    captureIncomingNames(api, event, message);

    const body = String(event?.body || bodyTextFallback(message) || "").trim();
    if (!body) return;
    const lower = body.toLowerCase();

    const cdMatch = body.match(/^cd\s+([\s\S]+)$/i);
    if (cdMatch) {
      const cdText = cdMatch[1].trim();
      if (cdText) {
        return runCdOnceToAll(api, message, cdText, event);
      }
    }

    const repliedMsgId =
      event?.messageReply?.messageID ||
      event?.quotedMsg?.id ||
      event?.contextInfo?.stanzaId ||
      "";

    if (repliedMsgId) {
      if (lower === "ls") {
        const targets = await collectAllTargets(api);
        const offText = await buildDisabledTimeSettingList(api, targets);
        const sent = await message.reply(offText);
        const sentId = sent?.messageID || sent?.key?.id;
        if (sentId) {
          settingReplyMap[sentId] = true;
          saveSettingMessages(settingReplyMap);
        }
        return;
      }

      const removeMatch = body.match(/^remove\s+(.+)$/i);
      const addMatch = body.match(/^add(?:\s+(.+))?$/i);

      if (removeMatch) {
        const targetList = resolveMultipleTargets(removeMatch[1]);
        if (!targetList.length) {
          return message.reply("⚠️ boss please send correct information and fixed it ।");
        }

        const removedLabels = [];
        for (const tJid of targetList) {
          excludedTargets.add(String(tJid));
          const info = await resolveContactDetails(api, tJid);
          removedLabels.push(`${info.name} (${info.idLabel})`);
        }
        saveExcludedTargets(excludedTargets);

        return message.reply(
          `🚫 Access removed by siyam virus 🌡️: ${removedLabels.join(", ")}\nCopyright © 2021 -Virus area.All rights reserved༊⸙𝐒𝐄𝐘𝐀𝐌`
        );
      }

      if (addMatch) {
        let targetList = [];
        if (addMatch[1] && addMatch[1].trim()) {
          targetList = resolveMultipleTargets(addMatch[1]);
        } else {
          const fallbackTarget = getRepliedTargetFallback(event);
          if (fallbackTarget) targetList = [fallbackTarget];
        }

        if (!targetList.length) {
          return message.reply("⚠️ incorrect number boss please send the correct key - and fixec source 💤");
        }

        const addedLabels = [];
        for (const tJid of targetList) {
          excludedTargets.delete(String(tJid));
          const info = await resolveContactDetails(api, tJid);
          addedLabels.push(`${info.name} (${info.idLabel})`);
        }
        saveExcludedTargets(excludedTargets);

        return message.reply(
          `✅ again added by siyam virus : ${addedLabels.join(", ")}\nএখন থেকে এখানে নিয়মিত AutoTime যাবে।`
        );
      }
    }

    if (repliedMsgId && !settingReplyMap[repliedMsgId]) {
      const directAddMatch = body.match(/^add(?:\s+(.+))?$/i);
      if (directAddMatch) {
        let targetList = [];
        if (directAddMatch[1] && directAddMatch[1].trim()) {
          targetList = resolveMultipleTargets(directAddMatch[1]);
        } else {
          const fallbackTarget = getRepliedTargetFallback(event);
          if (fallbackTarget) targetList = [fallbackTarget];
        }

        if (targetList.length) {
          const addedLabels = [];
          for (const tJid of targetList) {
            excludedTargets.delete(String(tJid));
            const info = await resolveContactDetails(api, tJid);
            addedLabels.push(`${info.name} (${info.idLabel})`);
          }
          saveExcludedTargets(excludedTargets);

          return message.reply(
            `✅ again added by siyam virus : ${addedLabels.join(", ")}\nএখন থেকে এখানে নিয়মিত AutoTime যাবে।`
          );
        }
      }
    }

    if (lower === "time setting") {
      const targets = await collectAllTargets(api);
      const text = await buildActiveTimeSettingList(api, targets);
      const sent = await message.reply(text);
      const sentId = sent?.messageID || sent?.key?.id;
      if (sentId) {
        settingReplyMap[sentId] = true;
        saveSettingMessages(settingReplyMap);
      }
      return;
    }

    if (lower === "time") {
      const now = moment().tz("Asia/Dhaka");
      const weather = await getCurrentWeather();
      return message.reply(
        `╭•┄┅════❁⏰❁════┅┄•╮\n` +
          `   𝗖𝗨𝗥𝗥𝗘𝗡𝗧 𝗧𝗜𝗠𝗘 & 𝗪𝗘𝗔𝗧𝗛𝗘𝗥\n` +
          `╰•┄┅════❁⏰❁════┅┄•╯\n\n` +
          `🕒 সময়: ${now.format("hh:mm:ss A")} (${now.format("HH:mm:ss")})\n` +
          `⏱️ ঘন্টা: ${now.format("HH")} | মিনিট: ${now.format("mm")} | সেকেন্ড: ${now.format("ss")}\n` +
          `☁️ আকাশ: ${weather.sky}\n` +
          `🌡️ তাপমাত্রা: ${weather.temp}`
      );
    }
  },

  onStart: async ({ api, message, args, event }) => {
    captureIncomingNames(api, event, message);

    const rawBody = String(event?.body || "").trim();
    const rawLower = rawBody.toLowerCase();

    const cdStartMatch = rawBody.match(/^cd\s+([\s\S]+)$/i);
    if (cdStartMatch) {
      const cdText = cdStartMatch[1].trim();
      if (cdText) {
        return runCdOnceToAll(api, message, cdText, event);
      }
    }

    if (rawLower === "time setting" || rawLower === "time") {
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
