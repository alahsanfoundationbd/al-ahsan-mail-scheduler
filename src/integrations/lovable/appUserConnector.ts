function requireWorkspaceKey(): string {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("The Gmail connection service is not configured.");
  return key;
}

export async function authorizeGmailForUser(params: {
  appUserId: string;
  returnUrl: string;
  clientApiKey: string;
  scopes: string[];
}): Promise<{ authorizationUrl: string }> {
  const response = await fetch(
    "https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/authorize",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireWorkspaceKey()}`,
        "Content-Type": "application/json",
        "X-Client-Api-Key": params.clientApiKey,
      },
      body: JSON.stringify({
        connector_id: "google_mail",
        app_user_id: params.appUserId,
        return_url: params.returnUrl,
        credentials_configuration: { scopes: params.scopes },
      }),
    },
  );
  const text = await response.text();
  if (!response.ok) throw new Error(`Gmail সংযোগ শুরু করা যায়নি (${response.status}): ${text}`);
  const data = JSON.parse(text) as { authorization_url?: string };
  if (!data.authorization_url) throw new Error("Gmail সংযোগের অনুমোদন ঠিকানা পাওয়া যায়নি।");
  return { authorizationUrl: data.authorization_url };
}

export async function exchangeGmailOAuthCode(code: string): Promise<string> {
  const response = await fetch("https://connector-gateway.lovable.dev/api/v1/app-users/oauth2/exchange", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${requireWorkspaceKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ code }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Gmail অনুমোদন শেষ করা যায়নি (${response.status}): ${text}`);
  const data = JSON.parse(text) as { api_key?: string; connector_id?: string };
  if (data.connector_id !== "google_mail" || !data.api_key) {
    throw new Error("Gmail অনুমোদনের তথ্য যাচাই করা যায়নি।");
  }
  return data.api_key;
}

export async function callAsGmailUser(connectionKey: string, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${requireWorkspaceKey()}`);
  headers.set("X-Connection-Api-Key", connectionKey);
  headers.set(
    "X-Lovable-Required-Scopes",
    [
      "https://www.googleapis.com/auth/userinfo.email",
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.send",
    ].join(" "),
  );
  return fetch(`https://connector-gateway.lovable.dev/google_mail${path}`, {
    ...init,
    headers,
  });
}

export async function disconnectGmailUser(connectionKey: string) {
  const response = await fetch("https://connector-gateway.lovable.dev/api/v1/app-users/connection", {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${requireWorkspaceKey()}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ connector_id: "google_mail" }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Gmail সংযোগ বিচ্ছিন্ন করা যায়নি (${response.status}): ${text}`);
}

export async function isGmailReconnectRequired(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  const body = (await response.clone().json().catch(() => null)) as { type?: unknown } | null;
  return typeof body?.type === "string" && body.type.startsWith("credential_");
}

export async function isGmailConnectionKeyUnknown(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  const body = (await response.clone().json().catch(() => null)) as { type?: unknown } | null;
  return body?.type === "unknown_connection_api_key";
}