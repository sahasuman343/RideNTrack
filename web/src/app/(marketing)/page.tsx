import WaitlistForm from '@/components/waitlist-form';
import Link from 'next/link';
import RouteJourney, { type JourneyStop } from '@/components/route-journey';
import ConvoyScene from '@/components/convoy-scene';

/** What makes a group ride in India, shown under the hero. */
const GROUP_NOTES = [
  { eyebrow: 'Formation', title: 'Lead, sweep and everyone between', body: 'The same staggered pack your group rides in, drawn live on the map.' },
  { eyebrow: 'Stops', title: 'Chai, dhaba, puncture shop', body: 'Plan the stops an Indian ride really makes, not just fuel and hotels.' },
  { eyebrow: 'Home', title: 'Maa can watch the ride', body: 'A family link opens in any browser, with no app and no account.' },
];

const FREE_ON_EVERY_RIDE = ['Live map', 'SOS and 112', 'Family link'];

const STOPS: JourneyStop[] = [
  {
    id: 'plan', marker: '01', title: 'Plan it on the big screen', tags: ['Route', 'Days', 'Fuel plan', 'Sunset check'],
    body: <>
      <p>Pick a start, an end and the stops between: petrol pumps, chai, dhabas, viewpoints, the puncture shop, meetup points and the night’s homestay. rideNtrack works out the road route, the distance and the hours in the saddle, day by day.</p>
      <p>It checks the plan against the smallest tank in the group, so the fuel stops fit the bike with the shortest range, and warns you when a day is likely to finish after sunset.</p>
    </>,
  },
  {
    id: 'ride', marker: '02', title: 'Ride as one pack', tags: ['Live map', 'Lead and sweep', 'Gap alerts', 'Maps handoff'],
    body: <>
      <p>On the day, everyone sees the group on one map with the planned route and each rider’s trail. The leader and the sweep are marked, and the app flags it when the pack stretches out or someone leaves the route.</p>
      <p>Call a regroup, a fuel stop or a break with one tap. For turn by turn directions, rideNtrack hands each leg to Google Maps or Apple Maps and keeps tracking behind it.</p>
    </>,
  },
  {
    id: 'deadzone', marker: '03', title: 'Keep going through dead zones', tags: ['Offline queue', 'Last seen'],
    body: <>
      <p>Passes in Spiti and Ladakh lose signal for hours. The phone keeps recording your position and sends it once the network is back, so the trail has no gaps.</p>
      <p>Riders out of coverage show as “last seen” with the time, instead of vanishing from the map.</p>
    </>,
  },
  {
    id: 'safety', marker: '04', title: 'Help is one long press away', tags: ['SOS', '112', 'Opt-in ICE details'],
    body: <>
      <p>Hold the SOS button to send your exact position to everyone on the ride. The app prepares a text to your emergency contact with a map link and can dial 112.</p>
      <p>Your blood group and emergency contact are shared only if you turn that on, and only with riders on the same ride.</p>
    </>,
  },
  {
    id: 'home', marker: '05', title: 'Let home follow along', tags: ['No account', 'Expires', 'Revocable'],
    body: <>
      <p>Send a family link and the people at home can watch the ride on a map in their browser, with no account and no app. They see where the group is and how recent each position is, not anyone’s phone number.</p>
      <p>Links expire on their own, and the organiser can switch one off at any time.</p>
    </>,
  },
  {
    id: 'after', marker: '06', title: 'Settle up and remember it', tags: ['Expenses', 'Journal', 'GPX'],
    body: <>
      <p>Log fuel, food and stays in rupees as you go, split equally or your own way. At the end, rideNtrack works out the fewest payments that square everyone up.</p>
      <p>Keep a ride journal, see your lifetime kilometres, and export the route and your recorded track as GPX.</p>
    </>,
  },
];

