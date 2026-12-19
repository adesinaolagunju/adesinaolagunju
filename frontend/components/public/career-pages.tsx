import Image from "next/image";
import Link from "next/link";
import { Award, Briefcase, Download, ExternalLink, GraduationCap, MapPin, Star } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { AvailabilityPill } from "@/components/public/availability-pill";
import { PageActions } from "@/components/public/page-actions";
import { getPublicSite, getSiteCopy, type PublicSite } from "@/lib/public-site";
import { structuredOrigin } from "@/lib/seo";
import { groupRoles, initialsOf, skillUse, type RoleGroup } from "@/lib/profile-pages";
import { CertificateGallery } from "@/components/public/certificate-gallery";
import { PrintButton } from "@/components/public/print-button";
import { formatPartial, formatRange, safeExternalUrl, safeMediaUrl,
  type PublicCareer, type PublicCredential, type PublicEducation, type PublicExperience, type PublicSkillGroup } from "@/lib/career";
import { getPublicCareer } from "@/lib/public-career";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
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

/** The public site (availability, location), or nothing: the Experience page never fails because of it. */
async function siteOrNull(): Promise<PublicSite | null> {
  try {
    const result = await getPublicSite();
    return result.ok ? result.data : null;
  } catch {
    return null;
  }
}

const SKILL_CHIP_LIMIT = 8;

function SkillChips({ skills, className = "" }: { skills: PublicExperience["skills"]; className?: string }) {
  if (!skills.length) return null;
  const shown = skills.slice(0, SKILL_CHIP_LIMIT);
  const more = skills.length - shown.length;
  return <ul className={`r7-chips ${className}`} aria-label="Skills used">
    {shown.map((skill) => <li key={skill.slug}>{skill.name}</li>)}
    {more > 0 && <li className="r7-chip-more">+{more} more<span className="sr-only">: {skills.slice(SKILL_CHIP_LIMIT).map((skill) => skill.name).join(", ")}</span></li>}
  </ul>;
}

function VerifyLink({ url, label }: { url: string | null; label: string }) {
  const safe = safeExternalUrl(url);
  if (!safe) return null;
  return <a className="ds-link r7-verify" href={safe} target="_blank" rel="noopener noreferrer">{label} <ExternalLink aria-hidden="true" size={14} /><span className="sr-only"> (opens in a new tab)</span></a>;
}

/** One role. `grouped`: the organisation is the group heading, so the role is one level below and the line omits it. */
function RoleCard({ item, grouped }: { item: PublicExperience; grouped: boolean }) {
  const Heading = grouped ? "h4" : "h3";
  const range = formatRange(item, "is_current");
  const meta = [grouped ? null : item.organization, item.location].filter(Boolean).join(" · ");
  return <article id={`experience-${item.slug}`} className="r7-role">
    <div className="r7-role-head">
      <Heading className="r7-role-title">{item.role}</Heading>
      <div className="r7-badges">
        {item.employment_type && <Badge>{item.employment_type}</Badge>}
        {item.is_current && <Badge tone="success">Current</Badge>}
        {item.is_redacted && <Badge tone="warning">Details withheld</Badge>}
      </div>
    </div>
    {(range || meta) && <p className="r7-meta">{range && <span className="r7-dates">{range}</span>}{range && meta && <span aria-hidden="true"> · </span>}{meta}</p>}
    {item.is_redacted && <p className="ds-muted">This role is included without identifying details at the owner&apos;s request.</p>}
    {item.summary && <p className="r7-summary">{item.summary}</p>}
    {item.achievements.length > 0 && <ul className="r7-highlights">{item.achievements.map((entry) => <li key={entry}>{entry}</li>)}</ul>}
    <SkillChips skills={item.skills} />
    <VerifyLink url={item.verified_url} label="Verification record" />
    {item.media && <div><MediaThumb media={item.media} /></div>}
  </article>;
}

