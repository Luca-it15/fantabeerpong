import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../lib/firebase";

class PasswordResetError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function requestPasswordResetWithSender(
  sender: (email: string) => Promise<void>,
  email: string
) {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) {
    throw new PasswordResetError("auth/missing-email", "Inserisci l'email per ricevere il link di reset password.");
  }

  await sender(normalizedEmail);
}

export async function requestPasswordReset(email: string) {
  await requestPasswordResetWithSender(
    (targetEmail) => sendPasswordResetEmail(auth, targetEmail),
    email
  );
}
