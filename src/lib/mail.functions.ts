import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  authorizeGmailForUser,
  callAsGmailUser,
  disconnectGmailUser,
  exchangeGmailOAuthCode,
  isGmailConnectionKeyUnknown,
  isGmailReconnectRequired,
} from "@/integrations/lovable/appUserConnector";
import {
  deleteConnectionKeyForUser,
  getConnectionKeyForUser,
  saveConnectionKeyForUser,
} from "@/lib/appUserConnections.server";
import { parseRecipients, type MailFrequency } from "@/lib/mail-schedule";

const RECIPIENTS_SCHEMA = z.array(z.string().email()).min(1, "কমপক্ষে একজন প্রাপকের ইমেইল দিন।");
const FREQUENCY_SCHEMA = z.enum(["once", "daily", "weekly", "monthly"]);
const SAVE_PLAN_SCHEMA = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  recipients: RECIPIENTS_SCHEMA,
  subject: z.string().trim().min(1).max(998),
  messageBody: z.string().trim().min(1),
  frequency: FREQUENCY_SCHEMA,
  scheduledAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }).nullable(),
  maxOccurrences: z.number().int().positive().nullable(),
});

function normalizedRecipients(recipients: string[]) {
  const parsed = parseRecipients(recipients.join(" "));
  const invalid = parsed.find((email) => !z.string().email().safeParse(email).success);
  if (!parsed.length || invalid) throw new Error("প্রাপকের সঠিক ইমেইল ঠিকানা দিন।");
  return parsed;
}

function assertSchedule(input: z.infer<typeof SAVE_PLAN_SCHEMA>) {
  const start = new Date(input.scheduledAt);
  if (Number.isNaN(start.getTime()) || start.getTime() < Date.now() - 30_000) {
    throw new Error("ভবিষ্যতের তারিখ ও সময় নির্বাচন করুন।");
  }
  if (input.frequency === "once") {
    input.endAt = null;
    input.maxOccurrences = 1;
    return;
  }
  if ((input.endAt === null) === (input.maxOccurrences === null)) {
    throw new Error("পুনরাবৃত্তির জন্য শেষ তারিখ অথবা মোট সংখ্যা—একটি বেছে নিন।");
  }
  if (input.endAt && new Date(input.endAt).getTime() <= start.getTime()) {
    throw new Error("শেষ তারিখ শুরুর তারিখের পরে হতে হবে।");
  }
}

export const getMailDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [plans, sent, failed, waiting, activities] = await Promise.all([
      context.supabase
        .from("email_plans")
        .select("id,name,frequency,status,recipients,scheduled_at,next_send_at,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      context.supabase
        .from("email_deliveries")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent"),
      context.supabase
        .from("email_deliveries")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed"),
      context.supabase
        .from("email_deliveries")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "sending"]),
      context.supabase
        .from("activity_logs")
        .select("id,event_type,message,details,created_at")
        .order("created_at", { ascending: false })
        .limit(6),
    ]);
    for (const result of [plans, sent, failed, waiting, activities]) {
      if (result.error) throw result.error;
    }
    return {
      plans: plans.data ?? [],
      sent: sent.count ?? 0,
      failed: failed.count ?? 0,
      waiting: waiting.count ?? 0,
      activities: activities.data ?? [],
    };
  });

export const listMailPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("email_plans")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data ?? [];
  });

export const listMailDeliveries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { planId: string }) => z.object({ planId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: deliveries, error } = await context.supabase
      .from("email_deliveries")
      .select("id,recipient_email,subject,status,attempts,next_attempt_at,sent_at,last_error,created_at")
      .eq("plan_id", data.planId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return deliveries ?? [];
  });

export const listMailActivities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("activity_logs")
      .select("id,event_type,message,details,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data ?? [];
  });

export const saveMailPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SAVE_PLAN_SCHEMA.parse(input))
  .handler(async ({ data, context }) => {
    assertSchedule(data);
    const recipients = normalizedRecipients(data.recipients);
    const nextVersion = data.id
      ? await context.supabase.from("email_plans").select("schedule_version").eq("id", data.id).single()
      : null;
    if (nextVersion?.error) throw nextVersion.error;

    const values = {
      name: data.name.trim(),
      recipients,
      subject: data.subject.trim(),
      message_body: data.messageBody.trim(),
      frequency: data.frequency,
      scheduled_at: data.scheduledAt,
      next_send_at: data.scheduledAt,
      end_at: data.endAt,
      max_occurrences: data.maxOccurrences,
      completed_occurrences: 0,
      status: "active",
      updated_at: new Date().toISOString(),
      ...(nextVersion?.data && { schedule_version: nextVersion.data.schedule_version + 1 }),
    };

    const result = data.id
      ? await context.supabase.from("email_plans").update(values).eq("id", data.id).select("id").single()
      : await context.supabase.from("email_plans").insert(values).select("id").single();
    if (result.error) throw result.error;

    const activity = await context.supabase.from("activity_logs").insert({
      event_type: data.id ? "plan_updated" : "plan_created",
      message: data.id ? "ইমেইল পরিকল্পনা সম্পাদনা করা হয়েছে" : "নতুন ইমেইল পরিকল্পনা তৈরি হয়েছে",
      details: { plan_id: result.data.id, frequency: data.frequency, recipient_count: recipients.length },
    });
    if (activity.error) console.error("Could not record a mail-plan activity.", activity.error.message);
    return { id: result.data.id };
  });

