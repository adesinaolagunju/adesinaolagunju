// Isolated published-career fixture for server-rendered UX verification.
import { createServer } from "node:http";
import { mkdir, mkdtemp } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const port = 13995;
const screenshotDir = process.env.CAREER_SCREENSHOT_DIR ?? "../report/assets/phase-10";
const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
const career = {
  slug: "fixture", display_name: "Fixture career", headline: "Illustrative career fixture",
  navigation: ["experience", "education", "skills", "certifications", "resume"],
  experiences: [
    { slug: "dated", role: "Engineer", organization: "Example Studio", employment_type: "Contract",
      location: "Remote", summary: "Illustrative role.", achievements: ["Illustrative achievement."],
      is_current: false, is_redacted: false, start_precision: "month", start_year: 2020, start_month: 3,
      start_day: null, end_precision: "year", end_year: 2022, end_month: null, end_day: null,
      verified_url: null, skills: [{ slug: "django", name: "Django" }], media: null },
    { slug: "private", role: "Confidential experience", organization: null, employment_type: "",
      location: null, summary: "", achievements: [], is_current: true, is_redacted: true,
      start_precision: "year", start_year: 2023, start_month: null, start_day: null,
      end_precision: "", end_year: null, end_month: null, end_day: null, verified_url: null,
      skills: [], media: null },
  ],
  education: [{ slug: "degree", degree: "Illustrative degree", field_of_study: "Computing",
    organization: "Example School", location: "Campus", summary: "", achievements: [], is_current: false,
    start_precision: "year", start_year: 2016, start_month: null, start_day: null,
    end_precision: "year", end_year: 2020, end_month: null, end_day: null, verified_url: "", media: null }],
  skill_groups: [{ slug: "engineering", name: "Engineering", description: "Illustrative group", position: 0,
    skills: [{ slug: "django", name: "Django", description: "", position: 0, is_featured: true }] }],
  credentials: [
    { slug: "verified", title: "Verified certificate", issuer: "Example issuer", credential_id: "EX-1",
      credential_type: "Course", description: "Illustrative certificate.", achievements: [],
      verification_status: "verified", verified_url: "https://example.com/verify", issued_precision: "year",
      issued_year: 2024, issued_month: null, issued_day: null, expires_precision: "", expires_year: null,
      expires_month: null, expires_day: null, skills: [{ slug: "django", name: "Django" }], media: null },
    { slug: "unverified", title: "Pending certificate", issuer: "Example issuer", credential_id: "",
      credential_type: "", description: "", achievements: [], verification_status: "unverified",
      verified_url: null, issued_precision: "month", issued_year: 2025, issued_month: 2, issued_day: null,
      expires_precision: "", expires_year: null, expires_month: null, expires_day: null, skills: [], media: null },
  ],
};
const backend = createServer((req, res) => {
  if (req.url === "/api/v1/public/site-settings/fixture") {
    const data = { slug: "fixture", display_name: "Fixture career", navigation: career.navigation, social_links: [] };
    res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); return;
  }
  if (req.url === "/api/v1/public/career/fixture") {
    res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(career)); return;
  }
  if (req.url === "/api/v1/public/resume/fixture/pdf") {
    res.writeHead(200, { "Content-Type": "application/pdf" }); res.end(pdf); return;
  }
  res.writeHead(404); res.end();
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const next = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  cwd: process.cwd(), detached: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backend.address().port}`, SITE_PROFILE_SLUG: "fixture" },
});
function ready(child) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("Next start timeout")), 30000);
    child.stdout.on("data", (data) => { output += data; if (output.includes("Ready")) { clearTimeout(timer); resolve(); } });
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Next exited: ${code}`)); });
  });
}
try {
  await ready(next);
  const experience = await (await fetch(`http://127.0.0.1:${port}/experience`)).text();
  for (const marker of ["2020-03", "2022", "Current", "Details withheld", "Confidential experience", "Illustrative achievement"]) {
    if (!experience.includes(marker)) throw new Error(`Missing experience marker: ${marker}`);
  }
  const skills = await (await fetch(`http://127.0.0.1:${port}/skills`)).text();
  if (!skills.includes("Engineering") || !skills.includes("Django") || /proficiency|percent/i.test(skills)) throw new Error("Skill grouping failed");
  const certifications = await (await fetch(`http://127.0.0.1:${port}/certifications`)).text();
  for (const marker of ["Verified certificate", "Pending certificate", "Verified only", "View certificate", "2025-02"]) {
    if (!certifications.includes(marker)) throw new Error(`Missing certificate marker: ${marker}`);
  }
  const resume = await (await fetch(`http://127.0.0.1:${port}/resume`)).text();
  if (!resume.includes("Print / save as PDF") || !resume.includes("Download approved PDF")) throw new Error("Resume actions missing");
  const response = await fetch(`http://127.0.0.1:${port}/api/resume/fixture`);
  if (!response.ok || !(await response.text()).startsWith("%PDF")) throw new Error("PDF proxy failed");
  await mkdir(path.resolve(screenshotDir), { recursive: true });
  for (const [route, size, file] of [["certifications", "1440,900", "certifications-desktop.png"],
    ["experience", "390,900", "experience-mobile.png"], ["resume", "1440,900", "resume-desktop.png"]]) {
    const userData = await mkdtemp("/tmp/opencode/career-chrome-");
    const chrome = spawn("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--no-first-run",
      `--user-data-dir=${userData}`, `--window-size=${size}`, `--screenshot=${path.resolve(screenshotDir, file)}`,
      `http://127.0.0.1:${port}/${route}`], { stdio: "ignore" });
    const [code] = await once(chrome, "exit");
    if (code !== 0) throw new Error(`Screenshot failed: ${route}`);
  }
  console.log("Career routes, partial dates, grouped skills, certificate filters, confidential redaction, resume actions and PDF proxy verified; three fixture screenshots captured.");
} finally {
  if (next.pid) process.kill(-next.pid, "SIGTERM");
  backend.close();
}
