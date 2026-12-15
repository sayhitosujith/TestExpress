import { useEffect, useMemo, useRef, useState } from "react";
import { FiEdit2, FiEye, FiFileText, FiTrash2 } from "react-icons/fi";
import { startPageOf } from "../api/storyTest";
import AutomateDialog from "./AutomateDialog";
import HealDialog from "./HealDialog";
import PipelineStrip from "./PipelineStrip";
import PlanDialog from "./PlanDialog";
import { healTest, planStepsForCase, writeTestForCase } from "./caseAgents";
import { applyHeal, autoHealable, environmentFailure, failureOf, stagesOf } from "./casePipeline";
import { loadAutoHeal } from "./autoHealPref";
import CaseDialog from "./CaseDialog";
import NewFolderForm from "./NewFolderForm";
import QaseImportDialog from "./QaseImportDialog";
import { isQaseCsvHeader, mergeQaseCases, parseQaseCsv } from "./qaseImport";
import {
  AUTOMATION,
  PRIORITIES,
  REVIEWS,
  SOURCES,
  STATUSES,
  TYPES,
  UNCATEGORIZED,
  automationOf,
  caseRuns,
  caseStats,
  casesFromCsv,
  casesFromTests,
  duplicatePairs,
  linkByTitle,
  mergeDuplicates,
  casesToCsv,
  createCase,
  filterCases,
  normalizeCase,
  optionOf,
  parseCsv,
  stampLink,
  stampStepChanges,
} from "./testCases";
import { getPeople } from "../api/corporate";
import { singleRunReport } from "./jiraArtifacts";
import { toReportHtml } from "./reportDoc";
import { failedRunShot } from "./reportShot";
import { browserLabel } from "../trRemote";
import { CASES_KEY, loadCases, loadPlans, persistCases, persistPlans } from "./store";
import { addCasesToPlan } from "./planModel";
import { EmptyNote, Pill, Verdict, button, card, input, muted, plural, primaryButton, td, th } from "./viewKit";

// Rows per page of the case table.
const PAGE_SIZE = 10;

/**
 * Test Management → Test Cases: the written test cases, organised in folders,
 * filtered, edited in bulk, and moved in and out as CSV.
 *
 * Owns the cases' storage (./store, mirrored to the database by dbSync).
 * Folders are the runner's suites, so a case and the recorded test that
 * automates it are filed in the same place.
 *
 * @param {object} props
 * @param {object[]} props.tests recorded tests, for linking and executions.
 * @param {Object<string, object[]>} props.runs run history per recorded test id.
 * @param {{id: string, name: string}[]} props.folders every suite, as "Project › Suite".
 * @param {string|null} props.userEmail who is creating cases.
 * @param {(step: object) => string} props.describeStep one line for a recorded step.
 * @param {(test: object) => void} props.onOpenTest opens a recorded test in Test Explorer.
 * @param {(project: object, suites: object[], only: Set<number>) => Map<number, string>} props.onQaseFolders
 *   creates or updates the folders for a Qase project (for the suites in `only`);
 *   answers the folder id for each of those Qase suite ids.
 * @param {{id: string, name: string}[]} props.projects the projects a new folder can go in.
 * @param {(folder: {projectId: string|null, projectName: string, name: string}) => string} props.onCreateFolder
 *   creates a folder (a suite, in a new project when projectId is null); answers its id.
 * @param {(folderId: string, name: string) => void} props.onRenameFolder renames a folder (its suite).
 * @param {(folderIds: string[]) => void} props.onDeleteFolders deletes folders in one write; their recorded tests become unfiled.
 * @param {(tests: object[], label: string) => void} props.onRun plays recorded tests back as one batch; each run lands in `runs`.
 * @param {(testIds: string[]) => void} props.onDeleteTests deletes recorded tests with their run history.
 * @param {(byId: Object<string, string>) => void} props.onSetStartUrls sets linked tests' start pages from their cases' URLs.
 * @param {(test: object, onSaved: (saved: object) => void) => void} props.onRecord opens the recorder on `test` (a new, empty one, or a case's automated test to edit); onSaved is called with it once it is saved.
 * @param {(testId: string, steps: object[], note: string) => void} props.onUpdateSteps saves a test's steps (an accepted AI heal).
 * @param {boolean} props.runBusy true while a recording or another batch is running, when a new run cannot start.
 */
