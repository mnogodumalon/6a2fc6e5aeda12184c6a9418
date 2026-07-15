import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Routen, Mitglieder, Gasthaeuser, Fahrten } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

/** Dashboard data + the OPTIMISTIC-WRITE API.
 *
 *  The per-entity setters (`set<Entity>`) are exported for exactly one job:
 *  optimistic updates on drag writes (onEventDrop / onEventResize /
 *  onCardMove). Call the setter FIRST — the bar/card lands instantly — then
 *  fire the PATCH in the background and call `fetchAll()` ONLY in the catch.
 *  Never await the PATCH before updating state (the UI freezes for the full
 *  round-trip on every drag) and never refetch after a successful write.
 *  There is no other mechanism (no `__optimistic`, no `mutate`).
 */
export function useDashboardData() {
  const [routen, setRouten] = useState<Routen[]>([]);
  const [mitglieder, setMitglieder] = useState<Mitglieder[]>([]);
  const [gasthaeuser, setGasthaeuser] = useState<Gasthaeuser[]>([]);
  const [fahrten, setFahrten] = useState<Fahrten[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [routenData, mitgliederData, gasthaeuserData, fahrtenData] = await Promise.all([
        LivingAppsService.getRouten(),
        LivingAppsService.getMitglieder(),
        LivingAppsService.getGasthaeuser(),
        LivingAppsService.getFahrten(),
      ]);
      setRouten(routenData);
      setMitglieder(mitgliederData);
      setGasthaeuser(gasthaeuserData);
      setFahrten(fahrtenData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [routenData, mitgliederData, gasthaeuserData, fahrtenData] = await Promise.all([
          LivingAppsService.getRouten(),
          LivingAppsService.getMitglieder(),
          LivingAppsService.getGasthaeuser(),
          LivingAppsService.getFahrten(),
        ]);
        setRouten(routenData);
        setMitglieder(mitgliederData);
        setGasthaeuser(gasthaeuserData);
        setFahrten(fahrtenData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  const routenMap = useMemo(() => {
    const m = new Map<string, Routen>();
    routen.forEach(r => m.set(r.record_id, r));
    return m;
  }, [routen]);

  const mitgliederMap = useMemo(() => {
    const m = new Map<string, Mitglieder>();
    mitglieder.forEach(r => m.set(r.record_id, r));
    return m;
  }, [mitglieder]);

  const gasthaeuserMap = useMemo(() => {
    const m = new Map<string, Gasthaeuser>();
    gasthaeuser.forEach(r => m.set(r.record_id, r));
    return m;
  }, [gasthaeuser]);

  return { routen, setRouten, mitglieder, setMitglieder, gasthaeuser, setGasthaeuser, fahrten, setFahrten, loading, error, fetchAll, routenMap, mitgliederMap, gasthaeuserMap };
}