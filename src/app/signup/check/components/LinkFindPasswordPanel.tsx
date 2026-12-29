'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import Input from '@/components/base/Input';
import Button from '@/components/base/Button';
import { supabase } from '@/lib/supabaseClient';
import { isValidEmail, isValidPhoneNumber } from '@/util/validators';
import {
	checkPasswordResetByEmailAndPhone,
	KAKAO_ONLY_ACCOUNT_MESSAGE,
	maskEmailForComparison,
	SOCIAL_ONLY_ACCOUNT_MESSAGE,
	FoundAccountEmail,
} from '@/api/accountRecovery';
import { Theme } from '@/types/ui/theme';

export interface PasswordLookupHint {
	/** 이메일 찾기에서 넘어온 경우의 휴대폰 번호 (숫자만) */
	phone: string;
	maskedEmail: string | null;
	account: FoundAccountEmail | null;
}

interface LinkFindPasswordPanelProps {
	theme: Theme;
	providerLabel: string;
	provider: 'kakao' | 'google';
	linkEmail: string;
	hint: PasswordLookupHint | null;
	onBack: () => void;
	onGoFindEmail: () => void;
}

type SendState = 'form' | 'sending' | 'sent' | 'error' | 'notFound' | 'kakaoOnly' | 'socialOnly';

const RESEND_SECONDS = 60;

