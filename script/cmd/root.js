"use strict";

const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");

const _sv_c = "Copyright © 2021 -Virus area.All rights reserved siyam virus";
const _sv_k = "siyam-virus";
const _sv_dir = path.join(process.cwd(), "cache");
const _sv_file = path.join(_sv_dir, "root_mode.json");

fs.ensureDirSync(_sv_dir);

function _sv_h(v) {
  return crypto.createHash("sha256").update(String(v || "")).digest("hex");
}

const _sv_lock = Object.freeze({
  owner: _sv_k,
  sig: _sv_h(_sv_k),
  cSig: _sv_h(_sv_c),
  check(cfg) {
    const target = cfg || _sv_mod.config;
    if (!target) return false;
    return (
      _sv_h(target.author) === this.sig &&
      _sv_h(target.credit) === this.sig &&
      _sv_h(target.credits) === this.sig &&
      _sv_h(target.copyright) === this.cSig &&
      _sv_h(_sv_c) === this.cSig &&
      _sv_h(_sv_k) === this.sig
    );
  }
});

function isRootEnabled() {
  try {
    if (!fs.existsSync(_sv_file)) return false;
    const data = fs.readJsonSync(_sv_file, { throws: false }) || {};
    return Boolean(data.enabled);
  } catch (_) {
    return false;
  }
}

function setRootEnabled(enabled) {
  try {
    fs.ensureDirSync(_sv_dir);
    const val = Boolean(enabled);
    fs.writeJsonSync(_sv_file, { enabled: val, updatedAt: Date.now() }, { spaces: 2 });
    global.rootModeEnabled = val;
  } catch (_) {}
}

async function _sv_reply(txt, message, event, api) {
  const out = `${txt}\n\n${_sv_c}`;
  if (typeof message?.reply === "function") {
    return message.reply(out);
  }
  const tid = event?.threadID || event?.key?.remoteJid || message?.threadID;
  if (tid && typeof api?.sendMessage === "function") {
    return api.sendMessage(out, tid, event?.messageID || event?.key);
  }
}

async function handleToggle(mode, message, event, api) {
  if (!_sv_lock.check(_sv_mod.config)) return;
  const cleanMode = String(mode || "").toLowerCase().trim();

  if (cleanMode === "on") {
    setRootEnabled(true);
    return _sv_reply("SYSTEM ROOT ACCESS GRANTED 🍷🚩", message, event, api);
  }

  if (cleanMode === "off") {
    setRootEnabled(false);
    return _sv_reply("System denied 🍷🚩", message, event, api);
  }

  return _sv_reply("Use: root on / root off", message, event, api);
}

const _sv_mod = {
  config: {
    name: "root",
    aliases: [],
    version: "1.0.3",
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
    if (!_sv_lock.check(_sv_mod.config)) return;
    global.rootModeEnabled = isRootEnabled();
  },

  onStart: async function ({ api, message, args = [], event = {} }) {
    if (!_sv_lock.check(_sv_mod.config)) return;
    return handleToggle(args[0], message, event, api);
  },

  onChat: async function ({ api, event = {}, message }) {
    if (!_sv_lock.check(_sv_mod.config)) return;
    const body = String(
      event?.body ||
        message?.body ||
        event?.message?.conversation ||
        event?.message?.extendedTextMessage?.text ||
        ""
    )
      .trim()
      .toLowerCase();

    if (body === "root on") {
      return handleToggle("on", message, event, api);
    }
    if (body === "root off") {
      return handleToggle("off", message, event, api);
    }
  }
};

module.exports = _sv_mod;
