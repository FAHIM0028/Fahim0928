"use strict";

const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const crypto = require("crypto");

const ROOT_DIR = process.cwd();
const CACHE_DIR = path.join(ROOT_DIR, "cache");
const ADMIN_CONFIG_FILE = path.join(CACHE_DIR, "admin_config.json");
const GROUP_CTL_FILE = path.join(CACHE_DIR, "group_control.json");
const GROUP_PP_DIR = path.join(CACHE_DIR, "group_pp");

fs.ensureDirSync(CACHE_DIR);
fs.ensureDirSync(GROUP_PP_DIR);

const ADMIN_NUMBERS = ["01940984562", "8801940984562"];
const BOT_NUMBERS = ["01406281064", "8801406281064"];

const ppRestoreInFlight = new Set();
const nameRestoreInFlight = new Set();

function normalizeDigits(val = "") {
  let d = String(val || "").split("@")[0].split(":")[0].replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  return d;
}

function samePhoneNumber(a = "", b = "") {
  const da = normalizeDigits(a);
  const db = normalizeDigits(b);
  if (!da || !db) return false;
  if (da === db) return true;
  const sa = da.length > 10 ? da.slice(-10) : da;
  const sb = db.length > 10 ? db.slice(-10) : db;
  return sa.length === 10 && sa === sb;
}

function loadGroupControlState() {
  if (!fs.existsSync(GROUP_CTL_FILE)) {
    const init = { groups: {} };
    fs.writeJsonSync(GROUP_CTL_FILE, init, { spaces: 2 });
    return init;
  }
  const data = fs.readJsonSync(GROUP_CTL_FILE, { throws: false }) || {};
  return { groups: data.groups && typeof data.groups === "object" ? data.groups : {} };
}

function saveGroupControlState(state) {
  fs.writeJsonSync(GROUP_CTL_FILE, state, { spaces: 2 });
}

function getGroupCtlEntry(state, threadID) {
  const tid = String(threadID || "").trim();
  if (!state.groups[tid]) {
    state.groups[tid] = {
      lockedName: "",
      lockEnabled: false,
      lockedPpHash: "",
      lockedPpFile: "",
      lockedPpUrl: "",
      lastRestoredPpHash: "",
      lastRestoredName: "",
      sleepMode: false,
      nickname: "",
      memberNicknames: {}
    };
  }
  const e = state.groups[tid];
  if (!("lastRestoredPpHash" in e)) e.lastRestoredPpHash = "";
  if (!("lastRestoredName" in e)) e.lastRestoredName = "";
  return e;
}

function isGroupSleeping(threadID) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us")) return false;
  const state = loadGroupControlState();
  return Boolean(state.groups?.[tid]?.sleepMode);
}

function safeGroupFileTag(threadID) {
  return String(threadID || "").replace(/[^a-zA-Z0-9_-]/g, "_");
}

