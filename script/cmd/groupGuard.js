"use strict";

const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const crypto = require("crypto");

const ROOT_DIR = process.cwd();
const CACHE_DIR = path.join(ROOT_DIR, "cache");
const GROUP_CTL_FILE = path.join(CACHE_DIR, "group_control.json");
const GROUP_PP_DIR = path.join(CACHE_DIR, "group_pp");

fs.ensureDirSync(CACHE_DIR);
fs.ensureDirSync(GROUP_PP_DIR);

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
      sleepMode: false,
      nickname: "",
      memberNicknames: {},
      lastEnforceAt: 0,
      lastPpEnforceAt: 0
    };
  }
  return state.groups[tid];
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

async function downloadBufferFromUrl(url) {
  if (!url) return null;
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 20000,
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
    const meta = await sock.groupMetadata(tid);
    const subj = String(meta?.subject || "").trim();
    if (subj) entry.lockedName = subj;
  }

  if (updatePp && sock) {
    const ppInfo = await fetchCurrentGroupPpInfo(sock, tid);
    if (ppInfo.url) entry.lockedPpUrl = ppInfo.url;
    if (ppInfo.buffer) {
      entry.lockedPpFile = await saveLockedGroupPp(tid, ppInfo.buffer);
      entry.lockedPpHash = bufferHash(ppInfo.buffer);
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

async function enforceLockedGroupName(sock, threadID, force = false) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us") || !sock || typeof sock.groupMetadata !== "function") return false;
  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled || !entry.lockedName) return false;

  const now = Date.now();
  if (!force && now - (entry.lastEnforceAt || 0) < 2500) return false;

  const meta = await sock.groupMetadata(tid);
  const currentSubject = String(meta?.subject || "").trim();
  if (currentSubject && currentSubject !== entry.lockedName) {
    entry.lastEnforceAt = now;
    saveGroupControlState(state);
    if (typeof sock.groupUpdateSubject === "function") {
      await sock.groupUpdateSubject(tid, entry.lockedName);
      return true;
    }
  }
  return false;
}

