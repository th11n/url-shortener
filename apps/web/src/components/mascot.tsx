"use client";

import {
	AnimatePresence,
	type MotionValue,
	motion,
	useMotionValue,
	useReducedMotion,
	useSpring,
	useTransform,
} from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type MascotMood =
	| "idle"
	| "curious"
	| "happy"
	| "smile"
	| "chomp"
	| "listen"
	| "excited"
	| "confused"
	| "sad"
	| "thinking"
	| "shy";

/** Normalised gaze direction, each axis in -1..1. */
export type Gaze = { x: number; y: number };

type MascotProps = {
	mood?: MascotMood;
	/** Force where Snip looks. When omitted, Snip follows the pointer. */
	gaze?: Gaze | null;
	/**
	 * "free"  – standalone character with arms at the sides.
	 * "peek"  – hides behind an element and grips its top edge. Render twice:
	 *           layer="body" behind the element and layer="hands" in front of it.
	 */
	pose?: "free" | "peek";
	layer?: "all" | "body" | "hands";
	wave?: boolean;
	className?: string;
	onPoke?: () => void;
	/** Lets the two peek layers share one gaze/blink state. */
	sync?: MascotSync;
};

const BODY_A =
	"M80 20 C117 20 142 46 142 82 C142 118 116 134 80 134 C44 134 18 118 18 82 C18 46 43 20 80 20 Z";
const BODY_B =
	"M80 24 C119 22 145 50 143 84 C141 118 113 133 80 133 C47 133 17 119 17 84 C16 50 41 26 80 24 Z";

/** In peek pose, the viewBox y where the hiding surface's top edge sits. */
export const PEEK_EDGE = 112;

const SPRING = { stiffness: 220, damping: 22, mass: 0.6 };

export type MascotSync = {
	gx: MotionValue<number>;
	gy: MotionValue<number>;
	blink: boolean;
};

/** Pointer-follow + blink state. Pass the result to both peek layers via `sync`. */
export function useMascotSync(
	ref: React.RefObject<HTMLElement | SVGSVGElement | null>,
	gaze?: Gaze | null,
): MascotSync {
	const rawX = useMotionValue(0);
	const rawY = useMotionValue(0);
	const gx = useSpring(rawX, SPRING);
	const gy = useSpring(rawY, SPRING);
	const [blink, setBlink] = useState(false);
	const gazeRef = useRef(gaze);
	gazeRef.current = gaze;

	useEffect(() => {
		if (gaze) {
			rawX.set(gaze.x);
			rawY.set(gaze.y);
		}
	}, [gaze, rawX, rawY]);

	useEffect(() => {
		const onMove = (e: PointerEvent) => {
			if (gazeRef.current) return;
			const el = ref.current;
			if (!el) return;
			const r = el.getBoundingClientRect();
			const dx = e.clientX - (r.left + r.width / 2);
			const dy = e.clientY - (r.top + r.height * 0.45);
			const dist = Math.hypot(dx, dy);
			const k = dist / (dist + 160);
			rawX.set(dist ? (dx / dist) * k : 0);
			rawY.set(dist ? (dy / dist) * k : 0);
		};
		window.addEventListener("pointermove", onMove, { passive: true });
		return () => window.removeEventListener("pointermove", onMove);
	}, [ref, rawX, rawY]);

	useEffect(() => {
		let t: number;
		let t2: number;
		const loop = () => {
			t = window.setTimeout(
				() => {
					setBlink(true);
					t2 = window.setTimeout(() => {
						setBlink(false);
						loop();
					}, 130);
				},
				2400 + Math.random() * 3200,
			);
		};
		loop();
		return () => {
			clearTimeout(t);
			clearTimeout(t2);
		};
	}, []);

	return { gx, gy, blink };
}