function bufferHash(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function getConfiguredAdminList() {
  let cfg = global?.GoatBot?.adminConfig || null;
  if (!cfg && fs.existsSync(ADMIN_CONFIG_FILE)) {
    cfg = fs.readJsonSync(ADMIN_CONFIG_FILE, { throws: false }) || null;
  }
  const extraNums = [
    ...(Array.isArray(cfg?.ownerNumbers) ? cfg.ownerNumbers : []),
    ...(Array.isArray(cfg?.adminNumbers) ? cfg.adminNumbers : [])
  ];
  const lids = Array.isArray(cfg?.adminLids)
    ? cfg.adminLids.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  return {
    adminNums: [...ADMIN_NUMBERS, ...extraNums],
    adminLids: new Set(lids)
  };
}

function isBotSelfActor(sock, actorJid = "", rawMsg = null) {
  if (rawMsg?.key?.fromMe) return true;

  const candidates = [
    actorJid,
    rawMsg?.key?.participant,
    rawMsg?.key?.participantAlt,
    rawMsg?.key?.remoteJidAlt,
    rawMsg?.participant,
    sock?.user?.id,
    sock?.user?.lid,
    global?.GoatBot?.botID
  ].filter(Boolean);

  for (const c of candidates) {
    for (const bn of BOT_NUMBERS) {
      if (samePhoneNumber(c, bn)) return true;
    }
  }

  const sockIds = [sock?.user?.id, sock?.user?.lid, global?.GoatBot?.botID]
    .map((x) => normalizeDigits(x))
    .filter(Boolean);
  const actorCores = [
    actorJid,
    rawMsg?.key?.participant,
    rawMsg?.key?.participantAlt,
    rawMsg?.key?.remoteJidAlt,
    rawMsg?.participant
  ]
    .map((x) => normalizeDigits(x))
    .filter(Boolean);

  return actorCores.some((ac) => sockIds.includes(ac));
}

async function isAdminActor(sock, threadID, actorJid = "", rawMsg = null, getUserRole = null) {
  if (rawMsg?.key?.fromMe) return true;
  if (typeof getUserRole === "function" && getUserRole(actorJid, rawMsg) >= 2) {
    return true;
  }

  const { adminNums, adminLids } = getConfiguredAdminList();
  const candidatesRaw = [
    String(actorJid || "").trim(),
    String(rawMsg?.key?.participant || "").trim(),
    String(rawMsg?.key?.participantAlt || "").trim(),
    String(rawMsg?.key?.remoteJidAlt || "").trim(),
    String(rawMsg?.participant || "").trim()
  ].filter(Boolean);

  if (candidatesRaw.some((id) => adminLids.has(id))) return true;

  for (const cand of candidatesRaw) {
    for (const admNum of adminNums) {
      if (samePhoneNumber(cand, admNum)) return true;
    }
  }

  if (sock && typeof sock.groupMetadata === "function" && String(threadID || "").endsWith("@g.us")) {
    const meta = await sock.groupMetadata(threadID).catch(() => null);
    const participants = Array.isArray(meta?.participants) ? meta.participants : [];
    for (const p of participants) {
      const pIds = [
        String(p?.id || "").trim(),
        String(p?.jid || "").trim(),
        String(p?.lid || "").trim(),
        String(p?.phoneNumber || "").trim()
      ].filter(Boolean);

      const matchesActor = pIds.some(
        (pid) =>
          candidatesRaw.includes(pid) ||
          candidatesRaw.some((c) => samePhoneNumber(c, pid))
      );

      if (matchesActor) {
        if (pIds.some((pid) => adminLids.has(pid))) return true;
        if (pIds.some((pid) => adminNums.some((an) => samePhoneNumber(pid, an)))) return true;
      }
    }
  }

  return false;
}

async function downloadBufferFromUrl(url) {
  if (!url) return null;
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 15000,
    maxRedirects: 5,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    }
  });
  const buf = Buffer.from(res.data);
  return buf.length > 50 ? buf : null;
}

async function fetchCurrentGroupPpInfo(sock, threadID) {
  if (!sock || typeof sock.profilePictureUrl !== "function") {
    return { url: "", buffer: null };
  }
  const url =
    (await sock.profilePictureUrl(threadID, "image").catch(() => null)) ||
    (await sock.profilePictureUrl(threadID).catch(() => null)) ||
    "";
  if (!url) return { url: "", buffer: null };
  const buf = await downloadBufferFromUrl(url).catch(() => null);
  return { url: String(url), buffer: buf };
}

async function saveLockedGroupPp(threadID, buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return "";
  const filePath = path.join(GROUP_PP_DIR, `${safeGroupFileTag(threadID)}.jpg`);
  await fs.writeFile(filePath, buf);
  return filePath;
}

function readLockedGroupPp(entry, threadID) {
  const candidate =
    entry?.lockedPpFile && fs.existsSync(entry.lockedPpFile)
      ? entry.lockedPpFile
      : path.join(GROUP_PP_DIR, `${safeGroupFileTag(threadID)}.jpg`);
  if (!fs.existsSync(candidate)) return null;
  const buf = fs.readFileSync(candidate);
  return Buffer.isBuffer(buf) && buf.length > 50 ? buf : null;
}

async function captureGroupLockState(sock, threadID, entry, updateName = true, updatePp = true) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us")) return;

  if (updateName && sock && typeof sock.groupMetadata === "function") {
    const meta = await sock.groupMetadata(tid).catch(() => null);
    const subj = String(meta?.subject || "").trim();
    if (subj) {
      entry.lockedName = subj;
      entry.lastRestoredName = "";
    }
  }

  if (updatePp && sock) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const ppInfo = await fetchCurrentGroupPpInfo(sock, tid);
      if (ppInfo.url) entry.lockedPpUrl = ppInfo.url;
      if (ppInfo.buffer) {
        entry.lockedPpFile = await saveLockedGroupPp(tid, ppInfo.buffer);
        entry.lockedPpHash = bufferHash(ppInfo.buffer);
        entry.lastRestoredPpHash = "";
        break;
      }
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}

