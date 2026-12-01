import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { launchOfferWelcome, type WaitlistOfferResult } from '@ridentrack/shared';
import { supabase } from '../lib/supabase';

const asked = new Set<string>();

/**
 * Launch offer: a confirmed waitlist email gets 3 months of Pro the first time
 * it signs in. Asked once per app run per account; the server grants it once
 * ever and answers "already claimed" after that.
 */
export function useLaunchOffer(userId: string | undefined, reloadProfile: () => Promise<void>) {
  const reload = useRef(reloadProfile);
  reload.current = reloadProfile;
  useEffect(() => {
    if (!userId || asked.has(userId)) return;
    asked.add(userId);
    supabase.rpc('claim_waitlist_offer').then(({ data }) => {
      const welcome = launchOfferWelcome(data as WaitlistOfferResult | null);
      if (!welcome) return;
      void reload.current();
      Alert.alert('3 months of Pro, on us', welcome);
    }, () => {});
  }, [userId]);
}
