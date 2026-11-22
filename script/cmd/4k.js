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

const baseApiUrl = async () => {
  const base = await axios.get(
    `https://raw.githubusercontent.com/Blankid018/D1PT0/main/baseApiUrl.json`
  );
  return base.data.mostakim;
};

module.exports.config = _cLock.guard({
  name: "4k",
  aliases: ["4k", "remini"],
  category: "enhanced",
  author: "Siyamvirus",
  credit: "Siyamvirus",
  noPrefix: true
});

module.exports.onStart = async ({ api, event, args }) => {
  _cLock.guard(module.exports.config);
  try {
    const replyAtt =
      event.messageReply?.attachments?.[0] ||
      event.messageReply?.message?.imageMessage ||
      event.attachments?.[0] ||
      event.message?.imageMessage;

    if (!replyAtt) {
      return api.sendMessage("𝐏𝐥𝐞𝐚𝐬𝐞 𝐫𝐞𝐩𝐥𝐲 𝐭𝐨 𝐚𝐧 𝐢𝐦𝐚𝐠𝐞 𝐰𝐢𝐭𝐡 𝐭𝐡𝐞 𝐜𝐨𝐦𝐦𝐚𝐧𝐝.", event.threadID, event.messageID);
    }

    const Romim = replyAtt.url || replyAtt.buffer || replyAtt;

    const apiUrl = `${await baseApiUrl()}/remini?input=${encodeURIComponent(Romim)}`;

    const imageStream = await axios.get(apiUrl, {
      responseType: "arraybuffer"
    });

    return api.sendMessage({
      body: "𝐇𝐞𝐫𝐞 𝐢𝐬 𝐲𝐨𝐮𝐫 𝐞𝐧𝐡𝐚𝐧𝐜𝐞𝐝 𝐩𝐡𝐨𝐭𝐨",
      attachment: Buffer.from(imageStream.data)
    }, event.threadID, event.messageID);
  } catch (e) {
    return api.sendMessage(`Error: ${e.message}`, event.threadID, event.messageID);
  }
};

module.exports.onChat = async (ctx) => {
  const txt = String(ctx.event?.body || "").trim().toLowerCase();
  if (txt === "4k" || txt === "remini") {
    return module.exports.onStart(ctx);
  }
};
