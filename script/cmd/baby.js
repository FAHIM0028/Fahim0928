const axios = require("axios");

const baseApiUrl = async () => "https://api.noobs-api.rf.gd/dipto";

module.exports = {
  config: {
    name: "bby",
    aliases: ["baby", "bbe", "babe"],
    version: "6.9.0-wp",
    author: "dipto",
    countDown: 0,
    role: 0,
    description: "better then all sim simi",
    category: "chat"
  },

  onStart: async function ({ api, event, args, usersData }) {
    const link = `${await baseApiUrl()}/baby`;
    const dipto = args.join(" ").toLowerCase();
    const uid = event.senderID;

    try {
      if (!args[0]) {
        const ran = ["Bolo baby", "hum", "type help baby", "type !baby hi"];
        return api.sendMessage(
          ran[Math.floor(Math.random() * ran.length)],
          event.threadID,
          event.messageID
        );
      }

      if (args[0] === "remove") {
        const fina = dipto.replace("remove ", "");
        const dat = (await axios.get(`${link}?remove=${encodeURIComponent(fina)}&senderID=${encodeURIComponent(uid)}`)).data.message;
        return api.sendMessage(String(dat || "Done"), event.threadID, event.messageID);
      }

      if (args[0] === "rm" && dipto.includes("-")) {
        const [fi, f] = dipto.replace("rm ", "").split(" - ");
        const da = (await axios.get(`${link}?remove=${encodeURIComponent(fi)}&index=${encodeURIComponent(f)}`)).data.message;
        return api.sendMessage(String(da || "Done"), event.threadID, event.messageID);
      }

      if (args[0] === "list") {
        if (args[1] === "all") {
          const data = (await axios.get(`${link}?list=all`)).data;
          const teachers = await Promise.all(
            (data.teacher?.teacherList || []).map(async (item) => {
              const number = Object.keys(item)[0];
              const value = item[number];
              const name = (await usersData.get(number)).name;
              return { name, value };
            })
          );
          teachers.sort((a, b) => b.value - a.value);
          const output = teachers.map((t, i) => `${i + 1}/ ${t.name}: ${t.value}`).join("\n");
          return api.sendMessage(
            `Total Teach = ${data.length || 0}\n👑 | List of Teachers of baby\n${output}`,
            event.threadID,
            event.messageID
          );
        }
        const d = (await axios.get(`${link}?list=all`)).data.length || 0;
        return api.sendMessage(`Total Teach = ${d}`, event.threadID, event.messageID);
      }

      if (args[0] === "msg") {
        const fuk = dipto.replace("msg ", "");
        const d = (await axios.get(`${link}?list=${encodeURIComponent(fuk)}`)).data.data;
        return api.sendMessage(`Message ${fuk} = ${d}`, event.threadID, event.messageID);
      }

      if (args[0] === "edit") {
        const replacement = dipto.split(" - ")[1] || "";
        if (replacement.length < 2) {
          return api.sendMessage("❌ | Invalid format! Use edit [YourMessage] - [NewReply]", event.threadID, event.messageID);
        }
        const dA = (await axios.get(`${link}?edit=${encodeURIComponent(args[1] || "")}&replace=${encodeURIComponent(replacement)}&senderID=${encodeURIComponent(uid)}`)).data.message;
        return api.sendMessage(`changed ${dA}`, event.threadID, event.messageID);
      }

      if (args[0] === "teach" && args[1] !== "amar" && args[1] !== "react") {
        const [comd, command] = dipto.split(" - ");
        const final = (comd || "").replace("teach ", "");
        if (!command || command.length < 2) {
          return api.sendMessage("❌ | Invalid format!", event.threadID, event.messageID);
        }
        const re = await axios.get(`${link}?teach=${encodeURIComponent(final)}&reply=${encodeURIComponent(command)}&senderID=${encodeURIComponent(uid)}`);
        const tex = re.data.message;
        const teacher = (await usersData.get(re.data.teacher)).name;
        return api.sendMessage(
          `✅ Replies added ${tex}\nTeacher: ${teacher}\nTeachs: ${re.data.teachs}`,
          event.threadID,
          event.messageID
        );
      }

      if (args[0] === "teach" && args[1] === "amar") {
        const [comd, command] = dipto.split(" - ");
        const final = (comd || "").replace("teach ", "");
        if (!command || command.length < 2) {
          return api.sendMessage("❌ | Invalid format!", event.threadID, event.messageID);
        }
        const tex = (await axios.get(`${link}?teach=${encodeURIComponent(final)}&senderID=${encodeURIComponent(uid)}&reply=${encodeURIComponent(command)}&key=intro`)).data.message;
        return api.sendMessage(`✅ Replies added ${tex}`, event.threadID, event.messageID);
      }

      if (args[0] === "teach" && args[1] === "react") {
        const [comd, command] = dipto.split(" - ");
        const final = (comd || "").replace("teach react ", "");
        if (!command || command.length < 2) {
          return api.sendMessage("❌ | Invalid format!", event.threadID, event.messageID);
        }
        const tex = (await axios.get(`${link}?teach=${encodeURIComponent(final)}&react=${encodeURIComponent(command)}`)).data.message;
        return api.sendMessage(`✅ Replies added ${tex}`, event.threadID, event.messageID);
      }

      const d = (await axios.get(`${link}?text=${encodeURIComponent(dipto)}&senderID=${encodeURIComponent(uid)}&font=1`)).data.reply;
      return api.sendMessage(String(d || "..."), event.threadID, (error, info) => {
        if (info?.messageID && global.GoatBot?.onReply) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: "bby",
            type: "reply",
            messageID: info.messageID,
            author: event.senderID
          });
        }
      }, event.messageID);
    } catch (e) {
      return api.sendMessage(`Error: ${e.message}`, event.threadID, event.messageID);
    }
  },

  onReply: async ({ api, event }) => {
    try {
      const text = (event.body || "").toLowerCase().trim();
      if (!text) return;
      const a = (
        await axios.get(
          `${await baseApiUrl()}/baby?text=${encodeURIComponent(text)}&senderID=${encodeURIComponent(event.senderID)}&font=1`
        )
      ).data.reply;

      return api.sendMessage(String(a || "..."), event.threadID, (error, info) => {
        if (info?.messageID && global.GoatBot?.onReply) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: "bby",
            type: "reply",
            messageID: info.messageID,
            author: event.senderID
          });
        }
      }, event.messageID);
    } catch (err) {
      return api.sendMessage(`Error: ${err.message}`, event.threadID, event.messageID);
    }
  },

  onChat: async ({ api, event }) => {
    try {
      const body = (event.body || "").toLowerCase().trim();
      const triggers = ["5hqvi4us", "xan", "bot", "siyam", "milon"];
      if (!triggers.some((t) => body.startsWith(t))) return;

      const arr = body.replace(/^\S+\s*/, "").trim();
      if (!arr) {
        const randomReplies = [
          "বাংলা হিসাব অনুযায়ী - সিয়াম বস এখন অনেক বিজি 😻💚\n- কি খবর তোর বল !",
          "╭•┄┅════❁🌺❁════┅┄•╮\n⸙//সিয়াম বসের নেতৃত্বে আমি আজ ও সিঙ্গেল___🐸😑\n╰•┄┅════❁🌺❁════┅┄•╯"
        ];
        const chosen = randomReplies[Math.floor(Math.random() * randomReplies.length)];
        return api.sendMessage(chosen, event.threadID, (error, info) => {
          if (info?.messageID && global.GoatBot?.onReply) {
            global.GoatBot.onReply.set(info.messageID, {
              commandName: "bby",
              type: "reply",
              messageID: info.messageID,
              author: event.senderID
            });
          }
        }, event.messageID);
      }

      const a = (
        await axios.get(
          `${await baseApiUrl()}/baby?text=${encodeURIComponent(arr)}&senderID=${encodeURIComponent(event.senderID)}&font=1`
        )
      ).data.reply;

      return api.sendMessage(String(a || "..."), event.threadID, (error, info) => {
        if (info?.messageID && global.GoatBot?.onReply) {
          global.GoatBot.onReply.set(info.messageID, {
            commandName: "bby",
            type: "reply",
            messageID: info.messageID,
            author: event.senderID
          });
        }
      }, event.messageID);
    } catch (err) {
      return api.sendMessage(`Error: ${err.message}`, event.threadID, event.messageID);
    }
  }
};
