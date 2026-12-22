import Card from '@/components/Card';
import SignupOnboardingClient from './components/SignupOnboardingClient';

const SignupOnboardingPage = () => {
	return (
		<Card
			innerScroll
			className="mx-auto"
			width="w-[80%]"
		>
			<SignupOnboardingClient />
		</Card>
	);
};

export default SignupOnboardingPage;
