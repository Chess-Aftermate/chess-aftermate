import { APP_NAME } from '@aftermate/core';
import source from '../../../../logo/svg/logo-horizontal.svg?raw';

/** The logo with its dark letters in another colour, so that it can be read on any background. */
export const logoIn = (colour: string): string => source.replaceAll('#1D1522', colour);

const LOGO = logoIn('currentColor');

export function Logo() {
  return <span class="logo" role="img" aria-label={APP_NAME} dangerouslySetInnerHTML={{ __html: LOGO }} />;
}
