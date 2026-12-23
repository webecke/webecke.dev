/**
 * Bannerfall on a Webecke Party room's shelf (src/party/activities.tsx). Its screens are in
 * BannerfallParty.tsx and load only when a room plays it or the host looks at its settings.
 */
import { LoaderCircle } from 'lucide-react';
import { Suspense, lazy, type ReactNode } from 'react';
import type { ActivityUi } from '../../party/activities';

const screens = () => import('./BannerfallParty');
const Banner = lazy(() => screens().then((m) => ({ default: m.BannerfallPartyBanner })));
const Settings = lazy(() => screens().then((m) => ({ default: m.BannerfallPartySettings })));
const Phone = lazy(() => screens().then((m) => ({ default: m.BannerfallPartyPhone })));
const Tv = lazy(() => screens().then((m) => ({ default: m.BannerfallPartyTv })));

function Loading({ big = false }: { big?: boolean }) {
  return (
    <p className={big ? 'flex h-svh items-center justify-center gap-3 text-2xl' : 'text-muted-foreground flex items-center gap-2 py-4'}>
      <LoaderCircle className={big ? 'size-8 animate-spin' : 'size-5 animate-spin'} aria-hidden /> Loading Bannerfall…
    </p>
  );
}

const wait = (node: ReactNode, big = false) => <Suspense fallback={<Loading big={big} />}>{node}</Suspense>;

export const bannerfallUi: ActivityUi = {
  name: 'Bannerfall',
  blurb: 'Send knights down the roads and bring down the other keep.',
  theme: 'bannerfall',
  Banner: (props) => wait(<Banner {...props} />),
  Settings: (props) => wait(<Settings {...props} />),
  Phone: (props) => wait(<Phone {...props} />),
  Tv: (props) => wait(<Tv {...props} />, true),
};
