"use strict";

const fs = require("fs-extra");
const path = require("path");

const _sv_c = "Copyright © 2021 -Virus area.All rights reserved siyam virus";
const _sv_k = "siyam-virus";
const _sv_d = path.join(process.cwd(), "cache", "wl_data");
const _sv_f = path.join(_sv_d, "whitelist.json");

fs.ensureDirSync(_sv_d);

function _sv_h(s) {
  return Buffer.from(String(s || ""), "utf8").toString("base64");
}

function _sv_v(cfg) {
  const e1 = "Q29weXJpZ2h0IMKpIDIwMjEgLVZpcnVzIGFyZWEuQWxsIHJpZ2h0cyByZXNlcnZlZCBzaXlhbSB2aXJ1cw==";
  const e2 = "c2l5YW0tdmlydXM=";
  return (
    _sv_h(_sv_c) === e1 &&
    _sv_h(_sv_k) === e2 &&
    _sv_h(cfg?.author) === e2 &&
    _sv_h(cfg?.credits) === e2 &&
    _sv_h(cfg?.credit) === e2 &&
    _sv_h(cfg?.copyright) === e1
  );
}

function _sv_g(cfg) {
  if (!_sv_v(cfg)) {
    throw new Error(_sv_c);
  }
}

function _sv_load() {
  const def = { enable: false, whiteListIds: [] };
  try {
    if (fs.existsSync(_sv_f)) {
      const parsed = JSON.parse(fs.readFileSync(_sv_f, "utf8"));
      return {
        enable: Boolean(parsed?.enable),
        whiteListIds: Array.isArray(parsed?.whiteListIds)
          ? parsed.whiteListIds.map(String)
          : []
      };
    }
  } catch (_) {}
  return def;
}

function _sv_sync(stateObj, api) {
  try {
    fs.writeFileSync(_sv_f, JSON.stringify(stateObj, null, 2));
  } catch (_) {}

  global.wlState = stateObj;
  global.whiteListMode = stateObj;

  if (global.GoatBot && global.GoatBot.config) {
    global.GoatBot.config.whiteListMode = stateObj;
    if (global.client && global.client.dirConfig) {
      try {
        const rawCfg = fs.existsSync(global.client.dirConfig)
          ? JSON.parse(fs.readFileSync(global.client.dirConfig, "utf8"))
          : {};
        rawCfg.whiteListMode = stateObj;
        fs.writeFileSync(global.client.dirConfig, JSON.stringify(rawCfg, null, 2));
      } catch (_) {}
    }
  }

  if (api && typeof api === "object") {
    api.whiteListMode = stateObj;
  }
}

function _sv_norm(raw = "") {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.includes("@")) return s.split(":")[0];
  const d = s.replace(/\D/g, "");
  return d || s;
}

function _sv_extractUids(args = [], event = {}, message = {}) {
  const set = new Set();
  const mList = [
    event?.mentions,
    event?.mentionedJid,
    event?.message?.extendedTextMessage?.contextInfo?.mentionedJid,
    message?.mentionedJid
  ];

  for (const m of mList) {
    if (!m) continue;
    if (Array.isArray(m)) {
      for (const item of m) {
        const n = _sv_norm(typeof item === "string" ? item : item?.jid || item?.id || "");
        if (n) set.add(n);
      }
    } else if (typeof m === "object") {
      for (const [k, v] of Object.entries(m)) {
        const n1 = _sv_norm(k);
        const n2 = _sv_norm(typeof v === "string" ? v : "");
        if (n1) set.add(n1);
        if (n2) set.add(n2);
      }
    }
  }

  const replySender =
    event?.messageReply?.senderID ||
    event?.messageReply?.participant ||
    event?.quotedMsg?.senderID ||
    event?.quotedMsg?.participant ||
    "";
  if (set.size === 0 && replySender) {
    const nr = _sv_norm(replySender);
    if (nr) set.add(nr);
  }

  for (const a of args.slice(1)) {
    const clean = String(a || "").replace(/^@/, "").trim();
    if (/^\d{5,20}$/.test(clean.replace(/\D/g, ""))) {
      const nd = _sv_norm(clean);
      if (nd) set.add(nd);
    }
  }

  return [...set];
}

