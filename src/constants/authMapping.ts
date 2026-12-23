/** 카카오 선로그인 후 이메일 로그인 전에 sessionStorage에 보관 */
export const PENDING_SOCIAL_AUTH_ID_KEY = 'pendingSocialAuthId';

export const setPendingSocialAuthId = (authUserId: string) => {
	if (typeof window === 'undefined') return;
	sessionStorage.setItem(PENDING_SOCIAL_AUTH_ID_KEY, authUserId);
};

export const getPendingSocialAuthId = (): string | null => {
	if (typeof window === 'undefined') return null;
	return sessionStorage.getItem(PENDING_SOCIAL_AUTH_ID_KEY);
};

export const clearPendingSocialAuthId = () => {
	if (typeof window === 'undefined') return;
	sessionStorage.removeItem(PENDING_SOCIAL_AUTH_ID_KEY);
};
