'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';
import { resolvePostLoginPath, TARGET_EMAIL_NOT_VERIFIED_PATH } from '@/api/onboarding';
import useToast from '@/hooks/useToast';
import { resolveRedirectAfterLogin } from '@/util/postLoginRedirect';
import { clearRecoverySession } from '@/util/recoverySession';
import { logAuthError, toAuthErrorCode } from '@/api/authErrorLog';
import { signOutUnverifiedSocialSession, UNVERIFIED_SOCIAL_SIGNOUT_FAILED_MESSAGE } from '@/api/unverifiedSocialSignOut';
import { bindLinkResume, clearLinkResume } from '@/util/linkResume';
import { getSignupMethodFromSession } from '@/api/onboarding';
import { SIGNUP_CHECK_PATH } from '@/constants/onboarding';

const providerFromLabel = (label: string): 'kakao' | 'google' | null => {
	if (label === '카카오') return 'kakao';
	if (label === '구글') return 'google';
	return null;
};

interface SocialAuthCallbackProps {
	providerLabel: string;
}

const SocialAuthCallback = ({ providerLabel }: SocialAuthCallbackProps) => {
	const router = useRouter();
	const { showToast } = useToast();

	useEffect(() => {
		let finished = false;

		const completeLogin = async (session: Session) => {
			if (finished) return;
			finished = true;
			// 소셜 로그인이 끝났으면 남아 있을 수 있는 recovery 표시를 정리한다.
			clearRecoverySession();

			try {
				const nextPath = await resolvePostLoginPath(session);
				if (nextPath === TARGET_EMAIL_NOT_VERIFIED_PATH) {
					clearLinkResume();
					showToast({
						message: '이메일 인증이 완료되지 않은 계정이에요. 인증 메일을 확인하거나 관리자에게 문의해 주세요.',
						iconType: 'error',
						autoCloseTime: 5000,
					});
					// 연동되지 않은 소셜 세션이 남지 않도록 로그아웃한 뒤 로그인 화면으로 보낸다.
					const signedOut = await signOutUnverifiedSocialSession();
					if (!signedOut) {
						showToast({
							message: UNVERIFIED_SOCIAL_SIGNOUT_FAILED_MESSAGE,
							iconType: 'error',
							autoCloseTime: 5000,
						});
					}
					router.replace('/login');
					return;
				}
				if (nextPath === SIGNUP_CHECK_PATH) {
					bindLinkResume(getSignupMethodFromSession(session), session.user.id);
				} else {
					clearLinkResume();
				}
				// 기본 경로가 홈일 때만, 로그인 전에 저장해 둔 검증된 내부 경로로 돌아간다
				router.replace(resolveRedirectAfterLogin(nextPath));
			} catch (error) {
				const notActive = error instanceof Error && error.message === 'Account is not active';
				void logAuthError({
					eventType: notActive ? 'social_login_blocked' : 'social_login_failed',
					provider: providerFromLabel(providerLabel),
					errorCode: notActive ? 'ACCOUNT_NOT_ACTIVE' : toAuthErrorCode(error, 'POST_LOGIN_FAILED'),
					metadata: { source: 'auth_callback', stage: 'post_login', flow: 'social_login' },
				});
				if (notActive) {
					showToast({
						message: '비활성화(탈퇴 등)된 계정이에요. 관리자에게 문의해주세요.',
						iconType: 'error',
						autoCloseTime: 3000,
					});
				} else {
					showToast({
						message: `${providerLabel} 로그인 처리 중 오류가 발생했어요.`,
						iconType: 'error',
						autoCloseTime: 3000,
					});
				}
				router.replace('/login');
			}
		};

		const failLogin = (reason: string) => {
			if (finished) return;
			finished = true;
			void logAuthError({
				eventType: 'social_login_failed',
				provider: providerFromLabel(providerLabel),
				errorCode: reason,
				metadata: { source: 'auth_callback', stage: 'session', reason, flow: 'social_login' },
			});
			showToast({
				message: `${providerLabel} 로그인에 실패했어요. 다시 시도해주세요.`,
				iconType: 'error',
				autoCloseTime: 3000,
			});
			router.replace('/login');
		};

		const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
			if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session) {
				completeLogin(session);
			}
		});

		supabase.auth.getSession().then(({ data: { session }, error }) => {
			if (error) {
				failLogin('SESSION_ERROR');
				return;
			}
			if (session) {
				completeLogin(session);
			}
		});

		const timeout = window.setTimeout(() => {
			if (!finished) failLogin('SESSION_TIMEOUT');
		}, 8000);

		return () => {
			subscription.unsubscribe();
			window.clearTimeout(timeout);
		};
	}, [router, showToast, providerLabel]);

	return (
		<div className="min-h-[40vh] flex flex-col items-center justify-center gap-3 px-4">
			<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
			<p className="text-sm text-gray-500 text-center">
				{providerLabel} 로그인 처리 중이에요…
			</p>
		</div>
	);
};

export default SocialAuthCallback;
