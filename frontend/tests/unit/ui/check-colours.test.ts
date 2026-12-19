import { describe, expect, it } from "vitest";
import { checkProject, checkText } from "../../../scripts/check-colours.mjs";

type Problem = { file: string; line: number; kind: string; value: string };
const check = checkText as (file: string, text: string) => { errors: Problem[]; notices: Problem[] };

describe("colour guard (R3)", () => {
  it("rejects raw hex colours in components and CSS outside the token block", () => {
    expect(check("components/public/x.tsx", 'const style = { color: "#14213d" };').errors).toHaveLength(1);
    expect(check("components/ui/ui.css", ".x { border-color: #abc; }").errors[0].value).toBe("#abc");
    const sheet = ["/* tokens:start */", ":root { --color-bg: #fafaf7; }", "/* tokens:end */", ".y { color: #000; }"].join("\n");
    expect(check("app/globals.css", sheet).errors.map((item) => item.line)).toEqual([4]);
  });

  it("ignores anchors, ids and longer words, and honours a reasoned allow comment", () => {
    expect(check("components/public/x.tsx", '<a href="#main-content">Skip</a> <a href="#top">Top</a>').errors).toEqual([]);
    expect(check("components/public/x.tsx", 'const value = "#000000"; // colour-lint-allow: form value').errors).toEqual([]);
    expect(check("lib/theme-tokens.ts", 'primary: "#14213D"').errors).toEqual([]);
  });

  it("rejects Tailwind palette colours on the public site and, since R8, in the Studio", () => {
    expect(check("components/public/x.tsx", '<p className="text-red-700 mt-2">').errors[0].value).toBe("text-red-700");
    expect(check("components/ui/x.tsx", '<p className="hover:bg-white">').errors).toHaveLength(1);
    const studio = check("components/admin/x.tsx", '<p className="text-red-700">');
    expect(studio.errors[0].value).toBe("text-red-700");
    expect(studio.notices).toEqual([]);
    expect(check("components/public/x.tsx", '<p className="text-muted bg-surface">').errors).toEqual([]);
  });

  it("passes on the project as it is", () => {
    expect((checkProject() as { errors: Problem[] }).errors).toEqual([]);
  });
});
