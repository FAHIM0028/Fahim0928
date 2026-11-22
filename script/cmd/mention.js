module.exports = {
  config: {
    name: "mentionreply",
    version: "1.4.0",
    permission: 0,
    credits: "siyam",
    description: "Auto reply when specific users are mentioned",
    prefix: false,
    noPrefix: true,
    category: "auto",
    usages: "",
    cooldowns: 3
  },

  onStart: async function () {
    // Required for proper installation
  },

  onChat: async function ({ api, event }) {
    const targetUIDs = ["8801940984562", "01940984562"];

    // ✨ Replies in italic small-caps bold style
    const replies = [
      "____👀😌\n\nসিয়াম বস এখন বিজি আছে যা বলার আমাকে বল বস অনেক বিজি______\n\n🏴‍☠️⚡",
      "╭────────────◊\n বস কই তুমি দেখো তোমাকে এক বলদা মেনশন করে 😌❤️‍🩹\n╰─────────",
      "এতবার মেনশন না দিয়ে বসের ইনবক্সে সরাসরি চলে যাও আর মেয়ে হলে ইগনোর থাকো😌⚡❤️‍🩹",
      "╭────────────◊\n বস কই তুমি দেখো তোমাকে এক বলদা মেনশন করে 😌❤️‍🩹\n╰─────────🚩🕸️",
      "🕸️👾\n\nমেনশন দিশ না সিয়াম বস আমার সাথে বিজি আছে অনেক!!❤️‍🩹😌👀 বারবার মেনশন দিস কেন বস এখন তোকে রিপ্লাই দিবে না বস এখন আমাকে নিয়ে চিপায় বিজি\n⚡🚩",
      "🕸️👀যেকোনো প্রয়োজনে আমার বস সিয়ামকে নক দিন বসের আইডি লিংক নিচে দেওয়া আছে\n\n⚠️👑 [https://www.facebook.com/profile.php?id=100000259245536]🕸️🚩"
    ];

    if (!event.mentions || Object.keys(event.mentions).length === 0) return;

    const mentionedKeys = Object.keys(event.mentions);
    const normalizedTargets = targetUIDs.map((item) => {
      const digits = String(item).split("@")[0].split(":")[0].replace(/\D/g, "");
      return digits.startsWith("0") && digits.length === 11 ? `88${digits}` : digits;
    });

    const isMatched = mentionedKeys.some((jid) => {
      const rawId = String(jid).split("@")[0].split(":")[0];
      const cleanDigits = rawId.replace(/\D/g, "");
      const normId = cleanDigits.startsWith("0") && cleanDigits.length === 11 ? `88${cleanDigits}` : cleanDigits;
      return normalizedTargets.includes(normId);
    });

    if (isMatched) {
      const randomReply = replies[Math.floor(Math.random() * replies.length)];
      return api.sendMessage(randomReply, event.threadID, event.messageID);
    }
  }
};
