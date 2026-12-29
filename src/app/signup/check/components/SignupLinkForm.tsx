'use client';

import { useEffect, useRef, useState } from 'react';
import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import Input from '@/components/base/Input';
import InputWithPasswordToggle from '@/components/base/InputWithPasswordToggle';
import Button from '@/components/base/Button';
import LinkFindButton from './LinkFindButton';
import { useLinkAccountByMapping } from '@/hooks/api/useAuthMapping';
import { getPendingSocialAuthId } from '@/constants/authMapping';
import { SignupMethod } from '@/types/model/signupMethod';
import useToast from '@/hooks/useToast';
import { clearLinkResume } from '@/util/linkResume';
import LinkFindEmailPanel from './LinkFindEmailPanel';
import LinkFindPasswordPanel, { PasswordLookupHint } from './LinkFindPasswordPanel';
import clsx from 'clsx';

interface SignupLinkFormProps {
	signupMethod: SignupMethod;
	providerLabel: string;
	socialAuthId: string;
	/** 비밀번호 재설정 후 다시 로그인해 돌아온 경우의 안내 */
	resumeNotice?: boolean;
	/** 찾기 패널이 열려 있는지 부모에 알린다 (선택 버튼 숨김용) */
	onFindModeChange?: (finding: boolean) => void;
	/** 일치하는 계정이 없을 때 신규 가입으로 전환 */
	onSignupNew?: () => void;
}

type LinkMode = 'link' | 'findEmail' | 'findPassword';

