/** The request the citadel page would plan now, or `null` without a profile. */
import { useMemo } from 'react';

import type { CitadelRequest } from '@/engine/citadelPlan';
import { buildCitadelRequest } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

export function useCitadelRequest(): CitadelRequest | null {
  const profile = useStore(selectActiveProfile);
  const setup = useStore(selectActiveSetup);
  return useMemo(
    () =>
      profile === undefined || setup === undefined
        ? null
        : buildCitadelRequest(profile, setup, profile.citadel.citadelId),
    [profile, setup],
  );
}
