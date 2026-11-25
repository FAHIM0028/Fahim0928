"use strict";

const crypto = require("crypto");

const G_BOLD = "\x1b[1;38;2;0;255;70m";
const G_FRAME = "\x1b[1;38;2;0;180;50m";
const R_BOLD = "\x1b[1;38;2;255;30;30m";
const R_FRAME = "\x1b[1;38;2;180;15;15m";
const RESET = "\x1b[0m";

const OWNER_NAME = "siyam virus";
const OWNER_CONTACT = "01940984562";
const LOCK_MSG = "Locked because you change owner information contract siyam virus : 01940984562";

const EXPECTED_HASH = crypto
  .createHash("sha256")
  .update(`${OWNER_NAME}|${OWNER_CONTACT}|${LOCK_MSG}`)
  .digest("hex");

function failLock() {
  console.error(
    `${R_FRAME}======================================================${RESET}\n` +
    `${R_BOLD}  ${LOCK_MSG}${RESET}\n` +
    `${R_FRAME}======================================================${RESET}`
  );
  process.exit(1);
}

function verifyLoggerIntegrity() {
  if (
    OWNER_NAME !== "siyam virus" ||
    OWNER_CONTACT !== "01940984562" ||
    LOCK_MSG !== "Locked because you change owner information contract siyam virus : 01940984562"
  ) {
    failLock();
  }

  const currentHash = crypto
    .createHash("sha256")
    .update(`${OWNER_NAME}|${OWNER_CONTACT}|${LOCK_MSG}`)
    .digest("hex");

  if (currentHash !== EXPECTED_HASH) {
    failLock();
  }
}

verifyLoggerIntegrity();

function siyamLoaded(cmdName, fileName) {
  verifyLoggerIntegrity();
  console.log(
    `${G_FRAME}======================================================${RESET}\n` +
    `${G_BOLD}  [ SIYAM VIRUS ]  >>  ${cmdName} (${fileName})${RESET}\n` +
    `${G_FRAME}======================================================${RESET}`
  );
}

function siyamError(cmdName, errMsg) {
  verifyLoggerIntegrity();
  const detail = errMsg instanceof Error ? errMsg.message : String(errMsg || "Unknown error");
  console.error(
    `${R_FRAME}======================================================${RESET}\n` +
    `${R_BOLD}  [SIYAM-VIRUS EROOR]  >>  ${cmdName} : ${detail}${RESET}\n` +
    `${R_FRAME}======================================================${RESET}`
  );
}

module.exports = {
  siyamLoaded,
  siyamError,
  verifyLoggerIntegrity,
  LOCK_MSG
};
