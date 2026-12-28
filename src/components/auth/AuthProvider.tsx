import { useEffect, useRef, type ReactNode } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { fetchAccountSnapshot } from '@/services/auth.service';
import { useAuthStore } from '@/stores/authStore';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setSession, setAccountData, setInitialized, setAccountLoading, reset } = useAuthStore();
  const loadSeqRef = useRef(0);
  const initialLoadedUserRef = useRef<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setInitialized(true);
      return;
    }

    let mounted = true;

    const loadUser = async (userId: string) => {
      const seq = ++loadSeqRef.current;
      setAccountLoading(true);
      try {
        const snapshot = await fetchAccountSnapshot(userId);
        if (mounted && seq === loadSeqRef.current) {
          setAccountData(snapshot);
        }
      } catch (err) {
        console.error('Failed to load account snapshot:', err);
      } finally {
        if (mounted && seq === loadSeqRef.current) {
          setAccountLoading(false);
        }
      }
    };

    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!mounted) return;
        setSession(session);
        if (session?.user) {
          initialLoadedUserRef.current = session.user.id;
          await loadUser(session.user.id);
        } else {
          reset();
        }
      })
      .finally(() => {
        if (mounted) setInitialized(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      // Avoid duplicate snapshot fetch when INITIAL_SESSION fires alongside getSession()
      if (event === 'INITIAL_SESSION' && session?.user?.id && session.user.id === initialLoadedUserRef.current) {
        return;
      }
      setSession(session);
      if (session?.user) {
        initialLoadedUserRef.current = session.user.id;
        await loadUser(session.user.id);
      } else {
        initialLoadedUserRef.current = null;
        loadSeqRef.current += 1;
        reset();
      }
      if (mounted) setInitialized(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [setSession, setAccountData, setInitialized, setAccountLoading, reset]);

  return <>{children}</>;
}
