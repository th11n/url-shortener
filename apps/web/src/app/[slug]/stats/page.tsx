"use client";

import { motion } from "framer-motion";
import { ArrowLeft, Check, Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import {
	Area,
	AreaChart,
	CartesianGrid,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import Header from "@/components/header";
import Loader from "@/components/loader";
import { Mascot, SpeechBubble } from "@/components/mascot";
import {
	copyText,
	errorMessage,
	prettyDestination,
	prettyShortLink,
	shortLink,
	timeAgo,
} from "@/lib/links";
import { analyticsOrpc } from "@/lib/orpc-client";

type Analytics = {
	link: {
		shortUrl: string;
		destinationUrl: string;
		createdAt: string | number | Date;
	};
	metrics: { totalClicks: number; uniqueVisitors: number; avgHourly?: number };
	timeseries: Array<{ day: string; clicks: number; visitors: number }>;
	topCountries: Array<{ country: string | null; count: number }>;
	devices: Array<{ device: string | null; count: number }>;
	browsers: Array<{ browser: string | null; count: number }>;
};

const CLICKS = "var(--chart-1)";
const VISITORS = "var(--chart-2)";

export default function LinkStatsPage({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = use(params);
	const [data, setData] = useState<Analytics | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);

	const load = useCallback(async () => {
		try {
			const res = await analyticsOrpc.getLinkAnalytics({ id: slug, days: 30 });
			setData(res as unknown as Analytics);
			setError(null);
		} catch (err) {
			setError(
				errorMessage(
					err,
					"I couldn't load stats for this link. You might need to log in.",
				),
			);
		} finally {
			setLoading(false);
		}
	}, [slug]);

	useEffect(() => {
		load();
		const controller = new AbortController();
		(async () => {
			try {
				const gen = await analyticsOrpc.onLinkAnalytics(
					{ id: slug },
					{ signal: controller.signal },
				);
				for await (const evt of gen as AsyncIterable<{ type?: string }>) {
					if (evt?.type === "subscription_ready" || evt?.type === "heartbeat")
						continue;
					load();
				}
			} catch {}
		})();
		return () => controller.abort();
	}, [slug, load]);

	if (loading) return <Loader fullScreen label="Counting clicks…" />;

	if (error || !data) {
		return (
			<div className="min-h-dvh">
				<Header />
				<main className="flex flex-col items-center px-4 pt-16 text-center">
					<SpeechBubble messageKey="err" tail="bottom" className="max-w-sm">
						{error ?? "I couldn't find this link."}
					</SpeechBubble>
					<Mascot mood="sad" className="mt-3 w-28" />
					<Link
						href="/dashboard"
						className="mt-6 flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm hover:bg-primary/90"
					>
						Back to my links
					</Link>
				</main>
			</div>
		);
	}

	const { link, metrics, timeseries, topCountries, devices, browsers } = data;
	const total = Number(metrics.totalClicks || 0);
	const noClicks = total === 0;

	return (
		<div className="min-h-dvh">
			<Header />
			<main className="mx-auto max-w-5xl space-y-6 px-4 pt-6 pb-20 sm:px-6 sm:pt-8">
				<Link
					href="/dashboard"
					className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-full ps-2 pe-3 font-medium text-[14px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
				>
					<ArrowLeft size={16} strokeWidth={2} absoluteStrokeWidth />
					My links
				</Link>

				<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
					<div className="min-w-0">
						<h1 className="truncate font-display font-semibold text-[30px] tracking-tight sm:text-[36px]">
							{prettyShortLink(link.shortUrl)}
						</h1>
						<p className="truncate text-[15px] text-muted-foreground">
							Goes to {prettyDestination(link.destinationUrl)} · created{" "}
							{timeAgo(link.createdAt)}
						</p>
					</div>
					<div className="flex shrink-0 gap-2">
						<button
							type="button"
							onClick={async () => {
								if (await copyText(shortLink(link.shortUrl))) {
									setCopied(true);
									setTimeout(() => setCopied(false), 1800);
								}
							}}
							className="flex h-11 items-center gap-2 rounded-full bg-brand ps-4 pe-[18px] font-display font-semibold text-[15px] text-brand-foreground transition-colors hover:bg-brand-strong"
						>
							{copied ? (
								<Check size={16} strokeWidth={2.5} absoluteStrokeWidth />
							) : (
								<Copy size={16} strokeWidth={2.5} absoluteStrokeWidth />
							)}
							{copied ? "Copied!" : "Copy link"}
						</button>
						<a
							href={link.destinationUrl}
							target="_blank"
							rel="noreferrer"
							className="surface surface-hover flex h-11 items-center gap-2 rounded-full bg-card ps-4 pe-[18px] font-medium text-[15px]"
						>
							Open
							<ExternalLink size={16} strokeWidth={2} absoluteStrokeWidth />
						</a>
					</div>
				</div>

				<dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<Tile
						label="Clicks · last 30 days"
						value={total.toLocaleString()}
						dot={CLICKS}
					/>
					<Tile
						label="Unique visitors"
						value={Number(metrics.uniqueVisitors || 0).toLocaleString()}
						dot={VISITORS}
					/>
					<Tile label="Average per day" value={(total / 30).toFixed(1)} />
				</dl>

				{noClicks ? (
					<div className="surface flex flex-col items-center gap-4 rounded-[24px] bg-card px-6 py-12 text-center sm:flex-row sm:text-left">
						<Mascot mood="curious" className="w-24 shrink-0" />
						<div>
							<p className="font-display font-semibold text-[20px] tracking-tight">
								No clicks yet
							</p>
							<p className="mt-1 max-w-md text-[15px] text-muted-foreground">
								Share your link and I'll count every click right here, live.
								This page updates on its own.
							</p>
						</div>
					</div>
				) : (
					<>
						<section className="surface rounded-[24px] bg-card p-5 sm:p-6">
							<div className="flex flex-wrap items-center justify-between gap-3">
								<h2 className="font-display font-semibold text-[18px] tracking-tight">
									Clicks over time
								</h2>
								<div className="flex items-center gap-4 text-[13px] text-muted-foreground">
									<Legend color={CLICKS} label="Clicks" />
									<Legend color={VISITORS} label="Visitors" />
								</div>
							</div>
							<div className="mt-4 h-[260px] w-full sm:h-[320px]">
								<ResponsiveContainer width="100%" height="100%">
									<AreaChart
										data={timeseries}
										margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
									>
										<defs>
											<linearGradient
												id="fillClicks"
												x1="0"
												y1="0"
												x2="0"
												y2="1"
											>
												<stop
													offset="0%"
													stopColor={CLICKS}
													stopOpacity={0.3}
												/>
												<stop
													offset="100%"
													stopColor={CLICKS}
													stopOpacity={0}
												/>
											</linearGradient>
										</defs>
										<CartesianGrid vertical={false} stroke="var(--border)" />
										<XAxis
											dataKey="day"
											axisLine={false}
											tickLine={false}
											minTickGap={28}
											tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
											tickFormatter={(d) =>
												new Date(d).toLocaleDateString(undefined, {
													day: "numeric",
													month: "short",
												})
											}
										/>
										<YAxis
											axisLine={false}
											tickLine={false}
											allowDecimals={false}
											tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
										/>
										<Tooltip
											cursor={{ stroke: "var(--border)" }}
											contentStyle={{
												background: "var(--card)",
												border: "1px solid transparent",
												borderRadius: 14,
												boxShadow: "var(--shadow-raised)",
												padding: "10px 14px",
												fontSize: 13,
											}}
											labelFormatter={(d) =>
												new Date(d).toLocaleDateString(undefined, {
													dateStyle: "medium",
												})
											}
										/>
										<Area
											type="monotone"
											name="Clicks"
											dataKey="clicks"
											stroke={CLICKS}
											strokeWidth={2.5}
											fill="url(#fillClicks)"
										/>
										<Area
											type="monotone"
											name="Visitors"
											dataKey="visitors"
											stroke={VISITORS}
											strokeWidth={2}
											fill="transparent"
										/>
									</AreaChart>
								</ResponsiveContainer>
							</div>
						</section>

						<div className="grid gap-3 md:grid-cols-3">
							<Breakdown
								title="Countries"
								rows={topCountries.map((c) => ({
									label: c.country || "Unknown",
									count: c.count,
								}))}
								total={total}
								color="var(--chart-1)"
							/>
							<Breakdown
								title="Devices"
								rows={devices.map((d) => ({
									label: d.device || "Unknown",
									count: d.count,
								}))}
								total={total}
								color="var(--chart-2)"
								capitalize
							/>
							<Breakdown
								title="Browsers"
								rows={browsers.map((b) => ({
									label: b.browser || "Unknown",
									count: b.count,
								}))}
								total={total}
								color="var(--chart-3)"
							/>
						</div>
					</>
				)}
			</main>
		</div>
	);
}

function Tile({
	label,
	value,
	dot,
}: {
	label: string;
	value: string;
	dot?: string;
}) {
	return (
		<div className="surface rounded-[20px] bg-card px-5 py-4">
			<dt className="flex items-center gap-2 text-[13px] text-muted-foreground">
				{dot && (
					<span className="size-2 rounded-full" style={{ background: dot }} />
				)}
				{label}
			</dt>
			<dd className="mt-1 font-display font-semibold text-[30px] tabular-nums tracking-tight">
				{value}
			</dd>
		</div>
	);
}

function Legend({ color, label }: { color: string; label: string }) {
	return (
		<span className="flex items-center gap-1.5">
			<span className="h-2 w-3 rounded-full" style={{ background: color }} />
			{label}
		</span>
	);
}

function Breakdown({
	title,
	rows,
	total,
	color,
	capitalize,
}: {
	title: string;
	rows: { label: string; count: number }[];
	total: number;
	color: string;
	capitalize?: boolean;
}) {
	return (
		<section className="surface rounded-[24px] bg-card p-5">
			<h2 className="font-display font-semibold text-[17px] tracking-tight">
				{title}
			</h2>
			{rows.length === 0 ? (
				<p className="mt-4 text-[14px] text-muted-foreground">No data yet.</p>
			) : (
				<ul className="mt-4 space-y-3">
					{rows.slice(0, 6).map((r) => {
						const pct = Math.round((r.count / Math.max(total, 1)) * 100);
						return (
							<li key={r.label}>
								<div className="flex items-baseline justify-between gap-3 text-[14px]">
									<span
										className={capitalize ? "truncate capitalize" : "truncate"}
									>
										{r.label}
									</span>
									<span className="shrink-0 text-muted-foreground tabular-nums">
										{r.count.toLocaleString()} · {pct}%
									</span>
								</div>
								<div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
									<motion.div
										initial={{ width: 0 }}
										animate={{ width: `${pct}%` }}
										transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
										className="h-full rounded-full"
										style={{ background: color }}
									/>
								</div>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}
