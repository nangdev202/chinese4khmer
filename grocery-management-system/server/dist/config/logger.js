const LEVEL_ORDER = { debug: 10, info: 20, warn: 30, error: 40 };
function minimumLevel() {
    const configured = process.env.LOG_LEVEL;
    if (configured && configured in LEVEL_ORDER)
        return configured;
    if (process.env.NODE_ENV === "test")
        return "warn";
    return process.env.NODE_ENV === "production" ? "info" : "debug";
}
const threshold = LEVEL_ORDER[minimumLevel()];
function write(level, message, details) {
    if (LEVEL_ORDER[level] < threshold)
        return;
    const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...details });
    if (level === "error")
        console.error(line);
    else if (level === "warn")
        console.warn(line);
    else
        console.log(line);
}
export const logger = {
    debug: (message, details) => write("debug", message, details),
    info: (message, details) => write("info", message, details),
    warn: (message, details) => write("warn", message, details),
    error: (message, details) => write("error", message, details),
};
//# sourceMappingURL=logger.js.map