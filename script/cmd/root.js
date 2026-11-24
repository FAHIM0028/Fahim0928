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
    fs.ensureDirSync(CACHE_DIR);
    fs.writeJsonSync(
      ROOT_STATE_FILE,
      { enabled: Boolean(enabled), updatedAt: Date.now() },
      { spaces: 2 }
    );
  } catch (e) {
    console.error("Failed to write root_mode.json:", e);
  }
}

async function handleToggle(mode, message) {
  const cleanMode = String(mode || "").toLowerCase().trim();

  if (cleanMode === "on") {
    setRootEnabled(true);
    return message.reply("SYSTEM ROOT ACCESS GRANTED 🍷🚩");
  }

  if (cleanMode === "off") {
    setRootEnabled(false);
    return message.reply("System denied 🍷🚩");
  }

  return message.reply("Use: root on / root off");
}

module.exports = {
  config: {
    name: "root",
    aliases: [],
    version: "1.0.1",
    role: 0, // সমস্যা হলে 2 থেকে 0 করে আগে টেস্ট করুন; ঠিক হলে আবার 2 করতে পারেন
    author: "Siyamvirus",
    credit: "Siyamvirus",
    description: "Toggle bot self-command root mode (root on / root off)",
    category: "admin",
    noPrefix: true
  },

  isRootEnabled,
  setRootEnabled,

  onStart: async function ({ message, args = [] }) {
    return handleToggle(args[0], message);
  },

  onChat: async function ({ event, message }) {
    const body = String(event?.body || "").trim().toLowerCase();
    if (body === "root on") {
      return handleToggle("on", message);
    }
    if (body === "root off") {
      return handleToggle("off", message);
    }
  }
};
