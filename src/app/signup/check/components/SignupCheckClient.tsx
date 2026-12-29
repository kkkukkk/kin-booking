'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import { supabase } from '@/lib/supabaseClient';
import useToast from '@/hooks/useToast';
import { useSession } from '@/hooks/useSession';
import { onboardingStatusQueryKey, useOnboardingStatus } from '@/hooks/api/useOnboarding';
import { canonicalUserIdQueryKey } from '@/hooks/api/useCanonicalUser';
import { getSignupMethodFromSession, prepareSocialLoginSession } from '@/api/onboarding';
import { SIGNUP_ONBOARDING_PATH } from '@/constants/onboarding';
import { setPendingSocialAuthId, clearPendingSocialAuthId } from '@/constants/authMapping';
import { isOnboardingComplete } from '@/types/model/onboarding';
import { resolveRedirectAfterLogin } from '@/util/postLoginRedirect';
import { SignupMethod } from '@/types/model/signupMethod';
import { fadeSlideDownSm, tabs } from '@/types/ui/motionVariants';
import { authSoftPanelClass } from '@/util/onboardingUi';
import AnimatedText from '@/components/base/AnimatedText';
import Button from '@/components/base/Button';
import { KakaoIcon } from '@/components/icon/KakaoIcon';
import { GoogleIcon } from '@/components/icon/GoogleIcon';
import SignupLinkForm from './SignupLinkForm';
import { clearLinkResume, readLinkResumeRecord } from '@/util/linkResume';
import { signOutUnverifiedSocialSession, UNVERIFIED_SOCIAL_SIGNOUT_FAILED_MESSAGE } from '@/api/unverifiedSocialSignOut';
import clsx from 'clsx';

const PROVIDER_LABEL: Record<SignupMethod, string> = {
	kakao: '카카오',
	google: '구글',
	email: '이메일',
};

// 공용 tabs 애니메이션은 유지하고, 이 화면의 전환 시간만 65%로 줄인다.
const signupCheckPanelVariants = {
	...tabs,
	animate: {
		...tabs.animate,
		transition: { ...tabs.animate.transition, duration: tabs.animate.transition.duration * 0.65 },
	},
	exit: {
		...tabs.exit,
		transition: { ...tabs.exit.transition, duration: tabs.exit.transition.duration * 0.65 },
	},
};

type CheckView = 'signup' | 'link' | null;

