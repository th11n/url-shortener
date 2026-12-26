"use client";

import {
	AnimatePresence,
	MotionConfig,
	motion,
	useInView,
} from "framer-motion";
import { ArrowRight, Check, Copy, Link2, Loader2 } from "lucide-react";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import {
	type Gaze,
	Mascot,
	type MascotMood,
	SpeechBubble,
	useMascotSync,
} from "@/components/mascot";
import { prettyShortLink, shortLink } from "@/lib/links";
import { cn } from "@/lib/utils";

const LONG =
	"https://www.example.com/blog/2026/12/how-we-made-our-onboarding-feel-delightful?utm_source=newsletter&utm_campaign=winter";
const SLUG = "k3x9p2a";
const RESUME_AFTER_MS = 8000;

/** One loop of the demo, played in order. */
const PHASES = [
	{ id: "idle", ms: 1100 },
	{ id: "toInput", ms: 800 },
	{ id: "focus", ms: 500 },
	{ id: "paste", ms: 1700 },
	{ id: "toButton", ms: 750 },
	{ id: "press", ms: 250 },
	{ id: "loading", ms: 1100 },
	{ id: "done", ms: 1300 },
	{ id: "copy", ms: 1900 },
] as const;
type PhaseId = (typeof PHASES)[number]["id"];

const CAPTIONS = [
	{
		title: "Paste",
		body: "Drop any long link in the box. The https:// is optional.",
		start: 0,
	},
	{
		title: "Squish",
		body: "Hit Shorten and Snip turns it into a short link.",
		start: 4,
	},
	{
		title: "Share",
		body: "Copy it in one tap and send it anywhere.",
		start: 7,
	},
];

const captionFor = (i: number) => (i >= 7 ? 2 : i >= 4 ? 1 : 0);

