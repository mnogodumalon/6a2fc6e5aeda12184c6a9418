import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import type { Mitglieder } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { enrichRouten } from '@/lib/enrich';
import type { EnrichedRouten } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  IconRoute,
  IconMapPin,
  IconCalendarEvent,
  IconUsers,
  IconCheck,
  IconArrowRight,
  IconSearch,
  IconMountain,
  IconRoad,
  IconRefresh,
} from '@tabler/icons-react';

const WIZARD_STEPS = [
  { label: 'Route' },
  { label: 'Fahrt' },
  { label: 'Teilnehmer' },
  { label: 'Fertig' },
];

interface FahrtForm {
  titel: string;
  datum_uhrzeit: string;
  treffpunkt: string;
  max_teilnehmer: number;
  bemerkungen_fahrt: string;
}

export default function FahrtPlanenPage() {
  const [searchParams] = useSearchParams();
  const { routen, gasthaeuser, mitglieder, loading, error, fetchAll } = useDashboardData();

  // Wizard state
  const [step, setStep] = useState<number>(1);
  const [selectedRoute, setSelectedRoute] = useState<EnrichedRouten | null>(null);
  const [fahrtId, setFahrtId] = useState<string | null>(null);
  const [fahrtForm, setFahrtForm] = useState<FahrtForm>({
    titel: '',
    datum_uhrzeit: '',
    treffpunkt: '',
    max_teilnehmer: 10,
    bemerkungen_fahrt: '',
  });
  const [fahrtFormErrors, setFahrtFormErrors] = useState<Partial<Record<keyof FahrtForm, string>>>({});
  const [submittingFahrt, setSubmittingFahrt] = useState(false);
  const [fahrtError, setFahrtError] = useState<string | null>(null);

  // Teilnehmer state
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [submittingTeilnehmer, setSubmittingTeilnehmer] = useState(false);
  const [teilnehmerError, setTeilnehmerError] = useState<string | null>(null);

  // Summary state — keep a snapshot for Step 4
  const [summaryParticipants, setSummaryParticipants] = useState<Mitglieder[]>([]);

  // Enrich routes
  const enrichedRouten: EnrichedRouten[] = enrichRouten(routen, { gasthaeuserMap: new Map(gasthaeuser.map(g => [g.record_id, g])) });

  // Deep-linking: ?routeId=xxx jumps directly to Step 2 after data is loaded
  const handleRouteDeepLink = useCallback(() => {
    const routeId = searchParams.get('routeId');
    if (routeId && enrichedRouten.length > 0 && !selectedRoute) {
      const found = enrichedRouten.find(r => r.record_id === routeId);
      if (found) {
        setSelectedRoute(found);
        setStep(2);
      }
    }
  }, [enrichedRouten, searchParams, selectedRoute]);

  useEffect(() => {
    handleRouteDeepLink();
  }, [handleRouteDeepLink]);

  // Sync step with URL (IntentWizardShell handles this internally, but we manage step locally)
  const handleStepChange = (newStep: number) => {
    setStep(newStep);
  };

  // --- Step 1: Route auswählen ---
  const handleSelectRoute = (id: string) => {
    const route = enrichedRouten.find(r => r.record_id === id);
    if (route) {
      setSelectedRoute(route);
      setStep(2);
    }
  };

  // --- Step 2: Fahrt anlegen ---
  const validateFahrtForm = (): boolean => {
    const errors: Partial<Record<keyof FahrtForm, string>> = {};
    if (!fahrtForm.titel.trim()) errors.titel = 'Bitte gib einen Titel ein.';
    if (!fahrtForm.datum_uhrzeit) errors.datum_uhrzeit = 'Bitte wähle Datum und Uhrzeit.';
    if (!fahrtForm.treffpunkt.trim()) errors.treffpunkt = 'Bitte gib einen Treffpunkt an.';
    if (fahrtForm.max_teilnehmer < 1) errors.max_teilnehmer = 'Mindestens 1 Teilnehmer.';
    setFahrtFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateFahrt = async () => {
    if (!selectedRoute) return;
    if (!validateFahrtForm()) return;

    setSubmittingFahrt(true);
    setFahrtError(null);
    try {
      const result = await LivingAppsService.createFahrtenEntry({
        titel: fahrtForm.titel,
        datum_uhrzeit: fahrtForm.datum_uhrzeit.slice(0, 16),
        treffpunkt: fahrtForm.treffpunkt,
        max_teilnehmer: fahrtForm.max_teilnehmer,
        bemerkungen_fahrt: fahrtForm.bemerkungen_fahrt || undefined,
        route: createRecordUrl(APP_IDS.ROUTEN, selectedRoute.record_id),
      });
      // Extract record id from response
      let newId: string | null = null;
      if (result && typeof result === 'object') {
        const entries = Object.entries(result as Record<string, unknown>);
        if (entries.length > 0) {
          newId = entries[0][0];
        }
        // Also try direct id fields
        if (!newId) {
          const r = result as Record<string, unknown>;
          newId = (r.record_id as string) ?? (r.id as string) ?? null;
        }
      }
      if (!newId) {
        // Fallback: fetch all fahrten and find the newest
        await fetchAll();
        setFahrtId('__unknown__');
      } else {
        setFahrtId(newId);
        await fetchAll();
      }
      setStep(3);
    } catch (err) {
      setFahrtError(err instanceof Error ? err.message : 'Fehler beim Erstellen der Fahrt.');
    } finally {
      setSubmittingFahrt(false);
    }
  };

  // --- Step 3: Teilnehmer hinzufügen ---
  const toggleMember = (id: string) => {
    setSelectedMembers(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const filteredMembers = mitglieder.filter(m => {
    if (!memberSearch) return true;
    const q = memberSearch.toLowerCase();
    const name = `${m.fields.vorname ?? ''} ${m.fields.nachname ?? ''}`.toLowerCase();
    return name.includes(q);
  });

  const handleSaveTeilnehmer = async () => {
    if (!fahrtId || fahrtId === '__unknown__') {
      setTeilnehmerError('Fahrt-ID nicht gefunden. Bitte erstelle die Fahrt erneut.');
      return;
    }
    setSubmittingTeilnehmer(true);
    setTeilnehmerError(null);
    try {
      const urls = Array.from(selectedMembers).map(id =>
        createRecordUrl(APP_IDS.MITGLIEDER, id)
      );
      await LivingAppsService.updateFahrtenEntry(fahrtId, {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        teilnehmer: (urls.length > 0 ? urls : undefined) as any,
      });
      // Save snapshot of participants for summary
      const participants = mitglieder.filter(m => selectedMembers.has(m.record_id));
      setSummaryParticipants(participants);
      await fetchAll();
      setStep(4);
    } catch (err) {
      setTeilnehmerError(err instanceof Error ? err.message : 'Fehler beim Speichern der Teilnehmer.');
    } finally {
      setSubmittingTeilnehmer(false);
    }
  };

  // --- Reset ---
  const handleReset = () => {
    setSelectedRoute(null);
    setFahrtId(null);
    setFahrtForm({
      titel: '',
      datum_uhrzeit: '',
      treffpunkt: '',
      max_teilnehmer: 10,
      bemerkungen_fahrt: '',
    });
    setFahrtFormErrors({});
    setFahrtError(null);
    setMemberSearch('');
    setSelectedMembers(new Set());
    setTeilnehmerError(null);
    setSummaryParticipants([]);
    setStep(1);
  };

  // Format datum_uhrzeit for display
  const formatDateTime = (dt: string) => {
    try {
      return format(parseISO(dt), 'dd.MM.yyyy HH:mm');
    } catch {
      return dt;
    }
  };

  return (
    <IntentWizardShell
      title="Fahrt planen"
      subtitle="Wähle eine Route, lege die Fahrtdetails fest und lade Teilnehmer ein."
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={handleStepChange}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ── Step 1: Route auswählen ── */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold mb-1">Route auswählen</h2>
            <p className="text-sm text-muted-foreground">
              Wähle eine Route für deine Fahrt aus der Liste aus.
            </p>
          </div>
          <EntitySelectStep
            items={enrichedRouten.map(r => ({
              id: r.record_id,
              title: r.fields.name ?? '(Ohne Name)',
              subtitle: r.fields.startpunkt && r.fields.endpunkt
                ? `${r.fields.startpunkt} → ${r.fields.endpunkt}`
                : r.fields.startpunkt ?? r.fields.endpunkt ?? '',
              status: r.fields.schwierigkeitsgrad
                ? { key: r.fields.schwierigkeitsgrad.key, label: r.fields.schwierigkeitsgrad.label }
                : undefined,
              stats: [
                ...(r.fields.streckenlaenge != null
                  ? [{ label: 'Strecke', value: `${r.fields.streckenlaenge} km` }]
                  : []),
                ...(r.fields.hoehenmeter != null
                  ? [{ label: 'Höhenmeter', value: `${r.fields.hoehenmeter} m` }]
                  : []),
              ],
              icon: <IconRoute size={20} className="text-primary" />,
            }))}
            onSelect={handleSelectRoute}
            searchPlaceholder="Route suchen..."
            emptyIcon={<IconRoute size={32} />}
            emptyText="Keine Routen gefunden."
          />
        </div>
      )}

      {/* ── Step 2: Fahrt anlegen ── */}
      {step === 2 && selectedRoute && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold mb-1">Fahrtdetails eingeben</h2>
            <p className="text-sm text-muted-foreground">
              Fülle die Details für deine Fahrt aus.
            </p>
          </div>

          {/* Route summary card */}
          <div className="rounded-2xl border bg-card p-4 overflow-hidden">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <IconRoute size={20} className="text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{selectedRoute.fields.name ?? '(Ohne Name)'}</p>
                {selectedRoute.fields.startpunkt && selectedRoute.fields.endpunkt && (
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {selectedRoute.fields.startpunkt} → {selectedRoute.fields.endpunkt}
                  </p>
                )}
                <div className="flex gap-3 mt-1.5 flex-wrap">
                  {selectedRoute.fields.streckenlaenge != null && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <IconRoad size={12} />
                      {selectedRoute.fields.streckenlaenge} km
                    </span>
                  )}
                  {selectedRoute.fields.hoehenmeter != null && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <IconMountain size={12} />
                      {selectedRoute.fields.hoehenmeter} m
                    </span>
                  )}
                  {selectedRoute.fields.schwierigkeitsgrad && (
                    <StatusBadge
                      statusKey={selectedRoute.fields.schwierigkeitsgrad.key}
                      label={selectedRoute.fields.schwierigkeitsgrad.label}
                    />
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs text-muted-foreground hover:text-foreground underline shrink-0"
              >
                Ändern
              </button>
            </div>
          </div>

          {/* Fahrt form */}
          <div className="rounded-2xl border bg-card p-5 overflow-hidden space-y-4">
            <div className="space-y-2">
              <Label htmlFor="titel">
                Titel <span className="text-destructive">*</span>
              </Label>
              <Input
                id="titel"
                placeholder="z.B. Sonntagsausfahrt ins Tal"
                value={fahrtForm.titel}
                onChange={e => setFahrtForm(f => ({ ...f, titel: e.target.value }))}
              />
              {fahrtFormErrors.titel && (
                <p className="text-xs text-destructive">{fahrtFormErrors.titel}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="datum_uhrzeit">
                Datum &amp; Uhrzeit <span className="text-destructive">*</span>
              </Label>
              <Input
                id="datum_uhrzeit"
                type="datetime-local"
                value={fahrtForm.datum_uhrzeit}
                onChange={e => setFahrtForm(f => ({ ...f, datum_uhrzeit: e.target.value }))}
              />
              {fahrtFormErrors.datum_uhrzeit && (
                <p className="text-xs text-destructive">{fahrtFormErrors.datum_uhrzeit}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="treffpunkt">
                Treffpunkt <span className="text-destructive">*</span>
              </Label>
              <Input
                id="treffpunkt"
                placeholder="z.B. Vereinsheim, Parkplatz Bahnhof"
                value={fahrtForm.treffpunkt}
                onChange={e => setFahrtForm(f => ({ ...f, treffpunkt: e.target.value }))}
              />
              {fahrtFormErrors.treffpunkt && (
                <p className="text-xs text-destructive">{fahrtFormErrors.treffpunkt}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="max_teilnehmer">Maximale Teilnehmerzahl</Label>
              <Input
                id="max_teilnehmer"
                type="number"
                min={1}
                value={fahrtForm.max_teilnehmer}
                onChange={e =>
                  setFahrtForm(f => ({ ...f, max_teilnehmer: Math.max(1, parseInt(e.target.value) || 1) }))
                }
              />
              {fahrtFormErrors.max_teilnehmer && (
                <p className="text-xs text-destructive">{fahrtFormErrors.max_teilnehmer}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="bemerkungen_fahrt">Bemerkungen (optional)</Label>
              <Textarea
                id="bemerkungen_fahrt"
                placeholder="Weitere Hinweise zur Fahrt..."
                value={fahrtForm.bemerkungen_fahrt}
                onChange={e => setFahrtForm(f => ({ ...f, bemerkungen_fahrt: e.target.value }))}
                rows={3}
              />
            </div>
          </div>

          {fahrtError && (
            <div className="rounded-xl bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
              {fahrtError}
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setStep(1)} className="flex-shrink-0">
              Zurück
            </Button>
            <Button
              onClick={handleCreateFahrt}
              disabled={submittingFahrt}
              className="flex-1"
            >
              {submittingFahrt ? (
                <span className="inline-flex items-center gap-2">
                  <IconRefresh size={15} className="animate-spin" />
                  Wird erstellt...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  Fahrt erstellen
                  <IconArrowRight size={15} />
                </span>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* ── Step 3: Teilnehmer hinzufügen ── */}
      {step === 3 && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold mb-1">Teilnehmer hinzufügen</h2>
            <p className="text-sm text-muted-foreground">
              Wähle die Mitglieder aus, die an der Fahrt teilnehmen.
            </p>
          </div>

          {/* Participant counter */}
          <div className="rounded-2xl border bg-card p-4 overflow-hidden space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IconUsers size={16} className="text-muted-foreground" />
                <span className="text-sm font-medium">Teilnehmer</span>
              </div>
              <span className="text-sm font-semibold">
                {selectedMembers.size} von {fahrtForm.max_teilnehmer}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  selectedMembers.size > fahrtForm.max_teilnehmer
                    ? 'bg-red-500'
                    : selectedMembers.size / fahrtForm.max_teilnehmer >= 0.8
                    ? 'bg-amber-500'
                    : 'bg-primary'
                }`}
                style={{
                  width: `${Math.min(
                    (selectedMembers.size / Math.max(fahrtForm.max_teilnehmer, 1)) * 100,
                    100
                  )}%`,
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {selectedMembers.size} Teilnehmer hinzugefügt
              {selectedMembers.size > fahrtForm.max_teilnehmer && (
                <span className="text-red-600 ml-1">— Maximum überschritten!</span>
              )}
            </p>
          </div>

          {/* Member search */}
          <div className="relative">
            <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Mitglied suchen..."
              value={memberSearch}
              onChange={e => setMemberSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Member list */}
          <div className="space-y-2">
            {filteredMembers.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground">
                <IconUsers size={32} className="mx-auto mb-2 opacity-30" />
                <p className="text-sm">Keine Mitglieder gefunden.</p>
              </div>
            ) : (
              filteredMembers.map(member => {
                const isSelected = selectedMembers.has(member.record_id);
                const fullName = [member.fields.vorname, member.fields.nachname].filter(Boolean).join(' ') || '(Unbekannt)';
                return (
                  <button
                    key={member.record_id}
                    type="button"
                    onClick={() => toggleMember(member.record_id)}
                    className={`w-full text-left flex items-center gap-3 p-3 rounded-xl border transition-colors overflow-hidden ${
                      isSelected
                        ? 'bg-primary/5 border-primary/40'
                        : 'bg-card border-border hover:bg-accent'
                    }`}
                  >
                    {/* Checkbox indicator */}
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-primary border-primary'
                          : 'border-muted-foreground/40'
                      }`}
                    >
                      {isSelected && <IconCheck size={12} stroke={3} className="text-primary-foreground" />}
                    </div>

                    {/* Name + level */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{fullName}</p>
                      {member.fields.email && (
                        <p className="text-xs text-muted-foreground truncate">{member.fields.email}</p>
                      )}
                    </div>

                    {/* Erfahrungslevel badge */}
                    {member.fields.erfahrungslevel && (
                      <StatusBadge
                        statusKey={member.fields.erfahrungslevel.key}
                        label={member.fields.erfahrungslevel.label}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {teilnehmerError && (
            <div className="rounded-xl bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
              {teilnehmerError}
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setStep(2)} className="flex-shrink-0">
              Zurück
            </Button>
            <Button
              onClick={handleSaveTeilnehmer}
              disabled={submittingTeilnehmer}
              className="flex-1"
            >
              {submittingTeilnehmer ? (
                <span className="inline-flex items-center gap-2">
                  <IconRefresh size={15} className="animate-spin" />
                  Wird gespeichert...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  Teilnehmer speichern
                  <IconArrowRight size={15} />
                </span>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* ── Step 4: Zusammenfassung ── */}
      {step === 4 && selectedRoute && (
        <div className="space-y-5">
          {/* Success header */}
          <div className="flex flex-col items-center text-center py-4">
            <div className="w-14 h-14 rounded-2xl bg-green-100 flex items-center justify-center mb-3">
              <IconCheck size={28} className="text-green-600" stroke={2.5} />
            </div>
            <h2 className="text-xl font-bold">Fahrt erfolgreich geplant!</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Alle Angaben wurden gespeichert.
            </p>
          </div>

          {/* Route info */}
          <div className="rounded-2xl border bg-card p-4 overflow-hidden">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Route</p>
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <IconRoute size={18} className="text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{selectedRoute.fields.name ?? '(Ohne Name)'}</p>
                <div className="flex gap-3 mt-1 flex-wrap">
                  {selectedRoute.fields.streckenlaenge != null && (
                    <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                      <IconRoad size={11} />
                      {selectedRoute.fields.streckenlaenge} km
                    </span>
                  )}
                  {selectedRoute.fields.hoehenmeter != null && (
                    <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                      <IconMountain size={11} />
                      {selectedRoute.fields.hoehenmeter} m Höhenmeter
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Fahrt details */}
          <div className="rounded-2xl border bg-card p-4 overflow-hidden space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Fahrtdetails</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-start gap-2">
                <IconCalendarEvent size={16} className="text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Datum &amp; Uhrzeit</p>
                  <p className="text-sm font-medium">
                    {fahrtForm.datum_uhrzeit ? formatDateTime(fahrtForm.datum_uhrzeit) : '—'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <IconMapPin size={16} className="text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Treffpunkt</p>
                  <p className="text-sm font-medium truncate">{fahrtForm.treffpunkt}</p>
                </div>
              </div>
            </div>
            <div className="border-t pt-2">
              <p className="text-xs text-muted-foreground">Titel</p>
              <p className="text-sm font-semibold truncate">{fahrtForm.titel}</p>
            </div>
            {fahrtForm.bemerkungen_fahrt && (
              <div className="border-t pt-2">
                <p className="text-xs text-muted-foreground mb-0.5">Bemerkungen</p>
                <p className="text-sm text-foreground">{fahrtForm.bemerkungen_fahrt}</p>
              </div>
            )}
          </div>

          {/* Participants */}
          <div className="rounded-2xl border bg-card p-4 overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Teilnehmer</p>
              <span className="text-xs font-semibold text-primary">
                {summaryParticipants.length} von {fahrtForm.max_teilnehmer}
              </span>
            </div>
            {summaryParticipants.length === 0 ? (
              <p className="text-sm text-muted-foreground">Keine Teilnehmer hinzugefügt.</p>
            ) : (
              <div className="space-y-2">
                {summaryParticipants.map(m => {
                  const fullName = [m.fields.vorname, m.fields.nachname].filter(Boolean).join(' ') || '(Unbekannt)';
                  return (
                    <div key={m.record_id} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                          <IconCheck size={12} className="text-primary" stroke={2.5} />
                        </div>
                        <span className="text-sm truncate">{fullName}</span>
                      </div>
                      {m.fields.erfahrungslevel && (
                        <StatusBadge
                          statusKey={m.fields.erfahrungslevel.key}
                          label={m.fields.erfahrungslevel.label}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button onClick={handleReset} variant="outline" className="flex-1">
              Weitere Fahrt planen
            </Button>
            <a href="#/" className="flex-1">
              <Button className="w-full">
                Zurück zum Dashboard
              </Button>
            </a>
          </div>
        </div>
      )}
    </IntentWizardShell>
  );
}
