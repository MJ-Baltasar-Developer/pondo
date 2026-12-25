import { isSameAccount } from '../domain/accounts';
import { IconCash, IconWallet } from './Icons';

/** Only a light tint of each color is used. Company logos are left out, because using them needs permission. */
const COLORS: Record<string, string> = {
  GCash: '#007cff',
  Maya: '#2fbf6b',
  MariBank: '#ee6002',
  BPI: '#b11116',
  BDO: '#0b3fb0',
  Metrobank: '#3a4fd0',
  Cash: '#f5b400'
};

const knownName = (name: string) => Object.keys(COLORS).find((n) => isSameAccount(n, name));

export function accountColor(name: string): string {
  const known = knownName(name);
  return known ? COLORS[known] : '#64748b';
}

/** The first letter of a known name, or a plain picture for cash and typed names. The name is always written beside it. */
export function AccountTile({ name }: { name: string }) {
  const known = knownName(name);
  return (
    <span className="acct-tile" aria-hidden="true" style={{ '--acct': accountColor(name) } as React.CSSProperties}>
      {known === 'Cash' ? <IconCash size={22} /> : known ? known[0] : <IconWallet size={22} />}
    </span>
  );
}
