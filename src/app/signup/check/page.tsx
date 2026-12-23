import Card from '@/components/Card';
import SignupCheckClient from './components/SignupCheckClient';

const SignupCheckPage = () => {
	return (
		<Card
			hasLogo
			innerScroll
			className="mx-auto"
			width="w-[80%]"
		>
			<SignupCheckClient />
		</Card>
	);
};

export default SignupCheckPage;
