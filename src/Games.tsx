import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  games as fetchSiteGames,
  SITE_NAME,
  type Site,
  needsWork,
  openingStats,
  type OpeningStat,
  type PlayedGame,
} from "./chesscom.ts";
import { sideName } from "./ui.tsx";
import {
  parseGame,
  savedAccuracy,
  mergeAccuracy,
  studyRep,
  missedChances,
  chanceReps,
  type Slip,
} from "./game.ts";
import { moveLabel } from "./pgn.ts";
import { coachTips } from "./coach.ts";
import type { Actions, Data } from "./store.ts";

const USER_KEY = "gambit-lab-chesscom-user"; // the name stays here whichever site it's on
const SITE_KEY = "gambit-lab-games-site";
const savedSite = (): Site => (localStorage.getItem(SITE_KEY) === "lichess" ? "lichess" : "chesscom");
const MONTHS = 3;
const RECENT = 30;
// The accounts .github/workflows/review.yml reviews (site:name): their games never need a Review button.
const AUTO_USERS = ["chesscom:wormm7", "lichess:wormm7"];
const isAuto = () => AUTO_USERS.includes(`${savedSite()}:${localStorage.getItem(USER_KEY)?.toLowerCase()}`);
// Written by .github/workflows/review.yml every 15 minutes, from GitHub's servers (no need to keep this page open).
const REVIEWS_URL =
  "https://raw.githubusercontent.com/DylanP9119/gambit-lab/reviews/reviews-2.json";
const COUNTERS_URL =
  "https://raw.githubusercontent.com/DylanP9119/gambit-lab/reviews/counters.json";
const RECHECK_MS = 5 * 60_000; // look for new games this often while My games is open

