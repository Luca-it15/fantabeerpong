import { HttpsError } from "firebase-functions/v2/https";

export function appError(code: string, message: string, status: ConstructorParameters<typeof HttpsError>[0] = "failed-precondition") {
  return new HttpsError(status, message, { appCode: code });
}
