import { useState } from "react";
import { jiraBranch, jiraComment, pullRequestText, runLine } from "./jiraArtifacts";
import { openPullRequest, pushFiles } from "../api/git";
import { commentOnJira } from "../api/jira";

const box = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: "8px 10px",
  margin: "0 0 8px",
  border: "1px solid var(--tr-accent-line)",
  background: "var(--tr-accent-bg)",
  borderRadius: 10,
  fontSize: 11.5,
  lineHeight: 1.45,
};
const row = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" };
const num = (done) => ({
  width: 18,
  height: 18,
  borderRadius: 999,
  display: "inline-grid",
  placeItems: "center",
  fontSize: 10,
  fontWeight: 800,
  flex: "none",
  color: done ? "#fff" : "var(--tr-dim)",
  background: done ? "var(--tr-accent)" : "transparent",
  border: done ? "none" : "1px solid var(--tr-border-strong)",
});
const btn = (enabled) => ({
  border: "1px solid var(--tr-border-strong)",
  background: "var(--tr-panel)",
  color: "var(--tr-text-2)",
  borderRadius: 7,
  padding: "3px 9px",
  fontSize: 11,
  fontWeight: 700,
  cursor: enabled ? "pointer" : "not-allowed",
  opacity: enabled ? 1 : 0.45,
});
const link = { color: "var(--tr-accent)", fontWeight: 700 };
const dim = { color: "var(--tr-dim)" };
const warn = { color: "var(--tr-rec)", whiteSpace: "pre-wrap" };

/** Saves a string as a file, the way every other export here does. */
function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/html;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The Jira test flow, shown in the recorder for a test written from an issue:
 * generated → run → report → pull request, each a step the tester takes.
 *
 * Opening the pull request also comments on the issue. A failed comment does
 * not undo the pull request; it is reported with its own retry, because the
 * pull request is the thing that matters and it already exists.
 *
 * @param {object} props
 * @param {{key: string, url: string, summary?: string}} props.issue the Jira issue.
 * @param {object} props.test the test as it stands in the recorder.
 * @param {object|null} props.run the latest run report from this recorder, if any.
 * @param {boolean} props.playing a run is under way.
 * @param {() => void} props.onRun starts a run.
 * @param {() => string|null} props.reportHtml the latest run as a report document.
 * @param {(reportHtml: string|null) => {path: string, source: string}[]} props.files
 *   the pull request's files.
 */
export default function JiraFlow({ issue, test, run, playing, onRun, reportHtml, files }) {
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [pr, setPr] = useState(null);
  const [comment, setComment] = useState(null); // { ok, url?, error? }

  const ran = !!run && !playing;

  const leaveComment = async (prUrl) => {
    try {
      const c = await commentOnJira(issue.key, jiraComment({ test, run, prUrl }));
      setComment({ ok: true, url: c.url });
    } catch (e) {
      setComment({ ok: false, error: e.message });
    }
  };

  const openPr = async () => {
    setErr(null);
    setComment(null);
    try {
      setBusy("Pushing the test…");
      const list = files(reportHtml());
      const branch = jiraBranch(issue.key);
      await pushFiles({ branch, message: `${issue.key}: ${test.name}`, files: list });
      setBusy("Opening the pull request…");
      const opened = await openPullRequest({ branch, ...pullRequestText({ issue, test, run, files: list }) });
      setPr(opened);
      setBusy(`Commenting on ${issue.key}…`);
      await leaveComment(opened.url);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };

  const saveReport = () => {
    const html = reportHtml();
    if (html) download(html, `${issue.key}-report.html`);
  };

  return (
    <div style={box}>
      <div style={row}>
        <span style={num(true)}>1</span>
        <span>
          Written from{" "}
          <a href={issue.url} target="_blank" rel="noreferrer" style={link}>
            {issue.key}
          </a>
          {issue.summary ? <span style={dim}> · {issue.summary}</span> : null}
        </span>
      </div>

      <div style={row}>
        <span style={num(ran)}>2</span>
        <button type="button" style={btn(!playing)} disabled={playing} onClick={onRun}>
          {playing ? "Running…" : run ? "↻ Run again" : "▶ Run"}
        </button>
        <span style={run && run.status === "failed" ? warn : dim}>{playing ? "" : runLine(run)}</span>
      </div>

      <div style={row}>
        <span style={num(ran)}>3</span>
        <button type="button" style={btn(ran)} disabled={!ran} onClick={saveReport} title={ran ? "" : "Run the test first"}>
          ⬇ Report
        </button>
        <span style={dim}>{ran ? "Also added to the pull request." : "After a run."}</span>
      </div>

      <div style={row}>
        <span style={num(!!pr)}>4</span>
        <button
          type="button"
          style={btn(ran && !busy)}
          disabled={!ran || !!busy}
          onClick={openPr}
          title={ran ? `Push to ${jiraBranch(issue.key)}, open a pull request and comment on ${issue.key}` : "Run the test first: the pull request carries its report"}
        >
          {pr ? "↻ Update PR" : "⇪ Open PR"}
        </button>
        {busy && <span style={{ color: "var(--tr-info)", fontWeight: 700 }}>⏳ {busy}</span>}
        {!busy && pr && (
          <a href={pr.url} target="_blank" rel="noreferrer" style={link}>
            Pull request #{pr.number}
          </a>
        )}
        {!busy && !pr && <span style={dim}>{`Branch ${jiraBranch(issue.key)}, plus a comment on ${issue.key}.`}</span>}
      </div>

      {comment && comment.ok && (
        <div style={dim}>
          ✓ Commented on{" "}
          <a href={comment.url} target="_blank" rel="noreferrer" style={link}>
            {issue.key}
          </a>
          .
        </div>
      )}
      {comment && !comment.ok && (
        <div style={row}>
          <span style={warn}>⚠ The pull request is open, but the Jira comment failed: {comment.error}</span>
          <button type="button" style={btn(!busy)} disabled={!!busy} onClick={() => leaveComment(pr.url)}>
            Retry comment
          </button>
        </div>
      )}
      {err && <div style={warn}>⚠ {err}</div>}
    </div>
  );
}
