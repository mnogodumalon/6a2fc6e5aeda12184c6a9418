import type { Fahrten, Routen } from './app';

export type EnrichedFahrten = Fahrten & {
  routeName: string;
  teilnehmerName: string;
};

export type EnrichedRouten = Routen & {
  gasthaeuserName: string;
};
