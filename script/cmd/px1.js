"use strict";

const PX1_MSG =
  `সিয়াম বস কাজটা আমাকে করতে বাধ্য করলেন 😒 আপনার ফেস রিভিল করলাম  😩😩 এখন যদি কোনো মেয়ে ইমোশনাল ডায়লগ দিতে আসে তাকে কিন্তু আমি মেরে ফাটিয়ে ফেলবো 😤😤😤 \n` +
  ` ______ সরি বস লজ্জা পেয়েছে 👀😗\n\n` +
  `Copyright © 2021 -Virus area.All rights reserved\n` +
  `🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—`;

function safeStr(v) {
  if (v == null) return "";
  if (typeof v === "object") return String(v.id || v.jid || v.lid || v.userID || "");
  return String(v).trim();
}

function cleanId(raw = "") {
  return safeStr(raw).split(":")[0];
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
    name: "px1",
    aliases: [],
    version: "4.0",
    author: "Siyam",
    countDown: 2,
    role: 0,
    category: "fun",
    noPrefix: true
  },

  async onStart({ api, event, message }) {
    const ev = event || {};
    const sock = api?.sock || api;
    const threadID = safeStr(ev.threadID || ev.key?.remoteJid || "");

    const target = getRepliedUser(ev);
    if (!target) {
      if (message?.reply) return message.reply("কারও মেসেজে Reply দিয়ে `px1` লিখুন।");
      return;
    }

    const pp = await getPp(api, target);
    if (pp && sock?.sendMessage && threadID) {
      return sock.sendMessage(threadID, { image: { url: pp }, caption: PX1_MSG }, { quoted: ev });
    }
    if (pp && message?.reply) {
      return message.reply({ body: PX1_MSG, attachment: { url: pp } });
    }
    if (message?.reply) return message.reply(PX1_MSG);
  }
};
