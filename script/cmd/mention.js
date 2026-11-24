"use strict";

const _sv_c = "Copyright © 2021 -Virus area.All rights reserved siyam virus";
const _sv_k = "siyam-virus";
const _sv_t = ["01940984562", "8801940984562"];

const _sv_r = [
  "____👀😌\n\nসিয়াম বস এখন বিজি আছে যা বলার আমাকে বল বস অনেক বিজি______\n\n🏴‍☠️⚡",
  "╭────────────◊\n বস কই তুমি দেখো তোমাকে এক বলদা মেনশন করে 😌❤️‍🩹\n╰─────────",
  "এতবার মেনশন না দিয়ে বসের ইনবক্সে সরাসরি চলে যাও আর মেয়ে হলে ইগনোর থাকো😌⚡❤️‍🩹",
  "╭────────────◊\n বস কই তুমি দেখো তোমাকে এক বলদা মেনশন করে 😌❤️‍🩹\n╰─────────🚩🕸️",
  "🕸️👾\n\nমেনশন দিশ না সিয়াম বস আমার সাথে বিজি আছে অনেক!!❤️‍🩹😌👀 বারবার মেনশন দিস কেন বস এখন তোকে রিপ্লাই দিবে না বস এখন আমাকে নিয়ে চিপায় বিজি\n⚡🚩",
  "🕸️👀যেকোনো প্রয়োজনে আমার বস সিয়ামকে নক দিন বসের আইডি লিংক নিচে দেওয়া আছে\n\n⚠️👑 [https://www.facebook.com/profile.php?id=100000259245536]🕸️🚩"
];

function _sv_h(s) {
  return Buffer.from(String(s || ""), "utf8").toString("base64");
}

function _sv_v(cfg) {
  const e1 = "Q29weXJpZ2h0IMKpIDIwMjEgLVZpcnVzIGFyZWEuQWxsIHJpZ2h0cyByZXNlcnZlZCBzaXlhbSB2aXJ1cw==";
  const e2 = "c2l5YW0tdmlydXM=";
  const ok1 = _sv_h(_sv_c) === e1;
  const ok2 = _sv_h(_sv_k) === e2;
  const ok3 = _sv_h(cfg?.author) === e2 && _sv_h(cfg?.credits) === e2 && _sv_h(cfg?.credit) === e2;
  const ok4 = _sv_h(cfg?.copyright) === e1;
  const ok5 = Array.isArray(_sv_t) && _sv_t.some((x) => String(x).includes("1940984562"));
  return ok1 && ok2 && ok3 && ok4 && ok5;
}

function _sv_g(cfg) {
  if (!_sv_v(cfg)) {
    throw new Error(_sv_c);
  }
}

function _sv_m(ev = {}, msg = {}) {
  const out = new Set();
  const pool = [
    ev?.mentionedJid,
    ev?.mentions,
    ev?.message?.extendedTextMessage?.contextInfo?.mentionedJid,
    ev?.contextInfo?.mentionedJid,
    msg?.mentionedJid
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

function _sv_chk(api, ev = {}, msg = {}) {
  const jids = _sv_m(ev, msg);
  const txt = String(ev?.body || msg?.body || "");
  const set = new Set(_sv_t.map((n) => String(n).replace(/\D/g, "")).filter(Boolean));
  const bId = String(api?.sock?.user?.id || api?.sock?.user?.lid || "");
  const bNum = bId.split(":")[0].split("@")[0].replace(/\D/g, "");
  if (bNum) set.add(bNum);

  for (const j of jids) {
    const d = String(j).split(":")[0].split("@")[0].replace(/\D/g, "");
    if (!d) continue;
    for (const t of set) {
      if (d === t || d.endsWith(t) || t.endsWith(d)) return true;
    }
  }

  return txt.replace(/\D/g, "").includes("1940984562");
}

const _sv_mod = {
  config: {
    name: "mentionreply",
    version: "1.4.2",
    role: 0,
    permission: 0,
    author: "siyam-virus",
    credits: "siyam-virus",
    credit: "siyam-virus",
    copyright: "Copyright © 2021 -Virus area.All rights reserved siyam virus",
    description: "Auto reply when Siyam is mentioned in WhatsApp groups",
    prefix: false,
    noPrefix: true,
    category: "auto",
    usages: "",
    cooldowns: 3,
    countDown: 3
  },

  onStart: async function ({ message }) {
    _sv_g(_sv_mod.config);
    if (typeof message?.reply === "function") {
      return message.reply(`✅ Active\n${_sv_c}`);
    }
  },

  onChat: async function ({ api, message, event }) {
    _sv_g(_sv_mod.config);
    const tid = event?.threadID || event?.key?.remoteJid || message?.threadID;
    if (!tid) return;
    const grp = String(tid).endsWith("@g.us") || Boolean(event?.isGroup);
    if (!grp) return;
    if (!_sv_chk(api, event, message)) return;

    const pick = _sv_r[Math.floor(Math.random() * _sv_r.length)];
    const finalMsg = `${pick}\n\n${_sv_c}`;

    if (typeof message?.reply === "function") {
      return message.reply(finalMsg);
    }
    if (typeof api?.sendMessage === "function") {
      return api.sendMessage(finalMsg, tid, event?.messageID || event?.key);
    }
  }
};

module.exports = _sv_mod;
