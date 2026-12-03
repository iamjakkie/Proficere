import type { ReactNode } from "react";
import type { Dashboard } from "@progress-island/shared";

const bookColors = ["var(--moss)", "var(--accent)", "var(--sea-deep)"];

export function HomeCharts({
  week,
  pace,
  traction,
  speed,
}: {
  week: Dashboard["week"];
  pace: Dashboard["pace"];
  traction: Dashboard["traction"];
  speed: Dashboard["speed"];
}) {
  const pages = week.pages === 1 ? "1 page" : `${week.pages} pages`;
  const days = week.activeDays === 1 ? "1 day" : `${week.activeDays} days`;
  const exams =
    week.exams === 0
      ? null
      : week.passed === week.exams
        ? week.exams === 1
          ? "1 exam passed"
          : `${week.exams} exams passed`
        : `${week.passed} of ${week.exams} exams passed`;
  return (
    <div className="field-analytics">
      <PaceGauge speed={speed} />
      <section className="chart-card" aria-label="Last 7 days">
        <p className="chart-label">Last 7 days</p>
        <ChartFrame top={Math.max(...week.days.map((day) => day.pages), 0)}>
          <div className="week-bars">
            {week.days.map((day) => (
              <span key={day.date} title={`${day.date}: ${day.pages} pages`}>
                <i style={{ height: barHeight(day.pages, week.days.map((item) => item.pages)) }} />
              </span>
            ))}
          </div>
        </ChartFrame>
        <p>{week.pages === 0 && week.exams === 0 ? "Quiet week" : `${pages} · ${days}`}{exams ? ` · ${exams}` : ""}</p>
        <Compare current={traction.week.pages} previous={traction.previousWeek.pages} noun="pages" period="week" />
        <ExamLine current={traction.week} previous={traction.previousWeek} period="week" />
      </section>
      <section className="chart-card" aria-label="Pages by book over four weeks">
        <p className="chart-label">Books, four weeks</p>
        <BookLines books={pace.books} />
      </section>
      <section className="chart-card" aria-label="Days with progress over four weeks">
        <p className="chart-label">Days</p>
        <div className="month-days">
          {pace.days.map((day) => (
            <i key={day.date} className={day.active ? "on" : ""} title={day.date} />
          ))}
        </div>
        <p>{pace.activeDays} of 28 days</p>
        <Compare current={traction.month.pages} previous={traction.previousMonth.pages} noun="pages" period="month" />
        <Compare current={traction.month.activeDays} previous={traction.previousMonth.activeDays} noun="active days" period="month" />
        <ExamLine current={traction.month} previous={traction.previousMonth} period="month" />
      </section>
      <section className="chart-card" aria-label="Recent exam scores, pass line at 7">
        <p className="chart-label">Exams</p>
        <ScoreChart scores={pace.scores} />
      </section>
    </div>
  );
}

function formatPace(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const tenths = Math.round(value * 10) / 10;
  return Number.isInteger(tenths) ? String(tenths) : tenths.toFixed(1);
}

const gaugeCenter = { x: 120, y: 96 };
const gaugeRadius = 72;
const gaugeWidth = 18;

function gaugePoint(t: number, radius: number): [number, number] {
  const share = Math.min(1, Math.max(0, t));
  const angle = Math.PI * (1 - share);
  return [gaugeCenter.x + radius * Math.cos(angle), gaugeCenter.y - radius * Math.sin(angle)];
}

