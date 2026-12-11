import { describe, expect, it } from "vitest";

import { buildRawEmail, retryDelayMs } from "@/lib/mail-dispatch.server";

function decode(raw: string) {
  return Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

describe("mail dispatch helpers", () => {
  it("builds a UTF-8 Gmail message with Bangla subject and body", () => {
    const mime = decode(
      buildRawEmail({
        recipient_email: "a@example.com",
        subject: "সালাম\r\nBcc: evil@example.com",
        message_body: "আসসালামু আলাইকুম",
        message_id: "<abc@mail.al-ahsan.local>",
      }),
    );
    expect(mime).toContain("To: a@example.com");
    expect(mime).not.toMatch(/^Bcc:/m);
    expect(mime).toContain("Message-ID: <abc@mail.al-ahsan.local>");
    const body = mime.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("আসসালামু আলাইকুম");
  });

  it("backs off between retries", () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(2)).toBe(5 * 60_000);
    expect(retryDelayMs(9)).toBe(60 * 60_000);
  });
});
