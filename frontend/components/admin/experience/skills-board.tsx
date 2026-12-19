"use client";

import { useState, type DragEvent, type ReactNode } from "react";
import { GripVertical, MoreHorizontal, Star } from "lucide-react";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/menu";
import { byName } from "@/components/admin/ui/skill-chips";
import { describeSkillUsage, skillUsage, type CareerUsage } from "@/lib/career-tools";

export type BoardItem = { id: number; name: string; group?: number; revision: number; is_featured?: boolean };

const DRAG_TYPE = "application/x-studio-skill";

/**
 * Phase R9 part 2: the skills board. Groups are columns and skills are cards. Drag a card to another column to move
 * it; the ⋯ menu does the same from the keyboard or a touch screen ("Move to …"), and also has Edit and Delete. The
 * star marks a featured skill. Each card says where the skill is used.
 */
export function SkillsBoard({ groups, skills, usage, busy, onMove, onFeature, onEdit, onDelete, renderAdd, renderNotice }: {
  groups: BoardItem[]; skills: BoardItem[]; usage: CareerUsage | null; busy: boolean;
  onMove: (skill: BoardItem, group: BoardItem) => void;
  onFeature: (skill: BoardItem) => void;
  onEdit: (kind: "group" | "skill", item: BoardItem) => void;
  onDelete: (kind: "group" | "skill", item: BoardItem) => void;
  renderAdd: (group: BoardItem) => ReactNode;
  renderNotice: (group: BoardItem) => ReactNode;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const columns = byName(groups);

  function drop(event: DragEvent, group: BoardItem) {
    event.preventDefault();
    setOver(null); setDragging(null);
    const id = Number(event.dataTransfer.getData(DRAG_TYPE));
    const skill = skills.find((item) => item.id === id);
    if (skill && skill.group !== group.id) onMove(skill, group);
  }

  return <div className="skills-board" role="list" aria-label="Skill groups">
    {columns.map((group) => {
      const members = byName(skills.filter((skill) => skill.group === group.id));
      return <section key={group.id} role="listitem" aria-labelledby={`board-group-${group.id}`} className="skills-column" data-over={over === group.id || undefined}
        onDragOver={(event) => { if (dragging !== null && event.dataTransfer.types.includes(DRAG_TYPE)) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setOver(group.id); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }}
        onDrop={(event) => drop(event, group)}>
        <header className="skills-column-head">
          <h3 id={`board-group-${group.id}`} className="font-semibold">{group.name} <span className="ds-muted text-sm font-normal">· {members.length}</span></h3>
          <Menu label={`Group ${group.name}`} trigger={<button type="button" className="skills-icon-button" disabled={busy} aria-label={`Actions for group ${group.name}`}><MoreHorizontal size={16} aria-hidden="true" /></button>}>
            <MenuItem onSelect={() => onEdit("group", group)}>Rename group</MenuItem>
            <MenuItem destructive onSelect={() => onDelete("group", group)}>Delete group</MenuItem>
          </Menu>
        </header>
        {renderNotice(group)}
        {members.length === 0 ? <p className="skills-empty">No skills yet. Drag one here or add one below.</p> :
          <ul className="skills-cards" aria-label={`Skills in ${group.name}`}>{members.map((skill) => {
            const uses = describeSkillUsage(skillUsage(usage, skill.id));
            return <li key={skill.id} className="skills-card" draggable={!busy} data-dragging={dragging === skill.id || undefined}
              onDragStart={(event) => { event.dataTransfer.setData(DRAG_TYPE, String(skill.id)); event.dataTransfer.effectAllowed = "move"; setDragging(skill.id); }}
              onDragEnd={() => { setDragging(null); setOver(null); }}>
              <GripVertical size={14} aria-hidden="true" className="skills-grip" />
              <div className="min-w-0 flex-1">
                <p className="skills-card-name">{skill.name}</p>
                <p className="skills-card-usage">{uses}</p>
              </div>
              <button type="button" className="skills-icon-button" aria-pressed={skill.is_featured === true} disabled={busy} onClick={() => onFeature(skill)}
                aria-label={`Featured: ${skill.name}`} title={skill.is_featured ? "Featured. Click to unfeature." : "Feature this skill"}>
                <Star size={16} aria-hidden="true" fill={skill.is_featured ? "currentColor" : "none"} />
              </button>
              <Menu label={`Skill ${skill.name}`} trigger={<button type="button" className="skills-icon-button" disabled={busy} aria-label={`Actions for ${skill.name}`}><MoreHorizontal size={16} aria-hidden="true" /></button>}>
                {columns.length > 1 && <MenuLabel>Move to</MenuLabel>}
                {columns.filter((target) => target.id !== group.id).map((target) => <MenuItem key={target.id} onSelect={() => onMove(skill, target)}>{target.name}</MenuItem>)}
                {columns.length > 1 && <MenuSeparator />}
                <MenuItem onSelect={() => onEdit("skill", skill)}>Rename</MenuItem>
                <MenuItem destructive onSelect={() => onDelete("skill", skill)}>Delete</MenuItem>
              </Menu>
            </li>;
          })}</ul>}
        {renderAdd(group)}
      </section>;
    })}
  </div>;
}
