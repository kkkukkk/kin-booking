'use client';

import { useState } from 'react';
import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import Input from '@/components/base/Input';
import InputWithPasswordToggle from '@/components/base/InputWithPasswordToggle';
import Button from '@/components/base/Button';
import { useLinkAccountByMapping } from '@/hooks/api/useAuthMapping';
import { getPendingSocialAuthId } from '@/constants/authMapping';
import { SignupMethod } from '@/types/model/signupMethod';
import useToast from '@/hooks/useToast';
import clsx from 'clsx';

interface SignupLinkFormProps {
	signupMethod: SignupMethod;
	providerLabel: string;
	socialAuthId: string;
	defaultEmail?: string;
}

const SignupLinkForm = ({
	signupMethod,
	providerLabel,
	socialAuthId,
	defaultEmail = '',
}: SignupLinkFormProps) => {
	const theme = useAppSelector((state: RootState) => state.theme.current);
	const { showToast } = useToast();
	const { mutate: linkAccount, isPending } = useLinkAccountByMapping();

	const [email, setEmail] = useState(defaultEmail);
	const [password, setPassword] = useState('');

	const mutedText = theme === 'normal' ? 'text-gray-500' : 'text-gray-400';

	const handleSubmit = () => {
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

		linkAccount({ email, password, socialAuthId: pendingId, provider: signupMethod });
	};

	const handleKeyPress = (e: React.KeyboardEvent) => {
		if (e.key === 'Enter') handleSubmit();
	};

	return (
		<div className="flex flex-col gap-3 w-full">
			<p className={clsx('text-sm text-center leading-relaxed', mutedText)}>
				가입 이메일·비밀번호로 기존 계정을 확인한 뒤
				<br />
				{providerLabel} 계정을 연결해요.
			</p>
			<Input
				placeholder="가입 이메일"
				type="email"
				autoComplete="email"
				name="link-email"
				fontSize="text-base"
				theme={theme}
				className="input-base"
				value={email}
				onChange={(e) => setEmail(e.target.value)}
				onKeyDown={handleKeyPress}
			/>
			<InputWithPasswordToggle
				placeholder="비밀번호"
				name="link-password"
				fontSize="text-base"
				theme={theme}
				className="input-base"
				value={password}
				onChange={(e) => setPassword(e.target.value)}
				onKeyDown={handleKeyPress}
			/>
			<Button
				type="button"
				theme="dark"
				padding="py-2.5"
				fontSize="text-base"
				width="w-full"
				onClick={handleSubmit}
				reverse={theme === 'normal'}
				light={theme !== 'normal'}
				className="font-semibold"
				disabled={isPending}
			>
				{isPending ? '연동 중...' : '연동하기'}
			</Button>
		</div>
	);
};

export default SignupLinkForm;
