"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { CLAIM_WINDOW_DAYS, forgetClaimTokens, readRecent } from "@/lib/links";
import { orpc } from "@/lib/orpc-client";

/**
 * After someone logs in, move the links they made on this device while logged out
 * into their account. Only works with the secret the server handed out at creation.
 */
export default function ClaimAnonymousLinks() {
	const { data: session } = authClient.useSession();
	const userId = session?.user?.id;
	const ran = useRef<string | null>(null);

	useEffect(() => {
		if (!userId || ran.current === userId) return;
		ran.current = userId;

		const cutoff = Date.now() - CLAIM_WINDOW_DAYS * 86400_000;
		const pending = readRecent().filter((l) => l.claimToken);
		const fresh = pending.filter((l) => l.createdAt > cutoff);
		const expired = pending
			.filter((l) => l.createdAt <= cutoff)
			.map((l) => l.slug);
		if (expired.length) forgetClaimTokens(expired);
		if (!fresh.length) return;

		orpc
			.claimUrls({
				items: fresh.map((l) => ({
					slug: l.slug,
					token: l.claimToken as string,
				})),
			})
			.then(({ claimed }) => {
				// Tokens that didn't work won't work later either.
				forgetClaimTokens(fresh.map((l) => l.slug));
				if (claimed.length) {
					toast.success(
						claimed.length === 1
							? "Your earlier link is now in your account."
							: `${claimed.length} earlier links are now in your account.`,
					);
				}
			})
			.catch(() => {
				ran.current = null; // network hiccup: try again on next session change
			});
	}, [userId]);

	return null;
}