async function syncGroupLockSnapshot(sock, threadID, updateName = true, updatePp = true) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us")) return;
  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled) return;
  await captureGroupLockState(sock, tid, entry, updateName, updatePp);
  saveGroupControlState(state);
}

async function restoreLockedName(sock, threadID) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us") || !sock || typeof sock.groupMetadata !== "function") return false;
  if (nameRestoreInFlight.has(tid)) return false;

  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled || !entry.lockedName) return false;

  nameRestoreInFlight.add(tid);
  try {
    const meta = await sock.groupMetadata(tid).catch(() => null);
    const currentSubject = String(meta?.subject || "").trim();
    if (!currentSubject || currentSubject === entry.lockedName) {
      entry.lastRestoredName = "";
      saveGroupControlState(state);
      return false;
    }

    if (currentSubject === entry.lastRestoredName) {
      return false;
    }

    entry.lastRestoredName = currentSubject;
    saveGroupControlState(state);

    if (typeof sock.groupUpdateSubject === "function") {
      await sock.groupUpdateSubject(tid, entry.lockedName);
      return true;
    }
    return false;
  } finally {
    nameRestoreInFlight.delete(tid);
  }
}

async function restoreLockedPp(sock, threadID) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us") || !sock || typeof sock.updateProfilePicture !== "function") return false;
  if (ppRestoreInFlight.has(tid)) return false;

  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled) return false;

  ppRestoreInFlight.add(tid);
  try {
    let lockedBuf = readLockedGroupPp(entry, tid);
    if (!lockedBuf && entry.lockedPpUrl) {
      lockedBuf = await downloadBufferFromUrl(entry.lockedPpUrl).catch(() => null);
      if (lockedBuf) {
        entry.lockedPpFile = await saveLockedGroupPp(tid, lockedBuf);
        entry.lockedPpHash = bufferHash(lockedBuf);
      }
    }
    if (!lockedBuf) return false;

    const lockedHash = entry.lockedPpHash || bufferHash(lockedBuf);
    const currentInfo = await fetchCurrentGroupPpInfo(sock, tid);
    const currentHash = currentInfo.buffer ? bufferHash(currentInfo.buffer) : "";

    if (currentHash && currentHash === lockedHash) {
      entry.lastRestoredPpHash = "";
      saveGroupControlState(state);
      return false;
    }

    if (currentHash && currentHash === entry.lastRestoredPpHash) {
      return false;
    }

    if (currentHash) {
      entry.lastRestoredPpHash = currentHash;
      saveGroupControlState(state);
    }

    await sock.updateProfilePicture(tid, lockedBuf);
    return true;
  } finally {
    ppRestoreInFlight.delete(tid);
  }
}

function detectStubKinds(rawMsg) {
  const stubMsg = rawMsg?.message || {};
  const stubType = Number(rawMsg?.messageStubType ?? -1);
  const isSubjectStub =
    stubType === 21 ||
    Boolean(stubMsg?.groupInviteMessage) ||
    Boolean(stubMsg?.protocolMessage && stubMsg.protocolMessage.type === 11);
  const isPhotoStub =
    stubType === 22 ||
    Boolean(stubMsg?.protocolMessage && stubMsg.protocolMessage.type === 12);

  return { isSubjectStub, isPhotoStub };
}

