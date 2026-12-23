import { useQuery } from '@tanstack/react-query';
import { fetchCanonicalUserId } from '@/api/authMapping';
import { useSession } from '@/hooks/useSession';

export const canonicalUserIdQueryKey = ['canonical_user_id'] as const;

const useCanonicalUserIdQuery = (enabled = true) => {
	const { isLoggedIn } = useSession();

	return useQuery({
		queryKey: canonicalUserIdQueryKey,
		queryFn: fetchCanonicalUserId,
		enabled: enabled && isLoggedIn,
		staleTime: 60_000,
	});
};

/** 매핑 반영된 public.users.id (카카오 재로그인 시 session.user.id와 다를 수 있음) */
export const useAppUserId = () => {
	const { session, isLoggedIn, loading: sessionLoading } = useSession();
	const { data: canonicalUserId, isLoading: canonicalLoading } = useCanonicalUserIdQuery(isLoggedIn);

	return {
		appUserId: canonicalUserId ?? (isLoggedIn ? session?.user?.id ?? null : null),
		isLoading: sessionLoading || (isLoggedIn && canonicalLoading),
	};
};
