/** Accepts what people actually paste: "example.com/x", "www.x.io", full URLs. */
export function normalizeUrl(raw: string): string | null {
	const v = raw.trim();
	if (!v || /\s/.test(v)) return null;
	const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(v) ? v : `https://${v}`;
	try {
		const u = new URL(withScheme);
		if (u.protocol !== "http:" && u.protocol !== "https:") return null;
		const host = u.hostname;
		if (
			host !== "localhost" &&
			!/\.[a-z]{2,}$/i.test(host) &&
			!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)
		)
			return null;
		return u.toString();
	} catch {
		return null;
	}
}

export const ALIAS_PATTERN = /^[a-zA-Z0-9_-]{3,50}$/;

/** Mirrors the server list: paths the app owns. */
export const RESERVED_SLUGS = new Set([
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

/** Length of a random short link, for "will be ~N characters" hints. */
export const RANDOM_SLUG_LENGTH = 7;

export function aliasProblem(alias: string): string | null {
	if (!alias) return null;
	if (RESERVED_SLUGS.has(alias.toLowerCase()))
		return "That ending is reserved.";
	if (alias.length < 3) return "At least 3 characters.";
	if (alias.length > 50) return "50 characters max.";
	if (!ALIAS_PATTERN.test(alias)) return "Letters, numbers, - and _ only.";
	return null;
}

export function baseUrl() {
	const env = process.env.NEXT_PUBLIC_BASE_URL;
	if (env) return env.replace(/\/$/, "");
	return typeof window !== "undefined" ? window.location.origin : "";
}

export function shortLink(slug: string) {
	return `${baseUrl()}/${slug}`;
}

export function prettyShortLink(slug: string) {
	return shortLink(slug).replace(/^https?:\/\//, "");
}

export function prettyDestination(u: string) {
	try {
		const url = new URL(u);
		const path = url.pathname === "/" ? "" : url.pathname;
		return `${url.hostname.replace(/^www\./, "")}${path}${url.search}`;
	} catch {
		return u;
	}
}

export function hostOf(u: string) {
	try {
		return new URL(u).hostname.replace(/^www\./, "");
	} catch {
		return u;
	}
}

const rtf =
	typeof Intl !== "undefined"
		? new Intl.RelativeTimeFormat("en", { numeric: "auto" })
		: null;

export function timeAgo(date: string | number | Date) {
	const d = new Date(date).getTime();
	const diff = (d - Date.now()) / 1000;
	const abs = Math.abs(diff);
	if (!rtf) return new Date(date).toLocaleDateString();
	if (abs < 60) return "just now";
	if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
	if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
	if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), "day");
	return new Date(date).toLocaleDateString(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
	});
}

/* ---------- recent links on this device ---------- */

export type RecentLink = {
	slug: string;
	destination: string;
	createdAt: number;
	/** One-time secret proving this browser made the link; lets it be claimed after sign-up. */
	claimToken?: string;
};
const KEY = "trimit:recent:v1";

export function readRecent(): RecentLink[] {
	if (typeof window === "undefined") return [];
	try {
		const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
		return Array.isArray(parsed)
			? parsed
					.filter(
						(x) =>
							typeof x?.slug === "string" && typeof x?.destination === "string",
					)
					.slice(0, 5)
			: [];
	} catch {
		return [];
	}
}

export function pushRecent(link: RecentLink) {
	const next = [
		link,
		...readRecent().filter((l) => l.slug !== link.slug),
	].slice(0, 5);
	try {
		localStorage.setItem(KEY, JSON.stringify(next));
	} catch {}
	return next;
}

/** Drops claim secrets once they've been used (or rejected). */
export function forgetClaimTokens(slugs: string[]) {
	const set = new Set(slugs);
	const next = readRecent().map((l) =>
		set.has(l.slug) ? { ...l, claimToken: undefined } : l,
	);
	try {
		localStorage.setItem(KEY, JSON.stringify(next));
	} catch {}
}

export const CLAIM_WINDOW_DAYS = 7;

export function clearRecent() {
	try {
		localStorage.removeItem(KEY);
	} catch {}
}

/* ---------- clipboard ---------- */

export async function copyText(text: string) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

export function errorMessage(
	err: unknown,
	fallback = "Something went wrong. Please try again.",
) {
	if (
		err &&
		typeof err === "object" &&
		"message" in err &&
		typeof err.message === "string" &&
		err.message
	) {
		const m = err.message;
		if (/failed to fetch|network/i.test(m))
			return "I can't reach the server right now. Check your connection and try again.";
		if (/duplicate|unique/i.test(m))
			return "That alias is taken. Try another one.";
		return m.length > 140 ? fallback : m;
	}
	return fallback;
}
