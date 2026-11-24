"use strict";

const COPYRIGHT_TEXT = "Copyright © 2021 -Virus area.All rights reserved siyam virus";
const TARGET_NUMBERS = ["01940984562", "8801940984562"];

const AUTO_REPLIES = [
  "____👀😌\n\nসিয়াম বস এখন বিজি আছে যা বলার আমাকে বল বস অনেক বিজি______\n\n🏴‍☠️⚡",
  "╭────────────◊\n বস কই তুমি দেখো তোমাকে এক বলদা মেনশন করে 😌❤️‍🩹\n╰─────────",
  "এতবার মেনশন না দিয়ে বসের ইনবক্সে সরাসরি চলে যাও আর মেয়ে হলে ইগনোর থাকো😌⚡❤️‍🩹",
  "╭────────────◊\n বস কই তুমি দেখো তোমাকে এক বলদা মেনশন করে 😌❤️‍🩹\n╰─────────🚩🕸️",
  "🕸️👾\n\nমেনশন দিশ না সিয়াম বস আমার সাথে বিজি আছে অনেক!!❤️‍🩹😌👀 বারবার মেনশন দিস কেন বস এখন তোকে রিপ্লাই দিবে না বস এখন আমাকে নিয়ে চিপায় বিজি\n⚡🚩",
  "🕸️👀যেকোনো প্রয়োজনে আমার বস সিয়ামকে নক দিন বসের আইডি লিংক নিচে দেওয়া আছে\n\n⚠️👑 [https://www.facebook.com/profile.php?id=100000259245536]🕸️🚩"
];

function extractMentionedJids(event = {}, message = {}) {
  const out = new Set();
  const pool = [
    event?.mentionedJid,
    event?.mentions,
    event?.message?.extendedTextMessage?.contextInfo?.mentionedJid,
    event?.contextInfo?.mentionedJid,
    message?.mentionedJid
  ];

  for (const item of pool) {
    if (!item) continue;
    if (Array.isArray(item)) {
      for (const v of item) {
        if (typeof v === "string") out.add(v);
        else if (v?.jid) out.add(v.jid);
        else if (v?.id) out.add(v.id);
      }
    } else if (typeof item === "object") {
      for (const [k, v] of Object.entries(item)) {
        if (typeof v === "string") out.add(v);
        if (k) out.add(k);
      }
    }
  }
  return [...out];
}

function isTargetMentioned(api, event = {}, message = {}) {
  const jids = extractMentionedJids(event, message);
  const text = String(event?.body || message?.body || "");
  const targets = new Set(
    TARGET_NUMBERS.map((n) => String(n).replace(/\D/g, "")).filter(Boolean)
  );

  const botId = String(api?.sock?.user?.id || api?.sock?.user?.lid || "");
  const botNum = botId.split(":")[0].split("@")[0].replace(/\D/g, "");
  if (botNum) targets.add(botNum);

  for (const jid of jids) {
    const digits = String(jid).split(":")[0].split("@")[0].replace(/\D/g, "");
    if (!digits) continue;
    for (const t of targets) {
      if (digits === t || digits.endsWith(t) || t.endsWith(digits)) {
        return true;
      }
    }
  }

  return text.replace(/\D/g, "").includes("1940984562");
}

module.exports = {
  config: {
    name: "mentionreply",
    version: "1.4.3",
    role: 0,
    permission: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    description: "Auto reply when Siyam is mentioned in WhatsApp groups",
    prefix: false,
    noPrefix: true,
    category: "auto",
    usages: "",
    cooldowns: 3,
    countDown: 3
  },

  onStart: async function ({ message }) {
    if (typeof message?.reply === "function") {
      return message.reply(`✅ Active\n${COPYRIGHT_TEXT}`);
    }
  },

  onChat: async function ({ api, message, event }) {
    const tid = event?.threadID || event?.key?.remoteJid || message?.threadID;
    if (!tid) return;

    const isGroup = String(tid).endsWith("@g.us") || Boolean(event?.isGroup);
    if (!isGroup) return;
    if (!isTargetMentioned(api, event, message)) return;

    const pick = AUTO_REPLIES[Math.floor(Math.random() * AUTO_REPLIES.length)];
    const finalMsg = `${pick}\n\n${COPYRIGHT_TEXT}`;

    if (typeof message?.reply === "function") {
      return message.reply(finalMsg);
    }
    if (typeof api?.sendMessage === "function") {
      return api.sendMessage(finalMsg, tid, event?.messageID || event?.key);
    }
  }
};
