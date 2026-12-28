'use client'

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAppSelector } from "@/redux/hooks";
import { RootState } from "@/redux/store";
import { isValidPassword } from "@/util/validators";
import clsx from "clsx";
import Button from "@/components/base/Button";
import Card from "@/components/Card";
import ThemeDiv from "@/components/base/ThemeDiv";
import InputWithPasswordToggle from "@/components/base/InputWithPasswordToggle";
import AnimatedText from "@/components/base/AnimatedText";
import useToast from "@/hooks/useToast";
import useSourceValidation from "@/hooks/useSourceValidation";
import { isRecoveryHashInUrl, isRecoverySessionActive, markRecoverySession, signOutRecoverySession } from "@/util/recoverySession";
import { useKakaoLogin } from "@/hooks/api/useAuth";
import { KakaoIcon } from "@/components/icon/KakaoIcon";
import { isLinkResumeProvider, saveLinkResume, LinkResumeProvider } from "@/util/linkResume";
import { useSession } from "@/hooks/useSession";

const hasRecoveryLinkError = () => {
	if (typeof window === 'undefined') return false;
	const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
	const query = new URLSearchParams(window.location.search);
	return Boolean(hash.get('error') || hash.get('error_code') || query.get('error') || query.get('error_code'));
};

const ResetPasswordContent = () => {
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const [password, setPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [touched, setTouched] = useState(false);
	const [isValid, setIsValid] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [isPasswordChanged, setIsPasswordChanged] = useState(false);
	const { showToast } = useToast();
	const router = useRouter();
	const pathname = usePathname();
	const initialPathRef = useRef(pathname);
	const searchParams = useSearchParams();
	const skipLogout = searchParams.get('logout') === 'false';
	const contextParam = searchParams.get('context');
	const providerParam = searchParams.get('provider');
	const linkProvider: LinkResumeProvider | null =
		contextParam === 'link' && isLinkResumeProvider(providerParam) ? providerParam : null;
	const linkProviderLabel = linkProvider === 'google' ? '구글' : '카카오';
	const [linkCompleted, setLinkCompleted] = useState(false);
	const [linkSignOutFailed, setLinkSignOutFailed] = useState(false);
	const [linkExpired, setLinkExpired] = useState(false);
	const [retryingSignOut, setRetryingSignOut] = useState(false);
	const { mutate: kakaoLogin, isPending: kakaoLoginPending } = useKakaoLogin();
	const { session: currentSession, loading: sessionLoading } = useSession();
	const linkSessionSeenRef = useRef(false);

	// url source 포함 여부 체크
	useSourceValidation('password');

	const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		if (!touched) setTouched(true);
		setPassword(e.target.value);
	};

	const handleConfirmChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		if (!touched) setTouched(true);
		setConfirmPassword(e.target.value);
	};

	const handleClick = async () => {
		if (!isValid) {
			showToast({
				message: '비밀번호가 유효하지 않아요!',
				iconType: 'warning',
				autoCloseTime: 3000,
			});
			return;
		}

		setIsLoading(true);
		try {
			const { error } = await supabase.auth.updateUser({ password });

			if (!error) {
				showToast({
					message: '비밀번호가 성공적으로 변경됐어요!\n새 비밀번호로 다시 로그인해주세요.',
					iconType: 'success',
					autoCloseTime: 5000,
				});
				setIsPasswordChanged(true);
				// 로그아웃 실패 시 1회 재시도. 성공하면 recovery 표시도 함께 지운다.
				const signedOut = await signOutRecoverySession(() => supabase.auth.signOut());
				if (!signedOut) {
					// 로그아웃하지 못했으면 recovery 표시를 남겨, 다른 화면에서 다시 로그아웃을 시도하게 한다.
					if (linkProvider) setLinkSignOutFailed(true);
					showToast({
						message: '로그아웃을 완료하지 못했어요. 브라우저를 새로고침하거나 다시 시도해주세요.',
						iconType: 'error',
						autoCloseTime: 5000,
					});
					return;
				}
				if (linkProvider) {
					// 연동 중 시작한 재설정: 로그아웃을 유지하고 같은 페이지에 완료 안내를 보여 준다.
					setLinkCompleted(true);
					return;
				}
				router.replace('/login?loggedOut=1');
			} else {
				console.error('비밀번호 변경 실패:', error.message);
				if (error.message?.includes('different from the old password')) {
					showToast({
						message: '기존 비밀번호와 다른 비밀번호를 사용해주세요!',
						iconType: 'warning',
						autoCloseTime: 3000,
					});
				} else {
					showToast({
						message: '비밀번호 변경에 실패했어요. 잠시 후 다시 시도해주세요.',
						iconType: 'warning',
						autoCloseTime: 3000,
					});
				}
			}
		} finally {
			setIsLoading(false);
		}
	}

	// recovery 링크로 들어왔는지 표시 (시작 시점 캡처가 놓친 경우 대비)
	useEffect(() => {
		if (isRecoveryHashInUrl()) {
			markRecoverySession();
		}
	}, []);

	// 연동 맥락에서 만료·잘못된 링크로 들어온 경우
	useEffect(() => {
		if (!linkProvider || linkCompleted) return;
		if (hasRecoveryLinkError()) {
			setLinkExpired(true);
			if (isRecoverySessionActive()) {
				void signOutRecoverySession(() => supabase.auth.signOut());
			}
			return;
		}
		if (sessionLoading) return;
		if (currentSession) {
			linkSessionSeenRef.current = true;
			// 늦게 세션이 생성된 경우 만료 화면을 해제한다.
			setLinkExpired(false);
			return;
		}
		// 세션이 한 번도 생기지 않았고 링크에도 recovery 정보가 없으면 만료로 본다.
		if (!linkSessionSeenRef.current && !isRecoveryHashInUrl()) {
			let cancelled = false;
			const timer = window.setTimeout(() => {
				void supabase.auth.getSession().then(({ data }) => {
					if (cancelled) return;
					if (data.session) {
						linkSessionSeenRef.current = true;
						setLinkExpired(false);
					} else if (!linkSessionSeenRef.current) {
						setLinkExpired(true);
					}
				}).catch(() => {
					if (!cancelled && !linkSessionSeenRef.current) setLinkExpired(true);
				});
			}, 2500);
			return () => {
				cancelled = true;
				window.clearTimeout(timer);
			};
		}
	}, [linkProvider, linkCompleted, sessionLoading, currentSession]);

	const handleRetryLinkSignOut = async () => {
		if (retryingSignOut) return;
		setRetryingSignOut(true);
		try {
			const signedOut = await signOutRecoverySession(() => supabase.auth.signOut());
			if (signedOut) {
				setLinkSignOutFailed(false);
				setLinkCompleted(true);
			} else {
				showToast({
					message: '로그아웃을 완료하지 못했어요. 브라우저를 새로고침하거나 다시 시도해주세요.',
					iconType: 'error',
					autoCloseTime: 5000,
				});
			}
		} finally {
			setRetryingSignOut(false);
		}
	};

	const handleLinkKakaoLogin = () => {
		if (!linkProvider || kakaoLoginPending) return;
		saveLinkResume(linkProvider);
		kakaoLogin();
	};

	// recovery 세션일 때만, 비밀번호를 바꾸지 않고 이탈·새로고침하면 로그아웃한다.
	// 프로필에서 들어온 경우(logout=false)나 일반 로그인 세션은 로그아웃하지 않는다.
	const shouldLogoutOnLeave = () => !skipLogout && isRecoverySessionActive();

	const handleLogout = async () => {
		if (!shouldLogoutOnLeave()) return;
		await signOutRecoverySession(() => supabase.auth.signOut());
	};

	useEffect(() => {
		// 비밀번호 변경이 완료되지 않은 경우에만 보안 로그아웃 수행
		if (isPasswordChanged) return;

		// 새로고침/브라우저 닫기
		const handleBeforeUnload = () => {
			void handleLogout();
		};

		window.addEventListener('beforeunload', handleBeforeUnload);

		// URL 변경 감지 (페이지 이동)
		if (initialPathRef.current !== pathname) {
			void handleLogout();
		}

		return () => window.removeEventListener('beforeunload', handleBeforeUnload);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [pathname, isPasswordChanged, skipLogout]);

	useEffect(() => {
		const passwordValid = isValidPassword(password);
		const match = password === confirmPassword;

		if (passwordValid && match) {
			setIsValid(true);
		} else {
			setIsValid(false);
		}
	}, [password, confirmPassword]);

	const getValidationError = () => {
		if (!isValidPassword(password)) {
			return "비밀번호는 특수문자를 포함해 8자 이상 입력해주세요.";
		}
		if (password !== confirmPassword) {
			return "비밀번호가 서로 일치하지 않아요.";
		}
		return null;
	};

	const mutedClass = theme === 'normal' ? 'text-gray-600' : 'text-gray-300';
	const kakaoButton = linkProvider === 'kakao' ? (
		<button
			type="button"
			onClick={handleLinkKakaoLogin}
			disabled={kakaoLoginPending}
			className={clsx(
				'w-full min-h-[44px] rounded-md py-2.5 text-base font-semibold transition-opacity',
				'flex items-center justify-center gap-2',
				'bg-[#FEE500] text-[#191919] hover:opacity-90',
				kakaoLoginPending && 'opacity-60 cursor-not-allowed',
			)}
		>
			<KakaoIcon className="w-5 h-5 shrink-0" />
			카카오로 다시 로그인하기
		</button>
	) : null;

	if (linkProvider && (linkCompleted || linkSignOutFailed || linkExpired)) {
		return (
			<Card hasLogo>
				<ThemeDiv
					isChildren
					className={"mt-2 px-4 py-4 rounded flex flex-col gap-4 md:w-2/3 md:mx-auto md:px-12 md:py-8"}
				>
					{linkCompleted ? (
						<>
							<div className="text-center text-lg font-semibold">비밀번호를 변경했어요</div>
							<p className="text-center text-base md:text-lg font-semibold break-keep">
								이제 {linkProviderLabel} 로그인으로 다시 들어가 연동해 주세요.
							</p>
							<p className={clsx('text-center text-sm md:text-base break-keep', mutedClass)}>
								기존 계정 연동에서 가입 이메일과 새 비밀번호를 입력하면 돼요.
							</p>
							{kakaoButton}
							<Button
								theme={"dark"}
								fontSize="text-base"
								padding="p-2"
								className={"font-semibold min-h-[44px]"}
								onClick={() => router.replace('/login?loggedOut=1&context=link')}
							>
								로그인 화면으로 가기
							</Button>
						</>
					) : linkSignOutFailed ? (
						<>
							<div className="text-center text-lg font-semibold">비밀번호를 변경했어요</div>
							<p role="alert" className={clsx('text-center text-sm md:text-base break-keep', theme === 'normal' ? 'text-red-600' : 'text-red-300')}>
								로그아웃을 완료하지 못했어요. 브라우저를 새로고침하거나 다시 시도해주세요.
							</p>
							<Button
								theme={"dark"}
								fontSize="text-base"
								padding="p-2"
								className={"font-semibold min-h-[44px]"}
								onClick={() => { void handleRetryLinkSignOut(); }}
								disabled={retryingSignOut}
							>
								{retryingSignOut ? '다시 시도 중...' : '로그아웃 다시 시도'}
							</Button>
						</>
					) : (
						<>
							<div className="text-center text-lg font-semibold">비밀번호 재 설정</div>
							<p role="alert" className="text-center text-sm md:text-base break-keep">
								비밀번호 재설정 링크가 만료됐거나 올바르지 않아요. {linkProviderLabel}로 다시 로그인한 뒤 비밀번호 찾기를 다시 진행해 주세요.
							</p>
							{kakaoButton}
							<Button
								theme={"dark"}
								fontSize="text-base"
								padding="p-2"
								className={"font-semibold min-h-[44px]"}
								onClick={() => router.replace('/login?loggedOut=1&context=link')}
							>
								로그인 화면으로 가기
							</Button>
						</>
					)}
				</ThemeDiv>
			</Card>
		);
	}

	return (
		<Card
			hasLogo
		>
			<ThemeDiv
				isChildren
				className={"mt-2 px-4 py-4 rounded flex flex-col md:w-2/3 md:mx-auto md:px-12 md:py-8"}
			>
				<div
					className={"text-center mb-4 text-lg font-semibold"}
				>
					{"비밀번호 재 설정"}
				</div>

				{linkProvider && (
					<p className={clsx('mb-3 text-center text-sm md:text-base break-keep', mutedClass)}>
						비밀번호를 변경한 뒤 {linkProviderLabel}로 다시 로그인하면 기존 계정 연동을 이어갈 수 있어요.
					</p>
				)}

				<div className={"mb-2"}>
					<AnimatedText fontSize={"text-base md:text-xl"} text={"변경 할 비밀번호를 입력해주세요!"} />
				</div>

				<div className={"mb-4"}>
					<AnimatedText fontSize={"text-sm md:text-base"} text={"비밀번호는 특수문자를 포함해 8자 이상 작성해주세요!"} delay={0.8} />
				</div>

				<div
					className={"flex flex-col gap-2"}
				>
					<InputWithPasswordToggle
						type={"password"}
						autoComplete="new-password"
						name={"password"}
						placeholder={"비밀번호를 입력해주세요."}
						theme={theme}
						className={"font text-md md:text-lg"}
						value={password}
						onChange={handleChange}
					/>
					<InputWithPasswordToggle
						type={"password"}
						autoComplete="new-password"
						name={"confirmPassword"}
						placeholder={"동일한 비밀번호를 입력해주세요."}
						theme={theme}
						className={"font text-md md:text-lg"}
						value={confirmPassword}
						onChange={handleConfirmChange}
					/>
				</div>

				<div
					className={clsx(
						"text-right text-sm min-h-[20px] mt-1 transition-all duration-300 ease-in-out",
						theme === "normal" ? "text-red-600" : "text-red-300",
						!touched || isValid ? "opacity-0 translate-y-[-4px]" : "opacity-100 translate-y-0"
					)}
				>
					{touched && getValidationError() && (
						<>
							{getValidationError()}
						</>
					)}
				</div>

				<Button
					theme={"dark"}
					fontSize="text-base"
					padding="p-2"
					className={"mt-6 font-semibold"}
					onClick={handleClick}
					disabled={isLoading}
				>
					{isLoading ? "변경 중..." : "변경하기"}
				</Button>
			</ThemeDiv>
		</Card>
	);
};


const ResetPassword = () => (
	<Suspense fallback={null}>
		<ResetPasswordContent />
	</Suspense>
);

export default ResetPassword;
