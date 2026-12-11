import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  parseDhakaDateTime,
  parseRecipients,
  toDhakaInputValue,
  type MailFrequency,
} from "@/lib/mail-schedule";
import { listMailPlans, saveMailPlan } from "@/lib/mail.functions";
import { FREQUENCY_LABEL, errorText } from "@/lib/ui-labels";

export const Route = createFileRoute("/_app/new")({
  validateSearch: (search: Record<string, unknown>): { id?: string | undefined } => ({
    id: typeof search["id"] === "string" ? search["id"] : undefined,
  }),
  head: () => ({ meta: [{ title: "নতুন ইমেইল পরিকল্পনা — Al-Ahsan Mail" }] }),
  component: PlanForm,
});

function PlanForm() {
  const { id } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const plans = useQuery({
    queryKey: ["plans"],
    queryFn: () => listMailPlans(),
    enabled: Boolean(id),
  });

  const [recipients, setRecipients] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [when, setWhen] = useState("");
  const [frequency, setFrequency] = useState<MailFrequency>("once");
  const [endType, setEndType] = useState<"until" | "count">("count");
  const [endDate, setEndDate] = useState("");
  const [count, setCount] = useState("5");
  const [loadedId, setLoadedId] = useState<string | null>(null);

  useEffect(() => {
    if (!id || loadedId === id) return;
    const plan = plans.data?.find((p) => p.id === id);
    if (!plan) return;
    setRecipients(plan.recipients.join(", "));
    setSubject(plan.subject);
    setBody(plan.message_body);
    setWhen(toDhakaInputValue(plan.next_send_at ?? plan.scheduled_at));
    setFrequency(plan.frequency as MailFrequency);
    if (plan.end_at) {
      setEndType("until");
      setEndDate(toDhakaInputValue(plan.end_at));
    } else if (plan.max_occurrences) {
      setEndType("count");
      setCount(String(plan.max_occurrences));
    }
    setLoadedId(id);
  }, [id, plans.data, loadedId]);

  const save = useMutation({
    mutationFn: async () => {
      const list = parseRecipients(recipients);
      if (!list.length) throw new Error("কমপক্ষে একজন প্রাপকের ইমেইল দিন।");
      const recurring = frequency !== "once";
      return saveMailPlan({
        data: {
          id,
          name: subject.trim().slice(0, 120) || "ইমেইল",
          recipients: list,
          subject,
          messageBody: body,
          frequency,
          scheduledAt: parseDhakaDateTime(when),
          endAt: recurring && endType === "until" ? parseDhakaDateTime(endDate) : null,
          maxOccurrences: !recurring
            ? 1
            : endType === "count"
              ? Math.max(1, Number.parseInt(count, 10) || 1)
              : null,
        },
      });
    },
    onSuccess: () => {
      toast.success(id ? "পরিকল্পনা হালনাগাদ হয়েছে" : "পরিকল্পনা সংরক্ষিত হয়েছে");
      qc.invalidateQueries();
      navigate({ to: "/plans" });
    },
    onError: (e) => toast.error(errorText(e)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{id ? "পরিকল্পনা সম্পাদনা" : "নতুন ইমেইল পরিকল্পনা"}</h1>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="text-base">ইমেইলের তথ্য</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="to">কাকে পাঠাবেন</Label>
              <Textarea
                id="to"
                rows={2}
                required
                placeholder="example@gmail.com, another@gmail.com"
                value={recipients}
                onChange={(e) => setRecipients(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                একাধিক ঠিকানা কমা বা নতুন লাইনে আলাদা করুন।
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="subject">বিষয় (Subject)</Label>
              <Input
                id="subject"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="body">বার্তা</Label>
              <Textarea
                id="body"
                rows={7}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="when">কখন পাঠাবেন (ঢাকা সময়)</Label>
                <Input
                  id="when"
                  type="datetime-local"
                  required
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>কত ঘন ঘন</Label>
                <Select value={frequency} onValueChange={(v) => setFrequency(v as MailFrequency)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(FREQUENCY_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {frequency !== "once" && (
              <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
                <Label>কতদিন পর্যন্ত পাঠাবেন</Label>
                <RadioGroup
                  value={endType}
                  onValueChange={(v) => setEndType(v as "until" | "count")}
                  className="gap-3"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <RadioGroupItem value="count" id="end-count" />
                    <Label htmlFor="end-count" className="font-normal">
                      মোট
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      className="w-24"
                      disabled={endType !== "count"}
                      value={count}
                      onChange={(e) => setCount(e.target.value)}
                    />
                    <span className="text-sm">বার</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <RadioGroupItem value="until" id="end-until" />
                    <Label htmlFor="end-until" className="font-normal">
                      শেষ তারিখ
                    </Label>
                    <Input
                      type="datetime-local"
                      className="w-auto"
                      disabled={endType !== "until"}
                      required={endType === "until"}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                  </div>
                </RadioGroup>
              </div>
            )}

            <div className="flex gap-2">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending
                  ? "সংরক্ষণ হচ্ছে…"
                  : id
                    ? "হালনাগাদ করুন"
                    : "পরিকল্পনা সংরক্ষণ করুন"}
              </Button>
              <Button type="button" variant="outline" onClick={() => navigate({ to: "/plans" })}>
                বাতিল
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
