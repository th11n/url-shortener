"use client";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@url-shortener/ui/components/dropdown-menu";
import { LayoutGrid, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MascotMark } from "@/components/mascot";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export default function Header() {
	const { data: session, isPending } = authClient.useSession();
	// The session is only known on the client; render the placeholder until mounted to avoid a hydration mismatch.
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	const pathname = usePathname();
	const router = useRouter();
	const user = session?.user;
	const initials = (user?.name || user?.email || "?")
		.split(/\s+/)
		.map((p) => p[0])
		.join("")
		.slice(0, 2)
		.toUpperCase();

	return (
		<header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
			<div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
				<Link
					href="/"
					aria-label="Home"
					className="-ml-1.5 flex size-10 items-center justify-center rounded-xl outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
				>
					<MascotMark className="size-7" />
				</Link>

				<nav className="flex items-center gap-1.5">
					{!mounted || isPending ? (
						<div className="h-9 w-24 animate-pulse rounded-full bg-muted" />
					) : user ? (
						<>
							<Link
								href="/dashboard"
								className={cn(
									"flex h-9 items-center gap-2 rounded-full ps-3.5 pe-4 font-medium text-sm transition-colors hover:bg-accent",
									pathname.startsWith("/dashboard") && "bg-accent",
								)}
							>
								<LayoutGrid size={16} strokeWidth={2} absoluteStrokeWidth />
								My links
							</Link>
							<DropdownMenu>
								<DropdownMenuTrigger
									aria-label="Account menu"
									className="ml-1 flex size-9 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand-foreground text-xs outline-none transition-shadow hover:ring-2 hover:ring-brand/40 focus-visible:ring-2 focus-visible:ring-ring"
								>
									{initials}
								</DropdownMenuTrigger>
								<DropdownMenuContent
									align="end"
									className="w-60 overscroll-contain rounded-2xl p-1.5"
								>
									<DropdownMenuLabel className="px-2.5 py-2 font-normal">
										<div className="truncate font-medium text-sm">
											{user.name}
										</div>
										<div className="truncate text-muted-foreground text-xs">
											{user.email}
										</div>
									</DropdownMenuLabel>
									<DropdownMenuSeparator />
									<DropdownMenuItem
										className="cursor-pointer rounded-xl px-2.5 py-2"
										onClick={() =>
											authClient.signOut({
												fetchOptions: { onSuccess: () => router.push("/") },
											})
										}
									>
										<LogOut size={16} strokeWidth={1.5} absoluteStrokeWidth />
										Log out
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</>
					) : (
						<>
							<Link
								href="/login"
								className="flex h-9 items-center rounded-full px-4 font-medium text-sm transition-colors hover:bg-accent"
							>
								Log in
							</Link>
							<Link
								href={{ pathname: "/login", query: { mode: "signup" } }}
								className="flex h-9 items-center rounded-full bg-primary px-4 font-medium text-primary-foreground text-sm transition-colors hover:bg-primary/90"
							>
								Sign up free
							</Link>
						</>
					)}
				</nav>
			</div>
		</header>
	);
}
