"use client";

import confetti from "canvas-confetti";
import {
	AnimatePresence,
	motion,
	useAnimationControls,
	useReducedMotion,
} from "framer-motion";
import {
	ArrowRight,
	Check,
	Copy,
	ExternalLink,
	Link2,
	Loader2,
	Lock,
	RotateCcw,
	X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	type Gaze,
	Mascot,
	type MascotMood,
	SpeechBubble,
	useMascotSync,
} from "@/components/mascot";
import { authClient } from "@/lib/auth-client";
import {
	aliasProblem,
	CLAIM_WINDOW_DAYS,
	copyText,
	errorMessage,
	normalizeUrl,
	prettyDestination,
	prettyShortLink,
	pushRecent,
	RANDOM_SLUG_LENGTH,
	type RecentLink,
	shortLink,
} from "@/lib/links";
import { orpc } from "@/lib/orpc-client";
import { cn } from "@/lib/utils";

type Phase = "edit" | "loading" | "done";
type Focus = "url" | "alias" | null;

const POKE_LINES = [
	"Hey, that tickles!",
	"I'm Snip. I eat long links for breakfast.",
	"Fun fact: I'm 100% squishy.",
	"Boop! Okay, back to work.",
	"Psst… you can press ⌘V / Ctrl+V anywhere on the page.",
];

