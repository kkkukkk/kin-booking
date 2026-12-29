/** 대상 계정 이메일 미인증으로 자동 연동이 막혔을 때 resolvePostLoginPath가 돌려주는 표시값 (실제 경로 아님) */
export const TARGET_EMAIL_NOT_VERIFIED_PATH = 'target-email-not-verified';

import { supabase } from '@/lib/supabaseClient';
import { syncSocialMappingIfNeeded } from '@/api/authMapping';
import { SIGNUP_CHECK_PATH } from '@/constants/onboarding';
import { isOnboardingComplete, OnboardingStatus } from '@/types/model/onboarding';
import { SignupMethod } from '@/types/model/signupMethod';
import type { Session } from '@supabase/supabase-js';

export interface CompleteOnboardingDto {
	name: string;
	email: string;
	phoneNumber: string;
	marketingConsent: boolean;
	signupMethod: SignupMethod;
}

const parseOnboardingStatus = (data: unknown): OnboardingStatus => {
	if (!data || typeof data !== 'object') {
		return { hasProfile: false, profileCompleted: false };
	}

	const row = data as Record<string, unknown>;
	return {
		hasProfile: Boolean(row.hasProfile ?? row.hasprofile),
		profileCompleted: Boolean(row.profileCompleted ?? row.profilecompleted),
	};
};

export const fetchOnboardingStatus = async (): Promise<OnboardingStatus> => {
	const { data, error } = await supabase.rpc('get_onboarding_status');

	if (error) throw error;
	return parseOnboardingStatus(data);
};

/**
 * 소셜 로그인 직후: 매핑 sync + 온보딩 상태 조회
 */
export const prepareSocialLoginSession = async (session: Session): Promise<OnboardingStatus> => {
	const signupMethod = getSignupMethodFromSession(session);
	let socialMappingReason: string | undefined;
	if (signupMethod !== 'email' && session.user.email) {
		const mapping = await syncSocialMappingIfNeeded(signupMethod, session.user.email);
		socialMappingReason = mapping.reason;
	}
	const status = await fetchOnboardingStatus();
	return socialMappingReason ? { ...status, socialMappingReason } : status;
};

/** 소셜/이메일 로그인 직후 이동 경로 */
export const resolvePostLoginPath = async (session: Session): Promise<string> => {
	const onboarding = await prepareSocialLoginSession(session);

	// 대상 계정의 이메일 인증이 끝나지 않아 자동 연동이 막힌 경우: 호출한 화면에서 안내한다.
	if (onboarding.socialMappingReason === 'TARGET_EMAIL_NOT_VERIFIED') {
		return TARGET_EMAIL_NOT_VERIFIED_PATH;
	}

	if (!isOnboardingComplete(onboarding)) {
		return SIGNUP_CHECK_PATH;
	}

	if (session.user.email) {
		const { data: status, error: statusError } = await supabase.rpc('check_user_status_by_email', {
			p_email: session.user.email,
		});

		if (statusError) throw statusError;

		if (status && status !== 'active') {
			await supabase.auth.signOut();
			throw new Error('Account is not active');
		}
	}

	return '/';
};

export const getSignupMethodFromSession = (session: Session): SignupMethod => {
	const provider =
		session.user.app_metadata?.provider ??
		session.user.identities?.find((identity) => identity.provider !== 'email')?.provider ??
		session.user.identities?.[0]?.provider ??
		'email';

	if (provider === 'kakao') return 'kakao';
	if (provider === 'google') return 'google';
	return 'email';
};

/** 소셜 가입 온보딩: auth.users에 이메일·비밀번호 로그인 수단 추가 */
export const setAuthCredentialsForOnboarding = async ({
	email,
	password,
	needsEmailUpdate,
}: {
	email: string;
	password: string;
	needsEmailUpdate: boolean;
}) => {
	const payload = needsEmailUpdate ? { email, password } : { password };
	const { error } = await supabase.auth.updateUser(payload);
	if (error) throw error;
};

export const completeOnboarding = async ({
	name,
	email,
	phoneNumber,
	marketingConsent,
	signupMethod,
}: CompleteOnboardingDto) => {
	const { data, error } = await supabase.rpc('complete_onboarding', {
		p_name: name,
		p_email: email,
		p_phone_number: phoneNumber.replace(/[^0-9]/g, ''),
		p_marketing_consent: marketingConsent,
		p_signup_method: signupMethod,
	});

	if (error) throw error;
	return data;
};
