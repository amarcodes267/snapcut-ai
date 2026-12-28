import { requireSupabase } from '@/lib/supabase';
import { generateApiKey, sha256Hex } from '@/lib/utils';
import type { ApiKeyRecord } from '@/types/database';

export async function fetchUserApiKeys(userId: string): Promise<ApiKeyRecord[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('api_keys')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as ApiKeyRecord[];
}

export async function createApiKey(params: {
  userId: string;
  name: string;
}): Promise<{ record: ApiKeyRecord; rawKey: string }> {
  const supabase = requireSupabase();
  const { rawKey, prefix } = generateApiKey();
  const keyHash = await sha256Hex(rawKey);

  // rate_limit_per_min is enforced server-side (column-level INSERT grant excludes it)
  const { data, error } = await supabase
    .from('api_keys')
    .insert({
      user_id: params.userId,
      name: params.name.trim(),
      key_prefix: prefix,
      key_hash: keyHash,
      is_active: true,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return { record: data as ApiKeyRecord, rawKey };
}

export async function toggleApiKeyStatus(id: string, userId: string, isActive: boolean): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('api_keys')
    .update({ is_active: isActive })
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);
}

export async function deleteApiKey(id: string, userId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('api_keys').delete().eq('id', id).eq('user_id', userId);
  if (error) throw new Error(error.message);
}
