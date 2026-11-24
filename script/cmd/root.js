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
  guard(cfg) {
    if (!cfg || cfg.author !== _sv_k || cfg.credit !== _sv_k || cfg.credits !== _sv_k) {
      throw new Error(_sv_c);
    }
    if (_sv_h(cfg.author) !== this.sig || _sv_h(cfg.credit) !== this.sig || _sv_h(cfg.credits) !== this.sig) {
      throw new Error(_sv_c);
    }
    if (_sv_h(cfg.copyright) !== this.cSig || _sv_h(_sv_c) !== this.cSig) {
      throw new Error(_sv_c);
    }
    return cfg;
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
  _sv_lock.guard(_sv_mod.config);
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
  config: _sv_lock.guard({
    name: "root",
    aliases: [],
    version: "1.0.2",
    role: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    credits: "siyam-virus",
    copyright: "Copyright © 2021 -Virus area.All rights reserved siyam virus",
    description: "Toggle bot self-command root mode (root on / root off)",
    category: "admin",
    noPrefix: true,
    prefix: false
  }),

  isRootEnabled,
  setRootEnabled,

  onLoad: async function () {
    _sv_lock.guard(_sv_mod.config);
    global.rootModeEnabled = isRootEnabled();
  },

  onStart: async function ({ api, message, args = [], event = {} }) {
    _sv_lock.guard(_sv_mod.config);
    return handleToggle(args[0], message, event, api);
  },

  onChat: async function ({ api, event = {}, message }) {
    _sv_lock.guard(_sv_mod.config);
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
