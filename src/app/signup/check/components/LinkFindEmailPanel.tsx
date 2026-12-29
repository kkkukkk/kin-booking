'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import Input from '@/components/base/Input';
import LinkFindButton from './LinkFindButton';
import {
	findUserEmailByNameAndPhone,
	getAccountRecoveryRateLimitMessage,
	FoundAccountEmail,
	isKakaoOnlyAccount,
	KAKAO_ONLY_ACCOUNT_MESSAGE,
	normalizeRecoveryName,
	normalizeRecoveryPhone,
} from '@/api/accountRecovery';
import useAccountRecoveryCooldown from "@/hooks/useAccountRecoveryCooldown";
import { isValidPhoneNumber } from '@/util/validators';
import { Theme } from '@/types/ui/theme';

interface LinkFindEmailPanelProps {
	theme: Theme;
	providerLabel: string;
	onBack: (hints?: string[]) => void;
	onGoFindPassword: (phone: string, maskedEmail: string | null, maskedEmails: string[]) => void;
	onSignupNew: () => void;
}

type LookupState =
	| { kind: 'idle' }
	| { kind: 'loading' }
	| { kind: 'done'; results: FoundAccountEmail[] }
	| { kind: 'error'; message?: string };

const MAX_VISIBLE_RESULTS = 3;

/** 마스킹 결과가 같은 행은 하나로 합치고, 각 행의 로그인 수단은 유지한다. */
export const dedupeFoundEmails = (accounts: FoundAccountEmail[]): FoundAccountEmail[] => {
	const unique = new Map<string, FoundAccountEmail>();
	for (const account of accounts) {
		const maskedEmail = account.maskedEmail.trim();
		const key = maskedEmail.toLowerCase();
		if (!key) continue;
		const previous = unique.get(key);
		if (!previous) {
			unique.set(key, { ...account, maskedEmail, providers: [...account.providers] });
			continue;
		}
		unique.set(key, {
			...previous,
			providers: Array.from(new Set([...previous.providers, ...account.providers])),
			hasEmailLogin: previous.hasEmailLogin || account.hasEmailLogin,
		});
	}
	return Array.from(unique.values());
};

