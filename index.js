"use strict";

const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const crypto = require("crypto");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const qrcode = require("qrcode-terminal");

const LOCK_ERROR_TEXT = "Locked because you change owner information contract siyam virus : 01940984562";
const LOCK_RED_BOLD = "\x1b[1;38;2;255;30;30m";
const LOCK_RESET = "\x1b[0m";

function enforceSiyamLoggerLock() {
  let loggerMod = null;
  try {
    const loggerPath = path.join(process.cwd(), "siyamLogger.js");
    if (!fs.existsSync(loggerPath)) {
      throw new Error("Missing siyamLogger.js");
    }
    const rawCode = fs.readFileSync(loggerPath, "utf8");
    const hasName = /siyam\s*virus/i.test(rawCode);
    const hasCopyright = /ibna\s*siyam/i.test(rawCode);
    const hasContact = rawCode.includes("01940984562");
    const hasLockMsg = rawCode.includes(LOCK_ERROR_TEXT);

    if (!hasName || !hasCopyright || !hasContact || !hasLockMsg) {
      throw new Error("Logger owner info modified");
    }

    delete require.cache[require.resolve(loggerPath)];
    loggerMod = require(loggerPath);

    if (
      typeof loggerMod?.siyamBanner !== "function" ||
      typeof loggerMod?.siyamLoaded !== "function" ||
      typeof loggerMod?.siyamInfo !== "function" ||
      typeof loggerMod?.siyamError !== "function" ||
      typeof loggerMod?.verifyLoggerIntegrity !== "function"
    ) {
      throw new Error("Logger exports modified");
    }

    loggerMod.verifyLoggerIntegrity();
  } catch (_) {
    console.error(`${LOCK_RED_BOLD}[SIYAM-VIRUS EROOR] ${LOCK_ERROR_TEXT}${LOCK_RESET}`);
    process.exit(1);
  }

  return loggerMod;
}

const siyamLogger = enforceSiyamLoggerLock();
const siyamBanner = () => {
  enforceSiyamLoggerLock();
  siyamLogger.siyamBanner();
};
const siyamLoaded = (cmdName, fileName) => {
  enforceSiyamLoggerLock();
  siyamLogger.siyamLoaded(cmdName, fileName);
};
const siyamInfo = (tag, text) => {
  enforceSiyamLoggerLock();
  siyamLogger.siyamInfo(tag, text);
};
const siyamError = (cmdName, errMsg) => {
  enforceSiyamLoggerLock();
  siyamLogger.siyamError(cmdName, errMsg);
};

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

const SAVED_COMMANDS = [
  "4k",
  "ibna",
  "cmd",
  "monitor",
  "prefix",
  "o",
  "pp",
  "pending",
  "propose",
  "os",
  "siyam",
  "sk",
  "virus",
  "up",
  "root",
  "admin",
  "setadmin",
  "auto",
  "help",
  "npx-banjara",
  "npx-prem",
  "npx1",
  "npx110",
  "npx21",
  "npx3",
  "npx4umma",
  "npx5",
  "npx8-sad"
];

const ROOT_DIR = process.cwd();
const AUTH_DIR = path.join(ROOT_DIR, "auth_info_baileys");
const CMDS_DIR = path.join(ROOT_DIR, "script", "cmd");
const EVENTS_DIR = path.join(ROOT_DIR, "script", "events");
const CACHE_DIR = path.join(ROOT_DIR, "cache");
const DB_FILE = path.join(CACHE_DIR, "bot_store.json");
const CONFIG_JSON_FILE = path.join(ROOT_DIR, "config.json");
const CONFIG_JS_FILE = path.join(ROOT_DIR, "config.js");
const ADMIN_CONFIG_FILE = path.join(CACHE_DIR, "admin_config.json");
const TEMP_ADMINS_FILE = path.join(CACHE_DIR, "temp_admins.json");
const ROOT_MODE_FILE = path.join(CACHE_DIR, "root_mode.json");
const GROUP_CTL_FILE = path.join(CACHE_DIR, "group_control.json");
const GROUP_PP_DIR = path.join(CACHE_DIR, "group_pp");

fs.ensureDirSync(AUTH_DIR);
fs.ensureDirSync(CMDS_DIR);
fs.ensureDirSync(EVENTS_DIR);
fs.ensureDirSync(CACHE_DIR);
fs.ensureDirSync(GROUP_PP_DIR);

global.temp = global.temp || {};
if (!global.temp.welcomeEvent) {
  global.temp.welcomeEvent = {};
}

const DEFAULT_ADMIN_CONFIG = {
  strictPermission: true,
  ownerNumbers: ["8801940984562", "01940984562"],
  adminNumbers: ["8801940984562", "01940984562"],
  adminLids: []
};

function extractDigits(jid = "") {
  return String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function normalizeJid(jid = "") {
  const raw = String(jid || "").trim();
  if (!raw) return "";
  if (raw.includes("@")) {
    const [userPart, domainPart] = raw.split("@");
    const cleanUser = userPart.split(":")[0];
    return `${cleanUser}@${domainPart}`;
  }
  const digits = raw.replace(/\D/g, "");
  return digits ? `${digits}@s.whatsapp.net` : raw;
}

function loadGroupControlState() {
  if (!fs.existsSync(GROUP_CTL_FILE)) {
    const init = { groups: {} };
    try {
      fs.writeJsonSync(GROUP_CTL_FILE, init, { spaces: 2 });
    } catch (_) {}
    return init;
  }
  try {
    const data = fs.readJsonSync(GROUP_CTL_FILE, { throws: false }) || {};
    return { groups: data.groups && typeof data.groups === "object" ? data.groups : {} };
  } catch (_) {
    return { groups: {} };
  }
}

function saveGroupControlState(state) {
  try {
    fs.writeJsonSync(GROUP_CTL_FILE, state, { spaces: 2 });
  } catch (_) {}
}

function getGroupCtlEntry(state, threadID) {
  const tid = String(threadID || "").trim();
  if (!state.groups[tid]) {
    state.groups[tid] = {
      lockedName: "",
      lockEnabled: false,
      lockedPpHash: "",
      lockedPpFile: "",
      lockedPpUrl: "",
      sleepMode: false,
      nickname: "",
      memberNicknames: {},
      lastEnforceAt: 0,
      lastPpEnforceAt: 0
    };
  }
  return state.groups[tid];
}

function isGroupSleeping(threadID) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us")) return false;
  const state = loadGroupControlState();
  return Boolean(state.groups?.[tid]?.sleepMode);
}

function safeGroupFileTag(threadID) {
  return String(threadID || "").replace(/[^a-zA-Z0-9_-]/g, "_");
}

function bufferHash(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function downloadBufferFromUrl(url) {
  if (!url) return null;
  try {
    const res = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 20000,
      maxRedirects: 5,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
      }
    });
    const buf = Buffer.from(res.data);
    return buf.length > 50 ? buf : null;
  } catch (_) {
    return null;
  }
}

async function fetchCurrentGroupPpInfo(sock, threadID) {
  if (!sock || typeof sock.profilePictureUrl !== "function") {
    return { url: "", buffer: null };
  }
  try {
    const url =
      (await sock.profilePictureUrl(threadID, "image").catch(() => null)) ||
      (await sock.profilePictureUrl(threadID).catch(() => null)) ||
      "";
    if (!url) return { url: "", buffer: null };
    const buf = await downloadBufferFromUrl(url);
    return { url: String(url), buffer: buf };
  } catch (_) {
    return { url: "", buffer: null };
  }
}

async function saveLockedGroupPp(threadID, buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return "";
  const filePath = path.join(GROUP_PP_DIR, `${safeGroupFileTag(threadID)}.jpg`);
  await fs.writeFile(filePath, buf);
  return filePath;
}

function readLockedGroupPp(entry, threadID) {
  const candidate =
    entry?.lockedPpFile && fs.existsSync(entry.lockedPpFile)
      ? entry.lockedPpFile
      : path.join(GROUP_PP_DIR, `${safeGroupFileTag(threadID)}.jpg`);
  if (!fs.existsSync(candidate)) return null;
  try {
    const buf = fs.readFileSync(candidate);
    return Buffer.isBuffer(buf) && buf.length > 50 ? buf : null;
  } catch (_) {
    return null;
  }
}

async function captureGroupLockState(sock, threadID, entry, updateName = true, updatePp = true) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us")) return;

  if (updateName && sock && typeof sock.groupMetadata === "function") {
    try {
      const meta = await sock.groupMetadata(tid);
      const subj = String(meta?.subject || "").trim();
      if (subj) entry.lockedName = subj;
    } catch (_) {}
  }

  if (updatePp && sock) {
    const ppInfo = await fetchCurrentGroupPpInfo(sock, tid);
    if (ppInfo.url) {
      entry.lockedPpUrl = ppInfo.url;
    }
    if (ppInfo.buffer) {
      entry.lockedPpFile = await saveLockedGroupPp(tid, ppInfo.buffer);
      entry.lockedPpHash = bufferHash(ppInfo.buffer);
    }
  }
}

