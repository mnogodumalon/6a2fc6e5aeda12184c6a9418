import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichRouten, enrichFahrten } from '@/lib/enrich';
import type { EnrichedFahrten, EnrichedRouten } from '@/types/enriched';
import type { Mitglieder, Gasthaeuser } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { formatDateTime, formatDate } from '@/lib/formatters';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { undoToast } from '@/lib/polish';
import { de } from 'date-fns/locale';
import { format } from 'date-fns';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useState, useMemo, useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  RecordOverlay,
  RecordHeader,
  RecordKeyFacts,
  RecordSection,
  RecordField,
  RecordRelation,
  RecordAttachments,
  useRecordOverlayStack,
} from '@/components/widgets/RecordView';
import { CalendarWidget, type CalendarEvent } from '@/components/widgets/CalendarWidget';
import { FahrtenDialog } from '@/components/dialogs/FahrtenDialog';
import { RoutenDialog } from '@/components/dialogs/RoutenDialog';
import { MitgliederDialog } from '@/components/dialogs/MitgliederDialog';
import { GasthaeuserDialog } from '@/components/dialogs/GasthaeuserDialog';
import {
  IconAlertCircle, IconTool, IconRefresh, IconCheck,
  IconPlus, IconPencil, IconTrash, IconCalendar, IconRoute,
  IconUsers, IconBuildingStore, IconMapPin, IconClock,
  IconMountain, IconChevronRight, IconBike,
} from '@tabler/icons-react';

const APPGROUP_ID = '6a2fc6e5aeda12184c6a9418';
const REPAIR_ENDPOINT = '/claude/build/repair';

// ─── Difficulty badge colors ─────────────────────────────────────────────────
function difficultyColor(key: string | undefined) {
  if (key === 'leicht') return 'bg-green-100 text-green-800';
  if (key === 'mittel') return 'bg-yellow-100 text-yellow-800';
  if (key === 'schwer') return 'bg-orange-100 text-orange-800';
  if (key === 'sehr_schwer') return 'bg-red-100 text-red-800';
  return 'bg-muted text-muted-foreground';
}

