import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Outfit } from "next/font/google";
import "@url-shortener/ui/globals.css";
import Providers from "@/components/providers";

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin", "latin-ext"],
});
const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});
const outfit = Outfit({
	variable: "--font-outfit",
	subsets: ["latin", "latin-ext"],
	weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
	title: "Long links, made tiny",
	description:
		"Paste a long link, get a short one you can share anywhere. Free, with live click stats.",
};

export const viewport: Viewport = {
	themeColor: "#fbf8f3",
};

export default function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang="en" suppressHydrationWarning>
			<body
				className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} bg-background text-foreground antialiased`}
			>
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
