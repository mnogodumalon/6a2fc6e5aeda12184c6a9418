// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Routen {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    name?: string;
    beschreibung?: string;
    startpunkt?: string;
    endpunkt?: string;
    streckenlaenge?: number;
    hoehenmeter?: number;
    schwierigkeitsgrad?: LookupValue;
    gpx_datei?: string;
    gasthaeuser?: string;
    bemerkungen_route?: string;
  };
}

export interface Mitglieder {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    vorname?: string;
    nachname?: string;
    email?: string;
    telefon?: string;
    erfahrungslevel?: LookupValue;
    bemerkungen?: string;
  };
}

export interface Gasthaeuser {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    name?: string;
    strasse?: string;
    hausnummer?: string;
    plz?: string;
    ort?: string;
    standort?: GeoLocation; // { lat, long, info }
    telefon_gasthaus?: string;
    webseite?: string;
    bemerkungen_gasthaus?: string;
  };
}

export interface Fahrten {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    titel?: string;
    datum_uhrzeit?: string; // Format: YYYY-MM-DD oder ISO String
    treffpunkt?: string;
    treffpunkt_geo?: GeoLocation; // { lat, long, info }
    route?: string; // applookup -> URL zu 'Routen' Record
    max_teilnehmer?: number;
    teilnehmer?: string;
    bemerkungen_fahrt?: string;
  };
}

export const APP_IDS = {
  ROUTEN: '6a2fc6c9258174eb594cca48',
  MITGLIEDER: '6a2fc6bf5a17cb134fb071e5',
  GASTHAEUSER: '6a2fc6c778b4ddeb3249504d',
  FAHRTEN: '6a2fc6c9787a6f6c3edd0883',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'routen': {
    schwierigkeitsgrad: [{ key: "leicht", label: "Leicht" }, { key: "mittel", label: "Mittel" }, { key: "schwer", label: "Schwer" }, { key: "sehr_schwer", label: "Sehr schwer" }],
  },
  'mitglieder': {
    erfahrungslevel: [{ key: "einsteiger", label: "Einsteiger" }, { key: "fortgeschritten", label: "Fortgeschritten" }, { key: "erfahren", label: "Erfahren" }, { key: "profi", label: "Profi" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'routen': {
    'name': 'string/text',
    'beschreibung': 'string/textarea',
    'startpunkt': 'string/text',
    'endpunkt': 'string/text',
    'streckenlaenge': 'number',
    'hoehenmeter': 'number',
    'schwierigkeitsgrad': 'lookup/radio',
    'gpx_datei': 'file',
    'gasthaeuser': 'multipleapplookup/select',
    'bemerkungen_route': 'string/textarea',
  },
  'mitglieder': {
    'vorname': 'string/text',
    'nachname': 'string/text',
    'email': 'string/email',
    'telefon': 'string/tel',
    'erfahrungslevel': 'lookup/radio',
    'bemerkungen': 'string/textarea',
  },
  'gasthaeuser': {
    'name': 'string/text',
    'strasse': 'string/text',
    'hausnummer': 'string/text',
    'plz': 'string/text',
    'ort': 'string/text',
    'standort': 'geo',
    'telefon_gasthaus': 'string/tel',
    'webseite': 'string/url',
    'bemerkungen_gasthaus': 'string/textarea',
  },
  'fahrten': {
    'titel': 'string/text',
    'datum_uhrzeit': 'date/datetimeminute',
    'treffpunkt': 'string/text',
    'treffpunkt_geo': 'geo',
    'route': 'applookup/select',
    'max_teilnehmer': 'number',
    'teilnehmer': 'multipleapplookup/select',
    'bemerkungen_fahrt': 'string/textarea',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateRouten = StripLookup<Routen['fields']>;
export type CreateMitglieder = StripLookup<Mitglieder['fields']>;
export type CreateGasthaeuser = StripLookup<Gasthaeuser['fields']>;
export type CreateFahrten = StripLookup<Fahrten['fields']>;