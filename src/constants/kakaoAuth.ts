export const KAKAO_OAUTH_SCOPES = 'profile_nickname account_email';

export const KAKAO_OAUTH_CALLBACK_PATH = '/auth/callback?source=kakao';

export const getKakaoOAuthCallbackUrl = () => {
	if (typeof window === 'undefined') return '';
	return `${window.location.origin}${KAKAO_OAUTH_CALLBACK_PATH}`;
};
