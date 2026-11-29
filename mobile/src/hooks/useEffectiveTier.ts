import { profileTier } from '@ridentrack/shared';
import { useAuth } from './useAuth';
import { useFlag } from './useFeatureFlags';

/** The plan whose limits apply: paid Pro, Pro from a code, or Pro for everyone while `beta_free_pro` is on. */
export function useEffectiveTier(): 'free' | 'pro_tourer' {
  const { profile } = useAuth();
  const betaFreePro = useFlag('beta_free_pro');
  return betaFreePro ? 'pro_tourer' : profileTier(profile);
}
