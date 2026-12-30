import { useId, useRef } from "react";
import contributors from "./contributors.json";
import { useText } from "./language";
import s from "./credits.module.css";

const repo = "https://github.com/peich-technologies/montreal-3d";
export function Project() {
  const t = useText();
  return (
    <>
      {t("Un projet à but non lucratif de ", "A nonprofit project by ")}
      <a href="https://www.peich.xyz/" target="_blank" rel="noopener">Peich Technologies</a>
    </>
  );
}

export function Contribute() {
  const t = useText();
  return (
    <a href={repo} target="_blank" rel="noopener">
      {t("Contribuer sur GitHub", "Contribute on GitHub")} <span aria-hidden>↗</span>
    </a>
  );
}

export default function Credits() {
  const t = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const title = t("Crédits", "Credits");
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{title}</button>
      <dialog ref={dialog} className={s.credits} aria-labelledby={id} onKeyDown={(e) => e.stopPropagation()}>
        <div className={s.top}>
          <h2 id={id}>{title}</h2>
          <button type="button" aria-label={t("Fermer", "Close")} onClick={() => dialog.current?.close()}>×</button>
        </div>
        <p><Project />.</p>
        {contributors.map(({ name, github, built }) => (
          <p key={github}><a href={`https://github.com/${github}`} target="_blank" rel="noopener">{name}</a> · {built.join(", ")}</p>
        ))}
        <h3>{t("Contribuer au projet", "Get involved")}</h3>
        <p>
          {t("Le code de Montréal 3D est libre (licence MIT). Vous avez repéré une erreur ou modélisé un bâtiment? Envoyez-nous une proposition de modification (pull request) sur ", "Montréal 3D is open source (MIT). Spotted a mistake or modelled a building? We welcome pull requests on ")}
          <a href={repo} target="_blank" rel="noopener">GitHub</a>.
          {" "}<a href={repo + "/blob/main/CONTRIBUTING.md"} target="_blank" rel="noopener">{t("Guide de contribution", "Contribution guide")} ↗</a>
        </p>
        <h3>{t("Cartes et photographies", "Maps and photography")}</h3>
        <p>Ville de Montréal, Communauté métropolitaine de Montréal, © Gouvernement du Québec, Société de transport de Montréal, Régie de l’énergie du Québec (CC BY 4.0).</p>
        <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">{t("contributeurs d’OpenStreetMap", "OpenStreetMap contributors")}</a> (ODbL). Sentinel-2 cloudless, EOX (CC BY 4.0).</p>
        <p>
          {t("Merci aux photographes de Mapillary (CC BY-SA 4.0). Les relevés et les photos sont crédités par quartier.", "Thanks to the Mapillary photographers (CC BY-SA 4.0). See survey and photo credits by neighbourhood.")}
          {" "}<a href="/district-sources.txt" target="_blank" rel="noopener">Villeray</a> · <a href="/areas/petite-patrie/district-sources.txt" target="_blank" rel="noopener">La Petite-Patrie</a>
          {" · "}<a href="/areas/le-plateau-mont-royal-1/district-sources.txt" target="_blank" rel="noopener">Plateau (La Fontaine)</a>
          {" · "}<a href="/areas/le-plateau-mont-royal-2/district-sources.txt" target="_blank" rel="noopener">Plateau (Mile End)</a>
        </p>
        <h3>{t("Modèles, textures et sons", "Models, textures and sounds")}</h3>
        <p>Three.js, meshoptimizer, Microsoft Rocketbox, Carnegie Mellon University Motion Capture Database, Poly Haven, Freesound.</p>
        <p>
          <a href="/licenses.txt" target="_blank" rel="noopener">{t("Auteurs et licences", "Authors and licences")}</a> · <a href={repo + "/blob/main/DATA-LICENSES.md"} target="_blank" rel="noopener">{t("Sources des données", "Data sources")}</a>
        </p>
        <h3>{t("Statistiques de fréquentation", "Site statistics")}</h3>
        <p>
          {t("Avec Vercel Web Analytics, nous comptons les visites et mesurons le temps où la page reste visible, sans témoins. Nous voyons aussi le type d’appareil et le mode de départ choisi. Nous ne suivons pas vos déplacements dans la ville.", "We use Vercel Web Analytics to count visits and measure how long the page stays visible, without cookies. We also see device types and which starting modes people choose. We don’t track where you go in the city.")}
        </p>
      </dialog>
    </>
  );
}