function attachGroupGuard({
  sock,
  api,
  usersData,
  extractDigits,
  getUserRole,
  onError
}) {
  const reportErr = (tag, err) => {
    if (typeof onError === "function") {
      onError(tag, err);
    } else {
      console.error(`[${tag}]`, err);
    }
  };

  sock.ev.on("groups.update", async (groupUpdates) => {
    if (!Array.isArray(groupUpdates)) return;
    for (const gUpd of groupUpdates) {
      try {
        const tid = String(gUpd?.id || "").trim();
        if (!tid.endsWith("@g.us")) continue;
        const state = loadGroupControlState();
        const entry = getGroupCtlEntry(state, tid);
        if (!entry.lockEnabled) continue;

        const subjectChanged = typeof gUpd?.subject === "string" && gUpd.subject.trim().length > 0;
        const ppChanged =
          "pictureUrl" in gUpd || "icon" in gUpd || "profilePictureUrl" in gUpd;

        if (!subjectChanged && !ppChanged) continue;

        const actorJid = String(gUpd?.author || gUpd?.participant || "").trim();
        if (isBotSelfActor(sock, actorJid, null)) continue;

        const admin = await isAdminActor(sock, tid, actorJid, null, getUserRole);
        if (admin) {
          if (subjectChanged) {
            entry.lockedName = gUpd.subject.trim();
            entry.lastRestoredName = "";
          }
          saveGroupControlState(state);
          await syncGroupLockSnapshot(sock, tid, subjectChanged, ppChanged);
          continue;
        }

        if (subjectChanged) await restoreLockedName(sock, tid);
        if (ppChanged) await restoreLockedPp(sock, tid);
      } catch (err) {
        reportErr("GROUPS_UPDATE", err);
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages }) => {
    if (!Array.isArray(messages)) return;
    for (const rawMsg of messages) {
      try {
        const tid = String(rawMsg?.key?.remoteJid || "").trim();
        if (!tid.endsWith("@g.us")) continue;
        const { isSubjectStub, isPhotoStub } = detectStubKinds(rawMsg);
        if (!isSubjectStub && !isPhotoStub) continue;

        const actorJid = String(rawMsg?.key?.participant || rawMsg?.participant || "").trim();
        if (isBotSelfActor(sock, actorJid, rawMsg)) continue;

        const state = loadGroupControlState();
        const entry = getGroupCtlEntry(state, tid);
        if (!entry.lockEnabled) continue;

        const admin = await isAdminActor(sock, tid, actorJid, rawMsg, getUserRole);
        if (admin) {
          await syncGroupLockSnapshot(sock, tid, isSubjectStub, isPhotoStub);
        } else {
          if (isSubjectStub) await restoreLockedName(sock, tid);
          if (isPhotoStub) await restoreLockedPp(sock, tid);
        }
      } catch (err) {
        reportErr("UPSERT_GROUP_STUB", err);
      }
    }
  });

  return {
    isGroupSleeping,
    async handleStubUpdate({ rawMsg, remoteJid, isGroup, role }) {
      if (!isGroup || !rawMsg?.key) return false;
      const { isSubjectStub, isPhotoStub } = detectStubKinds(rawMsg);
      if (!isSubjectStub && !isPhotoStub) return false;

      const actorJid = String(rawMsg.key.participant || rawMsg.participant || "").trim();
      if (isBotSelfActor(sock, actorJid, rawMsg)) return true;

      const state = loadGroupControlState();
      const entry = getGroupCtlEntry(state, remoteJid);
      if (entry.lockEnabled) {
        const admin =
          role >= 2 || (await isAdminActor(sock, remoteJid, actorJid, rawMsg, getUserRole));

        if (admin) {
          await syncGroupLockSnapshot(sock, remoteJid, isSubjectStub, isPhotoStub);
        } else {
          if (isSubjectStub) await restoreLockedName(sock, remoteJid);
          if (isPhotoStub) await restoreLockedPp(sock, remoteJid);
        }
      }
      return true;
    },
    async handleCommand({ body, remoteJid, isGroup, role, rawMsg }) {
      const actorJid = String(rawMsg?.key?.participant || rawMsg?.participant || "").trim();
      const allowed =
        role >= 2 ||
        isBotSelfActor(sock, actorJid, rawMsg) ||
        (await isAdminActor(sock, remoteJid, actorJid, rawMsg, getUserRole));
      if (!allowed) return false;

      const trimmed = String(body || "").trim();
      if (!trimmed) return false;

      const cleanText = trimmed.replace(/^\/+/, "").trim();
      const parts = cleanText.split(/\s+/).filter(Boolean);
      const cmd = (parts[0] || "").toLowerCase();

      if (!["set", "name", "setnic", "members", "alone", "slp", "slpoff"].includes(cmd)) {
        return false;
      }

      const reply = async (txt) => api.sendMessage(txt, remoteJid, rawMsg);

      if (!isGroup) {
        await reply("⚠️ এই কমান্ডটি শুধুমাত্র গ্রুপে কাজ করবে।");
        return true;
      }

      const state = loadGroupControlState();
      const entry = getGroupCtlEntry(state, remoteJid);

      if (cmd === "slp") {
        entry.sleepMode = true;
        saveGroupControlState(state);
        await reply("😴😴😴 gumai tahola boss");
        return true;
      }

      if (cmd === "slpoff") {
        entry.sleepMode = false;
        saveGroupControlState(state);
        await reply("👀👀 utci 👀");
        return true;
      }

      if (cmd === "alone") {
        const mode = (parts[1] || "").toLowerCase();
        if (mode === "off") {
          entry.lockEnabled = false;
          entry.lastRestoredPpHash = "";
          entry.lastRestoredName = "";
          saveGroupControlState(state);
          await reply("oky ..");
          return true;
        }
        entry.lockEnabled = true;
        entry.lastRestoredPpHash = "";
        entry.lastRestoredName = "";
        await captureGroupLockState(sock, remoteJid, entry, true, true);
        saveGroupControlState(state);
        await reply("Reconnecting......👀🚩");
        return true;
      }

      if (cmd === "set") {
        const newName = cleanText.slice(3).trim();
        if (!newName) {
          await reply("📌 ব্যবহার: set <গ্রুপের নতুন নাম>");
          return true;
        }
        entry.lockedName = newName;
        entry.lastRestoredName = "";
        saveGroupControlState(state);
        if (typeof sock.groupUpdateSubject === "function") {
          await sock.groupUpdateSubject(remoteJid, newName);
        }
        await reply(`✅ গ্রুপের নাম সেট করা হয়েছে: ${newName}`);
        return true;
      }

      if (cmd === "name") {
        const mode = (parts[1] || "").toLowerCase();
        if (mode === "on") {
          entry.lockEnabled = true;
          if (!entry.lockedName) {
            await captureGroupNameState(sock, remoteJid, entry);
          }
          saveGroupControlState(state);
          await reply(`🔒 গ্রুপ নেম লক ON করা হয়েছে!\n📌 লক নাম: ${entry.lockedName || "বর্তমান নাম"}`);
          return true;
        }
        if (mode === "off") {
          entry.lockEnabled = false;
          saveGroupControlState(state);
          await reply("oky ..");
          return true;
        }
        await reply("📌 ব্যবহার: name on অথবা name off");
        return true;
      }

      if (cmd === "setnic") {
        const nick = cleanText.slice(6).trim();
        if (!nick) {
          await reply("📌 ব্যবহার: setnic <নিকনেম>");
          return true;
        }
        entry.nickname = nick;
        entry.memberNicknames = entry.memberNicknames || {};
        let total = 0;
        if (typeof sock.groupMetadata === "function") {
          const meta = await sock.groupMetadata(remoteJid);
          const participants = Array.isArray(meta?.participants) ? meta.participants : [];
          total = participants.length;
          for (const p of participants) {
            const rawP = typeof p === "string" ? p : p?.id || p?.jid || p?.lid || "";
            const d = extractDigits(rawP);
            if (d) {
              entry.memberNicknames[d] = nick;
              await usersData.setName(d, nick).catch(() => {});
            }
          }
        }
        saveGroupControlState(state);
        if (typeof sock.updateProfileName === "function") {
          await sock.updateProfileName(nick).catch(() => {});
        }
        await reply(`✅ বক্সের ${total || "সব"} মেম্বারের জন্য নিকনেম সেট করা হয়েছে: ${nick}`);
        return true;
      }

      if (cmd === "members") {
        const sub = (parts[1] || "").toLowerCase();
        if (sub && sub !== "li" && sub !== "list") {
          await reply("📌 ব্যবহার: members li");
          return true;
        }
        const meta = await sock.groupMetadata(remoteJid);
        const participants = Array.isArray(meta?.participants) ? meta.participants : [];
        const adminCount = participants.filter((p) => Boolean(p?.admin)).length;
        const lines = [];
        for (let i = 0; i < participants.length; i++) {
          const p = participants[i];
          const rawP = typeof p === "string" ? p : p?.id || p?.jid || p?.lid || "";
          const d = extractDigits(rawP) || "Unknown";
          const savedName = d !== "Unknown" ? await usersData.getName(d).catch(() => "") : "";
          const nick = entry.memberNicknames?.[d] || entry.nickname || "";
          const disp = p?.name || p?.notify || (savedName && savedName !== d ? savedName : "") || d;
          const roleTag = p?.admin === "superadmin" ? "Owner" : p?.admin ? "Admin" : "Member";
          lines.push(`${i + 1}. ${disp} (${d}) [${roleTag}]${nick ? ` • Nic: ${nick}` : ""}`);
        }
        await reply(
          `👥 *Group Members Info*\n` +
            `📌 Group: ${meta?.subject || remoteJid}\n` +
            `👤 Total: ${participants.length} | 🛡️ Admins: ${adminCount}\n` +
            `────────────────────\n` +
            (lines.length ? lines.join("\n") : "কোনো মেম্বার পাওয়া যায়নি।")
        );
        return true;
      }

      return false;
    }
  };
}

module.exports = {
  config: {
    name: "groupguard",
    author: "Siyamvirus",
    credit: "Siyamvirus"
  },
  attachGroupGuard,
  isGroupSleeping
};
