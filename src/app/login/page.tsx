import { Suspense } from "react";
import Card from "@/components/Card";
import LoginClient from "./components/LoginClient";

const LoginPage = () => {
	return (
		<Card>
			{/* LoginClient가 useSearchParams를 쓰므로 Suspense로 감싼다 */}
			<Suspense fallback={null}>
				<LoginClient />
			</Suspense>
		</Card>
	)
}

export default LoginPage;
