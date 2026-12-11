import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, Clock, Mail, PlusCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDhakaDateTime } from "@/lib/mail-schedule";
import { getGmailConnection, getMailDashboard } from "@/lib/mail.functions";
import { FREQUENCY_LABEL, bnNumber, errorText } from "@/lib/ui-labels";

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: "ড্যাশবোর্ড — Al-Ahsan Mail" }] }),
  component: Dashboard,
});

function Dashboard() {
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => getMailDashboard(),
    refetchInterval: 30_000,
  });
  const gmail = useQuery({ queryKey: ["gmail"], queryFn: () => getGmailConnection() });

  const nextPlan = (dashboard.data?.plans ?? [])
    .filter((p) => p.status === "active" && p.next_send_at)
    .sort((a, b) => new Date(a.next_send_at!).getTime() - new Date(b.next_send_at!).getTime())[0];

  const stats = [
    {
      label: "পাঠানো",
      value: dashboard.data?.sent,
      icon: CheckCircle2,
      tone: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "ব্যর্থ",
      value: dashboard.data?.failed,
      icon: AlertCircle,
      tone: "text-red-600 bg-red-50",
    },
    {
      label: "অপেক্ষমাণ",
      value: dashboard.data?.waiting,
      icon: Clock,
      tone: "text-amber-600 bg-amber-50",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">ড্যাশবোর্ড</h1>
          <p className="text-sm text-muted-foreground">সব সময় ঢাকা সময় (Asia/Dhaka) অনুযায়ী</p>
        </div>
        <Button asChild>
          <Link to="/new">
            <PlusCircle className="size-4" /> নতুন পরিকল্পনা
          </Link>
        </Button>
      </div>

      {dashboard.error && <p className="text-sm text-destructive">{errorText(dashboard.error)}</p>}

      <div className="grid grid-cols-3 gap-3 md:gap-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:gap-4">
              <div className={`flex size-10 items-center justify-center rounded-lg ${tone}`}>
                <Icon className="size-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{value === undefined ? "…" : bnNumber(value)}</p>
                <p className="text-xs text-muted-foreground md:text-sm">{label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">পরবর্তী ইমেইল</CardTitle>
          </CardHeader>
          <CardContent>
            {nextPlan ? (
              <div className="space-y-1">
                <p className="font-medium">{nextPlan.name}</p>
                <p className="text-sm text-primary">{formatDhakaDateTime(nextPlan.next_send_at)}</p>
                <p className="text-xs text-muted-foreground">
                  {FREQUENCY_LABEL[nextPlan.frequency]} · {bnNumber(nextPlan.recipients.length)} জন
                  প্রাপক
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">কোনো ইমেইল নির্ধারিত নেই।</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Gmail অবস্থা</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Mail className="size-4 shrink-0 text-primary" />
              {gmail.isLoading ? (
                <span className="text-sm text-muted-foreground">যাচাই হচ্ছে…</span>
              ) : gmail.data?.connected ? (
                <span className="truncate text-sm">{gmail.data.email}</span>
              ) : (
                <span className="text-sm text-muted-foreground">
                  {gmail.data?.reconnectRequired ? "আবার সংযুক্ত করতে হবে" : "সংযুক্ত নয়"}
                </span>
              )}
            </div>
            {gmail.data?.connected ? (
              <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                সংযুক্ত
              </Badge>
            ) : (
              <Button size="sm" variant="outline" asChild>
                <Link to="/gmail">সংযুক্ত করুন</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">সাম্প্রতিক কার্যকলাপ</CardTitle>
          <Link to="/activity" className="text-sm text-primary">
            সব দেখুন
          </Link>
        </CardHeader>
        <CardContent className="space-y-3">
          {(dashboard.data?.activities ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">এখনো কোনো কার্যকলাপ নেই।</p>
          )}
          {dashboard.data?.activities.map((a) => (
            <div
              key={a.id}
              className="flex items-start justify-between gap-3 border-b pb-2 last:border-0"
            >
              <p className="text-sm">{a.message}</p>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatDhakaDateTime(a.created_at)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
