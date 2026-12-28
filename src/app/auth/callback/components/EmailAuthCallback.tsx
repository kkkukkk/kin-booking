'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { updateEmailVerificationStatus } from '@/api/user';
import { fetchCanonicalUserId } from '@/api/authMapping';
import useToast from '@/hooks/useToast';

const EmailAuthCallback = () => {
	const router = useRouter();
	const { showToast } = useToast();

	useEffect(() => {
		let isProcessing = false;

		const handleEmailVerification = async () => {
			if (isProcessing) return;
			isProcessing = true;

			try {
				const { data: { session }, error: sessionError } = await supabase.auth.getSession();

				if (sessionError) {
					showToast({
						message: '인증 정보를 확인하지 못했어요. 다시 로그인해주세요.',
						iconType: 'error',
						autoCloseTime: 3000,
					});
					router.replace('/login');
					return;
				}

				if (session?.user) {
					if (session.user.email_confirmed_at) {
						try {
							const userId = (await fetchCanonicalUserId()) ?? session.user.id;
							await updateEmailVerificationStatus(userId);
							await supabase.auth.signOut();

							showToast({
								message: '이메일 인증이 완료됐어요! 환영합니다!',
								iconType: 'success',
								autoCloseTime: 3000,
							});
							router.replace('/login');
							return;
						} catch (updateError) {
							if (
								updateError instanceof Error &&
								(updateError.message.includes('403') ||
									updateError.message.includes('Email link is invalid') ||
									updateError.message.includes('expired'))
							) {
								showToast({
									message: '이메일 링크가 만료됐어요. 관리자에게 문의해주세요.',
									iconType: 'warning',
									autoCloseTime: 3000,
								});
								router.replace('/login');
								return;
							}
						}
					}
				} else {
					showToast({
						message: '인증 정보를 찾을 수 없어요. 인증 메일의 링크를 다시 확인해주세요.',
						iconType: 'error',
						autoCloseTime: 3000,
					});
					router.replace('/login');
					return;
				}

				// 세션은 있지만 인증이 확인되지 않았거나, 인증 상태 갱신이 만료 외의 이유로 실패한 경우
				showToast({
					message: '이메일 인증을 완료하지 못했어요. 다시 시도해주세요.',
					iconType: 'error',
					autoCloseTime: 3000,
				});
				router.replace('/login');
			} catch {
				showToast({
					message: '이메일 인증 처리 중 오류가 발생했어요.',
					iconType: 'error',
					autoCloseTime: 3000,
				});
				router.replace('/login');
			} finally {
				isProcessing = false;
			}
		};

		handleEmailVerification();
	}, [router, showToast]);

	return (
		<div className="min-h-[40vh] flex flex-col items-center justify-center gap-3 px-4" role="status" aria-live="polite">
			<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-current opacity-60" aria-hidden="true" />
			<p className="text-sm text-center opacity-70">확인하는 중이에요…</p>
		</div>
	);
};

export default EmailAuthCallback;
