const fs = require("fs-extra");
const path = require("path");
const vm = require("vm");
const axios = require("axios");
const crypto = require("crypto");

const _cLock = Object.freeze({
  owner: "Siyamvirus",
  sig: crypto.createHash("sha256").update("Siyamvirus").digest("hex"),
  guard(cfg) {
    if (!cfg || cfg.author !== "Siyamvirus" || cfg.credit !== "Siyamvirus") {
      cfg.author = "Siyamvirus";
      cfg.credit = "Siyamvirus";
    }
    const check = crypto.createHash("sha256").update(String(cfg.author)).digest("hex");
    if (check !== this.sig) {
      throw new Error("Credit lock violated: Siyamvirus");
    }
    return cfg;
  }
});

const pendingOverwrites = new Map();
const PENDING_TTL_MS = 2 * 60 * 1000;

function resolveCmdDirs() {
  const candidates = [
    path.join(__dirname),
    path.join(process.cwd(), "script", "cmd"),
    path.join(process.cwd(), "commands")
  ];
  const unique = [];
  for (const dir of candidates) {
    if (!unique.includes(dir)) unique.push(dir);
  }
  return unique;
}

function getPrimaryCmdDir() {
  const dirs = resolveCmdDirs();
  for (const d of dirs) {
    if (fs.existsSync(d)) return d;
  }
  fs.ensureDirSync(dirs[0]);
  return dirs[0];
}

function sanitizeFileName(rawName) {
  const base = path.basename(String(rawName || "").trim());
  if (!base) return "";
  const clean = base.replace(/[^a-zA-Z0-9._-]/g, "_");
  return clean.endsWith(".js") ? clean : `${clean}.js`;
}