async function _sv_name(uid, usersData, api) {
  const cleanId = String(uid || "").split("@")[0];
  if (usersData && typeof usersData.getName === "function") {
    try {
      const nm = await usersData.getName(cleanId);
      if (nm) return String(nm);
    } catch (_) {}
  }
  if (usersData && typeof usersData.get === "function") {
    try {
      const u = await usersData.get(cleanId);
      if (u?.name) return String(u.name);
    } catch (_) {}
  }
  const chat = api?.sock?.chats?.[uid] || api?.sock?.chats?.[cleanId];
  const contact = api?.sock?.contacts?.[uid] || api?.sock?.contacts?.[cleanId];
  return (
    chat?.name ||
    chat?.pushName ||
    chat?.notify ||
    contact?.name ||
    contact?.pushName ||
    contact?.notify ||
    cleanId
  );
}

const _sv_langs = {
  added: "✅ | Added whiteList role for %1 users:\n%2",
  alreadyAdmin: "\n⚠ | %1 users already have whiteList role:\n%2",
  missingIdAdd: "⚠ | Please enter ID or tag user to add in whiteListIds",
  removed: "✅ | Removed whiteList role of %1 users:\n%2",
  notAdmin: "⚠ | %1 users don't have whiteListIds role:\n%2",
  missingIdRemove: "⚠ | Please enter ID or tag user to remove whiteListIds",
  listAdmin: "👑 | List of whiteListIds:\n%1",
  enable: "✅ Turned on-----𝗘͜͡𝗥𝗢𝗢𝗥 🍷🌪️\n\n____👀⚡",
  disable: "✅ Turned off..............⚡ 𝗩͟𝗜͟͠𝗥𝗨𝗦"
};

function _sv_fmt(key, ...vals) {
  let tpl = _sv_langs[key] || "";
  vals.forEach((v, i) => {
    tpl = tpl.replace(new RegExp(`%${i + 1}`, "g"), String(v));
  });
  return `${tpl}\n\n${_sv_c}`;
}