async function syncGroupLockSnapshot(sock, threadID, updateName = true, updatePp = true) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us")) return;
  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled) return;
  await captureGroupLockState(sock, tid, entry, updateName, updatePp);
  saveGroupControlState(state);
}

async function enforceLockedGroupName(sock, threadID, force = false) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us") || !sock || typeof sock.groupMetadata !== "function") return false;
  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled || !entry.lockedName) return false;

  const now = Date.now();
  if (!force && now - (entry.lastEnforceAt || 0) < 2500) return false;

  try {
    const meta = await sock.groupMetadata(tid);
    const currentSubject = String(meta?.subject || "").trim();
    if (currentSubject && currentSubject !== entry.lockedName) {
      entry.lastEnforceAt = now;
      saveGroupControlState(state);
      if (typeof sock.groupUpdateSubject === "function") {
        await sock.groupUpdateSubject(tid, entry.lockedName);
        return true;
      }
    }
  } catch (_) {}
  return false;
}

async function enforceLockedGroupPp(sock, threadID, force = false) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us") || !sock || typeof sock.updateProfilePicture !== "function") return false;
  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled) return false;

  const now = Date.now();
  const cooldown = force ? 6000 : 10000;
  if (now - (entry.lastPpEnforceAt || 0) < cooldown) return false;

  let lockedBuf = readLockedGroupPp(entry, tid);
  if (!lockedBuf && entry.lockedPpUrl) {
    lockedBuf = await downloadBufferFromUrl(entry.lockedPpUrl);
    if (lockedBuf) {
      entry.lockedPpFile = await saveLockedGroupPp(tid, lockedBuf);
      entry.lockedPpHash = bufferHash(lockedBuf);
      saveGroupControlState(state);
    }
  }
  if (!lockedBuf) return false;

  try {
    const currentInfo = await fetchCurrentGroupPpInfo(sock, tid);
    const targetHash = entry.lockedPpHash || bufferHash(lockedBuf);
    const currentHash = currentInfo.buffer ? bufferHash(currentInfo.buffer) : "";

    const alreadyMatchesHash = Boolean(currentHash && currentHash === targetHash);
    const alreadyMatchesUrl = Boolean(
      !currentHash && entry.lockedPpUrl && currentInfo.url && entry.lockedPpUrl === currentInfo.url
    );

    if (alreadyMatchesHash || alreadyMatchesUrl) {
      return false;
    }

    entry.lastPpEnforceAt = now;
    saveGroupControlState(state);
    await sock.updateProfilePicture(tid, lockedBuf);
    return true;
  } catch (_) {}
  return false;
}

function loadAdminConfig() {
  let base = { ...DEFAULT_ADMIN_CONFIG };
  if (fs.existsSync(ADMIN_CONFIG_FILE)) {
    try {
      const loaded = fs.readJsonSync(ADMIN_CONFIG_FILE, { throws: false }) || {};
      base = {
        ...DEFAULT_ADMIN_CONFIG,
        ...loaded,
        strictPermission: loaded.strictPermission !== false,
        ownerNumbers: Array.from(
          new Set([
            ...(DEFAULT_ADMIN_CONFIG.ownerNumbers || []),
            ...(loaded.ownerNumbers || [])
          ])
        ),
        adminNumbers: Array.from(
          new Set([
            ...(DEFAULT_ADMIN_CONFIG.adminNumbers || []),
            ...(loaded.adminNumbers || [])
          ])
        ),
        adminLids: Array.from(
          new Set([
            ...(DEFAULT_ADMIN_CONFIG.adminLids || []),
            ...(loaded.adminLids || [])
          ])
        )
      };
    } catch (e) {}
  } else {
    try {
      fs.writeJsonSync(ADMIN_CONFIG_FILE, base, { spaces: 2 });
    } catch (e) {}
  }
  return base;
}

let adminConfig = loadAdminConfig();

let botConfig = {
  prefix: "/",
  PREFIX: "/",
  user: "leader.3",
  USER: "leader.3",
  botName: "Siyamvirus Bot",
  ownerName: "Virus siyam",
  adminNumbers: [...adminConfig.adminNumbers],
  adminLids: [...adminConfig.adminLids],
  trackedCommands: SAVED_COMMANDS
};

if (fs.existsSync(CONFIG_JS_FILE)) {
  try {
    delete require.cache[require.resolve(CONFIG_JS_FILE)];
    const loadedJs = require(CONFIG_JS_FILE) || {};
    botConfig = {
      ...botConfig,
      ...loadedJs,
      prefix: "/",
      PREFIX: "/",
      user: "leader.3",
      USER: "leader.3",
      adminNumbers: Array.from(
        new Set([...(adminConfig.adminNumbers || []), ...(loadedJs.adminNumbers || [])])
      ),
      adminLids: Array.from(
        new Set([...(adminConfig.adminLids || []), ...(loadedJs.adminLids || [])])
      ),
      trackedCommands: SAVED_COMMANDS
    };
  } catch (e) {}
} else if (fs.existsSync(CONFIG_JSON_FILE)) {
  try {
    const loadedJson = fs.readJsonSync(CONFIG_JSON_FILE, { throws: false }) || {};
    botConfig = {
      ...botConfig,
      ...loadedJson,
      prefix: "/",
      PREFIX: "/",
      user: "leader.3",
      USER: "leader.3",
      adminNumbers: Array.from(
        new Set([...(adminConfig.adminNumbers || []), ...(loadedJson.adminNumbers || [])])
      ),
      adminLids: Array.from(
        new Set([...(adminConfig.adminLids || []), ...(loadedJson.adminLids || [])])
      ),
      trackedCommands: SAVED_COMMANDS
    };
  } catch (e) {}
}

function isRootModeActive() {
  try {
    if (!fs.existsSync(ROOT_MODE_FILE)) return false;
    const data = fs.readJsonSync(ROOT_MODE_FILE, { throws: false }) || {};
    return Boolean(data.enabled);
  } catch (e) {
    return false;
  }
}

let dbState = {
  threads: {},
  users: {}
};

if (fs.existsSync(DB_FILE)) {
  try {
    const loadedDb = fs.readJsonSync(DB_FILE, { throws: false }) || {};
    dbState = {
      threads: loadedDb.threads && typeof loadedDb.threads === "object" ? loadedDb.threads : {},
      users: loadedDb.users && typeof loadedDb.users === "object" ? loadedDb.users : {}
    };
  } catch (e) {}
}

function saveDb() {
  try {
    fs.writeJsonSync(DB_FILE, dbState, { spaces: 2 });
  } catch (e) {}
}

function getByPath(obj, propPath, fallback) {
  if (!obj || !propPath) return fallback;
  const parts = String(propPath).split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object" || !(p in cur)) {
      return fallback;
    }
    cur = cur[p];
  }
  return cur === undefined ? fallback : cur;
}

function setByPath(obj, propPath, value) {
  const parts = String(propPath).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== "object") {
      cur[p] = {};
    }
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

const threadsData = {
  async get(threadID, propPath, fallback) {
    const tid = String(threadID || "");
    const tObj = dbState.threads[tid] || {};
    return propPath ? getByPath(tObj, propPath, fallback) : tObj;
  },
  async set(threadID, value, propPath) {
    const tid = String(threadID || "");
    if (!dbState.threads[tid] || typeof dbState.threads[tid] !== "object") {
      dbState.threads[tid] = {};
    }
    if (propPath) {
      setByPath(dbState.threads[tid], propPath, value);
    } else {
      dbState.threads[tid] = value;
    }
    saveDb();
    return dbState.threads[tid];
  },
  async getAll() {
    return Object.entries(dbState.threads).map(([threadID, data]) => ({ threadID, ...data }));
  }
};

const usersData = {
  async getName(uid) {
    const clean = extractDigits(uid);
    if (dbState.users[clean]?.name) return dbState.users[clean].name;
    if (dbState.users[String(uid)]?.name) return dbState.users[String(uid)].name;
    return clean || String(uid || "User");
  },
  async getAvatarUrl(uid) {
    const clean = extractDigits(uid);
    return dbState.users[clean]?.avatar || "https://i.ibb.co/4pDNDk1/avatar-placeholder.png";
  },
  async setName(uid, name) {
    const clean = extractDigits(uid);
    if (!clean || !name) return;
    dbState.users[clean] = { ...(dbState.users[clean] || {}), name: String(name) };
    saveDb();
  }
};

const commands = new Map();
const eventsMap = new Map();
const aliases = new Map();
const onReactionMap = new Map();
const onReplyMap = new Map();
const processedMsgIds = new Set();
const botSentMsgIds = new Set();
const recentCmdRuns = new Map();

