

/** Public object base (no trailing slash): STORAGE_URL, or SUPABASE_URL + /storage/v1/object/public. */
export const getPublicStorageBaseUrl = (): string | null => {
	const storageUrl = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL?.trim();
	const origin = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
	const raw = storageUrl || (origin ? `${origin.replace(/\/$/, '')}/storage/v1/object/public` : '');
	if (!raw) return null;
	try {
		const parsed = new URL(raw);
		if (parsed.protocol !== 'https:' || !parsed.hostname) return null;
		return raw.replace(/\/$/, '');
	} catch {
		return null;
	}
};

/** Build a public object URL, or null when env is missing/invalid (no throw). */
export const publicStorageObjectUrl = (objectPath: string): string | null => {
	const base = getPublicStorageBaseUrl();
	if (!base) return null;
	return `${base}/${objectPath.replace(/^\//, '')}`;
};

export const getStorageUrl = (path: string): string => {
	const storageUrl = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL;
	if (!storageUrl) {
		throw new Error('NEXT_PUBLIC_SUPABASE_STORAGE_URL is not defined');
	}
	return `${storageUrl}/${path}`;
};

export const getEventPosterUrl = (eventId: string, version: number = 1, filename: string = 'poster', extension: string = 'jpg'): string => {
	const baseUrl = getStorageUrl(`kin/events/${eventId}/${filename}_v${version}.${extension}`);
	return baseUrl;
}; 