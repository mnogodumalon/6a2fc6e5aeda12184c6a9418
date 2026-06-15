import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Mitglieder, Gasthaeuser, Routen, Fahrten } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

export function useDashboardData() {
  const [mitglieder, setMitglieder] = useState<Mitglieder[]>([]);
  const [gasthaeuser, setGasthaeuser] = useState<Gasthaeuser[]>([]);
  const [routen, setRouten] = useState<Routen[]>([]);
  const [fahrten, setFahrten] = useState<Fahrten[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [mitgliederData, gasthaeuserData, routenData, fahrtenData] = await Promise.all([
        LivingAppsService.getMitglieder(),
        LivingAppsService.getGasthaeuser(),
        LivingAppsService.getRouten(),
        LivingAppsService.getFahrten(),
      ]);
      setMitglieder(mitgliederData);
      setGasthaeuser(gasthaeuserData);
      setRouten(routenData);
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
        const [mitgliederData, gasthaeuserData, routenData, fahrtenData] = await Promise.all([
          LivingAppsService.getMitglieder(),
          LivingAppsService.getGasthaeuser(),
          LivingAppsService.getRouten(),
          LivingAppsService.getFahrten(),
        ]);
        setMitglieder(mitgliederData);
        setGasthaeuser(gasthaeuserData);
        setRouten(routenData);
        setFahrten(fahrtenData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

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

  const routenMap = useMemo(() => {
    const m = new Map<string, Routen>();
    routen.forEach(r => m.set(r.record_id, r));
    return m;
  }, [routen]);

  return { mitglieder, setMitglieder, gasthaeuser, setGasthaeuser, routen, setRouten, fahrten, setFahrten, loading, error, fetchAll, mitgliederMap, gasthaeuserMap, routenMap };
}