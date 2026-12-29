import { supabase } from '@/lib/supabaseClient';

export const UNVERIFIED_SOCIAL_SIGNOUT_FAILED_MESSAGE =
	'로그아웃을 완료하지 못했어요. 브라우저를 새로고침하거나 다시 로그인해 주세요.';

/** 이메일 미인증으로 막힌 소셜 세션을 로그아웃한다. 오류 반환과 예외 모두 실패로 보고 1회 재시도한다. */
export const signOutUnverifiedSocialSession = async (): Promise<boolean> => {
	for (let attempt = 0; attempt < 2; attempt += 1) {
		try {
			const { error } = await supabase.auth.signOut();
			if (!error) return true;
		} catch {
			// 재시도
		}
	}
	return false;
};
