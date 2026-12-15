// The screenshot a report embeds for a failed run.
//
// Shared by the workspace report (Reports) and the one-run report a test case's
// Report button opens, so both show the same evidence for the same run.
import { KIND_IMAGE, loadShots, snapshotSrcDoc } from "../trShots";

// A DOM snapshot made safe to open anywhere.
//
// A snapshot is a live document, and it keeps every URL the real page used:
// <base href="http://localhost:3000/…"> plus relative src attributes for logos,
// avatars and icons. Inside the app that works, because the app is being served.
// In a report attached to an email it does not — the dev server is not running,
// nothing resolves, and every one of those images renders as a broken-image
// icon over the top of the evidence.
//
// So the references are removed rather than left to fail: the base goes, and
// every remote image becomes a transparent 1x1 that keeps its own width and
// height. The layout is unchanged and nothing is broken; the picture is simply
// missing the decorative parts, which is honest and quiet. Data URIs are kept —
// they are already self-contained.
const BLANK_PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const portableSnapshot = (doc) =>
  String(doc || "")
    // Nothing left to resolve against, and leaving it makes every relative URL
    // point at a host that is not there.
    .replace(/<base\b[^>]*>/gi, "")
    // Responsive sets would re-introduce the remote URLs the line below strips.
    .replace(/\ssrcset\s*=\s*"[^"]*"/gi, "")
    .replace(/\ssrcset\s*=\s*'[^']*'/gi, "")
    // Any src that is not already self-contained. `data:` survives; so does an
    // inline SVG, which is where most of this app's iconography lives.
    .replace(/(<img\b[^>]*?)\ssrc\s*=\s*"(?!data:)[^"]*"/gi, '$1 src="' + BLANK_PIXEL + '"')
    .replace(/(<img\b[^>]*?)\ssrc\s*=\s*'(?!data:)[^']*'/gi, '$1 src="' + BLANK_PIXEL + '"')
    // A CSS background pointing at the same dead host. Left in place it is only
    // an invisible failed request, but it is a request per element on a document
    // that should make none.
    .replace(/url\((\s*['"]?)(?!data:)[^)'"]*\1\s*\)/gi, "none");

// The evidence for one failed run, ready to embed.
//
// Failures only, and only the step that failed. A shot bundle holds a whole
// serialized page, so putting one against every step of every test would turn
// a report somebody emails into tens of megabytes — and nobody looks at the
// picture of a step that passed.
//
// The two kinds are genuinely different things and both have to survive the
// trip: the remote engine stores a JPEG, the in-page engine stores the DOM,
// which is rebuilt into a standalone document here rather than in the report
// so the file needs no knowledge of how a snapshot is put back together.
/**
 * The failed step's screenshot or DOM snapshot of a run, ready for reportDoc's
 * `shot` field; null for a passing run or when no usable capture was kept.
 *
 * @param {object|null} latest the run (its id keys the IndexedDB bundle).
 * @param {object[]|undefined} steps the step results the shot belongs to.
 * @returns {Promise<object|null>}
 */
export async function failedRunShot(latest, steps) {
  if (!latest || latest.status !== "failed" || !latest.id) return null;
  const bundle = await loadShots(latest.id);
  if (!bundle || !bundle.steps) return null;
  // The failing step's own shot, falling back to whatever the bundle has —
  // older runs stored the shot under a different index than the one the step
  // list now reports, and a picture of the wrong step still beats none.
  const failedAt = (steps || []).findIndex((s) => s && s.status === "failed");
  const keys = Object.keys(bundle.steps);
  const pick = bundle.steps[failedAt] ? String(failedAt) : keys[0];
  const shot = pick == null ? null : bundle.steps[pick];
  if (!shot) return null;
  // A capture can be present but empty — a canvas the encoder could not read
  // gives back a bare "data:," and a snapshot taken mid-navigation serialises
  // to a shell with nothing in the body. Dropped here rather than embedded and
  // then hidden by the report, because a megabyte of unusable snapshot in a
  // file somebody emails is worse than no screenshot.
  const usableImage =
    shot.kind === KIND_IMAGE && String(shot.dataUrl || "").startsWith("data:image/") && shot.dataUrl.length > 64;
  const usableDom = shot.kind !== KIND_IMAGE && !!(shot.html || "").replace(/<[^>]*>/g, "").trim();
  if (!usableImage && !usableDom) return null;
  return {
    stepIndex: Number(pick),
    kind: shot.kind,
    w: shot.w || null,
    h: shot.h || null,
    // One or the other, never both.
    dataUrl: shot.kind === KIND_IMAGE ? shot.dataUrl || null : null,
    srcdoc: shot.kind === KIND_IMAGE ? null : portableSnapshot(snapshotSrcDoc(shot, bundle.css)),
  };
}
