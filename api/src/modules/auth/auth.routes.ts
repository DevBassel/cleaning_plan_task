import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { RateLimitPluginConfig } from "../../plugins/rate-limit.js";
import { AppError } from "../../utils/errors.js";
import {
  forgotPasswordRequestSchema,
  loginRequestSchema,
  meResponseSchema,
  registerRequestSchema,
  resetPasswordRequestSchema,
} from "./auth.schemas.js";
import type { AuthService } from "./auth.service.js";

export interface AuthRateLimits {
  register: Required<RateLimitPluginConfig>;
  login: Required<RateLimitPluginConfig>;
  forgotPassword: Required<RateLimitPluginConfig>;
  resetPassword: Required<RateLimitPluginConfig>;
}

export const DEFAULT_AUTH_RATE_LIMITS: AuthRateLimits = {
  register: {
    max: 5,
    timeWindow: "15 minutes",
  },
  login: {
    max: 10,
    timeWindow: "15 minutes",
  },
  forgotPassword: {
    max: 5,
    timeWindow: "15 minutes",
  },
  resetPassword: {
    max: 5,
    timeWindow: "15 minutes",
  },
};

export interface AuthRoutesOptions {
  authService: AuthService;
  rateLimits?: Partial<AuthRateLimits>;
}

function applyNoStoreHeaders(reply: FastifyReply): FastifyReply {
  return reply.header("Cache-Control", "no-store").header("Pragma", "no-cache");
}

export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (
  app,
  options,
) => {
  const { authService } = options;
  const rateLimits: AuthRateLimits = {
    register: options.rateLimits?.register ?? DEFAULT_AUTH_RATE_LIMITS.register,
    login: options.rateLimits?.login ?? DEFAULT_AUTH_RATE_LIMITS.login,
    forgotPassword:
      options.rateLimits?.forgotPassword ??
      DEFAULT_AUTH_RATE_LIMITS.forgotPassword,
    resetPassword:
      options.rateLimits?.resetPassword ??
      DEFAULT_AUTH_RATE_LIMITS.resetPassword,
  };

  app.post(
    "/auth/register",
    {
      config: {
        rateLimit: rateLimits.register,
      },
    },
    async (request, reply) => {
      const input = registerRequestSchema.parse(request.body ?? {});
      const payload = await authService.register(input);
      return applyNoStoreHeaders(reply).code(201).send(payload);
    },
  );

  app.post(
    "/auth/login",
    {
      config: {
        rateLimit: rateLimits.login,
      },
    },
    async (request, reply) => {
      const input = loginRequestSchema.parse(request.body ?? {});
      const payload = await authService.login(input);
      return applyNoStoreHeaders(reply).code(200).send(payload);
    },
  );

  app.post(
    "/auth/forgot-password",
    {
      config: {
        rateLimit: rateLimits.forgotPassword,
      },
    },
    async (request, reply) => {
      const input = forgotPasswordRequestSchema.parse(request.body ?? {});
      const payload = await authService.forgotPassword(input);
      return applyNoStoreHeaders(reply).code(200).send(payload);
    },
  );

  app.post(
    "/auth/reset-password",
    {
      config: {
        rateLimit: rateLimits.resetPassword,
      },
    },
    async (request, reply) => {
      const input = resetPasswordRequestSchema.parse(request.body ?? {});
      const payload = await authService.resetPassword(input);
      return applyNoStoreHeaders(reply).code(200).send(payload);
    },
  );

  app.get(
    "/auth/me",
    {
      preHandler: [app.authenticate],
    },
    async (request, reply) => {
      if (!request.user) {
        throw new AppError(401, "Authentication required", "Unauthorized");
      }

      const payload = meResponseSchema.parse({ user: request.user });
      return applyNoStoreHeaders(reply).code(200).send(payload);
    },
  );
};
