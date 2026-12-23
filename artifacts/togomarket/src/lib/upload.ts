export type UploadAuth =
  | { adminCode: string }
  | { vendorPhone: string; vendorPassword: string; tourismeListingId?: number };

function uploadHeaders(auth: UploadAuth): HeadersInit {
  if ("adminCode" in auth) return { "X-Admin-Code": auth.adminCode };
  return {
    "X-Vendor-Phone": auth.vendorPhone,
    "X-Vendor-Password": auth.vendorPassword,
    ...(auth.tourismeListingId
      ? { "X-Tourisme-Listing-Id": String(auth.tourismeListingId) }
      : {}),
  };
}

// Doit rester identique à la limite multer dans api-server/src/routes/storage.ts
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

/**
 * Upload a video file.
 * Every video goes through server-side signature checks and bounded ffmpeg
 * transcoding. There is deliberately no direct-upload fallback.
 */
export async function uploadVideoFile(
  file: File,
  auth: UploadAuth,
  onProgress?: (status: "compressing" | "uploading") => void,
): Promise<string> {
  if (file.size > MAX_VIDEO_BYTES) {
    window.alert("Vidéo trop lourde : 20 Mo maximum.");
    throw new Error("Vidéo trop lourde : 20 Mo maximum.");
  }
  onProgress?.("compressing");
  const form = new FormData();
  form.append("video", file);
  const fail = (cause: string): never => {
    window.alert(`Erreur vidéo : ${cause}`);
    throw new Error(cause);
  };
  const started = Date.now();
  const elapsed = () => Math.round((Date.now() - started) / 1000);
  let response: Response;
  try {
    response = await fetch("/api/storage/uploads/video", {
      method: "POST",
      headers: uploadHeaders(auth),
      body: form,
    });
  } catch {
    return fail(`connexion coupée ou serveur injoignable (après ${elapsed()} s)`);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    return fail(`${body?.error ?? "réponse inattendue du serveur"} (code ${response.status}, après ${elapsed()} s)`);
  }
  const { objectPath } = await response.json() as { objectPath: string };
  onProgress?.("uploading");
  return objectPath;
}

export async function uploadImageFile(blob: Blob, filename: string, auth: UploadAuth): Promise<string> {
  const form = new FormData();
  form.append("image", blob, filename);
  const response = await fetch("/api/storage/uploads/image", {
    method: "POST",
    headers: uploadHeaders(auth),
    body: form,
  });
  if (!response.ok) throw new Error("Image invalide ou trop volumineuse");
  const { objectPath } = await response.json() as { objectPath: string };
  return objectPath;
}