function RoleGroupItem({ group }: { group: RoleGroup }) {
  const grouped = group.roles.length > 1;
  const first = group.roles.at(-1)!;
  const last = group.roles[0];
  const start = formatPartial(first, "start");
  const end = last.is_current ? "Present" : formatPartial(last, "end");
  return <li className="r7-timeline-item">
    <span className="r7-monogram" aria-hidden="true">{group.organization ? initialsOf(group.organization) : <Briefcase size={20} />}</span>
    <div className="r7-timeline-body">
      {grouped && <div className="r7-org-head">
        <h3 className="r7-org-title">{group.organization}</h3>
        <p className="r7-meta">{group.roles.length} roles{start ? ` · ${start}${end ? ` – ${end}` : ""}` : ""}</p>
      </div>}
      {grouped
        ? <ol className="r7-org-roles">{group.roles.map((item) => <li key={item.slug}><RoleCard item={item} grouped /></li>)}</ol>
        : <RoleCard item={group.roles[0]} grouped={false} />}
    </div>
  </li>;
}

function EducationCard({ item }: { item: PublicEducation }) {
  const range = formatRange(item, "is_current");
  return <li id={`education-${item.slug}`} className="r7-timeline-item">
    <span className="r7-monogram" aria-hidden="true">{item.organization ? initialsOf(item.organization) : <GraduationCap size={20} />}</span>
    <article className="r7-timeline-body r7-role">
      <div className="r7-role-head">
        <h3 className="r7-role-title">{item.degree}</h3>
        {item.is_current && <div className="r7-badges"><Badge tone="success">Current</Badge></div>}
      </div>
      <p className="r7-meta">{range && <span className="r7-dates">{range}</span>}{range && <span aria-hidden="true"> · </span>}{[item.organization, item.field_of_study, item.location].filter(Boolean).join(" · ")}</p>
      {item.summary && <p className="r7-summary">{item.summary}</p>}
      {item.achievements.length > 0 && <ul className="r7-highlights">{item.achievements.map((entry) => <li key={entry}>{entry}</li>)}</ul>}
      <VerifyLink url={item.verified_url} label="Institution record" />
      {item.media && <div><MediaThumb media={item.media} /></div>}
    </article>
  </li>;
}

function SkillBoard({ groups, use }: { groups: PublicSkillGroup[]; use: Map<string, number> }) {
  return <div className="r7-skill-grid">{groups.map((group) => <Card as="section" key={group.slug} id={`skills-${group.slug}`} aria-labelledby={`skills-${group.slug}-title`}>
    <h3 id={`skills-${group.slug}-title`} className="ui-card-title">{group.name}</h3>
    {group.description && <p className="ds-muted mt-2">{group.description}</p>}
    <ul className="r7-chips mt-4">{group.skills.map((skill) => {
      const count = use.get(skill.slug) ?? 0;
      return <li key={skill.slug} data-used={count > 0 ? "" : undefined} data-featured={skill.is_featured ? "" : undefined}>
        {skill.is_featured && <Star aria-hidden="true" size={14} className="r7-chip-star" />}{skill.name}{skill.is_featured && <span className="sr-only"> (featured)</span>}
        {count > 0 && <span className="r7-chip-count"><span className="sr-only"> used in </span>{count} {count === 1 ? "role" : "roles"}</span>}</li>;
    })}</ul>
  </Card>)}</div>;
}

/**
 * /experience (phase R7 look): a hero with the résumé actions, a sticky contents bar, then experience (roles grouped by
 * organisation), education, skills (with how many roles use each), credentials, awards and languages. Prints as a
 * one-column black-on-white résumé.
 */
