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

function isInboxChat(ctx) {
  const ev = ctx?.event || {};
  const remote = toSafeText(ev.threadID || ev.key?.remoteJid || ev.chatID || "").trim();
  if (!remote) return false;
  if (remote.endsWith("@g.us")) return false;
  if (ev.isGroup === true) return false;
  return true;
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
  const pushName = toSafeText(ctx?.event?.pushName || ctx?.message?.pushName || "").trim().toLowerCase();
  if (pushName && pushName !== "user" && pushName !== "unknown") {
    for (const [k, v] of Object.entries(usersMap)) {
      if (v && toSafeText(v.name).trim().toLowerCase() === pushName) {
        return { key: k, rule: v };
      }
    }
  }
  return null;
}

function extractAttemptedCmdName(ctx, cmdName) {
  const direct = toSafeText(cmdName || ctx?.commandName || ctx?.cmd?.config?.name).trim().toLowerCase();
  if (direct) return direct;
  const body = toSafeText(ctx?.event?.body || ctx?.event?.text || "").trim();
  if (!body) return "";
  const prefix = toSafeText(ctx?.prefix || global.GoatBot?.config?.prefix || "");
  let raw = body;
  if (prefix && raw.startsWith(prefix)) {
    raw = raw.slice(prefix.length).trim();
  }
  const firstWord = raw.split(/\s+/)[0]?.toLowerCase() || "";
  if (!firstWord) return "";
  const cmds = global.GoatBot?.commands;
  if (cmds?.values) {
    for (const c of cmds.values()) {
      const n = toSafeText(c?.config?.name).toLowerCase();
      const aliases = Array.isArray(c?.config?.aliases) ? c.config.aliases.map(a => toSafeText(a).toLowerCase()) : [];
      if (n === firstWord || aliases.includes(firstWord)) {
        return n;
      }
    }
  }
  return firstWord;
}