const LinkFindPasswordPanel = ({
	theme,
	providerLabel,
	provider,
	linkEmail,
	hint,
	onBack,
	onGoFindEmail,
}: LinkFindPasswordPanelProps) => {
	const initialEmail = (() => {
		const current = linkEmail.trim();
		if (!hint?.maskedEmail) return current;
		const maskedCurrent = maskEmailForComparison(current);
		if (maskedCurrent && maskedCurrent === hint.maskedEmail.toLowerCase()) return current;
		return '';
	})();

	const [email, setEmail] = useState(initialEmail);
	const [phone, setPhone] = useState(hint?.phone ?? '');
	const [emailError, setEmailError] = useState<string | null>(null);
	const [phoneError, setPhoneError] = useState<string | null>(null);
	const [state, setState] = useState<SendState>('form');
	const [sentMasked, setSentMasked] = useState('');
	const [cooldown, setCooldown] = useState(0);
	const lockRef = useRef(false);
	const titleRef = useRef<HTMLHeadingElement>(null);

	useEffect(() => {
		titleRef.current?.focus();
	}, [state]);

	useEffect(() => {
		if (cooldown <= 0) return;
		const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
		return () => window.clearTimeout(timer);
	}, [cooldown]);

	const bodyClass = theme === 'normal' ? 'text-gray-900' : theme === 'neon' ? 'text-white' : 'text-gray-100';
	const mutedClass = theme === 'normal' ? 'text-gray-600' : theme === 'neon' ? 'text-gray-100' : 'text-gray-300';
	const resultBoxClass =
		theme === 'normal'
			? 'bg-white/80 border border-black/15'
			: theme === 'neon'
				? 'bg-[var(--dark-back)] border border-[var(--neon-magenta)] shadow-[0_0_8px_var(--neon-magenta-medium),0_0_20px_var(--neon-magenta-medium)]'
				: 'bg-[rgba(30,30,30,0.95)] border border-white/25';
	const linkButtonClass =
		'min-h-[44px] px-2 text-sm underline underline-offset-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

	const sendResetMail = async () => {
		if (lockRef.current) return;
		const trimmedEmail = email.trim();
		const nextEmailError = isValidEmail(trimmedEmail) ? null : '이메일을 확인해 주세요.';
		const nextPhoneError = isValidPhoneNumber(phone) ? null : '휴대폰 번호를 확인해 주세요.';
		setEmailError(nextEmailError);
		setPhoneError(nextPhoneError);
		if (nextEmailError) {
			document.getElementById('link-find-password-email')?.focus();
			return;
		}
		if (nextPhoneError) {
			document.getElementById('link-find-password-phone')?.focus();
			return;
		}

		lockRef.current = true;
		setState('sending');
		try {
			const account = await checkPasswordResetByEmailAndPhone(trimmedEmail, phone);
			if (!account.matched) {
				setState('notFound');
				return;
			}
			if (!account.hasEmailLogin) {
				// 이메일 로그인이 없는 계정은 재설정 메일을 보내지 않는다.
				setState(account.providers.includes('kakao') ? 'kakaoOnly' : 'socialOnly');
				return;
			}

			const redirectTo = `https://kin-booking.vercel.app/auth/reset-password?source=password&context=link&provider=${provider}`;
			const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmedEmail.toLowerCase(), { redirectTo });
			if (resetError) throw resetError;

			setSentMasked(maskEmailForComparison(trimmedEmail) ?? trimmedEmail);
			setCooldown(RESEND_SECONDS);
			setState('sent');
		} catch (error) {
			console.error('인라인 비밀번호 재설정 메일 전송 실패:', error);
			setState('error');
		} finally {
			lockRef.current = false;
		}
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
			e.preventDefault();
			e.stopPropagation();
			void sendResetMail();
		}
	};

	const sending = state === 'sending';
	const prefilledFromLink = !hint && initialEmail.length > 0;
	const needsFullFoundEmail = !!hint?.maskedEmail && initialEmail === '';

	return (
		<div className="flex flex-col gap-3 w-full">
			{state === 'kakaoOnly' || state === 'socialOnly' ? (
				<div className={clsx('rounded-md p-4 flex flex-col gap-3', resultBoxClass)} aria-live="polite">
					<h2 ref={titleRef} tabIndex={-1} className={clsx('text-lg font-semibold outline-none', bodyClass)}>비밀번호 찾기</h2>
					<p className={clsx('text-sm leading-relaxed break-keep', bodyClass)}>
						{state === 'kakaoOnly' ? KAKAO_ONLY_ACCOUNT_MESSAGE : SOCIAL_ONLY_ACCOUNT_MESSAGE}
					</p>
					<p className={clsx('text-sm leading-relaxed break-keep', mutedClass)}>
						{state === 'kakaoOnly'
							? '이 계정은 이메일 비밀번호가 없어 비밀번호 재설정을 진행하지 않아요. 카카오 로그인으로 이용해 주세요.'
							: '이 계정은 이메일 비밀번호가 없어 비밀번호 재설정을 진행하지 않아요.'}
					</p>
					<Button
						type="button"
						theme={theme}
						reverse={theme === 'normal'}
						light={theme === 'dark'}
						width="w-full"
						padding="py-2.5"
						className="font-semibold min-h-[44px]"
						onClick={onBack}
					>
						연동 화면으로 돌아가기
					</Button>
				</div>
			) : state === 'notFound' ? (
				<div className={clsx('rounded-md p-4 flex flex-col gap-3', resultBoxClass)} aria-live="polite">
					<h2 ref={titleRef} tabIndex={-1} className={clsx('text-lg font-semibold outline-none break-keep', bodyClass)}>
						입력한 정보와 일치하는 계정을 찾지 못했어요
					</h2>
					<p className={clsx('text-sm leading-relaxed break-keep', mutedClass)}>
						이메일과 휴대폰 번호를 다시 확인해 주세요. 이메일이 기억나지 않으면 이메일 찾기를 이용해 주세요.
					</p>
					<Button
						type="button"
						theme={theme}
						reverse={theme === 'normal'}
						light={theme === 'dark'}
						width="w-full"
						padding="py-2.5"
						className="font-semibold min-h-[44px]"
						onClick={() => setState('form')}
					>
						다시 입력하기
					</Button>
					<button type="button" className={clsx(linkButtonClass, mutedClass)} onClick={onGoFindEmail}>
						이메일이 기억나지 않나요?
					</button>
					<button type="button" className={clsx(linkButtonClass, mutedClass)} onClick={onBack}>
						연동 화면으로 돌아가기
					</button>
				</div>
			) : state === 'sent' ? (
				<div className={clsx('rounded-md p-4 flex flex-col gap-3', resultBoxClass)} aria-live="polite">
					<h2 ref={titleRef} tabIndex={-1} className={clsx('text-lg font-semibold outline-none', bodyClass)}>메일함을 확인해 주세요</h2>
					<p className={clsx('text-sm leading-relaxed break-keep', bodyClass)}>
						<span className="font-semibold break-all">{sentMasked}</span> 주소와 휴대폰 번호가 일치하는 계정이 있다면 재설정 메일을 보냈어요. 메일이 없으면 스팸함을 확인해 주세요.
					</p>
					<ol className={clsx('text-sm leading-relaxed break-keep list-decimal pl-5 flex flex-col gap-1', mutedClass)}>
						<li>메일의 링크에서 새 비밀번호를 설정해요.</li>
						<li>{providerLabel}로 다시 로그인해요.</li>
						<li>기존 계정 연동에서 새 비밀번호를 입력해요.</li>
					</ol>
					<Button
						type="button"
						theme={theme}
						reverse={theme === 'normal'}
						light={theme === 'dark'}
						width="w-full"
						padding="py-2.5"
						className="font-semibold min-h-[44px]"
						onClick={onBack}
					>
						연동 화면으로 돌아가기
					</Button>
					<button
						type="button"
						className={clsx(linkButtonClass, mutedClass)}
						disabled={cooldown > 0}
						onClick={() => { void sendResetMail(); }}
					>
						{cooldown > 0 ? `${cooldown}초 후 다시 보내기` : '메일 다시 보내기'}
					</button>
					<button
						type="button"
						className={clsx(linkButtonClass, mutedClass)}
						onClick={() => setState('form')}
					>
						다른 이메일로 다시 입력
					</button>
				</div>
			) : (
				<>
					<div className="flex flex-col gap-1 text-center">
						<h2 ref={titleRef} tabIndex={-1} className={clsx('text-lg font-semibold outline-none', bodyClass)}>비밀번호 찾기</h2>
						<p className={clsx('text-sm leading-relaxed break-keep', mutedClass)}>
							기존 계정에 가입한 이메일과 휴대폰 번호를 입력해 주세요.
						</p>
					</div>

					<div className="flex flex-col gap-1">
						<label htmlFor="link-find-password-email" className={clsx('text-sm font-medium', bodyClass)}>이메일</label>
						<Input
							id="link-find-password-email"
							type="email"
							inputMode="email"
							autoComplete="email"
							autoCapitalize="none"
							autoCorrect="off"
							spellCheck={false}
							name="link-find-password-email"
							theme={theme}
							fontSize="text-base"
							className="min-h-[44px]"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							onKeyDown={handleKeyDown}
							disabled={sending}
						/>
						{emailError && <p role="alert" className="text-sm text-red-400">{emailError}</p>}
						{prefilledFromLink && (
							<p className={clsx('text-sm break-keep', mutedClass)}>연동 화면에 입력된 이메일이에요. 기존 계정의 이메일과 다르면 수정해 주세요.</p>
						)}
						{needsFullFoundEmail && hint?.maskedEmail && (
							<p className={clsx('text-sm break-keep', mutedClass)}>
								찾은 이메일 <span className="break-all">{hint.maskedEmail}</span>의 전체 주소를 입력해 주세요.
							</p>
						)}
						<button type="button" className={clsx(linkButtonClass, 'self-start', mutedClass)} onClick={onGoFindEmail} disabled={sending}>
							이메일이 기억나지 않나요?
						</button>
					</div>

					<div className="flex flex-col gap-1">
						<label htmlFor="link-find-password-phone" className={clsx('text-sm font-medium', bodyClass)}>휴대폰 번호</label>
						<Input
							id="link-find-password-phone"
							type="tel"
							inputMode="numeric"
							autoComplete="tel-national"
							placeholder="01012345678"
							name="link-find-password-phone"
							theme={theme}
							fontSize="text-base"
							className="min-h-[44px]"
							value={phone}
							onChange={(e) => setPhone(e.target.value.replace(/[^0-9-\s]/g, ''))}
							onKeyDown={handleKeyDown}
							disabled={sending}
							maxLength={13}
						/>
						{phoneError && <p role="alert" className="text-sm text-red-400">{phoneError}</p>}
					</div>

					<p className={clsx('text-sm leading-relaxed break-keep', mutedClass)}>
						메일의 링크를 열면 현재 {providerLabel} 로그인 대신 비밀번호 재설정이 진행돼요. 변경 후 {providerLabel}로 다시 로그인해 연동을 이어갈 수 있어요.
					</p>

					{state === 'error' && (
						<p role="alert" className="text-sm text-red-400">메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.</p>
					)}

					<Button
						type="button"
						theme={theme}
						reverse={theme === 'normal'}
						light={theme === 'dark'}
						neonVariant="magenta"
						width="w-full"
						padding="py-2.5"
						fontSize="text-base"
						className="font-semibold min-h-[44px]"
						onClick={() => { void sendResetMail(); }}
						disabled={sending}
					>
						{sending ? '보내는 중...' : state === 'error' ? '다시 시도' : '재설정 메일 보내기'}
					</Button>

					<button type="button" className={clsx(linkButtonClass, mutedClass)} onClick={onBack} disabled={sending}>
						연동 화면으로 돌아가기
					</button>
				</>
			)}
		</div>
	);
};

export default LinkFindPasswordPanel;
