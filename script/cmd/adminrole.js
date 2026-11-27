"use strict";

const fs = require("fs-extra");
const path = require("path");

const CACHE_DIR = path.join(process.cwd(), "cache");
const CMDS_DIR = path.join(process.cwd(), "script", "cmd");
const ROLE_LOCK_FILE = path.join(CACHE_DIR, "admin_only_cmds.json");

const FIXED_OWNER_NUMBERS = ["8801940984562", "01940984562"];
const FIXED_OWNER_LIDS = ["186561081684123"];

function extractDigits(raw = "") {
  return String(raw || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function isAuthorizedAdmin(event = {}) {
  if (event?.key?.fromMe) return true;
  const candidates = [
    event?.senderID,
    event?.participant,
    event?.key?.participant,
    event?.key?.participantPn,
    event?.key?.participantAlt,
    event?.key?.remoteJidAlt,
    event?.key?.remoteJid
  ]
    .map((v) => String(v || "").trim().split(":")[0])
    .filter(Boolean);

  const cfg = global?.GoatBot?.config || {};
  const adminCfg = global?.GoatBot?.adminConfig || {};

  const allowedDigits = new Set([
    ...FIXED_OWNER_NUMBERS.map(extractDigits),
    ...FIXED_OWNER_LIDS.map(extractDigits),
    ...(cfg.adminNumbers || []).map(extractDigits),
    ...(adminCfg.adminNumbers || []).map(extractDigits),
    ...(adminCfg.ownerNumbers || []).map(extractDigits)
  ]);

  const allowedLids = new Set([
    ...FIXED_OWNER_LIDS,
    ...(cfg.adminLids || []),
    ...(adminCfg.adminLids || [])
  ]);

  for (const c of candidates) {
    if (allowedLids.has(c)) return true;
    const d = extractDigits(c);
    if (d && allowedDigits.has(d)) return true;
  }
  return false;
}

function getAllCommandNames() {
  const names = new Set();
  if (global?.GoatBot?.commands && typeof global.GoatBot.commands.keys === "function") {
    for (const k of global.GoatBot.commands.keys()) {
      if (k) names.add(String(k).toLowerCase());
    }
  }
  if (fs.existsSync(CMDS_DIR)) {
    const files = fs
      .readdirSync(CMDS_DIR)
      .filter((f) => f.endsWith(".js") && !f.startsWith("_"))
      .sort((a, b) => a.localeCompare(b));
    for (const f of files) {
      try {
        const mod = require(path.join(CMDS_DIR, f));
        if (mod?.config?.name) {
          names.add(String(mod.config.name).toLowerCase());
        } else {
          names.add(f.replace(/\.js$/i, "").toLowerCase());
        }
      } catch (_) {
        names.add(f.replace(/\.js$/i, "").toLowerCase());
      }
    }
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

function loadLockedCommands() {
  fs.ensureDirSync(CACHE_DIR);
  if (!fs.existsSync(ROLE_LOCK_FILE)) {
    fs.writeJsonSync(ROLE_LOCK_FILE, { locked: [] }, { spaces: 2 });
  }
  const data = fs.readJsonSync(ROLE_LOCK_FILE, { throws: false }) || {};
  const locked = Array.isArray(data.locked)
    ? Array.from(new Set(data.locked.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean)))
    : [];
  global.__SIYAM_ADMIN_ONLY_CMDS__ = new Set(locked);
  return locked;
}

function saveLockedCommands(lockedList) {
  fs.ensureDirSync(CACHE_DIR);
  const clean = Array.from(
    new Set((lockedList || []).map((x) => String(x || "").trim().toLowerCase()).filter(Boolean))
  );
  fs.writeJsonSync(ROLE_LOCK_FILE, { locked: clean }, { spaces: 2 });
  global.__SIYAM_ADMIN_ONLY_CMDS__ = new Set(clean);
  return clean;
}

function parseSelectionIndices(inputStr = "", maxLen = 0) {
  const cleaned = String(inputStr || "")
    .replace(/^(cd|rm)\s+/i, "")
    .trim();
  const tokens = cleaned.split(/[\s,]+/).filter(Boolean);
  const indices = new Set();

  for (const tok of tokens) {
    const rangeMatch = tok.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (start > 0 && end >= start) {
        for (let i = start; i <= end; i++) {
          if (i <= maxLen) indices.add(i);
        }
      }
    } else if (/^\d+$/.test(tok)) {
      const num = parseInt(tok, 10);
      if (num > 0 && num <= maxLen) indices.add(num);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

function getQuotedText(event = {}) {
  return String(
    event?.messageReply?.body ||
      event?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
      event?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
      ""
  );
}

function getQuotedMessageId(event = {}) {
  return String(
    event?.messageReply?.messageID ||
      event?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
      ""
  ).trim();
}

module.exports = {
  config: {
    name: "adminrole",
    aliases: ["cd", "rm", "role"],
    version: "1.0",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    countDown: 2,
    role: 2,
    category: "owner",
    noPrefix: true
  },

  async onLoad() {
    loadLockedCommands();
  },

  async onReply({ event, message, api }) {
    const reply = async (txt) => {
      if (typeof message?.reply === "function") return message.reply(txt);
      const jid = event?.threadID || event?.key?.remoteJid;
      if (jid && typeof api?.sendMessage === "function") {
        return api.sendMessage(txt, jid, event);
      }
    };

    if (!isAuthorizedAdmin(event)) return;

    const body = String(event?.body || "").trim();
    const quotedText = getQuotedText(event);
    const locked = loadLockedCommands();
    const allCmds = getAllCommandNames();

    // Case 1: Reply to "admin role" list with "cd 1,3,4" or "cd 1-5"
    if (/^cd\b/i.test(body)) {
      const nums = parseSelectionIndices(body, allCmds.length);
      if (!nums.length) return reply("⚠️ সঠিক নম্বর দিন, যেমন: cd 1,3,4 বা cd 1-10");
      const picked = nums.map((n) => allCmds[n - 1]).filter(Boolean);
      const nextLocked = saveLockedCommands([...locked, ...picked]);
      return reply(
        `🔒 Admin Only করা হয়েছে:\n${picked.map((c) => `• ${c}`).join("\n")}\n\nমোট Admin Only কমান্ড: ${nextLocked.length}`
      );
    }

    // Case 2: Reply to "role show" list with "rm 1,3" or "rm 1-2"
    if (/^rm\b/i.test(body)) {
      if (!locked.length) return reply("⚠️ বর্তমানে কোনো কমান্ড Admin Only লিস্টে নেই।");
      const nums = parseSelectionIndices(body, locked.length);
      if (!nums.length) return reply("⚠️ রিমুভ করার নম্বর দিন, যেমন: rm 1,3");
      const toRemove = new Set(nums.map((n) => locked[n - 1]).filter(Boolean));
      const remaining = locked.filter((c) => !toRemove.has(c));
      saveLockedCommands(remaining);
      return reply(
        `🔓 Admin Only থেকে রিমুভ করা হয়েছে (সবাই এখন ব্যবহার করতে পারবে):\n${Array.from(toRemove)
          .map((c) => `• ${c}`)
          .join("\n")}`
      );
    }

    // If user replied to a role-show list without "rm", try parsing numbers directly
    if (/Admin Only কমান্ডের লিস্ট/i.test(quotedText) && /^[\d,\s-]+$/.test(body)) {
      const nums = parseSelectionIndices(body, locked.length);
      if (nums.length) {
        const toRemove = new Set(nums.map((n) => locked[n - 1]).filter(Boolean));
        const remaining = locked.filter((c) => !toRemove.has(c));
        saveLockedCommands(remaining);
        return reply(
          `🔓 Admin Only থেকে রিমুভ করা হয়েছে:\n${Array.from(toRemove)
            .map((c) => `• ${c}`)
            .join("\n")}`
        );
      }
    }
  },

  async onChat({ event, message, api }) {
    const rawBody = String(event?.body || "").trim();
    if (!rawBody) return false;
    const lower = rawBody.toLowerCase();

    const reply = async (txt) => {
      if (typeof message?.reply === "function") return message.reply(txt);
      const jid = event?.threadID || event?.key?.remoteJid;
      if (jid && typeof api?.sendMessage === "function") {
        return api.sendMessage(txt, jid, event);
      }
    };

    // Handle "admin role"
    if (lower === "admin role") {
      if (!isAuthorizedAdmin(event)) {
        await reply("❌ শুধুমাত্র অ্যাডমিন এই কমান্ড ব্যবহার করতে পারবেন।");
        return true;
      }
      const allCmds = getAllCommandNames();
      const locked = new Set(loadLockedCommands());
      const lines = allCmds.map((c, idx) => `${idx + 1}. ${c}${locked.has(c) ? " 🔒" : ""}`);
      const sent = await reply(
        `📜 সব কমান্ডের লিস্ট (${allCmds.length}টি):\n\n${lines.join("\n")}\n\n` +
          `এই মেসেজে Reply দিয়ে লিখুন:\ncd 1,3,4 অথবা cd 1-10`
      );
      const msgId = sent?.messageID || sent?.key?.id;
      if (msgId && global?.GoatBot?.onReply) {
        global.GoatBot.onReply.set(msgId, { commandName: "adminrole", author: event?.senderID });
      }
      return true;
    }

    // Handle "role show"
    if (lower === "role show") {
      if (!isAuthorizedAdmin(event)) {
        await reply("❌ শুধুমাত্র অ্যাডমিন এই কমান্ড ব্যবহার করতে পারবেন।");
        return true;
      }
      const locked = loadLockedCommands();
      if (!locked.length) {
        await reply("🔓 কোনো কমান্ড এখনো Admin Only করা হয়নি। সবাই সব কমান্ড ব্যবহার করতে পারবে।");
        return true;
      }
      const lines = locked.map((c, idx) => `${idx + 1}. ${c}`);
      const sent = await reply(
        `🔒 Admin Only কমান্ডের লিস্ট (${locked.length}টি):\n\n${lines.join("\n")}\n\n` +
          `রিমুভ করতে এই মেসেজে Reply দিয়ে লিখুন:\nrm 1,3`
      );
      const msgId = sent?.messageID || sent?.key?.id;
      if (msgId && global?.GoatBot?.onReply) {
        global.GoatBot.onReply.set(msgId, { commandName: "adminrole", author: event?.senderID });
      }
      return true;
    }

    // Handle direct reply with "cd ..." or "rm ..." even if onReply map wasn't hit
    const quotedText = getQuotedText(event);
    const quotedId = getQuotedMessageId(event);
    if (quotedId && (/^cd\b/i.test(lower) || /^rm\b/i.test(lower))) {
      if (!isAuthorizedAdmin(event)) return true;
      await this.onReply({ event, message, api });
      return true;
    }

    // Enforce admin-only lock on targeted commands
    const firstToken = lower.split(/\s+/)[0].replace(/^\//, "");
    const resolvedCmd =
      global?.GoatBot?.aliases?.get(firstToken) || firstToken;
    const lockedSet = new Set(loadLockedCommands());

    if (resolvedCmd && lockedSet.has(resolvedCmd) && !isAuthorizedAdmin(event)) {
      await reply(`🔒 "${resolvedCmd}" কমান্ডটি শুধুমাত্র Admin ব্যবহার করতে পারবেন।`);
      return true;
    }

    return false;
  },

  async onStart({ event, message, api, args = [] }) {
    const joined = ["adminrole", ...args].join(" ").trim().toLowerCase();
    if (joined.includes("role show")) {
      event.body = "role show";
      return this.onChat({ event, message, api });
    }
    event.body = "admin role";
    return this.onChat({ event, message, api });
  }
};
