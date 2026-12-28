import { createClient } from '@supabase/supabase-js';
import { captureRecoveryHashAtStartup } from '@/util/recoverySession';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
	throw new Error('Missing Supabase environment variables!');
}

// recovery 링크의 URL hash는 클라이언트가 초기화하며 지우므로, 그 전에 type=recovery를 확인해 표시해 둔다.
captureRecoveryHashAtStartup();

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export function getStorageImageUrl(bucket: string, filePath: string) {
	//테스트
	bucket = 'kin';
	filePath = 'images/background.jpg';

	const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
	return data.publicUrl;
}

