import { useEffect, useState } from "react";
import type { HallOfFameSnapshot } from "../../types/domain";
import { hallShareUrl } from "./hallShare";

export function renderFinalCard(edition: HallOfFameSnapshot) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const c = canvas.getContext("2d")!;
  const gold = "#ffcf63", mint = "#69eee0", white = "#f4fbff", ink = "#082633";
  const bg = c.createLinearGradient(0,0,1080,1350);
  bg.addColorStop(0,"#115561");
  bg.addColorStop(.52,ink);
  bg.addColorStop(1,"#063c42");
  c.fillStyle = bg;
  c.fillRect(0,0,1080,1350);
  function text(value: string, x: number, y: number, size: number, color: string, width: number, align: CanvasTextAlign = "left") {
    c.font = "bold " + size + "px Arial, sans-serif";
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(value, x, y, width);
  }
  for (let i=0; i<55; i++) {
    c.save();
    c.translate((i*137)%1080,(i*71)%290);
    c.rotate(i*2.7);
    c.globalAlpha = .3;
    c.fillStyle = i%2 ? gold : mint;
    c.fillRect(0,0,7,18);
    c.restore();
  }
  c.save();
  c.translate(879,145);
  c.fillStyle = c.strokeStyle = gold;
  c.lineWidth = 12;
  c.stroke(new Path2D("M-60 -55 H-102 Q-105 12 -46 15 M60 -55 H102 Q105 12 46 15"));
  c.fill(new Path2D("M-73 -76 H73 Q70 28 10 40 V72 H50 V88 H-50 V72 H-10 V40 Q-70 28 -73 -76"));
  c.fillStyle = ink;
  c.fill(new Path2D("M0 -59 L10 -37 L35 -34 L17 -17 L22 8 L0 -4 L-22 8 L-17 -17 L-35 -34 L-10 -37 Z"));
  c.restore();
  text("FANTA BEER PONG   /   EDIZIONE " + edition.editionNumber,64,69,32,mint,650);
  text("HALL OF FAME",60,161,96,white,685);
  text(edition.competitionName || "Risultati finali",64,246,41,gold,925);
  const panels = [
    { title: "BEER PONG", rows: edition.beerPongPodium.map(e => ({ place:e.placement, name:e.team.name, score:"" })) },
    { title: "FANTA BEER PONG", rows: edition.fantasyPodium.map(e => ({ place:e.placement, name:e.displayName, score:e.points+" pt" })) }
  ].filter(panel => panel.rows.length);
  const step = Math.min(115, 685 / Math.max(1,panels.reduce((n,p) => n+p.rows.length,0)));
  let y = 333;
  for (const panel of panels) {
    text(panel.title,64,y,37,mint,920);
    y += 45;
    for (const row of panel.rows) {
      const first = row.place === 1;
      const center = y + step*.43;
      c.beginPath();
      c.roundRect(60,y,960,step*.86,16);
      c.fillStyle = first ? gold : "#ffffff15";
      c.fill();
      text(row.place+"°",116,center,Math.min(45,step*.54),first ? ink : mint,72,"center");
      text(row.name,182,center,Math.min(48,step*.55),first ? ink : white,row.score ? 606 : 800);
      if (row.score) text(row.score,984,center,Math.min(40,step*.52),first ? ink : white,174,"right");
      y += step;
    }
    y += 48;
  }
  text("Grazie a tutti per aver giocato!",540,1228,47,white,960,"center");
  text("Ci vediamo alla prossima edizione",540,1290,34,mint,960,"center");
  return canvas;
}

export function HallShare({ edition, origin }: { edition: HallOfFameSnapshot; origin: string }) {
  const [open,setOpen] = useState(false);
  const [card,setCard] = useState<{ file: File; url: string; supported: boolean }>();
  const [notice,setNotice] = useState("");
  const href = hallShareUrl(edition,origin);
  const text = new URL(href).searchParams.get("text")!;
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url = "";
    setCard(undefined);
    setNotice("");
    const fail = () => setNotice("Immagine non disponibile. Puoi condividere il testo.");
    try {
      renderFinalCard(edition).toBlob(blob => {
        if (cancelled) return;
        if (!blob) return fail();
        const file = new File([blob],"Hall-of-Fame-" + edition.editionNumber + ".png",{type:"image/png"});
        url = URL.createObjectURL(file);
        let supported = false;
        try { supported = !!navigator.share && !!navigator.canShare?.({ files:[file], text }); } catch { /* download available */ }
        setCard({file,url,supported});
      });
    } catch { fail(); }
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  },[open,edition,text]);
  async function share() {
    if (!card) return;
    try {
      await navigator.share({ files:[card.file], text });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setNotice("Scarica la grafica e allegala al messaggio in WhatsApp.");
    }
  }
  return <>
    <button className="btn-primary hall-whatsapp" type="button" aria-expanded={open}
      aria-label={`Condividi su WhatsApp l’edizione ${edition.editionNumber}`} onClick={()=>setOpen(!open)}>
      {open ? "Chiudi anteprima" : "Condividi su WhatsApp"}
    </button>
    {open && <div className="hall-share-options">
      {card && <img src={card.url} alt={"Podi finali della " + edition.editionNumber + "ª edizione"} />}
      {card?.supported && <button className="btn-primary" type="button" onClick={share}>Condividi immagine e testo</button>}
      {card && <p>{card.supported ? "Scegli WhatsApp e controlla che siano presenti immagine e testo." : "Scarica l’immagine e allegala al messaggio in WhatsApp."}</p>}
      {card && <a className="btn-ghost" download={card.file.name} href={card.url}>Scarica immagine PNG</a>}
      <a className="btn-ghost" href={href} target="_blank" rel="noopener noreferrer">WhatsApp · solo testo</a>
      {notice && <p role="status">{notice}</p>}
    </div>}
  </>;
}