async function shouldBlockByLimit(ctx, cmdName = "") {
  try {
    if (typeof global.__SIYAM_CHECK_LIMIT__ === "function") {
      const blocked = await global.__SIYAM_CHECK_LIMIT__(ctx, cmdName);
      return Boolean(blocked);
    }
  } catch (_) {}
  return false;
}

function isDuplicateCmdRun(msgId, cmdName) {
  const cleanId = String(msgId || "").trim();
  const cleanCmd = String(cmdName || "").trim().toLowerCase();
  if (!cleanId || !cleanCmd) return false;
  const now = Date.now();
  for (const [k, ts] of recentCmdRuns.entries()) {
    if (now - ts > 5000) recentCmdRuns.delete(k);
  }
  const key = `${cleanId}:${cleanCmd}`;
  if (recentCmdRuns.has(key)) {
    return true;
  }
  recentCmdRuns.set(key, now);
  return false;
}

function trackBotSentMessage(sent) {
  const id = String(sent?.key?.id || "").trim();
  if (!id) return;
  botSentMsgIds.add(id);
  if (botSentMsgIds.size > 3000) {
    const oldest = botSentMsgIds.values().next().value;
    botSentMsgIds.delete(oldest);
  }
}

function markMessageProcessed(msgId, suffix = "") {
  const key = `${String(msgId || "").trim()}${suffix}`;
  if (!key) return false;
  if (processedMsgIds.has(key)) return true;
  processedMsgIds.add(key);
  if (processedMsgIds.size > 5000) {
    const oldest = processedMsgIds.values().next().value;
    processedMsgIds.delete(oldest);
  }
  return false;
}

global.GoatBot = {
  config: botConfig,
  adminConfig,
  botID: "",
  commands,
  aliases,
  onReaction: onReactionMap,
  onReply: onReplyMap
};

global.client = {
  dirConfig: CONFIG_JSON_FILE,
  dirConfigJs: CONFIG_JS_FILE,
  dirAdminConfig: ADMIN_CONFIG_FILE,
  savedCommands: SAVED_COMMANDS
};

global.utils = {
  getPrefix(threadID) {
    const custom = dbState.threads[String(threadID || "")]?.data?.prefix;
    return custom || botConfig.prefix || "/";
  },
  async getStreamFromURL(url) {
    const res = await axios.get(url, {
      responseType: "arraybuffer",
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 25000,
      maxRedirects: 5
    });
    return Buffer.from(res.data);
  },
  async getStreamFromUrl(url) {
    return global.utils.getStreamFromURL(url);
  },
  async findUid(input) {
    return extractDigits(input);
  },
  async getThreadInfo(threadID) {
    return {
      threadID: String(threadID),
      threadName: dbState.threads[String(threadID)]?.name || String(threadID),
      isGroup: String(threadID).endsWith("@g.us")
    };
  }
};

global.usersData = usersData;
global.threadsData = threadsData;

function loadCommands() {
  enforceSiyamLoggerLock();
  siyamBanner();
  commands.clear();
  aliases.clear();
  eventsMap.clear();

  if (fs.existsSync(CMDS_DIR)) {
    const files = fs
      .readdirSync(CMDS_DIR)
      .filter((f) => f.endsWith(".js") && !f.startsWith("_"));

    for (const file of files) {
      const fullPath = path.join(CMDS_DIR, file);
      try {
        delete require.cache[require.resolve(fullPath)];
        const mod = require(fullPath);
        if (!mod || !mod.config || !mod.config.name) {
          siyamInfo("SKIP", `Invalid command file: ${file}`);
          continue;
        }

        mod.config.author = "Siyamvirus";
        mod.config.credit = "Siyamvirus";
        mod.config.noPrefix = true;
        _cLock.guard(mod.config);

        const cmdName = String(mod.config.name).toLowerCase();
        commands.set(cmdName, mod);

        if (Array.isArray(mod.config.aliases)) {
          for (const al of mod.config.aliases) {
            if (al) aliases.set(String(al).toLowerCase(), cmdName);
          }
        }

        siyamLoaded(cmdName, file);
      } catch (err) {
        siyamError(file, err);
      }
    }
  }

  if (global.GoatBot) {
    global.GoatBot.commands = commands;
    global.GoatBot.aliases = aliases;
  }

  if (fs.existsSync(EVENTS_DIR)) {
    const evFiles = fs
      .readdirSync(EVENTS_DIR)
      .filter((f) => f.endsWith(".js") && !f.startsWith("_"));

    for (const file of evFiles) {
      const fullPath = path.join(EVENTS_DIR, file);
      try {
        delete require.cache[require.resolve(fullPath)];
        const mod = require(fullPath);
        if (!mod || !mod.config || !mod.config.name) continue;
        const evName = String(mod.config.name).toLowerCase();
        eventsMap.set(evName, mod);
        siyamInfo("EVENT_LOADED", `${evName} (${file})`);
      } catch (err) {
        siyamError(`EVENT:${file}`, err);
      }
    }
  }
}

function isLikelyHtmlBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return true;
  const sample = buf.slice(0, 512).toString("utf8").toLowerCase().trim();
  return (
    sample.startsWith("<!doctype html") ||
    sample.startsWith("<html") ||
    sample.includes("<head>") ||
    sample.includes("<body>") ||
    sample.includes("google drive - virus scan warning")
  );
}

function extractDriveId(url = "") {
  const m1 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return "";
}

async function fetchValidVideoBuffer(url, cacheKeyName = "welcome_vid") {
  if (!url) return null;
  const cachedPath = path.join(CACHE_DIR, `${cacheKeyName}.mp4`);

  try {
    if (fs.existsSync(cachedPath)) {
      const existingBuf = fs.readFileSync(cachedPath);
      if (existingBuf.length > 10000 && !isLikelyHtmlBuffer(existingBuf)) {
        return existingBuf;
      }
      fs.unlinkSync(cachedPath);
    }
  } catch (_) {}

  const driveId = extractDriveId(url);
  const candidateUrls = driveId
    ? [
        `https://drive.google.com/uc?export=download&confirm=t&id=${driveId}`,
        `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`,
        url
      ]
    : [url];

  for (const targetUrl of candidateUrls) {
    try {
      const res = await axios.get(targetUrl, {
        responseType: "arraybuffer",
        timeout: 25000,
        maxRedirects: 8,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        }
      });
      const buf = Buffer.from(res.data);
      if (buf.length > 10000 && !isLikelyHtmlBuffer(buf)) {
        try {
          fs.writeFileSync(cachedPath, buf);
        } catch (_) {}
        return buf;
      }
    } catch (_) {}
  }

  return null;
}

