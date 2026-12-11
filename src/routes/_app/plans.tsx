import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Pause, Pencil, Play, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDhakaDateTime } from "@/lib/mail-schedule";
import {
  changeMailPlanStatus,
  deleteMailPlan,
  listMailPlans,
  retryFailedMail,
} from "@/lib/mail.functions";
import { FREQUENCY_LABEL, PLAN_STATUS_LABEL, bnNumber, errorText } from "@/lib/ui-labels";

export const Route = createFileRoute("/_app/plans")({
  head: () => ({ meta: [{ title: "সব পরিকল্পনা — Al-Ahsan Mail" }] }),
  component: PlansPage,
});

const STATUS_TONE: Record<string, string> = {
  active: "bg-primary/10 text-primary hover:bg-primary/10",
  paused: "bg-amber-100 text-amber-700 hover:bg-amber-100",
  completed: "bg-muted text-muted-foreground hover:bg-muted",
};

function PlansPage() {
  const qc = useQueryClient();
  const plans = useQuery({
    queryKey: ["plans"],
    queryFn: () => listMailPlans(),
    refetchInterval: 30_000,
  });
  const onError = (e: unknown) => toast.error(errorText(e));
  const refresh = () => qc.invalidateQueries();

  const status = useMutation({
    mutationFn: (v: { id: string; status: "active" | "paused" }) =>
      changeMailPlanStatus({ data: v }),
    onSuccess: (_d, v) => {
      toast.success(v.status === "paused" ? "পরিকল্পনা বন্ধ করা হয়েছে" : "পরিকল্পনা চালু হয়েছে");
      refresh();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteMailPlan({ data: { id } }),
    onSuccess: () => {
      toast.success("পরিকল্পনা মুছে ফেলা হয়েছে");
      refresh();
    },
    onError,
  });
  const retry = useMutation({
    mutationFn: (planId: string) => retryFailedMail({ data: { planId } }),
    onSuccess: ({ count }) => {
      toast.success(
        count ? `${bnNumber(count)}টি ইমেইল আবার পাঠানোর সারিতে` : "কোনো ব্যর্থ ইমেইল নেই",
      );
      refresh();
    },
    onError,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">সব পরিকল্পনা</h1>
        <Button asChild>
          <Link to="/new" search={{}}>
            নতুন
          </Link>
        </Button>
      </div>
      {plans.error && <p className="text-sm text-destructive">{errorText(plans.error)}</p>}
      {plans.isLoading && <p className="text-sm text-muted-foreground">লোড হচ্ছে…</p>}
      {!plans.isLoading && (plans.data ?? []).length === 0 && (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            এখনো কোনো পরিকল্পনা নেই।
          </CardContent>
        </Card>
      )}
      <div className="space-y-3">
        {plans.data?.map((p) => (
          <Card key={p.id}>
            <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-medium">{p.subject}</p>
                  <Badge className={STATUS_TONE[p.status]}>{PLAN_STATUS_LABEL[p.status]}</Badge>
                </div>
                <p className="truncate text-sm text-muted-foreground">{p.recipients.join(", ")}</p>
                <p className="text-xs text-muted-foreground">
                  {FREQUENCY_LABEL[p.frequency]} · পাঠানো {bnNumber(p.completed_occurrences)}
                  {p.max_occurrences ? `/${bnNumber(p.max_occurrences)}` : ""} বার
                  {p.next_send_at && (
                    <>
                      {" "}
                      · পরবর্তী:{" "}
                      <span className="text-primary">{formatDhakaDateTime(p.next_send_at)}</span>
                    </>
                  )}
                  {p.end_at && <> · শেষ: {formatDhakaDateTime(p.end_at)}</>}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1">
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/new" search={{ id: p.id }}>
                    <Pencil className="size-4" /> সম্পাদনা
                  </Link>
                </Button>
                {p.status !== "completed" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={status.isPending}
                    onClick={() =>
                      status.mutate({
                        id: p.id,
                        status: p.status === "active" ? "paused" : "active",
                      })
                    }
                  >
                    {p.status === "active" ? (
                      <Pause className="size-4" />
                    ) : (
                      <Play className="size-4" />
                    )}
                    {p.status === "active" ? "বন্ধ" : "চালু"}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={retry.isPending}
                  onClick={() => retry.mutate(p.id)}
                >
                  <RotateCcw className="size-4" /> ব্যর্থগুলো আবার
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="sm" className="text-destructive">
                      <Trash2 className="size-4" /> মুছুন
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>পরিকল্পনাটি মুছবেন?</AlertDialogTitle>
                      <AlertDialogDescription>
                        এটি এবং এর পাঠানোর ইতিহাস স্থায়ীভাবে মুছে যাবে।
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>না</AlertDialogCancel>
                      <AlertDialogAction onClick={() => remove.mutate(p.id)}>
                        হ্যাঁ, মুছুন
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
