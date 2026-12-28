'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useSession } from '@/hooks/useSession';
import useToast from '@/hooks/useToast';
import { useCurrentUser } from '@/hooks/api/useUsers';
import { useNeedsOnboarding } from '@/hooks/api/useOnboarding';
import { isOnboardingAllowedPath, SIGNUP_CHECK_PATH } from '@/constants/onboarding';
import { buildLoginPath, rememberPostLoginRedirect } from '@/util/postLoginRedirect';
import { supabase } from '@/lib/supabaseClient';
import { isRecoverySessionActive, signOutRecoverySession, subscribeRecoverySession } from '@/util/recoverySession';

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

const RESET_PASSWORD_PATH = '/auth/reset-password';

const ClientAuthWrapper = ({ children }: { children: React.ReactNode }) => {
	const pathname = usePathname();
	const router = useRouter();
	const { loading, isLoggedIn } = useSession();
	const { showToast } = useToast();
	const searchParams = useSearchParams();
	const pathIsPublic = isPublicPath(pathname);
	// ?loggedOut=1 예외는 로그아웃 직후 랜딩하는 /login 공개 경로에만 한정 (보호 경로·온보딩 가드 우회 차단)
	const isLoggedOut = pathname === '/login' && searchParams.get('loggedOut') === '1';
	const isLoggingOut = typeof window !== 'undefined' && localStorage.getItem('isLoggingOut') === '1';

	const [ready, setReady] = useState(false);

	// recovery(비밀번호 재설정) 세션 표시. 다른 탭에서 바뀌어도 반영한다.
	const [recoveryActive, setRecoveryActive] = useState(false);
	const [recoveryChecked, setRecoveryChecked] = useState(false);
	const recoverySignOutRef = useRef(false);
	const recoveryFailedRef = useRef(false);
	const [recoverySignOutFailed, setRecoverySignOutFailed] = useState(false);
	const [recoveryRetryKey, setRecoveryRetryKey] = useState(0);

	useEffect(() => {
		const sync = () => setRecoveryActive(isRecoverySessionActive());
		sync();
		setRecoveryChecked(true);
		return subscribeRecoverySession(sync);
	}, []);

	const isRecoveryIsolated = recoveryActive && pathname !== RESET_PASSWORD_PATH;

	useEffect(() => {
		if (!isRecoveryIsolated) {
			recoveryFailedRef.current = false;
			setRecoverySignOutFailed(false);
			return;
		}
		if (recoverySignOutRef.current || recoveryFailedRef.current) return;
		recoverySignOutRef.current = true;

		void signOutRecoverySession(() => supabase.auth.signOut()).then((signedOut) => {
			recoverySignOutRef.current = false;
			if (signedOut) {
				setRecoveryActive(isRecoverySessionActive());
				router.replace('/login?loggedOut=1');
				return;
			}
			// 재시도까지 실패: 표시는 남겨 두고, 이 화면에서는 다시 시도하지 않아 리다이렉트 반복을 막는다.
			recoveryFailedRef.current = true;
			setRecoverySignOutFailed(true);
			console.error('비밀번호 재설정 세션 로그아웃에 실패했어요.');
		});
	}, [isRecoveryIsolated, router, recoveryRetryKey]);

	const handleRecoveryRetry = () => {
		// 진행 중이거나 실패 상태가 아니면 무시 (중복 클릭 방지)
		if (recoverySignOutRef.current || !recoveryFailedRef.current) return;
		recoveryFailedRef.current = false;
		setRecoverySignOutFailed(false);
		setRecoveryRetryKey((key) => key + 1);
	};

	const isAdminPath = pathname?.startsWith('/admin');
	const {
		needsOnboarding,
		isLoading: onboardingLoading,
		isError: onboardingError,
		refetch: refetchOnboarding,
	} = useNeedsOnboarding(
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
				// 로그인 뒤 원래 페이지로 돌아올 수 있게 현재 경로(쿼리 포함)를 넘긴다. 내부 상대 경로만 허용된다.
				const search = searchParams.toString();
				const returnPath = pathname ? `${pathname}${search ? `?${search}` : ''}` : null;
				rememberPostLoginRedirect(returnPath);
				const loginPath = buildLoginPath(returnPath);
				setTimeout(() => {
					router.replace(loginPath);
				}, 100);
				return;
			}

			setReady(true);
		}
	}, [loading, isLoggedIn, pathname, pathIsPublic, router, showToast, isLoggedOut, isLoggingOut, searchParams]);

	useEffect(() => {
		if (loading || onboardingLoading || onboardingError || !isLoggedIn || isLoggingOut || isLoggedOut) return;
		if (!pathname || isOnboardingAllowedPath(pathname)) return;

		if (needsOnboarding) {
			router.replace(SIGNUP_CHECK_PATH);
		}
	}, [loading, onboardingLoading, onboardingError, isLoggedIn, needsOnboarding, pathname, router, isLoggingOut, isLoggedOut]);

	// recovery 세션은 재설정 페이지 밖에서 화면을 보여 주지 않는다.
	if (!recoveryChecked) return null;
	if (isRecoveryIsolated) {
		// 로그아웃이 재시도까지 실패하면 빈 화면에 머물지 않도록 안내와 다시 시도 버튼을 보여 준다.
		if (recoverySignOutFailed) {
			return (
				<div className="flex flex-col items-center justify-center min-h-screen gap-4 px-4 text-center" role="alert">
					<p className="text-sm text-gray-300">비밀번호 재설정 세션을 정리하지 못했어요. 잠시 후 다시 시도해주세요.</p>
					<button
						type="button"
						onClick={handleRecoveryRetry}
						className="px-4 py-2 rounded-md border border-gray-500 text-sm hover:bg-gray-500/10"
					>
						다시 시도
					</button>
				</div>
			);
		}
		return null;
	}

	if (isLoggingOut || isLoggedOut) return <>{children}</>;

	// 온보딩 상태 조회 실패 시 fail-closed: 보호 경로 통과 차단
	if (isLoggedIn && onboardingError && pathname && !pathIsPublic && !isOnboardingAllowedPath(pathname)) {
		return (
			<div className="flex flex-col items-center justify-center min-h-screen gap-4 px-4 text-center">
				<p className="text-sm text-gray-300">계정 상태를 확인하지 못했어요. 잠시 후 다시 시도해주세요.</p>
				<button
					type="button"
					onClick={() => refetchOnboarding()}
					className="px-4 py-2 rounded-md border border-gray-500 text-sm hover:bg-gray-500/10"
				>
					다시 시도
				</button>
			</div>
		);
	}

	if (isAdminPath) {
		// 로그인한 일반 사용자(USER)도 여기서 막지 않는다: /admin 레이아웃의 AdminAccessGuard가 '권한 없음' 화면을 보여준다.
		// 비로그인은 위 effect가 /login으로 보낸다.
		if (!isLoggedIn || onboardingLoading || onboardingError || needsOnboarding || userLoading || !user) {
			return null;
		}
	}

	if (isLoggedIn && onboardingLoading && pathname && !isOnboardingAllowedPath(pathname)) return null;

	if (isLoggedIn && needsOnboarding && pathname && !isOnboardingAllowedPath(pathname)) return null;

	if (!ready && !pathIsPublic && !pathname?.startsWith('/signup')) return null;

	return <>{children}</>;
};

export default ClientAuthWrapper;
