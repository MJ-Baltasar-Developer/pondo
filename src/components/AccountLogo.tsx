// Built into the code, because the website's offline copy only knows files that the page itself names.
import bdo from '../assets/accounts/bdo.svg?inline';
import bpi from '../assets/accounts/bpi.svg?inline';
import gcash from '../assets/accounts/gcash.svg?inline';
import maribank from '../assets/accounts/maribank.png?inline';
import maya from '../assets/accounts/maya.svg?inline';
import metrobank from '../assets/accounts/metrobank.png?inline';
import { isSameAccount } from '../domain/accounts';
import { IconCash, IconWallet } from './Icons';

interface Look {
  /** Only a light tint of this is used. */
  color: string;
  logo?: string;
  /** What the logo needs behind it to be readable. */
  plate?: string;
  square?: boolean;
}

const LOOKS: Record<string, Look> = {
  GCash: { color: '#007cff', logo: gcash, plate: '#ffffff' },
  Maya: { color: '#2fbf6b', logo: maya, plate: '#0b0b0b' },
  MariBank: { color: '#ee6002', logo: maribank, plate: '#ffffff', square: true },
  BPI: { color: '#b11116', logo: bpi, plate: '#ffffff' },
  BDO: { color: '#0b3fb0', logo: bdo, plate: '#ffffff' },
  Metrobank: { color: '#3a4fd0', logo: metrobank, plate: '#001a88' },
  Cash: { color: '#f5b400' }
};

export function accountLook(name: string): Look {
  const known = Object.keys(LOOKS).find((n) => isSameAccount(n, name));
  return known ? LOOKS[known] : { color: '#64748b' };
}

/** The logo, or a plain picture for cash and typed names. The name is always written beside it. */
export function AccountLogo({ name, tile = false }: { name: string; tile?: boolean }) {
  const { logo, plate, square, color } = accountLook(name);
  const className = `${tile ? 'acct-tile' : 'acct-logo'} ${square ? 'square' : ''}`;
  if (logo) {
    return (
      <span className={className} style={{ background: plate }}>
        <img src={logo} alt="" />
      </span>
    );
  }
  const Icon = isSameAccount(name, 'Cash') ? IconCash : IconWallet;
  return (
    <span className={`${className} plain`} style={{ '--acct': color } as React.CSSProperties}>
      <Icon size={tile ? 20 : 26} />
    </span>
  );
}
