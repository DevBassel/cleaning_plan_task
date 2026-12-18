import { apiClient } from "./client";
import type { AuthSession, AuthUser } from "@/types/auth";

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
  login: async (payload: LoginPayload): Promise<LoginResponse> => {
    const response = await apiClient.post<LoginResponse>(
      "auth/login",
      payload,
    );
    return response.data;
  },

  register: async (payload: RegisterPayload): Promise<RegisterResponse> => {
    const response = await apiClient.post<RegisterResponse>(
      "auth/register",
      payload,
    );
    return response.data;
  },

  forgotPassword: async (email: string): Promise<ForgotPasswordResponse> => {
    const response = await apiClient.post<ForgotPasswordResponse>(
      "auth/forgot-password",
      { email },
    );
    return response.data;
  },

  me: async (): Promise<MeResponse> => {
    const response = await apiClient.get<MeResponse>("auth/me");
    return response.data;
  },
};
