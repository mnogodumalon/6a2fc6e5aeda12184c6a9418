import type { Mitglieder, Fahrten } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { SatelliteSection } from '@/components/SatelliteSection';

export interface MitgliederDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Mitglieder;
  /** 1:N „Fahrten": VOLLE Liste — der Block filtert auf diesen Record. */
  fahrtenList: Fahrten[];
  /** Zeilen-Klick → overlay.push auf das Fahrten-Detail (nie der Edit-Dialog). */
  onOpenFahrten: (record: Fahrten) => void;
  /** Kontextuelles „+": öffnet den Fahrten-Dialog mit diesem Record vorgesetzt. */
  onAddFahrten: () => void;
}

export function MitgliederDetails({
  record,
  fahrtenList,
  onOpenFahrten,
  onAddFahrten,
}: MitgliederDetailsProps) {
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Vorname" value={record.fields.vorname} format="text" />
        <RecordField label="Nachname" value={record.fields.nachname} format="text" />
        <RecordField label="E-Mail-Adresse" value={record.fields.email} format="email" />
        <RecordField label="Telefonnummer" value={record.fields.telefon} format="text" />
        <RecordField label="Erfahrungslevel" value={record.fields.erfahrungslevel} format="pill" />
        <RecordField label="Bemerkungen" value={record.fields.bemerkungen} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <SatelliteSection
        title="Fahrten"
        items={fahrtenList.filter(r => Array.isArray(r.fields.teilnehmer) && r.fields.teilnehmer.some((u: unknown) => extractRecordId(u) === record.record_id))}
        map={r => ({ name: r.fields.titel ?? 'Fahrten', meta: r.fields.datum_uhrzeit })}
        onOpen={onOpenFahrten}
        onAdd={onAddFahrten}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.MITGLIEDER} recordId={record.record_id} />
    </>
  );
}
