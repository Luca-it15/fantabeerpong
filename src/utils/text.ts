const directReplacements: Array<[string, string]> = [
  ["·", "•"],
  ["’", "'"],
  ["“", '"'],
  ["”", '"'],
  ["–", "-"],
  ["—", "-"],
  ["…", "..."],
  ["à", "•"],
  ["è", "•"],
  ["é", "•"],
  ["ì", "•"],
  ["ò", "•"],
  ["ù", "•"],
  ["À", "•"],
  ["È", "•"],
  ["É", "•"],
  ["Ì", "•"],
  ["Ò", "•"],
  ["Ù", "•"],
  ["ç", "•"]
];

function tryDecodeUtf8Mojibake(value: string): string | null {
  const chars = [...value];

  if (!chars.every((char) => char.charCodeAt(0) <= 255)) {
    return null;
  }

  try {
    const bytes = Uint8Array.from(chars.map((char) => char.charCodeAt(0)));
    const decoded = new TextDecoder("utf-8").decode(bytes);
    return decoded.includes("?") ? null : decoded;
  } catch {
    return null;
  }
}

export function normalizeText(value: string | null | undefined): string {
  if (!value) {
    return "";
  }

  let next = value.normalize("NFC").replace(/\u00A0/g, " ");

  for (const [from, to] of directReplacements) {
    next = next.split(from).join(to);
  }

  next = next.replace(/\s+[••]\s+/g, " • ");

  if (/[•••]/.test(next)) {
    const decoded = tryDecodeUtf8Mojibake(next);

    if (decoded) {
      next = decoded;
    }
  }

  return next.replace(/\s+/g, " ").trim();
}

export function normalizeList(values: string[]): string[] {
  return values.map((value) => normalizeText(value)).filter(Boolean);
}

export function formatPeopleList(values: string[]): string {
  const normalized = normalizeList(values);
  return normalized.join(" • ");
}

export function buildFullName(firstName: string | null | undefined, lastName: string | null | undefined): string {
  return normalizeText(`${firstName ?? ""} ${lastName ?? ""}`);
}

export function buildPlayerLabel(player: {
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  nickname?: string | null;
}): string {
  const baseName = normalizeText(player.fullName) || buildFullName(player.firstName, player.lastName);
  const nickname = normalizeText(player.nickname);

  return nickname ? `${baseName} "${nickname}"` : baseName;
}
