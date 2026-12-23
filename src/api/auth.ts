import { supabase } from "@/lib/supabaseClient";
import { CreateUserDto } from "@/types/dto/user";
import { getKakaoOAuthCallbackUrl, KAKAO_OAUTH_SCOPES } from "@/constants/kakaoAuth";
// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
// import { getGoogleOAuthCallbackUrl } from "@/constants/googleAuth";

const EMAIL_SIGNUP_DISABLED_ERROR = 'EMAIL_SIGNUP_DISABLED';

export const login = async (email: string, password: string) => {
	// 1. 먼저 상태 조회
	const { data: status, error: statusError } = await supabase.rpc('check_user_status_by_email', { p_email: email });

	if (statusError) throw statusError;

	if (!status) {
		throw new Error('Invalid login credentials');
	}

	if (status !== 'active') {
		throw new Error('Account is not active');
	}

	// 2. active면 로그인 진행
	const { data, error } = await supabase.auth.signInWithPassword({
		email: email,
		password: password
	});

	if (error) throw error;

	if (!data.user.email_confirmed_at) {
		await supabase.auth.signOut(); // 자동 로그인 방지
		throw new Error("Email not confirmed");
	}

	return data;
}

export const signInWithKakao = async () => {
	const { data, error } = await supabase.auth.signInWithOAuth({
		provider: 'kakao',
		options: {
			redirectTo: getKakaoOAuthCallbackUrl(),
			scopes: KAKAO_OAUTH_SCOPES,
		},
	});

	if (error) throw error;
	return data;
};

// TODO: Google 로그인 비활성화 (2026-12-14, 재활성화 시 주석 해제)
// export const signInWithGoogle = async () => {
// 	const { data, error } = await supabase.auth.signInWithOAuth({
// 		provider: 'google',
// 		options: {
// 			redirectTo: getGoogleOAuthCallbackUrl(),
// 		},
// 	});
//
// 	if (error) throw error;
// 	return data;
// };

// 인증 메일 재전송
export const resendConfirmationEmail = async (email: string) => {
	const { error } = await supabase.auth.resend({
		type: 'signup',
		email: email,
		options: {
			// 회원가입과 동일한 redirect URL 사용
			emailRedirectTo: 'https://kin-booking.vercel.app/auth/callback?source=email',
			//emailRedirectTo: 'http://localhost:3000/auth/callback?source=email',
		}
	});

	if (error) {
		throw error;
	}
	
	return true;
};

/** 신규 이메일 가입 불가 — 소셜 가입만 허용 (레거시 로그인은 login() 사용) */
export const register = async (_dto: CreateUserDto): Promise<never> => {
	throw new Error(EMAIL_SIGNUP_DISABLED_ERROR);
};

export const logout = async (): Promise<boolean> => {
	const { error } = await supabase.auth.signOut();
	if (error) throw error;
	return true;
};