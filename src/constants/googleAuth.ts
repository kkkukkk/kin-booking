export const GOOGLE_OAUTH_CALLBACK_PATH = '/auth/callback?source=google';

export const getGoogleOAuthCallbackUrl = () => {
	if (typeof window === 'undefined') return '';
	return `${window.location.origin}${GOOGLE_OAUTH_CALLBACK_PATH}`;
};