async function handleDefaultWelcome({ threadsData, event, api }) {
  if (event?.logMessageType !== "log:subscribe") return;
  const { threadID } = event;
  const added = event.logMessageData?.addedParticipants || [];
  if (!Array.isArray(added) || added.length === 0) return;

  const botId = typeof api.getCurrentUserID === "function" ? api.getCurrentUserID() : "";
  const botDigits = extractDigits(botId);

  const isBotAdded =
    botDigits &&
    added.some((p) => {
      const pDigits = extractDigits(p.userFbId || p.id || "");
      return pDigits && pDigits === botDigits;
    });

  if (isBotAdded) {
    const botMsg =
      "‎𝘽𝙊𝙏 𝘾𝙊𝙉𝙉𝙀𝘾𝙏𝙀𝘿 𝙎𝙐𝙘𝙎𝙀𝙎𝙎𝙁𝙐𝙇𝙇🏴‍☠️📌\n\n𝗟𝗢𝗔𝗗𝗜𝗡𝗚 . . . ...👾🔥😈 /// 𝗔͟𝗖͟͠𝗧𝗜͟͠𝗩𝗘𝗗📨💀⚡▓▓▓▓▓░░░░░ 99% .......\n  ╭────────────◊\n\n🧸—͟͞͞★চলে এসেছি ⚡🧸 তোমাদের মাঝে 👀📌🕸️\nকেমন আছো প্রিয় 🏴‍☠️☄️\n\n—͟͞͞★𝘼𝘾𝙎 𝙒𝙊𝙍𝙇𝘿👀🌪️—͟͞͞★যেকোনোপ্রয়োজনে আমার  সিয়াম ভাইকে নক দিতে পারেন ধন্যবাদ ❤️‍🩹 ⚡ ⚠️\n\n\n📌👀🕸️╰─────────◊";
    const vidBuf = await fetchValidVideoBuffer(
      "https://drive.google.com/uc?id=1rBczX9su4fDd1jtaT6_YyocwwFqzk6WF",
      "welcome_bot_add"
    );
    await api.sendMessage(
      vidBuf ? { body: botMsg, attachment: vidBuf, isVideo: true } : botMsg,
      threadID
    );
    return;
  }

  if (!global.temp.welcomeEvent[threadID]) {
    global.temp.welcomeEvent[threadID] = {
      joinTimeout: null,
      dataAddedParticipants: []
    };
  }

  global.temp.welcomeEvent[threadID].dataAddedParticipants.push(...added);
  clearTimeout(global.temp.welcomeEvent[threadID].joinTimeout);

  global.temp.welcomeEvent[threadID].joinTimeout = setTimeout(async () => {
    try {
      const threadInfo =
        threadsData && typeof threadsData.get === "function"
          ? await threadsData.get(threadID)
          : {};
      if (threadInfo?.settings?.sendWelcomeMessage === false) return;

      const newUsers = global.temp.welcomeEvent[threadID]?.dataAddedParticipants || [];
      const names = [];
      const mentions = [];

      for (const u of newUsers) {
        const rawJid = String(u.userFbId || u.id || "").trim();
        const digits = extractDigits(rawJid);
        const savedName = digits ? await usersData.getName(digits) : "";
        const displayName =
          u.fullName ||
          (savedName && savedName !== digits ? savedName : "") ||
          digits ||
          "Member";

        if (rawJid) {
          names.push(displayName);
          mentions.push({ tag: displayName, id: rawJid });
        }
      }

      if (names.length === 0) return;

      const boxName =
        threadInfo?.threadName ||
        threadInfo?.name ||
        (await api.getThreadInfo(threadID))?.threadName ||
        "Group";
      const multi = names.length > 1;

      let welcomeMsg =
        threadInfo?.data?.welcomeMessage ||
        `🫧🫧👀 প্রিয় 🫵💗👀\n╭•┄┅════❁🌺❁════┅┄•╮ {userName} \n\n\n╰•┄┅════❁🌺❁════┅┄•╯\nআসসালামুয়ালাইকুম 💚👑\n\nআপনাকে স্বাগতম 🏴‍☠️☄️\n {multiple} আমাদের {boxName} গ্রুপে 💢👑🌪️\n\n👑গ্রুপে সবার সাথে মিলেমিশে☄️ থাকবেন এবং যে কোন প্রয়োজনে আমার বস সিয়াম ভাই কে নক করতে পারেন 💖⚡💢\n\n\n\n𝘽𝙊𝙏 𝘾𝙍𝙀𝘼𝙏𝙊𝙍 : 𝘾𝙀𝙊⚠️🏴‍☠️ 𝙎𝙄𝙔𝘼𝙈 👀⚠️👑`;

      welcomeMsg = welcomeMsg
        .replace(/\{userName\}/g, names.join(", "))
        .replace(/\{boxName\}|\{threadName\}/g, boxName)
        .replace(/\{multiple\}/g, multi ? "আপনারা" : "আপনি");

      const vidBuf = await fetchValidVideoBuffer(
        "https://drive.google.com/uc?id=1XX4YGkqIpgocvMOEz_CbHI5XFvDSptVW",
        "welcome_member_add"
      );

      await api.sendMessage(
        vidBuf
          ? { body: welcomeMsg, attachment: vidBuf, isVideo: true, mentions }
          : { body: welcomeMsg, mentions },
        threadID
      );
    } catch (err) {
      siyamError("WELCOME_SEND", err);
    } finally {
      delete global.temp.welcomeEvent[threadID];
    }
  }, 1500);
}

function getMessageText(msg) {
  const m = msg && msg.message ? msg.message : null;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.templateButtonReplyMessage?.selectedId ||
    ""
  );
}

async function extractDecryptedAttachments(rawMsg, sock) {
  const m = rawMsg?.message;
  if (!m) return { attachments: [], primaryBuffer: null, mediaType: "" };

  const items = [];
  if (m.imageMessage) {
    items.push({ type: "photo", mimetype: m.imageMessage.mimetype || "image/jpeg" });
  }
  if (m.videoMessage) {
    items.push({ type: "video", mimetype: m.videoMessage.mimetype || "video/mp4" });
  }
  if (m.audioMessage || m.pttMessage) {
    const aud = m.audioMessage || m.pttMessage;
    items.push({
      type: aud.ptt ? "voice" : "audio",
      mimetype: aud.mimetype || "audio/ogg; codecs=opus"
    });
  }
  if (m.stickerMessage) {
    items.push({ type: "sticker", mimetype: m.stickerMessage.mimetype || "image/webp" });
  }

  if (items.length === 0) {
    return { attachments: [], primaryBuffer: null, mediaType: "" };
  }

  let decryptedBuf = null;
  try {
    const downloaded = await downloadMediaMessage(
      rawMsg,
      "buffer",
      {},
      {
        logger: pino({ level: "silent" }),
        reuploadRequest: sock?.updateMediaMessage
      }
    );
    if (Buffer.isBuffer(downloaded) && downloaded.length > 0) {
      decryptedBuf = downloaded;
    } else if (downloaded) {
      decryptedBuf = Buffer.from(downloaded);
    }
  } catch (_) {}

  const attachments = items.map((it, idx) => ({
    type: it.type,
    mimetype: it.mimetype,
    buffer: idx === 0 && decryptedBuf ? decryptedBuf : null
  }));

  return {
    attachments,
    primaryBuffer: decryptedBuf,
    mediaType: items[0]?.type || ""
  };
}

function getMentionsMap(msg) {
  const ctxInfo =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    {};
  const mentioned = Array.isArray(ctxInfo.mentionedJid) ? ctxInfo.mentionedJid : [];
  const map = {};
  for (const jid of mentioned) {
    const norm = normalizeJid(jid);
    const handle = `@${extractDigits(norm)}`;
    map[norm] = handle;
  }
  return map;
}

function getReplyContext(msg) {
  const ctxInfo =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    {};
  if (!ctxInfo.quotedMessage) return null;
  const quotedParticipant = normalizeJid(ctxInfo.participant || "");
  const qMsg = ctxInfo.quotedMessage;
  const attachments = [];

  if (qMsg.imageMessage) {
    attachments.push({ type: "photo", imageMessage: qMsg.imageMessage });
  }
  if (qMsg.videoMessage) {
    attachments.push({ type: "video", videoMessage: qMsg.videoMessage });
  }
  if (qMsg.stickerMessage) {
    attachments.push({ type: "sticker", stickerMessage: qMsg.stickerMessage });
  }

  return {
    messageID: ctxInfo.stanzaId || "",
    senderID: quotedParticipant,
    body:
      qMsg.conversation ||
      qMsg.extendedTextMessage?.text ||
      qMsg.imageMessage?.caption ||
      qMsg.videoMessage?.caption ||
      "",
    attachments,
    message: qMsg
  };
}

async function resolveAttachmentBuffer(att) {
  if (!att) return null;
  if (Buffer.isBuffer(att)) return att;
  if (att.buffer && Buffer.isBuffer(att.buffer)) return att.buffer;
  if (typeof att === "string" && att.startsWith("http")) {
    return global.utils.getStreamFromURL(att);
  }
  if (typeof att === "string" && fs.existsSync(att)) {
    return fs.readFile(att);
  }
  if (att.url && typeof att.url === "string") {
    return global.utils.getStreamFromURL(att.url);
  }
  if (att.path && typeof att.path === "string" && fs.existsSync(att.path)) {
    return fs.readFile(att.path);
  }
  if (att && typeof att.on === "function") {
    const chunks = [];
    for await (const chunk of att) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  if (att.imageMessage) {
    return downloadMediaMessage({ message: { imageMessage: att.imageMessage } }, "buffer", {}, {});
  }
  if (att.videoMessage) {
    return downloadMediaMessage({ message: { videoMessage: att.videoMessage } }, "buffer", {}, {});
  }
  if (att.stickerMessage) {
    return downloadMediaMessage({ message: { stickerMessage: att.stickerMessage } }, "buffer", {}, {});
  }
  return null;
}

function isVideoBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  const ftyp = buf.slice(4, 8).toString("ascii");
  if (ftyp === "ftyp") return true;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;
  return false;
}

function isAudioHint(item = "") {
  const s =
    typeof item === "string"
      ? item.toLowerCase()
      : String(item?.path || "").toLowerCase();
  return (
    s.endsWith(".mp3") ||
    s.endsWith(".ogg") ||
    s.endsWith(".m4a") ||
    s.endsWith(".wav") ||
    s.endsWith(".aac") ||
    s.endsWith(".opus")
  );
}

