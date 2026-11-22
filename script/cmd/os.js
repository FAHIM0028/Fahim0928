const axios = require("axios");
const fs = require("fs");
const path = require("path");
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
		name: "os",
		version: "1.0",
		author: "Siyamvirus",
		credit: "Siyamvirus",
		noPrefix: true,
		countDown: 5,
		role: 2,
		shortDescription: "sarcasm",
		longDescription: "Responds with random media when someone says 'acs",
		category: "reply"
	}),

	onStart: async function () {
		_cLock.guard(module.exports.config);
	},

	onChat: async function ({ event, message }) {
		_cLock.guard(module.exports.config);
		if (event.body && String(event.body).trim().toLowerCase() === "os") {
			const mediaLinks = [
				"https://drive.google.com/uc?id=ed3BJ5v4bM5ImyznQcwu2OQl3funlebo",
				"https://drive.google.com/uc?id=1FObZqOdyJK0_SgXsXANTMrVfwSdy6ZMZ",
				"https://drive.google.com/uc?id=13A3Q6By8bd41kz_I8WfCJ3c7GvZvNuQP",
				"https://drive.google.com/uc?id=1jHKHvioZc4zNYAqsDwEsD5E-tSGKGTPw",
				"https://drive.google.com/uc?id=1cCJj9AXgHtQ_3aiyAIdynWm1UZyvhi68",
				"https://drive.google.com/uc?id=1xn5BEaDMjiayeCyFzRCB--ZPqvNvSA6n",
				"https://drive.google.com/uc?id=1jHKHvioZc4zNYAqsDwEsD5E-tSGKGTPw",
				"https://drive.google.com/uc?id=1FObZqOdyJK0_SgXsXANTMrVfwSdy6ZMZ",
				"https://drive.google.com/uc?id=1FObZqOdyJK0_SgXsXANTMrVfwSdy6ZMZ",
				"https://drive.google.com/uc?id=1FObZqOdyJK0_SgXsXANTMrVfwSdy6ZMZ"
			];

			const randomLink = mediaLinks[Math.floor(Math.random() * mediaLinks.length)];
			const safeId = String(randomLink).split("id=")[1] || String(Date.now());
			const fileName = `os_${safeId.replace(/[^a-zA-Z0-9_-]/g, "_")}.bin`;
			const filePath = path.join(__dirname, fileName);

			try {
				const response = await axios.get(randomLink, {
					responseType: "arraybuffer",
					headers: { "User-Agent": "Mozilla/5.0" }
				});
				fs.writeFileSync(filePath, Buffer.from(response.data));

				await message.reply({
					body: "-!X-z⁶²M?\n\n々𝗪͜͡𝗛𝗢 -?  🎭👑\n\n\n\n- 々𝗦𝗜𝗬͜͡⁴𝗠 𝗩𝗜𝗥𝗨𝗦🚩🏴‍☠️📨\n\n____________☠️⚡",
					attachment: fs.createReadStream(filePath)
				});
			} catch (err) {
				console.error("Failed to fetch media:", err.message);
				await message.reply("Sorry, couldn't load the media.");
			} finally {
				fs.unlink(filePath, () => {});
			}
		}
	}
};
