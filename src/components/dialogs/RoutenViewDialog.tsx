import type { Routen, Gasthaeuser } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { APP_IDS } from '@/types/app';
import { AttachmentsSection } from '@/components/AttachmentsSection';
import { MediaThumbnail } from '@/components/widgets/MediaViewer';
import { Badge } from '@/components/ui/badge';
import { IconPencil, IconFileText } from '@tabler/icons-react';

interface RoutenViewDialogProps {
  open: boolean;
  onClose: () => void;
  record: Routen | null;
  onEdit: (record: Routen) => void;
  gasthaeuserList: Gasthaeuser[];
}

export function RoutenViewDialog({ open, onClose, record, onEdit, gasthaeuserList }: RoutenViewDialogProps) {
  function getGasthaeuserDisplayName(url?: unknown) {
    if (!url) return '—';
    const id = extractRecordId(url);
    return gasthaeuserList.find(r => r.record_id === id)?.fields.name ?? '—';
  }

  if (!record) return null;

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Routen anzeigen</DialogTitle>
        </DialogHeader>
        <div className="flex justify-end">
          <Button size="sm" onClick={() => { onClose(); onEdit(record); }}>
            <IconPencil className="h-3.5 w-3.5 mr-1.5" />
            Bearbeiten
          </Button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Routenname</Label>
            <p className="text-sm">{record.fields.name ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Beschreibung</Label>
            <p className="text-sm whitespace-pre-wrap">{record.fields.beschreibung ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Startpunkt</Label>
            <p className="text-sm">{record.fields.startpunkt ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Endpunkt</Label>
            <p className="text-sm">{record.fields.endpunkt ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Streckenlänge (km)</Label>
            <p className="text-sm">{record.fields.streckenlaenge ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Höhenmeter</Label>
            <p className="text-sm">{record.fields.hoehenmeter ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Schwierigkeitsgrad</Label>
            <Badge variant="secondary">{record.fields.schwierigkeitsgrad?.label ?? '—'}</Badge>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">GPX-Datei</Label>
            {record.fields.gpx_datei ? (
              <MediaThumbnail src={record.fields.gpx_datei} fit="contain" className="w-full rounded-lg border" />
            ) : <p className="text-sm text-muted-foreground">—</p>}
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Gasthäuser (Pausen)</Label>
            {Array.isArray(record.fields.gasthaeuser) && record.fields.gasthaeuser.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {record.fields.gasthaeuser.map((url: any, i: number) => (
                  <span key={i} className="inline-flex items-center bg-secondary border border-[#bfdbfe] text-[#2563eb] rounded-[10px] px-2 py-1 text-sm font-medium">{getGasthaeuserDisplayName(url)}</span>
                ))}
              </div>
            ) : <p className="text-sm">—</p>}
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Bemerkungen zur Route</Label>
            <p className="text-sm whitespace-pre-wrap">{record.fields.bemerkungen_route ?? '—'}</p>
          </div>
          <div className="pt-2 border-t border-border">
            <AttachmentsSection appId={APP_IDS.ROUTEN} recordId={record.record_id} readOnly />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}