import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "../lib/firebase";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function validateImageFile(file: Pick<File, "type" | "size">) {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "image/unsupported-format" as const;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "image/too-large" as const;
  }
  return null;
}

function extensionForType(type: string) {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "jpg";
}

export async function uploadImage(pathPrefix: string, file: File) {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(
      validationError === "image/too-large"
        ? "L'immagine non può superare 5 MB."
        : "Usa un'immagine JPEG, PNG o WebP."
    );
  }

  const target = ref(
    storage,
    `${pathPrefix}/${crypto.randomUUID()}.${extensionForType(file.type)}`
  );
  await uploadBytes(target, file, {
    contentType: file.type,
    cacheControl: "public,max-age=3600"
  });
  return getDownloadURL(target);
}
