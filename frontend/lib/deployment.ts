/** Whether this deployment is a preview (its pages must not be indexed or pinged). Pure: the env is passed in. */
export function isPreviewDeployment(env: Record<string, string | undefined>): boolean {
  return ["1", "true", "yes", "on"].includes((env.PREVIEW_NOINDEX ?? "").toLowerCase()) || env.VERCEL_ENV === "preview";
}