export default function HowItWorks() {
	const rootRef = useRef<HTMLDivElement>(null);
	const sceneRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLDivElement>(null);
	const copyRef = useRef<HTMLDivElement>(null);
	const headRef = useRef<HTMLDivElement>(null);

	const inView = useInView(rootRef, { amount: 0.5 });
	const [phase, setPhase] = useState(0);
	const [paused, setPaused] = useState(false);
	const resumeRef = useRef<number | undefined>(undefined);
	const [cursor, setCursor] = useState({ x: 0, y: 0 });
	const [clicks, setClicks] = useState(0);
	const [gaze, setGaze] = useState<Gaze>({ x: 0.6, y: 0.4 });

	const p: PhaseId = PHASES[phase]?.id ?? "idle";
	const hasText = phase >= 3 && phase <= 6;
	const done = phase >= 7;

	// advance through the loop while visible
	useEffect(() => {
		if (!inView || paused) return;
		const t = window.setTimeout(
			() => setPhase((i) => (i + 1) % PHASES.length),
			PHASES[phase]?.ms ?? 1000,
		);
		return () => clearTimeout(t);
	}, [inView, paused, phase]);

	useEffect(() => () => clearTimeout(resumeRef.current), []);

	// clicks happen on these phases
	useEffect(() => {
		if (p === "focus" || p === "press" || p === "copy") setClicks((c) => c + 1);
	}, [p]);

	const point = useCallback((el: HTMLElement | null, fx = 0.5, fy = 0.5) => {
		const scene = sceneRef.current;
		if (!el || !scene) return null;
		const s = scene.getBoundingClientRect();
		const r = el.getBoundingClientRect();
		return {
			x: r.left - s.left + r.width * fx,
			y: r.top - s.top + r.height * fy,
		};
	}, []);

	// where the pointer should be for this phase, measured from the real mock elements
	useLayoutEffect(() => {
		const update = () => {
			const scene = sceneRef.current;
			if (!scene) return;
			let target: { x: number; y: number } | null = null;
			if (phase === 0)
				target = { x: scene.clientWidth - 36, y: scene.clientHeight - 20 };
			else if (phase <= 3) target = point(inputRef.current, 0.42, 0.55);
			else if (phase <= 6) target = point(buttonRef.current, 0.5, 0.6);
			else
				target =
					point(copyRef.current, 0.5, 0.6) ??
					point(buttonRef.current, 0.5, 0.6);
			if (target) setCursor(target);

			// Snip keeps an eye on the pointer
			const head = point(headRef.current, 0.5, 0.6);
			if (head && target) {
				const dx = target.x - head.x;
				const dy = target.y - head.y;
				const d = Math.hypot(dx, dy) || 1;
				const k = d / (d + 120);
				setGaze({ x: (dx / d) * k, y: (dy / d) * k });
			}
		};
		// the copy button mounts during "done"; measure after it renders
		const raf = requestAnimationFrame(() => requestAnimationFrame(update));
		window.addEventListener("resize", update);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("resize", update);
		};
	}, [phase, point]);

	const sync = useMascotSync(headRef, gaze);

	const { mood, message, key } = ((): {
		mood: MascotMood;
		message: React.ReactNode;
		key: string;
	} => {
		switch (p) {
			case "toInput":
			case "focus":
				return {
					mood: "curious",
					message: "Paste your long link right here.",
					key: "focus",
				};
			case "paste":
			case "toButton":
			case "press":
				return {
					mood: "smile",
					key: "paste",
					message: (
						<>
							Ooh, <b>{LONG.length} characters</b>! Hit <b>Shorten</b>.
						</>
					),
				};
			case "loading":
				return {
					mood: "chomp",
					message: "Nom nom, squishing…",
					key: "loading",
				};
			case "done":
				return {
					mood: "excited",
					key: "done",
					message: (
						<>
							Ta-da! Only <b>{shortLink(SLUG).length} characters</b> now.
						</>
					),
				};
			case "copy":
				return {
					mood: "happy",
					message: "Copied! Share it anywhere.",
					key: "copy",
				};
			default:
				return {
					mood: "idle",
					message: "Hi! Drop a long link below.",
					key: "idle",
				};
		}
	})();

	const pick = (i: number) => {
		setPhase(CAPTIONS[i]?.start ?? 0);
		setPaused(true);
		clearTimeout(resumeRef.current);
		resumeRef.current = window.setTimeout(
			() => setPaused(false),
			RESUME_AFTER_MS,
		);
	};

	const stage =
		"absolute left-4 bottom-[calc(100%-4px)] h-[101px] w-[104px] sm:left-6";
	const svgPos = "absolute top-[24px] left-0 w-[104px]";
	const activeCaption = captionFor(phase);

	// how far through the active step we are, so the bar fills across all of its phases
	const progress = (() => {
		const start = CAPTIONS[activeCaption]?.start ?? 0;
		const end = CAPTIONS[activeCaption + 1]?.start ?? PHASES.length;
		const ms = (from: number, to: number) =>
			PHASES.slice(from, to).reduce((t, ph) => t + ph.ms, 0);
		const total = ms(start, end) || 1;
		const before = ms(start, phase);
		const own = PHASES[phase]?.ms ?? 0;
		return { from: before / total, to: (before + own) / total, ms: own };
	})();
	const pressing = p === "focus" || p === "press" || p === "copy";

	return (
		<MotionConfig reducedMotion="user">
			<div ref={rootRef} className="mt-10">
				<p className="sr-only">
					Demo: paste a long link into the box, press Shorten, then copy the
					short link that appears.
				</p>

				{/* a tiny copy of the hero, played by a fake pointer */}
				<div
					aria-hidden
					className="surface pointer-events-none select-none rounded-[28px] bg-card p-2"
				>
					<div
						ref={sceneRef}
						className="relative overflow-hidden rounded-[20px] bg-background px-4 pt-6 pb-12 sm:px-10 sm:pb-14"
					>
						<div className="relative mx-auto max-w-md pt-[84px]">
							<div className="relative">
								<div ref={headRef} className={cn(stage, "z-0 overflow-hidden")}>
									<div className={svgPos}>
										<Mascot
											mood={mood}
											pose="peek"
											layer="body"
											sync={sync}
											className="w-full"
										/>
									</div>
								</div>

								<div className="absolute right-0 bottom-[calc(100%+10px)] left-[124px] z-10 sm:left-[136px]">
									<SpeechBubble messageKey={key}>{message}</SpeechBubble>
								</div>

								<div className="relative z-10 h-14">
									<AnimatePresence mode="wait" initial={false}>
										{!done ? (
											<motion.div
												key="input"
												ref={inputRef}
												initial={{ opacity: 0 }}
												animate={{ opacity: 1 }}
												exit={{ opacity: 0 }}
												transition={{ duration: 0.2 }}
												className={cn(
													"surface-raised absolute inset-0 flex items-center gap-3 rounded-[22px] bg-card ps-4 pe-2 transition-[box-shadow] duration-200",
													phase >= 2 && phase <= 6 && "ring-4 ring-brand/25",
												)}
											>
												<Link2
													size={18}
													strokeWidth={1.5}
													absoluteStrokeWidth
													className="shrink-0 text-muted-foreground"
												/>
												<div className="relative min-w-0 flex-1 overflow-hidden">
													<AnimatePresence mode="wait" initial={false}>
														{hasText ? (
															<motion.span
																key="text"
																initial={{ opacity: 0, x: 10 }}
																animate={{ opacity: 1, x: 0 }}
																exit={{ opacity: 0 }}
																transition={{ duration: 0.2 }}
																className="block whitespace-nowrap text-[15px]"
															>
																{LONG}
															</motion.span>
														) : (
															<motion.span
																key="placeholder"
																initial={{ opacity: 0 }}
																animate={{ opacity: 1 }}
																exit={{ opacity: 0 }}
																className="flex items-center whitespace-nowrap text-[15px] text-muted-foreground/70"
															>
																{phase === 2 && (
																	<motion.span
																		className="me-px inline-block h-5 w-px bg-foreground"
																		animate={{ opacity: [1, 0, 1] }}
																		transition={{
																			duration: 0.9,
																			repeat: Number.POSITIVE_INFINITY,
																		}}
																	/>
																)}
																Paste a long link…
															</motion.span>
														)}
													</AnimatePresence>
													{hasText && (
														<span className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-card to-transparent" />
													)}
												</div>
												<motion.div
													ref={buttonRef}
													animate={{ scale: p === "press" ? 0.94 : 1 }}
													transition={{
														type: "spring",
														stiffness: 600,
														damping: 20,
													}}
													className={cn(
														"flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[14px] ps-4 pe-3.5 font-display font-semibold text-[15px] text-brand-foreground transition-colors",
														p === "press" || p === "loading"
															? "bg-brand-strong"
															: "bg-brand",
													)}
												>
													{p === "loading" ? (
														<Loader2
															size={16}
															strokeWidth={2.5}
															absoluteStrokeWidth
															className="animate-spin"
														/>
													) : (
														<>
															Shorten
															<ArrowRight
																size={16}
																strokeWidth={2.5}
																absoluteStrokeWidth
																className="hidden sm:block"
															/>
														</>
													)}
												</motion.div>
											</motion.div>
										) : (
											<motion.div
												key="result"
												initial={{ opacity: 0, scale: 0.98 }}
												animate={{ opacity: 1, scale: 1 }}
												exit={{ opacity: 0 }}
												transition={{ duration: 0.25 }}
												className="surface-raised absolute inset-0 rounded-[22px] bg-card p-2"
											>
												<div className="flex h-full items-center gap-3 rounded-[14px] bg-mint/40 ps-3.5 pe-1">
													<p className="min-w-0 flex-1 truncate font-display font-semibold text-[17px] tracking-tight">
														{prettyShortLink(SLUG)}
													</p>
													<motion.div
														ref={copyRef}
														animate={{ scale: p === "copy" ? [1, 0.94, 1] : 1 }}
														transition={{ duration: 0.25 }}
														className={cn(
															"flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] ps-3 pe-2.5 font-display font-semibold text-[14px] transition-colors",
															p === "copy"
																? "bg-foreground text-background"
																: "bg-brand text-brand-foreground",
														)}
													>
														{p === "copy" ? (
															<Check
																size={15}
																strokeWidth={2.5}
																absoluteStrokeWidth
															/>
														) : (
															<Copy
																size={15}
																strokeWidth={2.5}
																absoluteStrokeWidth
															/>
														)}
														{p === "copy" ? "Copied!" : "Copy"}
													</motion.div>
												</div>
											</motion.div>
										)}
									</AnimatePresence>
								</div>

								<div className={cn(stage, "z-20")}>
									<div className={svgPos}>
										<Mascot
											mood={mood}
											pose="peek"
											layer="hands"
											sync={sync}
											className="w-full"
										/>
									</div>
								</div>
							</div>
						</div>

						{/* the pointer */}
						<motion.div
							className="absolute top-0 left-0 z-30"
							initial={false}
							animate={{ x: cursor.x, y: cursor.y }}
							transition={{
								type: "spring",
								stiffness: 90,
								damping: 18,
								mass: 0.9,
							}}
						>
							<AnimatePresence>
								{clicks > 0 && pressing && (
									<motion.span
										key={clicks}
										className="absolute -top-4 -left-4 size-8 rounded-full bg-foreground/20"
										initial={{ scale: 0.2, opacity: 0.8 }}
										animate={{ scale: 1.4, opacity: 0 }}
										exit={{ opacity: 0 }}
										transition={{ duration: 0.5 }}
									/>
								)}
							</AnimatePresence>
							<AnimatePresence>
								{p === "paste" && (
									<motion.span
										initial={{ opacity: 0, y: 4, scale: 0.9 }}
										animate={{ opacity: 1, y: 0, scale: 1 }}
										exit={{ opacity: 0 }}
										transition={{ type: "spring", stiffness: 500, damping: 26 }}
										className="absolute top-6 left-4 whitespace-nowrap rounded-[8px] bg-foreground px-2 py-1 font-medium text-[12px] text-background"
									>
										⌘ V
									</motion.span>
								)}
							</AnimatePresence>
							<motion.svg
								aria-hidden="true"
								width="22"
								height="22"
								viewBox="0 0 24 24"
								animate={{ scale: pressing ? 0.85 : 1 }}
								transition={{ duration: 0.12 }}
								style={{ originX: 0, originY: 0 }}
								className="-translate-x-[3px] -translate-y-[2px] drop-shadow-[0_2px_3px_oklch(0_0_0/0.25)]"
							>
								<path
									d="M4 2.5 L4 19 L8.6 14.9 L11.6 21.3 L14.4 20 L11.4 13.7 L17.6 13.4 Z"
									fill="var(--foreground)"
									stroke="white"
									strokeWidth="1.6"
									strokeLinejoin="round"
								/>
							</motion.svg>
						</motion.div>
					</div>
				</div>

				{/* captions double as controls */}
				<div
					role="tablist"
					aria-label="How it works"
					className="mt-6 grid grid-cols-3 gap-4 sm:gap-8"
				>
					{CAPTIONS.map((c, i) => {
						const active = i === activeCaption;
						return (
							<button
								key={c.title}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => pick(i)}
								className="group text-left outline-none"
							>
								<span className="block h-0.5 overflow-hidden rounded-full bg-border">
									{active && !paused && inView ? (
										<motion.span
											key={`run-${phase}`}
											className="block h-full rounded-full bg-foreground"
											initial={{ width: `${progress.from * 100}%` }}
											animate={{ width: `${progress.to * 100}%` }}
											transition={{
												duration: progress.ms / 1000,
												ease: "linear",
											}}
										/>
									) : (
										<motion.span
											key={`still-${c.title}`}
											className="block h-full rounded-full bg-foreground"
											initial={false}
											animate={{ width: active ? "100%" : "0%" }}
											transition={{ duration: 0.3 }}
										/>
									)}
								</span>
								<span
									className={cn(
										"mt-3 block font-display font-semibold text-[17px] tracking-tight transition-colors",
										active
											? "text-foreground"
											: "text-muted-foreground group-hover:text-foreground",
									)}
								>
									{c.title}
								</span>
								<span
									className={cn(
										"mt-0.5 block text-[14px] leading-snug transition-colors",
										active
											? "text-muted-foreground"
											: "text-muted-foreground/60",
									)}
								>
									{c.body}
								</span>
							</button>
						);
					})}
				</div>
			</div>
		</MotionConfig>
	);
}
