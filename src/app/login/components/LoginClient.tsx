'use client'

import { signOutUnverifiedSocialSession, UNVERIFIED_SOCIAL_SIGNOUT_FAILED_MESSAGE } from "@/api/unverifiedSocialSignOut";
import { useEffect, useState, useRef } from "react";
import { useAppSelector } from "@/redux/hooks";
import { RootState } from "@/redux/store";
// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
// import { useGoogleLogin, useKakaoLogin, useLogin } from "@/hooks/api/useAuth";
import { useKakaoLogin, useLogin } from "@/hooks/api/useAuth";
import { useLoginImages } from "@/hooks/api/useImages";
import { useSpinner } from "@/hooks/useSpinner";
import { useRouter, useSearchParams } from "next/navigation";
import Input from "@/components/base/Input";
import Button from "@/components/base/Button";
import useToast from "@/hooks/useToast";
import InputWithPasswordToggle from "@/components/base/InputWithPasswordToggle";
import Logo from "@/components/Logo";
import ImageSlider from "@/components/slider/ImageSlider";
import Skeleton from "@/components/base/Skeleton";
import Link from "next/link";
import { useSession } from "@/hooks/useSession";
import { resolvePostLoginPath, TARGET_EMAIL_NOT_VERIFIED_PATH } from "@/api/onboarding";
import { readLinkResume, saveLinkResume } from "@/util/linkResume";
import { POST_LOGIN_REDIRECT_PARAM, clearPostLoginRedirect, rememberPostLoginRedirect, resolveRedirectAfterLogin } from "@/util/postLoginRedirect";
import { KakaoIcon } from "@/components/icon/KakaoIcon";
// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
// import { GoogleIcon } from "@/components/icon/GoogleIcon";
import clsx from "clsx";

