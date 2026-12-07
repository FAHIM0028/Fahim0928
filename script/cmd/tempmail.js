"use strict";

const fs = require("fs");
const path = require("path");
const axios = require("axios");

const FOOTER =
  `Copyright © 2021 -Virus area.All rights reserved\n` +
  `༊࿐•—»🍭𝐂𝐄𝐎⸙𝐒𝐄𝐘𝐀𝐌𓆪彡🌈«—\n` +
  `   Enjoy 👀💤`;

const CACHE_DIR = path.join(process.cwd(), "cache");
const SESSION_FILE = path.join(CACHE_DIR, "tempmail_sessions.json");

if (!fs.existsSync(CACHE_DIR)) {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  } catch (_) {}
}

const activeModes = new Map();
const userMailboxes = new Map();
const watcherMeta = new Map();

// প্রসেস-লেভেল ডুপ্লিকেট গার্ড (একই কোড/মেসেজ যাতে ২ বার না যায়)
const recentSentFingerprints = new Map();

const MAIL_TM_BASE = "https://api.mail.tm";
const GUERRILLA_BASE = "https://api.guerrillamail.com/ajax.php";
const SECMAIL_BASE = "https://www.1secmail.com/api/v1/";

const FIRST_NAMES = [
  "tanvir", "rafiq", "mehedi", "sakib", "naim", "farhan",
  "sabbir", "arafat", "touhid", "shakil", "mahmud", "ashraful",
  "ripon", "sumon", "kamrul", "hasan", "tareq", "imran"
];

const LAST_NAMES = [
  "hasan", "ahmed", "islam", "rahman", "hossain", "khan",
  "chowdhury", "mia", "karim", "alam", "uddin", "sikder"
];

function loadStore() {
  try {
    if (!fs.existsSync(SESSION_FILE)) {
      return { users: {}, boxesByEmail: {}, sentKeys: [] };
    }
    const raw = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
    return {
      users: raw?.users && typeof raw.users === "object" ? raw.users : {},
      boxesByEmail:
        raw?.boxesByEmail && typeof raw.boxesByEmail === "object" ? raw.boxesByEmail : {},
      sentKeys: Array.isArray(raw?.sentKeys) ? raw.sentKeys : []
    };
  } catch (_) {
    return { users: {}, boxesByEmail: {}, sentKeys: [] };
  }
}

function saveStore(store) {
  try {
    const trimmedBoxes = {};
    const entries = Object.entries(store.boxesByEmail || {});
    for (const [k, v] of entries.slice(-40)) {
      trimmedBoxes[k] = {
        provider: v.provider,
        address: v.address,
        token: v.token || null,
        login: v.login || null,
        domain: v.domain || null,
        accountId: v.accountId || null,
        seenIds: Array.isArray(v.seenIds) ? v.seenIds.slice(-100) : [],
        messages: Array.isArray(v.messages) ? v.messages.slice(-25) : [],
        updatedAt: Date.now()
      };
    }

    const payload = {
      users: store.users || {},
      boxesByEmail: trimmedBoxes,
      sentKeys: Array.isArray(store.sentKeys) ? store.sentKeys.slice(-300) : []
    };

    fs.writeFileSync(SESSION_FILE, JSON.stringify(payload, null, 2), "utf8");
  } catch (_) {}
}

function persistBoxState(senderID, box) {
  const emailKey = String(box.address || "").toLowerCase();
  const store = loadStore();

  const existingBox = store.boxesByEmail[emailKey] || {};
  const mergedMessages = mergeMessages(existingBox.messages || [], box.messages || []);
  const mergedSeen = Array.from(
    new Set([...(existingBox.seenIds || []), ...Array.from(box.seenIds || [])])
  );

  box.messages = mergedMessages;
  box.seenIds = new Set(mergedSeen);

  const boxRecord = {
    provider: box.provider,
    address: box.address,
    token: box.token || existingBox.token || null,
    login: box.login || existingBox.login || null,
    domain: box.domain || existingBox.domain || null,
    accountId: box.accountId || existingBox.accountId || null,
    seenIds: mergedSeen,
    messages: mergedMessages,
    updatedAt: Date.now()
  };

  store.boxesByEmail[emailKey] = boxRecord;
  if (senderID) {
    store.users[senderID] = boxRecord;
  }

  saveStore(store);
}

