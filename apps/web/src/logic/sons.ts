/** Chuchotement « Place your bets » joué au lancer de la roulette (servi depuis public/sons). */
export const SON_LANCER = "/sons/faites-vos-jeux.mp3";
/** Roue et bille qui tournent (« roulette casino », evianaif, freesound). Plus long que le lancer : coupé à l'arrêt. */
export const SON_ROULETTE = "/sons/roulette.mp3";

const VOLUME = 0.7;
/** Durée du fondu quand on coupe un son en cours (une coupure sèche s'entend). */
export const FONDU_MS = 400;
const PAS_FONDU_MS = 40;

const cache = new Map<string, HTMLAudioElement>();
const fondus = new Map<string, number>();

function finirFondu(url: string): void {
  window.clearInterval(fondus.get(url));
  fondus.delete(url);
}

/**
 * Joue un son court, une fois, depuis le début. À appeler pendant le clic du visiteur :
 * les navigateurs refusent la lecture qui ne suit pas un geste. Un refus (ou l'absence
 * d'audio) ne casse jamais la visite : on continue simplement en silence.
 */
export function jouerSon(url: string): void {
  try {
    let son = cache.get(url);
    if (!son) {
      son = new Audio(url);
      cache.set(url, son);
    }
    finirFondu(url); // relancé pendant un fondu : on repart à plein volume
    son.volume = VOLUME;
    son.currentTime = 0;
    Promise.resolve(son.play()).catch(() => {});
  } catch {
    // Audio indisponible : visite silencieuse.
  }
}

/** Coupe un son lancé par jouerSon, en fondu. Sans effet s'il n'a jamais été joué. */
export function arreterSon(url: string, dureeMs = FONDU_MS): void {
  const son = cache.get(url);
  if (!son || fondus.has(url)) return;
  const pas = son.volume / Math.max(1, Math.round(dureeMs / PAS_FONDU_MS));
  fondus.set(
    url,
    window.setInterval(() => {
      const volume = son.volume - pas;
      if (volume > 0.001) {
        son.volume = volume;
        return;
      }
      finirFondu(url);
      son.pause();
      son.currentTime = 0;
      son.volume = VOLUME;
    }, PAS_FONDU_MS),
  );
}
