import type { Fahrten, Routen, Mitglieder } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';

export interface FahrtenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Fahrten;
  /** N:1-Ziel „Routen": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  routenList: Routen[];
  /** Klick auf die Routen-Relation → overlay.push auf dessen Detail. */
  onOpenRouten?: (record: Routen) => void;
  /** N:1-Ziel „Mitglieder": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  mitgliederList: Mitglieder[];
  /** Klick auf die Mitglieder-Relation → overlay.push auf dessen Detail. */
  onOpenMitglieder?: (record: Mitglieder) => void;
}

export function FahrtenDetails({
  record,
  routenList,
  onOpenRouten,
  mitgliederList,
  onOpenMitglieder: _onOpenMitglieder,
}: FahrtenDetailsProps) {
  const routeTarget = routenList.find(r => r.record_id === extractRecordId(record.fields.route));
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Titel der Ausfahrt" value={record.fields.titel} format="text" />
        <RecordField label="Datum und Uhrzeit" value={record.fields.datum_uhrzeit} format="datetime" />
        <RecordField label="Treffpunkt" value={record.fields.treffpunkt} format="text" />
        <RecordField label="Treffpunkt auf der Karte" value={record.fields.treffpunkt_geo?.info ?? (record.fields.treffpunkt_geo ? `${record.fields.treffpunkt_geo.lat}, ${record.fields.treffpunkt_geo.long}` : null)} />
        <RecordField label="Maximale Teilnehmerzahl" value={record.fields.max_teilnehmer} format="text" />
        <RecordField label="Teilnehmer" value={Array.isArray(record.fields.teilnehmer) ? record.fields.teilnehmer.map((u: unknown) => mitgliederList.find(t => t.record_id === extractRecordId(u))?.fields.vorname ?? '—').join(', ') : null} format="text" />
        <RecordField label="Bemerkungen zur Ausfahrt" value={record.fields.bemerkungen_fahrt} format="longtext" className="md:col-span-2" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title="Verknüpft" cols={1}>
        <RecordRelation
          label="Route"
          name={routeTarget?.fields.name ?? '—'}
          meta={[routeTarget?.fields.startpunkt, routeTarget?.fields.endpunkt].filter(Boolean).join(' · ') || undefined}
          onClick={routeTarget && onOpenRouten ? () => onOpenRouten!(routeTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.FAHRTEN} recordId={record.record_id} />
    </>
  );
}
