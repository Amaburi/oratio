import { createClient } from "@supabase/supabase-js";
import type { Session } from "./report";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db = url && key ? createClient(url, key) : null;
export async function reports(owner: string): Promise<Session[]> {
  if (!db) return [];
  const { data, error } = await db
    .from("practice_sessions")
    .select("id,report")
    .eq("owner_id", owner)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((row) => ({ ...row.report, id: row.id }));
}
export async function persist(owner: string, report: Session) {
  const { ser: _localOnly, followups: _private, plan, ...rest } = report;
  const summary = {
    ...rest,
    plan: plan?.map(({ quote, ...fields }) => fields),
  };
  if (!db) throw Error();
  const { error } = await db
    .from("practice_sessions")
    .upsert(
      { id: report.id, owner_id: owner, report: summary },
      { onConflict: "owner_id,id" },
    );
  if (error) throw error;
}
