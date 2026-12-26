import { db } from "@url-shortener/db";
import * as schema from "@url-shortener/db/schema/auth";
import { corsOrigins, env } from "@url-shortener/env/server";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

export const auth = betterAuth({
	database: drizzleAdapter(db, {
		provider: "pg",
		schema: schema,
	}),
	basePath: "/rpc/v1/auth",
	trustedOrigins: corsOrigins,
	emailAndPassword: {
		enabled: true,
	},
	advanced: {
		// New name so stale host-only cookies from before cross-subdomain cookies are ignored
		// instead of shadowing the new one (which caused an instant logout after signing in).
		cookiePrefix: "snip",
		// API and analytics live on sibling subdomains; share the session cookie between them.
		...(env.AUTH_COOKIE_DOMAIN && {
			crossSubDomainCookies: { enabled: true, domain: env.AUTH_COOKIE_DOMAIN },
		}),
		defaultCookieAttributes: {
			sameSite: "none",
			secure: true,
			httpOnly: true,
		},
	},
	plugins: [],
});
