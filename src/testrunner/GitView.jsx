import { useCallback, useEffect, useState } from "react";
import { getBranches, getCommits, getGitStatus, pushFiles } from "../api/git";
import { EmptyNote, PageHeader, Pill, ago, button, card, cardTitle, input, muted, plural, primaryButton, td, th } from "./viewKit";

/** A branch name nobody has used yet today, so a second push does not pile onto the first by accident. */
const suggestedBranch = () => `testexpress/tests-${new Date().toISOString().slice(0, 10)}`;

/** An external link that opens in a new tab. */
const Ext = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer" style={{ color: "var(--tr-accent)", fontWeight: 600 }}>
    {children}
  </a>
);

/**
 * Project → Git: the repository connected in Settings → Connectors → GitHub.
 * Push the generated tests (the files in Project → Explorer) to a branch as
 * one commit, then open a pull request on GitHub; browse branches and their
 * recent commits.
 *
 * Pushing never targets the default branch; the server refuses it, and the
 * change reaches it through a reviewed pull request.
 *
 * @param {object} props
 * @param {{path: string, source: string}[]} props.files from buildWorkspaceFiles.
 * @param {boolean} props.canConnect whether this account may set up connectors.
 * @param {() => void} props.onOpenConnectors opens Settings where GitHub is connected.
 */
export default function GitView({ files, canConnect, onOpenConnectors }) {
  const [repo, setRepo] = useState(null);
  const [error, setError] = useState(null);
  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState("");
  const [commits, setCommits] = useState(null);
  const [target, setTarget] = useState(suggestedBranch);
  const [message, setMessage] = useState("Update generated tests");
  const [pushing, setPushing] = useState(false);
  const [pushed, setPushed] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const s = await getGitStatus();
      setRepo(s);
      if (!s.connected) return;
      const list = await getBranches();
      setBranches(list);
      setBranch((b) => (list.some((x) => x.name === b) ? b : s.defaultBranch));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!branch) return undefined;
    let live = true;
    setCommits(null);
    getCommits(branch)
      .then((list) => live && setCommits(list))
      .catch((err) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [branch]);

  const push = async () => {
    setPushing(true);
    setPushed(null);
    setError(null);
    try {
      const result = await pushFiles({ branch: target.trim(), message, files: files.map(({ path, source }) => ({ path, source })) });
      setPushed(result);
      if (result.changed) {
        setBranch(result.branch);
        await load();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPushing(false);
    }
  };

  const isDefault = repo && repo.connected && target.trim() === repo.defaultBranch;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader
        title="Git"
        subtitle={repo && repo.connected ? <>Connected to <Ext href={repo.url}>{repo.repo}</Ext></> : "Push your generated tests to a repository"}
      >
        <button style={button} onClick={load}>Refresh</button>
      </PageHeader>

      {error && <div style={{ ...muted, fontSize: 12.5, color: "var(--tr-rec)" }}>{error}</div>}

      {!repo ? (
        !error && <EmptyNote>Checking the repository…</EmptyNote>
      ) : !repo.connected ? (
        <div style={{ ...card, padding: 24, display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
          <div style={cardTitle}>No repository connected</div>
          <div style={{ fontSize: 13, color: "var(--tr-text-2)" }}>{repo.reason}</div>
          {canConnect && (
            <button style={primaryButton} onClick={onOpenConnectors}>Open Connectors</button>
          )}
        </div>
      ) : (
        <>
          <section style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }} aria-label="Push generated tests">
            <div style={cardTitle}>Push generated tests</div>
            <div style={muted}>
              {plural(files.length, "file")} from Project → Explorer, as one commit. Files already in the repository that are not in this list are left alone.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 1fr) minmax(200px, 2fr) auto", gap: 8, alignItems: "center" }}>
              <input style={input} value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Branch" placeholder="Branch" />
              <input style={input} value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Commit message" placeholder="Commit message" />
              <button
                style={{ ...primaryButton, opacity: pushing || !files.length || isDefault ? 0.6 : 1 }}
                disabled={pushing || !files.length || isDefault || !target.trim()}
                onClick={push}
              >
                {pushing ? "Pushing…" : `Push ${plural(files.length, "file")}`}
              </button>
            </div>
            {isDefault && (
              <div style={{ ...muted, color: "var(--tr-warn)" }}>
                Pick another branch: changes reach {repo.defaultBranch} through a pull request.
              </div>
            )}
            {pushed && (
              <div style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>
                {pushed.changed ? (
                  <>
                    {pushed.created ? "Created" : "Updated"} <b>{pushed.branch}</b>. <Ext href={pushed.commitUrl}>View commit</Ext> ·{" "}
                    <Ext href={pushed.compareUrl}>Open a pull request</Ext>
                  </>
                ) : (
                  <>Nothing to push: <b>{pushed.branch}</b> already has these files.</>
                )}
              </div>
            )}
          </section>

          <section style={card} aria-label="Commits">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
              <div style={cardTitle}>Commits</div>
              <select style={input} value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Branch">
                {branches.map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                    {b.isDefault ? " (default)" : ""}
                  </option>
                ))}
              </select>
              <span style={muted}>{branches.length} {branches.length === 1 ? "branch" : "branches"}</span>
              {branches.find((b) => b.name === branch && b.protected) && <Pill>Protected</Pill>}
            </div>
            {!commits ? (
              <div style={muted}>Loading…</div>
            ) : !commits.length ? (
              <div style={muted}>No commits on this branch.</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={th}>Message</th>
                    <th style={th}>Author</th>
                    <th style={th}>When</th>
                    <th style={th}>Commit</th>
                  </tr>
                </thead>
                <tbody>
                  {commits.map((c) => (
                    <tr key={c.sha}>
                      <td style={{ ...td, color: "var(--tr-text)" }}>{c.message}</td>
                      <td style={td}>{c.author}</td>
                      <td style={td}>{ago(Date.parse(c.date))}</td>
                      <td style={{ ...td, fontFamily: "ui-monospace, Menlo, monospace" }}>
                        <Ext href={c.url}>{c.sha.slice(0, 7)}</Ext>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
