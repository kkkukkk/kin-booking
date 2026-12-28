import { supabase } from '@/lib/supabaseClient';
import { clearPendingSocialAuthId } from '@/constants/authMapping';
import { SignupMethod } from '@/types/model/signupMethod';
import { EnsureSocialMappingResult, LinkSocialToExistingAccountResult } from '@/types/model/authMapping';
import { logAuthError, toAuthErrorCode } from '@/api/authErrorLog';

const toLogProvider = (provider: SignupMethod): 'email' | 'kakao' | 'google' | null =>
	provider === 'kakao' || provider === 'google' || provider === 'email' ? provider : null;

/** auth.uid() → public.users.id (매핑 없으면 auth.uid() 그대로) */
export const fetchCanonicalUserId = async (): Promise<string | null> => {
	const { data, error } = await supabase.rpc('get_canonical_user_id');
	if (error) throw error;
	return data ?? null;
};

/**
 * 카카오/구글 선로그인 → 이메일 로그인 후 호출
 * @param socialAuthId 연동 전 orphan auth id (sessionStorage에 저장해 둔 값)
 */
export const linkSocialToExistingAccountByMapping = async (
	socialAuthId: string,
	provider: SignupMethod,
): Promise<LinkSocialToExistingAccountResult> => {
	if (provider === 'email') {
		throw new Error('NOT_SOCIAL_PROVIDER');
	}

	const { data, error } = await supabase.rpc('link_social_to_existing_account', {
		p_social_auth_id: socialAuthId,
		p_provider: provider,
	});

	if (error) {
		void logAuthError({
			eventType: 'account_link_failed',
			provider: toLogProvider(provider),
			errorCode: toAuthErrorCode(error, 'LINK_RPC_FAILED'),
			metadata: { source: 'auth_mapping', stage: 'link_social_rpc', flow: 'account_link' },
		});
		if (error.message?.includes('TARGET_EMAIL_NOT_VERIFIED')) {
			throw new Error('TARGET_EMAIL_NOT_VERIFIED');
		}
		if (error.message?.includes('INVALID_PROVIDER')) {
			throw new Error('INVALID_PROVIDER');
		}
		if (error.message?.includes('PROFILE_NOT_FOUND')) {
			throw new Error('PROFILE_NOT_FOUND');
		}
		if (error.message?.includes('SOCIAL_ALREADY_MAPPED')) {
			throw new Error('SOCIAL_ALREADY_MAPPED');
		}
		if (error.message?.includes('SOCIAL_AUTH_NOT_FOUND')) {
			throw new Error('SOCIAL_AUTH_NOT_FOUND');
		}
		throw error;
	}

	return data as LinkSocialToExistingAccountResult;
};

interface LinkAccountByMappingParams {
	email: string;
	password: string;
	socialAuthId: string;
	provider: SignupMethod;
}

