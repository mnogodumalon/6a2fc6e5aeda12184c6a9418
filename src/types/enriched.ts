import type { Fahrten, Routen } from './app';

export type EnrichedRouten = Routen & {
  gasthaeuserName: string;
};

export type EnrichedFahrten = Fahrten & {
  routeName: string;
  teilnehmerName: string;
};
