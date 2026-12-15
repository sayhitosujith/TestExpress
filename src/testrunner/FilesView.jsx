import { useEffect, useMemo, useState } from "react";
import { toTree } from "./workspaceFiles";
import { EmptyNote, Icon, PageHeader, Pill, button, card, muted, plural } from "./viewKit";

const KIND_LABEL = { page: "Page object", spec: "Spec", mobile: "Mobile spec" };

/** One row of the tree: a folder that opens and closes, or a file to show. */
function TreeNode({ node, depth, selected, onSelect, closed, onToggle }) {
  const pad = { paddingLeft: 8 + depth * 14 };
  const row = {
    ...pad,
    display: "flex",
    alignItems: "center",
    gap: 6,
    width: "100%",
    border: "none",
    background: "none",
    fontFamily: "inherit",
    fontSize: 12.5,
    textAlign: "left",
    padding: "5px 8px",
    borderRadius: 6,
    cursor: "pointer",
    color: "var(--tr-text-2)",
  };
  if (node.children) {
    const isClosed = closed.has(node.path);
    return (
      <>
        <button style={{ ...row, ...pad, fontWeight: 600 }} onClick={() => onToggle(node.path)} aria-expanded={!isClosed}>
          <Icon size={12}>{isClosed ? <path d="M9 6l6 6-6 6" /> : <path d="M6 9l6 6 6-6" />}</Icon>
          <Icon size={13}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></Icon>
          {node.name}
        </button>
        {!isClosed &&
          node.children.map((c) => (
            <TreeNode key={c.path} node={c} depth={depth + 1} selected={selected} onSelect={onSelect} closed={closed} onToggle={onToggle} />
          ))}
      </>
    );
  }
  const active = selected === node.path;
  return (
    <button
      style={{
        ...row,
        ...pad,
        paddingLeft: 26 + depth * 14,
        background: active ? "var(--tr-accent-bg-2)" : "none",
        color: active ? "var(--tr-text)" : "var(--tr-text-2)",
        fontWeight: active ? 700 : 500,
      }}
      onClick={() => onSelect(node.path)}
      aria-current={active ? "true" : undefined}
    >
      <Icon size={13}><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /></Icon>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{node.name}</span>
    </button>
  );
}

/**
 * Project → Explorer: the recorded tests as the files of a Playwright project
 * (shared page objects and one spec per test), browsable as a tree, each one
 * viewable, copyable and downloadable.
 *
 * Generated on the fly from the recordings rather than stored, so a file can
 * never be out of date with the test it came from.
 *
 * @param {object} props
 * @param {{path: string, source: string, kind: string, testId: string|null}[]} props.files from buildWorkspaceFiles.
 * @param {object[]} props.tests the recorded tests, to name the one a spec came from.
 * @param {(test: object) => void} props.onOpenTest opens a test in Test Explorer.
 * @param {(content: string, fileName: string, mime: string) => void} props.onDownload saves a file.
 */
export default function FilesView({ files, tests, onOpenTest, onDownload }) {
  const tree = useMemo(() => toTree(files), [files]);
  const [selected, setSelected] = useState(null);
  const [closed, setClosed] = useState(() => new Set());
  const [copied, setCopied] = useState(false);

  // Keep a selection that still exists; otherwise show the first spec, which is
  // what someone opening Explorer is most likely looking for.
  useEffect(() => {
    if (selected && files.some((f) => f.path === selected)) return;
    const first = files.find((f) => f.kind !== "page") || files[0];
    setSelected(first ? first.path : null);
  }, [files, selected]);

  const file = files.find((f) => f.path === selected) || null;
  const test = file && file.testId ? tests.find((t) => t.id === file.testId) : null;
  const toggle = (path) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(file.source);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const pages = files.filter((f) => f.kind === "page").length;
  const specs = files.length - pages;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: 0 }}>
      <PageHeader
        title="Explorer"
        subtitle={
          files.length
            ? `${plural(specs, "spec")} and ${plural(pages, "page object")}, generated from your recorded tests`
            : "The project's files, generated from your recorded tests"
        }
      />
      {!files.length ? (
        <EmptyNote>No files yet. Record a test and its spec and page objects appear here.</EmptyNote>
      ) : (
        <div className="tr-files-split" style={{ display: "grid", gridTemplateColumns: "minmax(220px, 300px) 1fr", gap: 14, alignItems: "start" }}>
          <nav className="tr-files-tree" style={{ ...card, padding: 8, maxHeight: "calc(100vh - 220px)", overflow: "auto" }} aria-label="Project files">
            {tree.map((n) => (
              <TreeNode key={n.path} node={n} depth={0} selected={selected} onSelect={setSelected} closed={closed} onToggle={toggle} />
            ))}
          </nav>
          {file && (
            <section style={{ ...card, padding: 0, minWidth: 0, display: "flex", flexDirection: "column" }} aria-label={file.path}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderBottom: "1px solid var(--tr-border)", flexWrap: "wrap" }}>
                <span style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12.5, color: "var(--tr-text)", fontWeight: 600, minWidth: 0, overflowWrap: "anywhere" }}>{file.path}</span>
                <Pill>{KIND_LABEL[file.kind]}</Pill>
                <span style={{ flex: 1 }} />
                {test && (
                  <button style={button} onClick={() => onOpenTest(test)} title={`Open "${test.name}" in Automation Tests`}>
                    Open test
                  </button>
                )}
                <button style={button} onClick={copy}>{copied ? "Copied" : "Copy"}</button>
                <button style={button} onClick={() => onDownload(file.source, file.path.split("/").pop(), "text/plain;charset=utf-8")}>
                  Download
                </button>
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: 14,
                  fontSize: 12,
                  lineHeight: 1.55,
                  fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                  color: "var(--tr-text-2)",
                  overflow: "auto",
                  maxHeight: "calc(100vh - 280px)",
                  whiteSpace: "pre",
                }}
              >
                {file.source}
              </pre>
            </section>
          )}
        </div>
      )}
      {files.length > 0 && <div style={muted}>Push these files to your repository from Project → Git.</div>}
    </div>
  );
}
