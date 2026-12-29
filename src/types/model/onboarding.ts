export interface OnboardingStatus {
	hasProfile: boolean;
	profileCompleted: boolean;
	/** 소셜 자동 연동(ensure_social_mapping_by_email) 결과 reason. 예: TARGET_EMAIL_NOT_VERIFIED */
	socialMappingReason?: string;
}

export const isOnboardingComplete = (status: OnboardingStatus) =>
	status.hasProfile && status.profileCompleted;