export function Mascot({
	mood = "idle",
	gaze,
	pose = "free",
	layer = "all",
	wave = false,
	className,
	onPoke,
	sync,
}: MascotProps) {
	const ref = useRef<SVGSVGElement>(null);
	const own = useMascotSync(ref, gaze);
	const { gx, gy, blink } = sync ?? own;
	const reduce = useReducedMotion();
	const gradId = useId().replace(/:/g, "");
	const [poked, setPoked] = useState(0);

	const pupilX = useTransform(gx, (v) => v * 5.5);
	const pupilY = useTransform(gy, (v) => v * 6);
	const faceX = useTransform(gx, (v) => v * 3);
	const faceY = useTransform(gy, (v) => v * 2.5);

	const showBody = layer !== "hands";
	const showHands = layer !== "body";
	const animate = !reduce;

	const jumping = mood === "excited" || poked > 0;
	const eyesClosed = blink || mood === "shy";
	const happyEyes = mood === "happy" || mood === "excited";

	const bodyY = jumping
		? { y: [0, -16, 0, -8, 0] }
		: animate
			? { y: pose === "peek" ? [6, -2, -2, 6] : [0, -4, 0] }
			: { y: 0 };
	const bodyTransition = jumping
		? { duration: 0.9, ease: "easeOut" as const }
		: pose === "peek"
			? {
					duration: 5,
					times: [0, 0.25, 0.75, 1],
					repeat: Number.POSITIVE_INFINITY,
					ease: "easeInOut" as const,
				}
			: {
					duration: 3.2,
					repeat: Number.POSITIVE_INFINITY,
					ease: "easeInOut" as const,
				};

	const handleClick = () => {
		if (!onPoke && layer === "hands") return;
		setPoked((p) => p + 1);
		onPoke?.();
		window.setTimeout(() => setPoked(0), 900);
	};

	return (
		<svg
			ref={ref}
			viewBox="0 0 160 150"
			className={cn(
				"select-none overflow-visible",
				onPoke && "cursor-pointer",
				className,
			)}
			role="img"
			aria-label="Snip, the mascot"
			onClick={handleClick}
			onKeyDown={(e) => {
				if (onPoke && (e.key === "Enter" || e.key === " ")) {
					e.preventDefault();
					handleClick();
				}
			}}
			tabIndex={onPoke ? 0 : undefined}
		>
			<defs>
				<radialGradient id={`${gradId}-body`} cx="38%" cy="30%" r="80%">
					<stop offset="0%" stopColor="oklch(0.84 0.13 55)" />
					<stop offset="55%" stopColor="var(--brand)" />
					<stop offset="100%" stopColor="var(--brand-strong)" />
				</radialGradient>
			</defs>

			<motion.g
				key={`body-${poked}`}
				animate={bodyY}
				transition={bodyTransition}
			>
				{showBody && (
					<>
						{/* antenna — a little chain-link curl */}
						<g
							className={
								animate
									? mood === "excited"
										? "snip-sway-fast"
										: "snip-sway"
									: undefined
							}
							style={{ transformBox: "view-box", transformOrigin: "80px 24px" }}
						>
							<path
								d="M80 24 C80 12 86 6 92 6"
								fill="none"
								stroke="var(--brand-strong)"
								strokeWidth="4"
								strokeLinecap="round"
							/>
							<circle
								cx="94"
								cy="6"
								r="6"
								fill="var(--sun)"
								stroke="var(--brand-strong)"
								strokeWidth="3"
							/>
						</g>

						{/* body */}
						<motion.path
							d={BODY_A}
							fill={`url(#${gradId}-body)`}
							animate={
								animate ? { d: [BODY_A, BODY_B, BODY_A] } : { d: BODY_A }
							}
							transition={{
								duration: 4,
								repeat: Number.POSITIVE_INFINITY,
								ease: "easeInOut",
							}}
						/>
						{/* soft highlight */}
						<ellipse
							cx="56"
							cy="44"
							rx="16"
							ry="9"
							fill="white"
							opacity="0.28"
							transform="rotate(-24 56 44)"
						/>

						{/* face */}
						<motion.g
							style={{ x: faceX, y: faceY, originX: 0.5, originY: 0.5 }}
							animate={{ rotate: mood === "listen" ? -6 : 0 }}
							transition={{ type: "spring", stiffness: 180, damping: 16 }}
						>
							{/* cheeks */}
							<motion.g
								animate={{
									opacity:
										happyEyes ||
										mood === "shy" ||
										mood === "smile" ||
										mood === "chomp" ||
										mood === "listen"
											? 0.85
											: 0.4,
									scale: mood === "chomp" ? 1.2 : 1,
								}}
								transition={{ duration: 0.3 }}
								style={{ originX: 0.5, originY: 0.5 }}
							>
								<ellipse
									cx="44"
									cy="96"
									rx="9"
									ry="5.5"
									fill="oklch(0.78 0.13 15)"
								/>
								<ellipse
									cx="116"
									cy="96"
									rx="9"
									ry="5.5"
									fill="oklch(0.78 0.13 15)"
								/>
							</motion.g>

							<Brows mood={mood} />

							{happyEyes ? (
								<g
									stroke="var(--foreground)"
									strokeWidth="4.5"
									strokeLinecap="round"
									fill="none"
								>
									<path d="M50 76 Q61 64 72 76" />
									<path d="M88 76 Q99 64 110 76" />
								</g>
							) : (
								<motion.g
									style={{ originX: 0.5, originY: 0.5 }}
									animate={{
										scaleY: eyesClosed ? 0.08 : mood === "thinking" ? 0.85 : 1,
									}}
									transition={{
										duration: mood === "shy" ? 0.28 : blink ? 0.08 : 0.18,
										ease: "easeInOut",
									}}
								>
									<Eye cx={61} cy={74} px={pupilX} py={pupilY} mood={mood} />
									<Eye cx={99} cy={74} px={pupilX} py={pupilY} mood={mood} />
								</motion.g>
							)}

							<Mouth mood={mood} />
						</motion.g>
					</>
				)}

				{showHands && pose === "free" && (
					<Hands pose={pose} mood={mood} wave={wave && animate} />
				)}
			</motion.g>
			{showHands && pose === "peek" && (
				<Hands pose={pose} mood={mood} wave={wave && animate} />
			)}
		</svg>
	);
}

