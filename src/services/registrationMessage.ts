import { isRegistration } from "../domain/teams/teamRules";
import type { Team, TournamentSettings } from "../types/domain";

export function publicText(value: unknown) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\S*@\S+|(?:https?:\/\/|www\.)\S+|\+?\d(?:[\s()./-]*\d){6,}/gi, "")
    .replace(/\s+/g, " ").trim();
}

function timestamp(value: unknown) {
  if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") return value.toMillis();
  if (typeof value === "string") return Date.parse(value);
  return NaN;
}

function presentation(team: Team) {
  return {
    id: team.id,
    name: publicText(team.name) || "Squadra",
    forming: team.status === "recruiting",
    pending: team.registrationStatus !== "confirmed",
    players: (team.memberSnapshots ?? []).map(member => publicText(member.displayName)).filter(Boolean).join(" e "),
    motto: Array.from(publicText(team.motto)).slice(0, 100).join(""),
    logo: team.imageUrl,
    date: timestamp(team.createdAt) || timestamp(team.confirmedAt) || Infinity
  };
}

export function registrations(competition: Pick<TournamentSettings, "id" | "editionNumber" | "name">, teams: Team[], site: string) {
  const list = teams.filter(team => isRegistration(team, competition.id)).map(presentation).sort((a,b) => a.date - b.date || a.id.localeCompare(b.id));
  const count = list.length;
  return {
    list, site, count,
    edition: competition.editionNumber ? competition.editionNumber + "ª edizione" : publicText(competition.name),
    total: count + (count === 1 ? " squadra iscritta" : " squadre iscritte")
  };
}

export type Registrations = ReturnType<typeof registrations>;

export function announcement(data: Registrations, teamId?: string) {
  const team = data.list.find(item => item.id === teamId);
  const link = (message: string) => "https://wa.me/?text=" + encodeURIComponent(message.replace(/[\uD800-\uDFFF]/gu, ""));
  const title = "🍺 *Fanta Beer Pong · " + data.edition + "*";
  const directory = data.site + "#iscrizioni";
  if (teamId) {
    if (!team) throw new Error("Iscrizione non disponibile.");
    const text = [
      title,
      "🔥 *" + team.name + "* · Chi ci sfida?",
      team.motto && "“" + team.motto + "”",
      team.forming ? "🏓 Squadra in formazione" : team.pending && "⏳ Iscrizione in attesa di conferma",
      "🏆 " + data.total,
      directory
    ].filter(Boolean).join("\n");
    return { text, href: link(text), shortened: false };
  }
  const header = [title, "📋 *SQUADRE ISCRITTE*"];
  const rows = data.list.map((entry,i) => (i+1) + ". " + entry.name);
  const footer = ["🏆 *" + data.total + "*", directory];
  const compose = (items: string[]) => [...header, ...items, ...footer].filter(Boolean).join("\n");
  const text = compose(rows);
  let short = text;
  if (link(text).length > 4000) {
    let n = 0;
    while (n < rows.length && link(compose(rows.slice(0,n+1))).length < 3300) n++;
    short = compose([...rows.slice(0,n), "… Elenco completo nel link 👇"]);
  }
  return { text, href: link(short), shortened: short !== text };
}
