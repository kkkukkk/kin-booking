import { useMutation } from '@tanstack/react-query';
// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
// import { login, logout, register, signInWithGoogle, signInWithKakao } from '@/api/auth';
import { login, logout, register, signInWithKakao } from '@/api/auth';
import useToast from '@/hooks/useToast';
import { clearRecoverySession } from '@/util/recoverySession';

export const useLogin = () => {
	const { showToast } = useToast();

	return useMutation({
		mutationFn: ({ email, password }: { email: string; password: string }) => login(email, password),
		onSuccess: () => {
			// 일반 이메일 로그인이 끝났으면 남아 있을 수 있는 recovery 표시를 정리한다.
			clearRecoverySession();
		},
		onError: (error: Error) => {
			// supabase 사용으로 메세지에 의존하여 분기 처리
			if (error.message === "Invalid login credentials") {
				showToast({
					message: "이메일 또는 비밀번호를 확인해 주세요. 카카오로 가입한 계정은 카카오 로그인을 이용해 주세요.",
					iconType: "error",
					autoCloseTime: 3000,
				});
			} else if (error.message === "Email not confirmed") {
				showToast({
					message: "이메일 인증 후 로그인할 수 있어요.",
					iconType: "warning",
					autoCloseTime: 3000,
				});
			} else if (error.message === "Account is not active") {
				showToast({
					message: "비활성화(탈퇴 등)된 계정이에요. 관리자에게 문의해주세요.",
					iconType: "error",
					autoCloseTime: 3000,
				});
			} else {
				showToast({
					message: "로그인 중 오류가 발생했어요.",
					iconType: "error",
					autoCloseTime: 3000,
				});
			}
		},
		retry: false,
	});
};

export const useKakaoLogin = () => {
	const { showToast } = useToast();

	return useMutation({
		mutationFn: signInWithKakao,
		onError: () => {
			showToast({
				message: '카카오 로그인 중 오류가 발생했어요.',
				iconType: 'error',
				autoCloseTime: 3000,
			});
		},
		retry: false,
	});
};

// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
// export const useGoogleLogin = () => {
// 	const { showToast } = useToast();
//
// 	return useMutation({
// 		mutationFn: signInWithGoogle,
// 		onError: () => {
// 			showToast({
// 				message: '구글 로그인 중 오류가 발생했어요.',
// 				iconType: 'error',
// 				autoCloseTime: 3000,
// 			});
// 		},
// 		retry: false,
// 	});
// };

export const useRegister = () => {
	const { showToast } = useToast();

	const mutation = useMutation({
		mutationFn: register,
		onError: () => {
			showToast({
				// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
				// message: '이메일 회원가입은 종료됐어요. 카카오 또는 구글로 시작해주세요.',
				message: '이메일 회원가입은 종료됐어요. 카카오로 시작해주세요.',
				iconType: 'warning',
				autoCloseTime: 4000,
			});
		},
	});

	return {
		...mutation,
		mutateAsync: mutation.mutateAsync,
	};
};

export const useLogout = () => {
	const { showToast } = useToast();

	return useMutation({
		mutationFn: async () => {
			if (typeof window !== 'undefined') {
				localStorage.setItem('isLoggingOut', '1');
			}
			// 세션 삭제 200ms 늦춤
			await new Promise((resolve) => setTimeout(resolve, 200));
			return logout();
		},
		onSuccess: () => {
			// 로그아웃 완료 후 플래그 정리
			if (typeof window !== 'undefined') {
				setTimeout(() => {
					localStorage.removeItem('isLoggingOut');
				}, 1000); // 1초 후 플래그 제거
			}
		},
		onError: (error: Error) => {
			console.error('Logout error:', error);
			// 에러 발생 시 플래그 정리
			if (typeof window !== 'undefined') {
				localStorage.removeItem('isLoggingOut');
			}
			showToast({
				message: "로그아웃 중 오류가 발생했어요.",
				iconType: "error",
				autoCloseTime: 3000,
			});
		},
	});
};