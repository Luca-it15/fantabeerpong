import type { Match } from "./domain";

export interface MyMatchRow {
  match: Match;
  teamId: string;
  state: "scheduled" | "live" | "completed";
}
