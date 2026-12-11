import { createFileRoute, Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/forgot-password")({
  ssr: false,
  head: () => ({ meta: [{ title: "পাসওয়ার্ড ভুলে গেছি — Al-Ahsan Mail" }] }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (resetError) {
      setError("লিংক পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।");
      return;
    }
    setSent(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-primary/10 to-background px-4">
      <Card className="w-full max-w-sm shadow-lg">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Mail className="size-6" />
          </div>
          <CardTitle className="text-2xl">পাসওয়ার্ড ভুলে গেছি</CardTitle>
          <p className="text-sm text-muted-foreground">
            আপনার Admin ইমেইল দিন, নতুন পাসওয়ার্ড সেট করার লিংক পাঠানো হবে।
          </p>
        </CardHeader>
        <CardContent>
          {sent ? (
            <p className="text-center text-sm">
              এই ইমেইলে Admin অ্যাকাউন্ট থাকলে একটি লিংক পাঠানো হয়েছে। ইনবক্স (এবং Spam) দেখুন।
            </p>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">ইমেইল</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "অপেক্ষা করুন…" : "লিংক পাঠান"}
              </Button>
            </form>
          )}
          <p className="mt-4 text-center text-sm">
            <Link to="/login" className="text-primary hover:underline">
              লগইন পেজে ফিরে যান
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
