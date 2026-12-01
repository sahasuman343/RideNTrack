import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { LAUNCH_OFFER_RETRY_SECONDS, launchOfferShouldRetry, launchOfferWelcome, type WaitlistOfferResult } from '@ridentrack/shared';
import { supabase } from '../lib/supabase';

const settled = new Set<string>();

/**
 * Launch offer: a confirmed waitlist email gets 3 months of Pro the first time
 * it signs in. Asked once per app run per account, with a few retries if the
 * server can't be reached; the server grants it once ever and answers
 * "already claimed" after that.
 */
export function useLaunchOffer(userId: string | undefined, reloadProfile: () => Promise<void>) {
  const reload = useRef(reloadProfile);
  reload.current = reloadProfile;
  useEffect(() => {
    if (!userId || settled.has(userId)) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = (attempt: number) => {
      const retry = () => {
        const wait = LAUNCH_OFFER_RETRY_SECONDS[attempt];
        if (cancelled || wait === undefined) return;
        timer = setTimeout(() => ask(attempt + 1), wait * 1000);
      };
      supabase.rpc('claim_waitlist_offer').then(({ data, error }) => {
        if (cancelled) return;
        const result = data as WaitlistOfferResult | null;
        if (launchOfferShouldRetry(result, error)) return retry();
        settled.add(userId);
        const welcome = launchOfferWelcome(result);
        if (!welcome) return;
        void reload.current();
        Alert.alert('3 months of Pro, on us', welcome);
      }, retry);
    };
    ask(0);
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [userId]);
}
