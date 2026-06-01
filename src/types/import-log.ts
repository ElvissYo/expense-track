export type ImportLog = {
  id: string;
  source: string;
  status: "received" | "imported" | "skipped_duplicate" | "needs_review" | "failed";
  message: string | null;
  created_at: string;
};