async function _sv_run({ api, message = {}, args = [], usersData, event = {} }) {
  _sv_g(_sv_mod.config);
  const state = _sv_load();
  _sv_sync(state, api);

  const sub = String(args[0] || "").toLowerCase().trim();
  const replyFn =
    typeof message?.reply === "function"
      ? (txt) => message.reply(txt)
      : (txt) => api?.sendMessage?.(txt, event?.threadID || event?.key?.remoteJid, event?.messageID || event?.key);

  switch (sub) {
    case "add":
    case "-a": {
      const uids = _sv_extractUids(args, event, message);
      if (!uids.length) return replyFn(_sv_fmt("missingIdAdd"));

      const notAdminIds = [];
      const adminIds = [];
      for (const uid of uids) {
        if (state.whiteListIds.includes(uid)) adminIds.push(uid);
        else notAdminIds.push(uid);
      }

      state.whiteListIds.push(...notAdminIds);
      _sv_sync(state, api);

      const names = await Promise.all(
        uids.map(async (uid) => ({ uid, name: await _sv_name(uid, usersData, api) }))
      );

      const out =
        (notAdminIds.length > 0
          ? _sv_langs.added
              .replace("%1", String(notAdminIds.length))
              .replace(
                "%2",
                names
                  .filter((x) => notAdminIds.includes(x.uid))
                  .map((x) => `• ${x.name} (${x.uid})`)
                  .join("\n")
              )
          : "") +
        (adminIds.length > 0
          ? _sv_langs.alreadyAdmin
              .replace("%1", String(adminIds.length))
              .replace(adminIds.map((uid) => `• ${uid}`).join("\n"))
          : "");

      return replyFn(`${out}\n\n${_sv_c}`);
    }

    case "remove":
    case "-r": {
      const uids = _sv_extractUids(args, event, message);
      if (!uids.length) return replyFn(_sv_fmt("missingIdRemove"));

      const notAdminIds = [];
      const adminIds = [];
      for (const uid of uids) {
        if (state.whiteListIds.includes(uid)) adminIds.push(uid);
        else notAdminIds.push(uid);
      }

      for (const uid of adminIds) {
        const idx = state.whiteListIds.indexOf(uid);
        if (idx !== -1) state.whiteListIds.splice(idx, 1);
      }
      _sv_sync(state, api);

      const names = await Promise.all(
        adminIds.map(async (uid) => ({ uid, name: await _sv_name(uid, usersData, api) }))
      );

      const out =
        (adminIds.length > 0
          ? _sv_langs.removed
              .replace("%1", String(adminIds.length))
              .replace(
                "%2",
                names.map((x) => `• ${x.name} (${x.uid})`).join("\n")
              )
          : "") +
        (notAdminIds.length > 0
          ? _sv_langs.notAdmin
              .replace("%1", String(notAdminIds.length))
              .replace(notAdminIds.map((uid) => `• ${uid}`).join("\n"))
          : "");

      return replyFn(`${out}\n\n${_sv_c}`);
    }

    case "list":
    case "-l": {
      const list = state.whiteListIds;
      const names = await Promise.all(
        list.map(async (uid) => ({ uid, name: await _sv_name(uid, usersData, api) }))
      );
      const formatted = names.length
        ? names.map((x) => `• ${x.name} (${x.uid})`).join("\n")
        : "• None";
      return replyFn(_sv_fmt("listAdmin", formatted));
    }

    case "on": {
      state.enable = true;
      _sv_sync(state, api);
      return replyFn(_sv_fmt("enable"));
    }

    case "off": {
      state.enable = false;
      _sv_sync(state, api);
      return replyFn(_sv_fmt("disable"));
    }

    default: {
      return replyFn(
        `• wl on / off\n• wl add <number/id/reply>\n• wl remove <number/id/reply>\n• wl list\n\n${_sv_c}`
      );
    }
  }
}

const _sv_mod = {
  config: {
    name: "wl",
    version: "1.0.0",
    author: "siyam-virus",
    credits: "siyam-virus",
    credit: "siyam-virus",
    copyright: "Copyright © 2021 -Virus area.All rights reserved siyam virus",
    countDown: 5,
    role: 2,
    prefix: false,
    noPrefix: true,
    longDescription: {
      en: "Add, remove, edit whiteListIds"
    },
    category: "owner",
    guide: {
      en:
        "   {pn} [add | -a] <uid | @tag>: Add admin role for user\n" +
        "   {pn} [remove | -r] <uid | @tag>: Remove admin role of user\n" +
        "   {pn} [list | -l]: List all admins\n" +
        "   {pn} [ on | off ]: enable and disable whiteList mode"
    }
  },

  onLoad: async function ({ api }) {
    _sv_g(_sv_mod.config);
    _sv_sync(_sv_load(), api);
  },

  onChat: async function ({ api, message, usersData, event = {} }) {
    _sv_g(_sv_mod.config);
    const body = String(event?.body || message?.body || "").trim();
    if (!body) return;
    const parts = body.split(/\s+/);
    if (String(parts[0] || "").toLowerCase() !== "wl") return;
    return _sv_run({ api, message, args: parts.slice(1), usersData, event });
  },

  onStart: async function ({ api, message, args = [], usersData, event = {} }) {
    _sv_g(_sv_mod.config);
    return _sv_run({ api, message, args, usersData, event });
  }
};

module.exports = _sv_mod;