export default function TestCasesView({ tests, runs, folders, projects, userEmail, describeStep, onOpenTest, onQaseFolders, onCreateFolder, onRenameFolder, onDeleteFolders, onAddTests, onRun, onRecord, onSetStartUrls, onUpdateSteps, onDeleteTests, runBusy }) {
  const [cases, setCases] = useState(() => loadCases().map(normalizeCase));
  const [filters, setFilters] = useState({});
  const [selected, setSelected] = useState(() => new Set());
  const [dialog, setDialog] = useState(null); // null | { id|null, mode }
  const [automating, setAutomating] = useState(null); // null, or the manual cases being automated with AI
  const [planning, setPlanning] = useState(false);
  const [healing, setHealing] = useState(null); // null | { test, failure, runFrom, initial? }
  // Tests in an auto-heal loop: test id -> { attempt, original, failure, runFrom }.
  // A ref, not state: it steers what happens when a run lands, never what renders.
  const autoHealing = useRef({});
  const [stageBusy, setStageBusy] = useState({}); // case id -> the pipeline stage running for it
  // Pipeline runs waiting for their result: test id -> { after }. When the run
  // lands in `runs` and failed, the heal dialog opens on it.
  const [awaitingRun, setAwaitingRun] = useState({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [qaseOpen, setQaseOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null); // folder id being renamed
  // The organisation's people, for "Assigned to". Until they load, or if the
  // call fails, it is just the signed-in user, so assigning to yourself always works.
  const [people, setPeople] = useState(() => (userEmail ? [{ email: userEmail.toLowerCase(), name: "" }] : []));
  useEffect(() => {
    let live = true;
    getPeople()
      .then((list) => live && Array.isArray(list) && list.length && setPeople(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Creates the folder, then shows it: a folder you just made is the one you want to file into.
  const createFolder = (folder) => {
    const id = onCreateFolder(folder);
    setNewFolderOpen(false);
    setFilters((f) => ({ ...f, folder: id }));
    setNote({ ok: true, text: `Created folder ${folder.name}. Select cases and use Move to folder to file them.` });
  };
  const [note, setNote] = useState(null); // { ok, text }
  const fileRef = useRef(null);

  // The database sync can rewrite the list from another tab or machine.
  useEffect(() => {
    const reload = (e) => {
      if (!e || e.key === CASES_KEY) setCases(loadCases().map(normalizeCase));
    };
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  const testIds = useMemo(() => new Set((tests || []).map((t) => t.id)), [tests]);
  const folderIds = useMemo(() => new Set(folders.map((f) => f.id)), [folders]);
  const folderName = (id) => (folders.find((f) => f.id === id) || { name: "" }).name;
  const stats = caseStats(cases, testIds);
  const shown = useMemo(() => filterCases(cases, filters, testIds, folderIds), [cases, filters, testIds, folderIds]);
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  // A new filter starts from the first page; it is a different list.
  useEffect(() => setPage(1), [filters]);
  // Deleting the last rows of the last page would otherwise leave an empty page.
  useEffect(() => setPage((p) => Math.min(p, pageCount)), [pageCount]);
  const pageRows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const allTags = useMemo(() => [...new Set(cases.flatMap((c) => c.tags))].sort(), [cases]);
  // Everyone a case can be assigned to: the organisation, plus anybody a case
  // is already assigned to who has since left it, so their cases stay findable.
  const assignees = useMemo(() => {
    const byEmail = new Map(people.map((p) => [p.email, p]));
    cases.forEach((c) => c.assignee && !byEmail.has(c.assignee) && byEmail.set(c.assignee, { email: c.assignee, name: "" }));
    return [...byEmail.values()].map((p) => ({ value: p.email, label: p.name ? `${p.name} (${p.email})` : p.email }));
  }, [people, cases]);
  const personName = (email) => {
    const p = people.find((x) => x.email === email);
    return (p && p.name) || email;
  };

  /** Writes the list through storage; answers whether it was saved. */
  const commit = (next, message) => {
    // Every save comes through here, so this is where a steps edit is noticed.
    next = stampStepChanges(cases, next, Date.now());
    const reason = persistCases(next);
    if (reason) {
      setNote({ ok: false, text: reason });
      return false;
    }
    setCases(next);
    if (message) setNote({ ok: true, text: message });
    return true;
  };

  const saveCase = (fields) => {
    const now = Date.now();
    const existing = dialog && dialog.id ? cases.find((c) => c.id === dialog.id) : null;
    const record = existing
      ? normalizeCase(stampLink(existing, { ...existing, ...fields, updatedAt: now }, now))
      : createCase(fields, cases, userEmail, now);
    // Closes on success, leaving the confirmation on the page; on a failed save
    // the dialog stays open with the edits, so nothing typed is lost.
    if (commit(existing ? cases.map((c) => (c.id === record.id ? record : c)) : [record, ...cases], existing ? `✓ Saved ${record.key}: ${record.title}` : `✓ Created ${record.key}: ${record.title}`)) {
      setDialog(null);
    }
  };

  // Deletes folders but never what is in them: their cases lose their folder
  // (shown under All Test Cases) and their recorded tests move to Unfiled.
  // One path for one folder or many, so both keep the same promise.
  const deleteFolders = (list) => {
    if (!list.length) return false;
    const ids = new Set(list.map((f) => f.id));
    const inCases = cases.filter((c) => ids.has(c.folderId));
    const inTests = (tests || []).filter((t) => ids.has(t.suiteId)).length;
    const kept = [inCases.length && plural(inCases.length, "test case"), inTests && plural(inTests, "recorded test")].filter(Boolean);
    const what = list.length === 1 ? `folder "${list[0].name}"` : plural(list.length, "folder");
    const warning = kept.length ? `\n\n${list.length === 1 ? "Its" : "Their"} ${kept.join(" and ")} will be kept, without a folder.` : "";
    if (!window.confirm(`Delete ${what}?${warning}`)) return false;
    if (inCases.length) {
      const now = Date.now();
      if (!commit(cases.map((c) => (ids.has(c.folderId) ? { ...c, folderId: null, updatedAt: now } : c)))) return false;
    }
    onDeleteFolders([...ids]);
    setFilters((f) => (ids.has(f.folder) ? { ...f, folder: "" } : f));
    setNote({ ok: true, text: `✓ Deleted ${list.length === 1 ? `folder ${list[0].name}` : plural(list.length, "folder")}` });
    return true;
  };

  // Folder bulk selection: null when not selecting, else the picked folder ids.
  const [folderPick, setFolderPick] = useState(null);
  const togglePick = (id) =>
    setFolderPick((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // "Empty" means nothing would lose its folder: no cases and no recorded tests.
  const isEmptyFolder = (f) => !cases.some((c) => c.folderId === f.id) && !(tests || []).some((t) => t.suiteId === f.id);
  const deletePicked = () => {
    if (deleteFolders(folders.filter((f) => folderPick.has(f.id)))) setFolderPick(null);
  };

  /**
   * Files a test the AI wrote for a case and links it as the case's Automated
   * by. Answers why it could not, or null. Read fresh from storage rather than
   * from state: the dialog links one case per generated test, and state
   * captured when the batch started would undo each link with the next.
   */
  const automateCase = (c, test) => {
    const reason = onAddTests([test]);
    if (reason) return reason;
    return linkCase(c, test) ? null : "The test was saved, but the case could not be linked: browser storage is full.";
  };
  /** Links a saved test as the case's Automated by; answers whether it was stored. */
  const linkCase = (c, test, message) => {
    const now = Date.now();
    const fresh = loadCases().map(normalizeCase);
    const next = fresh.map((x) => (x.id === c.id ? stampLink(x, { ...x, linkedTestId: test.id, updatedAt: now }, now) : x));
    return commit(next, message);
  };
  const selectedManual = cases.filter((c) => selected.has(c.id) && automationOf(c, testIds) === "manual");
  // A case runs as the recorded test it is automated by: its runs are that test's runs.
  const testOf = (c) => (c.linkedTestId && (tests || []).find((t) => t.id === c.linkedTestId)) || null;
  const pageOf = (c) => startPageOf(c.url, window.location.origin);
  // What Run plays: the linked test, started at the case's URL when it has
  // one (runFrom, read by the player), so a case run lands where the case says.
  const runOf = (c) => {
    const test = testOf(c);
    const page = test && pageOf(c);
    return page ? { ...test, runFrom: page.startPath } : test;
  };
  const selectedRunnable = cases.filter((c) => selected.has(c.id)).map(runOf).filter(Boolean);
  const runCases = (list, label) => {
    // Two cases on one test from different URLs are two runs, not a duplicate.
    const unique = [...new Map(list.map((t) => [`${t.id} ${t.runFrom || ""}`, t])).values()];
    if (unique.length) onRun(unique, label);
  };
  // A manual case has nothing to play, so its button records one instead: a
  // new test named and filed like the case, opened at the case's URL, and
  // linked as its Automated by once saved. Closing without saving links nothing.
  const recordCase = (c) => {
    const page = pageOf(c);
    const test = { id: `rec-${Date.now()}-${c.id}`, name: c.title, tags: c.tags, steps: [], startUrl: page ? page.startPath : "", suiteId: c.folderId || null };
    onRecord(test, (saved) => linkCase(c, saved, `Recorded ${saved.name} and linked it to ${c.key}`));
  };
  const busyTitle = "Another run or a recording is in progress. Wait for it to finish.";
  // The latest run's report, in a new tab: the same document the Jira pull
  // request attaches, plus the failed step's screenshot. From the tab it can be
  // saved or printed to PDF.
  //
  // The tab is opened before the screenshot is read: the read is async, and a
  // window opened after an await is no longer the click's, so pop-up blockers
  // stop it.
  const openReport = async (c, run) => {
    const test = testOf(c);
    if (!test || !run) return;
    const tab = window.open("", "_blank");
    if (!tab) return;
    tab.opener = null;
    tab.document.title = "Preparing the report…";
    const steps = run.iterations ? (run.iterations[run.shotIteration || 0] || {}).steps : run.steps;
    const shot = await failedRunShot(run, steps).catch(() => null);
    const html = toReportHtml(singleRunReport({ test, run, suite: c.folderId ? folderName(c.folderId) : "", browserName: run.browser ? browserLabel(run.browser) : "", shot, owner: c.assignee || "" }));
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    tab.location.href = url;
    // Long enough for the tab to load it; the page keeps its own copy after.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  // ---- AI pipeline: Plan → Generate → Execute → Heal ----
  /** Runs one stage with the case's chip showing busy; answers its result, or null after reporting why it failed. */
  const withStage = async (c, stage, work) => {
    setStageBusy((b) => ({ ...b, [c.id]: stage }));
    try {
      return await work();
    } catch (err) {
      setNote({ ok: false, text: `${c.key} ${stage}: ${err.message}` });
      return null;
    } finally {
      setStageBusy((b) => Object.fromEntries(Object.entries(b).filter(([id]) => id !== c.id)));
    }
  };
  // Planned steps land In Review: they are the AI's proposal until someone reads them.
  const planCase = (c) =>
    withStage(c, "plan", async () => {
      const steps = await planStepsForCase(c);
      const next = normalizeCase({ ...c, steps, review: "in_review", updatedAt: Date.now() });
      const saved = commit(
        loadCases().map(normalizeCase).map((x) => (x.id === c.id ? next : x)),
        `✓ Planned ${plural(steps.length, "step")} for ${c.key}. Review them, then Generate.`,
      );
      if (!saved) throw new Error("the planned steps could not be saved");
      return next;
    });
  /**
   * Rewrites the case's existing test from its current steps. Same id, suite
   * and owner, so its run history and anything pointing at it stay attached;
   * the link is re-stamped, which both clears "steps changed" and starts the
   * case's run history afresh, since earlier runs were of the old steps.
   */
  const regenerateCase = (c, old, written) => {
    const test = { ...written, id: old.id, suiteId: old.suiteId ?? written.suiteId ?? null };
    const reason = onAddTests([test]);
    if (reason) return reason;
    const now = Date.now();
    const next = loadCases().map(normalizeCase).map((x) => (x.id === c.id ? { ...x, linkedAt: now, updatedAt: now } : x));
    return commit(next) ? null : "The test was rewritten, but the case could not be updated: browser storage is full.";
  };
  const generateCase = (c) =>
    withStage(c, "generate", async () => {
      const old = testOf(c);
      const { test: written, summary } = await writeTestForCase(c);
      const reason = old ? regenerateCase(c, old, written) : automateCase(c, written);
      if (reason) throw new Error(reason);
      setNote({ ok: true, text: `✓ ${old ? "Regenerated" : "Generated"} ${summary} for ${c.key}` });
      return old ? { ...written, id: old.id } : written;
    });
  /** Plays the case's test; `test` is passed when it was generated a moment ago and is not in props yet. */
  const executeCase = (c, test = testOf(c)) => {
    if (!test) return;
    const page = pageOf(c);
    runCases([page ? { ...test, runFrom: page.startPath } : test], `${c.key}: ${c.title}`);
    setAwaitingRun((w) => ({ ...w, [test.id]: { after: Date.now() } }));
  };
  const healCase = (c) => {
    const test = testOf(c);
    const failure = failureOf(caseRuns(c, runs)[0] || null);
    if (test && failure) setHealing({ test, failure, runFrom: (pageOf(c) || {}).startPath });
  };
  const onStage = (c) => (id) => {
    if (id === "plan") planCase(c);
    else if (id === "generate") generateCase(c);
    else if (id === "execute") executeCase(c);
    else healCase(c);
  };
  // Opens the case's automated test in the step editor. Saving there keeps
  // you on Test Cases; the test keeps its id, so the case stays linked to it.
  const editCase = (c) => {
    const test = testOf(c);
    if (test) onRecord(test, (saved) => setNote({ ok: true, text: `✓ Saved ${saved.name}` }));
  };
  // ---- Auto-heal: a failed Execute heals itself, within limits ----
  // Ask the healer; apply a safe fix (autoHealable) and re-run; keep it only if
  // the re-run passes, otherwise put the steps back and try once more. Fixes
  // that change what the test checks, and anything still failing after the
  // attempts, open the Heal dialog for a person, as before.
  const AUTO_HEAL_ATTEMPTS = 2;
  const ownerOf = (testId) => cases.find((c) => c.linkedTestId === testId);
  const askPerson = (test, failure, runFrom, initial) => {
    delete autoHealing.current[test.id];
    setHealing({ test, failure, runFrom, initial });
  };
  const autoHeal = async (test, failure, runFrom, attempt) => {
    // Always from the steps as they were before any auto-fix, so a failed
    // attempt never becomes the base of the next.
    const original = attempt > 1 ? autoHealing.current[test.id].original : test.steps;
    const base = { ...test, steps: original };
    const owner = ownerOf(test.id);
    autoHealing.current[test.id] = { attempt, original, failure, runFrom };
    if (owner) setStageBusy((b) => ({ ...b, [owner.id]: "heal" }));
    let proposal;
    try {
      proposal = await healTest(base, failure, runFrom);
    } catch (err) {
      askPerson(base, failure, runFrom, { error: err.message });
      return;
    } finally {
      if (owner) setStageBusy((b) => Object.fromEntries(Object.entries(b).filter(([id]) => id !== owner.id)));
    }
    if (!autoHealable(original, failure.index, proposal)) {
      const note = proposal.kind === "app_bug" ? null : "Not applied automatically: this fix changes what the test checks or does, so it needs your review.";
      askPerson(base, failure, runFrom, { proposal, note });
      return;
    }
    const steps = applyHeal(original, failure.index, proposal);
    onUpdateSteps(test.id, steps, `Auto-heal (attempt ${attempt}) on step ${failure.index + 1}: re-running to confirm`);
    runCases([{ ...test, steps, runFrom }], `Auto-heal: ${test.name}`);
    setAwaitingRun((w) => ({ ...w, [test.id]: { after: Date.now() } }));
  };
  /** What to do with a pipeline run that just landed for `test`. */
  const onRunLanded = (test, report) => {
    const loop = autoHealing.current[test.id];
    const failure = failureOf(report);
    if (!failure) {
      if (loop) {
        delete autoHealing.current[test.id];
        setNote({ ok: true, text: `✓ Auto-healed "${test.name}": step ${loop.failure.index + 1} fixed and the re-run passed.` });
      }
      return;
    }
    const owner = ownerOf(test.id);
    const runFrom = loop ? loop.runFrom : owner ? (pageOf(owner) || {}).startPath : undefined;
    if (loop) {
      // The fix did not hold: never leave a test changed by a fix that failed.
      onUpdateSteps(test.id, loop.original, `Auto-heal attempt ${loop.attempt} reverted: the re-run still failed`);
      const base = { ...test, steps: loop.original };
      if (loop.attempt < AUTO_HEAL_ATTEMPTS) autoHeal(base, loop.failure, runFrom, loop.attempt + 1);
      else askPerson(base, loop.failure, runFrom, { note: `Auto-heal tried ${AUTO_HEAL_ATTEMPTS} fixes and neither made the test pass, so the test is unchanged.` });
      return;
    }
    // Another site, a missing real browser: no step edit fixes those.
    if (!loadAutoHeal() || environmentFailure(failure.error)) askPerson(test, failure, runFrom);
    else autoHeal(test, failure, runFrom, 1);
  };
  useEffect(() => {
    const done = Object.keys(awaitingRun).filter((id) => ((runs[id] || [])[0] || {}).startedAt >= awaitingRun[id].after);
    if (!done.length) return;
    setAwaitingRun((all) => Object.fromEntries(Object.entries(all).filter(([id]) => !done.includes(id))));
    done.forEach((id) => {
      const test = (tests || []).find((t) => t.id === id);
      if (test) onRunLanded(test, runs[id][0]);
    });
    // Reacts to new runs only; awaitingRun is read, not watched, so clearing it cannot loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs]);

  /** Files the planner's kept drafts as AI generated cases, In Review. */
  const addPlanned = (drafts, folderId, url) => {
    const now = Date.now();
    let next = cases;
    const added = drafts.map((d, i) => {
      // now + i: createCase derives the id from the time, and these are made in one tick.
      const c = normalizeCase({ ...createCase({ ...d, folderId, url, review: "in_review" }, next, userEmail, now + i), source: "ai" });
      next = [c, ...next];
      return c;
    });
    if (commit(next, `✓ Added ${plural(added.length, "planned case")}, In Review.`)) setPlanning(false);
  };

  // Deleting a case leaves its automated test behind unless asked otherwise,
  // and that test still counts on the Automation Dashboard and in Test
  // Explorer. So a test no remaining case uses is offered for deletion too;
  // a test another case still links to is never touched.
  const remove = (ids) => {
    if (!ids.length) return;
    if (!window.confirm(ids.length === 1 ? "Delete this test case?" : `Delete ${ids.length} test cases?`)) return;
    const gone = new Set(ids);
    const kept = cases.filter((c) => !gone.has(c.id));
    const stillLinked = new Set(kept.map((c) => c.linkedTestId).filter(Boolean));
    const orphans = [...new Set(cases.filter((c) => gone.has(c.id)).map((c) => c.linkedTestId))]
      .filter((id) => id && !stillLinked.has(id))
      .map((id) => (tests || []).find((t) => t.id === id))
      .filter(Boolean);
    const dropTests =
      orphans.length > 0 &&
      window.confirm(
        `Also delete ${orphans.length === 1 ? "its automated test" : `their ${orphans.length} automated tests`} and run history?\n\n` +
          orphans.map((t) => `• ${t.name}`).join("\n") +
          "\n\nOK deletes them. Cancel keeps them in Automation Tests, where they still count on the Automation Dashboard.",
      );
    const message = `Deleted ${plural(ids.length, "test case")}${dropTests ? ` and ${plural(orphans.length, "automated test")}` : ""}.`;
    if (!commit(kept, message)) return;
    setSelected(new Set());
    if (dropTests) onDeleteTests(orphans.map((t) => t.id));
  };

  // Plans are read when the menu is used, not held in state: Test Plans is
  // another view that writes them, and a copy taken at mount would go stale.
  const [plansSeen, setPlansSeen] = useState(() => loadPlans());
  const NEW_PLAN = "__new__";
  const addToPlan = (value) => {
    if (!value) return;
    const ids = [...selected];
    let newName = "";
    if (value === NEW_PLAN) {
      newName = (window.prompt("Name for the new test plan") || "").trim();
      if (!newName) return;
    }
    const { plans: next, plan, added } = addCasesToPlan(loadPlans(), value === NEW_PLAN ? null : value, ids, { newName });
    const reason = persistPlans(next);
    if (reason) {
      setNote({ ok: false, text: reason });
      return;
    }
    setPlansSeen(next);
    const already = ids.length - added;
    setNote({
      ok: true,
      text:
        `✓ ${added ? `Added ${plural(added, "test case")} to` : "Nothing new for"} ${plan.key}: ${plan.name}` +
        (already ? ` (${plural(already, "case")} already in it)` : "") +
        (value === NEW_PLAN ? ". Created as a Draft plan." : "."),
    });
  };

  const bulkSet = (field, value) => {
    if (value === "") return;
    const now = Date.now();
    const v = field === "folderId" || field === "assignee" ? (value === UNCATEGORIZED ? null : value) : value;
    commit(
      cases.map((c) => (selected.has(c.id) ? stampLink(c, { ...c, [field]: v, updatedAt: now }, now) : c)),
      `Updated ${plural(selected.size, "test case")}.`,
    );
  };

  const download = (text, name) => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file) => {
    try {
      const text = await file.text();
      // A Qase export carries its suite tree and Qase ids: it goes through the
      // same merge as a live Qase import, so folders and re-imports match.
      if (isQaseCsvHeader(parseCsv(text.slice(0, 4096).split(/\r?\n/)[0])[0])) return importQase(parseQaseCsv(text, file.name), "Qase CSV");
      const byName = new Map(folders.map((f) => [f.name.toLowerCase(), f.id]));
      const { cases: added, skipped } = casesFromCsv(text, cases, (n) => byName.get(n.toLowerCase()) || null, Date.now());
      if (!added.length) return setNote({ ok: false, text: "No test cases found in that file." });
      commit([...added, ...cases], `Imported ${plural(added.length, "test case")}${skipped ? `, skipped ${skipped} without a title` : ""}.`);
    } catch (err) {
      setNote({ ok: false, text: err.message });
    }
  };

  /** Merges a Qase import (live or from its CSV export) into cases and folders. */
  const importQase = ({ project, suites, cases: qaseCases, total, truncated }, via = "Qase") => {
    setQaseOpen(false);
    if (!qaseCases.length) return setNote({ ok: true, text: `${project.title} has no test cases to import.` });
    const folderOf = onQaseFolders(project, suites, new Set(qaseCases.map((q) => q.suiteId).filter((id) => id != null)));
    const r = mergeQaseCases(cases, qaseCases, project.code, folderOf, { now: Date.now(), userEmail });
    const parts = [r.added && `added ${r.added}`, r.updated && `updated ${r.updated}`, r.skipped && `skipped ${r.skipped} without a title`].filter(Boolean);
    commit(
      r.cases,
      `Imported from ${via} ${project.code}: ${parts.join(", ")} across ${plural(folderOf.size, "folder")}.` + (truncated ? ` Only the first ${qaseCases.length} of ${total} were fetched.` : ""),
    );
  };

  // Automated tests no case links to: left behind by cases deleted before
  // deleting offered to take their tests too, or recorded without a case. They
  // still count on the Automation Dashboard. Listed for confirmation rather
  // than removed outright, because a recording made without a case may be
  // wanted.
  const unusedTests = (tests || []).filter((t) => !cases.some((c) => c.linkedTestId === t.id));
  const removeUnusedTests = () => {
    if (!unusedTests.length) {
      setNote({ ok: true, text: "Every automated test is linked to a test case. Nothing to remove." });
      return;
    }
    const ok = window.confirm(
      `Delete ${plural(unusedTests.length, "automated test")} that no test case uses, with their run history?\n\n` +
        unusedTests.map((t) => `• ${t.name}`).join("\n") +
        "\n\nThis cannot be undone.",
    );
    if (!ok) return;
    onDeleteTests(unusedTests.map((t) => t.id));
    setNote({ ok: true, text: `Deleted ${plural(unusedTests.length, "automated test")} no case used.` });
  };

  const fromRecordings = () => {
    const now = Date.now();
    const { cases: linkedCases, linked } = linkByTitle(tests, cases, now);
    const added = casesFromTests(tests, linkedCases, describeStep, now);
    if (!added.length && !linked) return setNote({ ok: true, text: "Every recorded test already has a test case." });
    const parts = [added.length && `added ${plural(added.length, "test case")}`, linked && `linked ${plural(linked, "existing case")} by name`].filter(Boolean);
    commit([...added, ...linkedCases], `From recorded tests: ${parts.join(", ")}.`);
  };

  // A case's URL is where its test starts: copied onto the linked test whenever
  // either changes, so Test Explorer, plans and exported specs open the page the
  // case names, not wherever the test happened to be recorded or generated.
  useEffect(() => {
    const byId = {};
    cases.forEach((c) => {
      const page = c.linkedTestId && pageOf(c);
      if (page) byId[c.linkedTestId] = page.startPath;
    });
    if (Object.keys(byId).length) onSetStartUrls(byId);
    // onSetStartUrls is a new function each render and is a no-op when nothing differs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cases, tests]);

  // The same case listed twice (one manual, one automated, same title).
  const duplicates = useMemo(() => duplicatePairs(cases, testIds), [cases, testIds]);
  const mergeAll = () => {
    const dropped = new Set(duplicates.map((p) => p.drop.id));
    if (commit(mergeDuplicates(cases, duplicates, Date.now()), `Merged: ${duplicates.map((p) => `${p.keep.key} is now automated (${p.drop.key} removed)`).join("; ")}.`)) {
      setSelected((prev) => new Set([...prev].filter((id) => !dropped.has(id))));
    }
  };

  const setFilter = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }));
  const anyFilter = Object.values(filters).some(Boolean);
  const allShownSelected = shown.length > 0 && shown.every((c) => selected.has(c.id));
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const countIn = (folder) => filterCases(cases, { folder }, testIds, folderIds).length;
  const open = dialog ? (dialog.id ? cases.find((c) => c.id === dialog.id) : null) : undefined;

  const filterSelect = (field, label, options) => (
    <select style={{ ...input, ...(filters[field] ? activeFilter : {}) }} value={filters[field] || ""} onChange={setFilter(field)} aria-label={label}>
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <style>{RESPONSIVE_CSS}</style>
      {/* Header: title, counts, actions. */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, color: "var(--tr-text)" }}>Test Cases</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
            <span style={{ fontSize: 13, color: "var(--tr-dim)" }}>Manage, organise and track your test cases</span>
            <Pill>{plural(stats.total, "case")}</Pill>
            <Pill color="var(--tr-pass)">{stats.automatedPct}% automated</Pill>
            <Pill color="var(--tr-rec)">{stats.critical} critical</Pill>
            <Pill color="var(--tr-warn)">{stats.high} high</Pill>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, position: "relative" }}>
          <button
            type="button"
            style={{ ...button, color: "var(--tr-accent)", borderColor: "var(--tr-accent-line)" }}
            onClick={() => setPlanning(true)}
            title="Planner: draft test cases from a story or a page with AI"
          >
            ✨ Plan with AI
          </button>
          <button type="button" style={primaryButton} onClick={() => setDialog({ id: null, mode: "edit" })}>
            + New Test Case
          </button>
          <button type="button" style={button} onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu">
            ⇅ Import / Export
          </button>
          {menuOpen && (
            <div role="menu" style={menuStyle} onClick={() => setMenuOpen(false)}>
              <button type="button" role="menuitem" style={menuItem} disabled={!cases.length} onClick={() => download(casesToCsv(cases, (id) => (id ? folderName(id) : "")), "test-cases.csv")}>
                Export all as CSV
              </button>
              <button
                type="button"
                role="menuitem"
                style={menuItem}
                disabled={!selected.size}
                onClick={() => download(casesToCsv(cases.filter((c) => selected.has(c.id)), (id) => (id ? folderName(id) : "")), "test-cases-selected.csv")}
              >
                Export selected as CSV
              </button>
              <button type="button" role="menuitem" style={menuItem} onClick={() => fileRef.current && fileRef.current.click()}>
                Import from CSV…
              </button>
              <button type="button" role="menuitem" style={menuItem} onClick={() => setQaseOpen(true)}>
                Import from Qase…
              </button>
              <button type="button" role="menuitem" style={menuItem} onClick={fromRecordings}>
                Add cases for recorded tests
              </button>
              <button type="button" role="menuitem" style={{ ...menuItem, color: "var(--tr-rec)" }} onClick={removeUnusedTests}>
                Remove automated tests no case uses{unusedTests.length ? ` (${unusedTests.length})` : ""}…
              </button>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files && e.target.files[0];
              e.target.value = "";
              if (f) importFile(f);
            }}
          />
        </div>
      </div>
      {note && (
        <div role="status" style={{ fontSize: 12.5, fontWeight: 600, color: note.ok ? "var(--tr-pass)" : "var(--tr-rec)", display: "flex", gap: 8 }}>
          {note.text}
          <button type="button" style={{ ...button, padding: "0 6px", border: "none", background: "none" }} onClick={() => setNote(null)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      {duplicates.length > 0 && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "8px 12px", borderRadius: 10, border: "1px solid color-mix(in srgb, var(--tr-warn) 45%, transparent)", background: "color-mix(in srgb, var(--tr-warn) 10%, transparent)", fontSize: 12.5 }}>
          <span>
            ⚠ Listed twice:{" "}
            {duplicates.map((p) => `${p.keep.key} (manual) and ${p.drop.key} (automated) are both “${p.keep.title}”`).join("; ")}.
          </span>
          <button type="button" style={button} onClick={mergeAll} title="Keep the manual case, mark it automated with the other's test and runs, and remove the automated duplicate">
            Merge into {plural(duplicates.length, "case")}
          </button>
        </div>
      )}

      <div className="tc-layout" style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* Folders. */}
        <nav aria-label="Folders" className="tc-folders" style={{ ...card, padding: 8, width: 230, flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", padding: "6px 8px" }}>
            <span style={{ ...muted, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, flex: 1 }}>Folders</span>
            {folders.length > 0 && (
              <button
                type="button"
                style={{ ...button, padding: "2px 8px", fontSize: 11 }}
                onClick={() => setFolderPick((p) => (p ? null : new Set()))}
              >
                {folderPick ? "Cancel" : "Select"}
              </button>
            )}
          </div>
          {folderPick && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", padding: "0 8px 8px" }}>
              <button type="button" style={{ ...button, padding: "2px 8px", fontSize: 11 }} onClick={() => setFolderPick(new Set(folders.map((f) => f.id)))}>
                All
              </button>
              <button
                type="button"
                style={{ ...button, padding: "2px 8px", fontSize: 11 }}
                onClick={() => setFolderPick(new Set(folders.filter(isEmptyFolder).map((f) => f.id)))}
                title="Folders with no test cases and no recorded tests"
              >
                Empty
              </button>
              <button type="button" style={{ ...button, padding: "2px 8px", fontSize: 11 }} onClick={() => setFolderPick(new Set())}>
                None
              </button>
              <button
                type="button"
                disabled={!folderPick.size}
                onClick={deletePicked}
                style={{ ...button, padding: "2px 8px", fontSize: 11, color: "var(--tr-rec)", opacity: folderPick.size ? 1 : 0.5 }}
              >
                Delete {folderPick.size || ""}
              </button>
            </div>
          )}
          {/* Unfiled cases have no entry of their own: they show under All Test Cases. */}
          {[{ id: "", name: "All Test Cases", count: cases.length }, ...folders.map((f) => ({ ...f, count: countIn(f.id) }))].map((f) =>
            editingFolder === f.id ? (
              <RenameFolderForm
                key={f.id}
                folder={f}
                onSave={(name) => {
                  onRenameFolder(f.id, name);
                  setEditingFolder(null);
                  setNote({ ok: true, text: `✓ Renamed folder to ${f.project} › ${name}` });
                }}
                onCancel={() => setEditingFolder(null)}
              />
            ) : (
              <FolderRow
                key={f.id || "all"}
                folder={f}
                active={(filters.folder || "") === f.id}
                onSelect={() => setFilters((x) => ({ ...x, folder: f.id }))}
                // "All Test Cases" is a view, not a folder: it cannot be renamed or deleted.
                onEdit={f.id ? () => setEditingFolder(f.id) : null}
                onDelete={f.id ? () => deleteFolders([f]) : null}
                picked={folderPick && f.id ? folderPick.has(f.id) : null}
                onPick={() => togglePick(f.id)}
              />
            ),
          )}
          {newFolderOpen ? (
            <NewFolderForm projects={projects} onCreate={createFolder} onCancel={() => setNewFolderOpen(false)} />
          ) : (
            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              style={{ ...button, width: "100%", marginTop: 6, fontSize: 12.5, borderStyle: "dashed" }}
            >
              + New folder
            </button>
          )}
        </nav>

        <div style={{ flex: "1 1 600px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {/* Filters. */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input style={{ ...input, flex: "1 1 220px" }} placeholder="Search title, TC id or tag" value={filters.query || ""} onChange={setFilter("query")} aria-label="Search test cases" />
            {filterSelect("priority", "Priority", PRIORITIES)}
            {filterSelect("type", "Type", TYPES)}
            {filterSelect("status", "Status", STATUSES)}
            {filterSelect("automation", "Automation", AUTOMATION)}
            {filterSelect("review", "Review", REVIEWS)}
            {filterSelect("tag", "Tags", allTags.map((t) => ({ value: t, label: t })))}
            {filterSelect("source", "Source", SOURCES)}
            {filterSelect("assignee", "Assigned to", [...assignees, { value: UNCATEGORIZED, label: "Unassigned" }])}
            {anyFilter && (
              <button type="button" style={button} onClick={() => setFilters({})}>
                Clear filters
              </button>
            )}
          </div>

          {/* Bulk actions, while anything is selected. */}
          {selected.size > 0 && (
            <div style={{ ...card, padding: "8px 12px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", borderColor: "var(--tr-accent-line)", background: "var(--tr-accent-bg)" }}>
              <b style={{ fontSize: 12.5, color: "var(--tr-text)" }}>{selected.size} selected</b>
              {[
                ["priority", "Set priority", PRIORITIES],
                ["status", "Set status", STATUSES],
                ["review", "Set review", REVIEWS],
                ["folderId", "Move to folder", [...folders.map((f) => ({ value: f.id, label: f.name })), { value: UNCATEGORIZED, label: "Remove from folder" }]],
                ["assignee", "Assign to", [...assignees, { value: UNCATEGORIZED, label: "Unassign" }]],
              ].map(([field, label, options]) => (
                <select key={field} style={input} value="" onChange={(e) => bulkSet(field, e.target.value)} aria-label={label}>
                  <option value="">{label}</option>
                  {options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ))}
              <select
                style={input}
                value=""
                onFocus={() => setPlansSeen(loadPlans())}
                onChange={(e) => addToPlan(e.target.value)}
                aria-label="Add to test plan"
              >
                <option value="">Add to test plan</option>
                {plansSeen.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key ? `${p.key}: ` : ""}
                    {p.name}
                  </option>
                ))}
                <option value={NEW_PLAN}>+ New test plan…</option>
              </select>
              {selectedManual.length > 0 && (
                <span style={betaStack}>
                  <BetaTag />
                  <button
                    type="button"
                    style={primaryButton}
                    onClick={() => setAutomating(selectedManual)}
                    title="Write a test for each selected manual case with AI, and link it"
                  >
                    ⚡ Automate {selectedManual.length} with AI
                  </button>
                </span>
              )}
              {selectedRunnable.length > 0 && (
                <button
                  type="button"
                  style={{ ...runBtn, padding: "6px 12px", fontSize: 12.5, opacity: runBusy ? 0.5 : 1 }}
                  disabled={runBusy}
                  onClick={() => runCases(selectedRunnable, `Test Cases: ${selectedRunnable.length} selected`)}
                  title={runBusy ? busyTitle : "Play back the tests automating the selected cases"}
                >
                  ▶ Run {selectedRunnable.length}
                </button>
              )}
              <button type="button" style={{ ...button, color: "var(--tr-rec)" }} onClick={() => remove([...selected])}>
                Delete
              </button>
              <button type="button" style={{ ...button, marginLeft: "auto" }} onClick={() => setSelected(new Set())}>
                Clear selection
              </button>
            </div>
          )}

          {!cases.length ? (
            <EmptyNote>
              No test cases yet. Create one with <b>New Test Case</b>, import a CSV, or use <b>Import / Export → Add cases for recorded tests</b>.
            </EmptyNote>
          ) : (
            <div className="tc-tablecard" style={{ ...card, padding: 0, overflowX: "auto" }}>
              <table className="tc-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ ...th, width: 28 }}>
                      <input
                        type="checkbox"
                        aria-label="Select all shown"
                        checked={allShownSelected}
                        onChange={() => setSelected(allShownSelected ? new Set() : new Set(shown.map((c) => c.id)))}
                      />
                    </th>
                    {["Test case", "Priority", "Type", "Status", "Automation", "Review", "Executions", ""].map((h) => (
                      <th key={h} style={th} className={COLUMN_CLASS[h]}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((c) => {
                    const history = caseRuns(c, runs);
                    const automation = optionOf(AUTOMATION, automationOf(c, testIds));
                    const pill = (list, v) => <Pill color={optionOf(list, v).color}>{optionOf(list, v).label}</Pill>;
                    return (
                      <tr key={c.id} style={selected.has(c.id) ? { background: "var(--tr-accent-bg)" } : undefined}>
                        <td style={td} className="tc-check">
                          <input type="checkbox" aria-label={`Select ${c.key}`} checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                        </td>
                        <td style={{ ...td, minWidth: 340 }} className="tc-title">
                          <button type="button" onClick={() => setDialog({ id: c.id, mode: "view" })} style={titleBtn}>
                            {c.title}
                          </button>
                          <div style={{ ...muted, marginTop: 2 }}>
                            <span style={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>{c.key}</span> ·{" "}
                            {c.folderId && folderIds.has(c.folderId) && `${folderName(c.folderId)} · `}
                            {plural(c.steps.length, "step")}
                            {c.assignee && ` · ${personName(c.assignee)}`}
                          </div>
                          {/* The four columns that fold away on a narrower table, shown here instead. */}
                          <div className="tc-inline-meta">
                            {pill(PRIORITIES, c.priority)}
                            {pill(TYPES, c.type)}
                            {pill(STATUSES, c.status)}
                            {pill(REVIEWS, c.review)}
                          </div>
                          <PipelineStrip
                            stages={stagesOf(c, testOf(c), history, stageBusy[c.id] || null)}
                            onStage={onStage(c)}
                            onEdit={() => editCase(c)}
                            editBlocked={testOf(c) ? null : "Nothing to edit yet: Generate or record the automated test first."}
                            disabled={runBusy}
                          />
                        </td>
                        <td style={td} className="tc-meta">{pill(PRIORITIES, c.priority)}</td>
                        <td style={td} className="tc-meta">{pill(TYPES, c.type)}</td>
                        <td style={td} className="tc-meta">{pill(STATUSES, c.status)}</td>
                        <td style={td} className="tc-auto">
                          <Pill color={automation.color}>{automation.label}</Pill>
                        </td>
                        <td style={td} className="tc-meta">{pill(REVIEWS, c.review)}</td>
                        <td style={{ ...td, whiteSpace: "nowrap" }} className="tc-exec">
                          {history.length ? (
                            <button
                              type="button"
                              style={{ display: "inline-flex", gap: 8, alignItems: "center", border: "none", background: "transparent", padding: 0, cursor: "pointer", font: "inherit" }}
                              onClick={() => testOf(c) && onOpenTest(testOf(c))}
                              title="Open the runs in Automation Tests"
                            >
                              <Verdict latest={history[0]} />
                              <span style={{ ...muted, textDecoration: "underline" }}>{plural(history.length, "run")}</span>
                            </button>
                          ) : (
                            <span style={{ ...muted, fontStyle: "italic" }}>No runs</span>
                          )}
                        </td>
                        <td style={{ ...td, whiteSpace: "nowrap" }} className="tc-actions">
                          <div style={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", rowGap: 16 }}>
                          <button type="button" style={iconBtn} title="View" aria-label={`View ${c.key}`} onClick={() => setDialog({ id: c.id, mode: "view" })}>
                            <FiEye size={15} aria-hidden="true" />
                          </button>
                          <button type="button" style={iconBtn} title="Edit" aria-label={`Edit ${c.key}`} onClick={() => setDialog({ id: c.id, mode: "edit" })}>
                            <FiEdit2 size={15} aria-hidden="true" />
                          </button>
                          <button type="button" style={{ ...iconBtn, color: "var(--tr-rec)" }} title="Delete" aria-label={`Delete ${c.key}`} onClick={() => remove([c.id])}>
                            <FiTrash2 size={15} aria-hidden="true" />
                          </button>
                          {(() => {
                            const run = runOf(c);
                            const page = pageOf(c);
                            const title = runBusy
                              ? busyTitle
                              : !run
                                ? `Not recorded yet: record the steps${page ? ` starting at ${page.startUrl}` : ""}. The recording is linked to this case.`
                                : `Run ${run.name}${run.runFrom ? ` from ${page.startUrl}` : ""}`;
                            return (
                              <button
                                type="button"
                                style={{ ...(run ? runBtn : recordBtn), marginLeft: 6, opacity: runBusy ? 0.45 : 1, cursor: runBusy ? "not-allowed" : "pointer" }}
                                disabled={runBusy}
                                title={title}
                                aria-label={`${run ? "Run" : "Record"} ${c.key}`}
                                onClick={() => (run ? runCases([run], `${c.key}: ${c.title}`) : recordCase(c))}
                              >
                                {run ? "▶ Run" : "⏺ Record"}
                              </button>
                            );
                          })()}
                          {testOf(c) && (
                            <button
                              type="button"
                              style={{ ...reportBtn, opacity: history.length ? 1 : 0.45, cursor: history.length ? "pointer" : "not-allowed" }}
                              disabled={!history.length}
                              title={history.length ? `Open the report of the latest run of ${c.key}` : "No runs yet: Run it first, then its report opens here."}
                              aria-label={`Report for ${c.key}`}
                              onClick={() => openReport(c, history[0])}
                            >
                              <FiFileText size={12} aria-hidden="true" /> Report
                            </button>
                          )}
                          {automation.value === "manual" && (
                            <span style={betaFloat}>
                              <span style={betaOver}>
                                <BetaTag />
                              </span>
                              <button
                                type="button"
                                style={automateBtn}
                                title="Write a test for this case with AI, and link it"
                                aria-label={`Automate ${c.key} with AI`}
                                onClick={() => setAutomating([c])}
                              >
                                ⚡ Automate
                              </button>
                            </span>
                          )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!shown.length && (
                    <tr>
                      <td colSpan={9} style={{ ...td, ...muted, textAlign: "center", padding: 24 }}>
                        Nothing matches these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <Pager page={page} pageCount={pageCount} total={shown.length} onPage={setPage} />
            </div>
          )}
        </div>
      </div>

      {planning && (
        <PlanDialog
          folders={folders}
          folderId={filters.folder && filters.folder !== UNCATEGORIZED ? filters.folder : ""}
          onAdd={addPlanned}
          onClose={() => setPlanning(false)}
        />
      )}
      {healing && (
        <HealDialog
          test={healing.test}
          failure={healing.failure}
          runFrom={healing.runFrom}
          initial={healing.initial}
          describeStep={describeStep}
          onApply={(steps, text) => {
            onUpdateSteps(healing.test.id, steps, text);
            setHealing(null);
          }}
          onClose={() => setHealing(null)}
        />
      )}
      {qaseOpen && <QaseImportDialog onImported={importQase} onClose={() => setQaseOpen(false)} />}
      {automating && (
        <AutomateDialog
          cases={automating}
          onAutomated={automateCase}
          onClose={() => {
            setAutomating(null);
            setSelected(new Set());
          }}
        />
      )}

      {dialog && (open || !dialog.id) && (
        <CaseDialog
          key={dialog.id || "new"}
          value={open || null}
          mode={dialog.mode}
          folders={folders}
          tests={tests}
          people={assignees}
          onSave={saveCase}
          onOpenTest={(t) => {
            setDialog(null);
            onOpenTest(t);
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

const activeFilter = { borderColor: "var(--tr-accent-line)", background: "var(--tr-accent-bg)", color: "var(--tr-accent)" };
const titleBtn = {
  background: "none",
  border: "none",
  padding: 0,
  cursor: "pointer",
  font: "inherit",
  fontWeight: 600,
  fontSize: 13,
  color: "var(--tr-text)",
  textAlign: "left",
};

/**
 * The small "BETA" badge, shown above its button (see betaStack) rather than
 * over it: laid on top it covered the button label in a table row this short.
 */
function BetaTag() {
  return (
    <span
      style={{
        lineHeight: "12px",
        whiteSpace: "nowrap",
        fontSize: 9,
        fontWeight: 800,
        letterSpacing: 0.5,
        padding: "1px 5px",
        borderRadius: 999,
        color: "#ea580c",
        background: "color-mix(in srgb, #ea580c 12%, transparent)",
        border: "1px solid color-mix(in srgb, #ea580c 35%, transparent)",
      }}
    >
      BETA
    </span>
  );
}

// A BETA badge over its button, centred, each in its own space.
const betaStack = { display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 2, marginRight: 6 };
// In a table row the badge floats above its button instead of stacking, so the
// button stays on the same line as the row's other actions.
const betaFloat = { position: "relative", display: "inline-flex", marginLeft: 6 };
const betaOver = { position: "absolute", bottom: "100%", left: "50%", transform: "translateX(-50%)", marginBottom: 2 };
// Run in a fixed green, like the Automated pill: --tr-pass follows the theme colour.
const runBtn = { ...button, padding: "2px 9px", fontSize: 11.5, fontWeight: 700, color: "#16a34a", borderColor: "color-mix(in srgb, #16a34a 45%, transparent)", whiteSpace: "nowrap" };
// Columns by header, for the stylesheet below.
const COLUMN_CLASS = { Priority: "tc-meta", Type: "tc-meta", Status: "tc-meta", Review: "tc-meta", Automation: "tc-auto", Executions: "tc-exec", "": "tc-actions" };

// The layout adapts to the width the table actually gets, not the window's:
// the app's sidebar takes a varying share, so a viewport breakpoint would fire
// at the wrong point. Container queries measure the card itself.
//  - Below 1250px the four descriptive columns fold into pills under the
//    title, so the row's actions are never scrolled out of sight.
//  - Below 720px each case is a stacked card: title, then status, runs and
//    actions on one wrapping line.
// !important only where an inline style has to give way.
const RESPONSIVE_CSS = `
  .tc-tablecard { container: tctable / inline-size; }
  .tc-inline-meta { display: none; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  @container tctable (max-width: 1249px) {
    .tc-table .tc-meta { display: none; }
    .tc-inline-meta { display: flex; }
    .tc-table .tc-title { min-width: 260px !important; }
  }
  @container tctable (max-width: 719px) {
    .tc-table thead { display: none; }
    .tc-table, .tc-table tbody { display: block; }
    .tc-table tr { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; position: relative;
                   padding: 10px 12px 10px 40px; border-bottom: 1px solid var(--tr-border); }
    .tc-table td { display: block; border: 0 !important; padding: 0 !important; }
    .tc-table .tc-check { position: absolute; left: 12px; top: 12px; }
    .tc-table .tc-title { flex: 1 1 100%; min-width: 0 !important; }
    .tc-table .tc-actions { margin-left: auto; }
  }
  /* A full-width folder list once it no longer sits beside the table. */
  .tc-layout { container: tclayout / inline-size; }
  @container tclayout (max-width: 860px) {
    .tc-folders { width: 100% !important; }
  }
`;

const reportBtn = { ...runBtn, marginLeft: 6, display: "inline-flex", alignItems: "center", gap: 4, color: "var(--tr-accent)", borderColor: "var(--tr-accent-line)" };
const recordBtn = { ...runBtn, color: "var(--tr-rec)", borderColor: "color-mix(in srgb, var(--tr-rec) 45%, transparent)" };

const automateBtn = {
  ...button,
  padding: "2px 8px",
  fontSize: 11.5,
  color: "var(--tr-accent)",
  borderColor: "var(--tr-accent-line)",
  whiteSpace: "nowrap",
};
// Line icons in equal squares, centred: emoji glyphs drew at different sizes
// and in the system's own colours, so the row's actions never lined up.
const iconBtn = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 28,
  height: 28,
  padding: 0,
  background: "none",
  border: "none",
  borderRadius: 6,
  cursor: "pointer",
  color: "var(--tr-text-2)",
};
const menuStyle = {
  position: "absolute",
  right: 0,
  top: "calc(100% + 6px)",
  zIndex: 20,
  minWidth: 230,
  display: "flex",
  flexDirection: "column",
  padding: 6,
  background: "var(--tr-panel)",
  border: "1px solid var(--tr-border-strong)",
  borderRadius: 10,
  boxShadow: "0 12px 32px rgba(0,0,0,0.18)",
};
const menuItem = {
  background: "none",
  border: "none",
  textAlign: "left",
  padding: "8px 10px",
  borderRadius: 6,
  fontSize: 12.5,
  fontFamily: "inherit",
  color: "var(--tr-text-2)",
  cursor: "pointer",
};

/** One folder in the list: its name and count, with rename and delete on hover. */
/**
 * One folder in the Folders panel. While bulk-selecting (`picked` is a
 * boolean), it carries a checkbox and hides rename/delete, so a click meant to
 * pick a folder cannot delete it.
 */
function FolderRow({ folder: f, active, onSelect, onEdit, onDelete, picked, onPick }) {
  const [hover, setHover] = useState(false);
  const picking = typeof picked === "boolean";
  const showActions = !picking && (hover || active) && (onEdit || onDelete);
  const iconBtn = { background: "none", border: "none", padding: "2px 4px", cursor: "pointer", color: "var(--tr-dim)", fontSize: 12, lineHeight: 1, borderRadius: 4 };
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      style={{ display: "flex", alignItems: "center", borderRadius: 6, background: active ? "var(--tr-hover-2)" : hover ? "var(--tr-hover)" : "transparent" }}
    >
      {picking && (
        <input
          type="checkbox"
          checked={picked}
          onChange={onPick}
          aria-label={`Select folder ${f.name}`}
          style={{ marginLeft: 8, cursor: "pointer" }}
        />
      )}
      <button
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={onSelect}
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 8px",
          border: "none",
          background: "transparent",
          color: active ? "var(--tr-text)" : "var(--tr-text-2)",
          fontWeight: active ? 700 : 500,
          fontSize: 12.5,
          fontFamily: "inherit",
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={f.name}>
          {f.name}
        </span>
        {!showActions && <span style={{ ...muted, fontVariantNumeric: "tabular-nums" }}>{f.count}</span>}
      </button>
      {showActions && (
        <span style={{ display: "inline-flex", gap: 2, paddingRight: 4 }}>
          <button type="button" style={iconBtn} onClick={onEdit} title="Rename folder" aria-label={`Rename folder ${f.name}`}>
            ✎
          </button>
          <button type="button" style={{ ...iconBtn, color: "var(--tr-rec)" }} onClick={onDelete} title="Delete folder" aria-label={`Delete folder ${f.name}`}>
            🗑
          </button>
        </span>
      )}
    </div>
  );
}

/** Renaming a folder in place. Only the folder's own name changes; its project stays. */
function RenameFolderForm({ folder, onSave, onCancel }) {
  const [name, setName] = useState(folder.suite || folder.name);
  const trimmed = name.trim();
  const ready = trimmed && trimmed !== folder.suite;
  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: 6, padding: "6px 8px" }}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSave(trimmed);
      }}
    >
      <span style={muted}>In {folder.project}</span>
      <input
        autoFocus
        style={{ ...input, width: "100%", boxSizing: "border-box", fontSize: 12.5 }}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        aria-label="Folder name"
      />
      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
        <button type="button" style={{ ...button, padding: "4px 10px" }} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" style={{ ...primaryButton, padding: "4px 10px", opacity: ready ? 1 : 0.5 }} disabled={!ready}>
          Save
        </button>
      </div>
    </form>
  );
}

/** Pages the given page numbers onto: 1 … p-1 p p+1 … last, with gaps as null. */
function pageWindow(page, pageCount) {
  const keep = new Set([1, pageCount, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount));
  const out = [];
  [...keep].sort((a, b) => a - b).forEach((n, i, all) => {
    if (i && n - all[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

/** The pager under the case table: which rows are showing, and the way to the others. */
function Pager({ page, pageCount, total, onPage }) {
  if (!total) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const pageBtn = (active) => ({ ...button, minWidth: 30, padding: "4px 8px", ...(active ? { background: "var(--tr-accent-solid)", borderColor: "var(--tr-accent-solid)", color: "#fff", fontWeight: 700 } : {}) });
  return (
    <nav aria-label="Test case pages" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "10px 14px", borderTop: "1px solid var(--tr-border)" }}>
      <span style={muted}>
        Showing {from}–{to} of {plural(total, "test case")}
      </span>
      {pageCount > 1 && (
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button type="button" style={{ ...button, padding: "4px 10px", opacity: page === 1 ? 0.5 : 1 }} disabled={page === 1} onClick={() => onPage(page - 1)}>
            ‹ Prev
          </button>
          {pageWindow(page, pageCount).map((n, i) =>
            n === null ? (
              <span key={`gap${i}`} style={{ ...muted, padding: "0 4px" }}>…</span>
            ) : (
              <button key={n} type="button" style={pageBtn(n === page)} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>
                {n}
              </button>
            ),
          )}
          <button type="button" style={{ ...button, padding: "4px 10px", opacity: page === pageCount ? 0.5 : 1 }} disabled={page === pageCount} onClick={() => onPage(page + 1)}>
            Next ›
          </button>
        </div>
      )}
    </nav>
  );
}
