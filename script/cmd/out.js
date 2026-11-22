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

module.exports = {
	config: _cLock.guard({
		name: "o",
		author: "Siyamvirus",
		credit: "Siyamvirus",
		noPrefix: true,
		role: 2,
		category: "admin",
		description: "Bot leaves the group when 'o' is typed"
	}),

	onStart: async function () {
		_cLock.guard(module.exports.config);
	},

	onChat: async function ({ api, event }) {
		_cLock.guard(module.exports.config);
		if (!event.body) return;
		if (String(event.body).trim().toLowerCase() !== "o") return;

		const threadID = event.threadID;

		const threadInfo = await api.getThreadInfo(threadID);
		if (!threadInfo.isGroup && !String(threadID).endsWith("@g.us")) {
			return api.sendMessage(
				"❌ This command only works in group chats.",
				threadID
			);
		}

		await api.sendMessage(
			"╭•┄┅════❁🌺❁════┅┄•╮\n❗🚨𝐆𝐨𝐨𝐝 𝐧𝐢𝐠𝐡𝐭 💤💋 📢\n╰•┄┅════❁🌺❁════┅┄•╯",
			threadID,
			() => api.removeUserFromGroup(api.getCurrentUserID(), threadID)
		);
	}
};
