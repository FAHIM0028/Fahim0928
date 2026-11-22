module.exports = {
  config: {
    name: "help",
    version: "3.5-wp",
    author: "Mostakim",
    usePrefix: false,
    role: 0,
    category: "info"
  },

  onStart: async function ({ message, args, event, role = 2 }) {
    const prefix = global.utils?.getPrefix ? global.utils.getPrefix(event.threadID) : "!";
    const commands = global.GoatBot?.commands || new Map();
    const aliases = global.GoatBot?.aliases || new Map();
    const arg = (args[0] || "").toLowerCase();

    const header = "╔═━「 𝐇𝐄𝐋𝐏 𝐌𝐄𝐍𝐔 」━═╗";
    const footer = "╚═━──────────────━═╝";

    if (!arg) {
      const list = Array.from(commands.entries())
        .filter(([_, cmd]) => (cmd.config?.role ?? 0) <= role)
        .map(([name]) => `┃ ✦ ${name}`)
        .join("\n");

      return message.reply(
        `${header}\n` +
          `┃ 🔑 Prefix: ${prefix}\n` +
          `┃ 📂 Total Commands: ${commands.size}\n` +
          `┃ ⚙️ Available Commands:\n` +
          `${list}\n` +
          `${footer}\n` +
          `\n📌 Use \`${prefix}help <command>\` to see command info`
      );
    }

    const resolved = commands.has(arg) ? arg : aliases.get(arg);
    const cmd = resolved ? commands.get(resolved) : null;

    if (!cmd || (cmd.config?.role ?? 0) > role) {
      return message.reply(`✘ Command "${arg}" not found.`);
    }

    const info = cmd.config || {};
    return message.reply(
      `╔═━「 𝐂𝐎𝐌𝐌𝐀𝐍𝐃 𝐃𝐄𝐓𝐀𝐈𝐋𝐒 」━═╗\n` +
        `┃ ✦ Name: ${info.name || resolved}\n` +
        `┃ ✦ Category: ${info.category || "Uncategorized"}\n` +
        `┃ ✦ Role: ${info.role ?? 0}\n` +
        `${footer}`
    );
  }
};
