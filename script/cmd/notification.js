"use strict";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getRandomDelay = (min = 2500, max = 5000) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

function isValidChatJid(raw = "", botJid = "") {
  const jid = String(raw || "").trim();
  if (!jid) return false;

  const cleanBotNum = String(botJid).split(":")[0].split("@")[0];
  const cleanTargetNum = jid.split(":")[0].split("@")[0];

  if (
    jid.endsWith("@broadcast") ||
    jid.includes("status") ||
    jid.endsWith("@newsletter") ||
    jid === "0@s.whatsapp.net" ||
    (cleanBotNum && cleanBotNum === cleanTargetNum)
  ) {
    return false;
  }

  return (
    jid.endsWith("@g.us") ||
    jid.endsWith("@s.whatsapp.net") ||
    jid.endsWith("@lid")
  );
}

async function collectAllTargets(api, threadsData, usersData) {
  const map = new Map();
  const botJid = api?.sock?.user?.id || api?.getCurrentUserID?.() || "";

  const addTarget = (rawId) => {
    let tid = String(rawId || "").trim();
    if (!tid) return;
    if (/^\d+$/.test(tid)) {
      tid = `${tid}@s.whatsapp.net`;
    }
    if (isValidChatJid(tid, botJid) && !map.has(tid)) {
      map.set(tid, {
        threadID: tid,
        type: tid.endsWith("@g.us") ? "group" : "inbox"
      });
    }
  };

  if (threadsData && typeof threadsData.getAll === "function") {
    try {
      const saved = await threadsData.getAll();
      for (const item of saved || []) {
        addTarget(item?.threadID || item?.id);
      }
    } catch (_) {}
  }

  if (usersData && typeof usersData.getAll === "function") {
    try {
      const users = await usersData.getAll();
      for (const u of users || []) {
        addTarget(u?.userID || u?.id || u?.jid);
      }
    } catch (_) {}
  }

  if (api && typeof api.getThreadList === "function") {
    try {
      const list = await api.getThreadList(1000);
      for (const chat of list || []) {
        addTarget(chat?.threadID || chat?.id);
      }
    } catch (_) {}
  }

  if (api?.sock) {
    if (api.sock.chats && typeof api.sock.chats === "object") {
      for (const cid of Object.keys(api.sock.chats)) {
        addTarget(cid);
      }
    }
    if (api.sock.contacts && typeof api.sock.contacts === "object") {
      for (const cid of Object.keys(api.sock.contacts)) {
        addTarget(cid);
      }
    }
  }

  return [...map.values()];
}

async function resolveSenderName(usersData, event = {}, message = {}) {
  const uid = String(
    event?.senderID ||
      event?.key?.participant ||
      event?.author ||
      message?.senderID ||
      ""
  )
    .split(":")[0]
    .split("@")[0];

  if (usersData && uid) {
    try {
      if (typeof usersData.get === "function") {
        const info = await usersData.get(uid);
        if (info?.name) return String(info.name);
      }
      if (typeof usersData.getName === "function") {
        const n = await usersData.getName(uid);
        if (n) return String(n);
      }
    } catch (_) {}
  }

  return event?.pushName || message?.pushName || "Siyam";
}

async function sendToTarget(api, threadID, textBody) {
  if (api?.sock && typeof api.sock.sendMessage === "function") {
    await api.sock.sendMessage(threadID, { text: textBody });
    return;
  }
  if (typeof api?.sendMessage === "function") {
    await api.sendMessage(textBody, threadID);
    return;
  }
  throw new Error("No valid send method found");
}

let notiRunning = false;

