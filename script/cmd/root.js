"use strict";

const fs = require("fs-extra");
const path = require("path");

const CACHE_DIR = path.join(process.cwd(), "cache");
const ROOT_STATE_FILE = path.join(CACHE_DIR, "root_mode.json");
const COPYRIGHT_TEXT = "Copyright © 2021 -Virus area.All rights reserved siyam virus";

try {
  fs.ensureDirSync(CACHE_DIR);
} catch (_) {}

function isRootEnabled() {
  try {
    if (!fs.existsSync(ROOT_STATE_FILE)) return false;
    const raw = fs.readFileSync(ROOT_STATE_FILE, "utf8");
    const data = JSON.parse(raw || "{}");
    return Boolean(data && data.enabled);
  } catch (_) {
    return false;
  }
}

function setRootEnabled(enabled) {
  try {
    fs.ensureDirSync(CACHE_DIR);
    const state = Boolean(enabled);
    fs.writeFileSync(
      ROOT_STATE_FILE,
      JSON.stringify({ enabled: state, updatedAt: Date.now() }, null, 2),
      "utf8"
    );
    global.rootModeEnabled = state;
  } catch (_) {}
}

function parseRootMode(event = {}, message = {}, args = []) {
  if (Array.isArray(args) && args.length > 0) {
    const joined = args.join(" ").trim().toLowerCase();
    if (joined === "on" || joined === "off" || joined === "root on" || joined === "root off") {
      return joined.replace(/^root\s+/, "");
    }
  }

  const text = String(
    event?.body ??
      message?.body ??
      event?.message?.conversation ??
      event?.message?.extendedTextMessage?.text ??
      event?.message?.ephemeralMessage?.message?.conversation ??
      event?.message?.ephemeralMessage?.message?.extendedTextMessage?.text ??
      ""
  )
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  if (text === "root on" || text === "/root on" || text === "!root on" || text === ".root on") {
    return "on";
  }
  if (text === "root off" || text === "/root off" || text === "!root off" || text === ".root off") {
    return "off";
  }
  if (text === "root") {
    return "";
  }
  return null;
}

async function sendRootReply(text, message, event, api) {
  try {
    const out = `${text}\n\n${COPYRIGHT_TEXT}`;
    if (typeof message?.reply === "function") {
      return await message.reply(out);
    }
    const jid =
      event?.threadID ||
      event?.key?.remoteJid ||
      message?.threadID ||
      event?.senderID ||
      "";
    if (jid && typeof api?.sendMessage === "function") {
      return await api.sendMessage(out, jid, event?.messageID || event?.key);
    }
  } catch (_) {}
}

async function handleToggle(mode, message, event, api) {
  const clean = String(mode || "").trim().toLowerCase();

  if (clean === "on") {
    setRootEnabled(true);
    return sendRootReply("SYSTEM ROOT ACCESS GRANTED 🍷🚩", message, event, api);
  }

  if (clean === "off") {
    setRootEnabled(false);
    return sendRootReply("System denied 🍷🚩", message, event, api);
  }

  return sendRootReply("Use: root on / root off", message, event, api);
}

module.exports = {
  config: {
    name: "root",
    aliases: [],
    version: "1.0.5",
    role: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    description: "Toggle bot self-command root mode (root on / root off)",
    category: "admin",
    noPrefix: true,
    prefix: false
  },

  isRootEnabled,
  setRootEnabled,

  onLoad: async function () {
    global.rootModeEnabled = isRootEnabled();
  },

  onStart: async function ({ api, message, args = [], event = {} }) {
    const mode = parseRootMode(event, message, args);
    if (mode === null) return;
    return handleToggle(mode, message, event, api);
  },

  onChat: async function ({ api, event = {}, message, args = [] }) {
    const mode = parseRootMode(event, message, args);
    if (mode === null) return;
    return handleToggle(mode, message, event, api);
  }
};
