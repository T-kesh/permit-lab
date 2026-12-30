const publicHost = "permitlab.vercel.app";

// Vercel also exposes the production domain to preview builds. Require the
// production target before pinning this project's one public serving origin.
export function productionOrigin(env: NodeJS.ProcessEnv): string {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production") return "";
  const project =
    env.VERCEL_PROJECT_NAME === "permitlab" &&
    env.VERCEL_GIT_REPO_OWNER?.toLowerCase() === "t-kesh" &&
    env.VERCEL_GIT_REPO_SLUG === "permit-lab";
  return env.VERCEL_PROJECT_PRODUCTION_URL === publicHost || project ? `https://${publicHost}` : "";
}

// Keep an explicit HTTPS origin for previews and other installations. A
// copied trailing slash or newline is harmless. Paths and credentials are not.
export function configuredOrigin(value: string | undefined): string {
  const text = value?.trim();
  if (!text || !/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?\/?$/i.test(text)) return "";
  return URL.canParse(text) ? new URL(text).origin : "";
}
