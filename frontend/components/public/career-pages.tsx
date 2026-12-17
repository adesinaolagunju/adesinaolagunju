import Image from "next/image";
import Link from "next/link";
import { CertificateGallery } from "@/components/public/certificate-gallery";
import { PrintButton } from "@/components/public/print-button";
import { formatPartial, formatRange, safeExternalUrl, safeMediaUrl,
  type PublicCareer, type PublicCredential, type PublicEducation, type PublicExperience, type PublicSkillGroup } from "@/lib/career";
import { getPublicCareer } from "@/lib/public-career";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getSiteCopy } from "@/lib/public-site";
import { extrasOrNone } from "@/lib/public-extras";

export type CareerMode = "experience" | "education" | "skills" | "certifications" | "resume";

const labels: Record<CareerMode, string> = {
  experience: "Experience", education: "Education", skills: "Skills",
  certifications: "Certifications", resume: "Résumé",
};

function MediaThumb({ media }: { media: PublicExperience["media"] }) {
  const url = safeMediaUrl(media?.url);
  if (!url || !media) return null;
  return <Image sizes={"(min-width: 768px) 480px, 100vw"} src={url} alt={media.alt} width={Math.min(media.width, 480)} height={Math.min(media.height, 320)} className="career-thumb" />;
}

function ExperienceItem({ item }: { item: PublicExperience }) {
  return <li id={`experience-${item.slug}`} className="career-entry">
    <div className="career-entry-head">
      <p className="ds-muted text-sm">{formatRange(item, "is_current")}</p>
      {item.is_current && <span className="career-badge">Current</span>}
      {item.is_redacted && <span className="career-badge">Details withheld</span>}
    </div>
    <h2 className="mt-2 text-2xl font-semibold">{item.role}</h2>
    {item.organization && <p className="ds-muted mt-1">{item.organization}{item.employment_type ? ` · ${item.employment_type}` : ""}{item.location ? ` · ${item.location}` : ""}</p>}
    {item.is_redacted && <p className="ds-muted mt-3">This role is included without identifying details at the owner&apos;s request.</p>}
    {item.summary && <p className="ds-prose mt-4 whitespace-pre-wrap">{item.summary}</p>}
    {item.achievements.length > 0 && <ul className="career-list mt-4">{item.achievements.map((entry) => <li key={entry}>{entry}</li>)}</ul>}
    {item.skills.length > 0 && <ul className="career-tags mt-4">{item.skills.map((skill) => <li key={skill.slug}>{skill.name}</li>)}</ul>}
    {item.verified_url && safeExternalUrl(item.verified_url) && <a className="ds-link mt-4 inline-block text-sm" href={safeExternalUrl(item.verified_url) ?? "#"} target="_blank" rel="noopener noreferrer">Verification record<span className="sr-only"> (opens in a new tab)</span></a>}
    <div className="mt-4"><MediaThumb media={item.media} /></div>
  </li>;
}

function EducationItem({ item }: { item: PublicEducation }) {
  return <li id={`education-${item.slug}`} className="career-entry">
    <div className="career-entry-head"><p className="ds-muted text-sm">{formatRange(item, "is_current")}</p>{item.is_current && <span className="career-badge">Current</span>}</div>
    <h2 className="mt-2 text-2xl font-semibold">{item.degree}</h2>
    <p className="ds-muted mt-1">{[item.organization, item.field_of_study, item.location].filter(Boolean).join(" · ")}</p>
    {item.summary && <p className="ds-prose mt-4 whitespace-pre-wrap">{item.summary}</p>}
    {item.achievements.length > 0 && <ul className="career-list mt-4">{item.achievements.map((entry) => <li key={entry}>{entry}</li>)}</ul>}
    {item.verified_url && safeExternalUrl(item.verified_url) && <a className="ds-link mt-4 inline-block text-sm" href={safeExternalUrl(item.verified_url) ?? "#"} target="_blank" rel="noopener noreferrer">Institution record<span className="sr-only"> (opens in a new tab)</span></a>}
    <div className="mt-4"><MediaThumb media={item.media} /></div>
  </li>;
}