const SignupLinkForm = ({
	signupMethod,
	providerLabel,
	socialAuthId,
	resumeNotice = false,
	onFindModeChange,
	onSignupNew,
}: SignupLinkFormProps) => {
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const { showToast } = useToast();
	const { mutateAsync: linkAccount, isPending } = useLinkAccountByMapping();

	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [mode, setMode] = useState<LinkMode>('link');
	const [credentialError, setCredentialError] = useState(false);
	const [foundHints, setFoundHints] = useState<string[]>([]);
	const [passwordHint, setPasswordHint] = useState<PasswordLookupHint | null>(null);
	const linkLockRef = useRef(false);
	const lastTriggerRef = useRef<'email' | 'password' | null>(null);
	const emailButtonRef = useRef<HTMLButtonElement>(null);
	const passwordButtonRef = useRef<HTMLButtonElement>(null);

	const mutedText = theme === 'normal' ? 'text-gray-500' : 'text-gray-400';
	const labelClass = theme === 'normal' ? 'text-gray-900' : theme === 'neon' ? 'text-white' : 'text-gray-100';
	useEffect(() => {
		onFindModeChange?.(mode !== 'link');
	}, [mode, onFindModeChange]);

	const returnToLink = (hints?: string[]) => {
		if (hints !== undefined) setFoundHints(hints);
		setMode('link');
		// 데스크톱에서는 열었던 진입 버튼으로 포커스를 돌린다. 모바일에서는 키보드가 올라오지 않게 포커스만 옮기지 않는다.
		const trigger = lastTriggerRef.current;
		window.setTimeout(() => {
			if (window.matchMedia('(min-width: 768px)').matches) {
				(trigger === 'password' ? passwordButtonRef : emailButtonRef).current?.focus();
			}
		}, 0);
	};

	const openFindEmail = (trigger: 'email' | 'password') => {
		lastTriggerRef.current = trigger;
		setMode('findEmail');
	};

	const openFindPassword = () => {
		lastTriggerRef.current = 'password';
		setPasswordHint(null);
		setMode('findPassword');
	};

	const handleSubmit = async () => {
		if (linkLockRef.current || isPending) return;
		if (!email) {
			showToast({ iconType: 'warning', message: '이메일을 입력해주세요', autoCloseTime: 3000 });
			return;
		}
		if (!password) {
			showToast({ iconType: 'warning', message: '비밀번호를 입력해주세요', autoCloseTime: 3000 });
			return;
		}

		const pendingId = getPendingSocialAuthId() ?? socialAuthId;
		if (!pendingId) {
			showToast({
				iconType: 'error',
				message: '소셜 로그인 정보가 없어요. 다시 로그인해주세요.',
				autoCloseTime: 3000,
			});
			return;
		}

		linkLockRef.current = true;
		setCredentialError(false);
		try {
			await linkAccount({
				email,
				password,
				socialAuthId: pendingId,
				provider: signupMethod,
				inlineCredentialError: true,
			});
			clearLinkResume();
		} catch (error) {
			const message = error instanceof Error ? error.message : '';
			if (message === 'USER_NOT_FOUND' || message === 'INVALID_CREDENTIALS') {
				setCredentialError(true);
			}
		} finally {
			linkLockRef.current = false;
		}
	};

	const handleKeyPress = (e: React.KeyboardEvent) => {
		if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSubmit();
	};

	const provider: 'kakao' | 'google' = signupMethod === 'google' ? 'google' : 'kakao';

	return (
		<div className="w-full">
			<div className={mode === 'link' ? 'flex flex-col gap-3 w-full' : 'hidden'} aria-hidden={mode !== 'link'}>
				{resumeNotice && (
					<p
						role="status"
						className={clsx(
							'rounded-md px-3 py-2 text-sm text-center leading-relaxed break-keep',
							theme === 'normal'
								? 'bg-green-50 text-green-800 border border-green-200'
								: theme === 'neon'
									? 'bg-[var(--dark-back)] text-white border border-[var(--neon-cyan)]'
									: 'bg-white/5 text-gray-100 border border-white/20',
						)}
					>
						비밀번호를 변경했다면 기존 계정의 이메일과 새 비밀번호로 연동해 주세요.
					</p>
				)}
				<p className={clsx('text-sm text-center leading-relaxed', mutedText)}>
					가입 이메일·비밀번호로 기존 계정을 확인한 뒤
					<br />
					{providerLabel} 계정을 연결해요.
				</p>
				<div className="flex flex-col gap-1">
					<label htmlFor="link-email" className={clsx('text-sm font-medium', labelClass)}>가입 이메일</label>
					<Input
						id="link-email"
						placeholder="가입할 때 쓴 이메일"
						type="email"
						autoComplete="email"
						autoCapitalize="none"
						name="link-email"
						fontSize="text-base"
						theme={theme}
						className="input-base min-h-[44px]"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						onKeyDown={handleKeyPress}
						disabled={isPending}
					/>
					{foundHints.length === 1 && (
						<p className={clsx('text-sm break-keep', mutedText)}>
							찾은 이메일: <span className="break-all">{foundHints[0]}</span> · 전체 이메일 주소를 입력해 주세요.
						</p>
					)}
					{foundHints.length > 1 && (
						<div className={clsx('text-sm break-keep', mutedText)}>
							<p>찾은 이메일 중 사용할 계정의 전체 주소를 입력해 주세요.</p>
							<ul className="list-disc pl-5">
								{foundHints.map((hint) => <li key={hint.trim().toLowerCase()} className="break-all">{hint}</li>)}
							</ul>
						</div>
					)}
				</div>
				<div className="flex flex-col gap-1">
					<label htmlFor="link-password" className={clsx('text-sm font-medium', labelClass)}>비밀번호</label>
					<InputWithPasswordToggle
						id="link-password"
						placeholder="비밀번호"
						name="link-password"
						autoComplete="current-password"
						fontSize="text-base"
						theme={theme}
						className="input-base min-h-[44px]"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						onKeyDown={handleKeyPress}
						disabled={isPending}
					/>
					{credentialError && (
						<p role="alert" className="text-sm text-red-400">이메일 또는 비밀번호를 확인해주세요.</p>
					)}
				</div>
				<div className="grid grid-cols-1 md:grid-cols-2 items-center gap-3">
					<LinkFindButton
						theme={theme}
						ref={emailButtonRef}
						onClick={() => openFindEmail('email')}
						disabled={isPending}
					>
						이메일이 기억나지 않나요?
					</LinkFindButton>
					<LinkFindButton
						theme={theme}
						ref={passwordButtonRef}
						onClick={openFindPassword}
						disabled={isPending}
					>
						비밀번호를 잊으셨나요?
					</LinkFindButton>
				</div>
				<Button
					type="button"
					theme="dark"
					padding="py-2.5"
					fontSize="text-base"
					width="w-full"
					onClick={() => { void handleSubmit(); }}
					reverse={theme === 'normal'}
					light={theme !== 'normal'}
					className="font-semibold"
					disabled={isPending}
				>
					{isPending ? '연동 중...' : '연동하기'}
				</Button>
			</div>

			{mode === 'findEmail' && (
				<LinkFindEmailPanel
					theme={theme}
					providerLabel={providerLabel}
					onBack={returnToLink}
					onGoFindPassword={(phone, maskedEmail, maskedEmails) => {
						setFoundHints(maskedEmails);
						setPasswordHint({ phone, maskedEmail, account: null });
						setMode('findPassword');
					}}
					onSignupNew={() => onSignupNew?.()}
				/>
			)}

			{mode === 'findPassword' && (
				<LinkFindPasswordPanel
					theme={theme}
					providerLabel={providerLabel}
					provider={provider}
					linkEmail={email}
					hint={passwordHint}
					onBack={() => returnToLink()}
					onGoFindEmail={() => openFindEmail('password')}
				/>
			)}
		</div>
	);
};

export default SignupLinkForm;
