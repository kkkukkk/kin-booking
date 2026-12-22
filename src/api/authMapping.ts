import { supabase } from '@/lib/supabaseClient';
import { clearPendingSocialAuthId } from '@/constants/authMapping';
import { SignupMethod } from '@/types/model/signupMethod';
import { EnsureSocialMappingResult, LinkSocialToExistingAccountResult } from '@/types/model/authMapping';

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

	if (statusError) throw statusError;
	if (!status) throw new Error('USER_NOT_FOUND');
	if (status !== 'active') throw new Error('ACCOUNT_NOT_ACTIVE');

	const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
	if (signInError) {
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
		throw error;
	}

	if (!data || typeof data !== 'object') {
		return { linked: false };
	}

	const row = data as Record<string, unknown>;
	const provider = row.provider;
	return {
		linked: Boolean(row.linked),
		synced: Boolean(row.synced),
		userId: typeof row.userId === 'string' ? row.userId : undefined,
		provider:
			provider === 'kakao' || provider === 'google' || provider === 'email'
				? provider
				: undefined,
		profileCompleted: Boolean(row.profileCompleted ?? row.profilecompleted),
		reason: typeof row.reason === 'string' ? row.reason : undefined,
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
