/**
 * Calendar days are in the store's time zone (Asia/Phnom_Penh by default); timestamps are UTC.
 * A "day" string is YYYY-MM-DD.
 */
/** Minutes the zone is ahead of UTC at the given instant (Phnom Penh: +420). */
export function tzOffsetMinutes(timeZone, at = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    }).formatToParts(at);
    const get = (type) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}
/** The local calendar day of an instant. */
export function localDay(at, timeZone) {
    return new Date(at.getTime() + tzOffsetMinutes(timeZone, at) * 60000).toISOString().slice(0, 10);
}
/** The UTC instant of local midnight at the start of `day`. */
export function dayStartUtc(day, timeZone) {
    const guess = new Date(`${day}T00:00:00Z`);
    return new Date(guess.getTime() - tzOffsetMinutes(timeZone, guess) * 60000);
}
export function addDays(day, days) {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}
export function todayIn(timeZone) {
    return localDay(new Date(), timeZone);
}
/** Every day from `from` to `to` inclusive. */
export function eachDay(from, to) {
    const days = [];
    for (let day = from; day <= to; day = addDays(day, 1))
        days.push(day);
    return days;
}
export function daysBetween(fromDay, toDay) {
    return Math.round((new Date(`${toDay}T00:00:00Z`).getTime() - new Date(`${fromDay}T00:00:00Z`).getTime()) / 86_400_000);
}
/** Resolves optional from/to days (default: the last `defaultDays` days) into UTC bounds. */
export function resolveRange(query, timeZone, defaultDays = 30) {
    const to = query.to ?? todayIn(timeZone);
    const from = query.from ?? addDays(to, -(defaultDays - 1));
    return {
        from,
        to,
        start: dayStartUtc(from, timeZone),
        endExclusive: dayStartUtc(addDays(to, 1), timeZone),
        offsetMinutes: tzOffsetMinutes(timeZone, dayStartUtc(from, timeZone)),
    };
}
/** A DATE column (expiry) as YYYY-MM-DD. */
export const dateOnly = (value) => (value ? value.toISOString().slice(0, 10) : null);
//# sourceMappingURL=time.js.map