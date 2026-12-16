/**
 * Préloaders TogoMarket
 *  1. Écran de démarrage (#tm-preloader, défini dans index.html) : masqué dès que React a affiché l'app.
 *  2. Préloader d'images : toute <img> qui charge reçoit l'attribut data-tm-img="loading" (effet de
 *     chargement animé, défini dans index.html), puis "loaded" (fondu d'apparition) ou "error".
 *     Aucune <img> du site n'a besoin d'être modifiée : un observateur s'occupe de tout, y compris
 *     des images ajoutées plus tard (listes, modales, pagination...).
 */

const ATTR = "data-tm-img";

export function hidePreloader() {
  const el = document.getElementById("tm-preloader");
  if (!el) return;
  // Deux frames : on laisse React peindre l'app avant de lancer le fondu de sortie.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      el.classList.add("tm-preloader-hide");
      window.setTimeout(() => el.remove(), 400);
    }),
  );
}

function trackImage(img: HTMLImageElement) {
  if (img.getAttribute(ATTR) === "loading") return;
  if (img.complete) return; // déjà chargée (cache) ou sans source : rien à faire
  img.setAttribute(ATTR, "loading");
  const finish = (state: "loaded" | "error") => {
    img.removeEventListener("load", onLoad);
    img.removeEventListener("error", onError);
    img.setAttribute(ATTR, state);
  };
  const onLoad = () => finish("loaded");
  const onError = () => finish("error");
  img.addEventListener("load", onLoad, { once: true });
  img.addEventListener("error", onError, { once: true });
}

function trackTree(node: Node) {
  if (node instanceof HTMLImageElement) {
    trackImage(node);
  } else if (node instanceof Element) {
    node.querySelectorAll("img").forEach(trackImage);
  }
}

export function installImagePreloader() {
  document.querySelectorAll("img").forEach(trackImage);
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList") {
        m.addedNodes.forEach(trackTree);
      } else if (m.target instanceof HTMLImageElement) {
        // La source a changé : nouveau chargement, on relance l'effet.
        m.target.removeAttribute(ATTR);
        trackImage(m.target);
      }
    }
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src", "srcset"],
  });
}
