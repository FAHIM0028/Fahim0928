const stateStore = new Map();

module.exports = {
  config: {
    name: "autosetname",
    version: "1.3-wp",
    author: "NTKhang",
    countDown: 5,
    role: 1,
    description: {
      en: "Save or view auto nickname config for group (WhatsApp does not support custom per-user nicknames)"
    },
    category: "box chat",
    guide: {
      en: "{pn} set <text> | {pn} view | {pn} on | {pn} off"
    }
  },

  onStart: async function ({ message, event, args }) {
    const current = stateStore.get(event.threadID) || { enabled: false, format: "" };
    const action = (args[0] || "").toLowerCase();

    if (action === "set" || action === "add" || action === "config") {
      if (args.length < 2) return message.reply("Please enter nickname text.");
      current.format = args.slice(1).join(" ");
      stateStore.set(event.threadID, current);
      return message.reply("Configuration saved.");
    }

    if (action === "view" || action === "info") {
      return message.reply(
        current.format
          ? `Current config (${current.enabled ? "ON" : "OFF"}): ${current.format}`
          : "No config set yet."
      );
    }

    if (action === "on" || action === "off") {
      current.enabled = action === "on";
      stateStore.set(event.threadID, current);
      return message.reply(current.enabled ? "AutoSetName turned ON." : "AutoSetName turned OFF.");
    }

    return message.reply("Use: set <text>, view, on, or off");
  }
};
