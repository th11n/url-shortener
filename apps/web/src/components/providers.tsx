"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Toaster } from "@url-shortener/ui/components/sonner";
import { queryClient } from "@/utils/orpc";
import ClaimAnonymousLinks from "./claim-links";
import { ThemeProvider } from "./theme-provider";
export default function Providers({ children }: { children: React.ReactNode }) {
	return (
		<ThemeProvider
			attribute="class"
			forcedTheme="light"
			disableTransitionOnChange
		>
			<QueryClientProvider client={queryClient}>
				{children}
				<ClaimAnonymousLinks />
				<ReactQueryDevtools />
			</QueryClientProvider>
			<Toaster
				position="bottom-center"
				toastOptions={{ className: "!rounded-2xl" }}
			/>
		</ThemeProvider>
	);
}
