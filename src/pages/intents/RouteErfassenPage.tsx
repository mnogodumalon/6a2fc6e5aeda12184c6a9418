import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import type { Gasthaeuser } from '@/types/app';
import {
  IconMapPin,
  IconMountain,
  IconRoute,
  IconCheck,
  IconSearch,
  IconArrowRight,
  IconArrowLeft,
  IconStar,
  IconWorld,
  IconBuildingStore,
} from '@tabler/icons-react';

const WIZARD_STEPS = [
  { label: 'Routendetails' },
  { label: 'Gasthäuser' },
  { label: 'Fertig' },
];

const SCHWIERIGKEITSGRAD_OPTIONS = LOOKUP_OPTIONS['routen']?.['schwierigkeitsgrad'] ?? [];

interface RouteFormData {
  name: string;
  startpunkt: string;
  endpunkt: string;
  streckenlaenge: string;
  hoehenmeter: string;
  schwierigkeitsgradKey: string;
  beschreibung: string;
  bemerkungen_route: string;
}

const INITIAL_FORM: RouteFormData = {
  name: '',
  startpunkt: '',
  endpunkt: '',
  streckenlaenge: '',
  hoehenmeter: '',
  schwierigkeitsgradKey: '',
  beschreibung: '',
  bemerkungen_route: '',
};

