export interface OnboardingStatus {
	hasProfile: boolean;
	profileCompleted: boolean;
}

export const isOnboardingComplete = (status: OnboardingStatus) =>
	status.hasProfile && status.profileCompleted;
