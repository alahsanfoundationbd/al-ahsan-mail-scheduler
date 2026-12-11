import { callAsGmailUser } from "@/integrations/lovable/appUserConnector";
import type { Json } from "@/integrations/supabase/types";
import { getConnectionKeyForUser } from "@/lib/appUserConnections.server";

export const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 50;
const STALE_SENDING_MS = 5 * 60_000;
// Minutes to wait before attempt 2, 3, 4, 5.
const RETRY_DELAYS_MIN = [1, 5, 15, 60];

type Delivery = {
  id: string;
  user_id: string;
  plan_id: string;
  recipient_email: string;
  subject: string;
  message_body: string;
  message_id: string;
  status: string;
  attempts: number;
  sending_started_at: string | null;
};

const DELIVERY_COLUMNS =
  "id,user_id,plan_id,recipient_email,subject,message_body,message_id,status,attempts,sending_started_at";

function base64Url(value: string) {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/u, "");
}

function encodeHeader(value: string) {
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

export function buildRawEmail(
  d: Pick<Delivery, "recipient_email" | "subject" | "message_body" | "message_id">,
) {
  const clean = (v: string) => v.replace(/[\r\n]+/g, " ").trim();
  const bodyB64 = Buffer.from(d.message_body, "utf8")
    .toString("base64")
    .replace(/.{1,76}/g, "$&\r\n");
  const mime = [
    `To: ${clean(d.recipient_email)}`,
    `Subject: ${encodeHeader(clean(d.subject))}`,
    `Message-ID: ${clean(d.message_id)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    bodyB64,
  ].join("\r\n");
  return base64Url(mime);
}

export function retryDelayMs(attemptsSoFar: number) {
  const minutes =
    RETRY_DELAYS_MIN[Math.min(Math.max(attemptsSoFar - 1, 0), RETRY_DELAYS_MIN.length - 1)];
  return (minutes ?? 60) * 60_000;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function logActivity(
  userId: string,
  eventType: string,
  message: string,
  details: { [key: string]: Json | undefined },
) {
  const db = await admin();
  const { error } = await db
    .from("activity_logs")
    .insert({ user_id: userId, event_type: eventType, message, details });
  if (error) console.error("Could not record activity.", error.message);
}

const keyCache = new Map<string, string | null>();
async function keyFor(userId: string) {
  if (!keyCache.has(userId)) keyCache.set(userId, await getConnectionKeyForUser(userId));
  return keyCache.get(userId) ?? null;
}

/** Looks in the Gmail Sent folder so an interrupted send is never repeated. */
async function alreadyInSentFolder(key: string, d: Delivery) {
  const after = Math.floor(new Date(d.sending_started_at ?? Date.now()).getTime() / 1000) - 120;
  const queries = [
    `rfc822msgid:${d.message_id.replace(/[<>]/g, "")}`,
    `in:sent to:${d.recipient_email} after:${after}`,
  ];
  for (const q of queries) {
    const res = await callAsGmailUser(
      key,
      `/gmail/v1/users/me/messages?maxResults=5&q=${encodeURIComponent(q)}`,
    );
    if (!res.ok) throw new Error(`Gmail-এ পাঠানো ইমেইল খোঁজা যায়নি (${res.status})`);
    const body = (await res.json()) as { messages?: unknown[] };
    if (body.messages?.length) return true;
  }
  return false;
}

async function markFailed(d: Delivery, attempts: number, reason: string) {
  const db = await admin();
  const final = attempts >= MAX_ATTEMPTS;
  await db
    .from("email_deliveries")
    .update({
      status: "failed",
      last_error: reason.slice(0, 2000),
      next_attempt_at: new Date(Date.now() + retryDelayMs(attempts)).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", d.id);
  await logActivity(
    d.user_id,
    "failed",
    final
      ? `${d.recipient_email}-এ ইমেইল পাঠানো চূড়ান্তভাবে ব্যর্থ`
      : `${d.recipient_email}-এ পাঠানো ব্যর্থ, আবার চেষ্টা হবে`,
    { plan_id: d.plan_id, delivery_id: d.id, attempts, reason: reason.slice(0, 500) },
  );
}

async function markSent(d: Delivery, note?: string) {
  const db = await admin();
  await db
    .from("email_deliveries")
    .update({
      status: "sent",
      sent_at: new Date().toISOString(),
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", d.id);
  await logActivity(d.user_id, "sent", note ?? `${d.recipient_email}-এ ইমেইল পাঠানো হয়েছে`, {
    plan_id: d.plan_id,
    delivery_id: d.id,
  });
}

async function recoverStaleSending() {
  const db = await admin();
  const cutoff = new Date(Date.now() - STALE_SENDING_MS).toISOString();
  const { data, error } = await db
    .from("email_deliveries")
    .select(DELIVERY_COLUMNS)
    .eq("status", "sending")
    .lt("sending_started_at", cutoff)
    .limit(BATCH_SIZE);
  if (error) throw error;
  for (const d of (data ?? []) as Delivery[]) {
    try {
      const key = await keyFor(d.user_id);
      if (key && (await alreadyInSentFolder(key, d))) {
        await markSent(d, `${d.recipient_email}-এ ইমেইল আগেই পাঠানো হয়েছিল (যাচাই করা হয়েছে)`);
      } else {
        await markFailed(d, d.attempts, "পাঠানো মাঝপথে থেমে গিয়েছিল; আবার চেষ্টা করা হবে");
      }
    } catch (e) {
      console.error("Could not recover a stale delivery.", e);
    }
  }
}

async function claim(d: Delivery): Promise<Delivery | null> {
  const db = await admin();
  const { data, error } = await db
    .from("email_deliveries")
    .update({
      status: "sending",
      attempts: d.attempts + 1,
      sending_started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", d.id)
    .eq("status", d.status)
    .eq("attempts", d.attempts)
    .select(DELIVERY_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return (data as Delivery | null) ?? null;
}

async function sendOne(d: Delivery) {
  const key = await keyFor(d.user_id);
  if (!key) {
    await markFailed(d, d.attempts, "Gmail সংযুক্ত নেই। Gmail সংযোগ পেজ থেকে সংযুক্ত করুন।");
    return false;
  }
  let res: Response;
  try {
    res = await callAsGmailUser(key, "/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw: buildRawEmail(d) }),
    });
  } catch (e) {
    await markFailed(
      d,
      d.attempts,
      `নেটওয়ার্ক সমস্যা: ${e instanceof Error ? e.message : String(e)}`,
    );
    return false;
  }
  if (res.ok) {
    await markSent(d);
    return true;
  }
  const text = await res.text().catch(() => "");
  const reason =
    res.status === 401
      ? "Gmail অনুমতির মেয়াদ শেষ বা বাতিল হয়েছে। Gmail আবার সংযুক্ত করুন।"
      : `Gmail ত্রুটি (${res.status}): ${text}`;
  await markFailed(d, d.attempts, reason);
  return false;
}

export async function processDueMail() {
  keyCache.clear();
  const db = await admin();
  const { data: queuedPlans, error: claimError } = await db.rpc("claim_due_email_plans", {
    p_limit: BATCH_SIZE,
  });
  if (claimError) throw claimError;

  await recoverStaleSending();

  const { data, error } = await db
    .from("email_deliveries")
    .select(DELIVERY_COLUMNS)
    .in("status", ["pending", "failed"])
    .lt("attempts", MAX_ATTEMPTS)
    .lte("next_attempt_at", new Date().toISOString())
    .order("next_attempt_at", { ascending: true })
    .limit(BATCH_SIZE);
  if (error) throw error;

  let sent = 0;
  let failed = 0;
  for (const row of (data ?? []) as Delivery[]) {
    const claimed = await claim(row);
    if (!claimed) continue; // another run already took it
    if (await sendOne(claimed)) sent += 1;
    else failed += 1;
  }
  return { queuedPlans: queuedPlans ?? 0, sent, failed };
}
