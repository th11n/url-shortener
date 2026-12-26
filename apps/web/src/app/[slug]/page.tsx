"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Mascot, SpeechBubble } from "@/components/mascot";
import { ANALYTICS_ORIGIN } from "@/lib/origin";
import { orpc } from "@/lib/orpc-client";

export default function RedirectPage() {
	const { slug } = useParams<{ slug: string }>();
	const [state, setState] = useState<"going" | "missing" | "error">("going");

	useEffect(() => {
		if (!slug) return;
		let cancelled = false;

		fetch(`${ANALYTICS_ORIGIN}/track/${slug}`, {
			method: "POST",
			keepalive: true,
			credentials: "include",
		}).catch(() => {});

		orpc
			.getUrl({ slug })
			.then((destination) => {
				if (cancelled) return;
				if (typeof destination !== "string" || !destination)
					return setState("missing");
				window.location.replace(destination);
			})
			.catch(
				() => !cancelled && setState(slug.length < 3 ? "missing" : "error"),
			);

		return () => {
			cancelled = true;
		};
	}, [slug]);

	const copy = {
		going: { mood: "excited" as const, text: "Hold tight, taking you there…" },
		missing: {
			mood: "sad" as const,
			text: "Hmm, I can't find this link. It may have a typo, or it was never made.",
		},
		error: {
			mood: "confused" as const,
			text: "Something went wrong on my side. Give it another try in a moment.",
		},
	}[state];

	return (
		<main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
			<SpeechBubble messageKey={state} tail="bottom" className="max-w-sm">
				{copy.text}
			</SpeechBubble>
			<Mascot mood={copy.mood} className="w-32" />
			{state !== "going" && (
				<div className="mt-2 flex gap-2">
					{state === "error" && (
						<button
							type="button"
							onClick={() => window.location.reload()}
							className="surface surface-hover h-11 rounded-full bg-card px-5 font-medium text-sm"
						>
							Try again
						</button>
					)}
					<Link
						href="/"
						className="flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm transition-colors hover:bg-primary/90"
					>
						Make a new short link
					</Link>
				</div>
			)}
		</main>
	);
}
