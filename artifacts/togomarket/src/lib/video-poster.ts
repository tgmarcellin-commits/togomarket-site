/**
 * Génère une image de couverture pour une vidéo, côté navigateur.
 * On essaie plusieurs instants entre 0 et 10 secondes et on garde la première image assez
 * lumineuse (le début d'une vidéo est souvent noir : fondu d'ouverture, logo sur fond noir...).
 * Si aucune image n'est exploitable, on garde la plus lumineuse ; en cas d'échec : null.
 */

const CANDIDATE_TIMES = [1, 2, 3, 5, 7, 9.5];
const GOOD_LUMA = 28; // luminance moyenne (0-255) à partir de laquelle l'image n'est plus « noire »
const TIMEOUT_MS = 15_000;

const cache = new Map<string, Promise<string | null>>();

export function getVideoPoster(src: string): Promise<string | null> {
  let job = cache.get(src);
  if (!job) {
    job = extractPoster(src);
    cache.set(src, job);
  }
  return job;
}

type Frame = { url: string; luma: number };

function grabFrame(video: HTMLVideoElement): Frame | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  // Mesure de la luminosité sur une miniature
  const small = document.createElement("canvas");
  small.width = 16;
  small.height = 9;
  const sctx = small.getContext("2d", { willReadFrequently: true });
  if (!sctx) return null;
  sctx.drawImage(video, 0, 0, small.width, small.height);
  const { data } = sctx.getImageData(0, 0, small.width, small.height); // lève une erreur si le canvas est « tainted » (CORS)
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  const luma = sum / (data.length / 4);

  // Image de couverture (640 px de large maximum)
  const width = Math.min(video.videoWidth, 640);
  const height = Math.round((video.videoHeight / video.videoWidth) * width);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  return { url: canvas.toDataURL("image/jpeg", 0.8), luma };
}

function extractPoster(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";

    let times: number[] = [];
    let index = 0;
    let best: Frame | null = null;
    let done = false;

    const finish = (url: string | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(url);
    };
    const timer = window.setTimeout(() => finish(best?.url ?? null), TIMEOUT_MS);

    const seekNext = () => {
      if (index >= times.length) {
        finish(best?.url ?? null);
        return;
      }
      video.currentTime = times[index++];
    };

    video.addEventListener("error", () => finish(best?.url ?? null));
    video.addEventListener("loadedmetadata", () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
      times = CANDIDATE_TIMES.filter((t) => t < duration);
      if (times.length === 0) times = [duration / 2];
      seekNext();
    });
    video.addEventListener("seeked", () => {
      try {
        const frame = grabFrame(video);
        if (frame) {
          if (!best || frame.luma > best.luma) best = frame;
          if (frame.luma >= GOOD_LUMA) {
            finish(frame.url);
            return;
          }
        }
      } catch {
        finish(null); // vidéo servie sans CORS : impossible de lire l'image
        return;
      }
      seekNext();
    });

    video.src = src;
  });
}
