import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { Card, CardContent } from "@/components/ui/card";
import { formatDhakaDateTime } from "@/lib/mail-schedule";
import { listMailActivities } from "@/lib/mail.functions";
import { errorText } from "@/lib/ui-labels";

export const Route = createFileRoute("/_app/activity")({
  head: () => ({ meta: [{ title: "Activity Log — Al-Ahsan Mail" }] }),
  component: ActivityPage,
});

const TONE: Record<string, string> = {
  sent: "bg-emerald-500",
  failed: "bg-red-500",
  queued: "bg-amber-500",
  retry: "bg-amber-500",
};

function ActivityPage() {
  const q = useQuery({
    queryKey: ["activities"],
    queryFn: () => listMailActivities(),
    refetchInterval: 30_000,
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Activity Log</h1>
      {q.error && <p className="text-sm text-destructive">{errorText(q.error)}</p>}
      <Card>
        <CardContent className="divide-y p-0">
          {q.isLoading && <p className="p-4 text-sm text-muted-foreground">লোড হচ্ছে…</p>}
          {!q.isLoading && (q.data ?? []).length === 0 && (
            <p className="p-4 text-sm text-muted-foreground">এখনো কোনো কার্যকলাপ নেই।</p>
          )}
          {q.data?.map((a) => {
            const reason = (a.details as { reason?: string } | null)?.reason;
            return (
              <div key={a.id} className="flex gap-3 p-4">
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${TONE[a.event_type] ?? "bg-primary"}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{a.message}</p>
                  {reason && (
                    <p className="mt-1 break-words text-xs text-red-600">কারণ: {reason}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDhakaDateTime(a.created_at)}
                  </p>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