async function buildBaileysContent(payload, mentionsMap = {}) {
  const mentionedJid = Object.keys(mentionsMap).map(normalizeJid).filter(Boolean);

  if (typeof payload === "string") {
    return mentionedJid.length ? { text: payload, mentions: mentionedJid } : { text: payload };
  }

  if (payload && typeof payload === "object") {
    const text = payload.body !== undefined ? String(payload.body) : "";
    const extraMentions = Array.isArray(payload.mentions)
      ? payload.mentions
          .map((m) => String(m?.id || m || "").trim())
          .filter(Boolean)
      : [];
    const allMentions = [...new Set([...mentionedJid, ...extraMentions])];

    if (payload.sticker) {
      const stickerBuf = await resolveAttachmentBuffer(payload.sticker);
      if (stickerBuf) {
        return { sticker: stickerBuf, ...(allMentions.length ? { mentions: allMentions } : {}) };
      }
    }

    const attInput = payload.attachment;
    if (attInput) {
      const list = Array.isArray(attInput) ? attInput : [attInput];
      for (const item of list) {
        const wantsAudio =
          payload.isAudio === true || payload.type === "audio" || isAudioHint(item);
        const buf = await resolveAttachmentBuffer(item);
        if (!buf || buf.length === 0) {
          if (wantsAudio) {
            siyamError("AUDIO", "Empty/missing buffer for audio item");
          }
          continue;
        }

        if (wantsAudio) {
          const isOgg = String(typeof item === "string" ? item : item?.path || "")
            .toLowerCase()
            .endsWith(".ogg");
          const usePtt = Boolean(payload.ptt);
          return {
            audio: buf,
            mimetype: payload.mimetype || (isOgg || usePtt ? "audio/ogg; codecs=opus" : "audio/mpeg"),
            ptt: usePtt,
            ...(allMentions.length ? { mentions: allMentions } : {})
          };
        }

        const itemStr = typeof item === "string" ? item.toLowerCase() : "";
        const pathStr = typeof item?.path === "string" ? item.path.toLowerCase() : "";
        const isVideo =
          payload.isVideo === true ||
          payload.type === "video" ||
          itemStr.includes(".mp4") ||
          itemStr.includes(".mov") ||
          itemStr.includes(".mkv") ||
          itemStr.includes("video") ||
          pathStr.includes(".mp4") ||
          pathStr.includes(".mov") ||
          pathStr.includes(".mkv") ||
          Boolean(item?.videoMessage) ||
          isVideoBuffer(buf);

        if (isVideo) {
          return {
            video: buf,
            mimetype: "video/mp4",
            gifPlayback: false,
            caption: text || undefined,
            ...(allMentions.length ? { mentions: allMentions } : {})
          };
        }
        return {
          image: buf,
          caption: text || undefined,
          ...(allMentions.length ? { mentions: allMentions } : {})
        };
      }
    }

    return {
      text: text || " ",
      ...(allMentions.length ? { mentions: allMentions } : {})
    };
  }

  return { text: String(payload || "") };
}

function createApiWrapper(sock) {
  const api = {
    sock,
    async sendMessage(payload, threadID, replyToOrCb, maybeCb) {
      const targetJid = String(threadID || "").trim();
      if (!targetJid) return null;
      let quotedMsg = null;
      let cb = null;

      if (typeof replyToOrCb === "function") {
        cb = replyToOrCb;
      } else if (replyToOrCb && typeof replyToOrCb === "object") {
        quotedMsg = replyToOrCb;
        if (typeof maybeCb === "function") cb = maybeCb;
      } else if (typeof maybeCb === "function") {
        cb = maybeCb;
      }

      if (payload && typeof payload === "object" && payload.attachment) {
        const list = Array.isArray(payload.attachment) ? payload.attachment : [payload.attachment];
        const hasAudio = list.some(
          (item) => payload.isAudio === true || payload.type === "audio" || isAudioHint(item)
        );
        if (hasAudio && payload.body && String(payload.body).trim()) {
          try {
            await sock.sendMessage(targetJid, { text: String(payload.body) });
          } catch (_) {}
        }
      }

      const content = await buildBaileysContent(payload);
      const sent = await sock.sendMessage(targetJid, content, quotedMsg ? { quoted: quotedMsg } : undefined);
      trackBotSentMessage(sent);
      const info = { messageID: sent?.key?.id || String(Date.now()), key: sent?.key };
      if (cb) {
        try {
          cb(null, info);
        } catch (e) {}
      }
      return info;
    },

    async deleteMessage(targetKey) {
      if (!targetKey || !targetKey.id) return false;
      const remoteJid = String(targetKey.remoteJid || "").trim();
      if (!remoteJid) return false;
      try {
        await sock.sendMessage(remoteJid, {
          delete: {
            remoteJid,
            fromMe: Boolean(targetKey.fromMe),
            id: targetKey.id,
            participant: targetKey.participant ? String(targetKey.participant) : undefined
          }
        });
        return true;
      } catch (e) {
        return false;
      }
    },

    async setMessageReaction(emoji, msgObjOrId, cb) {
      try {
        if (msgObjOrId && msgObjOrId.key) {
          await sock.sendMessage(msgObjOrId.key.remoteJid, {
            react: { text: emoji || "", key: msgObjOrId.key }
          });
        }
      } catch (e) {}
      if (typeof cb === "function") cb();
    },

    getCurrentUserID() {
      return normalizeJid(sock.user?.id || global.GoatBot.botID || "");
    },

    async getThreadInfo(threadID) {
      const jid = String(threadID || "").trim();
      const isGroup = jid.endsWith("@g.us");
      let threadName = dbState.threads[jid]?.name || jid;
      if (isGroup) {
        try {
          const meta = await sock.groupMetadata(jid);
          if (meta?.subject) {
            threadName = meta.subject;
            dbState.threads[jid] = { ...(dbState.threads[jid] || {}), name: threadName };
            saveDb();
          }
        } catch (e) {}
      }
      return {
        threadID: jid,
        threadName,
        subject: threadName,
        isGroup
      };
    },

    async getThreadList(limit = 100) {
      try {
        const groups = await sock.groupFetchAllParticipating();
        return Object.values(groups)
          .slice(0, limit)
          .map((g) => ({
            threadID: normalizeJid(g.id),
            name: g.subject || g.id,
            subject: g.subject || g.id,
            isGroup: true,
            isSubscribed: true
          }));
      } catch (e) {
        return [];
      }
    },

    async getUserInfo(uid) {
      const norm = normalizeJid(uid);
      const digits = extractDigits(norm);
      const name = await usersData.getName(digits);
      return {
        [norm]: { name },
        [digits]: { name }
      };
    },

    async removeUserFromGroup(userId, threadID) {
      const gJid = String(threadID || "").trim();
      const target = normalizeJid(userId || api.getCurrentUserID());
      try {
        await sock.groupParticipantsUpdate(gJid, [target], "remove");
      } catch (e) {}
    }
  };

  return api;
}

function isTemporaryAdmin(candidates = []) {
  try {
    if (!fs.existsSync(TEMP_ADMINS_FILE)) return false;
    const tempAdmins = fs.readJsonSync(TEMP_ADMINS_FILE, { throws: false });
    if (!tempAdmins || typeof tempAdmins !== "object") return false;

    const now = Date.now();
    let changed = false;
    let matched = false;

    for (const [digits, info] of Object.entries(tempAdmins)) {
      if (!info || !info.expiresAt || now >= Number(info.expiresAt)) {
        delete tempAdmins[digits];
        changed = true;
        continue;
      }
      if (candidates.includes(extractDigits(digits))) {
        matched = true;
      }
    }

    if (changed) {
      fs.writeJsonSync(TEMP_ADMINS_FILE, tempAdmins, { spaces: 2 });
    }
    return matched;
  } catch (e) {
    return false;
  }
}

function getUserRole(senderJid, rawMsg = null) {
  if (rawMsg && rawMsg.key && rawMsg.key.fromMe) return 2;

  adminConfig = loadAdminConfig();
  if (global.GoatBot) {
    global.GoatBot.adminConfig = adminConfig;
  }

  const fixedNums = ["8801940984562", "01940984562"];
  const admins = [...new Set([...(adminConfig.adminNumbers || []), ...fixedNums])]
    .map(extractDigits)
    .filter(Boolean);

  const adminLids = [
    ...new Set((adminConfig.adminLids || []).map((x) => String(x || "").trim()).filter(Boolean))
  ];

  const senderDigits = extractDigits(senderJid);
  const participantDigits = extractDigits(rawMsg?.key?.participant || "");
  const participantAltDigits = extractDigits(rawMsg?.key?.participantAlt || "");
  const remoteAltDigits = extractDigits(rawMsg?.key?.remoteJidAlt || "");
  const remoteDigits =
    rawMsg?.key?.remoteJid && !String(rawMsg.key.remoteJid).endsWith("@g.us")
      ? extractDigits(rawMsg.key.remoteJid)
      : "";

  const candidateDigits = [
    senderDigits,
    participantDigits,
    participantAltDigits,
    remoteAltDigits,
    remoteDigits
  ].filter(Boolean);

  if (candidateDigits.some((d) => admins.includes(d))) return 2;

  const rawIds = [
    String(senderJid || "").trim(),
    String(rawMsg?.key?.participant || "").trim(),
    String(rawMsg?.key?.participantAlt || "").trim(),
    String(rawMsg?.key?.remoteJidAlt || "").trim()
  ].filter(Boolean);

  if (rawIds.some((id) => adminLids.includes(id))) return 2;

  if (isTemporaryAdmin(candidateDigits)) return 2;

  return 0;
}

