import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

const MIN_PASSWORD_LENGTH = 8;

export const Route = createFileRoute("/signup")({
  ssr: false,
  head: () => ({ meta: [{ title: "নতুন অ্যাকাউন্ট খুলুন — Al-Ahsan Mail" }] }),
  component: SignupPage,
});

function SignupPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`পাসওয়ার্ড কমপক্ষে ${MIN_PASSWORD_LENGTH} অক্ষরের হতে হবে।`);
      return;
    }
    if (password !== confirm) {
      setError("দুটি পাসওয়ার্ড মেলেনি।");
      return;
    }
    setLoading(true);
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    setLoading(false);
    if (signUpError) {
      setError(
        signUpError.message.toLowerCase().includes("registered")
          ? "এই ইমেইলে আগেই অ্যাকাউন্ট আছে। লগইন করুন বা পাসওয়ার্ড রিসেট করুন।"
          : "অ্যাকাউন্ট খোলা যায়নি। আবার চেষ্টা করুন।",
      );
      return;
    }
    if (data.session) {
      navigate({ to: "/" });
    } else {
      setNeedsConfirm(true);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-primary/10 to-background px-4">
      <Card className="w-full max-w-sm shadow-lg">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <UserPlus className="size-6" />
          </div>
          <CardTitle className="text-2xl">নতুন অ্যাকাউন্ট খুলুন</CardTitle>
          <p className="text-sm text-muted-foreground">
            পাসওয়ার্ড কমপক্ষে {MIN_PASSWORD_LENGTH} অক্ষর
          </p>
        </CardHeader>
        <CardContent>
          {needsConfirm ? (
            <p className="text-center text-sm">
              আপনার ইমেইলে একটি যাচাই লিংক পাঠানো হয়েছে। লিংকে চাপ দিয়ে তারপর লগইন করুন।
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
              <div className="space-y-2">
                <Label htmlFor="password">পাসওয়ার্ড</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">আবার লিখুন</Label>
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "অপেক্ষা করুন…" : "অ্যাকাউন্ট খুলুন"}
              </Button>
            </form>
          )}
          <p className="mt-4 text-center text-sm">
            আগেই অ্যাকাউন্ট আছে?{" "}
            <Link to="/login" className="text-primary hover:underline">
              লগইন করুন
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
