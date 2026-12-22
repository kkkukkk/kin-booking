import { SignupMethod } from '@/types/model/signupMethod';

export interface LinkSocialToExistingAccountResult {
	userId: string;
	linkedProvider: SignupMethod;
}

/** ensure_social_mapping_by_email RPC 응답 */
export interface EnsureSocialMappingResult {
	linked: boolean;
	synced?: boolean;
	userId?: string;
	provider?: SignupMethod;
	profileCompleted?: boolean;
	reason?: string;
}
