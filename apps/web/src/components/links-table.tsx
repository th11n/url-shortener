"use client";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@url-shortener/ui/components/dropdown-menu";
import { AnimatePresence, motion } from "framer-motion";
import {
	BarChart3,
	Check,
	Copy,
	ExternalLink,
	MoreHorizontal,
	Search,
	X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Mascot } from "@/components/mascot";
import {
	copyText,
	hostOf,
	prettyDestination,
	prettyShortLink,
	shortLink,
	timeAgo,
} from "@/lib/links";
import { cn } from "@/lib/utils";

export type LinkItem = {
	id: string;
	shortUrl: string;
	destinationUrl: string;
	createdAt: string;
};

const AVATAR_TINTS = [
	"bg-brand-soft",
	"bg-mint/70",
	"bg-lilac/70",
	"bg-sun/60",
];

function tintFor(s: string) {
	let h = 0;
	for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
	return AVATAR_TINTS[h % AVATAR_TINTS.length];
}

export default function LinksTable({
	links,
	loading,
	highlight,
}: {
	links: LinkItem[];
	loading: boolean;
	highlight?: string | null;
}) {
	const [q, setQ] = useState("");
	const [copied, setCopied] = useState<string | null>(null);

	const filtered = useMemo(() => {
		const query = q.trim().toLowerCase();
		if (!query) return links;
		return links.filter(
			(l) =>
				l.shortUrl.toLowerCase().includes(query) ||
				l.destinationUrl.toLowerCase().includes(query),
		);
	}, [q, links]);

	const onCopy = async (slug: string) => {
		if (await copyText(shortLink(slug))) {
			setCopied(slug);
			setTimeout(() => setCopied((c) => (c === slug ? null : c)), 1800);
		}
	};

	return (
		<section aria-labelledby="links-title">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h2
					id="links-title"
					className="font-display font-semibold text-[22px] tracking-tight"
				>
					Your links{" "}
					{!loading && (
						<span className="font-normal text-muted-foreground tabular-nums">
							{links.length}
						</span>
					)}
				</h2>
				{links.length > 0 && (
					<div className="flex h-11 w-full items-center gap-2 rounded-[14px] border border-input bg-card ps-3.5 pe-1.5 transition-[border-color,box-shadow] focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/20 sm:w-72">
						<Search
							size={16}
							strokeWidth={1.5}
							absoluteStrokeWidth
							className="shrink-0 text-muted-foreground"
						/>
						<label htmlFor="link-search" className="sr-only">
							Search links
						</label>
						<input
							id="link-search"
							value={q}
							onChange={(e) => setQ(e.target.value)}
							placeholder="Search links"
							className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/70"
						/>
						{q && (
							<button
								type="button"
								onClick={() => setQ("")}
								aria-label="Clear search"
								className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
							>
								<X size={14} strokeWidth={1.5} absoluteStrokeWidth />
							</button>
						)}
					</div>
				)}
			</div>

			<div className="surface mt-4 overflow-hidden rounded-[24px] bg-card">
				{loading ? (
					<ul aria-busy className="divide-y divide-border">
						{[0, 1, 2].map((i) => (
							<li key={i} className="flex items-center gap-4 px-4 py-4 sm:px-5">
								<div className="size-11 animate-pulse rounded-[14px] bg-muted" />
								<div className="flex-1 space-y-2">
									<div className="h-4 w-40 animate-pulse rounded-full bg-muted" />
									<div className="h-3 w-64 max-w-full animate-pulse rounded-full bg-muted" />
								</div>
							</li>
						))}
					</ul>
				) : links.length === 0 ? (
					<div className="flex flex-col items-center px-6 py-14 text-center">
						<Mascot mood="curious" className="w-24" />
						<p className="mt-4 font-display font-semibold text-[20px] tracking-tight">
							No links yet
						</p>
						<p className="mt-1 max-w-xs text-[15px] text-muted-foreground">
							Paste a long link in the box above and I'll squish your very first
							one.
						</p>
					</div>
				) : filtered.length === 0 ? (
					<div className="flex flex-col items-center px-6 py-14 text-center">
						<Mascot mood="confused" className="w-20" />
						<p className="mt-4 font-medium text-[16px]">
							Nothing matches “{q}”
						</p>
						<button
							type="button"
							onClick={() => setQ("")}
							className="mt-2 text-[14px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
						>
							Clear search
						</button>
					</div>
				) : (
					<ul className="divide-y divide-border">
						<AnimatePresence initial={false}>
							{filtered.map((l) => {
								const host = hostOf(l.destinationUrl);
								const stats = `/${l.shortUrl}/stats` as Route;
								const isCopied = copied === l.shortUrl;
								return (
									<motion.li
										key={l.id}
										layout
										initial={{
											opacity: 0,
											backgroundColor: "oklch(0.93 0.05 50 / 0.8)",
										}}
										animate={{
											opacity: 1,
											backgroundColor:
												highlight === l.shortUrl
													? "oklch(0.93 0.05 50 / 0)"
													: "oklch(1 0 0 / 0)",
										}}
										transition={{ duration: 1.2 }}
										className="group flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-5 sm:py-4"
									>
										<span
											aria-hidden
											className={cn(
												"flex size-11 shrink-0 items-center justify-center rounded-[14px] font-display font-semibold text-[17px] uppercase",
												tintFor(host),
											)}
										>
											{host.charAt(0)}
										</span>

										<div className="min-w-0 flex-1">
											<div className="flex min-w-0 items-center gap-2">
												<Link
													href={stats}
													className="truncate font-semibold text-[15px] hover:underline sm:text-[16px]"
												>
													{prettyShortLink(l.shortUrl)}
												</Link>
											</div>
											<p className="truncate text-[13px] text-muted-foreground sm:text-[14px]">
												{prettyDestination(l.destinationUrl)}
												<span className="hidden sm:inline">
													{" "}
													· {timeAgo(l.createdAt)}
												</span>
											</p>
										</div>

										<button
											type="button"
											onClick={() => onCopy(l.shortUrl)}
											aria-label={
												isCopied
													? "Copied"
													: `Copy ${prettyShortLink(l.shortUrl)}`
											}
											className={cn(
												"flex h-9 shrink-0 items-center gap-1.5 rounded-full ps-3 pe-3.5 font-medium text-[13px] transition-colors",
												isCopied
													? "bg-mint text-mint-foreground"
													: "bg-muted hover:bg-accent",
											)}
										>
											{isCopied ? (
												<Check size={15} strokeWidth={2} absoluteStrokeWidth />
											) : (
												<Copy size={15} strokeWidth={2} absoluteStrokeWidth />
											)}
											<span className="hidden sm:inline">
												{isCopied ? "Copied" : "Copy"}
											</span>
										</button>

										<Link
											href={stats}
											className="hidden h-9 shrink-0 items-center gap-1.5 rounded-full ps-3 pe-3.5 font-medium text-[13px] transition-colors hover:bg-accent md:flex"
										>
											<BarChart3
												size={15}
												strokeWidth={2}
												absoluteStrokeWidth
											/>
											Stats
										</Link>

										<DropdownMenu>
											<DropdownMenuTrigger
												aria-label="More actions"
												className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
											>
												<MoreHorizontal
													size={18}
													strokeWidth={1.5}
													absoluteStrokeWidth
												/>
											</DropdownMenuTrigger>
											<DropdownMenuContent
												align="end"
												className="w-52 overscroll-contain rounded-2xl p-1.5"
											>
												<DropdownMenuItem
													className="cursor-pointer rounded-xl px-2.5 py-2"
													onClick={() => onCopy(l.shortUrl)}
												>
													<Copy
														size={16}
														strokeWidth={1.5}
														absoluteStrokeWidth
													/>
													Copy short link
												</DropdownMenuItem>
												<DropdownMenuItem
													asChild
													className="cursor-pointer rounded-xl px-2.5 py-2"
												>
													<Link href={stats}>
														<BarChart3
															size={16}
															strokeWidth={1.5}
															absoluteStrokeWidth
														/>
														View stats
													</Link>
												</DropdownMenuItem>
												<DropdownMenuItem
													asChild
													className="cursor-pointer rounded-xl px-2.5 py-2"
												>
													<a
														href={l.destinationUrl}
														target="_blank"
														rel="noreferrer"
													>
														<ExternalLink
															size={16}
															strokeWidth={1.5}
															absoluteStrokeWidth
														/>
														Open destination
													</a>
												</DropdownMenuItem>
											</DropdownMenuContent>
										</DropdownMenu>
									</motion.li>
								);
							})}
						</AnimatePresence>
					</ul>
				)}
			</div>
		</section>
	);
}