const LoginClient = () => {
	const router = useRouter();
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const { mutate: login, isPending: loginPending } = useLogin();
	const { mutate: kakaoLogin, isPending: kakaoLoginPending } = useKakaoLogin();
	// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
	// const { mutate: googleLogin, isPending: googleLoginPending } = useGoogleLogin();
	const { showToast } = useToast();
	const { showSpinner, hideSpinner } = useSpinner();
	const { data: images = [], isPending: imagePending } = useLoginImages();
	const { session, loading } = useSession();
	const searchParams = useSearchParams();
	const redirectParam = searchParams.get(POST_LOGIN_REDIRECT_PARAM);
	const linkContextParam = searchParams.get('context');
	// 연동 중 비밀번호를 재설정한 뒤 로그인 화면으로 온 경우의 안내 (인라인 로그인 실패 문구와는 무관)
	const [linkResumeNotice, setLinkResumeNotice] = useState(false);

	useEffect(() => {
		if (linkContextParam === 'link' || readLinkResume()) {
			setLinkResumeNotice(true);
		}
	}, [linkContextParam]);

	// 예매 페이지 등에서 넘어온 돌아갈 경로를 저장해 둔다 (소셜 로그인 콜백에서도 사용)
	useEffect(() => {
		// redirect 없이 /login에 직접 들어오면 이전에 저장된 복귀 경로를 버린다.
		// 카카오 로그인 등은 /auth/callback으로 돌아오므로 여기서 지워지지 않는다.
		if (!redirectParam) {
			clearPostLoginRedirect();
			return;
		}
		rememberPostLoginRedirect(redirectParam);
	}, [redirectParam]);
	// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
	// const authPending = loginPending || kakaoLoginPending || googleLoginPending;
	const authPending = loginPending || kakaoLoginPending;
	const prevAuthPending = useRef(false);

	useEffect(() => {
		if (typeof window !== 'undefined') {
			localStorage.removeItem('isLoggingOut');
		}
	}, []);

	const handleKeyPress = (e: React.KeyboardEvent) => {
		if (e.key === 'Enter') {
			handleLogin();
		}
	};

	const [redirecting, setRedirecting] = useState(false);
	const resolvedSessionKeyRef = useRef<string | null>(null);

	const handleLogin = async () => {
		if (!email) {
			showToast({ iconType: "warning", message: "이메일을 입력해주세요", autoCloseTime: 3000, });
		} else if (!password) {
			showToast({ iconType: "warning", message: "비밀번호를 입력해주세요", autoCloseTime: 3000, });
		} else {
			resolvedSessionKeyRef.current = null;
			await login({ email, password });
		}
	}

	useEffect(() => {
		if (!prevAuthPending.current && authPending) {
			showSpinner();
		}
		if (prevAuthPending.current && !authPending) {
			hideSpinner();
		}
		prevAuthPending.current = authPending;
	}, [authPending, showSpinner, hideSpinner]);

	const sessionRef = useRef(session);
	sessionRef.current = session;
	const sessionKey = session ? session.access_token || session.user.id : null;

	useEffect(() => {
		if (loading) return;
		if (!sessionKey) {
			resolvedSessionKeyRef.current = null;
			return;
		}

		if (resolvedSessionKeyRef.current === sessionKey) return;
		const currentSession = sessionRef.current;
		if (!currentSession) return;
		resolvedSessionKeyRef.current = sessionKey;

		// settled: 요청이 성공/실패로 끝났으면 true. cleanup으로 취소만 된 경우 false로 남아 가드를 되돌린다.
		let cancelled = false;
		let settled = false;
		setRedirecting(true);

		resolvePostLoginPath(currentSession)
			.then(async (path) => {
				if (cancelled) return;
				settled = true;
				if (path === TARGET_EMAIL_NOT_VERIFIED_PATH) {
					showToast({
						iconType: 'error',
						message: '이메일 인증이 완료되지 않은 계정이에요. 인증 메일을 확인하거나 관리자에게 문의해 주세요.',
						autoCloseTime: 5000,
					});
					const signedOut = await signOutUnverifiedSocialSession();
					if (!signedOut) {
						showToast({
							message: UNVERIFIED_SOCIAL_SIGNOUT_FAILED_MESSAGE,
							iconType: 'error',
							autoCloseTime: 5000,
						});
						router.replace('/login');
					}
					setRedirecting(false);
					return;
				}
				// 기본 경로가 홈일 때만, 검증된 내부 경로가 있으면 그곳으로 돌아간다
				router.replace(resolveRedirectAfterLogin(path, redirectParam));
			})
			.catch((error) => {
				if (cancelled) return;
				settled = true;
				setRedirecting(false);
				const message = error instanceof Error ? error.message : '';
				showToast({
					iconType: 'error',
					message:
						message === 'Account is not active'
							? '비활성화된 계정이에요. 관리자에게 문의해주세요.'
							: '로그인 후 상태를 확인하는 중 오류가 발생했어요. 다시 시도해주세요.',
					autoCloseTime: 4000,
				});
			});

		return () => {
			cancelled = true;
			// Strict Mode 재마운트 등으로 결과가 반영되기 전에 정리되면 가드와 redirecting을 되돌려 빈 화면에 멈추지 않게 한다.
			// 실제 실패로 끝난 경우(settled)는 가드를 유지해 무한 RPC 루프를 막는다.
			if (!settled && resolvedSessionKeyRef.current === sessionKey) {
				resolvedSessionKeyRef.current = null;
				setRedirecting(false);
			}
		};
	}, [loading, sessionKey, router, showToast, redirectParam]);

	if (loading || redirecting) {
		return (
			<div className="min-h-[40vh] flex flex-col items-center justify-center gap-3 px-4" role="status" aria-live="polite">
				<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-current opacity-60" aria-hidden="true" />
				<p className="text-sm text-center opacity-70">확인하는 중이에요…</p>
			</div>
		);
	}

	const divider = (label: string) => (
		<div className="flex items-center gap-3 my-2">
			<div className={clsx('flex-1 h-px', theme === 'normal' ? 'bg-gray-300' : 'bg-gray-600')} />
			<span className={clsx('text-xs shrink-0', theme === 'normal' ? 'text-gray-500' : 'text-gray-400')}>{label}</span>
			<div className={clsx('flex-1 h-px', theme === 'normal' ? 'bg-gray-300' : 'bg-gray-600')} />
		</div>
	);

	const mutedText = theme === 'normal' ? 'text-gray-500' : 'text-gray-400';

	return (
		<div className={"flex flex-col md:flex-row gap-8 md:gap-16 h-full"}>
			<div className={"hidden md:flex justify-center item-center md:w-2/3"}>
				{
					imagePending
						? <Skeleton width="w-full" height="h-full" className="rounded" />
						: <ImageSlider
							images={images}
							width="w-full"
							height="h-full"
							interval={5000}
							priority={true}
						/>
				}
			</div>
			<div className={"flex flex-col md:w-1/3 h-full gap-4 mt-2 md:gap-6 md:mt-4"}>
				<div className={"flex justify-center items-center flex-shrink-0 py-1 md:py-2"}>
					<Logo width={280} priority={true} className="max-w-[min(280px,70vw)]" />
				</div>
				<div className={"flex flex-col gap-2 flex-1 min-h-0 justify-center"}>
					{linkResumeNotice && (
						<p role="status" className={clsx('text-sm text-center leading-relaxed break-keep', mutedText)}>
							비밀번호를 변경했다면 카카오 로그인 후 기존 계정 연동에서 이메일과 새 비밀번호를 입력해 주세요.
						</p>
					)}
					<button
						type="button"
						onClick={() => {
							resolvedSessionKeyRef.current = null;
							if (linkResumeNotice) saveLinkResume('kakao');
							kakaoLogin();
						}}
						disabled={authPending}
						className={clsx(
							'w-full rounded-md py-2.5 text-base font-semibold transition-opacity',
							'flex items-center justify-center gap-2',
							'bg-[#FEE500] text-[#191919] hover:opacity-90',
							authPending && 'opacity-60 cursor-not-allowed',
						)}
					>
						<KakaoIcon className="w-5 h-5 shrink-0" />
						카카오로 시작하기
					</button>

					{/* TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제) */}
					{/*
					<button
						type="button"
						onClick={() => googleLogin()}
						disabled={authPending}
						className={clsx(
							'w-full rounded-md py-2.5 text-base font-semibold transition-opacity border',
							'flex items-center justify-center gap-2',
							'bg-white text-[#191919] hover:opacity-90',
							theme === 'normal' ? 'border-gray-300' : 'border-gray-600',
							authPending && 'opacity-60 cursor-not-allowed',
						)}
					>
						<GoogleIcon className="w-5 h-5 shrink-0" />
						구글로 시작하기
					</button>
					*/}

					{divider('기존 회원')}

					<Input
						placeholder="이메일"
						type="email"
						autoComplete="email"
						name={"email"}
						fontSize={"text-base"}
						theme={theme}
						className={"input-base"}
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						onKeyDown={handleKeyPress}
					/>
					<InputWithPasswordToggle
						placeholder="비밀번호"
						autoComplete="current-password"
						name={"password"}
						fontSize={"text-base"}
						theme={theme}
						className={"input-base"}
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						onKeyDown={handleKeyPress}
					/>
					<Button
						type="button"
						theme={theme === "normal" ? "dark" : theme}
						padding={"py-1"}
						fontSize={"text-base"}
						onClick={() => handleLogin()}
						reverse={theme === "normal"}
						light={theme === "dark"}
						className="font-semibold"
						disabled={authPending}
					>
						이메일로 로그인
					</Button>

					<div className={"text-sm text-right md:text-base"}>
						<Link
							href={"/auth/find"}
							className={clsx(
								"cursor-pointer underline hover:no-underline transition-all duration-200",
								theme === "normal"
									? "text-green-700 hover:text-green-800"
									: "text-green-400 hover:text-green-300"
							)}
							tabIndex={0}
						>
							로그인 정보를 잊으셨나요?
						</Link>
					</div>
				</div>
			</div>
		</div>
	)
}

export default LoginClient;
