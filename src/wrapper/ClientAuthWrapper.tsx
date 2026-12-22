'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSession } from '@/hooks/useSession';
import useToast from '@/hooks/useToast';
import { useCurrentUser } from '@/hooks/api/useUsers';
import { useNeedsOnboarding } from '@/hooks/api/useOnboarding';
import { isOnboardingAllowedPath, SIGNUP_CHECK_PATH } from '@/constants/onboarding';

/** 비로그인 열람 가능. `/events/:id/reservation` 등은 제외 */
const isPublicPath = (pathname: string | null | undefined) => {
	if (!pathname) return false;
	if (
		pathname === '/' ||
		pathname === '/about' ||
		pathname === '/terms' ||
		pathname === '/maintenance' ||
		pathname === '/login' ||
		pathname === '/auth/find' ||
		pathname === '/auth/callback' ||
		pathname === '/auth/reset-password'
	) {
		return true;
	}
	if (pathname.startsWith('/auth/')) return true;
	// 공연 목록·상세만 공개 (예매는 로그인 필요)
	if (pathname === '/events' || /^\/events\/[^/]+$/.test(pathname)) return true;
	return false;
};

const ClientAuthWrapper = ({ children }: { children: React.ReactNode }) => {
	const pathname = usePathname();
	const router = useRouter();
	const { loading, isLoggedIn } = useSession();
	const { showToast } = useToast();
	const searchParams = useSearchParams();
	const isLoggedOut = searchParams.get('loggedOut') === '1';
	const isLoggingOut = typeof window !== 'undefined' && localStorage.getItem('isLoggingOut') === '1';

	const [ready, setReady] = useState(false);
	const pathIsPublic = isPublicPath(pathname);

	const isAdminPath = pathname?.startsWith('/admin');
	const { needsOnboarding, isLoading: onboardingLoading } = useNeedsOnboarding(
		isLoggedIn && !isLoggingOut && !isLoggedOut,
	);
	const { data: user, isLoading: userLoading } = useCurrentUser();

	useEffect(() => {
		if (!loading) {
			if (isLoggingOut || isLoggedOut) {
				setReady(true);
				return;
			}

			if (!isLoggedIn && pathname === '/register') {
				showToast({
					// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
					// message: '이메일 회원가입은 종료됐어요. 카카오 또는 구글로 시작해주세요.',
					message: '이메일 회원가입은 종료됐어요. 카카오로 시작해주세요.',
					iconType: 'warning',
					autoCloseTime: 4000,
				});
				setTimeout(() => {
					router.replace('/login');
				}, 100);
				return;
			}

			if (!isLoggedIn && pathname?.startsWith('/signup')) {
				showToast({
					message: '로그인 후 이용할 수 있어요.',
					iconType: 'error',
					autoCloseTime: 3000,
				});
				setTimeout(() => {
					router.replace('/login');
				}, 100);
				return;
			}

			if (!isLoggedIn && !pathIsPublic) {
				showToast({
					message: '접근 정보가 없거나 만료됐어요. 이용을 원하시면 로그인해주세요.',
					iconType: 'error',
					autoCloseTime: 3000,
				});
				setTimeout(() => {
					router.replace('/login');
				}, 100);
				return;
			}

			setReady(true);
		}
	}, [loading, isLoggedIn, pathname, pathIsPublic, router, showToast, isLoggedOut, isLoggingOut]);

	useEffect(() => {
		if (loading || onboardingLoading || !isLoggedIn || isLoggingOut || isLoggedOut) return;
		if (!pathname || isOnboardingAllowedPath(pathname)) return;

		if (needsOnboarding) {
			router.replace(SIGNUP_CHECK_PATH);
		}
	}, [loading, onboardingLoading, isLoggedIn, needsOnboarding, pathname, router, isLoggingOut, isLoggedOut]);

	if (isLoggingOut || isLoggedOut) return <>{children}</>;

	if (isAdminPath) {
		// 로그인한 일반 사용자(USER)도 여기서 막지 않는다: /admin 레이아웃의 AdminAccessGuard가 '권한 없음' 화면을 보여준다.
		// 비로그인은 위 effect가 /login으로 보낸다.
		if (!isLoggedIn || onboardingLoading || needsOnboarding || userLoading || !user) {
			return null;
		}
	}

	if (isLoggedIn && onboardingLoading && pathname && !isOnboardingAllowedPath(pathname)) return null;

	if (isLoggedIn && needsOnboarding && pathname && !isOnboardingAllowedPath(pathname)) return null;

	if (!ready && !pathIsPublic && !pathname?.startsWith('/signup')) return null;

	return <>{children}</>;
};

export default ClientAuthWrapper;
