import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SkillChips, byLetter, byName, initialOf } from "@/components/admin/ui/skill-chips";

describe("skill and category order", () => {
  it("sorts by name, ignoring case", () => {
    expect(byName([{ name: "web" }, { name: "Cloud" }, { name: "backend" }]).map((item) => item.name)).toEqual(["backend", "Cloud", "web"]);
  });

  it("shows skills alphabetically even when a new one was added at the end", () => {
    render(<SkillChips skills={[{ id: 1, name: "Redis" }, { id: 2, name: "django" }, { id: 3, name: "Celery" }]} value={[]} onChange={() => {}} />);
    expect(screen.getAllByRole("checkbox").map((box) => box.parentElement?.textContent)).toEqual(["Celery", "django", "Redis"]);
  });

  it("groups under the first letter: accents ignored, lower case joined, digits and symbols under #", () => {
    expect(["Élan", "angular", "3D printing", "Azure", ".NET"].map(initialOf)).toEqual(["E", "A", "#", "A", "#"]);
    const sections = byLetter([{ name: "Redis" }, { name: "angular" }, { name: "Azure" }, { name: "3D printing" }, { name: "react" }]);
    expect(sections.map((section) => [section.letter, section.items.map((item) => item.name)])).toEqual([
      ["#", ["3D printing"]], ["A", ["angular", "Azure"]], ["R", ["react", "Redis"]],
    ]);
  });

  it("shows a letter heading before each run of skills", () => {
    render(<SkillChips skills={[{ id: 1, name: "Redis" }, { id: 2, name: "Django" }, { id: 3, name: "Docker" }]} value={[]} onChange={() => {}} />);
    expect(screen.getAllByRole("group", { name: /^Starting with/ }).map((group) => group.getAttribute("aria-label"))).toEqual(["Starting with D", "Starting with R"]);
    expect(screen.getByRole("group", { name: "Starting with D" })).toHaveTextContent("DDjangoDocker");
  });
});
