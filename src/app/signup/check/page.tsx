import Card from '@/components/Card';
import SignupCheckClient from './components/SignupCheckClient';

const SignupCheckPage = () => {
	return (
		<Card
			hasLogo
			innerScroll
			className="mx-auto max-[360px]:px-4"
			width="w-full md:w-[80%]"
		>
			<SignupCheckClient />
		</Card>
	);
};

export default SignupCheckPage;