function gaugeArc(radius: number): string {
  return [0, 0.5, 1]
    .map((stop, index) => {
      const [x, y] = gaugePoint(stop, radius);
      return index === 0
        ? `M ${x.toFixed(1)} ${y.toFixed(1)}`
        : `A ${radius} ${radius} 0 0 0 ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

function gaugeWedge(t: number): string {
  const angle = Math.PI * (1 - t);
  const outX = Math.cos(angle);
  const outY = -Math.sin(angle);
  const sideX = Math.sin(angle);
  const sideY = Math.cos(angle);
  const outer = gaugeRadius + gaugeWidth / 2;
  const tip = [gaugeCenter.x + (outer - 9) * outX, gaugeCenter.y + (outer - 9) * outY];
  const left = [gaugeCenter.x + (outer + 1) * outX + 4.4 * sideX, gaugeCenter.y + (outer + 1) * outY + 4.4 * sideY];
  const right = [gaugeCenter.x + (outer + 1) * outX - 4.4 * sideX, gaugeCenter.y + (outer + 1) * outY - 4.4 * sideY];
  const place = (point: number[]) => `${point[0].toFixed(1)} ${point[1].toFixed(1)}`;
  return `M ${place(tip)} L ${place(left)} L ${place(right)} Z`;
}

function PaceGauge({ speed }: { speed: Dashboard["speed"] }) {
  const quiet = speed.max <= 0;
  const week = quiet ? 0 : speed.week / speed.max;
  const described = quiet
    ? "No reading pace yet."
    : `This week ${formatPace(speed.week)} pages a day. This month ${formatPace(speed.month)} pages a day. Fastest week ${formatPace(speed.max)} pages a day.`;
  const [needleX, needleY] = gaugePoint(week, gaugeRadius - gaugeWidth / 2 - 8);
  const [leftX, leftY] = gaugePoint(0, gaugeRadius);
  const [rightX, rightY] = gaugePoint(1, gaugeRadius);
  const dots = Array.from({ length: 11 }, (_, index) => gaugePoint(index / 10, gaugeRadius - gaugeWidth / 2 + 4));
  const wedges = Array.from({ length: 8 }, (_, index) => gaugeWedge(0.12 + index * 0.76 / 7));
  return (
    <section className="chart-card" aria-label={described}>
      <p className="chart-label">Pace</p>
      <svg className="pace-gauge" viewBox="0 0 240 118" role="img" aria-label={described}>
        <defs>
          <linearGradient id="pace-band" gradientUnits="userSpaceOnUse" x1="30" y1="96" x2="210" y2="96">
            <stop offset="0%" stopColor="#1a7598" />
            <stop offset="50%" stopColor="#9adcea" />
            <stop offset="100%" stopColor="#217fa6" />
          </linearGradient>
        </defs>
        <path d={gaugeArc(gaugeRadius)} className="pace-band" stroke="url(#pace-band)" />
        {wedges.map((wedge) => (
          <path key={wedge} d={wedge} className="pace-wedge" />
        ))}
        {dots.map(([x, y]) => (
          <circle key={`${x.toFixed(1)}-${y.toFixed(1)}`} cx={x} cy={y} r="2.15" className="pace-dot-mark" />
        ))}
        <line x1={gaugeCenter.x} y1={gaugeCenter.y} x2={needleX} y2={needleY} className="pace-needle" />
        <circle cx={gaugeCenter.x} cy={gaugeCenter.y} r="6" className="pace-hub" />
        <text x={leftX - gaugeWidth / 2 - 8} y={leftY} textAnchor="end" dominantBaseline="middle" className="pace-scale">0</text>
        <text x={rightX + gaugeWidth / 2 + 8} y={rightY} textAnchor="start" dominantBaseline="middle" className="pace-scale">
          {quiet ? "0" : formatPace(speed.max)}
        </text>
      </svg>
      <p className="pace-figure">{formatPace(speed.week)}</p>
      <p className="pace-unit">{quiet ? "No pages logged yet" : "pages a day, this week"}</p>
      {quiet ? null : <p>This month {formatPace(speed.month)} · fastest week {formatPace(speed.max)}</p>}
    </section>
  );
}

function Compare({
  current,
  previous,
  noun,
  period,
}: {
  current: number;
  previous: number;
  noun: string;
  period: string;
}) {
  const peak = Math.max(current, previous, 1);
  const delta = current - previous;
  const tone = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  let text = `Same ${noun} as last ${period}`;
  if (previous === 0 && current > 0) text = `Up from a quiet ${period}`;
  else if (current === 0 && previous > 0) text = `Quiet. Last ${period} was ${previous} ${noun}`;
  else if (delta > 0) text = `+${delta} ${noun} · ${Math.round((delta / previous) * 100)}% ahead of last ${period}`;
  else if (delta < 0) text = `${Math.abs(delta)} fewer ${noun} · ${Math.round((Math.abs(delta) / previous) * 100)}% behind last ${period}`;
  return (
    <div className={`trend ${tone}`}>
      <p>{text}</p>
      <div className="trend-row">
        <span>Now</span>
        <i style={{ width: current === 0 ? "0" : `${Math.max(4, Math.round((current / peak) * 100))}%` }} />
      </div>
      <div className="trend-row">
        <span>Last</span>
        <i className="past" style={{ width: previous === 0 ? "0" : `${Math.max(4, Math.round((previous / peak) * 100))}%` }} />
      </div>
    </div>
  );
}

function ExamLine({
  current,
  previous,
  period,
}: {
  current: Dashboard["traction"]["week"];
  previous: Dashboard["traction"]["week"];
  period: string;
}) {
  if (current.exams === 0 && previous.exams === 0) return null;
  return (
    <p>
      {current.passed} of {current.exams} exams passed · last {period} {previous.passed} of {previous.exams}
    </p>
  );
}

function ChartFrame({ top, children }: { top: number; children: ReactNode }) {
  const mid = Math.round(top / 2);
  return (
    <div className="chart-frame">
      <div className="y-axis" aria-hidden="true">
        <span>{top}</span>
        {mid > 0 && mid < top ? <span>{mid}</span> : <span />}
        <span>0</span>
      </div>
      {children}
    </div>
  );
}

function barHeight(value: number, all: number[]): string {
  const peak = Math.max(...all, 1);
  return `${Math.max(4, Math.round((value / peak) * 100))}%`;
}

function BookLines({ books }: { books: Dashboard["pace"]["books"] }) {
  const top = Math.max(...books.flatMap((book) => book.points), 0);
  if (books.length === 0) {
    return (
      <>
        <ChartFrame top={0}>
          <p className="chart-empty">No book moved</p>
        </ChartFrame>
      </>
    );
  }
  const width = 160;
  const height = 64;
  return (
    <>
      <ChartFrame top={top}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={books.map((book) => `${book.title} ${book.gained} pages`).join(", ")}>
          {books.map((book, index) => {
            const d = book.points
              .map((point, pointIndex) => {
                const x = (pointIndex / (book.points.length - 1)) * width;
                const y = height - (top === 0 ? 0 : (point / top) * (height - 4)) - 2;
                return `${pointIndex === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
              })
              .join(" ");
            return <path key={book.title} d={d} fill="none" stroke={bookColors[index % bookColors.length]} strokeWidth="2" />;
          })}
        </svg>
      </ChartFrame>
      <ul className="book-legend">
        {books.map((book, index) => (
          <li key={book.title}>
            <i style={{ background: bookColors[index % bookColors.length] }} />
            <span>{book.title}</span>
            <b>{book.points[book.points.length - 1]}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function ScoreChart({ scores }: { scores: Dashboard["pace"]["scores"] }) {
  if (scores.length === 0) {
    return (
      <>
        <ChartFrame top={10}>
          <p className="chart-empty">No scored exam</p>
        </ChartFrame>
      </>
    );
  }
  const width = 140;
  const height = 64;
  const pass = 7;
  const passY = height - (pass / 10) * (height - 4) - 2;
  return (
    <>
      <ChartFrame top={10}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={scores.map((score) => `${score.score}/${score.total}`).join(", ")}>
          <line x1="0" x2={width} y1={passY} y2={passY} stroke="var(--warn)" strokeDasharray="3 2" />
          {scores.map((score, index) => {
            const slot = width / scores.length;
            const x = slot * index + slot / 2;
            const scaled = score.total === 0 ? 0 : (score.score / score.total) * 10;
            const y = height - (scaled / 10) * (height - 4) - 2;
            return <circle key={`${score.date}-${index}`} cx={x} cy={y} r="3.5" fill={scaled >= pass ? "var(--moss)" : "var(--clay)"} />;
          })}
        </svg>
      </ChartFrame>
      <p>Pass line at 7. Latest {scores[scores.length - 1]?.score}/{scores[scores.length - 1]?.total}</p>
    </>
  );
}
