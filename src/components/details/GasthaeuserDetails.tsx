import type { Gasthaeuser, Routen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { SatelliteSection } from '@/components/SatelliteSection';

export interface GasthaeuserDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Gasthaeuser;
  /** 1:N „Routen": VOLLE Liste — der Block filtert auf diesen Record. */
  routenList: Routen[];
  /** Zeilen-Klick → overlay.push auf das Routen-Detail (nie der Edit-Dialog). */
  onOpenRouten: (record: Routen) => void;
  /** Kontextuelles „+": öffnet den Routen-Dialog mit diesem Record vorgesetzt. */
  onAddRouten: () => void;
}

export function GasthaeuserDetails({
  record,
  routenList,
  onOpenRouten,
  onAddRouten,
}: GasthaeuserDetailsProps) {
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Name des Gasthauses" value={record.fields.name} format="text" />
        <RecordField label="Straße" value={record.fields.strasse} format="text" />
        <RecordField label="Hausnummer" value={record.fields.hausnummer} format="text" />
        <RecordField label="Postleitzahl" value={record.fields.plz} format="text" />
        <RecordField label="Ort" value={record.fields.ort} format="text" />
        <RecordField label="Standort auf der Karte" value={record.fields.standort?.info ?? (record.fields.standort ? `${record.fields.standort.lat}, ${record.fields.standort.long}` : null)} />
        <RecordField label="Telefonnummer" value={record.fields.telefon_gasthaus} format="text" />
        <RecordField label="Webseite" value={record.fields.webseite} format="url" />
        <RecordField label="Bemerkungen" value={record.fields.bemerkungen_gasthaus} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <SatelliteSection
        title="Routen"
        items={routenList.filter(r => Array.isArray(r.fields.gasthaeuser) && r.fields.gasthaeuser.some((u: unknown) => extractRecordId(u) === record.record_id))}
        map={r => ({ name: r.fields.name ?? 'Routen', meta: undefined })}
        onOpen={onOpenRouten}
        onAdd={onAddRouten}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.GASTHAEUSER} recordId={record.record_id} />
    </>
  );
}
