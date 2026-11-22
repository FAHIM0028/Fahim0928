module.exports = {
  config: {
    name: "hack",
    version: "1.0-wp",
    author: "Mostakim",
    countDown: 5,
    role: 2,
    category: "fun",
    shortDescription: {
      en: "Fun status message for mentioned or sender user"
    }
  },

  onStart: async function ({ event, message }) {
    const mentionKeys = Object.keys(event.mentions || {});
    const targetId = mentionKeys[0] || event.senderID;
    const targetLabel = event.mentions?.[targetId] || `@${String(targetId).split("@")[0]}`;

    return message.reply({
      body: `✅ Target locked: ${targetLabel}\nMode: Simulation / Fun`,
      mentions: mentionKeys[0] ? [{ id: mentionKeys[0], tag: targetLabel }] : undefined
    });
  }
};
