// Siyamvirus - Siyam-wp67 WhatsApp Bot Core
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const qrcode = require("qrcode-terminal");
const fs = require("fs");
const path = require("path");

const PREFIX = "!";
const OWNER = "Siyamvirus";
const commands = new Map();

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
        const name =
          cmd?.config?.name ||
          cmd?.name ||
          entry.name.replace(/\.js$/i, "").toLowerCase();
        if (name && typeof cmd === "function") {
          commands.set(name.toLowerCase(), cmd);
        } else if (name && typeof cmd?.run === "function") {
          commands.set(name.toLowerCase(), cmd.run);
        } else if (name && typeof cmd?.onStart === "function") {
          commands.set(name.toLowerCase(), cmd.onStart);
        }
      } catch (e) {
        console.log(`Failed to load ${entry.name} (${OWNER}): ${e.message}`);
      }
    }
  }
}

function buildApi(sock, msg) {
  return {
    sendMessage: async (body, threadID) => {
      const target = threadID || msg.key.remoteJid;
      if (typeof body === "string") {
        return await sock.sendMessage(target, { text: body });
      }
      if (body && typeof body === "object" && body.body) {
        return await sock.sendMessage(target, { text: String(body.body) });
      }
    },
    setMessageReaction: async (emoji, messageID, threadID) => {
      const target = threadID || msg.key.remoteJid;
      return await sock.sendMessage(target, {
        react: { text: emoji, key: msg.key }
      });
    }
  };
}

function buildEvent(msg, body, args, senderID, threadID) {
  return {
    threadID,
    senderID,
    body,
    args,
    messageID: msg.key.id,
    isGroup: threadID.endsWith("@g.us")
  };
}

async function boot() {
  commands.clear();
  loadCommands(path.join(__dirname, "cmds"));
  loadCommands(path.join(__dirname, "scripts", "cmds"));
  loadCommands(path.join(__dirname, "script", "cmd", "event"));

  const { state, saveCreds } = await useMultiFileAuthState("./auth_info");
  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: "silent" })
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      qrcode.generate(qr, { small: true });
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) {
        boot();
      }
    } else if (connection === "open") {
      console.log(`Connected | ${OWNER}`);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;

    const threadID = msg.key.remoteJid;
    const senderID = msg.key.participant || msg.key.remoteJid;
    const rawText = (
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      ""
    ).trim();

    if (!rawText.startsWith(PREFIX)) return;

    const parts = rawText.slice(PREFIX.length).trim().split(/\s+/);
    const cmdName = parts.shift()?.toLowerCase();
    if (!cmdName) return;

    if (cmdName === "info") {
      await sock.sendMessage(threadID, {
        text: `Owner: ${OWNER}\nCommands Loaded: ${commands.size}`
      });
      return;
    }

    const handler = commands.get(cmdName);
    if (!handler) return;

    const api = buildApi(sock, msg);
    const event = buildEvent(msg, rawText, parts, senderID, threadID);

    try {
      await handler({ api, event, args: parts });
    } catch (err) {
      await sock.sendMessage(threadID, {
        text: `Error: ${err.message}\nBy ${OWNER}`
      });
    }
  });
}

boot();
