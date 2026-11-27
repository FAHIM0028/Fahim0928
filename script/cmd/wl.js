"use strict";

const fs = require("fs-extra");
const path = require("path");

const CACHE_DIR = path.join(process.cwd(), "cache");
const WL_STATE_FILE = path.join(CACHE_DIR, "whitelist_state.json");

function normalizeId(val) {
  if (val == null) return "";
  if (typeof val === "object") {
    val = val.id || val.jid || val.lid || val.userID || val.threadID || "";
  }
  return String(val).trim().split(":")[0].split("@")[0];
}

function getConfigRef() {
  if (global?.GoatBot?.config) {
    if (!global.GoatBot.config.whiteListMode) {
      global.GoatBot.config.whiteListMode = { enable: false, whiteListIds: [] };
    }
    if (!Array.isArray(global.GoatBot.config.whiteListMode.whiteListIds)) {
      global.GoatBot.config.whiteListMode.whiteListIds = [];
    }
    return global.GoatBot.config;
  }

  try {
    fs.ensureDirSync(CACHE_DIR);
    if (!fs.existsSync(WL_STATE_FILE)) {
      fs.writeJsonSync(WL_STATE_FILE, { enable: false, whiteListIds: [] }, { spaces: 2 });
    }
    const stored = fs.readJsonSync(WL_STATE_FILE, { throws: false }) || {};
    return {
      whiteListMode: {
        enable: Boolean(stored.enable),
        whiteListIds: Array.isArray(stored.whiteListIds)
          ? stored.whiteListIds.map(normalizeId).filter(Boolean)
          : []
      }
    };
  } catch (_) {
    return {
      whiteListMode: {
        enable: false,
        whiteListIds: []
      }
    };
  }
}

function saveConfigRef(cfg) {
  try {
    const cleanIds = Array.from(
      new Set((cfg.whiteListMode?.whiteListIds || []).map(normalizeId).filter(Boolean))
    );
    cfg.whiteListMode = {
      enable: Boolean(cfg.whiteListMode?.enable),
      whiteListIds: cleanIds
    };

    if (global?.GoatBot?.config) {
      global.GoatBot.config.whiteListMode = cfg.whiteListMode;
    }

    fs.ensureDirSync(CACHE_DIR);
    fs.writeJsonSync(WL_STATE_FILE, cfg.whiteListMode, { spaces: 2 });

    if (global?.client?.dirConfig && fs.existsSync(global.client.dirConfig)) {
      const diskCfg = fs.readJsonSync(global.client.dirConfig, { throws: false }) || {};
      diskCfg.whiteListMode = cfg.whiteListMode;
      fs.writeFileSync(global.client.dirConfig, JSON.stringify(diskCfg, null, 2));
    }
  } catch (_) {}
}

function extractUids(event = {}, args = []) {
  const mentions =
    event?.mentions ||
    event?.message?.extendedTextMessage?.contextInfo?.mentionedJid ||
    event?.message?.contextInfo?.mentionedJid ||
    {};

  if (Array.isArray(mentions) && mentions.length > 0) {
    return mentions.map(normalizeId).filter(Boolean);
  }
  if (typeof mentions === "object" && Object.keys(mentions).length > 0) {
    return Object.keys(mentions).map(normalizeId).filter(Boolean);
  }
  if (event?.messageReply?.senderID) {
    const id = normalizeId(event.messageReply.senderID);
    return id ? [id] : [];
  }
  const replyPart =
    event?.message?.extendedTextMessage?.contextInfo?.participant ||
    event?.message?.contextInfo?.participant;
  if (replyPart) {
    const id = normalizeId(replyPart);
    return id ? [id] : [];
  }
  return args
    .slice(1)
    .map((arg) => String(arg).replace(/\D/g, ""))
    .filter((d) => d.length > 0);
}

async function resolveName(uid, usersData, api, event) {
  if (usersData && typeof usersData.getName === "function") {
    try {
      const name = await usersData.getName(uid);
      if (name) return name;
    } catch (_) {}
  }
  const ctx = event?.message?.extendedTextMessage?.contextInfo;
  if (ctx?.mentionedJid && Array.isArray(ctx.mentionedJid)) {
    return uid;
  }
  if (api?.sock?.user?.id && String(api.sock.user.id).startsWith(uid)) {
    return api.sock.user.name || uid;
  }
  return uid;
}

