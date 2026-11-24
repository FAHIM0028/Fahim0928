"use strict";

const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");

const _sv_0x1 = "Copyright © 2021 -Virus area.All rights reserved siyam virus";
const _sv_0x2 = "siyam-virus";
const _sv_0x3 = path.join(process.cwd(), "cache");
const _sv_0x4 = path.join(_sv_0x3, "root_mode.json");

try {
  fs.ensureDirSync(_sv_0x3);
} catch (_) {}

function _sv_0x5(x) {
  try {
    return crypto.createHash("sha256").update(String(x ?? "")).digest("hex");
  } catch (_) {
    return "";
  }
}

const _sv_0x6 = Object.freeze({
  k: _sv_0x5(_sv_0x2),
  c: _sv_0x5(_sv_0x1),
  ok(m) {
    const cfg = m && m.config ? m.config : null;
    if (!cfg) return false;
    return (
      _sv_0x5(_sv_0x2) === this.k &&
      _sv_0x5(_sv_0x1) === this.c &&
      _sv_0x5(cfg.author) === this.k &&
      _sv_0x5(cfg.credit) === this.k &&
      _sv_0x5(cfg.credits) === this.k &&
      _sv_0x5(cfg.copyright) === this.c
    );
  }
});

function isRootEnabled() {
  try {
    if (!fs.existsSync(_sv_0x4)) return false;
    const raw = fs.readFileSync(_sv_0x4, "utf8");
    const data = JSON.parse(raw || "{}");
    return Boolean(data && data.enabled);
  } catch (_) {
    return false;
  }
}

function setRootEnabled(enabled) {
  try {
    fs.ensureDirSync(_sv_0x3);
    const state = Boolean(enabled);
    fs.writeFileSync(
      _sv_0x4,
      JSON.stringify({ enabled: state, updatedAt: Date.now() }, null, 2),
      "utf8"
    );
    global.rootModeEnabled = state;
  } catch (_) {}
}

function _sv_0x7(ev = {}, msg = {}, a = []) {
  if (Array.isArray(a) && a.length > 0) {
    const joined = a.join(" ").trim().toLowerCase();
    if (joined === "on" || joined === "off" || joined === "root on" || joined === "root off") {
      return joined.replace(/^root\s+/, "");
    }
  }

  const txt = String(
    ev?.body ??
      msg?.body ??
      ev?.message?.conversation ??
      ev?.message?.extendedTextMessage?.text ??
      ev?.message?.ephemeralMessage?.message?.conversation ??
      ev?.message?.ephemeralMessage?.message?.extendedTextMessage?.text ??
      ""
  )
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  if (txt === "root on" || txt === "/root on" || txt === "!root on" || txt === ".root on") {
    return "on";
  }
  if (txt === "root off" || txt === "/root off" || txt === "!root off" || txt === ".root off") {
    return "off";
  }
  if (txt === "root") {
    return "";
  }
  return null;
}

async function _sv_0x8(text, message, event, api) {
  try {
    const out = `${text}\n\n${_sv_0x1}`;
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
  if (!_sv_0x6.ok(_sv_0x9)) return;
  const clean = String(mode || "").trim().toLowerCase();

  if (clean === "on") {
    setRootEnabled(true);
    return _sv_0x8("SYSTEM ROOT ACCESS GRANTED 🍷🚩", message, event, api);
  }

  if (clean === "off") {
    setRootEnabled(false);
    return _sv_0x8("System denied 🍷🚩", message, event, api);
  }

  return _sv_0x8("Use: root on / root off", message, event, api);
}

const _sv_0x9 = {
  config: {
    name: "root",
    aliases: [],
    version: "1.0.4",
    role: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    credits: "siyam-virus",
    copyright: "Copyright © 2021 -Virus area.All rights reserved siyam virus",
    description: "Toggle bot self-command root mode (root on / root off)",
    category: "admin",
    noPrefix: true,
    prefix: false
  },

  isRootEnabled,
  setRootEnabled,

  onLoad: async function () {
    if (!_sv_0x6.ok(_sv_0x9)) return;
    global.rootModeEnabled = isRootEnabled();
  },

  onStart: async function ({ api, message, args = [], event = {} }) {
    if (!_sv_0x6.ok(_sv_0x9)) return;
    const mode = _sv_0x7(event, message, args);
    if (mode === null) return;
    return handleToggle(mode, message, event, api);
  },

  onChat: async function ({ api, event = {}, message, args = [] }) {
    if (!_sv_0x6.ok(_sv_0x9)) return;
    const mode = _sv_0x7(event, message, args);
    if (mode === null) return;
    return handleToggle(mode, message, event, api);
  }
};

module.exports = _sv_0x9;
