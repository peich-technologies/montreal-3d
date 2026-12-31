import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useText } from "../language";
import type { Helmed, Scene } from "../scene";
import s from "../map.module.css";

/** How far a thumb goes from where it was put down to push all the way, in pixels. */
const reach = 46;

/** The controls of someone on foot or on a bicycle: a stick for one thumb and buttons for the other, or a reminder of the keys. */
export default function Afoot({
  scene,
  helmed: { device, offered, riding },
  sign,
}: {
  scene: Scene;
  helmed: Helmed;
  /** Draws a button of the controller at hand. */
  sign: (name: string) => ReactNode;
}) {
  const t = useText();
  const from = useRef<[number, number]>([0, 0]);
  const [thumb, setThumb] = useState<[number, number]>([0, 0]);
  const [sprint, setSprint] = useState(false);
  useEffect(() => () => scene.stride({ aside: 0, ahead: 0, sprint: false }), [scene]);
  const push = (x: number, y: number) => {
    const far = Math.max(1, Math.hypot(x, y) / reach);
    const to: [number, number] = [x / far / reach, y / far / reach];
    setThumb(to);
    scene.stride({ aside: to[0], ahead: -to[1] });
  };
  const run = (on: boolean) => {
    setSprint(on);
    scene.stride({ sprint: on });
  };
  const stop = () => {
    push(0, 0);
    run(false);
  };
  const held = device !== "keys";
  const taking = offered === "car" ? t("Monter", "Get in") : t("Prendre le vélo", "Take the bike");
  const still = (e: MouseEvent) => e.preventDefault();
  return (
    <>
      {offered && (
        <p className={s.offer} role="status" data-pad={held}>
          {held ? sign("door") : <kbd>E</kbd>} {taking}
        </p>
      )}
      <p className={s.keys} key={`${device} ${riding}`} data-pad={held} data-over={Boolean(offered)}>
        {riding ? (
          held ? (
            <>
              <span>{t("Levier gauche pour tourner", "Left stick to steer")}</span>
              <span>{sign("gas")} {t("pédaler", "pedal")}</span>
              <span>{sign("brake")} {t("freiner", "brake")}</span>
              <span>{sign("go")} {t("sprinter", "sprint")}</span>
              <span>{sign("door")} {t("descendre", "get off")}</span>
            </>
          ) : (
            <>
              <kbd>W</kbd> {t("pédaler", "pedal")} <kbd>S</kbd> {t("freiner", "brake")} <kbd>A</kbd>
              <kbd>D</kbd> {t("tourner", "steer")} <kbd>{t("Maj", "Shift")}</kbd> {t("sprinter", "sprint")}{" "}
              <kbd>{t("Espace", "Space")}</kbd> {t("sauter", "hop")} <kbd>E</kbd> {t("descendre", "get off")}
            </>
          )
        ) : held ? (
          <>
            <span>{t("Levier gauche pour marcher et courir", "Left stick to walk and run")}</span>
            <span>{sign("go")} {t("sprinter", "sprint")}</span>
            <span>{sign("jump")} {t("sauter", "jump")}</span>
            <span>{sign("view")} {t("caméra", "camera")}</span>
          </>
        ) : (
          <>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> {t("courir", "run")} <kbd>{t("Maj", "Shift")}</kbd> {t("sprinter", "sprint")}{" "}
            <kbd>{t("Espace", "Space")}</kbd> {t("sauter", "jump")} <kbd>V</kbd> {t("caméra", "camera")}{" "}
            <kbd>E</kbd> {t("monter", "get in")}
          </>
        )}
      </p>
      {!held && (
        <>
          <div
            className={s.stick}
            aria-label={riding ? t("Rouler", "Ride") : t("Marcher", "Walk")}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              from.current = [e.clientX, e.clientY];
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                push(e.clientX - from.current[0], e.clientY - from.current[1]);
            }}
            onLostPointerCapture={stop}
            onPointerCancel={stop}
          >
            <i style={{ transform: `translate(${thumb[0] * 36}px,${thumb[1] * 36}px)` }} />
          </div>
          <div className={s.feet}>
            {/* Safari paints only a corner of a button that comes here later, so it is always here, seen or not. */}
            <button className={s.enter} data-offered={Boolean(offered || riding)} onClick={() => scene.door()}>
              {riding ? t("Descendre", "Get off") : taking}
            </button>
            <button aria-pressed={sprint} onClick={() => run(!sprint)} onContextMenu={still}>
              {t("Sprinter", "Sprint")}
            </button>
            <button onPointerDown={() => scene.jump()} onContextMenu={still}>
              {t("Sauter", riding ? "Hop" : "Jump")}
            </button>
          </div>
        </>
      )}
    </>
  );
}