function SkillsList({ groups }: { groups: PublicSkillGroup[] }) {
  return <div className="career-skill-grid">{groups.map((group) => <section key={group.slug} id={`skills-${group.slug}`} className="skill-group">
    <h2 className="text-xl font-semibold">{group.name}</h2>
    {group.description && <p className="ds-muted mt-2">{group.description}</p>}
    <ul className="career-tags mt-4">{group.skills.map((skill) => <li key={skill.slug}>{skill.name}</li>)}</ul>
  </section>)}</div>;
}

function CredentialRow({ item }: { item: PublicCredential }) {
  return <li id={`certification-${item.slug}`} className="career-entry">
    <div className="career-entry-head"><p className="ds-muted text-sm">{formatPartial(item, "issued") ? `Issued ${formatPartial(item, "issued")}` : ""}</p>{item.verification_status === "verified" && <span className="career-badge">Verified</span>}</div>
    <h2 className="mt-2 text-xl font-semibold">{item.title}</h2>
    <p className="ds-muted mt-1">{item.issuer ?? "Issuer not published"}{item.credential_type ? ` · ${item.credential_type}` : ""}</p>
    {item.description && <p className="ds-prose mt-3 whitespace-pre-wrap">{item.description}</p>}
    {item.skills.length > 0 && <ul className="career-tags mt-3">{item.skills.map((skill) => <li key={skill.slug}>{skill.name}</li>)}</ul>}
  </li>;
}

function Empty({ label }: { label: string }) {
  return <p className="ds-muted mt-8">No {label} have been published yet.</p>;
}

export function CareerPageContent({ mode, career, preview = false }: { mode: CareerMode; career: PublicCareer; preview?: boolean }) {
  const Main = preview ? "div" : "main";
  return <Main {...(!preview ? { id: "main-content", tabIndex: -1 } : {})} className={preview ? "" : "ds-container flex-1 py-16 sm:py-24"}>
    <div className={preview ? "max-w-4xl" : "mt-10 max-w-4xl"}>
      <p className="ds-muted">{labels[mode]}</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{mode === "resume" ? career.display_name : labels[mode]}</h1>
      {career.headline && <p className="editorial ds-muted mt-4 text-xl">{career.headline}</p>}

      {mode === "experience" && (career.experiences.length ? <ol className="career-timeline mt-12">{career.experiences.map((item) => <ExperienceItem key={item.slug} item={item} />)}</ol> : <Empty label="roles" />)}
      {mode === "education" && (career.education.length ? <ol className="career-timeline mt-12">{career.education.map((item) => <EducationItem key={item.slug} item={item} />)}</ol> : <Empty label="qualifications" />)}
      {mode === "skills" && (career.skill_groups.length ? <div className="mt-12"><SkillsList groups={career.skill_groups} /></div> : <Empty label="skill groups" />)}
      {mode === "certifications" && (career.credentials.length ? <div className="mt-10"><CertificateGallery credentials={career.credentials} /></div> : <Empty label="certificates" />)}
      {mode === "resume" && <div className="resume-sheet mt-12">
        {!preview && <div className="resume-actions no-print"><PrintButton />{career.navigation.includes("resume") && <a className="ds-button ds-button-secondary" href="/resume.pdf">Download résumé (PDF)</a>}</div>}
        <section className="resume-section"><h2 className="resume-heading">Experience</h2>{career.experiences.length ? <ol className="career-timeline">{career.experiences.map((item) => <ExperienceItem key={item.slug} item={item} />)}</ol> : <Empty label="roles" />}</section>
        <section className="resume-section"><h2 className="resume-heading">Education</h2>{career.education.length ? <ol className="career-timeline">{career.education.map((item) => <EducationItem key={item.slug} item={item} />)}</ol> : <Empty label="qualifications" />}</section>
        <section className="resume-section"><h2 className="resume-heading">Skills</h2>{career.skill_groups.length ? <SkillsList groups={career.skill_groups} /> : <Empty label="skill groups" />}</section>
        <section className="resume-section"><h2 className="resume-heading">Certifications</h2>{career.credentials.length ? <ul className="career-timeline">{career.credentials.map((item) => <CredentialRow key={item.slug} item={item} />)}</ul> : <Empty label="certificates" />}</section>
      </div>}
    </div>
  </Main>;
}

