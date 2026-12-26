"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Link2, Loader2, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import Header from "@/components/header";
import LinksTable, { type LinkItem } from "@/components/links-table";
import Loader from "@/components/loader";
import { Mascot, SpeechBubble } from "@/components/mascot";
import { authClient } from "@/lib/auth-client";
import {
	aliasProblem,
	copyText,
	errorMessage,
	normalizeUrl,
	prettyShortLink,
	shortLink,
	timeAgo,
} from "@/lib/links";
import { orpc } from "@/lib/orpc-client";
import { cn } from "@/lib/utils";

export default function DashboardPage() {
	const router = useRouter();
	const { data: session, isPending } = authClient.useSession();
	const [links, setLinks] = useState<LinkItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [highlight, setHighlight] = useState<string | null>(null);

	useEffect(() => {
		if (!isPending && !session?.user) router.replace("/login");
	}, [isPending, session, router]);

	const fetchLinks = useCallback(async () => {
		try {
			const res = await orpc.listUrls({ limit: 200, offset: 0 });
			const rows = Array.isArray(res?.urls) ? res.urls : [];
			const mapped: LinkItem[] = rows
				.map((u) => ({
					id: u.id,
					shortUrl: u.shortUrl,
					destinationUrl: u.destinationUrl,
					createdAt: new Date(u.createdAt).toISOString(),
				}))
				.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
			setLinks(mapped);
		} catch (err) {
			console.error("[Dashboard] fetch error:", err);
			toast.error("Couldn't load your links. Retrying when something changes.");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		if (!session?.user) return;
		const controller = new AbortController();
		fetchLinks();
		(async () => {
			try {
				const generator = await orpc.onUrls(undefined, {
					signal: controller.signal,
				});
				for await (const evt of generator as AsyncIterable<{ type?: string }>) {
					if (evt?.type === "subscription_ready") continue;
					await fetchLinks();
				}
			} catch (err) {
				if (!controller.signal.aborted)
					console.error("[Dashboard] subscription error:", err);
			}
		})();
		return () => controller.abort();
	}, [session?.user, fetchLinks]);

	const stats = useMemo(() => {
		const weekAgo = Date.now() - 7 * 86400_000;
		const thisWeek = links.filter(
			(l) => new Date(l.createdAt).getTime() > weekAgo,
		).length;
		const hosts = new Map<string, number>();
		for (const l of links) {
			try {
				const h = new URL(l.destinationUrl).hostname.replace(/^www\./, "");
				hosts.set(h, (hosts.get(h) ?? 0) + 1);
			} catch {}
		}
		const topHost = [...hosts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
		return {
			total: links.length,
			thisWeek,
			topHost,
			last: links[0]?.createdAt,
		};
	}, [links]);

	if (isPending || !session?.user)
		return <Loader fullScreen label="Opening your links…" />;

	const firstName = session.user.name?.split(" ")[0] || "there";

	return (
		<div className="min-h-dvh">
			<Header />
			<main className="mx-auto max-w-5xl space-y-8 px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
				<div className="flex items-end gap-4">
					<Mascot mood="happy" wave className="w-20 shrink-0 sm:w-24" />
					<div className="min-w-0 pb-2">
						<h1 className="font-display font-semibold text-[30px] leading-tight tracking-tight sm:text-[36px]">
							Hey {firstName}!
						</h1>
						<p className="text-[15px] text-muted-foreground">
							{loading
								? "Fetching your links…"
								: stats.total === 0
									? "Let's make your first short link."
									: `You have ${stats.total} link${stats.total === 1 ? "" : "s"}. ${stats.thisWeek} made this week.`}
						</p>
					</div>
				</div>

				<QuickCreate
					onCreated={(slug) => {
						setHighlight(slug);
						fetchLinks();
					}}
				/>

				{!loading && stats.total > 0 && (
					<dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
						<Stat label="Total links" value={String(stats.total)} />
						<Stat label="Made this week" value={String(stats.thisWeek)} />
						<Stat
							className="col-span-2 sm:col-span-1"
							label="Most linked site"
							value={stats.topHost ?? "—"}
							hint={stats.last ? `Last link ${timeAgo(stats.last)}` : undefined}
						/>
					</dl>
				)}

				<LinksTable links={links} loading={loading} highlight={highlight} />
			</main>
		</div>
	);
}

function Stat({
	label,
	value,
	hint,
	className,
}: {
	label: string;
	value: string;
	hint?: string;
	className?: string;
}) {
	return (
		<div className={cn("surface rounded-[20px] bg-card px-5 py-4", className)}>
			<dt className="text-[13px] text-muted-foreground">{label}</dt>
			<dd className="mt-1 truncate font-display font-semibold text-[26px] tabular-nums tracking-tight">
				{value}
			</dd>
			{hint && <dd className="text-[13px] text-muted-foreground">{hint}</dd>}
		</div>
	);
}

function QuickCreate({ onCreated }: { onCreated: (slug: string) => void }) {
	const [url, setUrl] = useState("");
	const [alias, setAlias] = useState("");
	const [showAlias, setShowAlias] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);

	const normalized = normalizeUrl(url);
	const aliasErr = aliasProblem(alias.trim());

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError(null);
		if (!normalized) {
			setError(
				url
					? "That doesn't look like a link. Try example.com/page."
					: "Paste a link first.",
			);
			inputRef.current?.focus();
			return;
		}
		if (showAlias && alias && aliasErr) {
			setError(aliasErr);
			return;
		}
		setBusy(true);
		try {
			const res = await orpc.createUrl({
				originalUrl: normalized,
				slug: showAlias && alias ? alias.trim() : undefined,
			});
			const slug = res.url?.shortUrl;
			if (!slug) throw new Error("Server didn't return a short link.");
			const copied = await copyText(shortLink(slug));
			toast.success(
				copied
					? `${prettyShortLink(slug)} copied to clipboard`
					: `${prettyShortLink(slug)} is ready`,
				{
					action: copied
						? undefined
						: { label: "Copy", onClick: () => copyText(shortLink(slug)) },
				},
			);
			setUrl("");
			setAlias("");
			onCreated(slug);
			inputRef.current?.focus();
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="relative">
			<form onSubmit={submit} noValidate>
				<label htmlFor="quick-url" className="sr-only">
					Long link
				</label>
				<div
					className={cn(
						"surface-raised flex h-16 items-center gap-2 rounded-[24px] bg-card ps-5 pe-2 transition-[box-shadow] focus-within:ring-4",
						error && !normalized
							? "ring-2 ring-destructive/40 focus-within:ring-destructive/25"
							: "focus-within:ring-brand/25",
					)}
				>
					<Link2
						size={20}
						strokeWidth={1.5}
						absoluteStrokeWidth
						className="hidden shrink-0 text-muted-foreground sm:block"
					/>
					<input
						ref={inputRef}
						id="quick-url"
						type="text"
						inputMode="url"
						autoCapitalize="off"
						autoCorrect="off"
						spellCheck={false}
						value={url}
						onChange={(e) => {
							setUrl(e.target.value);
							setError(null);
						}}
						placeholder="Paste a long link…"
						className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/70"
					/>
					<button
						type="button"
						onClick={() => setShowAlias((s) => !s)}
						aria-expanded={showAlias}
						aria-label="Custom ending"
						title="Custom ending"
						className={cn(
							"flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent",
							showAlias
								? "bg-brand-soft text-brand-foreground"
								: "text-muted-foreground",
						)}
					>
						<Sparkles size={16} strokeWidth={1.5} absoluteStrokeWidth />
					</button>
					<button
						type="submit"
						disabled={busy}
						className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-[16px] bg-brand ps-5 pe-4 font-display font-semibold text-[16px] text-brand-foreground outline-none transition-[background-color,transform] hover:bg-brand-strong focus-visible:ring-4 focus-visible:ring-brand/30 active:scale-[0.98] disabled:opacity-70"
					>
						{busy ? (
							<Loader2
								size={18}
								strokeWidth={2.5}
								absoluteStrokeWidth
								className="animate-spin"
							/>
						) : (
							<>
								Shorten
								<ArrowRight
									size={18}
									strokeWidth={2.5}
									absoluteStrokeWidth
									className="hidden sm:block"
								/>
							</>
						)}
					</button>
				</div>
				<AnimatePresence initial={false}>
					{showAlias && (
						<motion.div
							initial={{ height: 0, opacity: 0 }}
							animate={{ height: "auto", opacity: 1 }}
							exit={{ height: 0, opacity: 0 }}
							transition={{ duration: 0.2 }}
							className="overflow-hidden"
						>
							<div className="pt-2">
								<div className="flex h-12 items-center rounded-[16px] border border-input bg-card ps-4 pe-2 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/20">
									<span className="shrink-0 text-[15px] text-muted-foreground">
										{prettyShortLink("")}
									</span>
									<label htmlFor="quick-alias" className="sr-only">
										Custom alias
									</label>
									<input
										id="quick-alias"
										value={alias}
										onChange={(e) =>
											setAlias(e.target.value.replace(/\s/g, "-"))
										}
										placeholder="your-alias"
										maxLength={50}
										autoCapitalize="off"
										spellCheck={false}
										className="h-full min-w-0 flex-1 bg-transparent font-medium text-[15px] outline-none placeholder:font-normal placeholder:text-muted-foreground/60"
									/>
								</div>
							</div>
						</motion.div>
					)}
				</AnimatePresence>
			</form>
			<AnimatePresence>
				{error && (
					<motion.div
						initial={{ opacity: 0, y: -4 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0 }}
						className="mt-3 flex items-center gap-2"
					>
						<Mascot mood="confused" className="w-10 shrink-0" />
						<SpeechBubble messageKey={error}>{error}</SpeechBubble>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
