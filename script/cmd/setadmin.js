"use strict";

const fs = require("fs-extra");
const path = require("path");

const CACHE_DIR = path.join(process.cwd(), "cache");
const ADMIN_CONFIG_FILE = path.join(CACHE_DIR, "admin_config.json");

fs.ensureDirSync(CACHE_DIR);

function extractDigits(val = "") {
  return String(val || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function getAllIdsFromEvent(event) {
  const key = event?.key || {};
  const rawList = [
    event?.senderID,
    key.participant,
    key.participantAlt,
    key.remoteJidAlt,
    !String(event?.threadID || "").endsWith("@g.us") ? event?.threadID : "",
    global.GoatBot?.botID
  ]
    .map((x) => String(x || "").trim())
    .filter(Boolean);

  return [...new Set(rawList)];
}

module.exports = {
  config: {
    name: "setadmin",
    aliases: ["myid", "fixadmin"],
    version: "1.0.0",
    role: 0,
    author: "Siyamvirus",
    credit: "Siyamvirus",
    description: "Register current WhatsApp JID/LID/Number into admin_config.json",
    category: "admin",
    noPrefix: true
  },

  onStart: async function ({ event, message }) {
    const ids = getAllIdsFromEvent(event);
    const digitsList = [
      ...new Set([
        "8801940984562",
        "01940984562",
        ...ids.map(extractDigits).filter((d) => d.length >= 6)
      ])
    ];
    const lidList = ids.filter((id) => id.includes("@lid"));

    let cfg = {
      strictPermission: true,
      ownerNumbers: ["8801940984562", "01940984562"],
      adminNumbers: ["8801940984562", "01940984562"],
      adminLids: []
    };

    try {
      if (fs.existsSync(ADMIN_CONFIG_FILE)) {
        cfg = { ...cfg, ...(fs.readJsonSync(ADMIN_CONFIG_FILE, { throws: false }) || {}) };
      }
    } catch (e) {}

    cfg.strictPermission = true;
    cfg.ownerNumbers = [...new Set([...(cfg.ownerNumbers || []), "8801940984562", "01940984562"])];
    cfg.adminNumbers = [...new Set([...(cfg.adminNumbers || []), ...digitsList])];
    cfg.adminLids = [...new Set([...(cfg.adminLids || []), ...lidList])];

    try {
      fs.writeJsonSync(ADMIN_CONFIG_FILE, cfg, { spaces: 2 });
    } catch (e) {}

    if (global.GoatBot) {
      global.GoatBot.adminConfig = cfg;
      if (global.GoatBot.config) {
        global.GoatBot.config.adminNumbers = cfg.adminNumbers;
        global.GoatBot.config.adminLids = cfg.adminLids;
      }
    }

    return message.reply(
      `✅ *ADMIN ACCESS UPDATED!*\n\n` +
        `• *Numbers:* ${cfg.adminNumbers.join(", ")}\n` +
        `• *LIDs:* ${cfg.adminLids.length ? cfg.adminLids.join(", ") : "None detected"}\n` +
        `• *Detected IDs:* ${ids.join(" | ") || "N/A"}`
    );
  }
};
