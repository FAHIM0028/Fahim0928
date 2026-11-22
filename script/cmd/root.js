"use strict";

const fs = require("fs-extra");
const path = require("path");

const CACHE_DIR = path.join(process.cwd(), "cache");
const ROOT_STATE_FILE = path.join(CACHE_DIR, "root_mode.json");

fs.ensureDirSync(CACHE_DIR);

function isRootEnabled() {
  try {
    if (!fs.existsSync(ROOT_STATE_FILE)) return false;
    const data = fs.readJsonSync(ROOT_STATE_FILE, { throws: false }) || {};
    return Boolean(data.enabled);
  } catch (e) {
    return false;
  }
}

function setRootEnabled(enabled) {
  try {
    fs.writeJsonSync(ROOT_STATE_FILE, { enabled: Boolean(enabled), updatedAt: Date.now() }, { spaces: 2 });
  } catch (e) {}
}

module.exports = {
  config: {
    name: "root",
    aliases: [],
    version: "1.0.0",
    role: 2,
    author: "Siyamvirus",
    credit: "Siyamvirus",
    description: "Toggle bot self-command root mode (root on / root off)",
    category: "admin",
    noPrefix: true
  },

  isRootEnabled,
  setRootEnabled,

  onStart: async function ({ message, args }) {
    const mode = String(args[0] || "").toLowerCase().trim();
    if (mode === "on") {
      setRootEnabled(true);
      return message.reply("SYSTEM ROOT ACCESS GRANTED 🍷🚩");
    }
    if (mode === "off") {
      setRootEnabled(false);
      return message.reply("System denied 🍷🚩");
    }
    return message.reply("Use: root on / root off");
  },

  onChat: async function ({ event, message }) {
    const body = String(event?.body || "").trim().toLowerCase();
    if (body === "root on") {
      setRootEnabled(true);
      await message.reply("SYSTEM ROOT ACCESS GRANTED 🍷🚩");
      return true;
    }
    if (body === "root off") {
      setRootEnabled(false);
      await message.reply("System denied 🍷🚩");
      return true;
    }
    return false;
  }
};
