import { createHash, randomBytes } from "node:crypto";
import type { RouterClient } from "@orpc/server";
import { ORPCError, os } from "@orpc/server";
import { db } from "@url-shortener/db";
import { urls } from "@url-shortener/db/schema/urls";
import { env } from "@url-shortener/env/server";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { Client } from "pg";
import { z } from "zod";
import type { Context } from "../../context";
import { urlsChannelForUser } from "../../lib/pg-channel";
import { redis } from "../../lib/redis";

export const o = os.$context<Context>();

export const publicProcedure = o;

const requireAuth = o.middleware(async ({ context, next }) => {
	if (!context.session?.user) {
		throw new ORPCError("UNAUTHORIZED");
	}
	return next({
		context: {
			session: context.session,
		},
	});
});

export const protectedProcedure = publicProcedure.use(requireAuth);

const SLUG_PATTERN = /^[a-zA-Z0-9_-]+$/;
/** Top-level paths the web app owns; a short link must never shadow them. */
const RESERVED_SLUGS = new Set([
	"dashboard",
	"login",
	"signup",
	"logout",
	"api",
	"rpc",
	"stats",
	"admin",
	"settings",
	"_next",
]);
const SLUG_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const CLAIM_WINDOW_MS = 1000 * 60 * 60 * 24 * 7;

function randomSlug(length = 7) {
	const bytes = randomBytes(length);
	let out = "";
	for (const b of bytes) out += SLUG_ALPHABET[b % SLUG_ALPHABET.length];
	return out;
}

function sha256(value: string) {
	return createHash("sha256").update(value).digest("hex");
}

type PublicUrl = Omit<typeof urls.$inferSelect, "claimTokenHash">;

function publicUrl({
	claimTokenHash: _secret,
	...rest
}: typeof urls.$inferSelect): PublicUrl {
	return rest;
}

async function notifyUserUrlsChanged(
	userId: string,
	event: Record<string, unknown>,
) {
	const keys = await redis.keys(`user:${userId}:urls:*`);
	if (keys.length > 0) await redis.del(...keys);
	const payload = JSON.stringify({ ...event, at: Date.now() });
	await db.execute(
		sql`select pg_notify(${urlsChannelForUser(userId)}, ${payload})`,
	);
}