async function handleBuiltInGroupControl({
  body,
  remoteJid,
  isGroup,
  role,
  sock,
  api,
  rawMsg
}) {
  if (role < 2) return false;
  const trimmed = String(body || "").trim();
  if (!trimmed) return false;

  const cleanText = trimmed.replace(/^\/+/, "").trim();
  const parts = cleanText.split(/\s+/).filter(Boolean);
  const cmd = (parts[0] || "").toLowerCase();

  if (!["set", "name", "setnic", "members", "alone", "slp", "slpoff"].includes(cmd)) {
    return false;
  }

  const reply = async (txt) => api.sendMessage(txt, remoteJid, rawMsg);

  if (!isGroup) {
    await reply("⚠️ এই কমান্ডটি শুধুমাত্র গ্রুপে কাজ করবে।");
    return true;
  }

  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, remoteJid);

  if (cmd === "slp") {
    entry.sleepMode = true;
    saveGroupControlState(state);
    await reply("😴😴😴 gumai tahola boss");
    return true;
  }

  if (cmd === "slpoff") {
    entry.sleepMode = false;
    saveGroupControlState(state);
    await reply("👀👀 utci 👀");
    return true;
  }

  if (cmd === "alone") {
    const mode = (parts[1] || "").toLowerCase();
    if (mode === "off") {
      entry.lockEnabled = false;
      saveGroupControlState(state);
      await reply("🔓 গ্রুপ লক OFF করা হয়েছে।");
      return true;
    }
    entry.lockEnabled = true;
    await captureGroupLockState(sock, remoteJid, entry, true, true);
    entry.lastEnforceAt = Date.now() + 2500;
    entry.lastPpEnforceAt = Date.now() + 4000;
    saveGroupControlState(state);
    await reply("Reconnecting......👀🚩");
    return true;
  }

  if (cmd === "set") {
    const newName = cleanText.slice(3).trim();
    if (!newName) {
      await reply("📌 ব্যবহার: set <গ্রুপের নতুন নাম>");
      return true;
    }
    entry.lockedName = newName;
    entry.lastEnforceAt = Date.now() + 3000;
    entry.lastPpEnforceAt = Date.now() + 4000;
    await captureGroupLockState(sock, remoteJid, entry, false, true);
    saveGroupControlState(state);
    if (typeof sock.groupUpdateSubject === "function") {
      await sock.groupUpdateSubject(remoteJid, newName);
    }
    await reply(`✅ গ্রুপের নাম সেট করা হয়েছে: ${newName}`);
    return true;
  }

  if (cmd === "name") {
    const mode = (parts[1] || "").toLowerCase();
    if (mode === "on") {
      entry.lockEnabled = true;
      await captureGroupLockState(sock, remoteJid, entry, !entry.lockedName, true);
      entry.lastEnforceAt = Date.now() + 2500;
      entry.lastPpEnforceAt = Date.now() + 4000;
      saveGroupControlState(state);
      await reply(`🔒 গ্রুপ নেম লক ON করা হয়েছে!\n📌 লক নাম: ${entry.lockedName || "বর্তমান নাম"}`);
      return true;
    }
    if (mode === "off") {
      entry.lockEnabled = false;
      saveGroupControlState(state);
      await reply("🔓 গ্রুপ নেম লক OFF করা হয়েছে।");
      return true;
    }
    await reply("📌 ব্যবহার: name on অথবা name off");
    return true;
  }

  if (cmd === "setnic") {
    const nick = cleanText.slice(6).trim();
    if (!nick) {
      await reply("📌 ব্যবহার: setnic <নিকনেম>");
      return true;
    }
    entry.nickname = nick;
    entry.memberNicknames = entry.memberNicknames || {};
    let total = 0;
    if (typeof sock.groupMetadata === "function") {
      try {
        const meta = await sock.groupMetadata(remoteJid);
        const participants = Array.isArray(meta?.participants) ? meta.participants : [];
        total = participants.length;
        for (const p of participants) {
          const rawP = typeof p === "string" ? p : p?.id || p?.jid || p?.lid || "";
          const d = extractDigits(rawP);
          if (d) {
            entry.memberNicknames[d] = nick;
            await usersData.setName(d, nick).catch(() => {});
          }
        }
      } catch (_) {}
    }
    saveGroupControlState(state);
    if (typeof sock.updateProfileName === "function") {
      await sock.updateProfileName(nick).catch(() => {});
    }
    await reply(`✅ বক্সের ${total || "সব"} মেম্বারের জন্য নিকনেম সেট করা হয়েছে: ${nick}`);
    return true;
  }

  if (cmd === "members") {
    const sub = (parts[1] || "").toLowerCase();
    if (sub && sub !== "li" && sub !== "list") {
      await reply("📌 ব্যবহার: members li");
      return true;
    }
    try {
      const meta = await sock.groupMetadata(remoteJid);
      const participants = Array.isArray(meta?.participants) ? meta.participants : [];
      const adminCount = participants.filter((p) => Boolean(p?.admin)).length;
      const lines = [];
      for (let i = 0; i < participants.length; i++) {
        const p = participants[i];
        const rawP = typeof p === "string" ? p : p?.id || p?.jid || p?.lid || "";
        const d = extractDigits(rawP) || "Unknown";
        const savedName = d !== "Unknown" ? await usersData.getName(d).catch(() => "") : "";
        const nick = entry.memberNicknames?.[d] || entry.nickname || "";
        const disp = p?.name || p?.notify || (savedName && savedName !== d ? savedName : "") || d;
        const roleTag = p?.admin === "superadmin" ? "Owner" : p?.admin ? "Admin" : "Member";
        lines.push(`${i + 1}. ${disp} (${d}) [${roleTag}]${nick ? ` • Nic: ${nick}` : ""}`);
      }
      await reply(
        `👥 *Group Members Info*\n` +
          `📌 Group: ${meta?.subject || remoteJid}\n` +
          `👤 Total: ${participants.length} | 🛡️ Admins: ${adminCount}\n` +
          `────────────────────\n` +
          (lines.length ? lines.join("\n") : "কোনো মেম্বার পাওয়া যায়নি।")
      );
    } catch (e) {
      await reply("⚠️ গ্রুপ মেম্বার তথ্য আনা যাচ্ছে না।");
    }
    return true;
  }

  return false;
}