export default function Shortener({
	onCreated,
}: {
	onCreated?: (l: RecentLink) => void;
}) {
	const { data: session } = authClient.useSession();
	const reduce = useReducedMotion();

	const [phase, setPhase] = useState<Phase>("edit");
	const [url, setUrl] = useState("");
	const [alias, setAlias] = useState("");
	const [showAlias, setShowAlias] = useState(false);
	const [focus, setFocus] = useState<Focus>(null);
	const [touched, setTouched] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [shake, setShake] = useState(0);
	const [result, setResult] = useState<{
		slug: string;
		destination: string;
		before: number;
	} | null>(null);
	const [copied, setCopied] = useState(false);
	const [poke, setPoke] = useState<string | null>(null);
	const [waving, setWaving] = useState(true);

	const inputRef = useRef<HTMLInputElement>(null);
	const copyRef = useRef<HTMLButtonElement>(null);
	const mascotRef = useRef<HTMLDivElement>(null);

	const normalized = useMemo(() => normalizeUrl(url), [url]);
	const aliasErr = aliasProblem(alias.trim());
	const isAnon = !session?.user;
	const predictedLength = prettyShortLink(
		alias.trim() && !aliasErr && !isAnon
			? alias.trim()
			: "x".repeat(RANDOM_SLUG_LENGTH),
	).length;
	const showUrlProblem =
		!!url.trim() && !normalized && (touched || url.trim().length > 10);

	/* ---------- Snip's brain ---------- */
	const { mood, message, gaze } = useMemo((): {
		mood: MascotMood;
		message: React.ReactNode;
		gaze: Gaze | null;
	} => {
		if (poke) return { mood: "happy", message: poke, gaze: null };
		if (phase === "loading")
			return {
				mood: "thinking",
				message: "Squishing it down…",
				gaze: { x: -0.5, y: -0.7 },
			};
		if (phase === "done")
			return {
				mood: "excited",
				message: session?.user ? (
					<>
						Ta-da! It's tiny now. I've saved it to <b>My links</b> too.
					</>
				) : (
					<>
						Ta-da! Hit <b>Copy</b> and share it anywhere. Want stats? Sign up
						within {CLAIM_WINDOW_DAYS} days and I'll move it into your account.
					</>
				),
				gaze: null,
			};
		if (error) return { mood: "sad", message: error, gaze: { x: 0.2, y: 0.8 } };
		if (showAlias && isAnon)
			return {
				mood: "curious",
				message: (
					<>
						Custom endings are a <b>free account</b> perk. Sign up and pick
						something like <b>summer-sale</b>.
					</>
				),
				gaze: { x: 0.4, y: 0.9 },
			};
		if (focus === "alias")
			return {
				mood: "curious",
				message: aliasErr ? (
					<>Almost! {aliasErr}</>
				) : (
					<>
						Pick a name people will remember, like <b>summer-sale</b>.
					</>
				),
				gaze: { x: 0.5, y: 0.9 },
			};
		const typingGaze = {
			x: -0.55 + (Math.min(url.length, 48) / 48) * 1.25,
			y: 0.95,
		};
		if (showUrlProblem)
			return {
				mood: "confused",
				message: (
					<>
						Hmm, that doesn't look like a link yet. Something like{" "}
						<b>example.com/page</b> works.
					</>
				),
				gaze: focus ? typingGaze : null,
			};
		if (normalized)
			return {
				mood: "smile",
				message: (
					<>
						{url.trim().length > predictedLength ? (
							<>
								Ooh, <b>{url.trim().length} characters</b>! I'll squish it to
								about <b>{predictedLength}</b>. Press <b>Shorten</b> or Enter.
							</>
						) : (
							<>
								That one's already pretty short, but I'll still make you a neat
								link. Press <b>Shorten</b>.
							</>
						)}
					</>
				),
				gaze: focus ? typingGaze : null,
			};
		if (focus === "url")
			return {
				mood: "curious",
				message: (
					<>
						Paste your long link right here. <Kbd>⌘V</Kbd> / <Kbd>Ctrl V</Kbd>{" "}
						does the trick.
					</>
				),
				gaze: typingGaze,
			};
		return {
			mood: "idle",
			message: (
				<>
					Hi, I'm Snip! Drop a long link in the box below and I'll make it tiny.
				</>
			),
			gaze: null,
		};
	}, [
		poke,
		phase,
		session?.user,
		error,
		focus,
		aliasErr,
		url.length,
		showUrlProblem,
		normalized,
		url,
		predictedLength,
		showAlias,
		isAnon,
	]);

	const sync = useMascotSync(mascotRef, gaze);
	const cardControls = useAnimationControls();

	useEffect(() => {
		if (shake)
			cardControls.start({
				x: [0, -8, 7, -4, 3, 0],
				transition: { duration: 0.4 },
			});
	}, [shake, cardControls]);

	useEffect(() => {
		const t = setTimeout(() => setWaving(false), 1600);
		return () => clearTimeout(t);
	}, []);

	// Paste anywhere on the page fills the box.
	useEffect(() => {
		const onPaste = (e: ClipboardEvent) => {
			const el = document.activeElement;
			if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
				return;
			if (phase !== "edit") return;
			const text = e.clipboardData?.getData("text")?.trim();
			if (!text) return;
			e.preventDefault();
			setUrl(text);
			setError(null);
			inputRef.current?.focus();
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [phase]);

	const onPoke = () => {
		setPoke(POKE_LINES[Math.floor(Math.random() * POKE_LINES.length)] ?? null);
		setWaving(true);
		window.setTimeout(() => setWaving(false), 1400);
		window.setTimeout(() => setPoke(null), 2600);
	};

	const celebrate = useCallback(() => {
		if (reduce) return;
		const r = mascotRef.current?.getBoundingClientRect();
		const origin = r
			? {
					x: (r.left + r.width / 2) / window.innerWidth,
					y: (r.top + r.height / 2) / window.innerHeight,
				}
			: { x: 0.5, y: 0.4 };
		confetti({
			particleCount: 70,
			spread: 75,
			startVelocity: 32,
			gravity: 1.1,
			ticks: 140,
			scalar: 0.9,
			origin,
			zIndex: 60,
			colors: ["#ff8a5c", "#ffd166", "#8fd9b6", "#b8a6ff", "#2b2520"],
			disableForReducedMotion: true,
		});
	}, [reduce]);

	const onSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setTouched(true);
		setError(null);
		if (!normalized) {
			setShake((s) => s + 1);
			setError(
				url.trim()
					? "That doesn't look like a link. Try something like example.com/page."
					: "Paste a link first, then I'll shorten it.",
			);
			inputRef.current?.focus();
			return;
		}
		const slug =
			showAlias && !isAnon && alias.trim() ? alias.trim() : undefined;
		if (slug && aliasErr) {
			setShake((s) => s + 1);
			return;
		}
		setPhase("loading");
		try {
			const res = await orpc.createUrl({ originalUrl: normalized, slug });
			const created = res.url;
			if (!created?.shortUrl)
				throw new Error("Server didn't return a short link.");
			const link: RecentLink = {
				slug: created.shortUrl,
				destination: created.destinationUrl,
				createdAt: Date.now(),
				claimToken: res.claimToken ?? undefined,
			};
			pushRecent(link);
			onCreated?.(link);
			setResult({
				slug: link.slug,
				destination: link.destination,
				before: normalized.length,
			});
			setCopied(false);
			setPhase("done");
			celebrate();
			requestAnimationFrame(() => copyRef.current?.focus());
		} catch (err) {
			setPhase("edit");
			setError(errorMessage(err));
		}
	};

	const onCopy = async () => {
		if (!result) return;
		const ok = await copyText(shortLink(result.slug));
		setCopied(ok);
		if (ok) window.setTimeout(() => setCopied(false), 2200);
		else
			setError(
				"Couldn't copy automatically. Select the link and copy it manually.",
			);
	};

	const reset = () => {
		setPhase("edit");
		setUrl("");
		setAlias("");
		setTouched(false);
		setError(null);
		setResult(null);
		requestAnimationFrame(() => inputRef.current?.focus());
	};

	/*
	 * Peek geometry: the SVG is 104px wide (viewBox 160 → scale 0.65). PEEK_EDGE (y=112) lands on the
	 * card's top edge. The head layer is clipped at that edge so only the head shows above the card;
	 * the hands layer is unclipped and sits in front, gripping the edge.
	 */
	const stage =
		"absolute left-5 bottom-[calc(100%-4px)] h-[101px] w-[104px] sm:left-7";
	const svgPos = "absolute top-[24px] left-0 w-[104px]";

	return (
		<div className="relative isolate w-full pt-[84px]">
			<div className="relative">
				{/* Snip's head, clipped at the card edge */}
				<div ref={mascotRef} className={cn(stage, "z-0 overflow-hidden")}>
					<div className={svgPos}>
						<Mascot
							mood={mood}
							pose="peek"
							layer="body"
							sync={sync}
							onPoke={onPoke}
							className="w-full"
						/>
					</div>
				</div>

				{/* speech bubble */}
				<div className="absolute right-0 bottom-[calc(100%+10px)] left-[132px] z-10 sm:left-[148px]">
					<SpeechBubble
						messageKey={
							typeof message === "string"
								? message
								: `${mood}-${phase}-${focus}-${!!normalized}-${!!error}-${!!aliasErr}`
						}
					>
						{message}
					</SpeechBubble>
				</div>

				{/* the card Snip hides behind */}
				<motion.div animate={cardControls} className="relative z-10">
					<AnimatePresence mode="wait" initial={false}>
						{phase !== "done" ? (
							<motion.form
								key="form"
								onSubmit={onSubmit}
								noValidate
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								transition={{ duration: 0.15 }}
							>
								<label htmlFor="long-url" className="sr-only">
									Long link to shorten
								</label>
								<div
									className={cn(
										"surface-raised flex h-16 items-center gap-3 rounded-[24px] bg-card ps-5 pe-2 transition-[box-shadow] focus-within:ring-4",
										showUrlProblem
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
										id="long-url"
										name="url"
										type="text"
										inputMode="url"
										autoComplete="url"
										autoCapitalize="off"
										autoCorrect="off"
										spellCheck={false}
										autoFocus
										value={url}
										disabled={phase === "loading"}
										onChange={(e) => {
											setUrl(e.target.value);
											if (error) setError(null);
										}}
										onFocus={() => setFocus("url")}
										onBlur={() => {
											setFocus(null);
											if (url.trim()) setTouched(true);
										}}
										aria-invalid={showUrlProblem || undefined}
										placeholder="Paste a long link…"
										className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/70 sm:text-[17px]"
									/>
									{url && phase === "edit" && (
										<button
											type="button"
											onClick={() => {
												setUrl("");
												setError(null);
												inputRef.current?.focus();
											}}
											aria-label="Clear"
											className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
										>
											<X size={16} strokeWidth={1.5} absoluteStrokeWidth />
										</button>
									)}
									<button
										type="submit"
										disabled={phase === "loading"}
										className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-[16px] bg-brand ps-5 pe-4 font-display font-semibold text-[16px] text-brand-foreground outline-none transition-[background-color,transform] hover:bg-brand-strong focus-visible:ring-4 focus-visible:ring-brand/30 active:scale-[0.98] disabled:opacity-70"
									>
										{phase === "loading" ? (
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
											transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
											className="overflow-hidden"
										>
											{isAnon ? (
												<div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-lilac/50 py-2 ps-4 pe-2">
													<p className="text-[14px]">
														<Lock
															size={14}
															strokeWidth={2}
															absoluteStrokeWidth
															className="me-1.5 -mt-0.5 inline"
														/>
														Custom endings come with a free account.
													</p>
													<Link
														href={{
															pathname: "/login",
															query: { mode: "signup" },
														}}
														className="flex h-9 items-center rounded-full bg-primary px-4 font-medium text-[13px] text-primary-foreground transition-colors hover:bg-primary/90"
													>
														Sign up free
													</Link>
												</div>
											) : (
												<div className="pt-2">
													<label htmlFor="alias" className="sr-only">
														Custom ending
													</label>
													<div
														className={cn(
															"flex h-12 items-center rounded-[16px] border bg-card ps-4 pe-2 transition-[border-color,box-shadow] focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/20",
															alias && aliasErr
																? "border-destructive/60"
																: "border-input",
														)}
													>
														<span className="shrink-0 select-none text-[15px] text-muted-foreground">
															{prettyShortLink("")}
														</span>
														<input
															id="alias"
															value={alias}
															onChange={(e) =>
																setAlias(e.target.value.replace(/\s/g, "-"))
															}
															onFocus={() => setFocus("alias")}
															onBlur={() => setFocus(null)}
															placeholder="your-ending"
															autoCapitalize="off"
															autoCorrect="off"
															spellCheck={false}
															maxLength={50}
															aria-invalid={
																(!!alias && !!aliasErr) || undefined
															}
															className="h-full min-w-0 flex-1 bg-transparent font-medium text-[15px] outline-none placeholder:font-normal placeholder:text-muted-foreground/60"
														/>
													</div>
												</div>
											)}
										</motion.div>
									)}
								</AnimatePresence>

								<button
									type="button"
									onClick={() => {
										setShowAlias((s) => !s);
										if (showAlias) setAlias("");
									}}
									aria-expanded={showAlias}
									className="mt-2 ml-2 rounded-full px-2 py-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
								>
									{showAlias
										? isAnon
											? "Never mind"
											: "Use a random ending"
										: "+ Custom ending"}
								</button>
							</motion.form>
						) : (
							result && (
								<motion.div
									key="done"
									initial={{ opacity: 0 }}
									animate={{ opacity: 1 }}
									exit={{ opacity: 0 }}
									transition={{ duration: 0.15 }}
									className="surface-raised rounded-[24px] bg-card p-2"
								>
									<div className="flex flex-col gap-3 rounded-[16px] bg-mint/40 p-4 sm:flex-row sm:items-center">
										<div className="min-w-0 flex-1">
											<a
												href={shortLink(result.slug)}
												target="_blank"
												rel="noreferrer"
												className="block truncate font-display font-semibold text-[22px] tracking-tight underline-offset-4 hover:underline sm:text-[24px]"
											>
												{prettyShortLink(result.slug)}
											</a>
											<p className="truncate text-[13px] text-muted-foreground">
												→ {prettyDestination(result.destination)}
											</p>
											<LengthWin
												before={result.before}
												after={shortLink(result.slug).length}
											/>
										</div>
										<button
											ref={copyRef}
											type="button"
											onClick={onCopy}
											className={cn(
												"flex h-12 shrink-0 items-center justify-center gap-2 rounded-[12px] ps-5 pe-[18px] font-display font-semibold text-[16px] outline-none transition-colors focus-visible:ring-4 focus-visible:ring-brand/30 sm:min-w-[132px]",
												copied
													? "bg-foreground text-background"
													: "bg-brand text-brand-foreground hover:bg-brand-strong",
											)}
										>
											{copied ? (
												<Check
													size={18}
													strokeWidth={2.5}
													absoluteStrokeWidth
												/>
											) : (
												<Copy size={18} strokeWidth={2.5} absoluteStrokeWidth />
											)}
											{copied ? "Copied!" : "Copy"}
										</button>
									</div>
									<div className="flex items-center justify-between px-2 pt-1.5">
										<a
											href={shortLink(result.slug)}
											target="_blank"
											rel="noreferrer"
											className="flex h-9 items-center gap-1.5 rounded-full px-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
										>
											<ExternalLink
												size={14}
												strokeWidth={1.5}
												absoluteStrokeWidth
											/>
											Open
										</a>
										<button
											type="button"
											onClick={reset}
											className="flex h-9 items-center gap-1.5 rounded-full px-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
										>
											<RotateCcw
												size={14}
												strokeWidth={1.5}
												absoluteStrokeWidth
											/>
											Shorten another
										</button>
									</div>
								</motion.div>
							)
						)}
					</AnimatePresence>
				</motion.div>

				{/* Snip's hands, in front of the card edge */}
				<div className={cn(stage, "pointer-events-none z-20")}>
					<div className={svgPos}>
						<Mascot
							mood={mood}
							pose="peek"
							layer="hands"
							sync={sync}
							wave={waving}
							className="w-full"
						/>
					</div>
				</div>
			</div>

			<AnimatePresence>
				{phase === "done" && !session?.user && (
					<motion.div
						initial={{ opacity: 0, y: -6 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0 }}
						transition={{ delay: 0.25 }}
						className="mt-4 flex flex-col items-start gap-3 rounded-[20px] bg-lilac/50 p-4 sm:flex-row sm:items-center sm:justify-between"
					>
						<p className="text-[14px] leading-snug">
							<b className="font-semibold">
								Keep this link and see who clicks.
							</b>{" "}
							<span className="text-muted-foreground">
								Sign up free in the next {CLAIM_WINDOW_DAYS} days on this device
								and it moves into your account, with live click stats.
							</span>
						</p>
						<Link
							href={{ pathname: "/login", query: { mode: "signup" } }}
							className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary ps-4 pe-3.5 font-medium text-primary-foreground text-sm transition-colors hover:bg-primary/90"
						>
							Create free account
							<ArrowRight size={16} strokeWidth={2} absoluteStrokeWidth />
						</Link>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

function LengthWin({ before, after }: { before: number; after: number }) {
	const saved = before > after ? Math.round((1 - after / before) * 100) : 0;
	return (
		<p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-card/80 px-2.5 py-1 text-[12px] text-mint-foreground tabular-nums">
			{before} → {after} characters
			{saved > 0 && <b className="font-semibold">· {saved}% shorter</b>}
		</p>
	);
}

function Kbd({ children }: { children: React.ReactNode }) {
	return (
		<kbd className="mx-0.5 inline-flex h-5 items-center rounded-[6px] bg-muted px-1.5 font-medium font-sans text-[12px] text-foreground shadow-[inset_0_-1px_0_oklch(0_0_0/0.08)]">
			{children}
		</kbd>
	);
}
