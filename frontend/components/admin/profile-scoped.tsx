"use client";

import { CareerEditor } from "@/components/admin/career-editor";
import { SingleProfile } from "@/components/admin/single-profile";

/** Experience: the career editor for the single profile. */
export function ExperienceScreen() {
  return <SingleProfile>{(id) => <CareerEditor id={id} />}</SingleProfile>;
}

