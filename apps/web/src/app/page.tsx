"use client";

import { ArrowRight, Check, Copy, Heart, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Header from "@/components/header";
import HowItWorks from "@/components/how-it-works";
import { Mascot } from "@/components/mascot";
import Shortener from "@/components/shortener";
import {
	CLAIM_WINDOW_DAYS,
	clearRecent,
	copyText,
	prettyDestination,
	prettyShortLink,
	type RecentLink,
	readRecent,
	shortLink,
	timeAgo,
} from "@/lib/links";
import { cn } from "@/lib/utils";

/** Set to your site to turn the footer name into a link. */
const AUTHOR_URL = "https://dominikkrakowiak.com";

const FEATURES: { title: string; hint?: string; guest: boolean }[] = [
	{ title: "Shorten any link", hint: "Instantly, no sign-up", guest: true },
	{ title: "Copy & share in one tap", guest: true },
	{ title: "Recent links on this device", guest: true },
	{
		title: "Choose your own ending",
		hint: "e.g. /launch or /summer-sale",
		guest: false,
	},
	{
		title: "All your links in one place",
		hint: "Searchable, on any device",
		guest: false,
	},
	{
		title: "Live click stats",
		hint: "Countries, devices, browsers",
		guest: false,
	},
	{
		title: "Keep links made before signing up",
		hint: `Within ${CLAIM_WINDOW_DAYS} days, on the same device`,
		guest: false,
	},
];

export default function Home() {
	const [recent, setRecent] = useState<RecentLink[]>([]);

	useEffect(() => setRecent(readRecent()), []);

	return (
		<div className="min-h-dvh overflow-x-clip">
			<Header />

			<main>
				<section className="relative px-4 pt-12 pb-16 sm:px-6 sm:pt-20 sm:pb-20">
					<div className="mx-auto max-w-2xl text-center">
						<h1 className="text-balance font-display font-semibold text-[40px] leading-[1.05] tracking-tight sm:text-[60px]">
							Long links, <span className="text-brand-strong">made tiny.</span>
						</h1>
						<p className="mx-auto mt-4 max-w-lg text-pretty text-[17px] text-muted-foreground leading-relaxed sm:text-[18px]">
							Paste a link, get a short one you can share anywhere. No account
							needed.
						</p>
					</div>

					<div className="mx-auto mt-4 max-w-xl">
						<Shortener onCreated={() => setRecent(readRecent())} />
						{recent.length > 0 && (
							<RecentList
								links={recent}
								onClear={() => {
									clearRecent();
									setRecent([]);
								}}
							/>
						)}
					</div>
				</section>

				<section aria-labelledby="how" className="px-4 pb-24 sm:px-6">
					<div className="mx-auto max-w-2xl">
						<h2
							id="how"
							className="font-display font-semibold text-[28px] tracking-tight sm:text-center sm:text-[32px]"
						>
							How it works
						</h2>
						<p className="mt-2 text-[16px] text-muted-foreground sm:text-center">
							Three steps, about five seconds.
						</p>
						<HowItWorks />
					</div>
				</section>

				<section aria-labelledby="plans" className="px-4 pb-16 sm:px-6">
					<div className="mx-auto max-w-2xl">
						<h2
							id="plans"
							className="font-display font-semibold text-[28px] tracking-tight sm:text-center sm:text-[32px]"
						>
							Free to try. Better with an account.
						</h2>
						<p className="mt-2 text-[16px] text-muted-foreground sm:text-center">
							Shortening works right away. A free account unlocks the rest.
						</p>
						<Comparison />
					</div>
				</section>
			</main>

			<footer className="border-border border-t px-4 py-4 sm:px-6">
				<div className="mx-auto flex max-w-4xl justify-center text-[13px] text-muted-foreground">
					<p>
						Made with{" "}
						<Heart
							size={14}
							strokeWidth={2}
							absoluteStrokeWidth
							aria-label="love"
							className="-mt-0.5 inline fill-brand text-brand"
						/>{" "}
						by{" "}
						{AUTHOR_URL ? (
							<a
								href={AUTHOR_URL}
								target="_blank"
								rel="noreferrer"
								className="font-medium text-foreground underline-offset-4 hover:underline"
							>
								Dominik Krakowiak
							</a>
						) : (
							<span className="font-medium text-foreground">
								Dominik Krakowiak
							</span>
						)}
					</p>
				</div>
			</footer>
		</div>
	);
}

function RecentList({
	links,
	onClear,
}: {
	links: RecentLink[];
	onClear: () => void;
}) {
	const [copied, setCopied] = useState<string | null>(null);

	return (
		<div className="mt-8">
			<div className="flex items-center justify-between px-1">
				<h2 className="font-medium text-[14px] text-muted-foreground">
					Recently shortened on this device
				</h2>
				<button
					type="button"
					onClick={onClear}
					className="rounded-full px-2.5 py-1 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
				>
					Clear
				</button>
			</div>
			<ul className="surface mt-2 divide-y divide-border overflow-hidden rounded-[20px] bg-card">
				{links.map((l) => (
					<li key={l.slug} className="flex items-center gap-3 py-3 ps-4 pe-2">
						<div className="min-w-0 flex-1">
							<a
								href={shortLink(l.slug)}
								target="_blank"
								rel="noreferrer"
								className="block truncate font-medium text-[15px] hover:underline"
							>
								{prettyShortLink(l.slug)}
							</a>
							<p className="truncate text-[13px] text-muted-foreground">
								{prettyDestination(l.destination)} · {timeAgo(l.createdAt)}
							</p>
						</div>
						<button
							type="button"
							onClick={async () => {
								if (await copyText(shortLink(l.slug))) {
									setCopied(l.slug);
									setTimeout(
										() => setCopied((c) => (c === l.slug ? null : c)),
										1800,
									);
								}
							}}
							className="flex h-9 shrink-0 items-center gap-1.5 rounded-full ps-3 pe-3.5 font-medium text-[13px] transition-colors hover:bg-accent"
						>
							{copied === l.slug ? (
								<Check
									size={15}
									strokeWidth={2}
									absoluteStrokeWidth
									className="text-mint-foreground"
								/>
							) : (
								<Copy size={15} strokeWidth={2} absoluteStrokeWidth />
							)}
							{copied === l.slug ? "Copied" : "Copy"}
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}

function Comparison() {
	const cols = "grid grid-cols-[1fr_72px_88px] sm:grid-cols-[1fr_120px_140px]";
	return (
		<>
			<div className="surface mt-10 overflow-hidden rounded-[28px] bg-card">
				<div className={cn(cols, "items-end")}>
					<div className="px-5 pt-6 pb-4 sm:px-6">
						<span className="sr-only">Feature</span>
					</div>
					<div className="px-1 pt-6 pb-4 text-center font-medium text-[13px] text-muted-foreground sm:text-[14px]">
						No account
					</div>
					<div className="flex flex-col items-center gap-1 bg-brand-soft/70 px-1 pt-4 pb-4 text-center">
						<Mascot mood="smile" className="w-10" />
						<span className="font-display font-semibold text-[13px] text-brand-foreground sm:text-[15px]">
							Free account
						</span>
					</div>
				</div>

				<ul>
					{FEATURES.map((f) => (
						<li
							key={f.title}
							className={cn(cols, "items-stretch border-border border-t")}
						>
							<div className="px-5 py-3.5 sm:px-6">
								<p className="font-medium text-[15px] leading-snug">
									{f.title}
								</p>
								{f.hint && (
									<p className="mt-0.5 text-[13px] text-muted-foreground leading-snug">
										{f.hint}
									</p>
								)}
							</div>
							<div className="flex items-center justify-center">
								{f.guest ? (
									<Check
										size={18}
										strokeWidth={2}
										absoluteStrokeWidth
										className="text-mint-foreground"
										aria-label="Included"
									/>
								) : (
									<Minus
										size={16}
										strokeWidth={1.5}
										absoluteStrokeWidth
										className="text-muted-foreground/50"
										aria-label="Not included"
									/>
								)}
							</div>
							<div className="flex items-center justify-center bg-brand-soft/70">
								<Check
									size={18}
									strokeWidth={2.5}
									absoluteStrokeWidth
									className="text-brand-foreground"
									aria-label="Included"
								/>
							</div>
						</li>
					))}
				</ul>
			</div>
			<div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-4">
				<p className="text-[14px] text-muted-foreground">
					Both are free. No card, no catch.
				</p>
				<Link
					href={{ pathname: "/login", query: { mode: "signup" } }}
					className="flex h-11 items-center gap-2 rounded-full bg-primary ps-5 pe-[18px] font-display font-semibold text-[15px] text-primary-foreground transition-colors hover:bg-primary/90"
				>
					Create free account
					<ArrowRight size={16} strokeWidth={2.5} absoluteStrokeWidth />
				</Link>
			</div>
		</>
	);
}
