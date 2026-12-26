import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import type { appRouter } from "@url-shortener/api/routers/v1/index";
import type { AnalyticsRouter } from "analytics";
import { ANALYTICS_ORIGIN, SERVER_ORIGIN } from "@/lib/origin";

const link = new RPCLink({
	url: `${SERVER_ORIGIN}/rpc/v1`,
	fetch: (url, init) =>
		fetch(url, {
			...init,
			credentials: "include",
		}),
});

export const orpc: RouterClient<typeof appRouter> = createORPCClient(link);

const analyticsLink = new RPCLink({
	url: `${ANALYTICS_ORIGIN}/rpc/v1`,
	fetch: (url, init) =>
		fetch(url, {
			...init,
			credentials: "include",
		}),
});

export const analyticsOrpc: RouterClient<AnalyticsRouter> =
	createORPCClient(analyticsLink);