export const changeMailPlanStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["active", "paused"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("email_plans")
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq("id", data.id)
      .in("status", ["active", "paused"]);
    if (error) throw error;
    const result = await context.supabase.from("activity_logs").insert({
      event_type: data.status === "paused" ? "plan_paused" : "plan_resumed",
      message: data.status === "paused" ? "ইমেইল পরিকল্পনা বন্ধ করা হয়েছে" : "ইমেইল পরিকল্পনা আবার চালু হয়েছে",
      details: { plan_id: data.id },
    });
    if (result.error) console.error("Could not record a mail-plan activity.", result.error.message);
    return { ok: true };
  });

export const deleteMailPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("email_plans").delete().eq("id", data.id);
    if (error) throw error;
    const activity = await context.supabase.from("activity_logs").insert({
      event_type: "plan_deleted",
      message: "ইমেইল পরিকল্পনা মুছে ফেলা হয়েছে",
      details: { plan_id: data.id },
    });
    if (activity.error) console.error("Could not record a mail-plan activity.", activity.error.message);
    return { ok: true };
  });

export const retryFailedMail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ planId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const key = await getConnectionKeyForUser(context.userId);
    if (!key) throw new Error("আবার পাঠানোর আগে আপনার Gmail সংযুক্ত করুন।");
    const { data: count, error } = await context.supabase.rpc("retry_failed_email_deliveries", {
      p_plan_id: data.planId,
    });
    if (error) throw error;
    return { count };
  });

export const startGmailConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const clientApiKey = process.env["GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY"];
    if (!clientApiKey) throw new Error("Gmail সংযোগের সেটআপ সম্পূর্ণ হয়নি।");
    const request = getRequest();
    if (!request) throw new Error("এই পৃষ্ঠা থেকেই Gmail সংযোগ শুরু করুন।");
    const requestUrl = new URL(request.url);
    const forwardedHost = requestUrl.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
    const origin = forwardedHost && /^[a-zA-Z0-9.-]+(?::\d+)?$/u.test(forwardedHost)
      ? `https://${forwardedHost}`
      : requestUrl.origin;
    const returnUrl = new URL("/api/oauth/google/return", origin).toString();
    const { authorizationUrl } = await authorizeGmailForUser({
      appUserId: context.userId,
      returnUrl,
      clientApiKey,
      scopes: [
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.send",
      ],
    });
    return { authorizationUrl };
  });

export const completeGmailConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ code: z.string().min(8).max(2048) }).parse(input))
  .handler(async ({ data, context }) => {
    const connectionKey = await exchangeGmailOAuthCode(data.code);
    await saveConnectionKeyForUser(context.userId, connectionKey);
    const { error } = await context.supabase.from("activity_logs").insert({
      event_type: "gmail_connected",
      message: "Gmail নিরাপদে সংযুক্ত হয়েছে",
    });
    if (error) console.error("Could not record a Gmail connection activity.", error.message);
    return { ok: true };
  });

export const getGmailConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const connectionKey = await getConnectionKeyForUser(context.userId);
    if (!connectionKey) return { connected: false as const, email: null, reconnectRequired: false };
    const response = await callAsGmailUser(connectionKey, "/gmail/v1/users/me/profile");
    if (await isGmailConnectionKeyUnknown(response)) {
      await deleteConnectionKeyForUser(context.userId);
      return { connected: false as const, email: null, reconnectRequired: false };
    }
    if (await isGmailReconnectRequired(response)) {
      return { connected: false as const, email: null, reconnectRequired: true };
    }
    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Gmail সংযোগ যাচাই করা যায়নি (${response.status}): ${errorBody}`);
    }
    const profile = (await response.json()) as { emailAddress?: unknown };
    return {
      connected: true as const,
      email: typeof profile.emailAddress === "string" ? profile.emailAddress : null,
      reconnectRequired: false,
    };
  });

export const disconnectGmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const connectionKey = await getConnectionKeyForUser(context.userId);
    if (connectionKey) await disconnectGmailUser(connectionKey);
    await deleteConnectionKeyForUser(context.userId);
    const { error } = await context.supabase.from("activity_logs").insert({
      event_type: "gmail_disconnected",
      message: "Gmail সংযোগ বিচ্ছিন্ন করা হয়েছে",
    });
    if (error) console.error("Could not record a Gmail disconnect activity.", error.message);
    return { ok: true };
  });

export type MailPlanFrequency = MailFrequency;