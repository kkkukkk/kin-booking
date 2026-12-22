/**
 * 권한 거부(42501 / FORBIDDEN 등) 오류를 사용자 문구로 바꾼다.
 * 해당하는 코드가 없으면 null을 반환하므로 호출부는 기존 문구로 폴백한다.
 */
const PERMISSION_MESSAGES: Array<{ match: string; message: string }> = [
	{ match: 'NOT_FRIENDS', message: '친구인 사용자에게만 티켓을 양도할 수 있어요.' },
	{ match: 'FORBIDDEN', message: '이 작업을 수행할 권한이 없어요.' },
	{ match: 'row-level security', message: '이 작업을 수행할 권한이 없어요.' },
	{ match: 'permission denied', message: '이 작업을 수행할 권한이 없어요.' },
];

export const getPermissionErrorMessage = (error: unknown): string | null => {
	if (!error || typeof error !== 'object') return null;
	const { code, message } = error as { code?: string; message?: string };
	const text = typeof message === 'string' ? message : '';

	const matched = PERMISSION_MESSAGES.find(item => text.includes(item.match));
	if (matched) return matched.message;
	if (code === '42501') return '이 작업을 수행할 권한이 없어요.';
	return null;
};
