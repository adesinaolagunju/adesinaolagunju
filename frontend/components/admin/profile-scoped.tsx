"use client";

import { CareerEditor } from "@/components/admin/career-editor";
import { PortfolioEditor } from "@/components/admin/portfolio-editor";
import { SingleProfile } from "@/components/admin/single-profile";

/** Experience: the career editor for the single profile. */
export function ExperienceScreen() {
  return <SingleProfile>{(id) => <CareerEditor id={id} />}</SingleProfile>;
}

/** Work: the case-study editor for the single profile. */
export function WorkScreen() {
  return <SingleProfile>{(id) => <PortfolioEditor id={id} />}</SingleProfile>;
}