/** /experience: experience, education, skills and credentials as anchored sections. Credential filters run in the browser. */
export async function ExperiencePage() {
  const result = await readPublicOrUnavailable(getPublicCareer());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const career = result.data;
  // Phase R10 part 2: awards and languages (empty unless switched on in Studio ▸ Site ▸ Features).
  const [copy, extras] = await Promise.all([getSiteCopy(), extrasOrNone()]);
  const hasContent = career.experiences.length + career.education.length + career.skill_groups.length + career.credentials.length +
    extras.awards.length + extras.languages.length > 0;
  if (!hasContent) return <PublicNotFound parentHref="/" parentLabel="Home" />;
  const sections = [
    { id: "experience", label: "Experience", show: career.experiences.length > 0 },
    { id: "education", label: "Education", show: career.education.length > 0 },
    { id: "skills", label: "Skills", show: career.skill_groups.length > 0 },
    { id: "credentials", label: "Credentials", show: career.credentials.length > 0 },
    { id: "awards", label: copy("experience.awards_title"), show: extras.awards.length > 0 },
    { id: "languages", label: copy("experience.languages_title"), show: extras.languages.length > 0 },
  ].filter((item) => item.show);
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    <p className="ds-muted">Experience</p>
    <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{career.display_name}</h1>
    {career.headline && <p className="editorial ds-muted mt-4 text-xl">{career.headline}</p>}
    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
      <nav aria-label="Contents" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {sections.map((item) => <Link key={item.id} className="ds-link" href={`#${item.id}`}>{item.label}</Link>)}
      </nav>
      {career.navigation.includes("resume") && <a className="ds-button ds-button-secondary" href="/resume.pdf">{copy("experience.download")}</a>}
    </div>

    {career.experiences.length > 0 && <section id="experience" className="scroll-mt-28 mt-14">
      <h2 className="text-3xl font-semibold">Experience</h2>
      <ol className="career-timeline mt-8">{career.experiences.map((item) => <ExperienceItem key={item.slug} item={item} />)}</ol>
    </section>}
    {career.education.length > 0 && <section id="education" className="scroll-mt-28 mt-14">
      <h2 className="text-3xl font-semibold">Education</h2>
      <ol className="career-timeline mt-8">{career.education.map((item) => <EducationItem key={item.slug} item={item} />)}</ol>
    </section>}
    {career.skill_groups.length > 0 && <section id="skills" className="scroll-mt-28 mt-14">
      <h2 className="text-3xl font-semibold">Skills</h2>
      <div className="mt-8"><SkillsList groups={career.skill_groups} /></div>
    </section>}
    {career.credentials.length > 0 && <section id="credentials" className="scroll-mt-28 mt-14">
      <h2 className="text-3xl font-semibold">Credentials</h2>
      <div className="mt-8"><CertificateGallery credentials={career.credentials} /></div>
    </section>}
    {extras.awards.length > 0 && <section id="awards" className="scroll-mt-28 mt-14">
      <h2 className="text-3xl font-semibold">{copy("experience.awards_title")}</h2>
      <ul className="career-timeline mt-8">{extras.awards.map((item) => <li key={`${item.title}-${item.year ?? ""}`} className="award-item">
        <h3 className="text-xl font-semibold">{item.url
          ? <a className="ds-link" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}<span className="sr-only"> (opens in a new tab)</span></a>
          : item.title}</h3>
        {(item.issuer || item.year) && <p className="ds-muted mt-1">{[item.issuer, item.year].filter(Boolean).join(", ")}</p>}
        {item.description && <p className="mt-2">{item.description}</p>}
      </li>)}</ul>
    </section>}
    {extras.languages.length > 0 && <section id="languages" className="scroll-mt-28 mt-14">
      <h2 className="text-3xl font-semibold">{copy("experience.languages_title")}</h2>
      <dl className="language-list mt-8">{extras.languages.map((item) => <div key={item.name}>
        <dt className="font-semibold">{item.name}</dt><dd className="ds-muted">{item.proficiency_label}</dd>
      </div>)}</dl>
    </section>}
  </main>;
}
