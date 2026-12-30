import { useRef, useState } from "react";
import { useText } from "./language";
import { districts, startingPoints, type StartingPoint } from "./startingPoints";
import s from "./destinations.module.css";

function Pin() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.8" />
    </svg>
  );
}

export default function Destinations({ current, choose }: {
  current: StartingPoint;
  choose: (point: StartingPoint) => void;
}) {
  const t = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const [visited, visit] = useState(false);
  const title = t("Choisir le point de départ", "Choose a starting point");
  const label = t("Point de départ", "Starting point");
  return (
    <>
      <button type="button" aria-label={`${label} · ${current.name}, ${current.area.name}`} aria-haspopup="dialog"
        className={s.departure} onClick={() => {
          visit(true);
          dialog.current?.showModal();
        }}>
        <Pin />
        <span><small>{label}</small>{current.name} <span className={s.district}>· {current.area.name}</span></span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="m5 9 7 7 7-7" />
        </svg>
      </button>
      <dialog ref={dialog} className={s.list} aria-label={title} onKeyDown={(e) => e.stopPropagation()}>
        <div className={s.top}>
          <h2>{title}</h2>
          <button aria-label={t("Fermer", "Close")} onClick={() => dialog.current?.close()}>×</button>
        </div>
        {visited && districts.map((district) => (
          <div key={district} className={s.group}>
            <h3>{district}</h3>
            {startingPoints.filter((p) => p.area.name === district).map((p) => (
              <button key={p.name} aria-pressed={current === p} onClick={() => {
                dialog.current?.close();
                choose(p);
              }}>
                <img alt="" src={`/opening/${p.image}-thumb.webp`} width="76" height="48" />
                {p.name}
                {current === p && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="m4 12 5 5L20 6" />
                </svg>}
              </button>
            ))}
          </div>
        ))}
        <p>{t("Le départ se fait dans la rue, près du lieu choisi.", "You’ll start on a street near the place you choose.")}</p>
      </dialog>
    </>
  );
}