const SignupCheckClient = () => {
	const router = useRouter();
	const queryClient = useQueryClient();
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const { session, loading: sessionLoading } = useSession();
	const { data: onboardingStatus, isLoading: statusLoading, isError: statusError, refetch: refetchStatus } = useOnboardingStatus(!!session);
	const [view, setView] = useState<CheckView>(null);
	const [recovering, setRecovering] = useState(true);
	const [finding, setFinding] = useState(false);
	const [resumeNotice, setResumeNotice] = useState(false);
	const resumeCheckedRef = useRef(false);
	const { showToast } = useToast();
	const isBusy = sessionLoading || statusLoading || recovering || !session;

	const handleFindModeChange = useCallback((next: boolean) => {
		setFinding(next);
	}, []);

	// 비밀번호 재설정 후 카카오로 다시 로그인해 돌아온 경우 기존 계정 연동 패널을 연다.
	useEffect(() => {
		if (isBusy || statusError || resumeCheckedRef.current || !session) return;
		resumeCheckedRef.current = true;
		const resume = readLinkResumeRecord();
		if (!resume) return;
		const method = getSignupMethodFromSession(session);
		if (
			method === resume.provider &&
			(!resume.socialAuthId || resume.socialAuthId === session.user.id)
		) {
			setView('link');
			setResumeNotice(true);
		}
		// 복귀 표시는 한 번만 사용한다.
		clearLinkResume();
	}, [isBusy, session, statusError]);


	useEffect(() => {
		let cancelled = false;

		const runCheckPageSync = async () => {
			if (sessionLoading || statusLoading || !onboardingStatus || !session) {
				setRecovering(false);
				return;
			}

			const signupMethod = getSignupMethodFromSession(session);

			setRecovering(true);

			try {
				const status =
					signupMethod !== 'email' && session.user.email
						? await prepareSocialLoginSession(session)
						: onboardingStatus;

				if (cancelled) return;

				if (status.socialMappingReason === 'TARGET_EMAIL_NOT_VERIFIED') {
					showToast({
						message: '이메일 인증이 완료되지 않은 계정이에요. 인증 메일을 확인하거나 관리자에게 문의해 주세요.',
						iconType: 'error',
						autoCloseTime: 5000,
					});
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

				await queryClient.invalidateQueries({ queryKey: onboardingStatusQueryKey });
				await queryClient.invalidateQueries({ queryKey: canonicalUserIdQueryKey });

				if (isOnboardingComplete(status)) {
					clearPendingSocialAuthId();
					router.replace(resolveRedirectAfterLogin('/'));
					return;
				}

				if (signupMethod !== 'email') {
					setPendingSocialAuthId(session.user.id);
				}
			} catch {
				if (signupMethod !== 'email') {
					setPendingSocialAuthId(session.user.id);
				}
			} finally {
				if (!cancelled) setRecovering(false);
			}
		};

		runCheckPageSync();

		return () => {
			cancelled = true;
		};
	}, [session, sessionLoading, statusLoading, onboardingStatus, router, queryClient, showToast]);

	if (isBusy) {
		return (
			<div className="flex flex-col items-center justify-center gap-3 py-16 px-4">
				<div
					className={clsx(
						'animate-spin rounded-full h-8 w-8 border-b-2',
						theme === 'neon' ? 'border-emerald-400' : theme === 'dark' ? 'border-green-400' : 'border-green-600',
					)}
				/>
				<p className={clsx('text-sm text-center', theme === 'normal' ? 'text-gray-500' : 'text-gray-400')}>
					가입 정보를 확인하는 중이에요…
				</p>
			</div>
		);
	}

	if (statusError) {
		return (
			<div className="flex flex-col items-center justify-center gap-4 py-16 px-4 text-center">
				<p className={clsx('text-sm', theme === 'normal' ? 'text-gray-600' : 'text-gray-300')}>
					가입 상태를 확인하지 못했어요. 잠시 후 다시 시도해주세요.
				</p>
				<Button theme="dark" padding="px-4 py-2" onClick={() => refetchStatus()} reverse={theme === 'normal'} light={theme !== 'normal'}>
					다시 시도
				</Button>
			</div>
		);
	}

	const signupMethod = getSignupMethodFromSession(session);
	const providerLabel = PROVIDER_LABEL[signupMethod];
	const accountHint = session.user.email ?? `${providerLabel} 계정`;
	const canLinkAccount = signupMethod !== 'email';

	const toggleView = (next: CheckView) => {
		setView((prev) => (prev === next ? null : next));
	};

	const handleSignupContinue = () => {
		router.push(SIGNUP_ONBOARDING_PATH);
	};

	const handleCancel = async () => {
		clearPendingSocialAuthId();
		clearLinkResume();
		await supabase.auth.signOut();
		router.replace('/login');
	};

	const mutedText = theme === 'normal' ? 'text-gray-500' : 'text-gray-400';
	const chipClass = clsx(
		'inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold border',
		signupMethod === 'kakao'
			? 'bg-[#FEE500] text-[#191919] border-[#FEE500]'
			: signupMethod === 'google'
				? clsx('bg-white text-[#191919]', theme === 'normal' ? 'border-gray-300' : 'border-gray-600')
				: theme === 'normal'
					? 'bg-black/[0.03] border-black/10 text-gray-700'
					: 'bg-white/5 border-white/15 text-gray-200',
	);
	const panelClass = authSoftPanelClass(theme);
	const dividerClass = clsx('flex-1 h-px', theme === 'normal' ? 'bg-gray-300' : 'bg-gray-600');

	return (
		<div className="flex flex-col gap-4 my-2 md:my-4">
			<div className="flex flex-col items-center gap-3 text-center">
				<AnimatedText text="프로필을 완성할까요?" fontSize="text-lg md:text-xl" />
				<div className={chipClass}>
					{signupMethod === 'kakao' && <KakaoIcon className="w-4 h-4 shrink-0" />}
					{signupMethod === 'google' && <GoogleIcon className="w-4 h-4 shrink-0" />}
					<span>{accountHint}</span>
				</div>
				<p className={clsx('text-sm md:text-base leading-relaxed', mutedText)}>
					로그인 인증은 끝났어요.
					<br />
					신규 가입하거나, 기존 이메일 계정에 {providerLabel}를 연동할 수 있어요.
				</p>
			</div>

			<div className="flex items-center gap-3 my-1">
				<div className={dividerClass} />
				<span className={clsx('text-xs shrink-0', mutedText)}>선택</span>
				<div className={dividerClass} />
			</div>

			<div className={clsx('w-full flex-col md:flex-row gap-2', finding && view === 'link' ? 'hidden' : 'flex')}>
				<Button
					width="w-full"
					padding="px-2 py-2.5"
					onClick={() => toggleView('signup')}
					theme="dark"
					on={view === 'signup'}
					className="font-semibold"
					reverse={theme === 'normal'}
					light={theme !== 'normal'}
				>
					신규 가입
				</Button>
				{canLinkAccount && (
					<Button
						width="w-full"
						padding="px-2 py-2.5"
						onClick={() => toggleView('link')}
						theme="dark"
						on={view === 'link'}
						className="font-semibold"
						reverse={theme === 'normal'}
						light={theme !== 'normal'}
					>
						기존 계정 연동
					</Button>
				)}
			</div>

			<AnimatePresence mode="wait">
				{view === 'signup' && (
					<motion.div
						key="signup-panel"
						variants={signupCheckPanelVariants}
						initial="initial"
						animate="animate"
						exit="exit"
						className={panelClass}
					>
						<p className={clsx('text-sm text-center mb-3 leading-relaxed', mutedText)}>
							이름·연락처 등 필수 정보를 입력하고 가입을 완료해요.
						</p>
						<Button
							theme="dark"
							padding="py-2.5"
							fontSize="text-base"
							onClick={handleSignupContinue}
							reverse={theme === 'normal'}
							light={theme !== 'normal'}
							className="font-semibold w-full"
						>
							가입 정보 입력하기
						</Button>
					</motion.div>
				)}
				{view === 'link' && canLinkAccount && (
					<motion.div
						key="link-panel"
						variants={signupCheckPanelVariants}
						initial="initial"
						animate="animate"
						exit="exit"
						className={panelClass}
					>
						<SignupLinkForm
							signupMethod={signupMethod}
							providerLabel={providerLabel}
							socialAuthId={session.user.id}
							resumeNotice={resumeNotice}
							onFindModeChange={handleFindModeChange}
							onSignupNew={handleSignupContinue}
						/>
					</motion.div>
				)}
			</AnimatePresence>

			<motion.button
				type="button"
				variants={fadeSlideDownSm}
				initial="hidden"
				animate="visible"
				onClick={handleCancel}
				className={clsx(
					'text-sm text-center underline hover:no-underline transition-all duration-200 cursor-pointer',
					theme === 'normal'
						? 'text-green-700 hover:text-green-800'
						: 'text-green-400 hover:text-green-300',
				)}
			>
				로그인으로 돌아가기
			</motion.button>
		</div>
	);
};

export default SignupCheckClient;
