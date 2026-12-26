"use client";

import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import Header from "@/components/header";
import {
	type Gaze,
	Mascot,
	type MascotMood,
	SpeechBubble,
} from "@/components/mascot";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";
type Field = "name" | "email" | "password";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(
	mode: Mode,
	v: Record<Field, string>,
): Partial<Record<Field, string>> {
	const e: Partial<Record<Field, string>> = {};
	if (mode === "signup" && v.name.trim().length < 2)
		e.name = "Tell me what to call you (2+ characters).";
	if (!EMAIL.test(v.email.trim()))
		e.email = "That email looks off. Something like you@example.com.";
	if (v.password.length < 8) e.password = "Use at least 8 characters.";
	return e;
}

export default function LoginPage() {
	return (
		<Suspense>
			<Login />
		</Suspense>
	);
}

function Login() {
	const router = useRouter();
	const params = useSearchParams();
	const { data: session, isPending } = authClient.useSession();

	const [mode, setMode] = useState<Mode>(
		params.get("mode") === "signup" ? "signup" : "signin",
	);
	const [values, setValues] = useState<Record<Field, string>>({
		name: "",
		email: "",
		password: "",
	});
	const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
	const [focus, setFocus] = useState<Field | null>(null);
	const [showPw, setShowPw] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [serverError, setServerError] = useState<string | null>(null);

	useEffect(() => {
		if (!isPending && session?.user) router.replace("/dashboard");
	}, [isPending, session, router]);

	const errors = validate(mode, values);
	const visibleError = (f: Field) => (touched[f] ? errors[f] : undefined);

	const { mood, message, gaze } = ((): {
		mood: MascotMood;
		message: React.ReactNode;
		gaze: Gaze | null;
	} => {
		const len = values[focus ?? "email"]?.length ?? 0;
		const typing: Gaze = { x: 0.35 + (Math.min(len, 30) / 30) * 0.6, y: 0.35 };
		if (submitting)
			return {
				mood: "thinking",
				message: "Checking with the bouncer…",
				gaze: { x: -0.4, y: -0.7 },
			};
		if (serverError) return { mood: "sad", message: serverError, gaze: null };
		if (focus === "password")
			return showPw
				? {
						mood: "curious",
						message: "Ooh, peeking! I won't tell anyone.",
						gaze: typing,
					}
				: { mood: "shy", message: "I'm not looking, promise!", gaze: null };
		if (focus && visibleError(focus))
			return { mood: "confused", message: visibleError(focus), gaze: typing };
		if (focus === "name")
			return {
				mood: "smile",
				message: values.name
					? `Nice to meet you, ${values.name.split(" ")[0]}!`
					: "What should I call you?",
				gaze: typing,
			};
		if (focus === "email")
			return {
				mood: "listen",
				message: "Your email, please. I'll never spam you.",
				gaze: typing,
			};
		return mode === "signin"
			? {
					mood: "idle",
					message: "Welcome back! Your links missed you.",
					gaze: null,
				}
			: {
					mood: "smile",
					message: "Yay, a new friend! It takes 20 seconds.",
					gaze: null,
				};
	})();

	const switchMode = (m: Mode) => {
		setMode(m);
		setServerError(null);
		setTouched({});
		const url = new URL(window.location.href);
		url.searchParams.set("mode", m);
		window.history.replaceState(null, "", url);
	};

	const onSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setTouched({ name: true, email: true, password: true });
		setServerError(null);
		if (Object.keys(errors).length) return;
		setSubmitting(true);
		const handlers = {
			onSuccess: () => {
				toast.success(
					mode === "signin"
						? "Welcome back!"
						: "Account created. Welcome aboard!",
				);
				router.push("/dashboard");
			},
			onError: (ctx: { error: { message?: string; statusText?: string } }) => {
				setServerError(
					ctx.error.message ||
						(mode === "signin"
							? "That email and password don't match."
							: ctx.error.statusText) ||
						"Something went wrong. Please try again.",
				);
				setSubmitting(false);
			},
		};
		if (mode === "signin") {
			await authClient.signIn.email(
				{ email: values.email.trim(), password: values.password },
				handlers,
			);
		} else {
			await authClient.signUp.email(
				{
					name: values.name.trim(),
					email: values.email.trim(),
					password: values.password,
				},
				handlers,
			);
		}
	};

	const bind = (f: Field) => ({
		value: values[f],
		onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
			setValues((v) => ({ ...v, [f]: e.target.value }));
			if (serverError) setServerError(null);
		},
		onFocus: () => setFocus(f),
		onBlur: () => {
			setFocus(null);
			if (values[f]) setTouched((t) => ({ ...t, [f]: true }));
		},
	});

	return (
		<div className="min-h-dvh">
			<Header />
			<main className="mx-auto grid max-w-5xl items-center gap-6 px-4 pt-4 pb-16 sm:px-6 md:min-h-[calc(100dvh-64px)] md:grid-cols-[1fr_440px] md:gap-12 md:py-10">
				{/* Snip */}
				<div className="flex items-end justify-center gap-3 md:flex-col md:items-center md:gap-5">
					<SpeechBubble
						messageKey={typeof message === "string" ? message : `${mood}`}
						tail="bottom"
						className="order-2 max-w-[260px] md:order-1 md:max-w-xs"
					>
						{message}
					</SpeechBubble>
					<div className="order-1 w-24 shrink-0 md:order-2 md:w-56">
						<Mascot mood={mood} gaze={gaze} className="w-full" />
					</div>
				</div>

				{/* form */}
				<div className="surface-raised rounded-[28px] bg-card p-6 sm:p-8">
					<div
						role="tablist"
						aria-label="Account"
						className="grid grid-cols-2 rounded-[16px] bg-muted p-1"
					>
						{(["signin", "signup"] as const).map((m) => (
							<button
								key={m}
								type="button"
								role="tab"
								aria-selected={mode === m}
								onClick={() => switchMode(m)}
								className="relative h-10 rounded-[12px] font-medium text-[15px] transition-colors aria-selected:text-foreground aria-[selected=false]:text-muted-foreground"
							>
								{mode === m && (
									<motion.span
										layoutId="auth-tab"
										transition={{ type: "spring", stiffness: 500, damping: 38 }}
										className="surface absolute inset-0 rounded-[12px] bg-card"
									/>
								)}
								<span className="relative">
									{m === "signin" ? "Log in" : "Sign up"}
								</span>
							</button>
						))}
					</div>

					<h1 className="mt-6 font-display font-semibold text-[26px] tracking-tight">
						{mode === "signin"
							? "Welcome back"
							: "Create your free account"}
					</h1>
					<p className="mt-1 text-[15px] text-muted-foreground">
						{mode === "signin"
							? "Pick up where you left off."
							: "Keep every link in one place and watch clicks roll in."}
					</p>

					<form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
						{mode === "signup" && (
							<TextField
								label="Your name"
								autoComplete="name"
								placeholder="Alex Doe"
								error={visibleError("name")}
								{...bind("name")}
							/>
						)}
						<TextField
							label="Email"
							type="email"
							inputMode="email"
							autoComplete="email"
							placeholder="you@example.com"
							error={visibleError("email")}
							{...bind("email")}
						/>
						<TextField
							label="Password"
							type={showPw ? "text" : "password"}
							autoComplete={
								mode === "signin" ? "current-password" : "new-password"
							}
							placeholder={
								mode === "signup" ? "At least 8 characters" : "Your password"
							}
							error={visibleError("password")}
							{...bind("password")}
							trailing={
								<button
									type="button"
									onMouseDown={(e) => e.preventDefault()}
									onClick={() => setShowPw((s) => !s)}
									aria-label={showPw ? "Hide password" : "Show password"}
									className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
								>
									{showPw ? (
										<EyeOff size={18} strokeWidth={1.5} absoluteStrokeWidth />
									) : (
										<Eye size={18} strokeWidth={1.5} absoluteStrokeWidth />
									)}
								</button>
							}
						/>

						{serverError && (
							<p
								role="alert"
								className="rounded-[14px] bg-destructive/10 px-4 py-3 text-[14px] text-destructive"
							>
								{serverError}
							</p>
						)}

						<button
							type="submit"
							disabled={submitting}
							className="flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-brand ps-5 pe-[18px] font-display font-semibold text-[16px] text-brand-foreground outline-none transition-[background-color,transform] hover:bg-brand-strong focus-visible:ring-4 focus-visible:ring-brand/30 active:scale-[0.99] disabled:opacity-70"
						>
							{submitting ? (
								<Loader2
									size={18}
									strokeWidth={2.5}
									absoluteStrokeWidth
									className="animate-spin"
								/>
							) : null}
							{submitting
								? mode === "signin"
									? "Logging in"
									: "Creating account"
								: mode === "signin"
									? "Log in"
									: "Create account"}
							{!submitting && (
								<ArrowRight size={18} strokeWidth={2.5} absoluteStrokeWidth />
							)}
						</button>
					</form>

					<p className="mt-6 text-center text-[14px] text-muted-foreground">
						{mode === "signin" ? "New here? " : "Already have an account? "}
						<button
							type="button"
							onClick={() =>
								switchMode(mode === "signin" ? "signup" : "signin")
							}
							className="font-medium text-foreground underline underline-offset-4 hover:text-brand-strong"
						>
							{mode === "signin" ? "Create a free account" : "Log in"}
						</button>
					</p>
				</div>
			</main>
		</div>
	);
}

function TextField({
	label,
	error,
	trailing,
	className,
	...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
	label: string;
	error?: string;
	trailing?: React.ReactNode;
}) {
	const id = useId();
	return (
		<div className={className}>
			<label htmlFor={id} className="mb-1.5 block font-medium text-[14px]">
				{label}
			</label>
			<div
				className={cn(
					"flex h-12 items-center rounded-[16px] border bg-background ps-4 pe-1.5 transition-[border-color,box-shadow] focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/20",
					error ? "border-destructive/60" : "border-input",
				)}
			>
				<input
					id={id}
					aria-invalid={!!error || undefined}
					aria-describedby={error ? `${id}-err` : undefined}
					className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/60"
					{...props}
				/>
				{trailing}
			</div>
			{error && (
				<p id={`${id}-err`} className="mt-1.5 text-[13px] text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}
