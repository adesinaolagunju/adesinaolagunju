"use client";

import { useState, type KeyboardEvent } from "react";
import { Select, TextField } from "@/components/admin/ui/fields";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { slugify, uniqueSlug } from "@/lib/slug";

type Choice = { id: number; name: string };
/** A skill or group as the API returns it (a group has no `group`). */
export type SkillItem = Choice & { group?: number; revision: number };
type Item = SkillItem;
/** Skills and groups (categories) are always shown in alphabetical order, ignoring case. */
export function byName<T extends { name: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** The heading letter for a name: its first letter (accents ignored), or "#" for a digit or symbol. */
export function initialOf(name: string): string {
  const first = name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "#";
}

/** Items in alphabetical order, split under their first letter: [{ letter: "A", items: [...] }, ...]. */
export function byLetter<T extends { name: string }>(items: readonly T[]): { letter: string; items: T[] }[] {
  const sections: { letter: string; items: T[] }[] = [];
  for (const item of byName(items)) {
    const letter = initialOf(item.name);
    const last = sections[sections.length - 1];
    if (last && last.letter === letter) last.items.push(item); else sections.push({ letter, items: [item] });
  }
  // "#" (digits and symbols) first, then A to Z.
  return sections.sort((a, b) => (a.letter === "#" ? -1 : b.letter === "#" ? 1 : a.letter.localeCompare(b.letter)));
}

const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));

/**
 * Tick boxes for skills, with "+ Add a new skill" (and a new group if needed). The same list is used for jobs,
 * credentials, case-study technologies and service technologies: there is one list of skills for the whole site.
 */
export function SkillChips({ skills, value, onChange, profile, groups, onCreated, legend = "Related skills" }: {
  skills: Choice[]; value: number[]; onChange: (ids: number[]) => void;
  /** The heading: "Related skills" on Experience, "Technologies" on case studies and services. */
  legend?: string;
  /** When given, a new skill (and if needed a new group) can be added right here and is ticked at once. */
  profile?: number; groups?: Choice[]; onCreated?: (skill: Item, group: Item | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState<string>("");
  const [groupName, setGroupName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const canAdd = profile !== undefined && groups !== undefined && onCreated !== undefined;
  // With no groups yet, a new group is the only choice.
  const chosen = groups && groups.length && groupId !== "new" ? (groupId || String(groups[0].id)) : "new";

  async function add() {
    if (!canAdd || busy) return;
    const clean = name.trim();
    if (!clean) { setProblem("Enter a skill name."); return; }
    if (chosen === "new" && !groupName.trim()) { setProblem("Enter a name for the new group."); return; }
    setBusy(true); setProblem("");
    try {
      let group: Item | null = null;
      let target = Number(chosen);
      if (chosen === "new") {
        const latest = (await studioRequest<{ results: (Item & { slug?: string })[] }>(`/api/studio/career-skill-groups?profile=${profile}`)).results;
        const existing = latest.find((item) => item.name.trim().toLowerCase() === groupName.trim().toLowerCase());
        group = existing ?? await studioRequest<Item>("/api/studio/career-skill-groups", "POST", { profile, name: groupName.trim(),
          slug: uniqueSlug(slugify(groupName).slice(0, 110) || "group", latest.map((item) => text(item.slug))), position: latest.length });
        target = group.id;
      }
      const latestSkills = (await studioRequest<{ results: (Item & { slug?: string })[] }>(`/api/studio/career-skills?profile=${profile}`)).results;
      const same = latestSkills.find((item) => item.name.trim().toLowerCase() === clean.toLowerCase());
      const skill = same ?? await studioRequest<Item>("/api/studio/career-skills", "POST", { profile, group: target, name: clean,
        slug: uniqueSlug(slugify(clean).slice(0, 110) || "skill", latestSkills.map((item) => text(item.slug))), position: latestSkills.length });
      onCreated(skill, group);
      if (!value.includes(skill.id)) onChange([...value, skill.id]);
      setName(""); setGroupName(""); setGroupId(group ? String(group.id) : groupId); setAdding(false);
    } catch (reason) {
      setProblem(reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : reason instanceof Error ? reason.message : "Unable to add the skill.");
    } finally { setBusy(false); }
  }
  // This sits inside the entry's form: Enter adds the skill instead of saving the whole entry.
  const enterAdds = (event: KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); void add(); } };

  return <fieldset className="grid gap-2"><legend className="ds-label">{legend}</legend>
    {skills.length === 0 ? <p className="ds-muted text-sm">Nothing to choose yet.{canAdd ? " Add one below." : " Add skills on the Experience › Skills tab."}</p> :
      <div className="grid gap-2">{byLetter(skills).map((section) => <div key={section.letter} role="group" aria-label={`Starting with ${section.letter}`}
        className="studio-letter-row">
        <span className="studio-letter" aria-hidden="true">{section.letter}</span>
        <div className="flex flex-wrap gap-2">{section.items.map((skill) => <label key={skill.id} className="career-badge">
          <input type="checkbox" className="mr-1" checked={value.includes(skill.id)} onChange={(event) => onChange(event.target.checked ? [...value, skill.id] : value.filter((item) => item !== skill.id))} />{skill.name}
        </label>)}</div>
      </div>)}</div>}
    {canAdd && !adding && <div><button type="button" className="ds-link text-sm" onClick={() => { setAdding(true); setProblem(""); }}>{`+ Add a new ${legend === "Technologies" ? "technology" : "skill"}`}</button></div>}
    {canAdd && adding && <div className="grid gap-3 rounded-lg border border-[color:var(--border)] p-3" role="group" aria-label="Add a new skill">
      <TextField label={legend === "Technologies" ? "Technology name" : "Skill name"} required maxLength={160} value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={enterAdds} />
      <Select label="Group" value={chosen} onChange={(e) => setGroupId(e.target.value)}>
        {byName(groups ?? []).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        <option value="new">New group…</option></Select>
      {chosen === "new" && <TextField label="New group name" required maxLength={160} value={groupName} onChange={(e) => setGroupName(e.target.value)} onKeyDown={enterAdds} />}
      {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <BusyButton className="ds-button ds-button-primary studio-small-button" busy={busy} busyText="Adding…" onClick={() => void add()}>{legend === "Technologies" ? "Add technology" : "Add skill"}</BusyButton>
        <button type="button" className="ds-button ds-button-secondary studio-small-button" disabled={busy} onClick={() => { setAdding(false); setProblem(""); }}>Cancel</button>
      </div>
    </div>}
  </fieldset>;
}

