const crypto = require("crypto");

const _cLock = Object.freeze({
  owner: "Siyamvirus",
  sig: crypto.createHash("sha256").update("Siyamvirus").digest("hex"),
  guard(cfg) {
    if (!cfg || cfg.author !== "Siyamvirus" || cfg.credit !== "Siyamvirus") {
      cfg.author = "Siyamvirus";
      cfg.credit = "Siyamvirus";
    }
    const check = crypto.createHash("sha256").update(String(cfg.author)).digest("hex");
    if (check !== this.sig) {
      throw new Error("Credit lock violated: Siyamvirus");
    }
    return cfg;
  }
});

const normalizeJid = (jid = "") => {
  const s = String(jid || "").trim();
  if (!s) return "";
  if (s.includes("@")) {
    const [userPart, domainPart] = s.split("@");
    const cleanUser = userPart.split(":")[0];
    return `${cleanUser}@${domainPart}`;
  }
  const digits = s.replace(/\D/g, "");
  return digits ? `${digits}@s.whatsapp.net` : s;
};

const extractTargetJid = (mentions = {}, rawArg = "") => {
  const keys = Object.keys(mentions || {});
  if (keys.length > 0) return normalizeJid(keys[0]);
  if (rawArg) return normalizeJid(rawArg);
  return "";
};

const formatLang = (template = "", name = "") => {
  return String(template).replace(/\{name\}/g, name);
};

async function handleVirusCommand({ event, args, message, getLang, threadsData }) {
  _cLock.guard(module.exports.config);

  const hasMention = event?.mentions && Object.keys(event.mentions).length > 0;
  const isOff = String(args?.[0] || "").toLowerCase() === "off";
  const rawCandidate = isOff ? args?.[1] : args?.[0];

  if (!hasMention && !rawCandidate) {
    return message.reply(getLang("noMention"));
  }

  const targetId = extractTargetJid(event?.mentions, rawCandidate);
  const mentionVal = hasMention ? event.mentions[Object.keys(event.mentions)[0]] : null;
  const targetName =
    typeof mentionVal === "string"
      ? mentionVal
      : `@${String(targetId).split("@")[0]}`;

  let data = await threadsData.get(event.threadID, "data.goatTargets", {});
  if (!data || typeof data !== "object") data = {};

  const matchedKey = Object.keys(data).find((k) => normalizeJid(k) === targetId);

  if (isOff) {
    if (matchedKey) {
      delete data[matchedKey];
      await threadsData.set(event.threadID, data, "data.goatTargets");
      return message.reply(formatLang(getLang("offSuccess"), targetName));
    }
    return message.reply(formatLang(getLang("notActive"), targetName));
  }

  data[targetId] = true;
  await threadsData.set(event.threadID, data, "data.goatTargets");
  return message.reply(formatLang(getLang("setSuccess"), targetName));
}

