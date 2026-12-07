"use client";

import { ExperienceEditor } from "@/components/admin/experience/experience-editor";
import { SingleProfile } from "@/components/admin/single-profile";

/** Experience: the career editor for the single profile. */
export function ExperienceScreen() {
  return <SingleProfile>{(id) => <ExperienceEditor id={id} />}</SingleProfile>;
}