export const appRouter = o.router({
	healthCheck: publicProcedure.handler(() => {
		return "OK";
	}),
	privateData: protectedProcedure.handler(({ context }) => {
		return {
			message: "This is private",
			user: context.session?.user,
		};
	}),
	createUrl: publicProcedure
		.input(
			z.object({
				originalUrl: z.string().url().max(4096),
				slug: z
					.string()
					.min(3, "Custom endings need at least 3 characters.")
					.max(50, "Custom endings can be 50 characters max.")
					.regex(SLUG_PATTERN, "Use only letters, numbers, - and _.")
					.optional(),
			}),
		)
		.handler(async ({ input, context }) => {
			const userId = context.session?.user?.id;

			if (input.slug && !userId) {
				throw new ORPCError("UNAUTHORIZED", {
					message:
						"Custom endings are for free accounts. Sign up to pick your own.",
				});
			}
			if (input.slug && RESERVED_SLUGS.has(input.slug.toLowerCase())) {
				throw new ORPCError("CONFLICT", {
					message: "That ending is reserved. Try another one.",
				});
			}

			// Anonymous creators get a one-time secret; only its hash is stored.
			const claimToken = userId
				? undefined
				: randomBytes(24).toString("base64url");

			let created: typeof urls.$inferSelect | undefined;
			for (let attempt = 0; attempt < 5 && !created; attempt++) {
				const slug = input.slug ?? randomSlug();
				const rows = await db
					.insert(urls)
					.values({
						shortUrl: slug,
						destinationUrl: input.originalUrl,
						userId,
						claimTokenHash: claimToken ? sha256(claimToken) : null,
					})
					.onConflictDoNothing({ target: urls.shortUrl })
					.returning();
				created = rows[0];
				if (!created && input.slug) {
					throw new ORPCError("CONFLICT", {
						message: "That ending is already taken. Try another one.",
					});
				}
			}
			if (!created)
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Couldn't create a link. Please try again.",
				});

			await redis.set(
				`url:${created.shortUrl}`,
				input.originalUrl,
				"EX",
				60 * 60,
			);

			if (userId)
				await notifyUserUrlsChanged(userId, {
					type: "url_created",
					url: publicUrl(created),
				});

			return { url: publicUrl(created), claimToken };
		}),

	/** Moves links made while logged out into the caller's account. Requires the secret handed out at creation. */
	claimUrls: protectedProcedure
		.input(
			z.object({
				items: z
					.array(
						z.object({
							slug: z.string().min(1).max(50),
							token: z.string().min(16).max(128),
						}),
					)
					.max(20),
			}),
		)
		.handler(async ({ input, context }) => {
			const userId = context.session!.user.id;
			const since = new Date(Date.now() - CLAIM_WINDOW_MS);
			const claimed: string[] = [];

			for (const item of input.items) {
				const rows = await db
					.update(urls)
					.set({ userId, claimTokenHash: null })
					.where(
						and(
							eq(urls.shortUrl, item.slug),
							isNull(urls.userId),
							eq(urls.claimTokenHash, sha256(item.token)),
							gt(urls.createdAt, since),
						),
					)
					.returning({ shortUrl: urls.shortUrl });
				if (rows[0]) claimed.push(rows[0].shortUrl);
			}

			if (claimed.length)
				await notifyUserUrlsChanged(userId, {
					type: "url_claimed",
					slugs: claimed,
				});

			return { claimed };
		}),

	getUrl: publicProcedure
		.input(
			z.object({
				slug: z.string().min(3).max(50),
			}),
		)
		.handler(async ({ input }) => {
			const cacheKey = `url:${input.slug}`;

			const cached = await redis.get(cacheKey);
			if (cached) {
				return cached;
			}

			const url = await db
				.select()
				.from(urls)
				.where(eq(urls.shortUrl, input.slug));

			const destination = url[0]?.destinationUrl;

			if (!destination) return null;

			await redis.set(cacheKey, destination, "EX", 60 * 60);

			return destination;
		}),
	listUrls: protectedProcedure
		.input(
			z
				.object({
					limit: z.number().int().min(1).max(200).default(100),
					offset: z.number().int().min(0).default(0),
				})
				.default({ limit: 100, offset: 0 }),
		)
		.handler(async ({ context, input }) => {
			const userId = context.session!.user.id;
			const cacheKey = `user:${userId}:urls:limit=${input.limit}:offset=${input.offset}`;

			const cached = await redis.get(cacheKey);

			if (
				cached === "[object Object]" ||
				(cached && cached.startsWith("undefined"))
			) {
				console.warn("[listUrls:V3] Found corrupted cache, deleting...");
				await redis.del(cacheKey);
			} else if (cached) {
				try {
					console.log(`[listUrls:V3] Returning from cache for ${userId}`);
					return JSON.parse(cached) as { urls: PublicUrl[] };
				} catch (e) {
					await redis.del(cacheKey);
				}
			}

			console.log(`[listUrls:V3] Fetching from DB for ${userId}`);
			const rows = await db
				.select()
				.from(urls)
				.where(eq(urls.userId, userId))
				.limit(input.limit)
				.offset(input.offset);

			const payload = { urls: rows.map(publicUrl) };

			const stringified = JSON.stringify(payload);
			if (!stringified.includes("[object Object]")) {
				await redis.set(cacheKey, stringified, "EX", 60 * 5);
			}

			return payload;
		}),

	onUrls: protectedProcedure.handler(async function* ({ context, signal }) {
		const userId = context.session!.user.id;
		const channel = urlsChannelForUser(userId);

		console.log(
			`[oRPC:onUrls] Subscription started for user: ${userId} on channel: ${channel}`,
		);

		const pg = new Client({ connectionString: env.DATABASE_URL });

		try {
			await pg.connect();
			console.log(`[oRPC:onUrls] PG Connected for user: ${userId}`);
			await pg.query(`LISTEN "${channel}"`);
			console.log(`[oRPC:onUrls] Listening on channel: "${channel}"`);
		} catch (err) {
			console.error(
				`[oRPC:onUrls] PG Connection/Listen error for user ${userId}:`,
				err,
			);
			return;
		}

		const queue: any[] = [];
		const resolver: (() => void)[] = [];

		queue.push({ type: "subscription_ready" });

		const onNotification = (msg: any) => {
			let payload: any = msg.payload;
			try {
				payload = JSON.parse(msg.payload);
			} catch {}
			console.log(
				`[oRPC:onUrls] PG Notification received for user ${userId}:`,
				payload.type,
			);
			queue.push(payload);
			if (resolver.length > 0) {
				resolver.shift()!();
			}
		};

		pg.on("notification", onNotification);

		signal?.addEventListener("abort", async () => {
			console.log(`[oRPC:onUrls] Connection aborted for user: ${userId}`);
			pg.off("notification", onNotification);
			await pg.query(`UNLISTEN ${channel}`).catch(() => {});
			await pg.end().catch(() => {});
		});

		try {
			while (!signal?.aborted) {
				if (queue.length === 0) {
					await new Promise<void>((res) => resolver.push(res));
				}
				while (queue.length > 0) {
					const item = queue.shift();
					console.log(`[oRPC:onUrls] Yielding data to user ${userId}`);
					yield item;
				}
			}
		} finally {
			console.log(
				`[oRPC:onUrls] Finally block: cleaning up for user ${userId}`,
			);
			pg.off("notification", onNotification);
			await pg.query(`UNLISTEN ${channel}`).catch(() => {});
			await pg.end().catch(() => {});
		}
	}),
});

export default appRouter;
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
