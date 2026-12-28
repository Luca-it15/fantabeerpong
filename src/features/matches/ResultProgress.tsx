import { createContext, useContext, useEffect, useRef, useState } from "react";

type Action = "save";
type Progress = { action: Action; phase: "pending" | "success" | "error"; message: string };
type Results = Record<string, Progress>;
const labels = {
  save: "Salvataggio…"
};
export const ResultContext = createContext<Results>({});

export function useResultProgress() {
  const [results, setResults] = useState<Results>({});
  const pending = useRef(new Set<string>());

  async function submit(id: string, action: Action, work: () => Promise<string>) {
    if (pending.current.has(id)) return;
    pending.current.add(id);
    function show(phase: Progress["phase"], message: string) {
      setResults(current => ({ ...current, [id]: { phase, action, message } }));
    }
    show("pending", labels[action]);
    const slow = window.setTimeout(() => show("pending", "In attesa di conferma…"), 3000);
    try {
      show("success", await work());
    } catch (error) {
      show("error", error instanceof Error ? error.message : "Salvataggio non confermato. Controlla la partita.");
    } finally {
      window.clearTimeout(slow);
      pending.current.delete(id);
    }
  }

  function dismiss(id: string, result: Progress) {
    setResults(current => {
      if (current[id] !== result) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }
  return { results, submit, dismiss };
}

export function ResultNotices({ results, dismiss }: ReturnType<typeof useResultProgress>) {
  return <div className="result-notices" aria-live="polite">
    {Object.entries(results).map(([id, result]) => result.phase !== "pending" &&
      <Notice key={id} result={result} onDismiss={() => dismiss(id, result)} />)}
  </div>;
}

function Notice({ result, onDismiss }: { result: Progress; onDismiss: () => void }) {
  const close = useRef(onDismiss);
  close.current = onDismiss;
  useEffect(() => {
    if (result.phase !== "success") return;
    const timer = window.setTimeout(() => close.current(), 3500);
    return () => window.clearTimeout(timer);
  }, [result]);
  return <div className="result-notice" data-phase={result.phase}>
    <span>{result.phase === "success" ? "✓ " : ""}{result.message}</span>
    <button type="button" aria-label="Chiudi avviso risultato" onClick={onDismiss}>×</button>
  </div>;
}

export function ResultLabel({ id, children }: { id: string; children: string }) {
  const result = useContext(ResultContext)[id];
  return <span role="status">{result?.phase === "pending"
    ? <span className="result-spinner">{result.message}</span> : children}</span>;
}