function removeUserSession(senderID) {
  const store = loadStore();
  if (senderID && store.users[senderID]) {
    delete store.users[senderID];
  }
  saveStore(store);
}

function hasAlreadySent(fingerprint) {
  const now = Date.now();
  const memTime = recentSentFingerprints.get(fingerprint);
  if (memTime && now - memTime < 120000) {
    return true;
  }

  const store = loadStore();
  if (Array.isArray(store.sentKeys) && store.sentKeys.includes(fingerprint)) {
    recentSentFingerprints.set(fingerprint, now);
    return true;
  }
  return false;
}

function markAsSent(fingerprint) {
  const now = Date.now();
  recentSentFingerprints.set(fingerprint, now);

  // পুরোনো মেমোরি এন্ট্রি পরিষ্কার
  for (const [k, t] of recentSentFingerprints.entries()) {
    if (now - t > 180000) recentSentFingerprints.delete(k);
  }

  const store = loadStore();
  const set = new Set([...(store.sentKeys || []), fingerprint]);
  store.sentKeys = Array.from(set).slice(-300);
  saveStore(store);
}

function mergeMessages(oldList = [], newList = []) {
  const map = new Map();
  for (const m of oldList) {
    if (m?.id) map.set(String(m.id), m);
  }
  for (const m of newList) {
    if (m?.id) {
      const prev = map.get(String(m.id));
      map.set(String(m.id), {
        ...prev,
        ...m,
        body: m.body && m.body.length >= (prev?.body?.length || 0) ? m.body : (prev?.body || m.body || "")
      });
    }
  }
  return Array.from(map.values());
}

function hydrateBoxFromRecord(rec) {
  return {
    provider: rec.provider || "guerrilla",
    address: rec.address,
    token: rec.token || null,
    login: rec.login || null,
    domain: rec.domain || null,
    accountId: rec.accountId || null,
    seenIds: new Set(Array.isArray(rec.seenIds) ? rec.seenIds : []),
    messages: Array.isArray(rec.messages) ? rec.messages : [],
    timer: null,
    pollingInFlight: false,
    backoffUntil: 0
  };
}

function getBoxForSender(senderID, targetEmail = null) {
  const normalizedTarget = targetEmail ? String(targetEmail).trim().toLowerCase() : null;
  const store = loadStore();

  if (normalizedTarget) {
    for (const [, box] of userMailboxes.entries()) {
      if (String(box.address || "").toLowerCase() === normalizedTarget) {
        return box;
      }
    }

    if (store.boxesByEmail[normalizedTarget]) {
      const restored = hydrateBoxFromRecord(store.boxesByEmail[normalizedTarget]);
      userMailboxes.set(senderID, restored);
      return restored;
    }

    for (const [, rec] of Object.entries(store.users || {})) {
      if (String(rec?.address || "").toLowerCase() === normalizedTarget) {
        const restored = hydrateBoxFromRecord(rec);
        userMailboxes.set(senderID, restored);
        return restored;
      }
    }

    if (normalizedTarget.includes("@")) {
      const [loginPart, domainPart] = normalizedTarget.split("@");
      if (
        domainPart.endsWith("secmail.com") ||
        domainPart.endsWith("secmail.org") ||
        domainPart.endsWith("secmail.net")
      ) {
        return {
          provider: "secmail",
          address: normalizedTarget,
          login: loginPart,
          domain: domainPart,
          seenIds: new Set(),
          messages: [],
          timer: null,
          pollingInFlight: false,
          backoffUntil: 0
        };
      }
    }

    return null;
  }

  const mem = userMailboxes.get(senderID);
  if (mem) return mem;

  const savedUser = store.users?.[senderID];
  if (savedUser && savedUser.address) {
    const byEmail = store.boxesByEmail?.[String(savedUser.address).toLowerCase()];
    const restored = hydrateBoxFromRecord(byEmail || savedUser);
    userMailboxes.set(senderID, restored);
    return restored;
  }

  return null;
}

