export const APP_NAME = "ShowUp";
export const APP_TAGLINE = "Tactical Student Project Collaboration Platform";

export type AppMode = "production" | "demo";

const configuredMode = process.env.NEXT_PUBLIC_APP_MODE;
export const APP_MODE: AppMode =
  configuredMode === "production" ? "production" : "demo";

export const DATA_SOURCE =
  process.env.NEXT_PUBLIC_DATA_SOURCE ??
  process.env.DATA_SOURCE ??
  "mock";

if (APP_MODE === "production" && DATA_SOURCE === "mock") {
  throw new Error(
    "Invalid configuration: production mode cannot use mock data. Set NEXT_PUBLIC_DATA_SOURCE=supabase."
  );
}
