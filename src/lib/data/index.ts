import type { DataClient } from "./client";
import { MockDataClient } from "./mockClient";
import { SupabaseDataClient } from "./supabaseClient";
import { APP_MODE, DATA_SOURCE } from "@/lib/config";

if (APP_MODE === "production" && DATA_SOURCE === "mock") {
  throw new Error(
    "Invalid configuration: production mode cannot use mock data. Set NEXT_PUBLIC_DATA_SOURCE=supabase."
  );
}

export const dataClient: DataClient =
  DATA_SOURCE === "supabase" ? new SupabaseDataClient() : new MockDataClient();
