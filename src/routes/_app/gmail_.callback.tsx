import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { completeGmailConnection } from "@/lib/mail.functions";
import { errorText } from "@/lib/ui-labels";

export const Route = createFileRoute("/_app/gmail_/callback")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { code?: string | undefined; error?: string | undefined } => ({
    code: typeof search["code"] === "string" ? search["code"] : undefined,
    error: typeof search["error"] === "string" ? search["error"] : undefined,
  }),
  component: GmailCallback,
});

function GmailCallback() {
  const { code, error } = Route.useSearch();
  const navigate = useNavigate();
  const started = useRef(false);
  const [message, setMessage] = useState("Gmail সংযোগ সম্পন্ন করা হচ্ছে…");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!code) {
      setMessage(error ? "Google অনুমতি দেওয়া হয়নি।" : "অনুমোদনের কোড পাওয়া যায়নি।");
      setTimeout(() => navigate({ to: "/gmail" }), 2500);
      return;
    }
    completeGmailConnection({ data: { code } })
      .then(() => {
        toast.success("Gmail সংযুক্ত হয়েছে");
        navigate({ to: "/gmail" });
      })
      .catch((e) => {
        setMessage(errorText(e));
        setTimeout(() => navigate({ to: "/gmail" }), 4000);
      });
  }, [code, error, navigate]);

  return <p className="py-20 text-center text-muted-foreground">{message}</p>;
}
