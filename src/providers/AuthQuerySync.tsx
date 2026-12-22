'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseClient';
import { canonicalUserIdQueryKey } from '@/hooks/api/useCanonicalUser';
import { onboardingStatusQueryKey } from '@/hooks/api/useOnboarding';

/** 로그인/로그아웃 시 canonical user id 등 사용자 캐시를 갱신 */
const AuthQuerySync = () => {
	const queryClient = useQueryClient();

	useEffect(() => {
		const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
			if (event === 'SIGNED_OUT') {
				queryClient.removeQueries({ queryKey: canonicalUserIdQueryKey });
				queryClient.removeQueries({ queryKey: ['user'] });
				queryClient.removeQueries({ queryKey: onboardingStatusQueryKey });
				return;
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
