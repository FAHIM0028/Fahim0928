"use strict";

const fs = require("fs-extra");
const path = require("path");

const ROOT_DIR = process.cwd();
const CACHE_DIR = path.join(ROOT_DIR, "cache");
const TEMP_ADMINS_FILE = path.join(CACHE_DIR, "temp_admins.json");
const CONFIG_FILE = path.join(ROOT_DIR, "config.json");

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

fs.ensureDirSync(CACHE_DIR);

function extractDigits(val = "") {
  return String(val || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function loadTempAdmins() {
  try {
    if (!fs.existsSync(TEMP_ADMINS_FILE)) return {};
    const data = fs.readJsonSync(TEMP_ADMINS_FILE, { throws: false });
    return data && typeof data === "object" ? data : {};
  } catch (e) {
    return {};
  }
}

function saveTempAdmins(data) {
  try {
    fs.writeJsonSync(TEMP_ADMINS_FILE, data, { spaces: 2 });
  } catch (e) {}
}

function cleanupExpiredTempAdmins() {
  const now = Date.now();
  const tempAdmins = loadTempAdmins();
  let changed = false;

  for (const [digits, info] of Object.entries(tempAdmins)) {
    if (!info || !info.expiresAt || now >= Number(info.expiresAt)) {
      delete tempAdmins[digits];
      changed = true;
    }
  }

  if (changed) {
    saveTempAdmins(tempAdmins);
  }
  return tempAdmins;
}

function getPermanentAdmins() {
  const fromConfig = Array.isArray(global.GoatBot?.config?.adminNumbers)
    ? global.GoatBot.config.adminNumbers
    : ["8801940984562"];
  return [...new Set(fromConfig.map(extractDigits).filter(Boolean))];
}

function savePermanentAdmins(list) {
  const unique = [...new Set(list.map(extractDigits).filter(Boolean))];
  if (global.GoatBot?.config) {
    global.GoatBot.config.adminNumbers = unique;
  }
  try {
    const cur = fs.existsSync(CONFIG_FILE)
      ? fs.readJsonSync(CONFIG_FILE, { throws: false }) || {}
      : {};
    cur.adminNumbers = unique;
    fs.writeJsonSync(CONFIG_FILE, cur, { spaces: 2 });
  } catch (e) {}
}

function formatRemainingTime(expiresAt) {
  const diff = Math.max(0, Number(expiresAt || 0) - Date.now());
  const totalMinutes = Math.floor(diff / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes} মিনিট বাকি`;
  return `${hours} ঘণ্টা ${minutes} মিনিট বাকি`;
}

function getTargetDigits(event, args, startIndex = 1) {
  const mentionKeys = Object.keys(event?.mentions || {});
  if (mentionKeys.length > 0) {
    return extractDigits(mentionKeys[0]);
  }
  if (event?.messageReply?.senderID) {
    return extractDigits(event.messageReply.senderID);
  }
  for (let i = startIndex; i < args.length; i++) {
    const d = extractDigits(args[i]);
    if (d.length >= 6) return d;
  }
  return "";
}

module.exports = {
  config: {
    name: "admin",
    aliases: ["adm", "mod"],
    version: "1.0.0",
    role: 2,
    author: "Siyamvirus",
    credit: "Siyamvirus",
    description: "Add 12h temporary admin, remove admin, and list all admins",
    category: "admin",
    noPrefix: true
  },

  onStart: async function ({ api, event, message, args, role, usersData }) {
    if (role < 2) {
      return message.reply("❌ শুধুমাত্র বট অ্যাডমিন এই কমান্ড ব্যবহার করতে পারবেন।");
    }

    const subCmd = String(args[0] || "").toLowerCase().trim();
    const permAdmins = getPermanentAdmins();
    const tempAdmins = cleanupExpiredTempAdmins();

    if (!subCmd) {
      return message.reply(
        "⚙️ *Admin কমান্ড গাইড:*\n\n" +
          "• `admin add @mention` — ১২ ঘণ্টার জন্য অ্যাডমিন বানান\n" +
          "• `admin remove @mention` — অ্যাডমিন লিস্ট থেকে রিমুভ করুন\n" +
          "• `admin list` — সব অ্যাডমিনের লিস্ট দেখুন"
      );
    }

    // 1. ADMIN ADD (12 HOURS)
    if (subCmd === "add") {
      const targetDigits = getTargetDigits(event, args, 1);
      if (!targetDigits) {
        return message.reply("⚠️ যাকে ১২ ঘণ্টার জন্য অ্যাডমিন বানাবেন তাকে মেনশন করুন।\nউদাহরণ: `admin add @user`");
      }

      if (permAdmins.includes(targetDigits)) {
        return message.reply(`ℹ️ ইউজার (${targetDigits}) ইতিমধ্যেই পার্মানেন্ট অ্যাডমিন হিসেবে আছেন।`);
      }

      const mentionJid =
        Object.keys(event?.mentions || {}).find((k) => extractDigits(k) === targetDigits) ||
        `${targetDigits}@s.whatsapp.net`;

      const fetchedName =
        (await usersData?.getName?.(targetDigits)) ||
        event?.mentions?.[mentionJid]?.replace(/^@/, "") ||
        targetDigits;

      const expiresAt = Date.now() + TWELVE_HOURS_MS;
      tempAdmins[targetDigits] = {
        id: targetDigits,
        jid: mentionJid,
        name: fetchedName,
        addedAt: Date.now(),
        expiresAt
      };
      saveTempAdmins(tempAdmins);

      const tagName = `@${targetDigits}`;
      return api.sendMessage(
        {
          body:
            `╭─❖ *ADMIN ADDED (12H)* ❖─╮\n` +
            `│\n` +
            `│ 👤 *User:* ${tagName}\n` +
            `│ 🔢 *ID/No:* ${targetDigits}\n` +
            `│ ⏳ *Duration:* 12 Hours\n` +
            `│ ✅ *Status:* Active\n` +
            `│\n` +
            `╰───────────────────╯`,
          mentions: [{ id: mentionJid, tag: tagName }]
        },
        event.threadID,
        event.message
      );
    }

    // 2. ADMIN REMOVE
    if (subCmd === "remove" || subCmd === "rm" || subCmd === "del") {
      const targetDigits = getTargetDigits(event, args, 1);
      if (!targetDigits) {
        return message.reply("⚠️ কাকে অ্যাডমিন থেকে রিমুভ করবেন তাকে মেনশন করুন।\nউদাহরণ: `admin remove @user`");
      }

      const wasTemp = Boolean(tempAdmins[targetDigits]);
      const wasPerm = permAdmins.includes(targetDigits);

      if (!wasTemp && !wasPerm) {
        return message.reply(`❌ (${targetDigits}) সিয়াম বস বর্তমানে কোন অ্যাডমিন দেখা যাচ্ছে না 🍷🚩।`);
      }

      if (wasTemp) {
        delete tempAdmins[targetDigits];
        saveTempAdmins(tempAdmins);
      }

      if (wasPerm) {
        if (targetDigits === "8801940984562") {
          return message.reply("⚠️ প্রধান ওনার নম্বর (8801940984562) রিমুভ করা যাবে না।");
        }
        const updatedPerm = permAdmins.filter((d) => d !== targetDigits);
        savePermanentAdmins(updatedPerm);
      }

      const mentionJid =
        Object.keys(event?.mentions || {}).find((k) => extractDigits(k) === targetDigits) ||
        `${targetDigits}@s.whatsapp.net`;
      const tagName = `@${targetDigits}`;

      return api.sendMessage(
        {
          body:
            `╭─❖ *ADMIN REMOVED* ❖─╮\n` +
            `│\n` +
            `│ 👤 *User:* ${tagName}\n` +
            `│ 🔢 *ID/No:* ${targetDigits}\n` +
            `│ 🗑️ *Status:* Removed\n` +
            `│\n` +
            `╰───────────────────╯`,
          mentions: [{ id: mentionJid, tag: tagName }]
        },
        event.threadID,
        event.message
      );
    }

    // 3. ADMIN LIST
    if (subCmd === "list" || subCmd === "all") {
      const tempEntries = Object.values(tempAdmins);
      let out = `╔══════════════════════╗\n`;
      out += `     🛡️ *BOT ADMIN LIST* 🛡️\n`;
      out += `╚══════════════════════╝\n\n`;

      out += `👑 *Permanent Admins (${permAdmins.length}):*\n`;
      if (permAdmins.length === 0) {
        out += `  └NO ONE\n`;
      } else {
        for (let i = 0; i < permAdmins.length; i++) {
          const d = permAdmins[i];
          const pName = await usersData?.getName?.(d);
          const displayLabel = pName && pName !== d ? `${pName} (${d})` : d;
          out += `  ${i + 1}. *${displayLabel}*\n`;
        }
      }

      out += `\n🍷🚩 * কমপিলিট স্যার (${tempEntries.length}):*\n`;
      if (tempEntries.length === 0) {
        out += `  └ NO ADMIN SHOW ___ বস সিয়াম🫠\n`;
      } else {
        for (let i = 0; i < tempEntries.length; i++) {
          const item = tempEntries[i];
          const tName = await usersData?.getName?.(item.id);
          const label = tName && tName !== item.id ? `${tName} (${item.id})` : item.id;
          out += `  ${i + 1}. *${label}*\n     └ 🕒 ${formatRemainingTime(item.expiresAt)}\n`;
        }
      }

      out += `\n──────────────────────\n`;
      out += `📊 *Total Admins:* ${permAdmins.length + tempEntries.length}`;

      return message.reply(out);
    }

    return message.reply(
      "❌ ভুল অপশন! ব্যবহার করুন:\n`admin add @mention`\n`admin remove @mention`\n`admin list`"
    );
  }
};
