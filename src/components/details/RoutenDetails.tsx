import type { Routen, Gasthaeuser, Fahrten } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { MediaThumbnail } from '@/components/widgets/MediaViewer';
import { SatelliteSection } from '@/components/SatelliteSection';

export interface RoutenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Routen;
  /** N:1-Ziel „Gasthaeuser": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  gasthaeuserList: Gasthaeuser[];
  /** Klick auf die Gasthaeuser-Relation → overlay.push auf dessen Detail. */
  onOpenGasthaeuser?: (record: Gasthaeuser) => void;
  /** 1:N „Fahrten": VOLLE Liste — der Block filtert auf diesen Record. */
  fahrtenList: Fahrten[];
  /** Zeilen-Klick → overlay.push auf das Fahrten-Detail (nie der Edit-Dialog). */
  onOpenFahrten: (record: Fahrten) => void;
  /** Kontextuelles „+": öffnet den Fahrten-Dialog mit diesem Record vorgesetzt. */
  onAddFahrten: () => void;
}

export function RoutenDetails({
  record,
  gasthaeuserList,
  onOpenGasthaeuser: _onOpenGasthaeuser,
  fahrtenList,
  onOpenFahrten,
  onAddFahrten,
}: RoutenDetailsProps) {
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Routenname" value={record.fields.name} format="text" />
        <RecordField label="Beschreibung" value={record.fields.beschreibung} format="longtext" className="md:col-span-2" />
        <RecordField label="Startpunkt" value={record.fields.startpunkt} format="text" />
        <RecordField label="Endpunkt" value={record.fields.endpunkt} format="text" />
        <RecordField label="Streckenlänge (km)" value={record.fields.streckenlaenge} format="text" />
        <RecordField label="Höhenmeter" value={record.fields.hoehenmeter} format="text" />
        <RecordField label="Schwierigkeitsgrad" value={record.fields.schwierigkeitsgrad} format="pill" />
        <RecordField label="GPX-Datei" className="md:col-span-2">
          {record.fields.gpx_datei ? (
            <MediaThumbnail src={record.fields.gpx_datei as string} fit="contain" className="max-h-64 w-full rounded-lg" />
          ) : '—'}
        </RecordField>
        <RecordField label="Gasthäuser (Pausen)" value={Array.isArray(record.fields.gasthaeuser) ? record.fields.gasthaeuser.map((u: unknown) => gasthaeuserList.find(t => t.record_id === extractRecordId(u))?.fields.name ?? '—').join(', ') : null} format="text" />
        <RecordField label="Bemerkungen zur Route" value={record.fields.bemerkungen_route} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <SatelliteSection
        title="Fahrten"
        items={fahrtenList.filter(r => extractRecordId(r.fields.route) === record.record_id)}
        map={r => ({ name: r.fields.titel ?? 'Fahrten', meta: r.fields.datum_uhrzeit })}
        onOpen={onOpenFahrten}
        onAdd={onAddFahrten}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.ROUTEN} recordId={record.record_id} />
    </>
  );
}
