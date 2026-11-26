"use strict";

const fs = require("fs");
const path = require("path");

const DB_DIR = path.join(__dirname, "cache");
const DB_FILE = path.join(DB_DIR, "siyam_cmd_limits.json");
const BT = String.fromCharCode(96);

const WARN_TEXT = "তুই তো প্রজা রাজার কমান্ড কিভাবে ব্যবহার করবি ? ☠️ আমার বস সিয়ামের কাছ থেকে পারমিশন নিয়ে আয় যা 👀🚩";

if (!global.__SIYAM_BLOCK_REPEAT_TRACKER__) global.__SIYAM_BLOCK_REPEAT_TRACKER__ = new Map();

function toSafeText(raw) {
  if (raw == null) return "";
  if (Array.isArray(raw)) return toSafeText(raw[0]);
  if (typeof raw === "object") {
    return String(raw.id || raw.jid || raw.userID || raw.threadID || "");
  }
  return String(raw);
}

function loadDB() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, '{"users":{}}');
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    return parsed && typeof parsed === "object" && parsed.users ? parsed : { users: {} };
  } catch {
    return { users: {} };
  }
}

function saveDB(data) {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function cleanId(raw = "") {
  const s = toSafeText(raw).trim();
  if (!s) return "";
  const p1 = s.split(":");
  const p2 = toSafeText(p1[0]).split("@");
  return toSafeText(p2[0]).replace(/[^0-9]/g, "");
}

function getAllSenderIds(ctx) {
  const ev = ctx?.event || {};
  const msg = ctx?.message || {};
  const rawList = [
    ev.senderID,
    ev.author,
    ev.participant,
    ev.key?.participant,
    ev.key?.remoteJid && !String(ev.key.remoteJid).endsWith("@g.us") ? ev.key.remoteJid : "",
    ev.threadID && !String(ev.threadID).endsWith("@g.us") ? ev.threadID : "",
    msg.senderID,
    msg.author
  ];
  const ids = new Set();
  for (const r of rawList) {
    const c = cleanId(r);
    if (c) ids.add(c);
  }
  return [...ids];
}

function findUserRule(ctx, usersMap) {
  const ids = getAllSenderIds(ctx);
  for (const id of ids) {
    if (usersMap[id]) return { key: id, rule: usersMap[id] };
  }
  return null;
}

function resolveCmdName(rawName) {
  const clean = toSafeText(rawName).trim().toLowerCase();
  if (!clean) return "";
  const cmds = global.GoatBot?.commands;
  if (cmds?.values) {
    for (const c of cmds.values()) {
      const n = toSafeText(c?.config?.name).toLowerCase();
      const aliases = Array.isArray(c?.config?.aliases) ? c.config.aliases.map(a => toSafeText(a).toLowerCase()) : [];
      if (n === clean || aliases.includes(clean)) {
        return n;
      }
    }
  }
  return clean;
}

function getLimitedCmdsList(rule) {
  if (!rule) return [];
  if (Array.isArray(rule.limited)) return rule.limited.map(x => String(x).trim().toLowerCase()).filter(Boolean);
  return [];
}

function shouldSendWarnOnSecondSameTry(trackerKey) {
  const state = global.__SIYAM_BLOCK_REPEAT_TRACKER__.get(trackerKey) || { stage: "FIRST_DONE", sameTries: 0 };

  if (state.stage === "FIRST_DONE") {
    state.stage = "WAIT_TWO";
    state.sameTries = 0;
    global.__SIYAM_BLOCK_REPEAT_TRACKER__.set(trackerKey, state);
    return true;
  }

  state.sameTries += 1;
  if (state.sameTries >= 2) {
    state.sameTries = 0;
    global.__SIYAM_BLOCK_REPEAT_TRACKER__.set(trackerKey, state);
    return true;
  }

  global.__SIYAM_BLOCK_REPEAT_TRACKER__.set(trackerKey, state);
  return false;
}

async function sendWarningReply(ctx) {
  const ev = ctx?.event || {};
  const tid = toSafeText(ev.threadID || ev.key?.remoteJid || ev.senderID || "").trim();
  if (ctx?.message && typeof ctx.message.reply === "function") {
    await ctx.message.reply(WARN_TEXT);
    return;
  }
  if (ctx?.api && typeof ctx.api.sendMessage === "function" && tid) {
    await ctx.api.sendMessage(WARN_TEXT, tid, ev);
    return;
  }
  if (ctx?.api?.sock && typeof ctx.api.sock.sendMessage === "function" && tid) {
    const quoted = ev.key ? { key: ev.key } : undefined;
    await ctx.api.sock.sendMessage(tid, { text: WARN_TEXT }, quoted ? { quoted } : undefined);
  }
}

// শুধু নির্দিষ্ট কমান্ড নাম সরাসরি limited লিস্টে থাকলেই ব্লক করবে
global.__SIYAM_CHECK_LIMIT__ = async function (ctx, cmdName) {
  try {
    const rawCmd = toSafeText(cmdName || ctx?.cmd?.config?.name || ctx?.commandName).trim().toLowerCase();
    const targetCmd = resolveCmdName(rawCmd);
    if (!targetCmd || targetCmd === "cmdaccess" || targetCmd === "limit") return false;

    // onChat থেকে আসা সাধারণ মেসেজ বা চ্যাট কলকে ব্লক করা থেকে বিরত রাখা
    if (ctx?.isChat === true || ctx?.handlerType === "onChat") return false;

    const usersMap = loadDB().users || {};
    const matched = findUserRule(ctx, usersMap);
    if (!matched) return false;

    const limited = getLimitedCmdsList(matched.rule);
    if (!limited.includes(targetCmd)) return false;

    const trackerKey = `${matched.key}__${targetCmd}`;
    if (shouldSendWarnOnSecondSameTry(trackerKey)) {
      await sendWarningReply(ctx);
    }
    return true;
  } catch {
    return false;
  }
};

function getAllCmds() {
  const cmds = global.GoatBot?.commands;
  const list = [];
  if (cmds?.values) {
    for (const c of cmds.values()) {
      if (c?.config?.name) {
        list.push({
          name: String(c.config.name).toLowerCase(),
          aliases: Array.isArray(c.config.aliases) ? c.config.aliases.map(a => toSafeText(a).toLowerCase()) : [],
          cat: c.config.category || "general"
        });
      }
    }
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

function parseCmds(str, all) {
  const out = new Set();
  const cleanedStr = toSafeText(str).replace(/^(?:cmd|cmds|command)\s+/i, "");
  for (const p of cleanedStr.split(",").map(s => s.trim()).filter(Boolean)) {
    if (p.includes("-")) {
      const [a, b] = p.split("-").map(n => parseInt(n.trim(), 10));
      if (!isNaN(a) && !isNaN(b)) {
        for (let i = Math.max(1, Math.min(a, b)); i <= Math.min(all.length, Math.max(a, b)); i++) {
          if (all[i - 1]) out.add(all[i - 1].name);
        }
      }
    } else {
      const i = parseInt(p, 10);
      if (!isNaN(i) && i >= 1 && i <= all.length) {
        if (all[i - 1]) out.add(all[i - 1].name);
      } else {
        const f = all.find(c => c.name === p.toLowerCase() || c.aliases.includes(p.toLowerCase()));
        if (f) out.add(f.name);
      }
    }
  }
  return [...out];
}

async function getChats(api, threadsData, usersData) {
  const map = new Map();
  const botNum = cleanId(api?.sock?.user?.id || api?.getCurrentUserID?.() || "");
  const add = async (raw, name = "") => {
    const jid = toSafeText(raw).trim();
    if (!jid || jid.endsWith("@broadcast") || jid.includes("status") || jid.endsWith("@newsletter") || jid === "0@s.whatsapp.net") return;
    const num = cleanId(jid);
    if (!num || num === botNum) return;
    const isGroup = jid.endsWith("@g.us");
    const key = isGroup ? jid : num;
    if (!map.has(key)) {
      let n = toSafeText(name).trim();
      try {
        if (!n && isGroup && threadsData?.get) n = toSafeText((await threadsData.get(jid))?.threadName || "");
        if (!n && !isGroup && usersData?.get) n = toSafeText((await usersData.get(num))?.name || "");
      } catch {}
      if (!n && api?.sock?.contacts?.[jid]) {
        n = toSafeText(api.sock.contacts[jid].name || api.sock.contacts[jid].notify || "");
      }
      map.set(key, { id: key, isGroup, name: n || (isGroup ? "Group" : "User"), number: isGroup ? "Group" : num });
    }
  };
  try {
    for (const t of (await threadsData?.getAll?.()) || []) {
      await add(t?.threadID || t?.id, t?.threadName || t?.name);
    }
  } catch {}
  try {
    for (const u of (await usersData?.getAll?.()) || []) {
      const id = toSafeText(u?.userID || u?.id || "");
      if (!id) continue;
      await add(id.includes("@") ? id : `${id}@s.whatsapp.net`, u?.name);
    }
  } catch {}
  try {
    for (const c of (await api?.getThreadList?.(500)) || []) {
      await add(c?.threadID || c?.id, c?.name || c?.subject);
    }
  } catch {}
  if (api?.sock?.chats) {
    for (const [k, v] of Object.entries(api.sock.chats)) {
      await add(k, v?.subject || v?.name);
    }
  }
  const arr = [...map.values()];
  return [...arr.filter(x => !x.isGroup), ...arr.filter(x => x.isGroup)];
}

function buildLimitedListMessage() {
  const entries = Object.entries(loadDB().users || {});
  if (!entries.length) {
    return { empty: true, text: "📭 বর্তমানে কারো ওপর কোনো কমান্ড লিমিট নেই!\n\n👑 *Copyright Owner: Siyam*", list: [] };
  }
  let msg = `╭━━〔 🔒 𝐋𝐈𝐌𝐈𝐓𝐄𝐃 𝐔𝐒𝐄𝐑𝐒 (${entries.length}) 🔒 〕━━╮\n\n`;
  entries.forEach(([uid, inf], i) => {
    const limitedList = getLimitedCmdsList(inf);
    const limitedText = limitedList.length ? limitedList.join(", ") : "None";
    msg += `🔹 *${i + 1}. ${inf.name || "User"}*\n 📱 ${BT}${uid}${BT}\n 🚫 Limited: ${limitedText}\n\n`;
  });
  msg += `💡 রিপ্লাইয়ে ${BT}remove 1${BT} লিখুন লিমিট রিমুভ করতে।\n👑 *Copyright Owner: Siyam*`;
  return { empty: false, text: msg, list: entries };
}

function removeUserByIndexOrTarget(idxOneBased, fallbackTarget) {
  const db = loadDB();
  const entries = Object.entries(db.users || {});
  const idx = idxOneBased - 1;
  if (idx >= 0 && idx < entries.length) {
    const [uid, inf] = entries[idx];
    delete db.users[uid];
    saveDB(db);
    return { uid, name: inf?.name || "User" };
  }
  if (fallbackTarget && !fallbackTarget.isGroup && db.users[fallbackTarget.number]) {
    const inf = db.users[fallbackTarget.number];
    delete db.users[fallbackTarget.number];
    saveDB(db);
    return { uid: fallbackTarget.number, name: inf?.name || fallbackTarget.name || "User" };
  }
  return null;
}

module.exports = {
  config: {
    name: "cmdaccess",
    aliases: ["limit"],
    version: "3.1",
    author: "Siyam",
    countDown: 2,
    role: 2,
    category: "owner",
    noPrefix: true
  },

  async onStart({ message, event, args, commandName }) {
    const reply = (t, cb) => message.reply(t, cb);
    const body = toSafeText(event?.body).trim();
    const sub = toSafeText(args?.[0]).toLowerCase();

    if (/^cmd\s+access$/i.test(body) || sub === "access") {
      const allCmds = getAllCmds();
      if (!allCmds.length) return reply("❌ কোনো কমান্ড পাওয়া যায়নি!");
      let msg = `╭━━〔 👑 𝐒𝐈𝐘𝐀𝐌 𝐂𝐌𝐃 𝐏𝐀𝐍𝐄𝐋 👑 〕━━╮\n┃ 📦 মোট কমান্ড: ${allCmds.length} টি\n╰━━━━━━━━━━━━━━━━━━━━━━╯\n\n`;
      allCmds.forEach((c, i) => {
        msg += `💠 *${String(i + 1).padStart(2, "0")}.* ${BT}${c.name}${BT} _(${c.cat})_\n`;
      });
      msg += `\n💡 রিপ্লাইয়ে ${BT}cmd limit${BT} লিখুন ইউজার লিস্ট দেখতে।\n👑 *Copyright Owner: Siyam*`;
      return reply(msg, (err, info) => {
        if (!err && info?.messageID) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: this.config.name,
            messageID: info.messageID,
            author: event.senderID,
            step: "CMD",
            allCmds
          });
        }
      });
    }

    if (/^limit\s+show$/i.test(body) || (commandName === "limit" && sub === "show")) {
      const built = buildLimitedListMessage();
      if (built.empty) return reply(built.text);
      return reply(built.text, (err, info) => {
        if (!err && info?.messageID) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: this.config.name,
            messageID: info.messageID,
            author: event.senderID,
            step: "SHOW_REMOVE",
            limitedList: built.list
          });
        }
      });
    }
  },

  async onChat(ctx) {
    if (Number(ctx?.role || 0) < 2) return;
    const b = toSafeText(ctx?.event?.body).trim();
    if (/^cmd\s+access$/i.test(b)) return this.onStart({ ...ctx, args: ["access"], commandName: "cmdaccess" });
    if (/^limit\s+show$/i.test(b)) return this.onStart({ ...ctx, args: ["show"], commandName: "limit" });
  },

  async onReply({ message, event, Reply, api, threadsData, usersData }) {
    if (event.senderID !== Reply.author) return;
    const txt = toSafeText(event?.body).trim();
    const reply = (t, cb) => message.reply(t, cb);

    if (Reply.step === "SHOW_REMOVE") {
      const rem = txt.match(/^(?:remove|unlimit)\s+(\d+)$/i);
      if (!rem) return;
      const num = parseInt(rem[1], 10);
      const removed = removeUserByIndexOrTarget(num, null);
      const entries = Object.entries(loadDB().users || {});
      if (!removed) return reply(`❌ ১ থেকে ${Math.max(1, entries.length)} এর মধ্যে নম্বর দিন!`);
      return reply(`✅ *Limit Removed!*\n👤 *User:* ${removed.name} (${BT}${removed.uid}${BT})\n🔓 এখন সে সব কমান্ড ব্যবহার করতে পারবে।\n\n👑 *Copyright Owner: Siyam*`);
    }

    if (Reply.step === "CMD" && /^cmd\s+limit$/i.test(txt)) {
      const targets = await getChats(api, threadsData, usersData);
      if (!targets.length) return reply("❌ কোনো ইনবক্স বা গ্রুপ পাওয়া যায়নি!");
      const inb = targets.filter(x => !x.isGroup), grp = targets.filter(x => x.isGroup);
      let msg = `╭━━〔 🌐 𝐂𝐇𝐀𝐓 & 𝐔𝐒𝐄𝐑 𝐋𝐈𝐒𝐓 🌐 〕━━╮\n┃ 👤 ইনবক্স: ${inb.length} | 👥 গ্রুপ: ${grp.length}\n╰━━━━━━━━━━━━━━━━━━━━━━╯\n\n`;
      if (inb.length) {
        msg += "━━〔 📱 𝐈𝐍𝐁𝐎𝐗 〕━━\n";
        targets.forEach((t, i) => {
          if (!t.isGroup) msg += `🔹 *${String(i + 1).padStart(2, "0")}.* ${t.name} (${BT}${t.number}${BT})\n`;
        });
      }
      if (grp.length) {
        msg += "\n━━〔 👥 𝐆𝐑𝐎𝐔𝐏𝐒 〕━━\n";
        targets.forEach((t, i) => {
          if (t.isGroup) msg += `🔸 *${String(i + 1).padStart(2, "0")}.* ${t.name}\n`;
        });
      }
      msg += `\n🎯 রিপ্লাই দিন:\n👉 ${BT}limit [নং] 7,2,5${BT} বা ${BT}limit [নং] 1-21${BT}\n🔓 ${BT}unlimit [নং]${BT}\n👑 *Copyright Owner: Siyam*`;
      return reply(msg, (err, info) => {
        if (!err && info?.messageID) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: this.config.name,
            messageID: info.messageID,
            author: event.senderID,
            step: "USER",
            allCmds: Reply.allCmds,
            targets
          });
        }
      });
    }

    if (Reply.step === "USER") {
      const un = txt.match(/^(?:unlimit|remove)\s+(\d+)$/i);
      if (un) {
        const num = parseInt(un[1], 10);
        const t = Array.isArray(Reply.targets) ? Reply.targets[num - 1] : null;
        const removed = removeUserByIndexOrTarget(num, t);
        if (!removed) return reply("❌ সঠিক নম্বর দিন!");
        return reply(`✅ *Limit Removed:* ${removed.name} (${BT}${removed.uid}${BT})\n👑 *Copyright Owner: Siyam*`);
      }
      const lim = txt.match(/^limit\s+(\d+)\s+(.+)$/i);
      if (lim) {
        const t = Reply.targets[parseInt(lim[1], 10) - 1];
        if (!t || t.isGroup) return reply("❌ সঠিক ইনবক্স ইউজার নম্বর দিন!");
        const limited = parseCmds(lim[2], Reply.allCmds);
        if (!limited.length) return reply(`❌ সঠিক কমান্ড নম্বর বা রেঞ্জ দিন! যেমন: ${BT}limit 6 7,2,5${BT} বা ${BT}limit 6 1-21${BT}`);
        const db = loadDB();
        db.users[t.number] = { name: t.name, limited };
        saveDB(db);
        return reply(`✅ *Limit Set!*\n👤 *User:* ${t.name} (${BT}${t.number}${BT})\n🚫 *Limited (${limited.length}):* ${limited.join(", ")}\n✅ বাকি সব কমান্ড চালু আছে।\n\n👑 *Copyright Owner: Siyam*`);
      }
    }
  }
};
