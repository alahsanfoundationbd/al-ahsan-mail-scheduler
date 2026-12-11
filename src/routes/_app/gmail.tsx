import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Mail, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { disconnectGmail, getGmailConnection, startGmailConnection } from "@/lib/mail.functions";
import { errorText } from "@/lib/ui-labels";

export const Route = createFileRoute("/_app/gmail")({
  head: () => ({ meta: [{ title: "Gmail সংযোগ — Al-Ahsan Mail" }] }),
  component: GmailPage,
});

function GmailPage() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["gmail"], queryFn: () => getGmailConnection() });
  const connect = useMutation({
    mutationFn: () => startGmailConnection(),
    onSuccess: ({ authorizationUrl }) => {
      window.location.href = authorizationUrl;
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectGmail(),
    onSuccess: () => {
      toast.success("Gmail সংযোগ বিচ্ছিন্ন করা হয়েছে");
      qc.invalidateQueries({ queryKey: ["gmail"] });
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const connected = status.data?.connected;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Gmail সংযোগ</h1>
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="size-5 text-primary" /> আপনার Gmail
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {status.isLoading ? (
            <p className="text-sm text-muted-foreground">যাচাই হচ্ছে…</p>
          ) : status.error ? (
            <p className="text-sm text-destructive">{errorText(status.error)}</p>
          ) : connected ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                সংযুক্ত
              </Badge>
              <span className="font-medium">{status.data?.email}</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {status.data?.reconnectRequired
                ? "Gmail-এর অনুমতির মেয়াদ শেষ হয়েছে। আবার সংযুক্ত করুন।"
                : "এখনো কোনো Gmail সংযুক্ত নেই। নিচের বাটনে চাপ দিয়ে Google-এ আপনার Gmail বেছে Allow করুন।"}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {connected ? (
              <>
                <Button
                  variant="outline"
                  onClick={() => connect.mutate()}
                  disabled={connect.isPending}
                >
                  <RefreshCw className="size-4" /> আবার সংযুক্ত করুন
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => disconnect.mutate()}
                  disabled={disconnect.isPending}
                >
                  <Unplug className="size-4" /> সংযোগ বিচ্ছিন্ন করুন
                </Button>
              </>
            ) : (
              <Button
                onClick={() => connect.mutate()}
                disabled={connect.isPending || status.isLoading}
              >
                <Mail className="size-4" />{" "}
                {connect.isPending ? "Google-এ যাচ্ছে…" : "Gmail সংযুক্ত করুন"}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            আপনার Gmail-এর অনুমতি সার্ভারে এনক্রিপ্ট করে রাখা হয়; ব্রাউজারে কোনো Token দেখা যায়
            না।
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