// প্রথমবার ওয়ার্নিং দেবে; এরপর একই ব্লকড কমান্ড ২ বার টাইপ করলে (অর্থাৎ gap 1 রেখে next cycle-এ) আবার ওয়ার্নিং দেবে
function shouldSendWarnOnSecondSameTry(trackerKey) {
  const state = global.__SIYAM_BLOCK_REPEAT_TRACKER__.get(trackerKey) || { stage: "FIRST_DONE", sameTries: 0 };

  if (state.stage === "FIRST_DONE") {
    // একদম প্রথমবার কমান্ড দিলে ওয়ার্নিং যাবে, এরপর অপেক্ষা করবে ২ বার একই কমান্ড দেওয়ার জন্য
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

global.__SIYAM_CHECK_LIMIT__ = async function (ctx, cmdName) {
  try {
    const usersMap = loadDB().users || {};
    const matched = findUserRule(ctx, usersMap);
    if (!matched) return false;

    const allowed = Array.isArray(matched.rule.allowed)
      ? matched.rule.allowed.map(x => String(x).toLowerCase())
      : [];

    const name = extractAttemptedCmdName(ctx, cmdName);
    if (name === "cmdaccess" || name === "limit") return false;

    const isBlockedCmd = isInboxChat(ctx)
      ? !(name && allowed.includes(name))
      : Boolean(name && !allowed.includes(name));

    if (!isBlockedCmd) return false;

    const trackerKey = `${matched.key}__${name || "raw"}`;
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

function installGuard() {
  const cmds = global.GoatBot?.commands;
  if (!cmds?.values) return;
  for (const cmd of cmds.values()) {
    if (!cmd || cmd.config?.name === "cmdaccess" || cmd.__siyamW) continue;
    for (const h of ["onStart", "onChat"]) {
      if (typeof cmd[h] === "function") {
        const orig = cmd[h];
        cmd[h] = async function (ctx) {
          try {
            const blocked = await global.__SIYAM_CHECK_LIMIT__({ ...(ctx || {}), cmd }, cmd.config?.name);
            if (blocked) return null;
          } catch {}
          return orig.apply(this, arguments);
        };
      }
    }
    cmd.__siyamW = true;
  }
}

function buildLimitedListMessage() {
  const entries = Object.entries(loadDB().users || {});
  if (!entries.length) {
    return { empty: true, text: "📭 বর্তমানে কারো ওপর কোনো কমান্ড লিমিট নেই!\n\n👑 *Copyright Owner: Siyam*", list: [] };
  }
  let msg = `╭━━〔 🔒 𝐋𝐈𝐌𝐈𝐓𝐄𝐃 𝐔𝐒𝐄𝐑𝐒 (${entries.length}) 🔒 〕━━╮\n\n`;
  entries.forEach(([uid, inf], i) => {
    const allowedText = Array.isArray(inf.allowed) && inf.allowed.length ? inf.allowed.join(", ") : "None";
    msg += `🔹 *${i + 1}. ${inf.name || "User"}*\n 📱 ${BT}${uid}${BT}\n ✅ Allowed: ${allowedText}\n\n`;
  });
  msg += `💡 রিপ্লাইয়ে ${BT}remove 1${BT} লিখুন লিমিট রিমুভ করতে।\n👑 *Copyright Owner: Siyam*`;
  return { empty: false, text: msg, list: entries };
}

module.exports = {
  config: {
    name: "cmdaccess",
    aliases: ["limit"],
    version: "1.8",
    author: "Siyam",
    countDown: 2,
    role: 2,
    category: "owner",
    noPrefix: true
  },

  onLoad() {
    installGuard();
    setTimeout(installGuard, 2000);
    setTimeout(installGuard, 5000);
  },

  async onStart({ message, event, args, commandName }) {
    installGuard();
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
    installGuard();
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
      const entries = Object.entries(loadDB().users || {});
      const idx = parseInt(rem[1], 10) - 1;
      const target = entries[idx];
      if (!target) return reply(`❌ ১ থেকে ${entries.length} এর মধ্যে নম্বর দিন!`);
      const [uid, inf] = target;
      const db = loadDB();
      delete db.users[uid];
      saveDB(db);
      return reply(`✅ *Limit Removed!*\n👤 *User:* ${inf?.name || "User"} (${BT}${uid}${BT})\n🔓 এখন সে সব কমান্ড ব্যবহার করতে পারবে।\n\n👑 *Copyright Owner: Siyam*`);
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
      msg += `\n🎯 রিপ্লাই দিন:\n👉 ${BT}limit [নং] cmd 1,2,3${BT} বা ${BT}limit [নং] 1-10${BT}\n🔓 ${BT}unlimit [নং]${BT}\n👑 *Copyright Owner: Siyam*`;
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
        const t = Reply.targets[parseInt(un[1], 10) - 1];
        if (!t || t.isGroup) return reply("❌ সঠিক ইনবক্স নম্বর দিন!");
        const db = loadDB();
        delete db.users[t.number];
        saveDB(db);
        return reply(`✅ *Limit Removed:* ${t.name} (${BT}${t.number}${BT})\n👑 *Copyright Owner: Siyam*`);
      }
      const lim = txt.match(/^limit\s+(\d+)\s+(.+)$/i);
      if (lim) {
        const t = Reply.targets[parseInt(lim[1], 10) - 1];
        if (!t || t.isGroup) return reply("❌ সঠিক ইনবক্স ইউজার নম্বর দিন!");
        const allowed = parseCmds(lim[2], Reply.allCmds);
        if (!allowed.length) return reply(`❌ সঠিক কমান্ড নম্বর দিন! যেমন: ${BT}limit 1 cmd 1,2,3${BT}`);
        const db = loadDB();
        db.users[t.number] = { name: t.name, allowed };
        saveDB(db);
        return reply(`✅ *Limit Set!*\n👤 *User:* ${t.name} (${BT}${t.number}${BT})\n🔐 *Allowed (${allowed.length}):* ${allowed.join(", ")}\n\n👑 *Copyright Owner: Siyam*`);
      }
    }
  }
};
