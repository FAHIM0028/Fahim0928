const G_BOLD = "\x1b[1;38;2;0;255;70m";
const G_FRAME = "\x1b[1;38;2;0;180;50m";
const R_BOLD = "\x1b[1;38;2;255;30;30m";
const R_FRAME = "\x1b[1;38;2;180;15;15m";
const RESET = "\x1b[0m";

function siyamLoaded(cmdName, fileName) {
  console.log(
    `${G_FRAME}======================================================${RESET}\n` +
    `${G_BOLD}  [ SIYAM VIRUS ]  >>  ${cmdName} (${fileName})${RESET}\n` +
    `${G_FRAME}======================================================${RESET}`
  );
}

function siyamError(cmdName, errMsg) {
  const detail = errMsg instanceof Error ? errMsg.message : String(errMsg || "Unknown error");
  console.error(
    `${R_FRAME}======================================================${RESET}\n` +
    `${R_BOLD}  [SIYAM-VIRUS EROOR]  >>  ${cmdName} : ${detail}${RESET}\n` +
    `${R_FRAME}======================================================${RESET}`
  );
}

module.exports = { siyamLoaded, siyamError };
