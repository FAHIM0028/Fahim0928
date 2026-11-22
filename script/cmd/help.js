"use strict";

const fs = require("fs-extra");
const path = require("path");

const ROOT_DIR = process.cwd();

function listDirItems(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) return { folders: [], files: [] };
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    const folders = entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
    const files = entries
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
    return { folders, files };
  } catch (_) {
    return { folders: [], files: [] };
  }
}

module.exports = {
  config: {
    name: "help",
    version: "4.0.0",
    author: "Siyamvirus",
    credit: "Siyamvirus",
    usePrefix: false,
    noPrefix: true,
    role: 0,
    category: "info"
  },

  onStart: async function ({ message, args, event, role = 2 }) {
    const prefix = global.utils?.getPrefix ? global.utils.getPrefix(event.threadID) : "/";
    const commands = global.GoatBot?.commands || new Map();
    const aliases = global.GoatBot?.aliases || new Map();
    const arg = String(args[0] || "").toLowerCase().trim();

    const header = "╔═━「 𝐇𝐄𝐋𝐏 𝐌𝐄𝐍𝐔 」━═╗";
    const footer = "╚═━──────────────━═╝";

    // বাইরে (Root) ও script ফোল্ডারের ভেতরে কী কী আছে তা দেখানো
    const rootItems = listDirItems(ROOT_DIR);
    const scriptDir = path.join(ROOT_DIR, "script");
    const scriptItems = listDirItems(scriptDir);
    const cmdItems = listDirItems(path.join(scriptDir, "cmd"));
    const eventItems = listDirItems(path.join(scriptDir, "events"));

    const structureSection =
      `📦 *OUTSIDE / ROOT ITEMS:*\n` +
      `• Folders: ${rootItems.folders.length ? rootItems.folders.join(", ") : "None"}\n` +
      `• Files: ${rootItems.files.length ? rootItems.files.join(", ") : "None"}\n\n` +
      `📁 *INSIDE /script:*\n` +
      `• Subfolders: ${scriptItems.folders.length ? scriptItems.folders.join(", ") : "None"}\n` +
      `• Files: ${scriptItems.files.length ? scriptItems.files.join(", ") : "None"}\n` +
      `• /script/cmd (${cmdItems.files.length}): ${cmdItems.files.length ? cmdItems.files.join(", ") : "None"}\n` +
      `• /script/events (${eventItems.files.length}): ${eventItems.files.length ? eventItems.files.join(", ") : "None"}`;

    if (!arg || arg === "all" || arg === "files" || arg === "tree") {
      const cmdEntries = Array.from(commands.entries());
      const list = cmdEntries.length
        ? cmdEntries
            .map(([name, cmd]) => `┃ ✦ ${name} (role: ${cmd.config?.role ?? 0})`)
            .join("\n")
        : "┃ ✦ No commands found";

      return message.reply(
        `${header}\n` +
          `┃ 🔑 Prefix: ${prefix}\n` +
          `┃ 📂 Total Commands: ${cmdEntries.length}\n` +
          `┃ 👑 Credit: Siyamvirus\n` +
          `┃ ⚙️ All Commands:\n` +
          `${list}\n` +
          `${footer}\n\n` +
          `${structureSection}\n\n` +
          `📌 Use \`${prefix}help <command>\` to see command info`
      );
    }

    const resolved = commands.has(arg) ? arg : aliases.get(arg);
    const cmd = resolved ? commands.get(resolved) : null;

    if (!cmd) {
      return message.reply(`✘ Command "${arg}" not found.`);
    }

    const info = cmd.config || {};
    return message.reply(
      `╔═━「 𝐂𝐎𝐌𝐌𝐀𝐍𝐃 𝐃𝐄𝐓𝐀𝐈𝐋𝐒 」━═╗\n` +
        `┃ ✦ Name: ${info.name || resolved}\n` +
        `┃ ✦ Category: ${info.category || "Uncategorized"}\n` +
        `┃ ✦ Role: ${info.role ?? 0}\n` +
        `┃ ✦ Credit: Siyamvirus\n` +
        `${footer}`
    );
  }
};
