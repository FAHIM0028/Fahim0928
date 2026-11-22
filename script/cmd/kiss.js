const DIG = require("discord-image-generation");
const fs = require("fs-extra");
const path = require("path");

module.exports = {
	config: {
		name: "kiss",
		aliases: ["kiss"],
		version: "1.0",
		author: "NIB",
		countDown: 5,
		role: 2,
		shortDescription: "KISS",
		longDescription: "",
		category: "𝗙𝗨𝗡𝗡𝗬",
		guide: "{pn}",
		noPrefix: true
	},

	onStart: async function ({ api, message, event, args, usersData }) {
		let one, two;
		const mention = Object.keys(event.mentions || {});
		if (mention.length == 0) return message.reply("Please mention someone");
		else if (mention.length == 1) {
			one = event.senderID;
			two = mention[0];
		} else {
			one = mention[1];
			two = mention[0];
		}

		const fallbackAvatar = "https://i.imgur.com/8Km9tLL.png";
		const avatarURL1 = typeof usersData?.getAvatarUrl === "function"
			? (await usersData.getAvatarUrl(one)) || fallbackAvatar
			: fallbackAvatar;
		const avatarURL2 = typeof usersData?.getAvatarUrl === "function"
			? (await usersData.getAvatarUrl(two)) || fallbackAvatar
			: fallbackAvatar;

		const img = await new DIG.Kiss().getImage(avatarURL1, avatarURL2);
		const tmpDir = path.join(__dirname, "tmp");
		fs.ensureDirSync(tmpDir);
		const pathSave = path.join(tmpDir, `${String(one).replace(/[^a-zA-Z0-9_-]/g, "_")}_${String(two).replace(/[^a-zA-Z0-9_-]/g, "_")}kiss.png`);
		fs.writeFileSync(pathSave, Buffer.from(img));
		const content = "😘😘";
		message.reply(
			{
				body: `${content || "Bópppp 😵‍💫😵"}`,
				attachment: fs.createReadStream(pathSave)
			},
			() => {
				if (fs.existsSync(pathSave)) fs.unlinkSync(pathSave);
			}
		);
	}
};
