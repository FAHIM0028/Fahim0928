const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module.exports = {
  config: {
    name: "adduser",
    version: "1.5-wp",
    author: "NTKhang",
    countDown: 5,
    role: 1,
    description: {
      en: "Add user to WhatsApp group by phone number"
    },
    category: "box chat",
    guide: {
      en: "{pn} [phoneNumber1] [phoneNumber2...]"
    }
  },

  onStart: async function ({ message, api, event, args }) {
    if (!event.isGroup) {
      return message.reply("This command only works in WhatsApp groups.");
    }
    if (!args.length) {
      return message.reply("Please provide phone number(s) with country code, e.g. !adduser 88017xxxxxxxx");
    }

    const success = [];
    const failed = [];

    for (const item of args) {
      const cleaned = String(item).replace(/[^0-9]/g, "");
      if (cleaned.length < 8) {
        failed.push(`${item}: Invalid number`);
        continue;
      }
      try {
        await api.addUserToGroup(cleaned, event.threadID);
        success.push(cleaned);
        await sleep(1000);
      } catch (err) {
        failed.push(`${cleaned}: ${err.message || "Failed to add"}`);
      }
    }

    let out = "";
    if (success.length) out += `Successfully added (${success.length}): ${success.join(", ")}\n`;
    if (failed.length) out += `Failed (${failed.length}):\n${failed.join("\n")}`;
    return message.reply(out.trim());
  }
};