// Your chess.com games: how you score in each opening, and a full review of any finished game.
export function Games({ data, actions }: { data: Data | null; actions: Actions }) {
  const [user, setUser] = useState(() => localStorage.getItem(USER_KEY) ?? "");
  const [site, setSite] = useState<Site>(savedSite);
  const [games, setGames] = useState<PlayedGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  async function load(name = user.trim(), from = site) {
    ctrl.current?.abort();
    const c = (ctrl.current = new AbortController());
    setError(null);
    setBusy(true);
    try {
      const gs = await fetchSiteGames(from, name, MONTHS, c.signal);
      localStorage.setItem(USER_KEY, name);
      localStorage.setItem(SITE_KEY, from);
      setGames(gs);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      if (ctrl.current === c) setBusy(false);
    }
  }

  useEffect(() => {
    if (user) load();
    const t = setInterval(() => {
      const name = localStorage.getItem(USER_KEY); // the last name that loaded
      if (name && !document.hidden) load(name, savedSite());
    }, RECHECK_MS);
    return () => {
      clearInterval(t);
      ctrl.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const counters = useGitHubReviews(games);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    load();
  };
  const stats = games ? openingStats(games) : [];
  const tips = useCoach(games, stats, data);

  return (
    <main className="main">
      <section className="left">
        <div className="titlebar">
          <div className="titles">
            <span className="kicker">{SITE_NAME[site]}, last {MONTHS} months</span>
            <h1>My games</h1>
          </div>
        </div>

        <form className="panel" onSubmit={submit}>
          <div className="form-row">
            <label>
              Site
              <select value={site} onChange={(e) => setSite(e.target.value as Site)}>
                <option value="chesscom">chess.com</option>
                <option value="lichess">lichess</option>
              </select>
            </label>
            <label>
              {SITE_NAME[site]} username
              <input
                value={user}
                onChange={(e) => setUser(e.target.value)}
                required
                placeholder="e.g. hikaru"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <button
              type="submit"
              className="btn primary"
              disabled={busy || !user.trim()}
            >
              {busy ? "Loading…" : "Load games"}
            </button>
          </div>
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {tips.length > 0 && (
          <div className="panel coach">
            <span className="panel-title">Coach</span>
            {tips.map((t) => (
              <p key={t.id}>
                {t.text}{" "}
                {t.rep && (
                  <button
                    type="button"
                    className="btn small-btn"
                    onClick={() => {
                      actions.selectRep(t.rep!.id);
                      location.hash = "#drill";
                    }}
                  >
                    Drill it
                  </button>
                )}
              </p>
            ))}
          </div>
        )}

        {games && (
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Your openings</span>
              <span className="mono muted small">
                {games.length} games. Score is wins plus half the draws
              </span>
            </div>
            {stats.length === 0 && (
              <p className="muted">
                No standard games in the last {MONTHS} months.
              </p>
            )}
            {stats.map((s) => (
              <details
                key={`${s.color}${s.family}`}
                className="row-item opening-stat"
              >
                <summary>
                  <span className="opening-name">
                    {s.family}{" "}
                    <span className="muted small">as {sideName(s.color)}</span>
                  </span>
                  <span className="mono small">
                    {s.games} games, +{s.win} ={s.draw} −{s.loss}
                  </span>
                  <span
                    className={`tag ${s.score >= 55 ? "book" : s.score < 45 ? "bad" : "out"}`}
                  >
                    {s.score}%
                  </span>
                  {needsWork(s) && (
                    <StudyLink
                      family={s.family}
                      color={s.color}
                      games={games}
                      data={data}
                      actions={actions}
                    />
                  )}
                </summary>
                {s.variations.map((v) => (
                  <div key={v.opening} className="muted small variation">
                    {v.opening}: {v.games} game{v.games > 1 ? "s" : ""},{" "}
                    {v.score}%
                  </div>
                ))}
              </details>
            ))}
          </div>
        )}
        <div className="panel">
          <span className="panel-title">Import a game</span>
          <p className="muted small">
            A game from somewhere else: a screenshot of the board or a PGN.
          </p>
          <a className="btn" href="#snap">
            Upload a screenshot or paste a PGN
          </a>
        </div>
      </section>

      <aside className="right">
        {games ? (
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Recent games</span>
              <span className="mono muted small">newest first</span>
            </div>
            {games.slice(0, RECENT).map((g) => (
              <div key={g.url} className="row-item">
                <span
                  className={`tag ${g.result === "win" ? "book" : g.result === "loss" ? "bad" : "out"}`}
                >
                  {g.result}
                </span>
                <span className="note">
                  vs {g.opponent} ({g.opponentRating}) as {sideName(g.color)},{" "}
                  {g.timeClass}, {new Date(g.end).toLocaleDateString()}
                  <br />
                  <span className="muted small">{g.opening}</span>
                </span>
                <ReviewLink g={g} auto={isAuto()} />
                <Counter g={g} counters={counters} />
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">
            Enter your chess.com or lichess username to see your games. Only finished games
            are listed.
          </p>
        )}
      </aside>
    </main>
  );
}

// The accuracies GitHub's scheduled review worked out (nothing runs on this computer). Fetched again whenever the
// game list reloads, so a newly reviewed game turns into its accuracy without a page refresh.
function useGitHubReviews(games: PlayedGame[] | null) {
  const [, setFetched] = useState(0);
  useEffect(() => {
    fetch(REVIEWS_URL, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(mergeAccuracy)
      .catch(() => {}) // offline: the list just shows Review
      .finally(() => setFetched((n) => n + 1));
  }, [games]);
  return useCounters(games);
}

// Each reviewed game's first opening slip (key: your colour|the moves), refetched when `dep` changes.
export function useCounters(dep?: unknown) {
  const [counters, setCounters] = useState<Record<string, Slip | null>>({});
  useEffect(() => {
    fetch(COUNTERS_URL, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then(setCounters)
      .catch(() => {}); // offline: no Counter buttons
  }, [dep]);
  return counters;
}

export function SlipNote({ s }: { s: Slip }) {
  return (
    <div className="note counter-note">
      Move {Math.floor(s.ply / 2) + 1}: you played <strong className="mono">{moveLabel(s.ply, s.played)}</strong>, {s.verdict === "Inaccuracy" ? "an inaccuracy" : `a ${s.verdict.toLowerCase()}`} ({s.playedEval}).
      The best counter there: <strong className="mono">{s.best}</strong> ({s.bestEval}).
    </div>
  );
}

// "Counter": where you went wrong against the opponent's opening, from GitHub's review (game.ts firstSlip).
// Nothing until the game is reviewed; "Clean" when your first 15 moves had no inaccuracy.
function Counter({ g, counters }: { g: PlayedGame; counters: Record<string, Slip | null> }) {
  const [open, setOpen] = useState(false);
  let key = "";
  try {
    key = `${g.color}|${parseGame(g.pgn).join(" ")}`;
  } catch {
    return null;
  }
  if (!(key in counters)) return null;
  const s = counters[key];
  if (!s)
    return (
      <span className="tag book" title="No inaccuracy in your first 15 moves against their opening">
        Clean
      </span>
    );
  return (
    <>
      <button type="button" className="btn ghost small-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        Counter
      </button>
      {open && <SlipNote s={s} />}
    </>
  );
}

// The coach's tips (src/coach.ts) for the games on screen. Not memoized on accuracy: GitHub's reviews arrive later.
function useCoach(games: PlayedGame[] | null, stats: OpeningStat[], data: Data | null) {
  const sans = useMemo(
    () =>
      new Map(
        (games ?? []).map((g) => {
          try {
            return [g.url, parseGame(g.pgn)];
          } catch {
            return [g.url, null];
          }
        }),
      ),
    [games],
  );
  const chances = useMemo(() => (data ? chanceReps(data.repertoires) : []), [data]);
  if (!games || !data) return [];
  return coachTips({
    games,
    stats,
    accuracy: (g) => {
      const s = sans.get(g.url);
      return s ? savedAccuracy(s, g.color) : undefined;
    },
    missed: (g) => {
      const s = sans.get(g.url);
      return s ? missedChances(chances, s, g.color, 1) : [];
    },
    study: (s) =>
      studyRep(
        data.repertoires,
        s.family,
        s.color,
        games.filter((g) => g.family === s.family && g.color === s.color).flatMap((g) => {
          const s = sans.get(g.url);
          return s ? [s] : []; // one move list per game
        }),
      ),
  });
}

// "Study this": opens the drill of the opening that fits this family, picked by studyRep. A plain tag when none fits.
function StudyLink({
  family,
  color,
  games,
  data,
  actions,
}: {
  family: string;
  color: "w" | "b";
  games: PlayedGame[];
  data: Data | null;
  actions: Actions;
}) {
  const rep = useMemo(() => {
    if (!data) return undefined;
    const sans = games
      .filter((g) => g.family === family && g.color === color)
      .flatMap((g) => {
        try {
          return [parseGame(g.pgn)];
        } catch {
          return [];
        }
      });
    return studyRep(data.repertoires, family, color, sans);
  }, [data, games, family, color]);
  if (!rep) return <span className="tag warn">Study this</span>;
  return (
    <button
      type="button"
      className="tag warn study-btn"
      title={`Drill ${rep.name}`}
      onClick={(e) => {
        e.preventDefault(); // inside <summary>: don't open the details too
        actions.selectRep(rep.id);
        location.hash = "#drill";
      }}
    >
      Study this
    </button>
  );
}

// "Review", or once the game has been reviewed here, your accuracy in it (still a link to the review).
// For the account GitHub reviews (auto), an unreviewed game waits for it instead: nothing runs on this computer.
function ReviewLink({ g, auto }: { g: PlayedGame; auto: boolean }) {
  let acc: number | undefined;
  try {
    acc = savedAccuracy(parseGame(g.pgn), g.color);
  } catch {
    acc = undefined;
  }
  if (acc == null && auto)
    return (
      <span className="tag out" title="GitHub reviews new games every 15 minutes; the accuracy shows here once it's done">
        Queued
      </span>
    );
  return (
    <a
      className={`btn small-btn${acc != null ? " acc-btn" : ""}`}
      href={`#snap?pgn=${encodeURIComponent(g.pgn)}&color=${g.color}`}
      title={
        acc != null ? "Your accuracy in this game. Open the review" : undefined
      }
    >
      {acc != null ? `${acc.toFixed(1)}%` : "Review"}
    </a>
  );
}
