"use strict";

const fs = require("fs-extra");
const path = require("path");

module.exports.config = {
  name: "send",
  aliases: ["getfile", "file"],
  version: "1.0.0",
  role: 0,
  author: "Siyamvirus",
  credit: "Siyamvirus",
  description: "Send any file content from the bot project",
  category: "utility",
  guide: "send <filename> (e.g. send atim.js)"
};

function findFileInProject(rootDir, targetName) {
  const cleanName = String(targetName || "").trim();
  if (!cleanName) return null;

  const directCandidates = [
    path.join(rootDir, cleanName),
    path.join(rootDir, "script", "cmd", cleanName),
    path.join(rootDir, "script", "cmd", `${cleanName}.js`),
    path.join(rootDir, "script", "cmd", "event", cleanName),
    path.join(rootDir, "script", "cmd", "event", `${cleanName}.js`),
    path.join(rootDir, "script", cleanName),
    path.join(rootDir, `${cleanName}.js`)
  ];

  for (const p of directCandidates) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      return p;
    }
  }

  const ignoreDirs = new Set(["node_modules", ".git", "auth_info_baileys", "cache"]);

  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (ignoreDirs.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const found = walk(full);
        if (found) return found;
      } else if (
        entry.name.toLowerCase() === cleanName.toLowerCase() ||
        entry.name.toLowerCase() === `${cleanName.toLowerCase()}.js`
      ) {
        return full;
      }
    }
    return null;
  }

  return walk(rootDir);
}

module.exports.onStart = async function ({ api, event, message, args }) {
  const rawArg = args.join(" ").trim();
  if (!rawArg) {
    return message.reply("❌ ফাইলের নাম দিন। যেমন:\nsend atim.js");
  }

  const rootDir = process.cwd();
  const matchedPath = findFileInProject(rootDir, rawArg);

  if (!matchedPath) {
    return message.reply(`❌ "${rawArg}" নামের কোনো ফাইল খুঁজে পাওয়া যায়নি।`);
  }

  try {
    const content = await fs.readFile(matchedPath, "utf8");
    const relPath = path.relative(rootDir, matchedPath);
    const targetChat = event.senderID || event.threadID;

    if (content.length <= 15000) {
      const textOut = `📄 File: ${relPath}\n\n${content}`;
      if (event.isGroup && event.senderID) {
        await api.sendMessage(textOut, event.senderID);
        await message.reply(`✅ "${relPath}" আপনার ইনবক্সে পাঠিয়ে দেওয়া হয়েছে।`);
      } else {
        await message.reply(textOut);
      }
    } else {
      await api.sendMessage(
        {
          document: Buffer.from(content, "utf8"),
          fileName: path.basename(matchedPath),
          mimetype: "text/javascript",
          caption: `📄 File: ${relPath}`
        },
        targetChat
      );
      if (event.isGroup && event.senderID) {
        await message.reply(`✅ বড় ফাইল "${relPath}" ডকুমেন্ট হিসেবে আপনার ইনবক্সে পাঠানো হয়েছে।`);
      }
    }
  } catch (err) {
    await message.reply(`❌ ফাইল পড়তে সমস্যা হয়েছে: ${err.message}`);
  }
};
