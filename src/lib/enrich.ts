import type { EnrichedFahrten, EnrichedRouten } from '@/types/enriched';
import type { Fahrten, Gasthaeuser, Mitglieder, Routen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => String(r.fields[f] ?? '')).join(' ').trim();
}

interface FahrtenMaps {
  routenMap: Map<string, Routen>;
  mitgliederMap: Map<string, Mitglieder>;
}

export function enrichFahrten(
  fahrten: Fahrten[],
  maps: FahrtenMaps
): EnrichedFahrten[] {
  return fahrten.map(r => ({
    ...r,
    routeName: resolveDisplay(r.fields.route, maps.routenMap, 'name'),
    teilnehmerName: resolveDisplay(r.fields.teilnehmer, maps.mitgliederMap, 'vorname', 'nachname'),
  }));
}

interface RoutenMaps {
  gasthaeuserMap: Map<string, Gasthaeuser>;
}

export function enrichRouten(
  routen: Routen[],
  maps: RoutenMaps
): EnrichedRouten[] {
  return routen.map(r => ({
    ...r,
    gasthaeuserName: resolveDisplay(r.fields.gasthaeuser, maps.gasthaeuserMap, 'name'),
  }));
}
