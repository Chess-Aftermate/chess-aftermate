import qrcode from 'qrcode-generator';
import { linkTo } from './phone.ts';

export interface Code {
  /** Squares along one side. The light margin that a reader needs is up to the page. */
  size: number;
  /** The dark squares, as the path of an SVG with that many units. */
  path: string;
}

/** The link to a packed review as a QR code. */
export function drawCode(digits: string): Code {
  const code = qrcode(0, 'L');
  code.addData(linkTo(''), 'Byte');
  code.addData(digits, 'Numeric');
  code.make();
  const count = code.getModuleCount();
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let from = 0; from < count; from++) {
      if (!code.isDark(row, from)) continue;
      let to = from;
      while (to < count && code.isDark(row, to)) to++;
      path += `M${from} ${row}h${to - from}v1h${from - to}z`;
      from = to;
    }
  }
  return { size: count, path };
}
