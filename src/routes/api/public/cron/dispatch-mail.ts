import { createFileRoute } from "@tanstack/react-router";

import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

async function handle(request: Request) {
  const denied = await authenticateCronRequest(request);
  if (denied) return denied;
  try {
    const { processDueMail } = await import("@/lib/mail-dispatch.server");
    const result = await processDueMail();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error("Mail dispatch failed.", error);
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}

export const Route = createFileRoute("/api/public/cron/dispatch-mail")({
  server: {
    handlers: {
      POST: ({ request }) => handle(request),
    },
  },
});