function generateNaturalUsername() {
  const fn = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
  const ln = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
  const num = Math.floor(10 + Math.random() * 899);
  return `${fn}${ln}${num}`;
}

function randPass(len = 12) {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function getSenderId(event = {}, message = {}) {
  return String(
    event?.senderID ||
      event?.author ||
      event?.key?.participant ||
      event?.key?.remoteJid ||
      event?.participant ||
      message?.senderID ||
      message?.key?.participant ||
      message?.key?.remoteJid ||
      "default_user"
  );
}

function getThreadId(event = {}, message = {}) {
  return (
    event?.threadID ||
    event?.key?.remoteJid ||
    message?.threadID ||
    null
  );
}

async function sendText(text, message, event, api) {
  try {
    if (typeof message?.reply === "function") {
      return await message.reply(text);
    }
    const jid = getThreadId(event, message);
    if (jid && typeof api?.sendMessage === "function") {
      return await api.sendMessage(text, jid);
    }
  } catch (_) {}
}

function extractSingleMailCodes(subject = "", body = "") {
  const subj = String(subject || "");
  const cleanBody = String(body || "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const found = [];

  const subjCode = subj.match(/\b(\d{4,8})\b/);
  if (subjCode && subjCode[1]) {
    found.push(subjCode[1]);
  }

  const contextualRegex =
    /(?:code|otp|pin|verification|confirmation)[^0-9]{0,25}\b(\d{4,8})\b|\b(\d{4,8})\b[^a-zA-Z0-9]{0,20}(?:is your|confirmation code|verification code|otp)/gi;

  let m;
  while ((m = contextualRegex.exec(`${subj} ${cleanBody}`)) !== null) {
    const code = m[1] || m[2];
    if (code && !/^202[0-9]$/.test(code) && !found.includes(code)) {
      found.push(code);
    }
  }

  if (!found.length) {
    const fallback = cleanBody.match(/\b\d{4,8}\b/g) || [];
    for (const num of fallback) {
      if (!/^202[0-9]$/.test(num) && !found.includes(num)) {
        found.push(num);
      }
    }
  }

  return found.slice(0, 3);
}

async function createGuerrillaAccount() {
  const res = await axios.get(`${GUERRILLA_BASE}?f=get_email_address`, {
    timeout: 4500
  });
  let address = res?.data?.email_addr;
  const token = res?.data?.sid_token;
  if (!address || !token) {
    throw new Error("Guerrilla Mail unavailable");
  }

  const desiredUser = generateNaturalUsername();
  try {
    const setRes = await axios.get(
      `${GUERRILLA_BASE}?f=set_email_user&email_user=${encodeURIComponent(
        desiredUser
      )}&lang=en&sid_token=${encodeURIComponent(token)}`,
      { timeout: 3000 }
    );
    if (setRes?.data?.email_addr) {
      address = setRes.data.email_addr;
    }
  } catch (_) {}

  return {
    provider: "guerrilla",
    address,
    token
  };
}

async function createMailTmAccount() {
  const domainRes = await axios.get(`${MAIL_TM_BASE}/domains`, { timeout: 4500 });
  const domains = (domainRes?.data?.["hydra:member"] || []).filter(
    (d) => d?.isActive !== false && d?.domain
  );
  if (!domains.length) throw new Error("No active Mail.tm domain");

  const picked = domains[Math.floor(Math.random() * domains.length)];
  const username = generateNaturalUsername();
  const address = `${username}@${picked.domain}`;
  const password = randPass(12);

  const accRes = await axios.post(
    `${MAIL_TM_BASE}/accounts`,
    { address, password },
    { timeout: 4500 }
  );

  const tokenRes = await axios.post(
    `${MAIL_TM_BASE}/token`,
    { address, password },
    { timeout: 4500 }
  );

  return {
    provider: "mailtm",
    address,
    token: tokenRes?.data?.token,
    accountId: accRes?.data?.id
  };
}

async function createSecMailAccount() {
  const domRes = await axios.get(`${SECMAIL_BASE}?action=getDomainList`, {
    timeout: 4500
  });
  const domains = Array.isArray(domRes?.data) ? domRes.data : [];
  if (!domains.length) throw new Error("1secmail domain unavailable");

  const domain = domains[Math.floor(Math.random() * domains.length)];
  const login = generateNaturalUsername();
  const address = `${login}@${domain}`;

  return {
    provider: "secmail",
    address,
    login,
    domain
  };
}

async function createTempMailbox() {
  const creators = [createGuerrillaAccount, createMailTmAccount, createSecMailAccount];
  let lastErr = null;
  for (const fn of creators) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("All providers busy");
}

function formatCleanBody(raw = "") {
  return String(raw || "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchAllMailTm(box) {
  const listRes = await axios.get(`${MAIL_TM_BASE}/messages`, {
    timeout: 5000,
    headers: { Authorization: `Bearer ${box.token}` }
  });

  const msgs = listRes?.data?.["hydra:member"] || [];
  const allMails = [];

  for (const m of msgs) {
    if (!m?.id) continue;
    allMails.push({
      id: `mailtm_${String(m.id)}`,
      from: m?.from?.address || "Unknown",
      subject: m?.subject || "(No Subject)",
      date: m?.createdAt || "",
      body: formatCleanBody(m?.intro || m?.text || "")
    });
  }

  return allMails;
}

async function fetchAllGuerrilla(box) {
  const res = await axios.get(
    `${GUERRILLA_BASE}?f=check_email&seq=0&sid_token=${encodeURIComponent(box.token)}`,
    { timeout: 5000 }
  );
  const list = res?.data?.list || [];
  const allMails = [];

  for (const m of list) {
    const id = String(m.mail_id || "");
    if (!id || id === "1") continue;
    allMails.push({
      id: `guerrilla_${id}`,
      from: m.mail_from || "Unknown",
      subject: m.mail_subject || "(No Subject)",
      date: m.mail_timestamp || "",
      body: formatCleanBody(m.mail_body || m.mail_excerpt || "")
    });
  }

  return allMails;
}

async function fetchAllSecMail(box) {
  const res = await axios.get(
    `${SECMAIL_BASE}?action=getMessages&login=${encodeURIComponent(
      box.login
    )}&domain=${encodeURIComponent(box.domain)}`,
    { timeout: 5000 }
  );
  const list = Array.isArray(res?.data) ? res.data : [];
  const allMails = [];

  for (const m of list) {
    const id = String(m?.id || "");
    if (!id) continue;
    allMails.push({
      id: `secmail_${box.address}_${id}`,
      from: m.from || "Unknown",
      subject: m.subject || "(No Subject)",
      date: m.date || "",
      body: formatCleanBody(m.subject || "")
    });
  }

  return allMails;
}

async function getProviderMails(box) {
  if (box.provider === "mailtm") return fetchAllMailTm(box);
  if (box.provider === "secmail") return fetchAllSecMail(box);
  return fetchAllGuerrilla(box);
}

function formatFullGmailView(box, mails = []) {
  if (!mails.length) {
    return (
      `📥 *GMAIL INBOX VIEW*\n` +
      `📧 *Account:* ${box.address}\n` +
      `📂 *Folder:* Inbox (0 messages)\n\n` +
      `📭 এই মেইলটির ইনবক্সে এখন পর্যন্ত কোনো মেসেজ নেই।\n\n` +
      FOOTER
    );
  }

  const items = mails.slice(0, 10).map((m, idx) => {
    const codes = extractSingleMailCodes(m.subject, m.body);
    const codeText = codes.length ? `🔑 *Code:* \`${codes.join(", ")}\`\n` : "";
    const preview = m.body.slice(0, 180) || "(No content)";
    return (
      `━━━━━━━━━━━━━━━\n` +
      `*${idx + 1}. ${m.subject}*\n` +
      `👤 *From:* ${m.from}\n` +
      codeText +
      `📄 *Body:* ${preview}${m.body.length > 180 ? "..." : ""}`
    );
  });

  return (
    `📥 *GMAIL INBOX VIEW*\n` +
    `📧 *Account:* ${box.address}\n` +
    `📂 *Folder:* Inbox (${mails.length} messages)\n\n` +
    items.join("\n") +
    `\n\n` +
    FOOTER
  );
}

function stopWatcher(senderID) {
  const old = userMailboxes.get(senderID);
  if (old && old.timer) {
    clearInterval(old.timer);
    old.timer = null;
  }
}

async function pollAndDeliver(senderID, box, message, event, api, manual = false) {
  if (box.pollingInFlight && !manual) return;
  if (!manual && box.backoffUntil && Date.now() < box.backoffUntil) return;

  box.pollingInFlight = true;

  try {
    let liveMails = [];
    try {
      liveMails = await getProviderMails(box);
      box.backoffUntil = 0;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 429) {
        box.backoffUntil = Date.now() + 8000;
      }
      // লাইভ কল ফেল করলে সেভ করা মেসেজ দিয়ে ফলব্যাক করবে
      if (manual && Array.isArray(box.messages) && box.messages.length) {
        const fullView = formatFullGmailView(box, box.messages);
        await sendText(fullView, message, event, api);
        return;
      }
      if (!manual) return;
      throw err;
    }

    box.messages = mergeMessages(box.messages || [], liveMails);

    const fresh = [];
    for (const mail of liveMails) {
      if (!mail?.id || box.seenIds.has(mail.id)) continue;
      box.seenIds.add(mail.id);
      fresh.push(mail);
    }

    persistBoxState(senderID, box);

    if (manual) {
      const fullView = formatFullGmailView(box, box.messages);
      await sendText(fullView, message, event, api);
      return;
    }

    for (const mail of fresh) {
      const codes = extractSingleMailCodes(mail.subject, mail.body);
      const primaryCode = codes[0] || "";
      const fingerprint = `${box.address.toLowerCase()}|${mail.id}|${primaryCode || mail.subject}`;

      if (hasAlreadySent(fingerprint)) continue;
      markAsSent(fingerprint);

      const alertMsg = primaryCode
        ? `⚡ *LIVE CODE:* \`${primaryCode}\`\n` +
          (codes.length > 1 ? `🔑 *Mail Codes:* ${codes.join(", ")}\n` : "") +
          `📧 *Mail:* ${box.address}\n` +
          `👤 *From:* ${mail.from}\n` +
          `📝 *Subject:* ${mail.subject}\n\n` +
          FOOTER
        : `📩 *নতুন মেইল এসেছে!*\n` +
          `📧 *To:* ${box.address}\n` +
          `👤 *From:* ${mail.from}\n` +
          `📝 *Subject:* ${mail.subject}\n` +
          `💬 *Message:* ${(mail.body || "(Empty body)").slice(0, 350)}\n\n` +
          FOOTER;

      await sendText(alertMsg, message, event, api);
    }
  } finally {
    box.pollingInFlight = false;
  }
}

function startInboxWatcher(senderID, box, message, event, api) {
  stopWatcher(senderID);
  watcherMeta.set(senderID, { message, event, api });
  box.pollingInFlight = false;
  box.backoffUntil = 0;

  let checks = 0;
  const maxChecks = 1200; // গতি আগের মতোই 1800ms (~1.8s) রাখা হলো

  box.timer = setInterval(async () => {
    checks++;
    if (checks > maxChecks) {
      clearInterval(box.timer);
      return;
    }

    const meta = watcherMeta.get(senderID) || { message, event, api };
    try {
      await pollAndDeliver(senderID, box, meta.message, meta.event, meta.api, false);
    } catch (_) {}
  }, 1800);

  userMailboxes.set(senderID, box);
  persistBoxState(senderID, box);
}

async function generateAndWatchMail(senderID, message, event, api) {
  try {
    const box = await createTempMailbox();
    box.seenIds = new Set();
    box.messages = [];
    startInboxWatcher(senderID, box, message, event, api);

    // "." দিলে শুধু মেইল অ্যাড্রেসটাই যাবে
    await sendText(box.address, message, event, api);
  } catch (err) {
    await sendText(
      `⚠️ এখন মেইল তৈরি করা যায়নি (${err?.message || "Server busy"})।`,
      message,
      event,
      api
    );
  }
}

module.exports = {
  config: {
    name: "tempmail",
    aliases: ["tm", "tmail"],
    version: "1.9.0",
    role: 0,
    author: "siyam-virus",
    credit: "siyam-virus",
    description: "Fast single-delivery live OTP, '.' mail generator, and per-mailbox Gmail inbox check",
    category: "utility",
    countDown: 1,
    noPrefix: true
  },

  onChat: async ({ message, event = {}, api = null }) => {
    const rawBody = String(event?.body || message?.body || "").trim();
    if (!rawBody) return;

    const lower = rawBody.toLowerCase();
    const senderID = getSenderId(event, message);
    const threadID = getThreadId(event, message);

    if (
      lower === "temp ac" ||
      lower === "temp mail active" ||
      lower === "tempmail active"
    ) {
      activeModes.set(senderID, { threadID, activeAt: Date.now() });
      return sendText(
        `✅ *Temp Mail Mode Activated!*\n\nশুধু \`.\` পাঠালে নতুন মেইল পাবে। লাইভ কোড অটো আসবে, আর ইনবক্স দেখতে \`check\` বা \`check <mail>\` লিখো।\n\n${FOOTER}`,
        message,
        event,
        api
      );
    }

    if (
      lower === "temp mail off" ||
      lower === "tempmail off" ||
      lower === "temp mail deactive" ||
      lower === "temp off"
    ) {
      activeModes.delete(senderID);
      stopWatcher(senderID);
      userMailboxes.delete(senderID);
      watcherMeta.delete(senderID);
      removeUserSession(senderID);
      return sendText(
        `🛑 *Temp Mail Mode Deactivated!* বন্ধ করে দেওয়া হয়েছে।\n\n${FOOTER}`,
        message,
        event,
        api
      );
    }

    if (lower === "check" || lower.startsWith("check ")) {
      const targetEmail = lower.startsWith("check ") ? rawBody.slice(6).trim() : null;
      const box = getBoxForSender(senderID, targetEmail);

      if (!box) {
        return sendText(
          targetEmail
            ? `⚠️ \`${targetEmail}\` মেইলটির তথ্য পাওয়া যায়নি। আগে এই বট দিয়ে নেওয়া বা অ্যাক্টিভ মেইল চেক করো।`
            : `⚠️ কোনো অ্যাক্টিভ মেইল পাওয়া যায়নি। আগে \`temp ac\` লিখে তারপর \`.\` পাঠাও।`,
          message,
          event,
          api
        );
      }

      try {
        await pollAndDeliver(senderID, box, message, event, api, true);
      } catch (err) {
        await sendText(
          `⚠️ ইনবক্স লোড করতে সমস্যা হচ্ছে (${err?.message || "Connection error"})।`,
          message,
          event,
          api
        );
      }
      return;
    }

    if (rawBody === "." && activeModes.has(senderID)) {
      await generateAndWatchMail(senderID, message, event, api);
    }
  },

  onStart: async ({ message, args = [], event = {}, api = null }) => {
    const sub = (Array.isArray(args) ? args.join(" ") : "").trim().toLowerCase();
    const senderID = getSenderId(event, message);
    const threadID = getThreadId(event, message);

    if (sub === "off" || sub === "stop") {
      activeModes.delete(senderID);
      stopWatcher(senderID);
      userMailboxes.delete(senderID);
      watcherMeta.delete(senderID);
      removeUserSession(senderID);
      return sendText(
        `🛑 *Temp Mail Mode Deactivated!* বন্ধ করে দেওয়া হয়েছে।\n\n${FOOTER}`,
        message,
        event,
        api
      );
    }

    activeModes.set(senderID, { threadID, activeAt: Date.now() });
    await generateAndWatchMail(senderID, message, event, api);
  }
};
