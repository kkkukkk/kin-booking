import { UserAuthMappingInfo } from '@/types/model/userManagement';

export type LoginProvider = 'email' | 'kakao' | 'google';

export type LoginMethodFilter = '' | 'email' | 'kakao' | 'email_kakao' | 'unverified';

export const LOGIN_PROVIDER_LABEL: Record<LoginProvider, string> = {
	email: '이메일',
	kakao: '카카오',
	google: '구글',
};

const PROVIDER_ORDER: LoginProvider[] = ['email', 'kakao', 'google'];

const isLoginProvider = (value: string): value is LoginProvider =>
	value === 'email' || value === 'kakao' || value === 'google';

export interface LoginMethodSummary {
	/** 관리 정보(RPC)를 읽지 못해 판단할 수 없음 */
	unknown: boolean;
	providers: LoginProvider[];
	/** 이메일 단독이면서 이메일 미인증 */
	unverifiedEmailOnly: boolean;
	emailAuthIds: string[];
	socialAuthIds: { provider: LoginProvider; authUserId: string }[];
}

/**
 * 로그인 수단 요약.
 * - 매핑이 없으면 이메일 가입 회원으로 본다.
 * - 소셜 매핑만 있으면 소셜 로그인만 가능한 회원으로 본다.
 */
export const summarizeLoginMethods = (
	authMappings: UserAuthMappingInfo[] | undefined,
	emailVerified: boolean,
	managementInfoAvailable: boolean,
): LoginMethodSummary => {
	if (!managementInfoAvailable || !authMappings) {
		return { unknown: true, providers: [], unverifiedEmailOnly: false, emailAuthIds: [], socialAuthIds: [] };
	}

	const providerSet = new Set<LoginProvider>();
	const emailAuthIds: string[] = [];
	const socialAuthIds: { provider: LoginProvider; authUserId: string }[] = [];

	for (const mapping of authMappings) {
		if (!isLoginProvider(mapping.provider)) continue;
		providerSet.add(mapping.provider);
		if (mapping.provider === 'email') {
			if (!emailAuthIds.includes(mapping.authUserId)) emailAuthIds.push(mapping.authUserId);
		} else if (!socialAuthIds.some((item) => item.authUserId === mapping.authUserId)) {
			socialAuthIds.push({ provider: mapping.provider, authUserId: mapping.authUserId });
		}
	}

	if (authMappings.length === 0) providerSet.add('email');

	const providers = PROVIDER_ORDER.filter((provider) => providerSet.has(provider));
	const emailOnly = providers.length === 1 && providers[0] === 'email';

	return {
		unknown: false,
		providers,
		unverifiedEmailOnly: emailOnly && !emailVerified,
		emailAuthIds,
		socialAuthIds,
	};
};

export const matchesLoginMethodFilter = (summary: LoginMethodSummary, filter: LoginMethodFilter): boolean => {
	if (!filter) return true;
	if (summary.unknown) return false;
	const hasEmail = summary.providers.includes('email');
	const hasKakao = summary.providers.includes('kakao');
	switch (filter) {
		case 'email':
			return hasEmail && !hasKakao;
		case 'kakao':
			return hasKakao && !hasEmail;
		case 'email_kakao':
			return hasEmail && hasKakao;
		case 'unverified':
			return summary.unverifiedEmailOnly;
		default:
			return true;
	}
};
