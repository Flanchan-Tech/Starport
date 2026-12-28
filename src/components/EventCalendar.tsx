import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { getEventCalendar } from "../lib/events";

/**
 * 2×2 festival cards. Dates are calculated locally so the countdown changes
 * without reloading; the official events hub is linked from the section head.
 */
export function EventCalendar() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const events = useMemo(() => getEventCalendar(now), [now]);

  return (
    <div className="event-grid" aria-label="最近四个星际公民节日">
      {events.map((event) => (
        <article
          key={event.id}
          className={`event-card glass${event.active ? " active" : ""}`}
          style={{ "--event-accent": event.accent, "--event-soft": event.soft } as CSSProperties}
          aria-label={`${event.nameZh}（${event.nameEn} ${event.inGameYear}），${event.dateLabel}，${event.statusLabel}`}
        >
          <div className="event-art">
            <img src={event.image} alt={`${event.nameZh}活动图标`} loading="lazy" decoding="async" />
            <span className="event-art-shade" aria-hidden="true" />
            {event.active && (
              <span className="event-live">
                <i aria-hidden="true" />
                进行中
              </span>
            )}
          </div>
          <div className="event-body">
            <div className="event-name">
              <b>{event.nameZh}</b>
              <small title={`${event.nameEn} ${event.inGameYear}`}>
                {event.nameEn} {event.inGameYear}
              </small>
            </div>
            <div className="event-meta">
              <b>
                {event.active
                  ? event.daysLeft === 0
                    ? "今天结束"
                    : `还剩 ${event.daysLeft} 天`
                  : `距今 ${event.daysLeft} 天`}
              </b>
              <span>{event.dateLabel}</span>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