const LinkFindEmailPanel = ({ theme, providerLabel, onBack, onGoFindPassword, onSignupNew }: LinkFindEmailPanelProps) => {
	const [name, setName] = useState('');
	const [phone, setPhone] = useState('');
	const [nameError, setNameError] = useState<string | null>(null);
	const [phoneError, setPhoneError] = useState<string | null>(null);
	const [state, setState] = useState<LookupState>({ kind: 'idle' });
	const [selectedIndex, setSelectedIndex] = useState(0);
	const lockRef = useRef(false);
	const { cooldownSeconds, isCooldownActive, isCoolingDown, startCooldown } = useAccountRecoveryCooldown();
	const titleRef = useRef<HTMLHeadingElement>(null);
	const resultTitleRef = useRef<HTMLParagraphElement>(null);

	useEffect(() => {
		titleRef.current?.focus();
	}, []);

	useEffect(() => {
		if (state.kind === 'done' || state.kind === 'error') resultTitleRef.current?.focus();
	}, [state]);

	const loading = state.kind === 'loading';

	const handleFind = async () => {
		if (lockRef.current || isCoolingDown()) return;
		const nextNameError = normalizeRecoveryName(name) ? null : '이름을 입력해 주세요.';
		const nextPhoneError = isValidPhoneNumber(phone) ? null : '휴대폰 번호를 확인해 주세요.';
		setNameError(nextNameError);
		setPhoneError(nextPhoneError);
		if (nextNameError) {
			document.getElementById('link-find-email-name')?.focus();
			return;
		}
		if (nextPhoneError) {
			document.getElementById('link-find-email-phone')?.focus();
			return;
		}

		lockRef.current = true;
		setState({ kind: 'loading' });
			setSelectedIndex(0);
		try {
			const results = await findUserEmailByNameAndPhone(name, phone);
			setState({ kind: 'done', results });
		} catch (error) {
			const limited = getAccountRecoveryRateLimitMessage(error);
			if (limited) {
				setState({ kind: 'error', message: limited });
				startCooldown(error);
				return;
			}
			console.error('인라인 이메일 찾기 실패:', error);
			setState({ kind: 'error' });
		} finally {
			lockRef.current = false;
		}
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
			e.preventDefault();
			e.stopPropagation();
			void handleFind();
		}
	};

	const bodyClass = theme === 'normal' ? 'text-gray-900' : theme === 'neon' ? 'text-white' : 'text-gray-100';
	const mutedClass = theme === 'normal' ? 'text-gray-600' : theme === 'neon' ? 'text-gray-100' : 'text-gray-300';
	const resultBoxClass =
		theme === 'normal'
			? 'bg-white/80 border border-black/15'
			: theme === 'neon'
				? 'bg-[var(--dark-back)] border border-[var(--neon-cyan)] shadow-[0_0_8px_var(--neon-cyan-medium),0_0_20px_var(--neon-cyan-medium)]'
				: 'bg-[rgba(30,30,30,0.95)] border border-white/25';
	const maskedClass =
		theme === 'normal'
			? 'text-gray-900'
			: theme === 'neon'
				? 'text-[var(--neon-yellow)] [text-shadow:0_0_8px_var(--neon-yellow-strong),0_0_18px_var(--neon-yellow-medium)]'
				: 'text-white';
	const results = state.kind === 'done' ? dedupeFoundEmails(state.results) : [];
	const visible = results.slice(0, MAX_VISIBLE_RESULTS);
	const selected = visible[selectedIndex] ?? visible[0] ?? null;
	const firstMasked = selected?.maskedEmail ?? null;
	const visibleMasked = visible.map((account) => account.maskedEmail);

	return (
		<div className="flex flex-col gap-3 w-full">
			<div className="flex flex-col gap-1 text-center">
				<h2 ref={titleRef} tabIndex={-1} className={clsx('text-lg font-semibold outline-none', bodyClass)}>이메일 찾기</h2>
				<p className={clsx('text-sm leading-relaxed break-keep', mutedClass)}>
					기존 계정에 가입할 때 입력한 이름과 휴대폰 번호를 입력해 주세요.
				</p>
			</div>

			<div className="flex flex-col gap-1">
				<label htmlFor="link-find-email-name" className={clsx('text-sm font-medium', bodyClass)}>이름</label>
				<Input
					id="link-find-email-name"
					type="text"
					name="link-find-email-name"
					autoComplete="name"
					enterKeyHint="next"
					theme={theme}
					fontSize="text-base"
					className="min-h-[44px]"
					value={name}
					onChange={(e) => setName(e.target.value)}
					onKeyDown={handleKeyDown}
					disabled={loading}
				/>
				{nameError && <p role="alert" className="text-sm text-red-400">{nameError}</p>}
			</div>

			<div className="flex flex-col gap-1">
				<label htmlFor="link-find-email-phone" className={clsx('text-sm font-medium', bodyClass)}>휴대폰 번호</label>
				<Input
					id="link-find-email-phone"
					type="tel"
					inputMode="numeric"
					autoComplete="tel-national"
					enterKeyHint="search"
					placeholder="01012345678"
					theme={theme}
					fontSize="text-base"
					className="min-h-[44px]"
					value={phone}
					onChange={(e) => setPhone(e.target.value.replace(/[^0-9-\s]/g, ''))}
					onKeyDown={handleKeyDown}
					disabled={loading}
					maxLength={13}
				/>
				{phoneError && <p role="alert" className="text-sm text-red-400">{phoneError}</p>}
			</div>

			<LinkFindButton
				appearance="action"
				onClick={() => { void handleFind(); }}
				disabled={loading || isCooldownActive}
			>
				{loading ? '찾는 중...' : '이메일 찾기'}
			</LinkFindButton>

			<div aria-live="polite" className="mt-1">
				{state.kind === 'done' && results.length > 0 && (
					<div className={clsx('rounded-md p-4 flex flex-col gap-3', resultBoxClass)}>
						<p ref={resultTitleRef} tabIndex={-1} className={clsx('font-semibold outline-none', bodyClass)}>
							{results.length === 1 ? '가입된 이메일을 찾았어요' : `입력한 정보로 찾은 이메일이 ${results.length}개예요`}
						</p>
						{results.length > 1 && (
							<p className={clsx('text-sm', mutedClass)}>사용할 계정을 선택해 주세요.</p>
						)}
						<ul className="flex flex-col gap-2">
							{visible.map((account, index) => (
								<li key={account.maskedEmail.trim().toLowerCase()}>
									<button
										type="button"
										aria-pressed={selectedIndex === index}
										onClick={() => setSelectedIndex(index)}
										className={clsx(
											'w-full min-h-[44px] rounded-md px-2 py-2 text-left flex flex-col gap-1 cursor-pointer',
											results.length > 1 && 'border',
											results.length > 1 && selectedIndex === index
												? theme === 'neon' ? 'border-[var(--neon-cyan)]' : 'border-green-600'
												: results.length > 1 ? 'border-transparent' : '',
										)}
									>
									<span className={clsx('text-xl font-bold break-all', maskedClass)}>{account.maskedEmail}</span>
									{isKakaoOnlyAccount(account) ? (
										<span className={clsx('text-sm break-keep', mutedClass)}>{KAKAO_ONLY_ACCOUNT_MESSAGE}</span>
									) : !account.hasEmailLogin ? (
										<span className={clsx('text-sm break-keep', mutedClass)}>소셜 로그인으로 가입한 계정이에요. 가입한 소셜 로그인을 이용해 주세요.</span>
									) : account.providers.includes('kakao') ? (
										<span className={clsx('text-sm break-keep', mutedClass)}>이메일 로그인과 카카오 로그인을 모두 사용할 수 있어요.</span>
									) : null}
									</button>
								</li>
							))}
						</ul>
						{results.length > MAX_VISIBLE_RESULTS && (
							<p className={clsx('text-sm', mutedClass)}>더 많은 계정이 있으면 관리자에게 문의해 주세요.</p>
						)}
						<p className={clsx('text-sm break-keep', mutedClass)}>
							개인정보 보호를 위해 일부만 보여드려요. 연동 화면에 전체 이메일을 입력해 주세요.
						</p>
						<LinkFindButton
							theme={theme}
							onClick={() => onBack(visibleMasked)}
						>
							연동 화면으로 돌아가기
						</LinkFindButton>
						<div className="flex flex-col gap-3">
							{visible.some((account) => account.hasEmailLogin) && (
								<LinkFindButton
									theme={theme}
									onClick={() => onGoFindPassword(normalizeRecoveryPhone(phone), firstMasked, visibleMasked)}
								>
									비밀번호도 잊으셨나요?
								</LinkFindButton>
							)}
							<LinkFindButton
								theme={theme}
								onClick={() => setState({ kind: 'idle' })}
							>
								다시 찾기
							</LinkFindButton>
						</div>
					</div>
				)}

				{state.kind === 'done' && results.length === 0 && (
					<div className={clsx('rounded-md p-4 flex flex-col gap-3', resultBoxClass)}>
						<p ref={resultTitleRef} tabIndex={-1} className={clsx('font-semibold outline-none break-keep', theme === 'neon' ? 'text-[var(--neon-yellow)]' : bodyClass)}>
							입력한 정보와 일치하는 계정을 찾지 못했어요
						</p>
						<p className={clsx('text-sm break-keep', mutedClass)}>
							이름과 휴대폰 번호를 다시 확인해 주세요. 처음 이용하신다면 {providerLabel}로 새로 가입할 수 있어요.
						</p>
						<LinkFindButton
							appearance="action"
							onClick={() => setState({ kind: 'idle' })}
						>
							다시 입력하기
						</LinkFindButton>
						<LinkFindButton
							appearance="action"
							onClick={onSignupNew}
						>
							{providerLabel}로 신규 가입하기
						</LinkFindButton>
						<LinkFindButton
							theme={theme}
							onClick={() => onBack()}
						>
							연동 화면으로 돌아가기
						</LinkFindButton>
					</div>
				)}

				{state.kind === 'error' && (
					<div className={clsx('rounded-md p-4 flex flex-col gap-3', resultBoxClass)}>
						<p ref={resultTitleRef} tabIndex={-1} role="alert" className="text-sm outline-none text-red-400">
							{state.message ?? '이메일을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'}
						</p>
						{isCooldownActive && (
						<span className="mt-1 block text-sm text-red-400">{cooldownSeconds}초 후 다시 시도해 주세요</span>
						)}
						<LinkFindButton
							appearance="action"
							onClick={() => { void handleFind(); }}
							disabled={isCooldownActive}
						>
							다시 시도
						</LinkFindButton>
					</div>
				)}
			</div>

			{!(state.kind === 'done' && results.length > 0) && !(state.kind === 'done' && results.length === 0) && (
				<LinkFindButton
					theme={theme}
					onClick={() => onBack()}
				>
					연동 화면으로 돌아가기
				</LinkFindButton>
			)}
		</div>
	);
};

export default LinkFindEmailPanel;
