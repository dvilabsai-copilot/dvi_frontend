// src/services/auth.ts
import { api, setToken, clearToken, clearImpersonationBrowserState } from "@/lib/api";

function completeDirectLogin(accessToken: unknown) {
  if (typeof accessToken !== "string" || !accessToken.trim()) return;
  setToken(accessToken);
  // Only a successful sign-in in this tab supersedes its Login As session.
  clearImpersonationBrowserState();
}

export async function login(email: string, password: string) {
  const data = await api("/auth/login", {
    method: "POST",
    auth: false,
    body: { email, password },
  });
  completeDirectLogin(data?.accessToken);
  return data;
}

export async function sendLoginEmailOtp(email: string) {
  return api("/auth/email-login/send-otp", {
    method: "POST",
    auth: false,
    body: { email },
  });
}

export async function verifyLoginEmailOtp(email: string, otp: string) {
  const data = await api("/auth/email-login/verify-otp", {
    method: "POST",
    auth: false,
    body: { email, otp },
  });

  completeDirectLogin(data?.accessToken);
  return data;
}

export async function sendRegistrationEmailOtp(email: string) {
  return api("/auth/registration/email/send-otp", {
    method: "POST",
    auth: false,
    body: { email },
  });
}

export async function verifyRegistrationEmailOtp(email: string, otp: string) {
  return api("/auth/registration/email/verify-otp", {
    method: "POST",
    auth: false,
    body: { email, otp },
  });
}

export async function registerPartner(input: {
  companyName: string;
  mobile: string;
  email: string;
  pan: string;
  emailVerificationToken: string;
  declarationAccepted: boolean;
}) {
  return api("/auth/registration", {
    method: "POST",
    auth: false,
    body: input,
  });
}

export async function activatePartner(
  token: string,
) {
  const data = await api(
    "/auth/registration/activate",
    {
      method: "POST",
      auth: false,
      body: {
        token,
      },
    },
  );

  if (data?.accessToken) {
    setToken(data.accessToken);
  }

  return data;
}
export type PendingNewAgentInput = {
  name: string;
  companyName: string;
  email: string;
  mobile: string;
};

export type QuickOnboardAgentResponse = {
  agentId: number;
  name: string;
  companyName: string;
  email: string;
  mobile: string;
  status: "pending_activation";
};

export async function quickOnboardAgent(
  input: PendingNewAgentInput,
): Promise<QuickOnboardAgentResponse> {
  return api(
    "/auth/partners/quick-onboard",
    {
      method: "POST",
      auth: true,
      body: input,
    },
  );
}

export async function resendPartnerActivation(
  email: string,
) {
  return api(
    "/auth/registration/resend-activation",
    {
      method: "POST",
      auth: false,
      body: {
        email,
      },
    },
  );
}

export async function sendPasswordResetOtp(
  email: string,
) {
  return api(
    "/auth/password-reset/send-otp",
    {
      method: "POST",
      auth: false,
      body: {
        email,
      },
    },
  );
}

export async function resetPasswordWithOtp(
  input: {
    email: string;
    otp: string;
    newPassword: string;
    confirmPassword: string;
  },
) {
  return api(
    "/auth/password-reset/confirm",
    {
      method: "POST",
      auth: false,
      body: input,
    },
  );
}

export function logout() {
  clearToken();
}