export default function RouteErfassenPage() {
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState<number>(() => {
    const urlStep = parseInt(searchParams.get('step') ?? '', 10);
    return urlStep >= 1 && urlStep <= 3 ? urlStep : 1;
  });

  const [formData, setFormData] = useState<RouteFormData>(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof RouteFormData, string>>>({});

  const [gasthaeuser, setGasthaeuser] = useState<Gasthaeuser[]>([]);
  const [loadingGasthaeuser, setLoadingGasthaeuser] = useState(false);
  const [gasthaeuserError, setGasthaeuserError] = useState<Error | null>(null);
  const [selectedGasthausIds, setSelectedGasthausIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [createdRouteName, setCreatedRouteName] = useState<string>('');

  const fetchGasthaeuser = useCallback(async () => {
    setLoadingGasthaeuser(true);
    setGasthaeuserError(null);
    try {
      const data = await LivingAppsService.getGasthaeuser();
      setGasthaeuser(data);
    } catch (err) {
      setGasthaeuserError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoadingGasthaeuser(false);
    }
  }, []);

  useEffect(() => {
    if (step === 2) {
      fetchGasthaeuser();
    }
  }, [step, fetchGasthaeuser]);

  const updateField = (field: keyof RouteFormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const validateStep1 = (): boolean => {
    const errors: Partial<Record<keyof RouteFormData, string>> = {};
    if (!formData.name.trim()) errors.name = 'Routenname ist erforderlich.';
    if (!formData.startpunkt.trim()) errors.startpunkt = 'Startpunkt ist erforderlich.';
    if (!formData.endpunkt.trim()) errors.endpunkt = 'Endpunkt ist erforderlich.';
    if (!formData.streckenlaenge || parseFloat(formData.streckenlaenge) < 0.1) {
      errors.streckenlaenge = 'Streckenlänge muss mindestens 0,1 km betragen.';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleWeiter = () => {
    if (validateStep1()) {
      setStep(2);
    }
  };

  const toggleGasthaus = (id: string) => {
    setSelectedGasthausIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSaveRoute = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const gasthaeuserUrls = Array.from(selectedGasthausIds).map(id =>
        createRecordUrl(APP_IDS.GASTHAEUSER, id)
      );

      await LivingAppsService.createRoutenEntry({
        name: formData.name.trim(),
        beschreibung: formData.beschreibung.trim() || undefined,
        startpunkt: formData.startpunkt.trim(),
        endpunkt: formData.endpunkt.trim(),
        streckenlaenge: parseFloat(formData.streckenlaenge),
        hoehenmeter: formData.hoehenmeter ? parseFloat(formData.hoehenmeter) : undefined,
        schwierigkeitsgrad: formData.schwierigkeitsgradKey || undefined,
        bemerkungen_route: formData.bemerkungen_route.trim() || undefined,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        gasthaeuser: (gasthaeuserUrls.length > 0 ? gasthaeuserUrls : undefined) as any,
      });

      setCreatedRouteName(formData.name.trim());
      setStep(3);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unbekannter Fehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setFormData(INITIAL_FORM);
    setFormErrors({});
    setSelectedGasthausIds(new Set());
    setSearchQuery('');
    setSaveError(null);
    setCreatedRouteName('');
    setStep(1);
  };

  const filteredGasthaeuser = gasthaeuser.filter(g => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (g.fields.name ?? '').toLowerCase().includes(q) ||
      (g.fields.ort ?? '').toLowerCase().includes(q)
    );
  });

  const selectedGasthaeuser = gasthaeuser.filter(g => selectedGasthausIds.has(g.record_id));

  const schwierigkeitsgradLabel =
    SCHWIERIGKEITSGRAD_OPTIONS.find(o => o.key === formData.schwierigkeitsgradKey)?.label ?? '';

  const schwierigkeitsgradColor = (key: string) => {
    switch (key) {
      case 'leicht': return 'bg-green-100 text-green-800';
      case 'mittel': return 'bg-yellow-100 text-yellow-800';
      case 'schwer': return 'bg-orange-100 text-orange-800';
      case 'sehr_schwer': return 'bg-red-100 text-red-800';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <IntentWizardShell
      title="Route erfassen"
      subtitle="Neue Fahrradroute anlegen und Gasthäuser verknüpfen"
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={setStep}
      loading={false}
      error={null}
    >
      {/* ── Step 1: Routendetails ── */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4">
            {/* Routenname */}
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground" htmlFor="route-name">
                Routenname <span className="text-destructive">*</span>
              </label>
              <Input
                id="route-name"
                placeholder="z. B. Alpenüberquerung Innsbruck–Bozen"
                value={formData.name}
                onChange={e => updateField('name', e.target.value)}
                className={formErrors.name ? 'border-destructive' : ''}
              />
              {formErrors.name && (
                <p className="text-xs text-destructive">{formErrors.name}</p>
              )}
            </div>

            {/* Start + Ende */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground" htmlFor="startpunkt">
                  Startpunkt <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <IconMapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="startpunkt"
                    placeholder="z. B. Innsbruck"
                    value={formData.startpunkt}
                    onChange={e => updateField('startpunkt', e.target.value)}
                    className={`pl-9 ${formErrors.startpunkt ? 'border-destructive' : ''}`}
                  />
                </div>
                {formErrors.startpunkt && (
                  <p className="text-xs text-destructive">{formErrors.startpunkt}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground" htmlFor="endpunkt">
                  Endpunkt <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <IconMapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="endpunkt"
                    placeholder="z. B. Bozen"
                    value={formData.endpunkt}
                    onChange={e => updateField('endpunkt', e.target.value)}
                    className={`pl-9 ${formErrors.endpunkt ? 'border-destructive' : ''}`}
                  />
                </div>
                {formErrors.endpunkt && (
                  <p className="text-xs text-destructive">{formErrors.endpunkt}</p>
                )}
              </div>
            </div>

            {/* Streckenlänge + Höhenmeter */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground" htmlFor="streckenlaenge">
                  Streckenlänge (km) <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <IconRoute size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="streckenlaenge"
                    type="number"
                    min="0.1"
                    step="0.1"
                    placeholder="z. B. 120"
                    value={formData.streckenlaenge}
                    onChange={e => updateField('streckenlaenge', e.target.value)}
                    className={`pl-9 ${formErrors.streckenlaenge ? 'border-destructive' : ''}`}
                  />
                </div>
                {formErrors.streckenlaenge && (
                  <p className="text-xs text-destructive">{formErrors.streckenlaenge}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground" htmlFor="hoehenmeter">
                  Höhenmeter (m)
                </label>
                <div className="relative">
                  <IconMountain size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="hoehenmeter"
                    type="number"
                    min="0"
                    step="1"
                    placeholder="z. B. 3400"
                    value={formData.hoehenmeter}
                    onChange={e => updateField('hoehenmeter', e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
            </div>

            {/* Schwierigkeitsgrad */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Schwierigkeitsgrad
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SCHWIERIGKEITSGRAD_OPTIONS.map(opt => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => updateField('schwierigkeitsgradKey', opt.key)}
                    className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors text-center ${
                      formData.schwierigkeitsgradKey === opt.key
                        ? `${schwierigkeitsgradColor(opt.key)} border-current`
                        : 'bg-card border-border text-muted-foreground hover:bg-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Beschreibung */}
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground" htmlFor="beschreibung">
                Beschreibung
              </label>
              <textarea
                id="beschreibung"
                rows={3}
                placeholder="Kurze Beschreibung der Route..."
                value={formData.beschreibung}
                onChange={e => updateField('beschreibung', e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* Bemerkungen */}
            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground" htmlFor="bemerkungen_route">
                Bemerkungen
              </label>
              <textarea
                id="bemerkungen_route"
                rows={2}
                placeholder="Weitere Hinweise zur Route..."
                value={formData.bemerkungen_route}
                onChange={e => updateField('bemerkungen_route', e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button onClick={handleWeiter} className="gap-2">
              Weiter
              <IconArrowRight size={16} />
            </Button>
          </div>
        </div>
      )}

      {/* ── Step 2: Gasthäuser verknüpfen ── */}
      {step === 2 && (
        <div className="space-y-5">
          {/* Summary bar */}
          <Card className="overflow-hidden">
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <IconRoute size={18} className="text-primary shrink-0" />
                  <span className="font-semibold text-foreground truncate">{formData.name}</span>
                </div>
                <div className="flex items-center gap-1 text-sm text-muted-foreground min-w-0">
                  <IconMapPin size={14} className="shrink-0" />
                  <span className="truncate">{formData.startpunkt}</span>
                  <IconArrowRight size={14} className="shrink-0" />
                  <span className="truncate">{formData.endpunkt}</span>
                </div>
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <IconRoute size={14} className="shrink-0" />
                  <span>{formData.streckenlaenge} km</span>
                </div>
                {formData.schwierigkeitsgradKey && (
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${schwierigkeitsgradColor(formData.schwierigkeitsgradKey)}`}>
                    {schwierigkeitsgradLabel}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Selection counter */}
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">
              Gasthäuser entlang der Route
            </h2>
            <span className="text-sm font-medium text-primary">
              {selectedGasthausIds.size}{' '}
              {selectedGasthausIds.size === 1 ? 'Gasthaus' : 'Gasthäuser'} ausgewählt
            </span>
          </div>

          {/* Search */}
          <div className="relative">
            <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Gasthaus oder Ort suchen..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Gasthaus list */}
          {loadingGasthaeuser ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-24 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          ) : gasthaeuserError ? (
            <div className="text-center py-8 text-destructive text-sm">
              Fehler beim Laden: {gasthaeuserError.message}
              <Button variant="outline" size="sm" onClick={fetchGasthaeuser} className="ml-3">
                Erneut versuchen
              </Button>
            </div>
          ) : filteredGasthaeuser.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              {searchQuery ? 'Keine Gasthäuser gefunden.' : 'Noch keine Gasthäuser vorhanden.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredGasthaeuser.map(g => {
                const isSelected = selectedGasthausIds.has(g.record_id);
                return (
                  <button
                    key={g.record_id}
                    type="button"
                    onClick={() => toggleGasthaus(g.record_id)}
                    className={`w-full text-left rounded-xl border p-4 transition-colors overflow-hidden ${
                      isSelected
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-card hover:bg-secondary'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? 'border-primary bg-primary' : 'border-muted-foreground'
                      }`}>
                        {isSelected && <IconCheck size={11} className="text-primary-foreground" stroke={3} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <IconBuildingStore size={14} className="text-muted-foreground shrink-0" />
                          <span className="font-medium text-sm text-foreground truncate">
                            {g.fields.name ?? '–'}
                          </span>
                        </div>
                        {g.fields.ort && (
                          <div className="flex items-center gap-1 mt-1">
                            <IconMapPin size={12} className="text-muted-foreground shrink-0" />
                            <span className="text-xs text-muted-foreground truncate">{g.fields.ort}</span>
                          </div>
                        )}
                        {g.fields.webseite && (
                          <div className="flex items-center gap-1 mt-1">
                            <IconWorld size={12} className="text-muted-foreground shrink-0" />
                            <span className="text-xs text-muted-foreground truncate">{g.fields.webseite}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {saveError && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
              {saveError}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              onClick={() => setStep(1)}
              className="gap-2"
              disabled={saving}
            >
              <IconArrowLeft size={16} />
              Zurück
            </Button>
            <Button onClick={handleSaveRoute} disabled={saving} className="gap-2">
              {saving ? 'Wird gespeichert…' : 'Route speichern'}
              {!saving && <IconCheck size={16} />}
            </Button>
          </div>
        </div>
      )}

      {/* ── Step 3: Fertig ── */}
      {step === 3 && (
        <div className="space-y-6">
          {/* Success header */}
          <div className="flex flex-col items-center text-center gap-3 py-4">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
              <IconCheck size={28} className="text-primary" stroke={2.5} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">Route erfolgreich gespeichert!</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Deine Route wurde angelegt und ist ab sofort verfügbar.
              </p>
            </div>
          </div>

          {/* Route summary card */}
          <Card className="overflow-hidden">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <IconRoute size={20} className="text-primary" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-foreground truncate">{createdRouteName || formData.name}</h3>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground mt-0.5">
                    <span className="truncate">{formData.startpunkt}</span>
                    <IconArrowRight size={13} className="shrink-0" />
                    <span className="truncate">{formData.endpunkt}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-lg bg-secondary p-3">
                  <div className="flex items-center gap-1.5 mb-1">
                    <IconRoute size={14} className="text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">Streckenlänge</span>
                  </div>
                  <span className="text-sm font-semibold text-foreground">{formData.streckenlaenge} km</span>
                </div>

                {formData.hoehenmeter && (
                  <div className="rounded-lg bg-secondary p-3">
                    <div className="flex items-center gap-1.5 mb-1">
                      <IconMountain size={14} className="text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Höhenmeter</span>
                    </div>
                    <span className="text-sm font-semibold text-foreground">{formData.hoehenmeter} m</span>
                  </div>
                )}

                {formData.schwierigkeitsgradKey && (
                  <div className="rounded-lg bg-secondary p-3">
                    <div className="flex items-center gap-1.5 mb-1">
                      <IconStar size={14} className="text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Schwierigkeitsgrad</span>
                    </div>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full inline-block ${schwierigkeitsgradColor(formData.schwierigkeitsgradKey)}`}>
                      {schwierigkeitsgradLabel}
                    </span>
                  </div>
                )}
              </div>

              {/* Linked Gasthäuser */}
              {selectedGasthaeuser.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-2">
                    Verknüpfte Gasthäuser ({selectedGasthaeuser.length})
                  </h4>
                  <div className="space-y-2">
                    {selectedGasthaeuser.map(g => (
                      <div
                        key={g.record_id}
                        className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-2"
                      >
                        <IconBuildingStore size={14} className="text-muted-foreground shrink-0" />
                        <span className="text-sm font-medium text-foreground truncate">
                          {g.fields.name ?? '–'}
                        </span>
                        {g.fields.ort && (
                          <span className="text-xs text-muted-foreground ml-auto shrink-0">
                            {g.fields.ort}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button variant="outline" onClick={handleReset} className="flex-1">
              Weitere Route erfassen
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
