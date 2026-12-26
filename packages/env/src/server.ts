import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		DATABASE_URL: z.string().min(1),
		BETTER_AUTH_SECRET: z.string().min(32),
		BETTER_AUTH_URL: z.url(),
		CORS_ORIGIN: z.string().min(1),
		/** Parent domain shared by the API and analytics hosts, e.g. shortener.example.com. */
		AUTH_COOKIE_DOMAIN: z.string().min(1).optional(),
		NODE_ENV: z
			.enum(["development", "production", "test"])
			.default("development"),
	},
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});

export const corsOrigins = env.CORS_ORIGIN.split(",")
	.map((origin) => origin.trim())
	.filter((origin) => origin.length > 0);
