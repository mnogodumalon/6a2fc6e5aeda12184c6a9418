import { useState } from 'react';
import type { Fahrten, Routen, Mitglieder } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { APP_IDS } from '@/types/app';
import { AttachmentsSection } from '@/components/AttachmentsSection';
import { IconPencil, IconChevronDown } from '@tabler/icons-react';
import { GeoMapPicker } from '@/components/GeoMapPicker';
import { MapRouteLinks } from '@/components/widgets/MapWidget';
import { format, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';

function formatDate(d?: string) {
  if (!d) return '—';
  try { return format(parseISO(d), 'dd.MM.yyyy', { locale: de }); } catch { return d; }
}

interface FahrtenViewDialogProps {
  open: boolean;
  onClose: () => void;
  record: Fahrten | null;
  onEdit: (record: Fahrten) => void;
  routenList: Routen[];
  mitgliederList: Mitglieder[];
}

export function FahrtenViewDialog({ open, onClose, record, onEdit, routenList, mitgliederList }: FahrtenViewDialogProps) {
  const [showCoords, setShowCoords] = useState(false);

  function getRoutenDisplayName(url?: unknown) {
    if (!url) return '—';
    const id = extractRecordId(url);
    return routenList.find(r => r.record_id === id)?.fields.name ?? '—';
  }

  function getMitgliederDisplayName(url?: unknown) {
    if (!url) return '—';
    const id = extractRecordId(url);
    return mitgliederList.find(r => r.record_id === id)?.fields.vorname ?? '—';
  }

  if (!record) return null;

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Fahrten anzeigen</DialogTitle>
        </DialogHeader>
        <div className="flex justify-end">
          <Button size="sm" onClick={() => { onClose(); onEdit(record); }}>
            <IconPencil className="h-3.5 w-3.5 mr-1.5" />
            Bearbeiten
          </Button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Titel der Ausfahrt</Label>
            <p className="text-sm">{record.fields.titel ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Datum und Uhrzeit</Label>
            <p className="text-sm">{formatDate(record.fields.datum_uhrzeit)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Treffpunkt</Label>
            <p className="text-sm">{record.fields.treffpunkt ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Treffpunkt auf der Karte</Label>
            {record.fields.treffpunkt_geo?.info && (
              <p className="text-sm text-muted-foreground break-words whitespace-normal">{record.fields.treffpunkt_geo.info}</p>
            )}
            {record.fields.treffpunkt_geo?.lat != null && record.fields.treffpunkt_geo?.long != null && (
              <GeoMapPicker
                lat={record.fields.treffpunkt_geo.lat}
                lng={record.fields.treffpunkt_geo.long}
                readOnly
              />
            )}
            {record.fields.treffpunkt_geo?.lat != null && record.fields.treffpunkt_geo?.long != null && (
              <MapRouteLinks lat={record.fields.treffpunkt_geo.lat} long={record.fields.treffpunkt_geo.long} className="mt-1" />
            )}
            <button type="button" className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 py-1 max-sm:py-2 transition-colors" onClick={() => setShowCoords(v => !v)}>
              {showCoords ? 'Koordinaten verbergen' : 'Koordinaten anzeigen'}
              <IconChevronDown className={`h-3 w-3 transition-transform ${showCoords ? "rotate-180" : ""}`} />
            </button>
            {showCoords && (
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-xs text-muted-foreground">Breitengrad:</span> {record.fields.treffpunkt_geo?.lat?.toFixed(6) ?? '—'}</div>
                <div><span className="text-xs text-muted-foreground">Längengrad:</span> {record.fields.treffpunkt_geo?.long?.toFixed(6) ?? '—'}</div>
              </div>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Route</Label>
            <p className="text-sm">{getRoutenDisplayName(record.fields.route)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Maximale Teilnehmerzahl</Label>
            <p className="text-sm">{record.fields.max_teilnehmer ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Teilnehmer</Label>
            {Array.isArray(record.fields.teilnehmer) && record.fields.teilnehmer.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {record.fields.teilnehmer.map((url: any, i: number) => (
                  <span key={i} className="inline-flex items-center bg-secondary border border-[#bfdbfe] text-[#2563eb] rounded-[10px] px-2 py-1 text-sm font-medium">{getMitgliederDisplayName(url)}</span>
                ))}
              </div>
            ) : <p className="text-sm">—</p>}
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Bemerkungen zur Ausfahrt</Label>
            <p className="text-sm whitespace-pre-wrap">{record.fields.bemerkungen_fahrt ?? '—'}</p>
          </div>
          <div className="pt-2 border-t border-border">
            <AttachmentsSection appId={APP_IDS.FAHRTEN} recordId={record.record_id} readOnly />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}