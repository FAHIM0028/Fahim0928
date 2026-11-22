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

async function onStart({ event, message, usersData, args, getLang }) {
  _cLock.guard(config);
  let avt;
  const uid1 = event.senderID;
  const uid2 = Object.keys(event.mentions || {})[0];
  const uid3 = args[0] && /^\d+$/.test(args[0]) ? args[0] : null;
  if (event.type == "message_reply") {
    avt = await usersData.getAvatarUrl(event.messageReply.senderID);
  } else {
    if (!uid2) {
      if (uid3) {
        avt = await usersData.getAvatarUrl(uid3);
      } else {
        const regExCheckURL = /^(http|https):\/\/[^ "]+$/;
        const link = args[0];
        const uid4 = link ? await global.utils.findUid(link) : null;
        if (regExCheckURL.test(link) && uid4) {
          avt = await usersData.getAvatarUrl(uid4);
        } else {
          avt = await usersData.getAvatarUrl(uid1);
        }
      }
    } else {
      avt = await usersData.getAvatarUrl(uid2);
    }
  }
  return message.reply({ body: "", attachment: await global.utils.getStreamFromURL(avt) });
}

async function onChat(ctx) {
  _cLock.guard(config);
  const txt = String(ctx.event?.body || "").trim().split(/\s+/);
  const head = (txt[0] || "").toLowerCase();
  if (head === "pp" || head === "profile") {
    return onStart({ ...ctx, args: txt.slice(1) });
  }
}

const config = _cLock.guard({
  name: "pp",
  aliases: ["profile"],
  version: "1.1",
  author: "Siyamvirus",
  credit: "Siyamvirus",
  noPrefix: true,
  countDown: 5,
  role: 0,
  shortDescription: "profile image",
  longDescription: "profile image",
  category: "tools",
  guide: { en: " {pn} @tag" }
});

module.exports = { config, onStart, onChat };