module.exports = {
  config: {
    name: "wl",
    version: "1.0",
    author: "siyam-virus",
    credit: "siyam-virus",
    countDown: 5,
    role: 0,
    noPrefix: true,
    longDescription: {
      en: "Add, remove, edit whiteListIds"
    },
    category: "owner",
    guide: {
      en:
        "   {pn} [add | -a] <uid | @tag>: Add admin role for user" +
        "\n   {pn} [remove | -r] <uid | @tag>: Remove admin role of user" +
        "\n   {pn} [list | -l]: List all admins" +
        "\n   {pn} [ on | off ]: enable and disable whiteList mode"
    }
  },

  langs: {
    en: {
      added: "✅ | Added whiteList role for %1 users:\n%2",
      alreadyAdmin: "\n⚠ | %1 users already have whiteList role:\n%2",
      missingIdAdd: "⚠ | Please enter ID or tag user to add in whiteListIds",
      removed: "✅ | Removed whiteList role of %1 users:\n%2",
      notAdmin: "⚠ | %1 users don't have whiteListIds role:\n%2",
      missingIdRemove: "⚠ | Please enter ID or tag user to remove whiteListIds",
      listAdmin: "👑 | List of whiteListIds:\n%1",
      enable: "✅ Turned on-----𝗘͜͡𝗥𝗢𝗢𝗥 🍷🌪️\n\n____👀⚡",
      disable: "✅ Turned off..............⚡ 𝗩͟𝗜͟͠𝗥𝗨𝗦"
    }
  },

  onStart: async function ({ message, args = [], usersData, event = {}, getLang, api }) {
    const config = getConfigRef();
    const t = (key, ...vals) => {
      if (typeof getLang === "function") return getLang(key, ...vals);
      let str = module.exports.langs.en[key] || "";
      vals.forEach((v, idx) => {
        str = str.replace(`%${idx + 1}`, v);
      });
      return str;
    };

    const reply = async (txt) => {
      if (typeof message?.reply === "function") return message.reply(txt);
      const jid = event?.threadID || event?.key?.remoteJid || message?.threadID;
      if (jid && typeof api?.sendMessage === "function") {
        return api.sendMessage(txt, jid, event?.messageID || event?.key);
      }
    };

    switch (String(args[0] || "").toLowerCase()) {
      case "add":
      case "-a": {
        const uids = extractUids(event, args);
        if (!uids.length) return reply(t("missingIdAdd"));

        const currentIds = config.whiteListMode.whiteListIds.map(normalizeId);
        const notAdminIds = [];
        const adminIds = [];
        for (const uid of uids) {
          if (currentIds.includes(uid)) adminIds.push(uid);
          else if (!notAdminIds.includes(uid)) notAdminIds.push(uid);
        }

        config.whiteListMode.whiteListIds = [...currentIds, ...notAdminIds];
        const getNames = await Promise.all(
          uids.map(async (uid) => ({ uid, name: await resolveName(uid, usersData, api, event) }))
        );
        saveConfigRef(config);

        return reply(
          (notAdminIds.length > 0
            ? t(
                "added",
                notAdminIds.length,
                getNames
                  .filter((x) => notAdminIds.includes(x.uid))
                  .map(({ uid, name }) => `• ${name} (${uid})`)
                  .join("\n")
              )
            : "") +
            (adminIds.length > 0
              ? t("alreadyAdmin", adminIds.length, adminIds.map((uid) => `• ${uid}`).join("\n"))
              : "")
        );
      }

      case "remove":
      case "-r": {
        const uids = extractUids(event, args);
        if (!uids.length) return reply(t("missingIdRemove"));

        const currentIds = config.whiteListMode.whiteListIds.map(normalizeId);
        const notAdminIds = [];
        const adminIds = [];
        for (const uid of uids) {
          if (currentIds.includes(uid)) {
            if (!adminIds.includes(uid)) adminIds.push(uid);
          } else if (!notAdminIds.includes(uid)) {
            notAdminIds.push(uid);
          }
        }

        config.whiteListMode.whiteListIds = currentIds.filter((id) => !adminIds.includes(id));

        const getNames = await Promise.all(
          adminIds.map(async (uid) => ({ uid, name: await resolveName(uid, usersData, api, event) }))
        );
        saveConfigRef(config);

        return reply(
          (adminIds.length > 0
            ? t("removed", adminIds.length, getNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n"))
            : "") +
            (notAdminIds.length > 0
              ? t("notAdmin", notAdminIds.length, notAdminIds.map((uid) => `• ${uid}`).join("\n"))
              : "")
        );
      }

      case "list":
      case "-l": {
        const list = (config.whiteListMode.whiteListIds || []).map(normalizeId).filter(Boolean);
        const getNames = await Promise.all(
          list.map(async (uid) => ({ uid, name: await resolveName(uid, usersData, api, event) }))
        );
        return reply(t("listAdmin", getNames.map(({ uid, name }) => `• ${name} (${uid})`).join("\n")));
      }

      case "on": {
        config.whiteListMode.enable = true;
        saveConfigRef(config);
        return reply(t("enable"));
      }

      case "off": {
        config.whiteListMode.enable = false;
        saveConfigRef(config);
        return reply(t("disable"));
      }

      default: {
        if (typeof message?.SyntaxError === "function") return message.SyntaxError();
        return reply(module.exports.config.guide.en.replace(/\{pn\}/g, "wl"));
      }
    }
  }
};