async function executeNotification({
  message,
  api,
  event = {},
  args = [],
  threadsData,
  getLang,
  usersData,
  role = 0,
  rawOverride = ""
}) {
  if (Number(role) < 2) return;
  if (notiRunning) return;

  const t = (key, ...vals) => {
    if (typeof getLang === "function") return getLang(key, ...vals);
    let str = module.exports.langs.en[key] || "";
    vals.forEach((v, idx) => {
      str = str.replace(`%${idx + 1}`, v);
    });
    return str;
  };

  const reply = async (txt) => {
    if (typeof message?.reply === "function") return message.reply(txt);
    const jid = event?.threadID || event?.key?.remoteJid || message?.threadID;
    if (jid && typeof api?.sendMessage === "function") {
      return api.sendMessage(txt, jid, event?.messageID || event?.key);
    }
  };

  const rawBody = String(rawOverride || event?.body || message?.body || "").trim();
  let msgContent = Array.isArray(args) ? args.join(" ").trim() : "";

  if (!msgContent && rawBody) {
    const m = rawBody.match(/^(?:notification|noti)\s+([\s\S]+)$/i);
    if (m) msgContent = m[1].trim();
  }

  if (!msgContent) {
    return reply(t("missingMessage"));
  }

  notiRunning = true;
  try {
    const senderName = await resolveSenderName(usersData, event, message);
    const finalBody = `${t("notification")}━━━━━━━━━━━━━━━━\n${senderName}: ${msgContent}`;

    const allTargets = await collectAllTargets(api, threadsData, usersData);
    const groupCount = allTargets.filter((x) => x.type === "group").length;
    const inboxCount = allTargets.filter((x) => x.type === "inbox").length;

    await reply(
      `সিয়াম বস নোটিফিকেশন পাঠাচ্ছি 💋👑⚡\n\n📊 Total 💥: ${allTargets.length} টি (গ্রুপ: ${groupCount} | ইনবক্স: ${inboxCount})\n\n\nCopyright owner siyam virus 🦟`
    );

    let sendSuccess = 0;
    const sendError = [];

    for (let i = 0; i < allTargets.length; i++) {
      const target = allTargets[i];
      try {
        await sendToTarget(api, target.threadID, finalBody);
        sendSuccess++;
      } catch (e) {
        const errorDescription = e?.message || e?.errorDescription || "Unknown error";
        let err = sendError.find((item) => item.errorDescription === errorDescription);
        if (!err) {
          err = { errorDescription, threadIDs: [] };
          sendError.push(err);
        }
        err.threadIDs.push(target.threadID);
      }

      if (i < allTargets.length - 1) {
        if ((i + 1) % 15 === 0) {
          await delay(15000);
        } else {
          await delay(getRandomDelay(2500, 5000));
        }
      }
    }

    let resultMsg = "";
    if (sendSuccess > 0) {
      resultMsg += t("sentNotification", sendSuccess) + "\n";
    }

    if (sendError.length > 0) {
      resultMsg +=
        t(
          "errorSendingNotification",
          sendError.reduce((a, b) => a + b.threadIDs.length, 0),
          sendError
            .map((e) => `- ${e.errorDescription}\n  + ${e.threadIDs.join("\n  + ")}`)
            .join("\n")
        );
    }

    return reply(resultMsg.trim() || "Done");
  } finally {
    notiRunning = false;
  }
}

module.exports = {
  config: {
    name: "notification",
    aliases: ["noti"],
    version: "3.1",
    author: "Siyam",
    countDown: 5,
    role: 2,
    category: "owner",
    noPrefix: true
  },

  langs: {
    en: {
      missingMessage: "𝐄𝐧𝐭𝐞𝐫 𝐦𝐬𝐠 :- ❗❗🚩",
      notification:
        "╭•┄┅════❁🌺❁════┅┄•╮\n" +
        "❗🚨 𝐀𝐭𝐭𝐞𝐧𝐭𝐢𝐨𝐧 𝐚𝐥𝐥 📢\n" +
        "╰•┄┅════❁🌺❁════┅┄•╯\n\n",
      sentNotification: "✅ সফলভাবে %1 টি গ্রুপ ও ইনবক্সে নোটিফিকেশন পাঠানো হয়েছে!",
      errorSendingNotification: "❌ %1 টি চ্যাটে পাঠানো যায়নি:\n%2"
    }
  },

  onChat: async function (ctx) {
    const body = String(ctx?.event?.body || ctx?.message?.body || "").trim();
    if (!body) return;
    if (/^(?:notification|noti)(?:\s+|$)/i.test(body)) {
      return executeNotification({ ...ctx, rawOverride: body });
    }
  },

  onStart: async function (ctx) {
    return executeNotification(ctx);
  }
};
