import { unpackOpenings, type OpeningData } from '@aftermate/core';

/** The opening book that comes with the extension, and with the page. */
export async function fetchOpenings(): Promise<OpeningData> {
  const load = (file: string): Promise<Response> => fetch(`${import.meta.env.BASE_URL}data/${file}`);
  const [names, positions] = await Promise.all([
    load('openings.json').then((response) => response.json() as Promise<OpeningData['names']>),
    load('openings.bin').then((response) => response.arrayBuffer()),
  ]);
  return unpackOpenings(names, positions);
}
