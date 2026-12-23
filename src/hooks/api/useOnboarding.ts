import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { completeOnboarding, fetchOnboardingStatus } from '@/api/onboarding';
import { isOnboardingComplete } from '@/types/model/onboarding';
import { CompleteOnboardingDto } from '@/api/onboarding';

export const onboardingStatusQueryKey = ['onboarding_status'] as const;

export const useOnboardingStatus = (enabled: boolean) => {
	return useQuery({
		queryKey: onboardingStatusQueryKey,
		queryFn: fetchOnboardingStatus,
		enabled,
		staleTime: 0,
		retry: 1,
	});
};

export const useNeedsOnboarding = (isLoggedIn: boolean) => {
	const query = useOnboardingStatus(isLoggedIn);
	const isOnboardingError = isLoggedIn && query.isError;

	return {
		...query,
		isError: isOnboardingError,
		needsOnboarding: query.data ? !isOnboardingComplete(query.data) : false,
	};
};

export const useCompleteOnboarding = () => {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (dto: CompleteOnboardingDto) => completeOnboarding(dto),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: onboardingStatusQueryKey });
		},
	});
};
