// Siyamvirus - Siyam-wp67 WhatsApp Bot Core
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const qrcode = require("qrcode-terminal");
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const PREFIX = "!";
const OWNER = "Siyamvirus";
const commands = new Map();
const aliasesMap = new Map();
const chatHandlers = [];
const loadHandlers = [];
const replyHandlers = new Map();
const reactionHandlers = new Map();

process.on("unhandledRejection", (err) => {
  console.error(`UnhandledRejection (${OWNER}):`, err?.message || err);
});

process.on("uncaughtException", (err) => {
  const msg = String(err?.message || err || "");
  if (
    msg.includes("MessageCounterError") ||
    msg.includes("Failed to decrypt") ||
    msg.includes("Bad MAC")
  ) {
    console.warn(`Session warning ignored (${OWNER}): ${msg}`);
    return;
  }
  console.error(`UncaughtException (${OWNER}):`, msg);
});

function getCurrentDhakaTime() {
  return new Date().toLocaleTimeString("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
}

function appendTime(text) {
  const clean = String(text || "").trim();
  if (!clean) return "";
  return `${clean}\n\n🕒 Time: ${getCurrentDhakaTime()}`;
}

global.GoatBot = global.GoatBot || {};
global.GoatBot.commands = commands;
global.GoatBot.aliases = aliasesMap;
global.GoatBot.onReply = replyHandlers;
global.GoatBot.onReaction = reactionHandlers;
global.GoatBot.config = global.GoatBot.config || {
  prefix: PREFIX,
  adminOnly: false,
  adminBot: [],
  whiteListModeThread: { whiteListThreadIds: [] }
};

global.client = global.client || {
  dirConfig: path.join(__dirname, "config.json")
};

global.db = global.db || { allThreadData: [] };

const threadStore = new Map();

global.utils = global.utils || {
  getPrefix: (threadID) => {
    const saved = threadStore.get(threadID)?.prefix;
    return saved || global.GoatBot.config.prefix || PREFIX;
  },
  getStreamFromURL: async (url) => {
    const res = await axios.get(url, {
      responseType: "stream",
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    return res.data;
  },
  removeHomeDir: (str = "") => String(str),
  findUid: async (link) => String(link || "")
};

const usersData = {
  get: async (id) => ({ id, name: "User" })
};

const threadsData = {
  get: async (threadID, subPath, defaultVal) => {
    const row = threadStore.get(threadID) || { settings: {}, data: {} };
    if (!subPath) return row;
    const parts = subPath.split(".");
    let cur = row;
    for (const p of parts) {
      if (cur && Object.prototype.hasOwnProperty.call(cur, p)) {
        cur = cur[p];
      } else {
        return defaultVal;
      }
    }
    return cur === undefined ? defaultVal : cur;
  },
  set: async (threadID, value, subPath) => {
    const row = threadStore.get(threadID) || { settings: {}, data: {} };
    if (!subPath) {
      threadStore.set(threadID, value);
      return true;
    }
    const parts = subPath.split(".");
    let cur = row;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
    threadStore.set(threadID, row);
    return true;
  }
};

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function registerCommandObj(cmd, fallbackName) {
  const name = (
    cmd?.config?.name ||
    cmd?.name ||
    fallbackName ||
    ""
  )
    .toLowerCase()
    .trim();
  if (!name) return;

  commands.set(name, cmd);

  const cmdAliases = cmd?.config?.aliases;
  if (Array.isArray(cmdAliases)) {
    for (const al of cmdAliases) {
      if (typeof al === "string" && al.trim()) {
        aliasesMap.set(al.toLowerCase().trim(), name);
      }
    }
  }

  if (typeof cmd?.onChat === "function") {
    chatHandlers.push(cmd);
  }
  if (typeof cmd?.onLoad === "function") {
    loadHandlers.push(cmd);
  }
}

function loadCommands(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  try {
    if (!fs.statSync(dirPath).isDirectory()) return;
  } catch (_) {
    return;
  }
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      loadCommands(fullPath);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      try {
        delete require.cache[require.resolve(fullPath)];
        const cmd = require(fullPath);
        registerCommandObj(cmd, entry.name.replace(/\.js$/i, ""));
      } catch (e) {
        console.log(`Failed to load ${entry.name} (${OWNER}): ${e.message}`);
      }
    }
  }
}

function buildApi(sock, msg) {
  const reactFn = async (emoji, messageID, threadID, cb) => {
    try {
      const target = threadID || msg.key.remoteJid;
      const keyObj = messageID
        ? { remoteJid: target, fromMe: false, id: messageID }
        : msg.key;
      const res = await sock.sendMessage(target, {
        react: { text: emoji, key: keyObj }
      });
      if (typeof cb === "function") cb(null, res);
      return res;
    } catch (err) {
      if (typeof cb === "function") cb(err);
    }
  };

  const sendFn = async (body, threadID, callbackOrReplyID, maybeCallback) => {
    const target = threadID || msg.key.remoteJid;
    const hasQuoteId = typeof callbackOrReplyID === "string" && msg.key?.id;
    const cb =
      typeof callbackOrReplyID === "function"
        ? callbackOrReplyID
        : typeof maybeCallback === "function"
        ? maybeCallback
        : null;

    try {
      const sendOpts = hasQuoteId ? { quoted: msg } : {};
      let sent = null;

      if (typeof body === "string") {
        sent = await sock.sendMessage(target, { text: appendTime(body) }, sendOpts);
      } else if (body && typeof body === "object") {
        const rawCaption = body.body ? String(body.body) : "";
        const timedCaption = rawCaption ? appendTime(rawCaption) : "";
        const mentions = Array.isArray(body.mentions)
          ? body.mentions.map((m) => (typeof m === "string" ? m : m.id)).filter(Boolean)
          : undefined;

        if (body.attachment) {
          let mediaPayload = null;
          let isVideo = false;

          if (Buffer.isBuffer(body.attachment)) {
            mediaPayload = body.attachment;
          } else if (typeof body.attachment === "string" && fs.existsSync(body.attachment)) {
            mediaPayload = fs.readFileSync(body.attachment);
            isVideo = body.attachment.toLowerCase().endsWith(".mp4");
          } else if (body.attachment && typeof body.attachment[Symbol.asyncIterator] === "function") {
            mediaPayload = await streamToBuffer(body.attachment);
            isVideo = true;
          }

          if (mediaPayload) {
            const mediaContent = isVideo
              ? { video: mediaPayload, ...(mentions ? { mentions } : {}) }
              : { image: mediaPayload, ...(mentions ? { mentions } : {}) };

            // Video/Photo আগে পাঠানো হবে
            sent = await sock.sendMessage(target, mediaContent, sendOpts);

            // Text ও Time পরের মেসেজে আলাদাভাবে পাঠানো হবে
            const nextText = timedCaption || `🕒 Time: ${getCurrentDhakaTime()}`;
            sent = await sock.sendMessage(target, {
              text: nextText,
              ...(mentions ? { mentions } : {})
            });
          } else if (timedCaption) {
            sent = await sock.sendMessage(
              target,
              { text: timedCaption, ...(mentions ? { mentions } : {}) },
              sendOpts
            );
          }
        } else if (timedCaption) {
          sent = await sock.sendMessage(
            target,
            { text: timedCaption, ...(mentions ? { mentions } : {}) },
            sendOpts
          );
        }
      }

      const formattedInfo = {
        messageID: sent?.key?.id || "",
        threadID: target
      };
      if (cb) cb(null, formattedInfo);
      return formattedInfo;
    } catch (err) {
      if (cb) cb(err);
    }
  };

  return {
    sendMessage: sendFn,
    reply: async (body, cb) => {
      return await sendFn(body, msg.key.remoteJid, msg.key?.id || "", cb);
    },
    unsendMessage: async (messageID, cb) => {
      try {
        const target = msg.key.remoteJid;
        const delKey = messageID
          ? { remoteJid: target, fromMe: true, id: messageID }
          : msg.key;
        const res = await sock.sendMessage(target, { delete: delKey });
        if (typeof cb === "function") cb(null, res);
        return res;
      } catch (err) {
        if (typeof cb === "function") cb(err);
      }
    },
    setMessageReaction: reactFn,
    messageReaction: reactFn
  };
}

function buildEvent(msg, body, args, senderID, threadID, api) {
  const ext = msg.message?.extendedTextMessage;
  const quotedId = ext?.contextInfo?.stanzaId || "";
  const quotedText =
    ext?.contextInfo?.quotedMessage?.conversation ||
    ext?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
    "";
  const quotedSender = ext?.contextInfo?.participant || "";
  const mentionedJids = ext?.contextInfo?.mentionedJid || [];
  const mentions = {};
  for (const jid of mentionedJids) {
    mentions[jid] = `@${jid.split("@")[0]}`;
  }

  return {
    threadID,
    senderID,
    senderName: msg.pushName || "User",
    body,
    args,
    messageID: msg.key.id,
    isGroup: threadID.endsWith("@g.us"),
    mentions,
    type: quotedText ? "message_reply" : "message",
    reply: async (text, cb) => {
      return await api.sendMessage(text, threadID, msg.key.id, cb);
    },
    messageReply: quotedText
      ? { messageID: quotedId, body: quotedText, senderID: quotedSender, attachments: [] }
      : null
  };
}

function buildMessageHelper(api, event) {
  return {
    send: (body, cb) => api.sendMessage(body, event.threadID, cb),
    reply: (body, cb) => api.sendMessage(body, event.threadID, event.messageID, cb)
  };
}

let isBooting = false;

async function boot() {
  if (isBooting) return;
  isBooting = true;

  try {
    commands.clear();
    aliasesMap.clear();
    chatHandlers.length = 0;
    loadHandlers.length = 0;

    loadCommands(path.join(__dirname, "cmds"));
    loadCommands(path.join(__dirname, "scripts", "cmds"));
    loadCommands(path.join(__dirname, "script", "cmd"));

    const { state, saveCreds } = await useMultiFileAuthState("./auth_info");
    const sock = makeWASocket({
      auth: state,
      logger: pino({ level: "silent" })
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
      if (qr) {
        qrcode.generate(qr, { small: true });
      }
      if (connection === "close") {
        isBooting = false;
        const code = lastDisconnect?.error?.output?.statusCode;
        if (code !== DisconnectReason.loggedOut) {
          setTimeout(() => boot(), 3000);
        }
      } else if (connection === "open") {
        isBooting = false;
        console.log(`Connected | ${OWNER}`);
        const baseApi = buildApi(sock, { key: { remoteJid: sock.user?.id || "" } });
        for (const cmdObj of loadHandlers) {
          try {
            await cmdObj.onLoad({ api: baseApi });
          } catch (err) {
            console.error(`onLoad error (${OWNER}):`, err.message);
          }
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      const msg = messages?.[0];
      if (!msg?.message || msg.key?.fromMe) return;

      const threadID = msg.key.remoteJid;
      const senderID = msg.key.participant || msg.key.remoteJid;
      const rawText = (
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        ""
      ).trim();

      if (!rawText) return;

      const api = buildApi(sock, msg);
      const activePrefix = global.utils.getPrefix(threadID);

      const quotedId = msg.message?.extendedTextMessage?.contextInfo?.stanzaId;
      if (quotedId && replyHandlers.has(quotedId)) {
        const replyData = replyHandlers.get(quotedId);
        const targetCmdName = replyData.commandName || replyData.name;
        const targetCmd = commands.get(targetCmdName);
        if (targetCmd && typeof targetCmd.onReply === "function") {
          const event = buildEvent(msg, rawText, rawText.split(/\s+/), senderID, threadID, api);
          const message = buildMessageHelper(api, event);
          try {
            await targetCmd.onReply({
              api,
              event,
              message,
              Reply: replyData,
              usersData,
              threadsData
            });
            return;
          } catch (err) {
            await sock.sendMessage(threadID, { text: appendTime(`Error: ${err.message}`) });
            return;
          }
        }
      }

      if (rawText.length <= 3 && reactionHandlers.size > 0) {
        for (const [keyId, reactData] of reactionHandlers.entries()) {
          const targetCmd = commands.get(reactData.commandName);
          if (targetCmd && typeof targetCmd.onReaction === "function") {
            const event = {
              ...buildEvent(msg, rawText, [], senderID, threadID, api),
              userID: senderID,
              reaction: rawText,
              messageID: keyId
            };
            const message = buildMessageHelper(api, event);
            reactionHandlers.delete(keyId);
            try {
              await targetCmd.onReaction({
                api,
                event,
                message,
                Reaction: reactData,
                usersData,
                threadsData
              });
              return;
            } catch (err) {
              await sock.sendMessage(threadID, { text: appendTime(`Error: ${err.message}`) });
              return;
            }
          }
        }
      }

      if (!rawText.startsWith(activePrefix)) {
        const event = buildEvent(msg, rawText, [], senderID, threadID, api);
        const message = buildMessageHelper(api, event);
        const getLang = (key, ...vals) => {
          let s = key;
          vals.forEach((v, idx) => {
            s = s.replace(`%${idx + 1}`, v);
          });
          return s;
        };
        for (const cmdObj of chatHandlers) {
          try {
            await cmdObj.onChat({ api, event, message, args: [], usersData, threadsData, getLang });
          } catch (err) {
            console.error(`onChat error (${OWNER}):`, err.message);
          }
        }
        return;
      }

      const parts = rawText.slice(activePrefix.length).trim().split(/\s+/);
      const rawCmdName = parts.shift()?.toLowerCase();
      if (!rawCmdName) return;

      const resolvedName = commands.has(rawCmdName)
        ? rawCmdName
        : aliasesMap.get(rawCmdName);

      if (!resolvedName) return;
      const cmdObj = commands.get(resolvedName);
      if (!cmdObj || typeof cmdObj.onStart !== "function") return;

      const event = buildEvent(msg, rawText, parts, senderID, threadID, api);
      const message = buildMessageHelper(api, event);
      const role = 2;
      const getLang = (key, ...vals) => {
        const langPack = cmdObj.langs?.en || cmdObj.langs?.bn || {};
        let template = langPack[key] || key;
        vals.forEach((v, idx) => {
          template = template.replace(`%${idx + 1}`, v);
        });
        return template;
      };

      try {
        await cmdObj.onStart({
          api,
          event,
          message,
          args: parts,
          usersData,
          threadsData,
          role,
          commandName: resolvedName,
          getLang
        });
      } catch (err) {
        await sock.sendMessage(threadID, {
          text: appendTime(`Error: ${err.message}\nBy ${OWNER}`)
        });
      }
    });
  } catch (e) {
    isBooting = false;
    console.error(`Boot error (${OWNER}):`, e.message);
    setTimeout(() => boot(), 3000);
  }
}

boot();
