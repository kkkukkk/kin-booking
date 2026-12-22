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
					router.replace('/login');
					return;
				}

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

	return null;
};

export default EmailAuthCallback;
