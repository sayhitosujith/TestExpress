import { useState } from "react";
import { button, input, primaryButton } from "./viewKit";

const NEW_PROJECT = "__new__";

/**
 * The inline "New folder" form in Test Cases' folder list.
 *
 * A folder is a suite in a project (the tree Test Explorer shows), so it asks
 * for both: the folder's name and which project holds it, or a new project.
 *
 * @param {object} props
 * @param {{id: string, name: string}[]} props.projects the existing projects.
 * @param {(folder: {projectId: string|null, projectName: string, name: string}) => void} props.onCreate
 *   projectId is null when a new project named projectName should be made.
 * @param {() => void} props.onCancel
 */
export default function NewFolderForm({ projects, onCreate, onCancel }) {
  const [name, setName] = useState("");
  const [projectId, setProjectId] = useState(projects.length ? projects[0].id : NEW_PROJECT);
  const [projectName, setProjectName] = useState("");
  const isNew = projectId === NEW_PROJECT;
  const ready = name.trim() && (!isNew || projectName.trim());
  const field = { ...input, width: "100%", boxSizing: "border-box", fontSize: 12.5 };

  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: 6, padding: "8px 8px 4px" }}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onCreate({ projectId: isNew ? null : projectId, projectName: projectName.trim(), name: name.trim() });
      }}
    >
      <input autoFocus style={field} placeholder="Folder name, e.g. Login" value={name} onChange={(e) => setName(e.target.value)} aria-label="Folder name" />
      <select style={field} value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            In {p.name}
          </option>
        ))}
        <option value={NEW_PROJECT}>New project…</option>
      </select>
      {isNew && (
        <input style={field} placeholder="Project name" value={projectName} onChange={(e) => setProjectName(e.target.value)} aria-label="Project name" />
      )}
      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
        <button type="button" style={{ ...button, padding: "4px 10px" }} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" style={{ ...primaryButton, padding: "4px 10px", opacity: ready ? 1 : 0.5 }} disabled={!ready}>
          Create
        </button>
      </div>
    </form>
  );
}
