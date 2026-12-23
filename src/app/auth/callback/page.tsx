'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import useToast from '@/hooks/useToast';
import EmailAuthCallback from './components/EmailAuthCallback';
import SocialAuthCallback from './components/SocialAuthCallback';

const AuthCallbackRouter = () => {
	const searchParams = useSearchParams();
	const router = useRouter();
	const { showToast } = useToast();
	const source = searchParams.get('source');

	useEffect(() => {
		if (!source || (source !== 'email' && source !== 'kakao' && source !== 'google')) {
			showToast({
				message: '비정상 접근이에요. 로그인 화면으로 이동합니다.',
				iconType: 'error',
				autoCloseTime: 3000,
			});
			router.replace('/login');
		}
	}, [source, router, showToast]);

	if (source === 'email') return <EmailAuthCallback />;
	if (source === 'kakao') return <SocialAuthCallback providerLabel="카카오" />;
	if (source === 'google') return <SocialAuthCallback providerLabel="구글" />;

	return null;
};

const AuthCallbackFallback = () => (
	<div className="min-h-[40vh] flex flex-col items-center justify-center gap-3 px-4">
		<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500" />
		<p className="text-sm text-gray-500 text-center">로그인 처리 중이에요…</p>
	</div>
);

const AuthCallbackPage = () => (
	<Suspense fallback={<AuthCallbackFallback />}>
		<AuthCallbackRouter />
	</Suspense>
);

export default AuthCallbackPage;
