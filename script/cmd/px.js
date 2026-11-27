"use strict";

const MY_IDS = new Set([
  "186561081684123",
  "186561081684123@lid",
  "186561081684123@s.whatsapp.net",
  "8801940984562",
  "01940984562"
]);

const PX_MSG =
  `সিয়াম বস এই  বলদার পিক 😒🤣 \n` +
  `দেখেই বোঝা যাচ্ছে সে খুব কষ্টে আছে ওর একটা জিএফ ম্যানেজ করে দাও বাড়া😩\n` +
  `Copyright © 2021 -Virus area.All rights reserved\n` +
  `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—`;

function safeStr(v) {
  if (v == null) return "";
  if (typeof v === "object") return String(v.id || v.jid || v.lid || v.userID || "");
  return String(v).trim();
}

function cleanId(raw = "") {
  return safeStr(raw).split(":")[0];
}

function isMe(event = {}) {
  if (event?.key?.fromMe) return true;
  const list = [
    event?.senderID,
    event?.participant,
    event?.key?.participant,
    event?.key?.participantPn,
    event?.key?.participantAlt,
    event?.key?.remoteJidAlt,
    event?.key?.remoteJid
  ];
  for (const x of list) {
    const id = cleanId(x);
    if (!id) continue;
    const digits = id.split("@")[0].replace(/[^0-9]/g, "");
    if (MY_IDS.has(id) || MY_IDS.has(digits)) return true;
  }
  return false;
}

function getRepliedUser(event = {}) {
  const ctx =
    event?.message?.extendedTextMessage?.contextInfo ||
    event?.message?.contextInfo ||
    {};
  const target =
    event?.messageReply?.senderID ||
    ctx?.participant ||
    event?.mentions?.[0] ||
    "";
  return cleanId(target);
}

async function getPp(api, jid) {
  const sock = api?.sock || api;
  const tries = [jid];
  const num = jid.split("@")[0].replace(/[^0-9]/g, "");
  if (num && !jid.endsWith("@s.whatsapp.net")) tries.push(`${num}@s.whatsapp.net`);

  for (const t of tries) {
    for (const fn of [
      () => api?.getProfilePictureUrl?.(t, "image"),
      () => sock?.profilePictureUrl?.(t, "image"),
      () => sock?.profilePictureUrl?.(t)
    ]) {
      try {
        const u = await fn();
        if (u) return u;
      } catch {}
    }
  }
  return null;
}

module.exports = {
  config: {
    name: "px",
    aliases: [],
    version: "4.0",
    author: "Siyam",
    countDown: 2,
    role: 0,
    category: "owner",
    noPrefix: true
  },

  async onStart({ api, event, message }) {
    const ev = event || {};
    const sock = api?.sock || api;
    const threadID = safeStr(ev.threadID || ev.key?.remoteJid || "");

    if (!isMe(ev)) return;

    const target = getRepliedUser(ev);
    if (!target) {
      if (message?.reply) return message.reply("কারও মেসেজে Reply দিয়ে `px` লিখুন।");
      return;
    }

    const pp = await getPp(api, target);
    if (pp && sock?.sendMessage && threadID) {
      return sock.sendMessage(threadID, { image: { url: pp }, caption: PX_MSG }, { quoted: ev });
    }
    if (pp && message?.reply) {
      return message.reply({ body: PX_MSG, attachment: { url: pp } });
    }
    if (message?.reply) return message.reply(PX_MSG);
  }
};