function Eye({
	cx,
	cy,
	px,
	py,
	mood,
}: {
	cx: number;
	cy: number;
	px: MotionValue<number>;
	py: MotionValue<number>;
	mood: MascotMood;
}) {
	const big = mood === "curious" || mood === "confused";
	return (
		<g>
			<ellipse
				cx={cx}
				cy={cy}
				rx={big ? 14 : 12.5}
				ry={big ? 16 : 14.5}
				fill="white"
			/>
			<motion.g style={{ x: px, y: py }}>
				<circle
					cx={cx}
					cy={cy + 1}
					r={mood === "sad" ? 5.5 : 6.5}
					fill="var(--foreground)"
				/>
				<circle cx={cx + 2.4} cy={cy - 2} r="2.1" fill="white" />
			</motion.g>
		</g>
	);
}

function Brows({ mood }: { mood: MascotMood }) {
	const brows: Partial<Record<MascotMood, [string, string]>> = {
		confused: ["M49 54 Q60 50 71 56", "M89 52 Q100 46 111 50"],
		sad: ["M50 58 Q60 52 70 54", "M90 54 Q100 52 110 58"],
		thinking: ["M50 55 Q60 51 70 55", "M90 50 Q100 46 110 52"],
		curious: ["M50 52 Q60 47 70 52", "M90 52 Q100 47 110 52"],
	};
	const d = brows[mood];
	return (
		<AnimatePresence>
			{d && (
				<motion.g
					key={mood}
					initial={{ opacity: 0, y: 3 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0 }}
					stroke="var(--foreground)"
					strokeWidth="3.5"
					strokeLinecap="round"
					fill="none"
				>
					<path d={d[0]} />
					<path d={d[1]} />
				</motion.g>
			)}
		</AnimatePresence>
	);
}