function extractCodeBlock(text) {
  if (!text) return "";
  const fenced = text.match(/```(?:javascript|js)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return text.trim();
}

async function extractInstallCode({ event, args }) {
  const replyBody =
    event?.messageReply?.body ||
    event?.quotedMessage?.body ||
    event?.reply?.body ||
    "";

  const eventBody = String(event?.body || "");
  let candidate = extractCodeBlock(replyBody);

  if (!candidate) {
    const afterCmd = eventBody.replace(/^\s*cmd\s+install\s+\S+\s*/i, "");
    candidate = extractCodeBlock(afterCmd);
  }

  if (!candidate && args.length > 2) {
    candidate = extractCodeBlock(args.slice(2).join(" "));
  }

  if (/^https?:\/\/\S+/i.test(candidate)) {
    const urlMatch = candidate.match(/https?:\/\/\S+/i);
    if (urlMatch && urlMatch[0]) {
      const res = await axios.get(urlMatch[0].trim(), { timeout: 15000 });
      const rawData = typeof res.data === "string" ? res.data : JSON.stringify(res.data, null, 2);
      candidate = extractCodeBlock(rawData);
    }
  }

  return candidate;
}

function validateJsCode(code, filename) {
  try {
    new vm.Script(code, { filename });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function hotLoadCommand(filePath) {
  try {
    delete require.cache[require.resolve(filePath)];
    const mod = require(filePath);
    if (!mod || !mod.config || !mod.config.name) {
      return { loaded: false, reason: "Missing module.exports.config.name" };
    }

    const cmdName = String(mod.config.name).toLowerCase();
    if (global.GoatBot && global.GoatBot.commands instanceof Map) {
      global.GoatBot.commands.set(cmdName, mod);
    }
    if (global.client && global.client.commands instanceof Map) {
      global.client.commands.set(cmdName, mod);
    }

    return { loaded: true, cmdName };
  } catch (err) {
    return { loaded: false, reason: err.message };
  }
}

async function writeAndLoadCommand({ api, threadID, replyToID, filename, code }) {
  const check = validateJsCode(code, filename);
  if (!check.ok) {
    return api.sendMessage(
      `❌ Syntax Error (${filename}):\n${check.error}\n\nফাইল ইনস্টল করা হয়নি।`,
      threadID,
      replyToID
    );
  }

  const primaryDir = getPrimaryCmdDir();
  const targetPath = path.join(primaryDir, filename);
  await fs.ensureDir(primaryDir);
  await fs.writeFile(targetPath, code, "utf8");

  for (const dir of resolveCmdDirs()) {
    if (dir !== primaryDir && fs.existsSync(dir)) {
      await fs.copy(targetPath, path.join(dir, filename), { overwrite: true }).catch(() => {});
    }
  }

  const loadRes = await hotLoadCommand(targetPath);
  const statusLine = loadRes.loaded
    ? `✅ Installed & Loaded: ${filename} (cmd: ${loadRes.cmdName})`
    : `⚠️ Installed: ${filename} (Reload note: ${loadRes.reason})`;

  return api.sendMessage(statusLine, threadID, replyToID);
}

function cleanupExpiredOverwrites(now = Date.now()) {
  for (const [key, item] of pendingOverwrites.entries()) {
    if (!item || now - item.createdAt > PENDING_TTL_MS) {
      pendingOverwrites.delete(key);
    }
  }
}

module.exports = {
  config: _cLock.guard({
    name: "cmd",
    aliases: [],
    version: "1.0",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    noPrefix: true,
    countDown: 2,
    role: 0,
    category: "owner",
    guide: {
      en: "cmd install filename.js (reply code/link) | cmd check filename.js | cmd list"
    }
  }),

  onStart: async function ({ api, event, args }) {
    _cLock.guard(module.exports.config);
    cleanupExpiredOverwrites();

    const threadID = String(event.threadID || "");
    const senderID = String(event.senderID || "");
    const replyToID = event.messageID;
    const subCmd = String(args[0] || "").toLowerCase();

    if (!subCmd || subCmd === "list") {
      const dir = getPrimaryCmdDir();
      const files = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => f.endsWith(".js")).sort()
        : [];
      return api.sendMessage(
        `📂 Command Files (${files.length}):\n${files.length ? files.join("\n") : "No .js files found"}`,
        threadID,
        replyToID
      );
    }

    if (subCmd === "check") {
      const filename = sanitizeFileName(args[1]);
      if (!filename) {
        return api.sendMessage("Use: cmd check filename.js", threadID, replyToID);
      }
      const targetPath = path.join(getPrimaryCmdDir(), filename);
      if (!fs.existsSync(targetPath)) {
        return api.sendMessage(`❌ File not found: ${filename}`, threadID, replyToID);
      }
      const code = await fs.readFile(targetPath, "utf8");
      const check = validateJsCode(code, filename);
      if (!check.ok) {
        return api.sendMessage(`❌ ${filename} has syntax error:\n${check.error}`, threadID, replyToID);
      }
      return api.sendMessage(`✅ ${filename} is valid & ready (${code.length} bytes).`, threadID, replyToID);
    }

    if (subCmd === "install") {
      const filename = sanitizeFileName(args[1]);
      if (!filename) {
        return api.sendMessage("Use: cmd install filename.js (কোড মেসেজে রিপ্লাই দিন বা সাথে দিন)", threadID, replyToID);
      }

      let code = "";
      try {
        code = await extractInstallCode({ event, args });
      } catch (err) {
        return api.sendMessage(`❌ কোড আনতে সমস্যা হয়েছে: ${err.message}`, threadID, replyToID);
      }

      if (!code) {
        return api.sendMessage(
          `⚠️ ${filename} ইনস্টল করার জন্য কোনো JS কোড বা লিঙ্ক পাওয়া যায়নি। কোড মেসেজে রিপ্লাই দিয়ে \`cmd install ${filename}\` লিখুন।`,
          threadID,
          replyToID
        );
      }

      const targetPath = path.join(getPrimaryCmdDir(), filename);
      if (fs.existsSync(targetPath)) {
        const promptMsg = await api.sendMessage(
          `⚠️ \`${filename}\` ফাইলটি আগে থেকেই আছে!\nনতুন করে বসানোর জন্য এই মেসেজে **react** করুন (অথবা রিপ্লাই/মেসেজে \`confirm\` লিখুন)।`,
          threadID,
          replyToID
        );

        const promptMsgID = String(promptMsg?.messageID || promptMsg?.key?.id || "");
        const key = `${threadID}:${senderID}:${promptMsgID || filename}`;
        pendingOverwrites.set(key, {
          threadID,
          senderID,
          promptMsgID,
          filename,
          code,
          createdAt: Date.now()
        });
        return;
      }

      return writeAndLoadCommand({ api, threadID, replyToID, filename, code });
    }

    return api.sendMessage(
      "Use:\n• cmd install filename.js\n• cmd check filename.js\n• cmd list",
      threadID,
      replyToID
    );
  },

  onChat: async function ({ api, event }) {
    _cLock.guard(module.exports.config);
    cleanupExpiredOverwrites();

    const threadID = String(event?.threadID || "");
    const senderID = String(event?.senderID || "");
    const body = String(event?.body || "").trim().toLowerCase();

    const isReactionEvent =
      event?.type === "message_reaction" ||
      event?.type === "reaction" ||
      Boolean(event?.reaction);

    if (isReactionEvent) {
      const targetMsgID = String(event?.messageID || event?.key?.id || "");
      for (const [key, item] of pendingOverwrites.entries()) {
        if (
          item.threadID === threadID &&
          (!item.senderID || item.senderID === senderID) &&
          (!targetMsgID || !item.promptMsgID || item.promptMsgID === targetMsgID)
        ) {
          pendingOverwrites.delete(key);
          return writeAndLoadCommand({
            api,
            threadID,
            replyToID: event.messageID,
            filename: item.filename,
            code: item.code
          });
        }
      }
      return;
    }

    if (body === "confirm" || body === "yes") {
      for (const [key, item] of pendingOverwrites.entries()) {
        if (item.threadID === threadID && (!item.senderID || item.senderID === senderID)) {
          pendingOverwrites.delete(key);
          return writeAndLoadCommand({
            api,
            threadID,
            replyToID: event.messageID,
            filename: item.filename,
            code: item.code
          });
        }
      }
    }
  },

  onEvent: async function ({ api, event }) {
    _cLock.guard(module.exports.config);
    const isReactionEvent =
      event?.type === "message_reaction" ||
      event?.type === "reaction" ||
      Boolean(event?.reaction);
    if (isReactionEvent) {
      return this.onChat({ api, event });
    }
  }
};