// ─── Level badge colors ───────────────────────────────────────────────────────
function levelColor(key: string | undefined) {
  if (key === 'einsteiger') return 'bg-blue-100 text-blue-800';
  if (key === 'fortgeschritten') return 'bg-indigo-100 text-indigo-800';
  if (key === 'erfahren') return 'bg-purple-100 text-purple-800';
  if (key === 'profi') return 'bg-rose-100 text-rose-800';
  return 'bg-muted text-muted-foreground';
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
type Tab = 'fahrten' | 'routen' | 'mitglieder' | 'gasthaeuser' | 'terminplaner' | 'karte';

export default function DashboardOverview() {
  const {
    mitglieder, gasthaeuser, routen, fahrten,
    setFahrten,
    mitgliederMap, gasthaeuserMap, routenMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const enrichedRouten = enrichRouten(routen, { gasthaeuserMap });
  const enrichedFahrten = enrichFahrten(fahrten, { routenMap, mitgliederMap });

  // Tab state
  const [activeTab, setActiveTab] = useState<Tab>('fahrten');

  // Fahrten dialog state
  const [fahrtenDialogOpen, setFahrtenDialogOpen] = useState(false);
  const [editingFahrt, setEditingFahrt] = useState<EnrichedFahrten | null>(null);
  const [deleteFahrt, setDeleteFahrt] = useState<EnrichedFahrten | null>(null);
  const [calendarPrefillDate, setCalendarPrefillDate] = useState<string | null>(null);
  const fahrtenOverlay = useRecordOverlayStack<EnrichedFahrten>();

  // Routen dialog state
  const [routenDialogOpen, setRoutenDialogOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<EnrichedRouten | null>(null);
  const [deleteRoute, setDeleteRoute] = useState<EnrichedRouten | null>(null);
  const routenOverlay = useRecordOverlayStack<EnrichedRouten>();

  // Mitglieder dialog state
  const [mitgliederDialogOpen, setMitgliederDialogOpen] = useState(false);
  const [editingMitglied, setEditingMitglied] = useState<Mitglieder | null>(null);
  const [deleteMitglied, setDeleteMitglied] = useState<Mitglieder | null>(null);
  const mitgliederOverlay = useRecordOverlayStack<Mitglieder>();

  // Gasthäuser dialog state
  const [gasthaeuserDialogOpen, setGasthaeuserDialogOpen] = useState(false);
  const [editingGasthaus, setEditingGasthaus] = useState<Gasthaeuser | null>(null);
  const [deleteGasthaus, setDeleteGasthaus] = useState<Gasthaeuser | null>(null);
  const gasthaeuserOverlay = useRecordOverlayStack<Gasthaeuser>();

  // Derived: upcoming vs past fahrten
  const now = new Date();
  const sortedFahrten = useMemo(() => {
    return [...enrichedFahrten].sort((a, b) => {
      const da = a.fields.datum_uhrzeit ?? '';
      const db = b.fields.datum_uhrzeit ?? '';
      return da.localeCompare(db);
    });
  }, [enrichedFahrten]);

  const upcomingFahrten = useMemo(
    () => sortedFahrten.filter(f => !f.fields.datum_uhrzeit || new Date(f.fields.datum_uhrzeit) >= now),
    [sortedFahrten]
  );
  const pastFahrten = useMemo(
    () => sortedFahrten.filter(f => f.fields.datum_uhrzeit && new Date(f.fields.datum_uhrzeit) < now).reverse(),
    [sortedFahrten]
  );

  // Gasthaus → Route-Namen Mapping für Karte
  const gasthaeuserRouteMap = useMemo(() => {
    const m = new Map<string, string[]>();
    routen.forEach(route => {
      if (route.fields.gasthaeuser) {
        const id = extractRecordId(route.fields.gasthaeuser);
        if (id) {
          const existing = m.get(id) ?? [];
          existing.push(route.fields.name ?? 'Route');
          m.set(id, existing);
        }
      }
    });
    return m;
  }, [routen]);

  // Calendar events for Terminplaner
  const calendarEvents = useMemo<CalendarEvent[]>(() => {
    const curNow = new Date();
    return enrichedFahrten
      .filter(f => f.fields.datum_uhrzeit)
      .map(f => {
        const routeId = extractRecordId(f.fields.route);
        const route = routeId ? routenMap.get(routeId) : undefined;
        const isPast = new Date(f.fields.datum_uhrzeit!) < curNow;
        return {
          id: `fahrten:${f.record_id}`,
          start: f.fields.datum_uhrzeit!,
          title: f.fields.titel ?? 'Ausfahrt',
          subtitle: route?.fields.name
            ? `${route.fields.name}${route.fields.streckenlaenge ? ` · ${route.fields.streckenlaenge} km` : ''}`
            : undefined,
          tone: (isPast ? 'default' : 'primary') as CalendarEvent['tone'],
        };
      });
  }, [enrichedFahrten, routenMap]);

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  // ─── KPIs ─────────────────────────────────────────────────────────────────
  const nextFahrt = upcomingFahrten[0];

  // ─── Geo-gefilterte Listen für Karte ──────────────────────────────────────
  const gasthaeuserWithCoords = gasthaeuser.filter(
    g => g.fields.standort?.lat != null && g.fields.standort?.long != null
  );
  const fahrtenWithCoords = enrichedFahrten.filter(
    f => f.fields.treffpunkt_geo?.lat != null && f.fields.treffpunkt_geo?.long != null
  );

  // ─── Drag reschedule handler ───────────────────────────────────────────────
  function handleEventDrop(eventId: string, newStart: string) {
    const recordId = eventId.split(':')[1] ?? '';
    const target = fahrten.find(f => f.record_id === recordId);
    if (!target) return;
    const prevDatum = target.fields.datum_uhrzeit;

    setFahrten(fahrten.map(f =>
      f.record_id === recordId
        ? { ...f, fields: { ...f.fields, datum_uhrzeit: newStart } }
        : f
    ));

    LivingAppsService.updateFahrtenEntry(recordId, { datum_uhrzeit: newStart })
      .catch(() => fetchAll());

    undoToast(
      `Ausfahrt auf ${formatDateTime(newStart)} verschoben`,
      () => {
        setFahrten(prev => prev.map(f =>
          f.record_id === recordId
            ? { ...f, fields: { ...f.fields, datum_uhrzeit: prevDatum } }
            : f
        ));
        if (prevDatum) {
          LivingAppsService.updateFahrtenEntry(recordId, { datum_uhrzeit: prevDatum }).catch(() => fetchAll());
        }
      }
    );
  }

  // ─── Tab definitions ───────────────────────────────────────────────────────
  const tabs: { id: Tab; label: string; icon: React.ReactNode; count: number }[] = [
    { id: 'fahrten', label: 'Ausfahrten', icon: <IconBike size={16} className="shrink-0" />, count: fahrten.length },
    { id: 'routen', label: 'Routen', icon: <IconRoute size={16} className="shrink-0" />, count: routen.length },
    { id: 'mitglieder', label: 'Mitglieder', icon: <IconUsers size={16} className="shrink-0" />, count: mitglieder.length },
    { id: 'gasthaeuser', label: 'Gasthäuser', icon: <IconBuildingStore size={16} className="shrink-0" />, count: gasthaeuser.length },
    { id: 'terminplaner', label: 'Terminplaner', icon: <IconCalendar size={16} className="shrink-0" />, count: upcomingFahrten.length },
    { id: 'karte', label: 'Karte', icon: <IconMapPin size={16} className="shrink-0" />, count: gasthaeuserWithCoords.length + fahrtenWithCoords.length },
  ];

  return (
    <div className="space-y-6">
      {/* ── KPI Strip ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Ausfahrten gesamt"
          value={String(fahrten.length)}
          description={`${upcomingFahrten.length} bevorstehend`}
          icon={<IconBike size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Nächste Ausfahrt"
          value={nextFahrt ? (nextFahrt.fields.datum_uhrzeit ? formatDate(nextFahrt.fields.datum_uhrzeit) : '—') : '—'}
          description={nextFahrt ? (nextFahrt.fields.titel ?? 'Kein Titel') : 'Keine geplant'}
          icon={<IconCalendar size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Routen"
          value={String(routen.length)}
          description="Verfügbare Strecken"
          icon={<IconRoute size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Mitglieder"
          value={String(mitglieder.length)}
          description="Aktive Fahrer"
          icon={<IconUsers size={18} className="text-muted-foreground" />}
        />
      </div>

      {/* ── Tabs ──────────────────────────────────────────────────────────── */}
      <div className="flex gap-1 overflow-x-auto pb-1 flex-wrap">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === t.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            {t.icon}
            {t.label}
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === t.id ? 'bg-primary-foreground/20' : 'bg-background'}`}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* ── Tab Content ───────────────────────────────────────────────────── */}

      {activeTab === 'fahrten' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold">Ausfahrten</h2>
            <Button size="sm" onClick={() => { setEditingFahrt(null); setCalendarPrefillDate(null); setFahrtenDialogOpen(true); }}>
              <IconPlus size={15} className="mr-1.5 shrink-0" />Neue Ausfahrt
            </Button>
          </div>

          {/* Upcoming */}
          {upcomingFahrten.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bevorstehend</p>
              {upcomingFahrten.map(fahrt => (
                <FahrtCard
                  key={fahrt.record_id}
                  fahrt={fahrt}
                  routenMap={routenMap}
                  onEdit={() => { setEditingFahrt(fahrt); setCalendarPrefillDate(null); setFahrtenDialogOpen(true); }}
                  onDelete={() => setDeleteFahrt(fahrt)}
                  onClick={() => fahrtenOverlay.replace(fahrt)}
                  highlight
                />
              ))}
            </div>
          )}

          {/* Past */}
          {pastFahrten.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mt-6">Vergangene Ausfahrten</p>
              {pastFahrten.map(fahrt => (
                <FahrtCard
                  key={fahrt.record_id}
                  fahrt={fahrt}
                  routenMap={routenMap}
                  onEdit={() => { setEditingFahrt(fahrt); setCalendarPrefillDate(null); setFahrtenDialogOpen(true); }}
                  onDelete={() => setDeleteFahrt(fahrt)}
                  onClick={() => fahrtenOverlay.replace(fahrt)}
                  highlight={false}
                />
              ))}
            </div>
          )}

          {fahrten.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <IconBike size={48} className="text-muted-foreground" stroke={1.5} />
              <p className="text-muted-foreground text-sm">Noch keine Ausfahrten geplant.</p>
              <Button size="sm" onClick={() => { setEditingFahrt(null); setCalendarPrefillDate(null); setFahrtenDialogOpen(true); }}>
                <IconPlus size={14} className="mr-1" />Erste Ausfahrt anlegen
              </Button>
            </div>
          )}
        </div>
      )}

      {activeTab === 'karte' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold">Karte</h2>
            <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-500 inline-block shrink-0" />
                Gasthäuser ({gasthaeuserWithCoords.length})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-blue-500 inline-block shrink-0" />
                Treffpunkte ({fahrtenWithCoords.length})
              </span>
            </div>
          </div>
          {gasthaeuserWithCoords.length === 0 && fahrtenWithCoords.length === 0 ? (
            <div className="rounded-2xl border bg-muted/20 p-8 flex flex-col items-center justify-center gap-3 min-h-[220px]">
              <IconMapPin size={48} className="text-muted-foreground" stroke={1.5} />
              <p className="text-muted-foreground text-sm text-center max-w-xs">
                Keine GPS-Koordinaten hinterlegt. Füge Standorte bei Gasthäusern oder Treffpunkte bei Ausfahrten hinzu.
              </p>
            </div>
          ) : (
            <RoutenKarte
              gasthaeuserWithCoords={gasthaeuserWithCoords}
              fahrtenWithCoords={fahrtenWithCoords}
              gasthaeuserRouteMap={gasthaeuserRouteMap}
              onGasthausClick={(g) => gasthaeuserOverlay.replace(g)}
              onFahrtClick={(f) => fahrtenOverlay.replace(f)}
            />
          )}
        </div>
      )}

      {activeTab === 'terminplaner' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold">Terminplaner</h2>
            <Button size="sm" onClick={() => { setEditingFahrt(null); setCalendarPrefillDate(null); setFahrtenDialogOpen(true); }}>
              <IconPlus size={15} className="mr-1.5 shrink-0" />Neue Ausfahrt
            </Button>
          </div>
          <CalendarWidget
            events={calendarEvents}
            locale={de}
            defaultView="month"
            onEventClick={(ev) => {
              const recordId = ev.id.split(':')[1] ?? '';
              const fahrt = enrichedFahrten.find(f => f.record_id === recordId);
              if (fahrt) fahrtenOverlay.replace(fahrt);
            }}
            onEmptyClick={(date) => {
              setEditingFahrt(null);
              setCalendarPrefillDate(format(date, "yyyy-MM-dd'T'HH:mm"));
              setFahrtenDialogOpen(true);
            }}
            onRangeCreate={(start) => {
              setEditingFahrt(null);
              setCalendarPrefillDate(format(start, "yyyy-MM-dd'T'HH:mm"));
              setFahrtenDialogOpen(true);
            }}
            onEventDrop={handleEventDrop}
          />
        </div>
      )}

      {activeTab === 'routen' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold">Routen</h2>
            <Button size="sm" onClick={() => { setEditingRoute(null); setRoutenDialogOpen(true); }}>
              <IconPlus size={15} className="mr-1.5 shrink-0" />Neue Route
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {enrichedRouten.map(route => (
              <RouteCard
                key={route.record_id}
                route={route}
                onEdit={() => { setEditingRoute(route); setRoutenDialogOpen(true); }}
                onDelete={() => setDeleteRoute(route)}
                onClick={() => routenOverlay.replace(route)}
              />
            ))}
            {routen.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center py-20 gap-3">
                <IconRoute size={48} className="text-muted-foreground" stroke={1.5} />
                <p className="text-muted-foreground text-sm">Noch keine Routen erfasst.</p>
                <Button size="sm" onClick={() => { setEditingRoute(null); setRoutenDialogOpen(true); }}>
                  <IconPlus size={14} className="mr-1" />Erste Route anlegen
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'mitglieder' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold">Mitglieder</h2>
            <Button size="sm" onClick={() => { setEditingMitglied(null); setMitgliederDialogOpen(true); }}>
              <IconPlus size={15} className="mr-1.5 shrink-0" />Neues Mitglied
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mitglieder.map(m => (
              <MitgliedCard
                key={m.record_id}
                mitglied={m}
                onEdit={() => { setEditingMitglied(m); setMitgliederDialogOpen(true); }}
                onDelete={() => setDeleteMitglied(m)}
                onClick={() => mitgliederOverlay.replace(m)}
              />
            ))}
            {mitglieder.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center py-20 gap-3">
                <IconUsers size={48} className="text-muted-foreground" stroke={1.5} />
                <p className="text-muted-foreground text-sm">Noch keine Mitglieder erfasst.</p>
                <Button size="sm" onClick={() => { setEditingMitglied(null); setMitgliederDialogOpen(true); }}>
                  <IconPlus size={14} className="mr-1" />Erstes Mitglied anlegen
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'gasthaeuser' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold">Gasthäuser</h2>
            <Button size="sm" onClick={() => { setEditingGasthaus(null); setGasthaeuserDialogOpen(true); }}>
              <IconPlus size={15} className="mr-1.5 shrink-0" />Neues Gasthaus
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {gasthaeuser.map(g => (
              <GasthausCard
                key={g.record_id}
                gasthaus={g}
                onEdit={() => { setEditingGasthaus(g); setGasthaeuserDialogOpen(true); }}
                onDelete={() => setDeleteGasthaus(g)}
                onClick={() => gasthaeuserOverlay.replace(g)}
              />
            ))}
            {gasthaeuser.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center py-20 gap-3">
                <IconBuildingStore size={48} className="text-muted-foreground" stroke={1.5} />
                <p className="text-muted-foreground text-sm">Noch keine Gasthäuser erfasst.</p>
                <Button size="sm" onClick={() => { setEditingGasthaus(null); setGasthaeuserDialogOpen(true); }}>
                  <IconPlus size={14} className="mr-1" />Erstes Gasthaus anlegen
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Dialogs ──────────────────────────────────────────────────────── */}
      <FahrtenDialog
        open={fahrtenDialogOpen}
        onClose={() => { setFahrtenDialogOpen(false); setEditingFahrt(null); setCalendarPrefillDate(null); }}
        onSubmit={async (fields) => {
          if (editingFahrt) {
            await LivingAppsService.updateFahrtenEntry(editingFahrt.record_id, fields);
          } else {
            await LivingAppsService.createFahrtenEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editingFahrt?.fields ?? (calendarPrefillDate ? { datum_uhrzeit: calendarPrefillDate } : undefined)}
        recordId={editingFahrt?.record_id}
        routenList={routen}
        mitgliederList={mitglieder}
        enablePhotoScan={AI_PHOTO_SCAN['Fahrten']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Fahrten']}
      />

      <RoutenDialog
        open={routenDialogOpen}
        onClose={() => { setRoutenDialogOpen(false); setEditingRoute(null); }}
        onSubmit={async (fields) => {
          if (editingRoute) {
            await LivingAppsService.updateRoutenEntry(editingRoute.record_id, fields);
          } else {
            await LivingAppsService.createRoutenEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editingRoute?.fields}
        recordId={editingRoute?.record_id}
        gasthaeuserList={gasthaeuser}
        enablePhotoScan={AI_PHOTO_SCAN['Routen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Routen']}
      />

      <MitgliederDialog
        open={mitgliederDialogOpen}
        onClose={() => { setMitgliederDialogOpen(false); setEditingMitglied(null); }}
        onSubmit={async (fields) => {
          if (editingMitglied) {
            await LivingAppsService.updateMitgliederEntry(editingMitglied.record_id, fields);
          } else {
            await LivingAppsService.createMitgliederEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editingMitglied?.fields}
        recordId={editingMitglied?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Mitglieder']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Mitglieder']}
      />

      <GasthaeuserDialog
        open={gasthaeuserDialogOpen}
        onClose={() => { setGasthaeuserDialogOpen(false); setEditingGasthaus(null); }}
        onSubmit={async (fields) => {
          if (editingGasthaus) {
            await LivingAppsService.updateGasthaeuserEntry(editingGasthaus.record_id, fields);
          } else {
            await LivingAppsService.createGasthaeuserEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editingGasthaus?.fields}
        recordId={editingGasthaus?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Gasthaeuser']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Gasthaeuser']}
      />

      {/* ── Confirm Delete Dialogs ─────────────────────────────────────── */}
      <ConfirmDialog
        open={!!deleteFahrt}
        title="Ausfahrt löschen"
        description={`"${deleteFahrt?.fields.titel ?? 'Ausfahrt'}" wirklich löschen?`}
        onConfirm={async () => {
          if (deleteFahrt) await LivingAppsService.deleteFahrtenEntry(deleteFahrt.record_id);
          setDeleteFahrt(null);
          fetchAll();
        }}
        onClose={() => setDeleteFahrt(null)}
      />
      <ConfirmDialog
        open={!!deleteRoute}
        title="Route löschen"
        description={`"${deleteRoute?.fields.name ?? 'Route'}" wirklich löschen?`}
        onConfirm={async () => {
          if (deleteRoute) await LivingAppsService.deleteRoutenEntry(deleteRoute.record_id);
          setDeleteRoute(null);
          fetchAll();
        }}
        onClose={() => setDeleteRoute(null)}
      />
      <ConfirmDialog
        open={!!deleteMitglied}
        title="Mitglied löschen"
        description={`"${[deleteMitglied?.fields.vorname, deleteMitglied?.fields.nachname].filter(Boolean).join(' ') || 'Mitglied'}" wirklich löschen?`}
        onConfirm={async () => {
          if (deleteMitglied) await LivingAppsService.deleteMitgliederEntry(deleteMitglied.record_id);
          setDeleteMitglied(null);
          fetchAll();
        }}
        onClose={() => setDeleteMitglied(null)}
      />
      <ConfirmDialog
        open={!!deleteGasthaus}
        title="Gasthaus löschen"
        description={`"${deleteGasthaus?.fields.name ?? 'Gasthaus'}" wirklich löschen?`}
        onConfirm={async () => {
          if (deleteGasthaus) await LivingAppsService.deleteGasthaeuserEntry(deleteGasthaus.record_id);
          setDeleteGasthaus(null);
          fetchAll();
        }}
        onClose={() => setDeleteGasthaus(null)}
      />

      {/* ── Overlays ──────────────────────────────────────────────────────── */}
      {/* Fahrt Overlay */}
      <RecordOverlay
        open={!!fahrtenOverlay.top}
        onClose={fahrtenOverlay.close}
        onEdit={() => { if (fahrtenOverlay.top) { setEditingFahrt(fahrtenOverlay.top); setCalendarPrefillDate(null); setFahrtenDialogOpen(true); } }}
        placement="side"
        size="md"
      >
        {fahrtenOverlay.top && (() => {
          const f = fahrtenOverlay.top;
          const routeId = extractRecordId(f.fields.route);
          const route = routeId ? routenMap.get(routeId) : undefined;
          return (
            <>
              <RecordHeader
                title={f.fields.titel ?? 'Ausfahrt'}
                subtitle={f.fields.datum_uhrzeit ? formatDateTime(f.fields.datum_uhrzeit) : undefined}
                badges={[]}
              />
              <RecordKeyFacts items={[
                { label: 'Datum', value: f.fields.datum_uhrzeit ? formatDateTime(f.fields.datum_uhrzeit) : '—' },
                { label: 'Treffpunkt', value: f.fields.treffpunkt ?? '—' },
                { label: 'Max. Teilnehmer', value: f.fields.max_teilnehmer != null ? String(f.fields.max_teilnehmer) : '—' },
              ]} />
              <RecordSection title="Details" cols={2}>
                <RecordField label="Treffpunkt" value={f.fields.treffpunkt} format="text" hideEmpty />
                <RecordField label="Max. Teilnehmer" value={f.fields.max_teilnehmer != null ? String(f.fields.max_teilnehmer) : undefined} format="text" hideEmpty />
                <RecordField label="Bemerkungen" value={f.fields.bemerkungen_fahrt} format="longtext" hideEmpty className="md:col-span-2" />
              </RecordSection>
              {route && (
                <RecordSection title="Route">
                  <RecordRelation
                    label="Route"
                    name={route.fields.name ?? '—'}
                    meta={route.fields.streckenlaenge != null ? `${route.fields.streckenlaenge} km` : undefined}
                    icon={IconRoute}
                    onClick={() => {
                      const enriched = enrichRouten([route], { gasthaeuserMap })[0];
                      routenOverlay.replace(enriched);
                    }}
                  />
                </RecordSection>
              )}
              <RecordAttachments appId={APP_IDS.FAHRTEN} recordId={f.record_id} />
            </>
          );
        })()}
      </RecordOverlay>

      {/* Route Overlay */}
      <RecordOverlay
        open={!!routenOverlay.top}
        onClose={routenOverlay.close}
        onEdit={() => { if (routenOverlay.top) { setEditingRoute(routenOverlay.top); setRoutenDialogOpen(true); } }}
        placement="side"
        size="md"
      >
        {routenOverlay.top && (() => {
          const r = routenOverlay.top;
          const schwKey = r.fields.schwierigkeitsgrad?.key;
          return (
            <>
              <RecordHeader
                title={r.fields.name ?? 'Route'}
                subtitle={[r.fields.startpunkt, r.fields.endpunkt].filter(Boolean).join(' → ') || undefined}
                badges={r.fields.schwierigkeitsgrad ? [
                  <span key="diff" className={`text-xs px-2 py-0.5 rounded-full font-medium ${difficultyColor(schwKey)}`}>
                    {r.fields.schwierigkeitsgrad.label}
                  </span>
                ] : []}
              />
              <RecordKeyFacts items={[
                { label: 'Länge', value: r.fields.streckenlaenge != null ? `${r.fields.streckenlaenge} km` : '—' },
                { label: 'Höhenmeter', value: r.fields.hoehenmeter != null ? `${r.fields.hoehenmeter} m` : '—' },
              ]} />
              <RecordSection title="Details" cols={2}>
                <RecordField label="Startpunkt" value={r.fields.startpunkt} format="text" hideEmpty />
                <RecordField label="Endpunkt" value={r.fields.endpunkt} format="text" hideEmpty />
                <RecordField label="Beschreibung" value={r.fields.beschreibung} format="longtext" hideEmpty className="md:col-span-2" />
                <RecordField label="Bemerkungen" value={r.fields.bemerkungen_route} format="longtext" hideEmpty className="md:col-span-2" />
              </RecordSection>
              <RecordAttachments appId={APP_IDS.ROUTEN} recordId={r.record_id} />
            </>
          );
        })()}
      </RecordOverlay>

      {/* Mitglied Overlay */}
      <RecordOverlay
        open={!!mitgliederOverlay.top}
        onClose={mitgliederOverlay.close}
        onEdit={() => { if (mitgliederOverlay.top) { setEditingMitglied(mitgliederOverlay.top); setMitgliederDialogOpen(true); } }}
        placement="side"
        size="md"
      >
        {mitgliederOverlay.top && (() => {
          const m = mitgliederOverlay.top;
          const lvlKey = m.fields.erfahrungslevel?.key;
          return (
            <>
              <RecordHeader
                title={[m.fields.vorname, m.fields.nachname].filter(Boolean).join(' ') || 'Mitglied'}
                subtitle={m.fields.email}
                badges={m.fields.erfahrungslevel ? [
                  <span key="lvl" className={`text-xs px-2 py-0.5 rounded-full font-medium ${levelColor(lvlKey)}`}>
                    {m.fields.erfahrungslevel.label}
                  </span>
                ] : []}
              />
              <RecordSection title="Kontakt" cols={2}>
                <RecordField label="E-Mail" value={m.fields.email} format="email" hideEmpty />
                <RecordField label="Telefon" value={m.fields.telefon} format="text" hideEmpty />
                <RecordField label="Bemerkungen" value={m.fields.bemerkungen} format="longtext" hideEmpty className="md:col-span-2" />
              </RecordSection>
              <RecordAttachments appId={APP_IDS.MITGLIEDER} recordId={m.record_id} />
            </>
          );
        })()}
      </RecordOverlay>

      {/* Gasthaus Overlay */}
      <RecordOverlay
        open={!!gasthaeuserOverlay.top}
        onClose={gasthaeuserOverlay.close}
        onEdit={() => { if (gasthaeuserOverlay.top) { setEditingGasthaus(gasthaeuserOverlay.top); setGasthaeuserDialogOpen(true); } }}
        placement="side"
        size="md"
      >
        {gasthaeuserOverlay.top && (() => {
          const g = gasthaeuserOverlay.top;
          return (
            <>
              <RecordHeader
                title={g.fields.name ?? 'Gasthaus'}
                subtitle={[g.fields.strasse, g.fields.hausnummer, g.fields.plz, g.fields.ort].filter(Boolean).join(' ')}
              />
              <RecordSection title="Kontakt & Details" cols={2}>
                <RecordField label="Telefon" value={g.fields.telefon_gasthaus} format="text" hideEmpty />
                <RecordField label="Webseite" value={g.fields.webseite} format="url" hideEmpty />
                <RecordField label="Bemerkungen" value={g.fields.bemerkungen_gasthaus} format="longtext" hideEmpty className="md:col-span-2" />
              </RecordSection>
              <RecordAttachments appId={APP_IDS.GASTHAEUSER} recordId={g.record_id} />
            </>
          );
        })()}
      </RecordOverlay>
    </div>
  );
}

// ─── FahrtCard ────────────────────────────────────────────────────────────────
function FahrtCard({
  fahrt,
  routenMap,
  onEdit,
  onDelete,
  onClick,
  highlight,
}: {
  fahrt: EnrichedFahrten;
  routenMap: Map<string, import('@/types/app').Routen>;
  onEdit: () => void;
  onDelete: () => void;
  onClick: () => void;
  highlight: boolean;
}) {
  const routeId = extractRecordId(fahrt.fields.route);
  const route = routeId ? routenMap.get(routeId) : undefined;

  return (
    <div
      onClick={onClick}
      className={`relative rounded-2xl border p-4 cursor-pointer transition-all overflow-hidden group ${
        highlight
          ? 'bg-card border-primary/30 hover:border-primary/60 hover:shadow-md'
          : 'bg-muted/30 border-border hover:bg-muted/50'
      }`}
    >
      {highlight && (
        <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl bg-primary" />
      )}
      <div className="flex items-start justify-between gap-3 min-w-0 pl-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm truncate">{fahrt.fields.titel ?? 'Ausfahrt'}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
            {fahrt.fields.datum_uhrzeit && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <IconCalendar size={12} className="shrink-0" />
                {formatDateTime(fahrt.fields.datum_uhrzeit)}
              </span>
            )}
            {fahrt.fields.treffpunkt && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <IconMapPin size={12} className="shrink-0" />
                <span className="truncate max-w-[140px]">{fahrt.fields.treffpunkt}</span>
              </span>
            )}
            {route && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <IconRoute size={12} className="shrink-0" />
                <span className="truncate max-w-[120px]">{route.fields.name}</span>
                {route.fields.streckenlaenge != null && (
                  <span className="text-muted-foreground/70">· {route.fields.streckenlaenge} km</span>
                )}
              </span>
            )}
            {fahrt.fields.max_teilnehmer != null && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <IconUsers size={12} className="shrink-0" />
                max. {fahrt.fields.max_teilnehmer}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
          <button
            onClick={onEdit}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Bearbeiten"
          >
            <IconPencil size={14} className="shrink-0" />
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
            title="Löschen"
          >
            <IconTrash size={14} className="shrink-0" />
          </button>
          <IconChevronRight size={14} className="text-muted-foreground shrink-0 ml-1" />
        </div>
      </div>
    </div>
  );
}

// ─── RouteCard ────────────────────────────────────────────────────────────────
function RouteCard({
  route,
  onEdit,
  onDelete,
  onClick,
}: {
  route: EnrichedRouten;
  onEdit: () => void;
  onDelete: () => void;
  onClick: () => void;
}) {
  const schwKey = route.fields.schwierigkeitsgrad?.key;
  return (
    <div
      onClick={onClick}
      className="rounded-2xl border bg-card p-4 cursor-pointer hover:shadow-md transition-all overflow-hidden"
    >
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm truncate">{route.fields.name ?? 'Route'}</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5">
            {route.fields.streckenlaenge != null && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <IconRoute size={11} className="shrink-0" />
                {route.fields.streckenlaenge} km
              </span>
            )}
            {route.fields.hoehenmeter != null && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <IconMountain size={11} className="shrink-0" />
                {route.fields.hoehenmeter} m
              </span>
            )}
          </div>
          {route.fields.startpunkt && (
            <p className="text-xs text-muted-foreground mt-1 truncate">
              {route.fields.startpunkt}{route.fields.endpunkt ? ` → ${route.fields.endpunkt}` : ''}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          {route.fields.schwierigkeitsgrad && (
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${difficultyColor(schwKey)}`}>
              {route.fields.schwierigkeitsgrad.label}
            </span>
          )}
          <div className="flex gap-1" onClick={e => e.stopPropagation()}>
            <button
              onClick={onEdit}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              title="Bearbeiten"
            >
              <IconPencil size={13} className="shrink-0" />
            </button>
            <button
              onClick={onDelete}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Löschen"
            >
              <IconTrash size={13} className="shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── MitgliedCard ─────────────────────────────────────────────────────────────
function MitgliedCard({
  mitglied,
  onEdit,
  onDelete,
  onClick,
}: {
  mitglied: Mitglieder;
  onEdit: () => void;
  onDelete: () => void;
  onClick: () => void;
}) {
  const name = [mitglied.fields.vorname, mitglied.fields.nachname].filter(Boolean).join(' ') || 'Mitglied';
  const initials = [mitglied.fields.vorname?.[0], mitglied.fields.nachname?.[0]].filter(Boolean).join('').toUpperCase() || '?';
  const lvlKey = mitglied.fields.erfahrungslevel?.key;

  return (
    <div
      onClick={onClick}
      className="rounded-2xl border bg-card p-4 cursor-pointer hover:shadow-md transition-all overflow-hidden"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-primary font-semibold text-sm">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm truncate">{name}</p>
          {mitglied.fields.email && (
            <p className="text-xs text-muted-foreground truncate">{mitglied.fields.email}</p>
          )}
          {mitglied.fields.erfahrungslevel && (
            <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-medium ${levelColor(lvlKey)}`}>
              {mitglied.fields.erfahrungslevel.label}
            </span>
          )}
        </div>
        <div className="flex gap-1 shrink-0" onClick={e => e.stopPropagation()}>
          <button
            onClick={onEdit}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Bearbeiten"
          >
            <IconPencil size={13} className="shrink-0" />
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
            title="Löschen"
          >
            <IconTrash size={13} className="shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── GasthausCard ─────────────────────────────────────────────────────────────
function GasthausCard({
  gasthaus,
  onEdit,
  onDelete,
  onClick,
}: {
  gasthaus: Gasthaeuser;
  onEdit: () => void;
  onDelete: () => void;
  onClick: () => void;
}) {
  const address = [gasthaus.fields.strasse, gasthaus.fields.hausnummer, gasthaus.fields.ort].filter(Boolean).join(' ');
  return (
    <div
      onClick={onClick}
      className="rounded-2xl border bg-card p-4 cursor-pointer hover:shadow-md transition-all overflow-hidden"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
          <IconBuildingStore size={16} className="text-amber-700 shrink-0" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm truncate">{gasthaus.fields.name ?? 'Gasthaus'}</p>
          {address && (
            <p className="text-xs text-muted-foreground mt-0.5 truncate flex items-center gap-1">
              <IconMapPin size={11} className="shrink-0" />{address}
            </p>
          )}
          {gasthaus.fields.telefon_gasthaus && (
            <p className="text-xs text-muted-foreground mt-0.5 truncate">{gasthaus.fields.telefon_gasthaus}</p>
          )}
        </div>
        <div className="flex gap-1 shrink-0" onClick={e => e.stopPropagation()}>
          <button
            onClick={onEdit}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Bearbeiten"
          >
            <IconPencil size={13} className="shrink-0" />
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
            title="Löschen"
          >
            <IconTrash size={13} className="shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Fit bounds helper ────────────────────────────────────────────────────────
function FitBoundsOnLoad({ bounds }: { bounds: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (bounds.length === 1) {
      map.setView(bounds[0], 12);
    } else if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds.map(b => L.latLng(b[0], b[1]))), { padding: [50, 50] });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

// ─── Routen Karte ─────────────────────────────────────────────────────────────
function RoutenKarte({
  gasthaeuserWithCoords,
  fahrtenWithCoords,
  gasthaeuserRouteMap,
  onGasthausClick,
  onFahrtClick,
}: {
  gasthaeuserWithCoords: import('@/types/app').Gasthaeuser[];
  fahrtenWithCoords: EnrichedFahrten[];
  gasthaeuserRouteMap: Map<string, string[]>;
  onGasthausClick: (g: import('@/types/app').Gasthaeuser) => void;
  onFahrtClick: (f: EnrichedFahrten) => void;
}) {
  const allCoords: [number, number][] = [
    ...gasthaeuserWithCoords.map(g => [g.fields.standort!.lat, g.fields.standort!.long] as [number, number]),
    ...fahrtenWithCoords.map(f => [f.fields.treffpunkt_geo!.lat, f.fields.treffpunkt_geo!.long] as [number, number]),
  ];

  const defaultCenter: [number, number] = allCoords.length > 0
    ? [
        allCoords.reduce((s, c) => s + c[0], 0) / allCoords.length,
        allCoords.reduce((s, c) => s + c[1], 0) / allCoords.length,
      ]
    : [51.1657, 10.4515];

  return (
    <div className="rounded-2xl overflow-hidden border" style={{ height: 480 }}>
      <MapContainer
        center={defaultCenter}
        zoom={allCoords.length > 1 ? 8 : 12}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {allCoords.length > 1 && <FitBoundsOnLoad bounds={allCoords} />}

        {/* Gasthäuser */}
        {gasthaeuserWithCoords.map(g => {
          const routeNames = gasthaeuserRouteMap.get(g.record_id);
          return (
            <CircleMarker
              key={g.record_id}
              center={[g.fields.standort!.lat, g.fields.standort!.long]}
              radius={11}
              pathOptions={{ color: '#b45309', fillColor: '#f59e0b', fillOpacity: 0.9, weight: 2 }}
              eventHandlers={{ click: () => onGasthausClick(g) }}
            >
              <Popup>
                <div style={{ minWidth: 140 }}>
                  <strong style={{ fontSize: 13 }}>{g.fields.name ?? 'Gasthaus'}</strong>
                  {g.fields.ort && <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>{[g.fields.strasse, g.fields.hausnummer, g.fields.ort].filter(Boolean).join(' ')}</div>}
                  {routeNames && routeNames.length > 0 && (
                    <div style={{ fontSize: 11, marginTop: 6 }}>
                      <span style={{ color: '#888' }}>Routen: </span>
                      {routeNames.join(', ')}
                    </div>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* Fahrten Treffpunkte */}
        {fahrtenWithCoords.map(f => (
          <CircleMarker
            key={f.record_id}
            center={[f.fields.treffpunkt_geo!.lat, f.fields.treffpunkt_geo!.long]}
            radius={9}
            pathOptions={{ color: '#1d4ed8', fillColor: '#3b82f6', fillOpacity: 0.85, weight: 2 }}
            eventHandlers={{ click: () => onFahrtClick(f) }}
          >
            <Popup>
              <div style={{ minWidth: 140 }}>
                <strong style={{ fontSize: 13 }}>{f.fields.titel ?? 'Ausfahrt'}</strong>
                {f.fields.treffpunkt && <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>{f.fields.treffpunkt}</div>}
                {f.fields.datum_uhrzeit && <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{f.fields.datum_uhrzeit.replace('T', ' ').slice(0, 16)}</div>}
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}

// ─── Skeleton & Error ─────────────────────────────────────────────────────────
function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <div className="flex gap-1">
        {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-9 w-28 rounded-xl" />)}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) {
            setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          }
          if (content.startsWith('[DONE]')) {
            setRepairDone(true);
            setRepairing(false);
          }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) {
            setRepairFailed(true);
          }
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte lade die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktiere den Support.</p>}
    </div>
  );
}