async function enforceLockedGroupPp(sock, threadID, force = false) {
  const tid = String(threadID || "").trim();
  if (!tid.endsWith("@g.us") || !sock || typeof sock.updateProfilePicture !== "function") return false;
  const state = loadGroupControlState();
  const entry = getGroupCtlEntry(state, tid);
  if (!entry.lockEnabled) return false;

  const now = Date.now();
  const cooldown = force ? 6000 : 10000;
  if (now - (entry.lastPpEnforceAt || 0) < cooldown) return false;

  let lockedBuf = readLockedGroupPp(entry, tid);
  if (!lockedBuf && entry.lockedPpUrl) {
    lockedBuf = await downloadBufferFromUrl(entry.lockedPpUrl).catch(() => null);
    if (lockedBuf) {
      entry.lockedPpFile = await saveLockedGroupPp(tid, lockedBuf);
      entry.lockedPpHash = bufferHash(lockedBuf);
      saveGroupControlState(state);
    }
  }
  if (!lockedBuf) return false;

  const currentInfo = await fetchCurrentGroupPpInfo(sock, tid);
  const targetHash = entry.lockedPpHash || bufferHash(lockedBuf);
  const currentHash = currentInfo.buffer ? bufferHash(currentInfo.buffer) : "";

  const alreadyMatchesHash = Boolean(currentHash && currentHash === targetHash);
  const alreadyMatchesUrl = Boolean(
    !currentHash && entry.lockedPpUrl && currentInfo.url && entry.lockedPpUrl === currentInfo.url
  );
  if (alreadyMatchesHash || alreadyMatchesUrl) return false;

  entry.lastPpEnforceAt = now;
  saveGroupControlState(state);
  await sock.updateProfilePicture(tid, lockedBuf);
  return true;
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

  if (global.__SIYAM_GROUP_CTL_WATCHER__) {
    clearInterval(global.__SIYAM_GROUP_CTL_WATCHER__);
  }
  global.__SIYAM_GROUP_CTL_WATCHER__ = setInterval(async () => {
    try {
      const state = loadGroupControlState();
      for (const [tid, g] of Object.entries(state.groups)) {
        if (!tid.endsWith("@g.us") || !g?.lockEnabled) continue;
        await enforceLockedGroupName(sock, tid, false);
        await enforceLockedGroupPp(sock, tid, false);
      }
    } catch (err) {
      reportErr("GROUP_WATCHER", err);
    }
  }, 6000);

  sock.ev.on("groups.update", async (groupUpdates) => {
    if (!Array.isArray(groupUpdates)) return;
    for (const gUpd of groupUpdates) {
      try {
        const tid = String(gUpd?.id || "").trim();
        if (!tid.endsWith("@g.us")) continue;
        const state = loadGroupControlState();
        const entry = getGroupCtlEntry(state, tid);
        if (!entry.lockEnabled) continue;

        const actorJid = String(gUpd?.author || gUpd?.participant || "").trim();
        const actorRole = actorJid ? getUserRole(actorJid, { key: { participant: actorJid } }) : 0;
        const subjectChanged = typeof gUpd?.subject === "string" && gUpd.subject.trim().length > 0;
        const ppChanged =
          "pictureUrl" in gUpd || "icon" in gUpd || "profilePictureUrl" in gUpd;

        if (actorRole >= 2) {
          if (subjectChanged) {
            entry.lockedName = gUpd.subject.trim();
            entry.lastEnforceAt = Date.now() + 2500;
          }
          await syncGroupLockSnapshot(sock, tid, subjectChanged, ppChanged);
          if (ppChanged) entry.lastPpEnforceAt = Date.now() + 4000;
          saveGroupControlState(state);
        } else {
          if (subjectChanged) await enforceLockedGroupName(sock, tid, true);
          if (ppChanged) await enforceLockedGroupPp(sock, tid, true);
        }
      } catch (err) {
        reportErr("GROUPS_UPDATE", err);
      }
    }
  });

  return {
    isGroupSleeping,
    async handleStubUpdate({ rawMsg, remoteJid, isGroup, role }) {
      if (!isGroup || !rawMsg?.key) return false;
      const stubMsg = rawMsg.message || {};
      const isSubjectStub =
        Boolean(stubMsg?.groupInviteMessage) ||
        Boolean(stubMsg?.protocolMessage && stubMsg.protocolMessage.type === 11);
      const isPhotoStub =
        Boolean(stubMsg?.protocolMessage && stubMsg.protocolMessage.type === 12);

      if (!isSubjectStub && !isPhotoStub) return false;

      const state = loadGroupControlState();
      const entry = getGroupCtlEntry(state, remoteJid);
      if (entry.lockEnabled) {
        if (role >= 2) {
          await syncGroupLockSnapshot(sock, remoteJid, isSubjectStub, isPhotoStub);
        } else {
          if (isSubjectStub) await enforceLockedGroupName(sock, remoteJid, true);
          if (isPhotoStub) await enforceLockedGroupPp(sock, remoteJid, true);
        }
      }
      return true;
    },
    async handleCommand({ body, remoteJid, isGroup, role, rawMsg }) {
      if (role < 2) return false;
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
          saveGroupControlState(state);
          await reply("🔓 গ্রুপ লক OFF করা হয়েছে।");
          return true;
        }
        entry.lockEnabled = true;
        await captureGroupLockState(sock, remoteJid, entry, true, true);
        entry.lastEnforceAt = Date.now() + 2500;
        entry.lastPpEnforceAt = Date.now() + 4000;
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
        entry.lastEnforceAt = Date.now() + 3000;
        entry.lastPpEnforceAt = Date.now() + 4000;
        await captureGroupLockState(sock, remoteJid, entry, false, true);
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
          await captureGroupLockState(sock, remoteJid, entry, !entry.lockedName, true);
          entry.lastEnforceAt = Date.now() + 2500;
          entry.lastPpEnforceAt = Date.now() + 4000;
          saveGroupControlState(state);
          await reply(`🔒 গ্রুপ নেম লক ON করা হয়েছে!\n📌 লক নাম: ${entry.lockedName || "বর্তমান নাম"}`);
          return true;
        }
        if (mode === "off") {
          entry.lockEnabled = false;
          saveGroupControlState(state);
          await reply("🔓 গ্রুপ নেম লক OFF করা হয়েছে।");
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
  attachGroupGuard,
  isGroupSleeping
};
