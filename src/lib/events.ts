export interface ScEventDefinition {
  id: string;
  nameZh: string;
  nameEn: string;
  start: [month: number, day: number];
  end: [month: number, day: number];
  image: string;
  accent: string;
  soft: string;
  /** Official dates are only confirmed for some editions; we state this in the UI footnote. */
  approximate?: boolean;
}

export interface ScEventView extends ScEventDefinition {
  startDate: Date;
  endDate: Date;
  active: boolean;
  daysLeft: number;
  inGameYear: number;
  dateLabel: string;
  statusLabel: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The four headline UEE festivals in the next/current cycle. The month/day
 * pairs follow the recurring calendar; Red Festival, Invictus and Foundation
 * dates for 2027 are community estimates and are labelled as such in the UI.
 */
export const SC_EVENTS: ScEventDefinition[] = [
  {
    id: "luminalia",
    nameZh: "光灯节",
    nameEn: "Luminalia",
    start: [12, 11],
    end: [1, 12],
    image: "/events/luminalia.webp",
    accent: "#6ac8ff",
    soft: "rgb(106 200 255 / 0.2)",
  },
  {
    id: "red-festival",
    nameZh: "火红节",
    nameEn: "Red Festival",
    start: [2, 6],
    end: [2, 20],
    image: "/events/red-festival.webp",
    accent: "#ff6d63",
    soft: "rgb(255 109 99 / 0.18)",
    approximate: true,
  },
  {
    id: "invictus",
    nameZh: "舰队周",
    nameEn: "Invictus Launch Week",
    start: [5, 13],
    end: [5, 26],
    image: "/events/invictus.webp",
    accent: "#dfb56a",
    soft: "rgb(223 181 106 / 0.22)",
    approximate: true,
  },
  {
    id: "foundation",
    nameZh: "奠基节",
    nameEn: "Foundation Festival",
    start: [7, 1],
    end: [7, 13],
    image: "/events/foundation.webp",
    accent: "#61d6b1",
    soft: "rgb(97 214 177 / 0.2)",
    approximate: true,
  },
];

function occurrenceForYear(event: ScEventDefinition, year: number): { start: Date; end: Date } {
  const [startMonth, startDay] = event.start;
  const [endMonth, endDay] = event.end;
  const start = new Date(year, startMonth - 1, startDay);
  // Luminalia starts in December and ends in January of the following year.
  const endYear = endMonth < startMonth ? year + 1 : year;
  const end = new Date(endYear, endMonth - 1, endDay);
  return { start, end };
}

function nextOccurrence(event: ScEventDefinition, now: Date): { start: Date; end: Date; active: boolean } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startYear = now.getFullYear();
  for (let year = startYear - 1; year <= startYear + 2; year += 1) {
    const occurrence = occurrenceForYear(event, year);
    if (today <= occurrence.end) {
      return {
        ...occurrence,
        active: today >= occurrence.start,
      };
    }
  }
  // Far-future fallback; the loop above always finds the next cycle in practice.
  const fallback = occurrenceForYear(event, startYear + 1);
  return { ...fallback, active: false };
}

export function formatEventDateRange(start: Date, end: Date): string {
  // Keep the label compact for the 2-column cards; the edition year is in the name.
  const short = (d: Date) => `${d.getMonth() + 1}.${d.getDate()}`;
  return `${start.getFullYear()}.${short(start)} – ${short(end)}`;
}

/** Return the four festival cards for the current/next cycle, ordered by start date. */
export function getEventCalendar(now = new Date()): ScEventView[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const items = SC_EVENTS.map((event) => {
    const occurrence = nextOccurrence(event, now);
    const target = occurrence.active ? occurrence.end : occurrence.start;
    const daysLeft = Math.max(0, Math.ceil((target.getTime() - today.getTime()) / DAY_MS));
    return {
      ...event,
      startDate: occurrence.start,
      endDate: occurrence.end,
      active: occurrence.active,
      daysLeft,
      inGameYear: occurrence.start.getFullYear() + 930,
      dateLabel: formatEventDateRange(occurrence.start, occurrence.end),
      statusLabel: occurrence.active
        ? daysLeft === 0
          ? "进行中 · 今天结束"
          : `进行中 · 还剩 ${daysLeft} 天`
        : `距今 ${daysLeft} 天`,
    };
  });
  return items.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
}

export const SC_EVENTS_URL = "https://robertsspaceindustries.com/community-hub/events";