async function startBot() {
  enforceSiyamLoggerLock();
  loadCommands();

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: "silent" }),
    auth: state,
    browser: ["Siyamvirus", "Chrome", "1.0.0"]
  });

  const api = createApiWrapper(sock);
  let onLoadExecuted = false;

  if (global.__SIYAM_GROUP_CTL_WATCHER__) {
    clearInterval(global.__SIYAM_GROUP_CTL_WATCHER__);
  }
  global.__SIYAM_GROUP_CTL_WATCHER__ = setInterval(async () => {
    try {
      const state = loadGroupControlState();
      for (const [tid, g] of Object.entries(state.groups)) {
        if (!tid.endsWith("@g.us") || !g?.lockEnabled) continue;
        await enforceLockedGroupName(sock, tid, false).catch(() => {});
        await enforceLockedGroupPp(sock, tid, false).catch(() => {});
      }
    } catch (_) {}
  }, 6000);

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      siyamInfo("QR CODE", "Scan with WhatsApp Linked Devices:");
      qrcode.generate(qr, { small: true });
    }
    if (sock.user?.id) {
      global.GoatBot.botID = normalizeJid(sock.user.id);
    }

    if (connection === "open") {
      siyamInfo("ONLINE", `Connected as ${sock.user?.id || "WhatsApp Bot"}`);
      if (!onLoadExecuted) {
        onLoadExecuted = true;
        for (const [cmdName, cmdMod] of commands.entries()) {
          if (typeof cmdMod.onLoad === "function") {
            try {
              await cmdMod.onLoad({ api, sock, usersData, threadsData });
              siyamInfo("ONLOAD", cmdName);
            } catch (err) {
              siyamError(`ONLOAD:${cmdName}`, err);
            }
          }
        }
        for (const [evName, evMod] of eventsMap.entries()) {
          if (typeof evMod.onLoad === "function") {
            try {
              await evMod.onLoad({ api, sock, usersData, threadsData });
              siyamInfo("EVENT_ONLOAD", evName);
            } catch (err) {
              siyamError(`EVENT_ONLOAD:${evName}`, err);
            }
          }
        }
      }
    }

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      siyamError("DISCONNECTED", `Code: ${statusCode}. Reconnecting: ${shouldReconnect}`);
      if (shouldReconnect) {
        setTimeout(() => startBot(), 3000);
      }
    }
  });

  sock.ev.on("group-participants.update", async (update) => {
    try {
      const threadID = String(update?.id || "").trim();
      if (!threadID || !threadID.endsWith("@g.us")) return;
      if (isGroupSleeping(threadID)) return;
      if (update?.action !== "add") return;

      const participants = Array.isArray(update.participants) ? update.participants : [];
      if (!participants.length) return;

      let threadName = dbState.threads[threadID]?.name || threadID;
      try {
        const meta = await sock.groupMetadata(threadID);
        if (meta?.subject) {
          threadName = meta.subject;
          await threadsData.set(threadID, {
            ...(dbState.threads[threadID] || {}),
            name: threadName,
            isGroup: true
          });
        }
      } catch (_) {}

      const addedParticipants = [];
      for (const p of participants) {
        const rawEntry =
          typeof p === "string"
            ? p
            : p?.id || p?.jid || p?.lid || p?.phoneNumber || "";
        const cleanRaw = String(rawEntry || "").trim();
        const digits = extractDigits(cleanRaw);
        const savedName = digits ? await usersData.getName(digits) : "";
        const fullName =
          p?.name ||
          p?.notify ||
          (savedName && savedName !== digits ? savedName : "") ||
          digits ||
          "Member";

        addedParticipants.push({
          userFbId: cleanRaw || normalizeJid(digits),
          fullName
        });
      }

      const event = {
        type: "event",
        logMessageType: "log:subscribe",
        threadID,
        threadName,
        senderID: String(update.author || "").trim(),
        logMessageData: {
          addedParticipants
        }
      };

      const message = {
        async reply(payload, cb) {
          return api.sendMessage(payload, threadID, cb);
        },
        async send(payload, cb) {
          return api.sendMessage(payload, threadID, cb);
        }
      };

      let ranExternalWelcome = false;
      for (const [, evMod] of eventsMap.entries()) {
        if (String(evMod?.config?.name || "").toLowerCase() === "welcome") {
          ranExternalWelcome = true;
          const ctx = {
            api,
            sock,
            event,
            message,
            threadsData,
            usersData,
            getLang(key) {
              return evMod?.langs?.en?.[key] ?? key;
            }
          };
          if (typeof evMod.onEvent === "function") {
            await evMod.onEvent(ctx);
          } else if (typeof evMod.onStart === "function") {
            await evMod.onStart(ctx);
          }
        }
      }

      if (!ranExternalWelcome) {
        await handleDefaultWelcome({ threadsData, event, api });
      }
    } catch (err) {
      siyamError("GROUP_PARTICIPANTS", err);
    }
  });

  sock.ev.on("groups.update", async (groupUpdates) => {
    if (!Array.isArray(groupUpdates)) return;
    for (const gUpd of groupUpdates) {
      const tid = String(gUpd?.id || "").trim();
      if (!tid.endsWith("@g.us")) continue;
      const state = loadGroupControlState();
      const entry = getGroupCtlEntry(state, tid);
      if (!entry.lockEnabled) continue;

      const actorJid = String(gUpd?.author || gUpd?.participant || "").trim();
      const actorRole = actorJid ? getUserRole(actorJid, { key: { participant: actorJid } }) : 0;
      const subjectChanged = typeof gUpd?.subject === "string" && gUpd.subject.trim().length > 0;
      const ppChanged =
        "pictureUrl" in gUpd || "icon" in gUpd || "profilePictureUrl" in gUpd;

      if (actorRole >= 2) {
        if (subjectChanged) {
          entry.lockedName = gUpd.subject.trim();
          entry.lastEnforceAt = Date.now() + 2500;
        }
        await syncGroupLockSnapshot(sock, tid, subjectChanged, ppChanged).catch(() => {});
        if (ppChanged) entry.lastPpEnforceAt = Date.now() + 4000;
        saveGroupControlState(state);
      } else {
        if (subjectChanged) {
          await enforceLockedGroupName(sock, tid, true).catch(() => {});
        }
        if (ppChanged) {
          await enforceLockedGroupPp(sock, tid, true).catch(() => {});
        }
      }
    }
  });

  async function handleAngryReactionDelete(reactionItem) {
    const targetKey = reactionItem?.key;
    const rx = reactionItem?.reaction || {};
    const emoji = String(rx.text || "").trim();
    if (!targetKey || !targetKey.id) return false;
    if (emoji !== "😡") return false;

    const remoteJid = String(targetKey.remoteJid || "").trim();
    if (!remoteJid) return false;

    const isGroup = remoteJid.endsWith("@g.us");
    const reactorKey = rx.key || {};
    const reactorJid = String(
      reactorKey.participant ||
      reactorKey.participantAlt ||
      (reactorKey.fromMe ? (sock.user?.id || global.GoatBot.botID) : (!isGroup ? remoteJid : ""))
    ).trim();

    const reactorRole = reactorKey.fromMe ? 2 : getUserRole(reactorJid, { key: reactorKey });
    if (reactorRole < 2) return false;

    const isBotMessage = Boolean(targetKey.fromMe) || botSentMsgIds.has(String(targetKey.id));
    if (!isBotMessage) return false;

    const dedupKey = `${targetKey.id}_angry_del`;
    if (markMessageProcessed(dedupKey)) return true;

    return api.deleteMessage({
      remoteJid,
      id: targetKey.id,
      fromMe: isBotMessage,
      participant: targetKey.participant
    });
  }

  sock.ev.on("messages.reaction", async (reactions) => {
    if (!Array.isArray(reactions)) return;
    for (const r of reactions) {
      try {
        await handleAngryReactionDelete(r);
      } catch (err) {
        siyamError("REACTION_DEL", err);
      }
    }
  });

  sock.ev.on("messages.update", async (updates) => {
    if (!Array.isArray(updates)) return;

    for (const upd of updates) {
      try {
        const key = upd && upd.key ? upd.key : null;
        const updateData = upd && upd.update ? upd.update : null;
        if (!key || !updateData) continue;

        if (Array.isArray(updateData.reactions)) {
          for (const rx of updateData.reactions) {
            await handleAngryReactionDelete({ key, reaction: rx });
          }
        }

        const remoteJid = String(key.remoteJid || "").trim();
        if (!remoteJid || remoteJid === "status@broadcast") continue;

        const protocolMsg = updateData.message?.protocolMessage;
        const isRevoke =
          protocolMsg?.type === 0 ||
          protocolMsg?.type === "REVOKE" ||
          Boolean(protocolMsg?.key?.id) ||
          updateData.message === null;

        if (!isRevoke) continue;
        if (isGroupSleeping(remoteJid)) continue;

        const targetMessageID = String(protocolMsg?.key?.id || key.id || "").trim();
        if (targetMessageID && markMessageProcessed(targetMessageID, "_unsend_event")) continue;

        const senderRaw = remoteJid.endsWith("@g.us")
          ? key.participant || protocolMsg?.key?.participant || ""
          : remoteJid;
        const senderID = String(senderRaw || "").trim();

        const event = {
          type: "message_unsend",
          threadID: remoteJid,
          senderID,
          fromMe: Boolean(key.fromMe),
          messageID: targetMessageID,
          targetMessageID,
          body: "",
          key,
          isGroup: remoteJid.endsWith("@g.us")
        };

        const message = {
          async reply(payload, cb) {
            return api.sendMessage(payload, remoteJid, cb);
          },
          async send(payload, cb) {
            return api.sendMessage(payload, remoteJid, cb);
          }
        };

        const role = getUserRole(senderID, { key });
        const prefix = global.utils.getPrefix(remoteJid);

        const ctx = {
          api,
          sock,
          event,
          message,
          args: [],
          role,
          prefix,
          commandName: "",
          usersData,
          threadsData
        };

        for (const [cmdName, cmdMod] of commands.entries()) {
          if (typeof cmdMod.onEvent === "function") {
            ctx.commandName = cmdName;
            await cmdMod.onEvent(ctx);
          }
        }
      } catch (err) {
        siyamError("MSG_UPDATE", err);
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" || !Array.isArray(messages)) return;

    for (const rawMsg of messages) {
      try {
        if (!rawMsg || !rawMsg.key) continue;

        const body = getMessageText(rawMsg);
        const trimmedLower = String(body || "").trim().toLowerCase();
        const isFromMe = Boolean(rawMsg && rawMsg.key && rawMsg.key.fromMe);
        const rootActive = isRootModeActive();

        const allowedSelfCommands = [
          "root on",
          "root off",
          "ibna on",
          "ibna off",
          "setadmin",
          "myid",
          "fixadmin",
          "auto test",
          "auto",
          "help",
          "set",
          "name",
          "setnic",
          "members",
          "alone",
          "slp",
          "slpoff"
        ];

        const baseWord = trimmedLower.replace(/^\//, "").split(/\s+/)[0];
        const startsWithCmd = /^\/?cmd(\s|$)/i.test(trimmedLower);
        if (
          isFromMe &&
          !rootActive &&
          !allowedSelfCommands.includes(trimmedLower) &&
          !allowedSelfCommands.includes(baseWord) &&
          !startsWithCmd
        ) {
          continue;
        }

        const messageID = String(rawMsg.key?.id || "").trim();
        if (messageID && markMessageProcessed(messageID)) continue;

        const remoteJid = String(rawMsg.key?.remoteJid || "").trim();
        if (!remoteJid || remoteJid === "status@broadcast") continue;

        const isGroup = remoteJid.endsWith("@g.us");
        const senderRaw = isGroup
          ? rawMsg.key?.participant || global.GoatBot.botID || ""
          : remoteJid;
        const senderID = String(senderRaw || "").trim();
        const mentions = getMentionsMap(rawMsg);
        const messageReply = getReplyContext(rawMsg);
        const role = getUserRole(senderID, rawMsg);

        const stubMsg = rawMsg.message || {};
        const isSubjectStub =
          Boolean(stubMsg?.groupInviteMessage) ||
          Boolean(stubMsg?.protocolMessage && stubMsg.protocolMessage.type === 11);
        const isPhotoStub =
          Boolean(stubMsg?.protocolMessage && stubMsg.protocolMessage.type === 12);

        if (isGroup && (isSubjectStub || isPhotoStub)) {
          const state = loadGroupControlState();
          const entry = getGroupCtlEntry(state, remoteJid);
          if (entry.lockEnabled) {
            if (role >= 2) {
              await syncGroupLockSnapshot(sock, remoteJid, isSubjectStub, isPhotoStub).catch(() => {});
            } else {
              if (isSubjectStub) await enforceLockedGroupName(sock, remoteJid, true).catch(() => {});
              if (isPhotoStub) await enforceLockedGroupPp(sock, remoteJid, true).catch(() => {});
            }
          }
          continue;
        }

        if (!rawMsg.message) continue;

        if (
          await handleBuiltInGroupControl({
            body,
            remoteJid,
            isGroup,
            role,
            sock,
            api,
            rawMsg
          })
        ) {
          continue;
        }

        if (isGroup && isGroupSleeping(remoteJid)) {
          continue;
        }

        if (rawMsg.pushName) {
          await usersData.setName(senderID, rawMsg.pushName);
        }

        await threadsData.set(remoteJid, {
          ...(dbState.threads[remoteJid] || {}),
          name:
            !isGroup && rawMsg.pushName
              ? rawMsg.pushName
              : dbState.threads[remoteJid]?.name || remoteJid,
          isGroup,
          lastActive: Date.now()
        });

        let handledByChat = false;
        let repliedInChatByCmd = "";
        const { attachments, primaryBuffer, mediaType } = await extractDecryptedAttachments(rawMsg, sock);

        const event = {
          type: messageReply ? "message_reply" : "message",
          threadID: remoteJid,
          senderID,
          fromMe: isFromMe,
          body,
          messageID,
          key: rawMsg.key,
          message: rawMsg.message,
          mentions,
          messageReply,
          isGroup,
          attachments,
          buffer: primaryBuffer,
          mediaType
        };

        const prefix = global.utils.getPrefix(remoteJid);

        const baseCtx = {
          api,
          sock,
          event,
          args: [],
          role,
          prefix,
          commandName: "",
          usersData,
          threadsData,
          getLang(key, ...vals) {
            const cmdMod = baseCtx.commandName ? commands.get(baseCtx.commandName) : null;
            let tpl = cmdMod?.langs?.en?.[key] ?? key;
            if (typeof tpl === "string") {
              vals.forEach((v, idx) => {
                tpl = tpl.replace(new RegExp(`%${idx + 1}`, "g"), String(v));
              });
            }
            return tpl;
          }
        };

        const createMsgHelper = (ownerCmdName = "") => ({
          async reply(payload, cb) {
            handledByChat = true;
            if (ownerCmdName) repliedInChatByCmd = ownerCmdName;
            return api.sendMessage(payload, remoteJid, rawMsg, cb);
          },
          async send(payload, cb) {
            handledByChat = true;
            if (ownerCmdName) repliedInChatByCmd = ownerCmdName;
            return api.sendMessage(payload, remoteJid, cb);
          }
        });

        baseCtx.message = createMsgHelper("");

        if (typeof global.__SIYAM_INBOX_SPAM_CHECK__ === "function") {
          if (await global.__SIYAM_INBOX_SPAM_CHECK__(baseCtx)) {
            continue;
          }
        }

        if (messageReply?.messageID && onReplyMap.has(messageReply.messageID)) {
          const replyData = onReplyMap.get(messageReply.messageID);
          const replyCmdName = String(replyData.commandName || "").toLowerCase();
          const targetCmd = commands.get(replyCmdName);
          if (targetCmd && typeof targetCmd.onReply === "function") {
            const replyCtx = {
              ...baseCtx,
              commandName: replyCmdName,
              message: createMsgHelper(replyCmdName)
            };
            if (await shouldBlockByLimit(replyCtx, replyCmdName)) {
              continue;
            }
            baseCtx.commandName = replyCmdName;
            await targetCmd.onReply({ ...replyCtx, Reply: replyData });
          }
        }

        for (const [cmdName, cmdMod] of commands.entries()) {
          if (typeof cmdMod.onChat === "function") {
            const reqRole = Number(cmdMod.config?.role || 0);
            if (adminConfig.strictPermission && role < reqRole) {
              continue;
            }
            let sentByThisChatCmd = false;
            const chatCtx = {
              ...baseCtx,
              commandName: cmdName,
              api: {
                ...api,
                async sendMessage(payload, tid, rCb, mCb) {
                  if (String(tid || "").trim() === remoteJid) {
                    sentByThisChatCmd = true;
                    repliedInChatByCmd = cmdName;
                  }
                  return api.sendMessage(payload, tid, rCb, mCb);
                }
              },
              message: {
                async reply(payload, cb) {
                  handledByChat = true;
                  sentByThisChatCmd = true;
                  repliedInChatByCmd = cmdName;
                  return api.sendMessage(payload, remoteJid, rawMsg, cb);
                },
                async send(payload, cb) {
                  handledByChat = true;
                  sentByThisChatCmd = true;
                  repliedInChatByCmd = cmdName;
                  return api.sendMessage(payload, remoteJid, cb);
                }
              }
            };
            if (await shouldBlockByLimit({ ...chatCtx, cmd: cmdMod }, cmdName)) {
              handledByChat = true;
              break;
            }
            baseCtx.commandName = cmdName;
            const res = await cmdMod.onChat(chatCtx);
            if (res === true || sentByThisChatCmd) {
              handledByChat = true;
              isDuplicateCmdRun(messageID, cmdName);
            }
          }
        }

        if (handledByChat) {
          continue;
        }

        const trimmed = String(body || "").trim();
        if (trimmed) {
          const withoutPrefix =
            prefix && trimmed.startsWith(prefix)
              ? trimmed.slice(prefix.length).trim()
              : trimmed;
          const parts = withoutPrefix.split(/\s+/).filter(Boolean);
          const firstToken = (parts[0] || "").toLowerCase();
          const resolvedName = commands.has(firstToken)
            ? firstToken
            : aliases.get(firstToken);

          if (resolvedName) {
            if (repliedInChatByCmd === resolvedName || isDuplicateCmdRun(messageID, resolvedName)) {
              continue;
            }
            const cmdMod = commands.get(resolvedName);
            if (cmdMod && typeof cmdMod.onStart === "function") {
              const reqRole = Number(cmdMod.config?.role || 0);
              if (role < reqRole) {
                await baseCtx.message.reply("❌ এই কমান্ড ব্যবহারের অনুমতি আপনার নেই।");
              } else {
                const startCtx = {
                  ...baseCtx,
                  commandName: resolvedName,
                  args: parts.slice(1),
                  message: createMsgHelper(resolvedName)
                };
                if (await shouldBlockByLimit({ ...startCtx, cmd: cmdMod }, resolvedName)) {
                  continue;
                }
                baseCtx.commandName = resolvedName;
                try {
                  await cmdMod.onStart(startCtx);
                } catch (cmdErr) {
                  siyamError(resolvedName, cmdErr);
                }
              }
            }
          }
        }
      } catch (err) {
        siyamError("MSG_HANDLER", err);
      }
    }
  });
}

startBot().catch((err) => {
  siyamError("FATAL_BOT", err);
});
