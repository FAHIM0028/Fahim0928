const os = require("os");
const fs = require("fs");
const path = require("path");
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

const BASE_DIR = process.cwd();
const SESSION_FILE = path.join(BASE_DIR, "session_active.json");
const RESTART_FLAG = path.join(BASE_DIR, "auto_restart.flag");

(function initSessionTracker() {
  const isScheduledRestart = fs.existsSync(RESTART_FLAG);

  if (isScheduledRestart) {
    try { fs.unlinkSync(RESTART_FLAG); } catch (e) {}
    if (!fs.existsSync(SESSION_FILE)) {
      fs.writeFileSync(SESSION_FILE, JSON.stringify({ startedAt: Date.now() }, null, 2));
    }
  } else {
    try {
      fs.writeFileSync(SESSION_FILE, JSON.stringify({ startedAt: Date.now() }, null, 2));
    } catch (e) {}
  }
})();

function getRealSessionUptime() {
  let startedAt = Date.now();
  try {
    if (fs.existsSync(SESSION_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
      if (data && typeof data.startedAt === "number") {
        startedAt = data.startedAt;
      }
    }
  } catch (e) {}

  const t = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const d = Math.floor(t / 86400);
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;

  return `${d}d ${h}h ${m}m ${s}s`;
}

function formatUptMessage({ uptimeString, cpu, cores, usedMem, totalMem, hostname, prefix, totalUsers }) {
  return `
╭────────────◊⚡🏴‍☠️

—͟͞͞⸙⸙ 𝗨͜͡𝗽𝘁𝗶𝗺𝗲ღ❗🌪️—͟͞͞𝗦𝘆͜͡𝘀𝘁𝗲𝗺 

───❯❯⸙⸙🍷🚩 𝗨͟𝗽͟͠𝘁͟𝗶͟𝗺͟𝗲͟ : ${uptimeString}

───❯❯⸙ꪾ🌪️☠️❗ 𝗖͟𝗽͟͠𝘂͟ : ${cpu} (${cores} cores)

───⚠〄💫 𝗥𝗔𝗠 : ${usedMem.toFixed(2)} / ${totalMem.toFixed(2)} MB

────────⦿ 𝗛𝗼𝘀𝘁ღ 👀 : ${hostname}

──────◊ 𝗣𝗥𝗘⃟𝗙𝗜𝗫 ☠️❗ : ${prefix}

──────⦿ 𝗨𝘀𝗲͜͡𝗿 :☄️ ${totalUsers}💥💫

𝐖𝐡𝐨 𝐢͜͡𝐚𝐦 𝐲𝐨𝐮 𝐡𝐚𝐯𝐞 𝐧𝐨 𝐢𝐝𝐞𝐚 🚩
𝐁𝐨𝐭 𝐎𝐰𝐧𝐞𝐫 𝐕𝐢𝐫𝐮𝐬 𝐬𝐢𝐲𝐚𝐦 🍾❕

╰────────────◊☄️👀❕
`;
}

module.exports = {
  config: _cLock.guard({
    name: "up",
    version: "2.4",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    noPrefix: true,
    role: 0,
    category: "system",
    guide: "upt"
  }),

  onStart: async function ({ message, threadsData }) {
    _cLock.guard(module.exports.config);
    await sendUpt(message, threadsData);
  },

  onChat: async function ({ message, event, threadsData }) {
    _cLock.guard(module.exports.config);
    if (!event?.body || String(event.body).trim().toLowerCase() !== "up") return;
    await sendUpt(message, threadsData);
  }
};

async function sendUpt(message, threadsData) {
  const uptimeString = getRealSessionUptime();

  const cpuInfo = os.cpus();
  const cpu = cpuInfo && cpuInfo[0] ? cpuInfo[0].model : "Unknown CPU";
  const cores = cpuInfo ? cpuInfo.length : 0;
  const usedMem = (os.totalmem() - os.freemem()) / 1024 / 1024;
  const totalMem = os.totalmem() / 1024 / 1024;

  const prefix = global.GoatBot?.config?.PREFIX || global.GoatBot?.config?.prefix || "/";
  let totalUsers = 0;
  try {
    if (threadsData && typeof threadsData.getAll === "function") {
      const all = await threadsData.getAll();
      totalUsers = Array.isArray(all) ? all.length : 0;
    }
  } catch (e) {}

  const body = formatUptMessage({
    uptimeString,
    cpu,
    cores,
    usedMem,
    totalMem,
    hostname: os.hostname(),
    prefix,
    totalUsers
  });

  let attachment = null;
  const mediaUrl = "https://drive.google.com/uc?id=1r9iaVFNA-WtGgOK0XJDXyKF8zFmQYzo_";
  try {
    if (global.utils && typeof global.utils.getStreamFromUrl === "function") {
      attachment = await global.utils.getStreamFromUrl(mediaUrl);
    } else {
      const res = await axios.get(mediaUrl, {
        responseType: "arraybuffer",
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      attachment = Buffer.from(res.data);
    }
  } catch (e) {
    attachment = null;
  }

  return message.reply(attachment ? { body, attachment } : { body });
}
