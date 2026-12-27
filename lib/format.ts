const relativeTimeFormat = new Intl.RelativeTimeFormat("pt-BR", {
  numeric: "auto",
});

const dateTimeFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];

/** "há 5 minutos", "ontem", "há 3 semanas". */
export function formatRelativeTime(isoDate: string, now = Date.now()): string {
  const elapsedSeconds = Math.round((Date.parse(isoDate) - now) / 1000);

  for (const [unit, secondsInUnit] of UNITS) {
    if (Math.abs(elapsedSeconds) >= secondsInUnit) {
      return relativeTimeFormat.format(
        Math.round(elapsedSeconds / secondsInUnit),
        unit,
      );
    }
  }

  return "agora há pouco";
}

/** "27/12/2026, 01:15". */
export function formatDateTime(isoDate: string): string {
  return dateTimeFormat.format(new Date(isoDate));
}

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });

/** "27/12/2026". */
export function formatDate(isoDate: string): string {
  return dateFormat.format(new Date(isoDate));
}
