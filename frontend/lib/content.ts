export type PublicationStatus = "draft" | "published" | "archived";

export type ProfilePreview = {
  id: number;
  slug: string;
  display_name: string;
  headline: string;
  bio: string;
  status: PublicationStatus;
  approved: boolean;
  publish_at: string | null;
  revision: number;
};