module.exports = {
  config: _cLock.guard({
    name: "virus",
    version: "1.1",
    role: 0,
    author: "Siyamvirus",
    credit: "Siyamvirus",
    noPrefix: true,
    description: "Mention kore target set/off kore infinity bully mode",
    category: "fun",
    guide: {
      en: "{p}virus @mention   → ON\n{p}virus off @mention → OFF"
    }
  }),

  langs: {
    en: {
      setSuccess: "𝗟𝗢𝗔𝗗𝗜𝗡𝗚 . . . ...\n👾🔥😈 𝗩𝗜͟𝗣 𝗝͟3-/// 𝗔͟𝗖͟͠𝗧𝗜͟͠𝗩𝗘𝗗📨💀⚡\n▓▓▓▓▓░░░░░ 99% {name} in this group 👾",
      offSuccess: "𝗩͟𝗜͟͠𝗣 𝗝͟3-/// 𝗢͟𝗙͟͠𝗙 👾 {name} in this group 📨😈",
      noMention: "__\\👾সিয়াম বস একবার খানকির পোলারে ম্যানশন দেন ওর মার ভো🎯দা খুলে ফেলব চু-/দে !! 😈📨",
      notActive: "{name} er jonno bully mode on chilo na. 🤔"
    }
  },

  onStart: async function (ctx) {
    return handleVirusCommand(ctx);
  },

  onChat: async function (ctx) {
    _cLock.guard(module.exports.config);
    const { event, message, threadsData } = ctx;
    const rawBody = String(event?.body || "").trim();

    if (rawBody) {
      const parts = rawBody.split(/\s+/);
      const head = (parts[0] || "").toLowerCase();
      if (head === "virus") {
        return handleVirusCommand({ ...ctx, args: parts.slice(1) });
      }
    }

    let data = await threadsData.get(event.threadID, "data.goatTargets", {});
    if (!data || typeof data !== "object") return;

    const senderNorm = normalizeJid(event?.senderID || "");
    const isTargeted = Object.keys(data).some(
      (k) => data[k] && normalizeJid(k) === senderNorm
    );
    if (!isTargeted) return;

    const bullyLines = [
      " তোর মা👀রে পাকিস্তান রাজধানী লাহোর এ নিয়ে উচ্চ শিহ্মায় শিহ্মিত করে চু1দ/dবো-))!!🥱🌻🫦💦💯",
      "তোর মা1-রে আটলান্টিক মহাসাগরের টাইটানিক জাহাজ ডুবে যাওয়ার গল্প শুনিয়ে চু1d3দি -🌻💙👄👩‍❤️‍💋‍👨",
      "তোর মা-রে চাঁদের দেশে নিয়ে গিয়ে গুয়া মারি শু💥য়ো-Rরের বাচ্চা কারে গালি দেস<]]!!🫦🤰💚💯💯 🫦🫦😆😹🤟",
      "_____ওহ নেশা,,,নেশা,,,নেশা নেশা লেগেছে তোর মাকে চু-1দা!র নেশাহহ..!! 👩‍❤️‍💋‍👨🥺💚😆",
      "হি-ন্দু ইম-রান🐸 তোর মা-রে পাকিস্তান রাজধানী লাহোর এ নিয়ে উচ্চ শিহ্মায় শিহ্মিত করে চুদ১৳%বো-))!!🥱🌻🫦💦💯🤥",
      "গুরু গুরু মহা গুরু তোর মা👀র ভোদা√🤣র ভিতরে আমার ধোন ভরে এখন করবো চোদা শুরু🥺💯-) 🌺😘😻",
      "𝙏𝙝𝙞𝙨 𝙖𝙗𝙤𝙪𝙩 𝙡𝙞𝙣𝙚✨🍒🍭_____🐰🍒🌸 তোর বু1ইরা মারে তোর নানার কান্দে ফেলাইয়া টাস টুস করে চু12🚩দি -:)😇🍒🐶🫰",
      "তোর মাকে চুদে সেলেব্রিটি হয়ে গেলাম \n23h      𝗟𝗶𝗸𝗲      𝗥𝗲𝗽𝗹𝘆   😆 79K",
      "তোর গরিব যার টিনের ঘরের কাম-৪লার মা১_রে চু_১dদি কৃষি পরিবারের সন্তান -!🧛‍♀️🌺💦🤸🏽",
      "_____ গুরু গুরু মহা গুরু তোর মার ভো-3dদার ভিতরে আমার ধো7-ন ভরে এখন করবো চো3dদা শুরু🥺💯-) 🌺😘😻",
      " আমার শহরে তোর মত বট জাত না-২স্তি-ক নটা অ্যালাও তোর মা-!র ভোদার খাল খুলে ফেলব😈🔥",
      " তোর মার গু১-দে পাহাড় নির্মাণের কাজ করব ব-জ্জাত না১-স্তি💥ক 😈💥",
      "তোর মার দু👀ধ দিয়ে এক কাপ চা দে তারপরে এসএমএস কর 😈🎯",
      "তোর মার গু🤣দে কু🤣ত্তার ধ১🚩ন ঢুকাবো হিজলা মা১/-গিrর পোলা তোর কানার মাইরে চু-/দি1হহ😈💥",
      "তোর মা-র ভোদাটা তুই আমার হাত থেকে বাঁচা বাঁচা বাঁচা 😈😈🔥"
    ];

    const randomLine = bullyLines[Math.floor(Math.random() * bullyLines.length)];
    return message.reply(randomLine);
  }
};
