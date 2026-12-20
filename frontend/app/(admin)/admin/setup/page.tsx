import type { Metadata } from "next";
import { SetupWizard } from "@/components/admin/setup/setup-wizard";

// Phase R11 part 3: the first-run setup wizard. Open only on a fresh database with SETUP_TOKEN set on the backend.
export const metadata: Metadata = { title: "Set up your site" };

export default function SetupPage() {
  return <SetupWizard />;
}
