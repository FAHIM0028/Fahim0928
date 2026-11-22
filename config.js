"use strict";

const fs = require("fs-extra");
const path = require("path");

const CONFIG_JSON_PATH = path.join(process.cwd(), "config.json");

const FIXED_CONFIG = {
  prefix: "/",
  PREFIX: "/",
  user: "leader.3",
  USER: "leader.3",
  botName: "LEADER VAI 🍷🚩",
  ownerName: "Virus siyam",
  ownerNumbers: ["8801940984562", "01940984562"],
  adminNumbers: ["8801940984562", "01940984562"],
  adminLids: []
};

let existing = {};
if (fs.existsSync(CONFIG_JSON_PATH)) {
  try {
    existing = fs.readJsonSync(CONFIG_JSON_PATH, { throws: false }) || {};
  } catch (e) {}
}

const mergedConfig = {
  ...existing,
  ...FIXED_CONFIG,
  prefix: "/",
  PREFIX: "/",
  user: "leader.3",
  USER: "leader.3",
  adminNumbers: Array.from(
    new Set([
      "8801940984562",
      "01940984562",
      ...(Array.isArray(existing.adminNumbers) ? existing.adminNumbers : [])
    ])
  ),
  adminLids: Array.from(
    new Set([
      ...(Array.isArray(existing.adminLids) ? existing.adminLids : [])
    ])
  )
};

try {
  fs.writeJsonSync(CONFIG_JSON_PATH, mergedConfig, { spaces: 2 });
} catch (e) {}

module.exports = mergedConfig;
