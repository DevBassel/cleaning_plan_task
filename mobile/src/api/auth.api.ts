import type { AuthSession, AuthUser } from "@/types/auth";
import { apiClient } from "./client";

export type LoginPayload = {
  email: string;
  password: string;
};

export type LoginResponse = {
  session: AuthSession;
  user: AuthUser;
};

export type RegisterPayload = {
  name: string;
  email: string;
  password: string;
};

export type RegisterResponse = {
  user: AuthUser;
};

export type ForgotPasswordResponse = {
  message: string;
};

export type MeResponse = {
  user: AuthUser;
};

export const authApi = {
  login: (payload: LoginPayload): Promise<LoginResponse> =>
    apiClient.post<LoginResponse>("auth/login", payload),

  register: (payload: RegisterPayload): Promise<RegisterResponse> =>
    apiClient.post<RegisterResponse>("auth/register", payload),

  forgotPassword: (email: string): Promise<ForgotPasswordResponse> =>
    apiClient.post<ForgotPasswordResponse>("auth/forgot-password", { email }),

  me: (): Promise<MeResponse> => apiClient.get<MeResponse>("auth/me"),
};
