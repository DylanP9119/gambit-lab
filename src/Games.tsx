import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  fetchGames,
  needsWork,
  openingStats,
  type PlayedGame,
} from "./chesscom.ts";
import { sideName } from "./ui.tsx";
import { parseGame, savedAccuracy, mergeAccuracy } from "./game.ts";

const USER_KEY = "gambit-lab-chesscom-user";
const MONTHS = 3;
const RECENT = 30;
// Written by .github/workflows/review.yml every half hour, from GitHub's servers (no need to keep this page open).
const REVIEWS_URL =
  "https://raw.githubusercontent.com/DylanP9119/gambit-lab/reviews/reviews-2.json";
const RECHECK_MS = 5 * 60_000; // look for new games this often while My games is open

// Your chess.com games: how you score in each opening, and a full review of any finished game.
export function Games() {
  const [user, setUser] = useState(() => localStorage.getItem(USER_KEY) ?? "");
  const [games, setGames] = useState<PlayedGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  async function load(name = user.trim()) {
    ctrl.current?.abort();
    const c = (ctrl.current = new AbortController());
    setError(null);
    setBusy(true);
    try {
      const gs = await fetchGames(name, MONTHS, c.signal);
      localStorage.setItem(USER_KEY, name);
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
      if (name && !document.hidden) load(name);
    }, RECHECK_MS);
    return () => {
      clearInterval(t);
      ctrl.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useGitHubReviews(games);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    load();
  };
  const stats = games ? openingStats(games) : [];

  return (
    <main className="main">
      <section className="left">
        <div className="titlebar">
          <div className="titles">
            <span className="kicker">CHESS.COM · LAST {MONTHS} MONTHS</span>
            <h1>My games</h1>
          </div>
        </div>

        <form className="panel" onSubmit={submit}>
          <div className="form-row">
            <label>
              chess.com username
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

        {games && (
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Your openings</span>
              <span className="mono muted small">
                {games.length} games · score = wins + half the draws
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
                    {s.games} · +{s.win} ={s.draw} −{s.loss}
                  </span>
                  <span
                    className={`tag ${s.score >= 55 ? "book" : s.score < 45 ? "bad" : "out"}`}
                  >
                    {s.score}%
                  </span>
                  {needsWork(s) && <span className="tag warn">Study this</span>}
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
                  vs {g.opponent} ({g.opponentRating}) as {sideName(g.color)} ·{" "}
                  {g.timeClass} · {new Date(g.end).toLocaleDateString()}
                  <br />
                  <span className="muted small">{g.opening}</span>
                </span>
                <ReviewLink g={g} />
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">
            Enter your chess.com username to see your games. Only finished games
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
}

// "Review", or once the game has been reviewed here, your accuracy in it (still a link to the review).
function ReviewLink({ g }: { g: PlayedGame }) {
  let acc: number | undefined;
  try {
    acc = savedAccuracy(parseGame(g.pgn), g.color);
  } catch {
    acc = undefined;
  }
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
