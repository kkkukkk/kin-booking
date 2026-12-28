import { Suspense } from "react";
import Card from "@/components/Card";
import LoginClient from "./components/LoginClient";

const LoginPage = () => {
	return (
		<Card>
			{/* LoginClient가 useSearchParams를 쓰므로 Suspense로 감싼다 */}
			<Suspense
				fallback={
					<div className="min-h-[40vh] flex flex-col items-center justify-center gap-3 px-4" role="status" aria-live="polite">
						<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-current opacity-60" aria-hidden="true" />
						<p className="text-sm text-center opacity-70">확인하는 중이에요…</p>
					</div>
				}
			>
				<LoginClient />
			</Suspense>
		</Card>
	)
}

export default LoginPage;