/** 체크 페이지: 기존 계정 확인 → 이메일 로그인 → 매핑 RPC */
export const linkAccountByMapping = async ({
	email,
	password,
	socialAuthId,
	provider,
}: LinkAccountByMappingParams) => {
	const { data: status, error: statusError } = await supabase.rpc('check_user_status_by_email', {
		p_email: email,
	});

	if (statusError) {
		void logAuthError({
			eventType: 'account_link_failed',
			provider: toLogProvider(provider),
			errorCode: toAuthErrorCode(statusError, 'STATUS_CHECK_FAILED'),
			metadata: { source: 'signup_check', stage: 'check_user_status', flow: 'account_link' },
		});
		throw statusError;
	}
	if (!status) {
		void logAuthError({
			eventType: 'account_link_blocked',
			provider: toLogProvider(provider),
			errorCode: 'USER_NOT_FOUND',
			metadata: { source: 'signup_check', stage: 'check_user_status', reason: 'USER_NOT_FOUND', flow: 'account_link' },
		});
		throw new Error('USER_NOT_FOUND');
	}
	if (status !== 'active') {
		void logAuthError({
			eventType: 'account_link_blocked',
			provider: toLogProvider(provider),
			errorCode: 'ACCOUNT_NOT_ACTIVE',
			metadata: { source: 'signup_check', stage: 'check_user_status', reason: 'ACCOUNT_NOT_ACTIVE', flow: 'account_link' },
		});
		throw new Error('ACCOUNT_NOT_ACTIVE');
	}

	const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
	if (signInError) {
		void logAuthError({
			eventType: 'account_link_failed',
			provider: toLogProvider(provider),
			errorCode: signInError.message === 'Invalid login credentials'
				? 'INVALID_CREDENTIALS'
				: signInError.message === 'Email not confirmed'
					? 'EMAIL_NOT_CONFIRMED'
					: toAuthErrorCode(signInError, 'SIGN_IN_FAILED'),
			metadata: {
				source: 'signup_check',
				stage: 'email_sign_in',
				flow: 'account_link',
				...(typeof signInError.status === 'number' ? { http_status: signInError.status } : {}),
			},
		});
		if (signInError.message === 'Invalid login credentials') {
			throw new Error('INVALID_CREDENTIALS');
		}
		if (signInError.message === 'Email not confirmed') {
			throw new Error('EMAIL_NOT_CONFIRMED');
		}
		throw signInError;
	}

	try {
		return await linkSocialToExistingAccountByMapping(socialAuthId, provider);
	} catch (linkError) {
		clearPendingSocialAuthId();
		try {
			await supabase.auth.signOut();
		} catch {
			// signOut 실패가 원래 연동 실패 원인을 덮지 않도록 무시
		}
		throw linkError;
	}
};

/**
 * 카카오/구글 자동 연동(동일 이메일) 후 매핑이 없을 때 복구.
 * Supabase SQL Editor에 ensure_social_mapping_by_email 함수가 있어야 합니다.
 */
export const ensureSocialMappingByEmail = async (): Promise<EnsureSocialMappingResult> => {
	const { data, error } = await supabase.rpc('ensure_social_mapping_by_email');

	if (error) {
		if (error.message?.includes('does not exist')) {
			return { linked: false, reason: 'RPC_NOT_DEPLOYED' };
		}
		void logAuthError({
			eventType: 'social_mapping_sync_failed',
			errorCode: toAuthErrorCode(error, 'MAPPING_SYNC_FAILED'),
			metadata: { source: 'auth_mapping', stage: 'ensure_social_mapping', flow: 'social_login' },
		});
		throw error;
	}

	if (!data || typeof data !== 'object') {
		return { linked: false };
	}

	const row = data as Record<string, unknown>;
	const provider = row.provider;
	const reason = typeof row.reason === 'string' ? row.reason : undefined;
	if (reason === 'TARGET_EMAIL_NOT_VERIFIED') {
		void logAuthError({
			eventType: 'social_mapping_blocked',
			provider: provider === 'kakao' || provider === 'google' ? provider : null,
			errorCode: 'TARGET_EMAIL_NOT_VERIFIED',
			metadata: { source: 'auth_mapping', stage: 'ensure_social_mapping', reason: 'TARGET_EMAIL_NOT_VERIFIED', flow: 'social_login' },
		});
	}
	return {
		linked: Boolean(row.linked),
		synced: Boolean(row.synced),
		userId: typeof row.userId === 'string' ? row.userId : undefined,
		provider:
			provider === 'kakao' || provider === 'google' || provider === 'email'
				? provider
				: undefined,
		profileCompleted: Boolean(row.profileCompleted ?? row.profilecompleted),
		reason,
	};
};

/** 소셜 로그인 직후·체크 페이지: kakao/google 매핑 row upsert */
export const syncSocialMappingIfNeeded = async (
	signupMethod: SignupMethod,
	email: string | undefined,
): Promise<EnsureSocialMappingResult> => {
	if (signupMethod === 'email' || !email) {
		return { linked: false, reason: signupMethod === 'email' ? 'EMAIL_LOGIN' : 'NO_EMAIL' };
	}
	return ensureSocialMappingByEmail();
};
