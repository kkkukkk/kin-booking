import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { linkAccountByMapping } from '@/api/authMapping';
import { clearPendingSocialAuthId } from '@/constants/authMapping';
import { onboardingStatusQueryKey } from '@/hooks/api/useOnboarding';
import { canonicalUserIdQueryKey } from '@/hooks/api/useCanonicalUser';
import { SignupMethod } from '@/types/model/signupMethod';
import { supabase } from '@/lib/supabaseClient';
import useToast from '@/hooks/useToast';

export const useLinkAccountByMapping = () => {
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const router = useRouter();

	return useMutation({
		mutationFn: ({
			email,
			password,
			socialAuthId,
			provider,
		}: {
			email: string;
			password: string;
			socialAuthId: string;
			provider: SignupMethod;
			/** true면 이메일/비밀번호 불일치 오류를 토스트 대신 호출한 화면의 인라인 문구로 표시한다. */
			inlineCredentialError?: boolean;
		}) => linkAccountByMapping({ email, password, socialAuthId, provider }),
		onSuccess: async () => {
			clearPendingSocialAuthId();
			await supabase.auth.refreshSession();
			queryClient.invalidateQueries({ queryKey: onboardingStatusQueryKey });
			queryClient.invalidateQueries({ queryKey: canonicalUserIdQueryKey });
			queryClient.invalidateQueries({ queryKey: ['user'] });
			showToast({
				message: '계정 연동이 완료됐어요.',
				iconType: 'success',
				autoCloseTime: 3000,
			});
			router.replace('/');
		},
		onError: (error: Error, variables) => {
			if (
				variables.inlineCredentialError &&
				(error.message === 'USER_NOT_FOUND' || error.message === 'INVALID_CREDENTIALS')
			) {
				return;
			}
			switch (error.message) {
				case 'USER_NOT_FOUND':
					showToast({
						message: '가입된 이메일이 없어요. 신규 가입을 이용해주세요.',
						iconType: 'warning',
						autoCloseTime: 3000,
					});
					break;
				case 'ACCOUNT_NOT_ACTIVE':
					showToast({
						message: '비활성화(탈퇴 등)된 계정이에요. 관리자에게 문의해주세요.',
						iconType: 'error',
						autoCloseTime: 3000,
					});
					break;
				case 'INVALID_CREDENTIALS':
					showToast({
						message: '이메일과 비밀번호를 확인해주세요.',
						iconType: 'error',
						autoCloseTime: 3000,
					});
					break;
				case 'EMAIL_NOT_CONFIRMED':
					showToast({
						message: '이메일 인증 후 연동할 수 있어요.',
						iconType: 'warning',
						autoCloseTime: 3000,
					});
					break;
				case 'TARGET_EMAIL_NOT_VERIFIED':
					showToast({
						message: '이메일 인증이 완료되지 않은 계정이에요. 인증 메일을 확인하거나 관리자에게 문의해 주세요.',
						iconType: 'error',
						autoCloseTime: 5000,
					});
					break;
				case 'SOCIAL_ALREADY_MAPPED':
					showToast({
						message: '이미 연동된 소셜 계정이에요.',
						iconType: 'warning',
						autoCloseTime: 4000,
					});
					break;
				case 'SOCIAL_AUTH_NOT_FOUND':
					showToast({
						message: '소셜 인증 정보를 찾을 수 없어요. 다시 로그인해주세요.',
						iconType: 'error',
						autoCloseTime: 4000,
					});
					break;
				default:
					showToast({
						message: '계정 연동 중 오류가 발생했어요.',
						iconType: 'error',
						autoCloseTime: 3000,
					});
			}
		},
		retry: false,
	});
};
