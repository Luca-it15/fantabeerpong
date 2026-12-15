import { describe, expect, it, vi } from "vitest";
import { requestPasswordResetWithSender } from "./authService";

describe("requestPasswordResetWithSender", () => {
  it("sends a reset email to the trimmed address", async () => {
    const sender = vi.fn().mockResolvedValue(undefined);

    await requestPasswordResetWithSender(sender, "  user@example.com  ");

    expect(sender).toHaveBeenCalledWith("user@example.com");
  });

  it("rejects empty email addresses before calling Firebase", async () => {
    const sender = vi.fn();

    await expect(requestPasswordResetWithSender(sender, "  ")).rejects.toThrow("Inserisci l'email");
    expect(sender).not.toHaveBeenCalled();
  });
});
