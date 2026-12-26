import { createAuthClient } from "better-auth/react";
import { SERVER_ORIGIN } from "@/lib/origin";

export const authClient = createAuthClient({
	baseURL: `${SERVER_ORIGIN}/rpc/v1/auth`,
});
