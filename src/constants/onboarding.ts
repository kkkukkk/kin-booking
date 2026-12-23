export const SIGNUP_CHECK_PATH = '/signup/check';
export const SIGNUP_ONBOARDING_PATH = '/signup/onboarding';

/** 프로필 미완료여도 접근 가능한 경로 */
export const onboardingAllowedPaths = [
	'/login',
	SIGNUP_CHECK_PATH,
	SIGNUP_ONBOARDING_PATH,
	'/auth/callback',
	'/auth/reset-password',
	'/maintenance',
] as const;

export const isOnboardingAllowedPath = (pathname: string) =>
	onboardingAllowedPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
