"use strict";

const fs = require("fs-extra");
const path = require("path");

const ROOT_DIR = process.cwd();
const CACHE_DIR = path.join(ROOT_DIR, "cache");
const ADMIN_CONFIG_FILE = path.join(CACHE_DIR, "admin_config.json");
const CONFIG_JSON_FILE = path.join(ROOT_DIR, "config.json");

fs.ensureDirSync(CACHE_DIR);

function extractDigits(val = "") {
  return String(val || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function getDefaultAdminConfig() {
  return {
    strictPermission: true,
    ownerNumbers: ["8801940984562", "01940984562"],
    adminNumbers: ["8801940984562", "01940984562"],
    adminLids: []
  };
}

function readAdminConfig() {
  const base = getDefaultAdminConfig();
  try {
    if (fs.existsSync(ADMIN_CONFIG_FILE)) {
      const loaded = fs.readJsonSync(ADMIN_CONFIG_FILE, { throws: false }) || {};
      return {
        ...base,
        ...loaded,
        strictPermission: loaded.strictPermission !== false,
        ownerNumbers: Array.from(
          new Set([...(base.ownerNumbers || []), ...(loaded.ownerNumbers || [])])
        ),
        adminNumbers: Array.from(
          new Set([...(base.adminNumbers || []), ...(loaded.adminNumbers || [])])
        ),
        adminLids: Array.from(
          new Set([...(base.adminLids || []), ...(loaded.adminLids || [])])
        )
      };
    }
  } catch (e) {}
  return base;
}

function writeAdminConfig(cfg) {
  try {
    fs.writeJsonSync(ADMIN_CONFIG_FILE, cfg, { spaces: 2 });
  } catch (e) {}

  try {
    if (fs.existsSync(CONFIG_JSON_FILE)) {
      const mainCfg = fs.readJsonSync(CONFIG_JSON_FILE, { throws: false }) || {};
      mainCfg.adminNumbers = cfg.adminNumbers;
      mainCfg.adminLids = cfg.adminLids;
      fs.writeJsonSync(CONFIG_JSON_FILE, mainCfg, { spaces: 2 });
    }
  } catch (e) {}

  if (global.GoatBot) {
    global.GoatBot.adminConfig = cfg;
    if (global.GoatBot.config) {
      global.GoatBot.config.adminNumbers = cfg.adminNumbers;
      global.GoatBot.config.adminLids = cfg.adminLids;
    }
  }
}

function collectTargets(event, args) {
  const targets = [];

  const ctxInfo =
    event?.message?.extendedTextMessage?.contextInfo ||
    event?.message?.imageMessage?.contextInfo ||
    event?.message?.videoMessage?.contextInfo ||
    {};

  const mentionedList = Array.isArray(ctxInfo.mentionedJid)
    ? ctxInfo.mentionedJid
    : Object.keys(event?.mentions || {});

  for (const m of mentionedList) {
    const raw = String(m || "").trim();
    if (raw) targets.push(raw);
  }

  if (!targets.length && event?.messageReply?.senderID) {
    targets.push(String(event.messageReply.senderID).trim());
  }

  for (const arg of args.slice(1)) {
    const cleaned = String(arg || "").trim();
    if (!cleaned || cleaned.startsWith("@")) continue;
    const digits = extractDigits(cleaned);
    if (digits.length >= 6) {
      targets.push(digits);
    } else if (cleaned.includes("@lid")) {
      targets.push(cleaned);
    }
  }

  return [...new Set(targets)];
}

async function handleAdminCommand({ event, message, args }) {
  const action = String(args[0] || "").toLowerCase().trim();
  const cfg = readAdminConfig();

  if (!action || action === "list") {
    return message.reply(
      `👑 *ADMIN LIST*\n\n` +
        `• *Numbers:* ${cfg.adminNumbers.join(", ") || "None"}\n` +
        `• *LIDs:* ${cfg.adminLids.length ? cfg.adminLids.join(", ") : "None"}`
    );
  }

  if (action === "add") {
    const targets = collectTargets(event, args);
    if (!targets.length) {
      return message.reply("❌ যে আইডিকে অ্যাডমিন করবেন তাকে `@mention` করুন বা নম্বর দিন।\nউদাহরণ: `admin add @user`");
    }

    const addedLabels = [];
    for (const rawId of targets) {
      if (rawId.includes("@lid")) {
        if (!cfg.adminLids.includes(rawId)) {
          cfg.adminLids.push(rawId);
        }
        addedLabels.push(rawId);
      }
      const digits = extractDigits(rawId);
      if (digits && digits.length >= 6) {
        if (!cfg.adminNumbers.includes(digits)) {
          cfg.adminNumbers.push(digits);
        }
        addedLabels.push(digits);
      }
    }

    writeAdminConfig(cfg);
    return message.reply(
      `✅ *NEW ADMIN ADDED!*\n\n` +
        `• *Added:* ${[...new Set(addedLabels)].join(", ")}\n` +
        `• *Total Numbers:* ${cfg.adminNumbers.length}\n` +
        `• *Total LIDs:* ${cfg.adminLids.length}`
    );
  }

  if (action === "remove" || action === "del") {
    const targets = collectTargets(event, args);
    if (!targets.length) {
      return message.reply("❌ যাকে রিমুভ করবেন তাকে `@mention` করুন বা নম্বর দিন।");
    }

    const removeDigits = new Set(targets.map(extractDigits).filter(Boolean));
    const removeLids = new Set(targets.filter((x) => x.includes("@lid")));

    cfg.adminNumbers = cfg.adminNumbers.filter((n) => !removeDigits.has(extractDigits(n)));
    cfg.adminLids = cfg.adminLids.filter((l) => !removeLids.has(l));

    writeAdminConfig(cfg);
    return message.reply(`🗑️ *ADMIN REMOVED!*\n• *Removed:* ${targets.join(", ")}`);
  }

  return message.reply("ব্যবহার: `admin add @mention` | `admin remove @mention` | `admin list`");
}

module.exports = {
  config: {
    name: "admin",
    aliases: ["addadmin", "rmadmin"],
    version: "1.0.0",
    role: 2,
    author: "Siyamvirus",
    credit: "Siyamvirus",
    description: "Add or remove bot admins using mention, number, or LID",
    category: "admin",
    noPrefix: true
  },

  onStart: async function (ctx) {
    return handleAdminCommand(ctx);
  },

  onChat: async function ({ event, message, args, role }) {
    const rawBody = String(event?.body || "").trim();
    const withoutSlash = rawBody.startsWith("/") ? rawBody.slice(1).trim() : rawBody;
    const parts = withoutSlash.split(/\s+/).filter(Boolean);
    if (!parts.length || parts[0].toLowerCase() !== "admin") return false;

    if (role < 2) {
      await message.reply("❌ এই কমান্ড ব্যবহারের অনুমতি আপনার নেই।");
      return true;
    }

    await handleAdminCommand({
      event,
      message,
      args: parts.slice(1).length ? parts.slice(1) : args
    });
    return true;
  }
};