function Mouth({ mood }: { mood: MascotMood }) {
	const ink = "var(--foreground)";
	const common = {
		initial: { scale: 0.6, opacity: 0 },
		animate: { scale: 1, opacity: 1 },
		exit: { scale: 0.6, opacity: 0 },
		transition: { type: "spring" as const, stiffness: 400, damping: 22 },
		style: { originX: 0.5, originY: 0.5 },
	};
	let el: React.ReactNode;
	switch (mood) {
		case "happy":
		case "smile":
			el = (
				<motion.g key="happy" {...common}>
					<path d="M67 97 Q80 116 93 97 Z" fill={ink} />
					<path
						d="M73 104 Q80 111 87 104 Q80 101 73 104 Z"
						fill="oklch(0.7 0.16 20)"
					/>
				</motion.g>
			);
			break;
		case "excited":
			el = (
				<motion.g key="excited" {...common}>
					<path d="M63 95 Q80 124 97 95 Z" fill={ink} />
					<path
						d="M71 107 Q80 117 89 107 Q80 102 71 107 Z"
						fill="oklch(0.7 0.16 20)"
					/>
				</motion.g>
			);
			break;
		case "chomp":
			// chewing on a long link
			el = (
				<motion.ellipse
					key="chomp"
					{...common}
					cx="80"
					cy="104"
					rx="8"
					fill={ink}
					initial={{ scale: 0.6, opacity: 0, ry: 7 }}
					animate={{ scale: 1, opacity: 1, ry: [7, 1.5, 6, 1.5, 5, 1.5, 3] }}
					transition={{ duration: 1.1, ease: "easeInOut", delay: 0.15 }}
				/>
			);
			break;
		case "curious":
			el = (
				<motion.ellipse
					key="curious"
					{...common}
					cx="80"
					cy="103"
					rx="5"
					ry="5.5"
					fill={ink}
				/>
			);
			break;
		case "thinking":
			el = (
				<motion.ellipse
					key="thinking"
					{...common}
					cx="86"
					cy="104"
					rx="4"
					ry="3.5"
					fill={ink}
				/>
			);
			break;
		case "confused":
			el = (
				<motion.path
					key="confused"
					{...common}
					d="M69 104 Q74 98 80 104 Q86 110 91 104"
					stroke={ink}
					strokeWidth="4"
					strokeLinecap="round"
					fill="none"
				/>
			);
			break;
		case "sad":
			el = (
				<motion.path
					key="sad"
					{...common}
					d="M70 108 Q80 98 90 108"
					stroke={ink}
					strokeWidth="4"
					strokeLinecap="round"
					fill="none"
				/>
			);
			break;
		case "shy":
			el = (
				<motion.path
					key="shy"
					{...common}
					d="M73 104 Q80 109 87 104"
					stroke={ink}
					strokeWidth="3.5"
					strokeLinecap="round"
					fill="none"
				/>
			);
			break;
		default:
			el = (
				<motion.path
					key="idle"
					{...common}
					d="M70 100 Q80 109 90 100"
					stroke={ink}
					strokeWidth="4"
					strokeLinecap="round"
					fill="none"
				/>
			);
	}
	return <AnimatePresence mode="popLayout">{el}</AnimatePresence>;
}

function Hand({ fingers = 1 }: { fingers?: number }) {
	return (
		<g>
			<circle
				cx={0}
				cy={0}
				r={10}
				fill="var(--brand)"
				stroke="var(--brand-strong)"
				strokeWidth="2.5"
			/>
			<motion.g
				initial={false}
				animate={{ opacity: fingers }}
				transition={{ duration: 0.2 }}
				stroke="var(--brand-strong)"
				strokeWidth="2"
				strokeLinecap="round"
			>
				<path d="M-3.5 5 v4" />
				<path d="M3.5 5 v4" />
			</motion.g>
		</g>
	);
}

const HAND_REST = {
	free: [
		[22, 104],
		[138, 104],
	],
	peek: [
		[42, PEEK_EDGE],
		[118, PEEK_EDGE],
	],
} as const;
const HAND_EYES = [
	[58, 74],
	[102, 74],
] as const;

/**
 * Both hands are always mounted and glide between "rest" and "covering the eyes",
 * so switching to/from shy never pops.
 */
