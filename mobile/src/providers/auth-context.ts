import { createContext } from "react";

import type {
  ForgotPasswordResponse,
  LoginPayload,
  RegisterPayload,
} from "@/api/auth.api";
import type { AuthUser } from "@/types/auth";

export type RegisterResult = {
  user: AuthUser;
  signedIn: boolean;
};

export type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<RegisterResult>;
  forgotPassword: (email: string) => Promise<ForgotPasswordResponse>;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
