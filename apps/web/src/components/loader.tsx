"use client";

import { Mascot } from "@/components/mascot";

export default function Loader({
	label = "Loading…",
	fullScreen = false,
}: {
	label?: string;
	fullScreen?: boolean;
}) {
	return (
		<output
			className={`${fullScreen ? "min-h-dvh" : "py-24"} flex flex-col items-center justify-center gap-3 px-4`}
		>
			<Mascot mood="thinking" gaze={{ x: -0.5, y: -0.7 }} className="w-24" />
			<p className="text-[15px] text-muted-foreground">{label}</p>
		</output>
	);
}
