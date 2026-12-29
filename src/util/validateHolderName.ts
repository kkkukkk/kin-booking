const HOLDER_NAME_PATTERN = /^[가-힣A-Za-z '\-.·]+$/;

export const normalizeHolderName = (value: string): string =>
	value.trim().replace(/\s+/g, ' ');

export const validateHolderName = (value: string): boolean => {
	const normalized = normalizeHolderName(value);
	return normalized.length >= 2 && normalized.length <= 30 && HOLDER_NAME_PATTERN.test(normalized);
};
