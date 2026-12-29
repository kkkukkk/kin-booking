'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { canonicalUserIdQueryKey } from '@/hooks/api/useCanonicalUser';
import { onboardingStatusQueryKey } from '@/hooks/api/useOnboarding';
import { removeRefundQueries } from '@/hooks/api/refundQueryKeys';

/** 로그인/로그아웃 시 canonical user id 등 사용자 캐시를 갱신 */
const AuthQuerySync = () => {
	const queryClient = useQueryClient();
	// undefined: 아직 확인 전. 로그인 사용자가 바뀌면(다른 계정으로 전환) 이전 사용자의 환불 캐시를 지운다.
	const previousUserIdRef = useRef<string | null | undefined>(undefined);

	useEffect(() => {
		const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
			const nextUserId = session?.user?.id ?? null;
			const previousUserId = previousUserIdRef.current;
			previousUserIdRef.current = nextUserId;
			if (event === 'SIGNED_OUT') {
				removeRefundQueries(queryClient);
				queryClient.removeQueries({ queryKey: canonicalUserIdQueryKey });
				queryClient.removeQueries({ queryKey: ['user'] });
				queryClient.removeQueries({ queryKey: onboardingStatusQueryKey });
				return;
			}

			if (previousUserId && nextUserId && previousUserId !== nextUserId) {
				removeRefundQueries(queryClient);
			}

			if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED') {
				queryClient.invalidateQueries({ queryKey: canonicalUserIdQueryKey });
				queryClient.invalidateQueries({ queryKey: onboardingStatusQueryKey });
			}
		});

		return () => subscription.unsubscribe();
	}, [queryClient]);

	return null;
};

export default AuthQuerySync;