export async function ExperiencePage() {
  const result = await readPublicOrUnavailable(getPublicCareer());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const career = result.data;
  // Phase R10 part 2: awards and languages (empty unless switched on in Studio ▸ Site ▸ Features).
  const [copy, extras, site] = await Promise.all([getSiteCopy(), extrasOrNone(), siteOrNull()]);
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
  const origin = structuredOrigin();
  const location = site?.contact.location ?? "";
  const availability = site?.chrome.availability ?? null;
  return <main id="main-content" tabIndex={-1} className="flex-1">
    <header className="r7-hero">
      <div className="ui-container r7-hero-inner">
        <p className="ui-eyebrow">Experience</p>
        <h1 className="r7-title">{career.display_name}</h1>
        {career.headline && <p className="editorial r7-lede">{career.headline}</p>}
        {(availability || location) && <div className="r7-hero-meta">
          {availability && <AvailabilityPill value={availability} />}
          {location && <p className="r7-location"><MapPin aria-hidden="true" size={16} />{location}</p>}
        </div>}
        {origin && <p className="print-only r7-print-url">{origin.replace(/^https?:\/\//, "")}/experience</p>}
        <div className="r7-actions no-print">
          {career.navigation.includes("resume") && <Button asChild><a href="/resume.pdf"><Download aria-hidden="true" size={18} />{copy("experience.download")}</a></Button>}
          <PageActions printLabel={copy("experience.print")} copyLabel={copy("experience.copy_link")} />
        </div>
      </div>
    </header>

    <nav aria-label="Contents" className="r7-contents no-print">
      <ul className="ui-container">{sections.map((item) => <li key={item.id}><Link href={`#${item.id}`}>{item.label}</Link></li>)}</ul>
    </nav>

    <div className="ui-container r7-sheet">
      {career.experiences.length > 0 && <section id="experience" aria-labelledby="experience-title" className="r7-section">
        <h2 id="experience-title" className="r7-section-title">Experience</h2>
        <ol className="r7-timeline">{groupRoles(career.experiences).map((group) => <RoleGroupItem key={group.key} group={group} />)}</ol>
      </section>}
      {career.education.length > 0 && <section id="education" aria-labelledby="education-title" className="r7-section">
        <h2 id="education-title" className="r7-section-title">Education</h2>
        <ol className="r7-timeline">{career.education.map((item) => <EducationCard key={item.slug} item={item} />)}</ol>
      </section>}
      {career.skill_groups.length > 0 && <section id="skills" aria-labelledby="skills-title" className="r7-section">
        <h2 id="skills-title" className="r7-section-title">Skills</h2>
        <SkillBoard groups={career.skill_groups} use={skillUse(career.experiences)} />
      </section>}
      {career.credentials.length > 0 && <section id="credentials" aria-labelledby="credentials-title" className="r7-section">
        <h2 id="credentials-title" className="r7-section-title">Credentials</h2>
        <CertificateGallery credentials={career.credentials} />
      </section>}
      {extras.awards.length > 0 && <section id="awards" aria-labelledby="awards-title" className="r7-section">
        <h2 id="awards-title" className="r7-section-title">{copy("experience.awards_title")}</h2>
        <ul className="r7-card-grid">{extras.awards.map((item) => <Card as="li" key={`${item.title}-${item.year ?? ""}`} className="r7-award">
          <span className="r7-award-icon" aria-hidden="true"><Award size={20} /></span>
          <h3 className="ui-card-title">{item.url
            ? <a className="ds-link" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}<span className="sr-only"> (opens in a new tab)</span></a>
            : item.title}</h3>
          {(item.issuer || item.year) && <p className="r7-meta">{[item.issuer, item.year].filter(Boolean).join(", ")}</p>}
          {item.description && <p>{item.description}</p>}
        </Card>)}</ul>
      </section>}
      {extras.languages.length > 0 && <section id="languages" aria-labelledby="languages-title" className="r7-section">
        <h2 id="languages-title" className="r7-section-title">{copy("experience.languages_title")}</h2>
        <dl className="r7-languages">{extras.languages.map((item) => <div key={item.name}>
          <dt>{item.name}</dt><dd>{item.proficiency_label}</dd>
        </div>)}</dl>
      </section>}
    </div>
  </main>;
}
