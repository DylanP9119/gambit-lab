import { useState, type FormEvent } from 'react';
import { parsePgn, movetext } from './pgn.ts';
import { addLine, type Repertoire } from './repertoire.ts';
import { dueCount } from './srs.ts';
import type { Data, Actions } from './store.ts';
import { sideName } from './ui.tsx';

export function Repertoires({ data, actions }: { data: Data; actions: Actions }) {
  const rep = data.repertoires.find((r) => r.id === data.repId);
  const now = Date.now();

  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get('name')).trim();
    if (!name) return;
    const r: Repertoire = {
      id: crypto.randomUUID(),
      name,
      eco: String(f.get('eco')).trim().toUpperCase(),
      color: f.get('color') === 'b' ? 'b' : 'w',
      ideas: '',
      lines: [],
      notes: {},
    };
    actions.saveRep(r);
    actions.selectRep(r.id);
    e.currentTarget.reset();
  }

  return (
    <main className="main">
      <section className="left">
        <div className="titlebar">
          <div className="titles">
            <span className="kicker">{data.repertoires.length} REPERTOIRES · SAVED IN THIS BROWSER</span>
            <h1>Repertoires</h1>
          </div>
        </div>

        <div className="rep-grid">
          {data.repertoires.map((r) => {
            const s = data.stats[r.id];
            const acc = s && s.right + s.wrong ? `${Math.round((100 * s.right) / (s.right + s.wrong))}% accuracy` : 'not drilled yet';
            return (
              <div key={r.id} className={`panel rep-card ${r.id === data.repId ? 'selected' : ''}`}>
                <span className="kicker">
                  {r.eco || '—'} · YOU PLAY {sideName(r.color).toUpperCase()}
                  {r.folder && ` · ${r.folder.toUpperCase()}`}
                  {r.rank && ` · GAMBIT #${r.rank} · ${(r.games ?? 0).toLocaleString()} MASTER GAMES`}
                </span>
                <span className="panel-title">{r.name}</span>
                <span className="muted small">
                  {r.lines.length} lines · {dueCount(r.lines, data.cards, now)} due · {acc}
                </span>
                <div className="controls">
                  <a className="btn primary" href="#drill" onClick={() => actions.selectRep(r.id)}>
                    Drill
                  </a>
                  <a className="btn" href="#explore" onClick={() => actions.selectRep(r.id)}>
                    Explore
                  </a>
                  <button type="button" className="btn" onClick={() => actions.selectRep(r.id)} disabled={r.id === data.repId}>
                    {r.id === data.repId ? 'Editing' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => confirm(`Delete “${r.name}” and its ${r.lines.length} lines? This can't be undone.`) && actions.deleteRep(r.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form className="panel" onSubmit={create}>
          <span className="panel-title">New repertoire</span>
          <div className="form-row">
            <label>
              Name
              <input name="name" required placeholder="e.g. London System" />
            </label>
            <label>
              ECO
              <input name="eco" placeholder="D02" maxLength={3} size={4} />
            </label>
            <label>
              You play
              <select name="color" className="select">
                <option value="w">White</option>
                <option value="b">Black</option>
              </select>
            </label>
            <button type="submit" className="btn primary">
              Create
            </button>
          </div>
        </form>
      </section>

      <aside className="right">{rep ? <RepDetail key={rep.id} rep={rep} data={data} actions={actions} /> : <p className="muted">No repertoire selected.</p>}</aside>
    </main>
  );
}

function RepDetail({ rep, data, actions }: { rep: Repertoire; data: Data; actions: Actions }) {
  const [pgn, setPgn] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function importPgn() {
    let parsed;
    try {
      parsed = parsePgn(pgn);
    } catch (e) {
      return setMessage({ ok: false, text: (e as Error).message });
    }
    if (!parsed.lines.length) return setMessage({ ok: false, text: 'No moves found in that PGN.' });
    let next: Repertoire = { ...rep, notes: { ...parsed.notes, ...rep.notes } };
    let added = 0;
    const skipped: string[] = [];
    for (const moves of parsed.lines) {
      const r = addLine(next, moves);
      if (r.ok) {
        next = r.rep;
        added++;
      } else skipped.push(r.message);
    }
    actions.saveRep(next);
    setMessage({
      ok: added > 0,
      text: `Imported ${added} of ${parsed.lines.length} lines.${skipped.length ? ` Skipped ${skipped.length}: ${skipped[0]}` : ''}`,
    });
    if (added) setPgn('');
  }

  function removeLine(id: string, name: string) {
    if (confirm(`Remove the line “${name}”?`)) actions.saveRep({ ...rep, lines: rep.lines.filter((l) => l.id !== id) });
  }

  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <span className="panel-title">{rep.name}</span>
          <span className="mono muted small">{rep.lines.length} lines</span>
        </div>
        {rep.lines.length === 0 && <p className="muted">No lines yet. Import a PGN below, or play moves in the Explore tree and press “Add line”.</p>}
        {rep.lines.map((l) => {
          const card = data.cards[l.id];
          return (
            <div key={l.id} className="line-item">
              <div className="line-text">
                <span>{l.name}</span>
                <span className="mono muted small">{movetext(l.moves)}</span>
                <span className="muted small">{card ? `next review ${new Date(card.due).toLocaleDateString()}` : 'new'}</span>
              </div>
              <button type="button" className="btn ghost small-btn" onClick={() => removeLine(l.id, l.name)} aria-label={`Remove ${l.name}`}>
                Remove
              </button>
            </div>
          );
        })}
      </div>

      <div className="panel">
        <label className="panel-title" htmlFor="pgn">
          Import PGN
        </label>
        <p className="muted small">
          Every variation becomes a line. {'{Comments}'} become move notes. A variation whose first move is marked ? or ?? is kept as a
          “wrong move” explanation instead of a line.
        </p>
        <textarea id="pgn" className="mono" rows={6} value={pgn} onChange={(e) => setPgn(e.target.value)} placeholder="1.e4 c5 2.Nf3 d6 (2...Nc6 3.Bb5) 3.d4 *" />
        <button type="button" className="btn" onClick={importPgn} disabled={!pgn.trim()}>
          Import into {rep.name}
        </button>
        {message && (
          <p className={message.ok ? 'notice' : 'error'} role="status">
            {message.text}
          </p>
        )}
      </div>
    </>
  );
}