export default function Home() {
  return (
    <main>
      <section className="convoy-hero">
        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-0 pt-8 text-center sm:px-8 sm:pb-8 sm:pt-14 lg:pb-0 lg:pt-12">
          <div className="mx-auto max-w-2xl">
            <p className="eyebrow-label flex items-center justify-center gap-2 text-[#c9c7c2]"><span className="inline-block h-1.5 w-1.5 rounded-full bg-live shadow-[0_0_10px_2px_rgba(111,211,160,.6)]" />Group motorcycle rides in India</p>
            <h1 className="display mt-4 text-5xl sm:text-7xl">One group, one road. Ride it <em>together.</em></h1>
            <p className="mx-auto mt-6 max-w-lg text-lg text-[#c9c7c2]">Weekend ride to Lonavala or three weeks in Spiti, rideNtrack keeps the whole group on one route and one map.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="#waitlist" className="btn btn-primary px-5 py-3">Join the waitlist</Link>
              <Link href="/features" className="btn btn-ghost bg-bg/40 px-5 py-3">See what it does</Link>
            </div>
          </div>
        </div>
        <ConvoyScene />
      </section>

      <section aria-label="Built for group rides in India" className="mx-auto mt-10 max-w-6xl px-4 sm:px-8">
        <ul className="grid gap-4 md:grid-cols-3">
          {GROUP_NOTES.map(n => (
            <li key={n.eyebrow} className="panel p-5">
              <p className="eyebrow-label text-accent">{n.eyebrow}</p>
              <h2 className="mt-2 font-display text-xl font-semibold">{n.title}</h2>
              <p className="mt-2 text-muted">{n.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="journey-heading" className="mx-auto max-w-6xl px-4 pt-20 sm:px-8">
        <h2 id="journey-heading" className="eyebrow-label mb-10 text-center">One trip, milestone by milestone</h2>
        <RouteJourney stops={STOPS} label="How a trip works in rideNtrack" />
      </section>

      <section aria-labelledby="where-heading" className="mx-auto mt-20 max-w-6xl px-4 sm:px-8">
        <h2 id="where-heading" className="text-center font-display text-3xl font-semibold sm:text-4xl">Phone on the bike, laptop at home</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="panel lift p-6">
            <p className="eyebrow-label">The app</p>
            <h3 className="mt-2 font-display text-xl font-semibold">For the ride itself</h3>
            <p className="mt-3 text-muted">Live location sharing, alerts, SOS, trip chat and voice notes run in the rideNtrack app for Android and iPhone. A phone can keep sharing with the screen locked; a browser can’t.</p>
            <div className="mt-5 flex flex-wrap items-center gap-5">
              <a href="/download/apk" className="btn btn-primary">Download Android APK</a>
              <Link href="/download" className="text-sm text-accent underline underline-offset-4">Get the app</Link>
            </div>
          </div>
          <div className="panel lift p-6">
            <p className="eyebrow-label">The web</p>
            <h3 className="mt-2 font-display text-xl font-semibold">For planning and watching</h3>
            <p className="mt-3 text-muted">Sign in with the same account to plan routes on a big map, manage riders, track expenses and the journal, run a club, and watch a live ride.</p>
            <Link href="/login" className="mt-5 inline-block text-sm text-accent underline underline-offset-4">Sign in on the web</Link>
          </div>
        </div>
      </section>

      <section id="waitlist" aria-labelledby="waitlist-heading" className="mx-auto mt-20 max-w-6xl scroll-mt-8 px-4 sm:px-8">
        <div className="panel glow-panel grid gap-8 p-8 sm:p-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] md:items-start">
          <div>
            <p className="eyebrow-label">Waitlist</p>
            <h2 id="waitlist-heading" className="display mt-3 text-3xl sm:text-4xl">Get the app <em>early.</em></h2>
            <p className="mt-3 max-w-md text-muted">The phone app is on its way. Join the waitlist and get early access to the app, plus 3 months of Pro free when it launches.</p>
          </div>
          <WaitlistForm headingId="waitlist-heading" />
        </div>
      </section>

      <section aria-labelledby="cta-heading" className="mx-auto mt-20 max-w-6xl px-4 sm:px-8">
        <div className="nh-board">
          <div className="nh-board-inner flex flex-col items-start gap-6 p-6 sm:p-9 md:flex-row md:items-center md:justify-between">
            <div className="flex w-full min-w-0 max-w-md flex-col gap-3">
              <span className="nh-shield self-start">ride<em>n</em>track</span>
              <h2 id="cta-heading" className="text-3xl font-bold leading-tight sm:text-4xl">Joining a ride is free.</h2>
              <ul className="flex flex-col gap-1 text-lg font-semibold" aria-label="Free on every ride">
                {FREE_ON_EVERY_RIDE.map(f => <li key={f} className="flex justify-between gap-4"><span><span aria-hidden>↑ </span>{f}</span><span>Free</span></li>)}
              </ul>
              <p className="text-sm opacity-90">Organisers planning bigger trips will be able to upgrade in the app.</p>
            </div>
            <Link href="/register" className="nh-board-btn">Create a free account</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