function Hands({
	pose,
	mood,
	wave,
}: {
	pose: "free" | "peek";
	mood: MascotMood;
	wave: boolean;
}) {
	const cover = mood === "shy";
	const waveIdx = pose === "peek" ? 0 : 1;
	const waveFrames =
		pose === "peek"
			? { y: [0, -14, -10, -14, 0], rotate: [0, -16, 10, -16, 0] }
			: { y: [0, -30, -30, -30, 0], rotate: [0, -30, 0, -30, 0] };

	return (
		<g>
			{HAND_REST[pose].map(([rx, ry], i) => {
				const [tx, ty] = cover ? HAND_EYES[i] : [rx, ry];
				return (
					<motion.g
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed pair of hands
						key={i}
						initial={false}
						animate={{ x: tx, y: ty, scale: cover ? 1.5 : 1 }}
						transition={{
							type: "spring",
							stiffness: 150,
							damping: 18,
							mass: 0.9,
							delay: cover ? i * 0.05 : (1 - i) * 0.04,
						}}
					>
						<motion.g
							animate={
								wave && !cover && i === waveIdx
									? waveFrames
									: { y: 0, rotate: 0 }
							}
							transition={{ duration: 1.3, ease: "easeInOut" }}
							style={{ originX: 0.5, originY: 1 }}
						>
							<Hand fingers={cover ? 0 : 1} />
						</motion.g>
					</motion.g>
				);
			})}
		</g>
	);
}

/** Speech bubble that pops whenever its message changes. Announced to screen readers. */
export function SpeechBubble({
	children,
	messageKey,
	tail = "left",
	className,
}: {
	children: React.ReactNode;
	messageKey: string;
	tail?: "left" | "bottom" | "none";
	className?: string;
}) {
	return (
		<div aria-live="polite" className={cn("relative", className)}>
			<AnimatePresence mode="wait" initial={false}>
				<motion.div
					key={messageKey}
					initial={{ opacity: 0, scale: 0.92, y: 6 }}
					animate={{ opacity: 1, scale: 1, y: 0 }}
					exit={{ opacity: 0, scale: 0.96, y: -4 }}
					transition={{ type: "spring", stiffness: 420, damping: 28 }}
					style={{ originX: tail === "left" ? 0 : 0.5, originY: 1 }}
					className={cn(
						"surface-raised relative w-fit max-w-full rounded-2xl bg-card px-4 py-3 text-[15px] text-foreground leading-snug",
						tail === "bottom" && "mx-auto",
					)}
				>
					{children}
					{tail === "left" && (
						<span
							aria-hidden
							className="absolute bottom-4 -left-[6px] size-3 rotate-45 rounded-[2px] bg-card shadow-[-1px_1px_0_0_oklch(0_0_0/0.06)]"
						/>
					)}
					{tail === "bottom" && (
						<span
							aria-hidden
							className="absolute -bottom-[6px] left-1/2 size-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-card shadow-[1px_1px_0_0_oklch(0_0_0/0.06)]"
						/>
					)}
				</motion.div>
			</AnimatePresence>
		</div>
	);
}

/** Tiny static face, used as the logo mark. */
export function MascotMark({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 40 40" className={className} aria-hidden="true">
			<path
				d="M20 4 C30 4 37 11 37 21 C37 31 30 36 20 36 C10 36 3 31 3 21 C3 11 10 4 20 4 Z"
				fill="var(--brand)"
			/>
			<ellipse cx="14.5" cy="19" rx="3.6" ry="4.2" fill="white" />
			<ellipse cx="25.5" cy="19" rx="3.6" ry="4.2" fill="white" />
			<circle cx="15" cy="19.6" r="1.9" fill="var(--foreground)" />
			<circle cx="26" cy="19.6" r="1.9" fill="var(--foreground)" />
			<path
				d="M16.5 26 Q20 28.8 23.5 26"
				stroke="var(--foreground)"
				strokeWidth="1.8"
				strokeLinecap="round"
				fill="none"
			/>
		</svg>
	);
}
