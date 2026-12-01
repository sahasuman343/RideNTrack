# Ride now

One tap on Home starts a live ride from where the rider is standing. No
route, no destination, no planning.

- The app finds the rider's location, names the start ("Indiranagar,
  Bengaluru") and calls `start_ride_now` (migration `075_ride_now.sql`).
- The ride starts already live and is marked `open_ended`. The live map
  skips the route fetch and never stops sharing for "arriving" back at the
  start point. The 12-hour sharing limit still applies.
- A solo rider gets everything a group ride has: SOS texts to their
  emergency contact (even with no data), crash detection and the family link.
  Home tells riders without an emergency contact to add one.
- Friends join with the ride code, as for any ride.
- Tapping again while a Ride now ride is live opens the same ride instead of
  making a new one. Ending it works like any ride.
- Ride now counts toward the active trip limit like any other ride.
