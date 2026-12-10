import { useEffect, useState } from "react";
import { startPageOf } from "../api/storyTest";
import { button, input, muted, primaryButton } from "./viewKit";

const labelStyle = { fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--tr-dim)" };

/**
 * Creating or editing a project: its name, and the address of the app it tests.
 *
 * The address is where every new test in the project starts — a recording
 * opens on it, and a test written from a story reads that page first — so
 * nobody has to type it into each test, and a generated test is not written
 * blind for want of it. Optional, because some projects test an API only.
 *
 * Stored in the portable form the recorder stores: a bare path when the page is
 * on this app's own origin, so the same project runs against any deployment.
 *
 * @param {object} props
 * @param {{name: string, url?: string}|null} props.value the project to edit, or null for a new one.
 * @param {(fields: {name: string, url: string}) => void} props.onSave
 * @param {() => void} props.onClose
 */
export default function ProjectDialog({ value, onSave, onClose }) {
  const [name, setName] = useState(value ? value.name : "");
  const [url, setUrl] = useState(value ? value.url || "" : "");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const page = url.trim() ? startPageOf(url, window.location.origin) : null;
  const badUrl = !!url.trim() && !page;
  const ready = !!name.trim() && !badUrl;
  const field = { ...input, width: "100%", boxSizing: "border-box", fontSize: 13 };

  const submit = (e) => {
    e.preventDefault();
    if (ready) onSave({ name: name.trim(), url: page ? page.startPath : "" });
  };

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, zIndex: 110, background: "rgba(2,6,23,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={value ? `Edit project ${value.name}` : "New project"}
        onSubmit={submit}
        style={{ width: 460, maxWidth: "96vw", display: "flex", flexDirection: "column", gap: 14, padding: 20, background: "var(--tr-bg)", border: "1px solid var(--tr-border-strong)", borderRadius: 14, boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}
      >
        <div style={{ fontSize: 15, fontWeight: 800, color: "var(--tr-text)" }}>{value ? "Edit project" : "New project"}</div>

        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={labelStyle}>Project name</span>
          <input autoFocus style={field} placeholder="e.g. Patient Portal" value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={labelStyle}>URL</span>
          <input style={field} placeholder="https://staging.example.com" value={url} onChange={(e) => setUrl(e.target.value)} />
          <span style={badUrl ? { ...muted, color: "var(--tr-rec)" } : muted}>
            {badUrl
              ? "That is not an address that can be opened."
              : "Where new tests in this project start. A recording opens here, and a test written from a story reads this page first. Optional."}
          </span>
        </label>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" style={button} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" style={{ ...primaryButton, opacity: ready ? 1 : 0.5 }} disabled={!ready}>
            {value ? "Save" : "Create project"}
          </button>
        </div>
      </form>
    </div>
  );
}
