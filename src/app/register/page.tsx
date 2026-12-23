import { redirect } from 'next/navigation';

/** @deprecated 신규 이메일 가입 중단 — /login 으로 안내 */
const RegisterPage = () => {
	redirect('/login');
};

export default RegisterPage;
