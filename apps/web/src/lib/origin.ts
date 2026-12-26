/**
 * Turns a configured service URL into a bare origin, so both
 * `https://api.example.com` and `https://api.example.com/rpc/v1/` work.
 */
export function serviceOrigin(value: string | undefined, fallback: string) {
	return (value || fallback).replace(/\/+$/, "").replace(/\/rpc\/v1$/, "");
}

export const SERVER_ORIGIN = serviceOrigin(
	process.env.NEXT_PUBLIC_SERVER_URL,
	"http://localhost:3000",
);

export const ANALYTICS_ORIGIN = serviceOrigin(
	process.env.NEXT_PUBLIC_ANALYTICS_URL,
	"http://localhost:3002",
);
