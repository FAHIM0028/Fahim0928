"use strict";
const fs = require("fs"), path = require("path");
const DB_DIR = path.join(__dirname, "cache"), DB_FILE = path.join(DB_DIR, "siyam_cmd_limits.json");
const BT = String.fromCharCode(96);

function loadDB() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, '{"targets":{}}');
  try { const d = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); return d && d.targets ? d : { targets: {} }; } catch { return { targets: {} }; }
}
function saveDB(d) {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(d, null, 2));
}
function cleanId(r) {
  const s = String(r || "").trim();
  if (!s) return "";
  if (s.endsWith("@g.us")) return s;
  const p1 = s.split(":");
  const p2 = p1.at(0).split("@");
  return p2.at(0).replace(/\D/g, "");
}
function getAllCmds() {
  const list = [];
  const cmds = global.GoatBot && global.GoatBot.commands;
  if (cmds && typeof cmds.values === "function") {
    for (const c of cmds.values()) {
      if (c && c.config && c.config.name) {
        list.push({
          name: String(c.config.name).toLowerCase(),
          aliases: Array.isArray(c.config.aliases) ? c.config.aliases.map(a => String(a).toLowerCase()) : [],
          category: c.config.category || "general"
        });
      }
    }
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}
function parseCmds(str, all) {
  const out = new Set();
  const parts = String(str || "").split(",").map(s => s.trim()).filter(Boolean);
  for (const p of parts) {
    if (p.includes("-")) {
      const sp = p.split("-");
      const a = parseInt(sp.at(0).trim(), 10), b = parseInt(sp.at(1).trim(), 10);
      if (!isNaN(a) && !isNaN(b)) {
        for (let i = Math.max(1, Math.min(a, b)); i <= Math.min(all.length, Math.max(a, b)); i++) {
          if (all.at(i - 1)) out.add(all.at(i - 1).name);
        }
      }
    } else if (/^\d+$/.test(p) && +p >= 1 && +p <= all.length) {
      if (all.at(+p - 1)) out.add(all.at(+p - 1).name);
    } else {
      const f = all.find(c => c.name === p.toLowerCase() || c.aliases.includes(p.toLowerCase()));
      if (f) out.add(f.name);
    }
  }
  return [...out];
}

async function resolveName(jid, key, isG, api, tData, uData, fb) {
  let n = String(fb || "").trim();
  const bad = ["", "user", "group", "unknown", "unknown user", "unknown group"];
  if (!bad.includes(n.toLowerCase())) return n;
  try {
    if (isG) {
      const td = tData && tData.get ? await tData.get(jid) : null;
      if (td && (td.threadName || td.name)) return String(td.threadName || td.name);
      const meta = api && api.sock && api.sock.groupMetadata ? await api.sock.groupMetadata(jid) : null;
      if (meta && meta.subject) return String(meta.subject);
    } else {
      let ud = null;
      if (uData && uData.get) {
        ud = (await uData.get(key)) || (await uData.get(key + "@s.whatsapp.net")) || (await uData.get(key + "@lid"));
      }
      if (ud && ud.name && !bad.includes(ud.name.toLowerCase())) return String(ud.name);
      const un = uData && uData.getName ? await uData.getName(key) : null;
      if (un && !bad.includes(String(un).toLowerCase())) return String(un);
      const cMap = (api && api.sock && (api.sock.contacts || (api.sock.store && api.sock.store.contacts))) || {};
      const cObj = cMap[jid] || cMap[key + "@s.whatsapp.net"] || cMap[key + "@lid"];
      const cn = cObj && (cObj.name || cObj.notify || cObj.verifiedName || cObj.pushName);
      if (cn && !bad.includes(String(cn).toLowerCase())) return String(cn);
    }
  } catch {}
  return isG ? "Unknown Group" : "Unknown User";
}
async function collectChats(api, tData, uData) {
  const map = new Map();
  const botId = (api && api.sock && api.sock.user && api.sock.user.id) || (api && api.getCurrentUserID ? api.getCurrentUserID() : "");
  const bot = cleanId(botId);
  const add = async (raw, fb) => {
    const jid = String(raw || "").trim();
    if (!jid || /broadcast|status|newsletter|0@s\.whatsapp/.test(jid)) return;
    const isG = jid.endsWith("@g.us"), key = cleanId(jid);
    if (!key || key === bot) return;
    const name = await resolveName(jid, key, isG, api, tData, uData, fb);
    if (map.has(key)) {
      if (map.get(key).name.startsWith("Unknown") && !name.startsWith("Unknown")) map.get(key).name = name;
      return;
    }
    map.set(key, { id: key, isGroup: isG, name, number: isG ? "Group" : key });
  };
  try { for (const t of (await (tData && tData.getAll ? tData.getAll() : [])) || []) await add(t.threadID || t.id, t.threadName || t.name); } catch {}
  try { for (const u of (await (uData && uData.getAll ? uData.getAll() : [])) || []) { const id = String(u.userID || u.id || ""); await add(id.includes("@") ? id : id + "@s.whatsapp.net", u.name); } } catch {}
  try { for (const c of (await (api && api.getThreadList ? api.getThreadList(500) : [])) || []) await add(c.threadID || c.id, c.name || c.subject); } catch {}
  const chats = (api && api.sock && api.sock.chats) || {};
  for (const k of Object.keys(chats)) await add(k, chats[k].subject || chats[k].name || chats[k].notify);
  const all = [...map.values()];
  return [...all.filter(x => !x.isGroup), ...all.filter(x => x.isGroup)];
}
function installGuard() {
  if (global.__SIYAM_LIMIT_GUARD__) return;
  const cmds = global.GoatBot && global.GoatBot.commands;
  if (!cmds || typeof cmds.values !== "function") return;
  for (const cmd of cmds.values()) {
    if (!cmd || (cmd.config && cmd.config.name === "cmdaccess") || cmd.__siyamW) continue;
    for (const h of ["onStart", "onChat"]) {
      if (typeof cmd[h] === "function") {
        const orig = cmd[h];
        cmd[h] = async function (ctx) {
          try {
            if (Number((ctx && ctx.role) || 0) < 2) {
              const ev = (ctx && ctx.event) || {};
              const sid = cleanId(ev.senderID || (ev.key && ev.key.participant) || ev.author || (ctx.message && ctx.message.senderID) || "");
              const tid = cleanId(ev.threadID || (ev.key && ev.key.remoteJid) || "");
              const db = loadDB().targets;
              const rule = db[sid] || db[tid];
              const cName = String(cmd.config.name).toLowerCase();
              if (rule && Array.isArray(rule.allowed) && !rule.allowed.includes(cName)) {
                if (h === "onStart" && ctx.message && typeof ctx.message.reply === "function") {
                  return ctx.message.reply("🚫 *Access Denied!*\nসিয়াম বস এখানে *" + cName + "* কমান্ডটি লিমিট করেছেন।\n👑 *Copyright Owner: Siyam*");
                }
                return null;
              }
            }
          } catch {}
          return orig.apply(this, arguments);
        };
      }
    }
    cmd.__siyamW = true;
  }
  global.__SIYAM_LIMIT_GUARD__ = true;
}

if (!global.__SIYAM_SESSIONS__) global.__SIYAM_SESSIONS__ = new Map();
function getMsgId(i) {
  return (i && (i.messageID || (i.key && i.key.id) || i.id || (i.message && i.message.key && i.message.key.id))) || "";
}
function getQText(e) {
  const ctx = e && e.message && e.message.extendedTextMessage && e.message.extendedTextMessage.contextInfo;
  const qm = ctx && ctx.quotedMessage;
  return (e && ((e.messageReply && e.messageReply.body) || (e.replyMessage && e.replyMessage.body) || (e.quoted && (e.quoted.body || e.quoted.text)))) || (qm && (qm.conversation || (qm.extendedTextMessage && qm.extendedTextMessage.text))) || "";
}
function getQId(e) {
  const ctx = e && e.message && e.message.extendedTextMessage && e.message.extendedTextMessage.contextInfo;
  return (e && ((e.messageReply && e.messageReply.messageID) || (e.replyMessage && e.replyMessage.messageID) || (e.quoted && e.quoted.id))) || (ctx && ctx.stanzaId) || "";
}
async function handleReply({ message, event, api, threadsData, usersData }) {
  const txt = String((event && event.body) || "").trim();
  const qId = getQId(event), qTxt = String(getQText(event) || "");
  const sKey = cleanId((event && (event.senderID || event.threadID)) || "admin");
  const ses = (qId && global.__SIYAM_SESSIONS__.get(qId)) || global.__SIYAM_SESSIONS__.get("LAST_" + sKey);
  const isCmdQ = qTxt.includes("𝐒𝐈𝐘𝐀𝐌 𝐂𝐌𝐃 𝐏𝐀𝐍𝐄𝐋"), isUsrQ = qTxt.includes("𝐔𝐒𝐄𝐑 & 𝐆𝐑𝐎𝐔𝐏 𝐋𝐈𝐒𝐓");
  if (!ses && !isCmdQ && !isUsrQ) return false;

  if (((ses && ses.step === "CMD") || isCmdQ) && /^cmd\s+limit$/i.test(txt)) {
    const allCmds = (ses && ses.allCmds) || getAllCmds();
    const targets = await collectChats(api, threadsData, usersData);
    if (!targets.length) { await message.reply("❌ কোনো ইনবক্স বা গ্রুপ খুঁজে পাওয়া যায়নি!"); return true; }
    const inb = targets.filter(t => !t.isGroup), grp = targets.filter(t => t.isGroup);
    let msg = "╭━━〔 🌐 𝐔𝐒𝐄𝐑 & 𝐆𝐑𝐎𝐔𝐏 𝐋𝐈𝐒𝐓 🌐 〕━━╮\n┃ 👤 ইনবক্স: " + inb.length + " | 👥 গ্রুপ: " + grp.length + "\n╰━━━━━━━━━━━━━━━━━━━━━━╯\n\n";
    if (inb.length) {
      msg += "━━〔 📱 𝐈𝐍𝐁𝐎𝐗 (1-" + inb.length + ") 〕━━\n";
      targets.forEach((t, i) => { if (!t.isGroup) msg += "🔹 *" + String(i + 1).padStart(2, "0") + ".* " + t.name + " (" + BT + t.number + BT + ")\n"; });
      msg += "\n";
    }
    if (grp.length) {
      msg += "━━〔 👥 𝐆𝐑𝐎𝐔𝐏𝐒 (" + (inb.length + 1) + "-" + targets.length + ") 〕━━\n";
      targets.forEach((t, i) => { if (t.isGroup) msg += "🔸 *" + String(i + 1).padStart(2, "0") + ".* " + t.name + "\n"; });
      msg += "\n";
    }
    msg += "🎯 *রিপ্লাই:* " + BT + "limit [নং] 16,20,15" + BT + " বা " + BT + "unlimit [নং]" + BT + "\n👑 *Copyright Owner: Siyam*";
    const info = await message.reply(msg);
    const nId = getMsgId(info), next = { step: "USER", allCmds, targets };
    if (nId) global.__SIYAM_SESSIONS__.set(nId, next);
    global.__SIYAM_SESSIONS__.set("LAST_" + sKey, next);
    return true;
  }

  if ((ses && ses.step === "USER") || isUsrQ) {
    const targets = (ses && ses.targets) || (await collectChats(api, threadsData, usersData));
    const allCmds = (ses && ses.allCmds) || getAllCmds();
    const un = txt.match(/^unlimit\s+(\d+)$/i);
    if (un) {
      const t = targets.at(parseInt(un.at(1), 10) - 1);
      if (!t) { await message.reply("❌ ১ থেকে " + targets.length + " এর মধ্যে দিন!"); return true; }
      const db = loadDB(); delete db.targets[t.id]; saveDB(db);
      await message.reply("✅ *Limit Removed:* " + t.name + "\n👑 *Copyright Owner: Siyam*");
      return true;
    }
    const lim = txt.match(/^(?:limit\s+)?(\d+)[\s-]+(.+)$/i);
    if (lim) {
      const t = targets.at(parseInt(lim.at(1), 10) - 1);
      if (!t) { await message.reply("❌ ১ থেকে " + targets.length + " এর মধ্যে দিন!"); return true; }
      const allowed = parseCmds(lim.at(2), allCmds);
      if (!allowed.length) { await message.reply("❌ সঠিক কমান্ড নম্বর দিন!"); return true; }
      const db = loadDB(); db.targets[t.id] = { name: t.name, isGroup: t.isGroup, allowed }; saveDB(db);
      await message.reply("╭━━〔 ✅ 𝐋𝐈𝐌𝐈𝐓 𝐒𝐄𝐓 𝐒𝐔𝐂𝐂𝐄𝐒𝐒 〕━━╮\n┃ 🎯 *Target:* " + t.name + "\n┃ 🔐 *Allowed (" + allowed.length + "):* " + allowed.join(", ") + "\n╰━━━━━━━━━━━━━━━━━━━━━━╯\n👑 *Copyright Owner: Siyam*");
      return true;
    }
  }
  return false;
}

module.exports = {
  config: { name: "cmdaccess", aliases: ["limit"], version: "4.0", author: "Siyam", countDown: 2, role: 2, category: "owner", noPrefix: true },
  onLoad() { setTimeout(installGuard, 3000); },
  async onStart({ message, event, args, commandName }) {
    installGuard();
    const body = String((event && event.body) || "").trim();
    const sub = String((args && args.at(0)) || "").toLowerCase();
    if (/^cmd\s+access$/i.test(body) || sub === "access") {
      const allCmds = getAllCmds();
      if (!allCmds.length) return message.reply("❌ কোনো কমান্ড পাওয়া যায়নি!");
      let msg = "╭━━〔 👑 𝐒𝐈𝐘𝐀𝐌 𝐂𝐌𝐃 𝐏𝐀𝐍𝐄𝐋 (" + allCmds.length + ") 👑 〕━━╮\n\n";
      allCmds.forEach((c, i) => { msg += "💠 *" + String(i + 1).padStart(2, "0") + ".* " + BT + c.name + BT + " _(" + c.category + ")_\n"; });
      msg += "\n💡 রিপ্লাইয়ে " + BT + "cmd limit" + BT + " লিখুন ইউজার ও গ্রুপ দেখতে।\n👑 *Copyright Owner: Siyam*";
      const info = await message.reply(msg);
      const mId = getMsgId(info), sKey = cleanId((event && (event.senderID || event.threadID)) || "admin");
      if (mId) global.__SIYAM_SESSIONS__.set(mId, { step: "CMD", allCmds });
      global.__SIYAM_SESSIONS__.set("LAST_" + sKey, { step: "CMD", allCmds });
      return;
    }
    if (/^limit\s+show$/i.test(body) || (commandName === "limit" && sub === "show")) {
      const ent = Object.entries(loadDB().targets || {});
      if (!ent.length) return message.reply("📭 বর্তমানে কারো ওপর কোনো কমান্ড লিমিট নেই!\n👑 *Copyright Owner: Siyam*");
      let msg = "╭━━〔 🔒 𝐋𝐈𝐌𝐈𝐓𝐄𝐃 𝐋𝐈𝐒𝐓 (" + ent.length + ") 🔒 〕━━╮\n\n";
      ent.forEach(([uid, inf], i) => {
        msg += "╭──〔 *" + String(i + 1).padStart(2, "0") + ". " + (inf.name || "Unknown") + "* 〕\n┃ 🏷️ *Type:* " + (inf.isGroup ? "Group" : "Inbox (" + BT + uid + BT + ")") + "\n┃ ✅ *Allowed:* " + (inf.allowed && inf.allowed.length ? inf.allowed.join(", ") : "None") + "\n╰──────────────────────\n\n";
      });
      return message.reply(msg + "👑 *Copyright Owner: Siyam*");
    }
  },
  async onChat(ctx) {
    installGuard();
    if (Number((ctx && ctx.role) || 0) < 2) return;
    if (await handleReply(ctx)) return;
    const body = String((ctx && ctx.event && ctx.event.body) || "").trim();
    if (/^cmd\s+access$/i.test(body)) return this.onStart({ ...ctx, args: ["access"], commandName: "cmdaccess" });
    if (/^limit\s+show$/i.test(body)) return this.onStart({ ...ctx, args: ["show"], commandName: "limit" });
  }
};

if (!global.__SIYAM_WARN_COUNT__) global.__SIYAM_WARN_COUNT__ = new Map();

function installGuard() {
  if (global.__SIYAM_LIMIT_GUARD__) return;
  const cmds = global.GoatBot && global.GoatBot.commands;
  if (!cmds || typeof cmds.values !== "function") return;
  for (const cmd of cmds.values()) {
    if (!cmd || (cmd.config && cmd.config.name === "cmdaccess") || cmd.__siyamW) continue;
    for (const h of ["onStart", "onChat"]) {
      if (typeof cmd[h] === "function") {
        const orig = cmd[h];
        cmd[h] = async function (ctx) {
          try {
            if (Number((ctx && ctx.role) || 0) < 2) {
              const ev = (ctx && ctx.event) || {};
              const sid = cleanId(ev.senderID || (ev.key && ev.key.participant) || ev.author || (ctx.message && ctx.message.senderID) || "");
              const tid = cleanId(ev.threadID || (ev.key && ev.key.remoteJid) || "");
              const db = loadDB().targets;
              const rule = db[sid] || db[tid];
              const cName = String(cmd.config.name).toLowerCase();
              if (rule && Array.isArray(rule.allowed) && !rule.allowed.includes(cName)) {
                if (h === "onStart" && ctx.message && typeof ctx.message.reply === "function") {
                  const warnKey = sid + "_" + tid;
                  const count = global.__SIYAM_WARN_COUNT__.get(warnKey) || 0;
                  global.__SIYAM_WARN_COUNT__.set(warnKey, count + 1);
                  if (count % 4 === 0) {
                    return ctx.message.reply("লিমিট করা আছে বলদা তোরা খিং-দের কমান্ড কিভাবে চালানোর সাহস করিস ☠️\n এক্সেস লাগলে বস সিয়ামকে নক দে বাই- গুড নাইট 💥");
                  }
                }
                return null;
              }
            }
          } catch {}
          return orig.apply(this, arguments);
        };
      }
    }
    cmd.__siyamW = true;
  }
  global.__SIYAM_LIMIT_GUARD__ = true;
}

